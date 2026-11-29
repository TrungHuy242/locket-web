"""Real Web Push Notifications (RFC 8291 + VAPID) using pywebpush and EC P-256 keys.

- VAPID keypair is auto-generated on first use (or read from LOCKET_VAPID_PUBLIC_KEY /
  LOCKET_VAPID_PRIVATE_KEY env vars) and persisted in `config.ADMIN_DIR/vapid.json`
  so it stays stable across restarts via encrypted Hugging Face state sync.
- Per-user browser PushSubscriptions are stored in `config.ACCOUNTS_DIR/<uid_hash>/push_subs.json`.
"""
from __future__ import annotations

import base64
import copy
import hashlib
import json
import logging
import os
import threading
import time
from pathlib import Path
from typing import Optional

from . import config, state_sync

try:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    _HAS_CRYPTO = True
except Exception:
    _HAS_CRYPTO = False

try:
    from pywebpush import WebPushException, webpush as _pywebpush_send
    _HAS_WEBPUSH = True
except Exception:
    WebPushException = Exception  # type: ignore[misc,assignment]
    _pywebpush_send = None
    _HAS_WEBPUSH = False

log = logging.getLogger(__name__)

_LOCK = threading.RLock()
MAX_SUBS_PER_USER = 8


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _uid_hash(uid: str) -> str:
    return hashlib.sha256((uid or "").encode("utf-8")).hexdigest()[:32]


def _vapid_path() -> Path:
    return config.ADMIN_DIR / "vapid.json"


def _subs_path(uid: str) -> Path:
    return config.ACCOUNTS_DIR / _uid_hash(uid) / "push_subs.json"


def _atomic_write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.{time.time_ns()}.tmp")
    try:
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except BaseException:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def _read_json(path: Path, default):
    if not path.is_file():
        return copy.deepcopy(default)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        log.warning("Failed reading %s: %s", path.name, exc)
        return copy.deepcopy(default)


def _generate_vapid_keys() -> dict:
    if not _HAS_CRYPTO:
        raise RuntimeError("Thiếu thư viện cryptography để tạo khóa VAPID.")
    priv = ec.generate_private_key(ec.SECP256R1())
    pub_bytes = priv.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    priv_num = priv.private_numbers().private_value
    priv_raw = priv_num.to_bytes(32, "big")
    priv_pem = priv.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    return {
        "publicKey": _b64u_encode(pub_bytes),
        "privateKey": _b64u_encode(priv_raw),
        "privatePem": priv_pem,
        "subject": os.environ.get("LOCKET_VAPID_SUBJECT", "mailto:admin@locket.local").strip() or "mailto:admin@locket.local",
        "createdAt": int(time.time() * 1000),
    }


def get_vapid_keys() -> Optional[dict]:
    """Return active VAPID keys (env override or auto-generated persisted pair)."""
    env_pub = (os.environ.get("LOCKET_VAPID_PUBLIC_KEY") or "").strip()
    env_priv = (os.environ.get("LOCKET_VAPID_PRIVATE_KEY") or "").strip()
    env_sub = (os.environ.get("LOCKET_VAPID_SUBJECT") or "mailto:admin@locket.local").strip()
    if env_pub and env_priv:
        return {"publicKey": env_pub, "privateKey": env_priv, "privatePem": env_priv, "subject": env_sub}

    with _LOCK:
        saved = _read_json(_vapid_path(), None)
        if isinstance(saved, dict) and saved.get("publicKey") and (saved.get("privatePem") or saved.get("privateKey")):
            return saved
        if not _HAS_CRYPTO:
            return None
        generated = _generate_vapid_keys()
        _atomic_write_json(_vapid_path(), generated)
    state_sync.mark_dirty(urgent=True)
    return generated


def is_available() -> bool:
    return bool(_HAS_WEBPUSH and get_vapid_keys())


def public_key() -> str:
    keys = get_vapid_keys()
    return str(keys.get("publicKey") or "") if keys else ""


def _sanitize_sub(raw: object) -> Optional[dict]:
    if not isinstance(raw, dict):
        return None
    endpoint = str(raw.get("endpoint") or "").strip()
    keys = raw.get("keys")
    if not endpoint.startswith("https://") or len(endpoint) > 2000 or not isinstance(keys, dict):
        return None
    p256dh = str(keys.get("p256dh") or "").strip()
    auth = str(keys.get("auth") or "").strip()
    if len(p256dh) < 16 or len(auth) < 8:
        return None
    return {
        "endpoint": endpoint,
        "expirationTime": raw.get("expirationTime"),
        "keys": {"p256dh": p256dh, "auth": auth},
    }


def list_subscriptions(uid: str) -> list[dict]:
    u = (uid or "").strip()
    if not u:
        return []
    with _LOCK:
        rows = _read_json(_subs_path(u), [])
    return [r for r in rows if isinstance(r, dict) and r.get("endpoint")] if isinstance(rows, list) else []


def save_subscription(uid: str, sub: dict, *, user_agent: str = "") -> int:
    u = (uid or "").strip()
    if not u:
        raise ValueError("Thiếu mã người dùng.")
    clean = _sanitize_sub(sub)
    if not clean:
        raise ValueError("Thông tin đăng ký Web Push không hợp lệ.")
    now_ms = int(time.time() * 1000)
    entry = {
        **clean,
        "ua": (user_agent or "")[:160],
        "updatedAt": now_ms,
    }
    with _LOCK:
        rows = list_subscriptions(u)
        rows = [r for r in rows if r.get("endpoint") != clean["endpoint"]]
        rows.insert(0, entry)
        rows = rows[:MAX_SUBS_PER_USER]
        _atomic_write_json(_subs_path(u), rows)
    state_sync.mark_dirty(urgent=True)
    return len(rows)


def remove_subscription(uid: str, endpoint: str) -> int:
    u = (uid or "").strip()
    ep = (endpoint or "").strip()
    if not u:
        return 0
    with _LOCK:
        rows = list_subscriptions(u)
        next_rows = [r for r in rows if r.get("endpoint") != ep] if ep else []
        if len(next_rows) != len(rows):
            _atomic_write_json(_subs_path(u), next_rows)
            state_sync.mark_dirty(urgent=True)
        return len(next_rows)


def send_push_to_uid(
    uid: str,
    title: str,
    body: str,
    *,
    url: str = "/",
    tag: str = "locket",
    icon: str = "/icons/icon-192.png",
) -> dict:
    """Send a real Web Push notification to all subscribed devices for `uid`."""
    subs = list_subscriptions(uid)
    if not subs:
        return {"sent": 0, "failed": 0, "total": 0}
    if not _HAS_WEBPUSH or _pywebpush_send is None:
        return {"sent": 0, "failed": len(subs), "total": len(subs), "error": "pywebpush chưa được cài đặt"}
    keys = get_vapid_keys()
    if not keys:
        return {"sent": 0, "failed": len(subs), "total": len(subs), "error": "Chưa có khóa VAPID"}

    priv_key = keys.get("privateKey") or keys.get("privatePem")
    claims = {"sub": keys.get("subject") or "mailto:admin@locket.local"}
    payload = json.dumps(
        {
            "title": (title or "Locket")[:120],
            "body": (body or "")[:300],
            "url": url or "/",
            "tag": tag or "locket",
            "icon": icon or "/icons/icon-192.png",
            "ts": int(time.time() * 1000),
        },
        ensure_ascii=False,
    )

    sent = 0
    failed = 0
    expired_endpoints: list[str] = []

    for sub in subs:
        sub_info = {
            "endpoint": sub["endpoint"],
            "keys": sub["keys"],
        }
        try:
            _pywebpush_send(
                subscription_info=sub_info,
                data=payload,
                vapid_private_key=priv_key,
                vapid_claims=claims,
                ttl=3600,
                timeout=10,
            )
            sent += 1
        except WebPushException as exc:
            failed += 1
            resp = getattr(exc, "response", None)
            code = getattr(resp, "status_code", 0)
            if code in (404, 410):
                expired_endpoints.append(sub["endpoint"])
            else:
                log.debug("WebPush delivery failed (%s): %s", code, exc)
        except Exception as exc:
            failed += 1
            log.debug("WebPush delivery error: %s", exc)

    for ep in expired_endpoints:
        remove_subscription(uid, ep)

    return {"sent": sent, "failed": failed, "total": len(subs), "pruned": len(expired_endpoints)}
