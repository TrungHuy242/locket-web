"""Live provider: talks to Locket through the vendored `locketlam` SDK.

Firebase tokens never leave this process. They live in a per-session folder under
backend/data/sessions and the browser only ever holds an opaque HttpOnly cookie.

Domain methods are split across focused mixins:
  - live_common.py        constants, timestamp / overlay / text normalization
  - live_moments.py       feed sync, memories, posting, comments, activity
  - live_notifications.py notification aggregation and read markers
  - live_friends.py       relationships, friend profiles, lookup
  - live_chat.py          conversations, paged chat history, realtime WS target
"""
from __future__ import annotations

import json
import logging
import os
import shutil
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import requests

from .. import config, state_sync
from ..account_cache import AccountCache, get_account_cache
from ..history import MomentStore, get_moment_store
from ..notifications import NotificationState
from .base import AuthExpired, Provider, ProviderError, display_name
from .live_chat import ChatMixin
from .live_common import (
    FIRESTORE,
    LABELS,
    LOGIN_ERRORS,
    OWNER_IN_URL,
    PROFILE_TTL,
    STORAGE,
    THUMB_NAME,
    proxied,
    to_ms,
)
from .live_friends import FriendsMixin
from .live_moments import MomentsMixin
from .live_notifications import NotificationsMixin

config.ensure_sdk_path()
from locketlam import AuthenticationError, LocketAPIError, LocketClient  # noqa: E402

log = logging.getLogger(__name__)

# The SDK uses urllib without timeouts; make sure a stalled upstream cannot hang a worker.
socket.setdefaulttimeout(30)

__all__ = [
    "FIRESTORE",
    "LABELS",
    "LOGIN_ERRORS",
    "OWNER_IN_URL",
    "PROFILE_TTL",
    "STORAGE",
    "THUMB_NAME",
    "LiveProvider",
    "detect_official_gold",
    "proxied",
    "to_ms",
]


_FREE_TIER_VALUES = frozenset({"", "free", "none", "null", "false", "0", "inactive", "expired", "canceled", "cancelled"})
_ACTIVE_SUB_STATUSES = frozenset({"active", "trial", "trialing", "grace_period", "billing_retry", "subscribed", "valid", "paid"})


def _unwrap_fs_val(raw):
    """Convert a Firestore REST typed field value (`stringValue`, `booleanValue`, `mapValue`, etc.) into plain Python."""
    if not isinstance(raw, dict):
        return raw
    if "booleanValue" in raw:
        return bool(raw["booleanValue"])
    if "stringValue" in raw:
        return str(raw["stringValue"])
    if "integerValue" in raw:
        try:
            return int(raw["integerValue"])
        except (TypeError, ValueError):
            return 0
    if "doubleValue" in raw:
        try:
            return float(raw["doubleValue"])
        except (TypeError, ValueError):
            return 0.0
    if "timestampValue" in raw:
        return str(raw["timestampValue"])
    if "nullValue" in raw:
        return None
    if "mapValue" in raw:
        fields = (raw.get("mapValue") or {}).get("fields") or {}
        return {k: _unwrap_fs_val(v) for k, v in fields.items()}
    if "arrayValue" in raw:
        vals = (raw.get("arrayValue") or {}).get("values") or []
        return [_unwrap_fs_val(v) for v in vals]
    return raw


def _extract_year(val) -> str:
    if not val:
        return ""
    if isinstance(val, int) and 2020 <= val <= 2100:
        return str(val)
    if isinstance(val, str) and val.strip().isdigit() and len(val.strip()) == 4:
        return val.strip()
    ms = to_ms(val)
    if ms > 0:
        try:
            return str(datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).year)
        except Exception:
            return ""
    return ""


def _sub_is_active(sub, now_ms: int) -> tuple[bool, str]:
    """Return `(is_active_gold, since_year)` from a Locket subscription / entitlement object, list, or string."""
    if not sub:
        return False, ""
    if isinstance(sub, bool):
        return sub, ""
    if isinstance(sub, str):
        low = sub.strip().lower()
        if low in _FREE_TIER_VALUES:
            return False, ""
        return ("gold" in low or low in _ACTIVE_SUB_STATUSES), ""
    if isinstance(sub, list):
        for item in sub:
            ok, yr = _sub_is_active(item, now_ms)
            if ok:
                return True, yr
        return False, ""
    if isinstance(sub, dict):
        # Nested entitlement maps (e.g. RevenueCat-style {"locket_gold": {...}})
        for key in ("locket_gold", "gold", "pro", "premium"):
            if key in sub:
                ok, yr = _sub_is_active(sub[key], now_ms)
                if ok:
                    return True, yr

        since = (
            _extract_year(sub.get("started_at"))
            or _extract_year(sub.get("startedAt"))
            or _extract_year(sub.get("purchase_date"))
            or _extract_year(sub.get("purchaseDate"))
            or _extract_year(sub.get("original_purchase_date"))
            or _extract_year(sub.get("created_at"))
            or _extract_year(sub.get("since"))
        )

        # Explicit expiration check if present
        exp_raw = (
            sub.get("expires_at")
            or sub.get("expiresAt")
            or sub.get("expiration_date")
            or sub.get("expirationDate")
            or sub.get("expires_date")
        )
        exp_ms = to_ms(exp_raw) if exp_raw else 0
        if exp_ms and exp_ms < now_ms:
            return False, ""

        for bkey in ("active", "is_active", "isActive", "is_gold", "isGold", "entitled", "valid"):
            if bkey in sub and sub[bkey] is not None:
                if bool(sub[bkey]):
                    return True, since
                if bkey in ("active", "is_active", "isActive", "valid"):
                    return False, ""

        status = str(sub.get("status") or sub.get("state") or "").strip().lower()
        if status in _ACTIVE_SUB_STATUSES:
            return True, since
        if status in _FREE_TIER_VALUES and status:
            return False, ""

        for skey in ("tier", "gold_tier", "goldTier", "product_id", "productId", "plan", "entitlement", "id"):
            val = str(sub.get(skey) or "").strip().lower()
            if val and val not in _FREE_TIER_VALUES and ("gold" in val or "locket" in val or "yearly" in val or "monthly" in val):
                return True, since

        if exp_ms and exp_ms >= now_ms:
            return True, since
    return False, ""


def detect_official_gold(profile: Optional[dict], firestore_doc: Optional[dict] = None) -> tuple[bool, str]:
    """Tier 1 Official Locket Gold detector.

    Inspects both Locket's `fetchUserV2` profile dict and optional Firestore `users/{uid}` document
    for official Gold indicators (`badge`, `is_gold`, `gold_tier`, `subscription`, `entitlements`, etc.).
    Returns `(is_official_gold, since_year)`.
    """
    sources: list[dict] = []
    if isinstance(profile, dict):
        if isinstance(profile.get("user"), dict):
            sources.append(profile["user"])
        sources.append(profile)
    if isinstance(firestore_doc, dict):
        fields = firestore_doc.get("fields")
        if isinstance(fields, dict):
            sources.append({k: _unwrap_fs_val(v) for k, v in fields.items()})
        else:
            sources.append(firestore_doc)

    now_ms = int(time.time() * 1000)
    for src in sources:
        if not isinstance(src, dict):
            continue
        since = (
            _extract_year(src.get("gold_since"))
            or _extract_year(src.get("goldSince"))
            or _extract_year(src.get("subscription_started_at"))
            or _extract_year(src.get("gold_started_at"))
        )

        # 1. Explicit badge field (e.g. badge="locket_gold")
        badge = src.get("badge")
        if isinstance(badge, str):
            b_low = badge.strip().lower()
            if b_low in ("locket_gold", "gold") or "locket_gold" in b_low:
                return True, since

        # 2. Explicit boolean flags (is_gold, has_gold, locket_gold, etc.)
        for flag in ("is_gold", "isGold", "has_gold", "hasGold", "locket_gold", "locketGold", "is_locket_gold"):
            val = src.get(flag)
            if isinstance(val, bool) and val:
                return True, since
            if isinstance(val, dict):
                ok, sub_yr = _sub_is_active(val, now_ms)
                if ok:
                    return True, since or sub_yr

        # 3. Tier / plan strings (gold_tier, subscription_tier, membership_tier, plan)
        for tkey in ("gold_tier", "goldTier", "subscription_tier", "subscriptionTier", "membership_tier", "plan"):
            val = src.get(tkey)
            if isinstance(val, str) and val.strip().lower() not in _FREE_TIER_VALUES:
                return True, since
            if isinstance(val, (int, float)) and val > 0:
                return True, since

        # 4. Subscription / entitlement objects or lists
        for skey in ("subscription", "gold_subscription", "active_subscription", "subscriptions", "active_subscriptions", "entitlements", "celebrity"):
            if skey not in src or not src[skey]:
                continue
            if skey == "celebrity":
                continue
            ok, sub_yr = _sub_is_active(src[skey], now_ms)
            if ok:
                return True, since or sub_yr

    return False, ""


class LiveProvider(MomentsMixin, NotificationsMixin, FriendsMixin, ChatMixin, Provider):
    mode = "live"
    ME_TTL = 120

    def __init__(self, session_dir: Path):
        self.session_dir = Path(session_dir)
        self.session_dir.mkdir(parents=True, exist_ok=True)
        self.client = LocketClient(session_path=str(self.session_dir / "session.json"))
        self._lock = threading.RLock()
        self._state_lock = threading.RLock()
        self._profiles: dict = {}
        self._me: Optional[dict] = None
        self._me_at = 0.0
        self._conv_by_peer: dict = {}
        self._pool = ThreadPoolExecutor(max_workers=8)
        # one keep-alive connection pool for Firestore: a fresh TLS handshake per call costs ~1.5s
        self._http = requests.Session()
        self._http.mount("https://", requests.adapters.HTTPAdapter(pool_connections=4, pool_maxsize=12))
        self._store: Optional[MomentStore] = None
        self._account_cache: Optional[AccountCache] = None
        self._cache_loaded = False
        self._friends_cache: Optional[tuple[float, dict]] = None
        self._convs_cache: Optional[tuple[float, list]] = None
        self._feed_lock = threading.Lock()
        self._sync_warnings: set = set()
        self._full_synced = False
        self._syncing = False
        self._sync_error: Optional[str] = None
        self._chat_full_done = False
        self._conv_updated: dict[str, int] = {}
        self._comments: dict = {}          # moment id -> chat messages written about it
        self._comments_at: dict = {}       # conversation id -> when its comments were last refreshed
        self._profiles_dirty_at = 0.0
        self._overlay_ctx = threading.local()
        self._patch_session_safety()
        self._patch_overlay_builder()
        self._full_at = self._delta_at = self._chat_at = 0.0
        self._notif_state: Optional[NotificationState] = None
        self._notif_cache: Optional[dict] = None
        self._notif_lock = threading.Lock()
        self._notif_pool = ThreadPoolExecutor(max_workers=3)
        self._filters_cache: Optional[tuple[float, list]] = None
        self._rollcall_cache: Optional[tuple[float, list]] = None

    # ---------------------------------------------------------------- SDK patches
    def _patch_session_safety(self) -> None:
        """Serialize SDK token refresh and make session.json writes atomic across worker threads."""
        session = self.client.session
        orig_get = session.get_valid_token

        def safe_get_valid_token() -> str:
            with self._lock:
                return orig_get()

        def atomic_save() -> None:
            if not session.session_path:
                return
            with self._lock:
                data = {
                    "uid": session.uid,
                    "email": session.email,
                    "idToken": session.id_token,
                    "refreshToken": session.refresh_token,
                    "expiresAt": session.expires_at,
                    "device": session.device.to_dict(),
                }
                target = Path(session.session_path)
                tmp = target.with_name(f"{target.name}.{os.getpid()}.{threading.get_ident()}.{time.time_ns()}.tmp")
                try:
                    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
                    os.replace(tmp, target)
                except BaseException:
                    try:
                        tmp.unlink(missing_ok=True)
                    except OSError:
                        pass
                    raise
            state_sync.mark_dirty()

        session.get_valid_token = safe_get_valid_token
        session.save = atomic_save

    def _patch_overlay_builder(self) -> None:
        """Enrich SDK overlays for smart captions (time, music, review, location, weather, custom colors)
        without modifying the vendored SDK."""
        build = self.client.moments.build_overlay

        def patched(*args, **kwargs):
            overlay = build(*args, **kwargs)
            meta = getattr(self._overlay_ctx, "meta", None) or {}
            oid = overlay.get("overlay_id")
            data = overlay.setdefault("data", {})
            bg = data.setdefault("background", {"material_blur": "regular", "colors": []})

            icon_color = meta.get("textColor") or "#FFFFFFCC"
            if oid == "caption:time":
                data["payload"] = {"date": time.time()}
                data["icon"] = {"type": "sf_symbol", "data": "clock.fill", "color": icon_color}
                bg["material_blur"] = "regular"
                bg.setdefault("colors", [])
                data["text_color"] = meta.get("textColor") or "#FFFFFFE6"
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:music":
                music = meta.get("music") or {}
                title = music.get("title") or data.get("text") or ""
                artist = music.get("artist") or ""
                if not data.get("text"):
                    data["text"] = f"{title} – {artist}" if title and artist else (title or artist)
                payload = {"song_title": title, "artist": artist}
                if music.get("previewUrl"):
                    payload["preview_url"] = music["previewUrl"]
                if music.get("link"):
                    key = "spotify_url" if "spotify.com" in music["link"] else "apple_music_url"
                    payload[key] = music["link"]
                data["type"] = "music"
                data["payload"] = payload
                if music.get("artwork"):
                    data["icon"] = {"type": "image", "data": music["artwork"]}
                else:
                    data["icon"] = {"type": "sf_symbol", "data": "music.note", "color": icon_color}
                overlay["alt_text"] = data.get("text") or title
            elif oid == "caption:review":
                rating = meta.get("rating")
                data["type"] = "review"
                data["icon"] = {"type": "sf_symbol", "data": "star.fill", "color": "#FFC629"}
                if isinstance(rating, (int, float)):
                    data["payload"] = {"rating": rating}
                overlay["alt_text"] = f"★ {rating} {data.get('text') or ''}".strip() if rating else (data.get("text") or "")
            elif oid == "caption:location":
                data["type"] = "location"
                if meta.get("emoji"):
                    data["icon"] = {"type": "emoji", "data": meta["emoji"]}
                else:
                    data["icon"] = {"type": "sf_symbol", "data": "location.fill", "color": icon_color}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:weather":
                sym = (meta.get("weather") or {}).get("symbol") or "sun.max.fill"
                data["type"] = "weather"
                data["icon"] = {"type": "sf_symbol", "data": sym, "color": icon_color}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:streak":
                data["type"] = "streak"
                data["icon"] = {"type": "sf_symbol", "data": "flame.fill", "color": icon_color}
                if isinstance(meta.get("streak"), int):
                    data["payload"] = {"streak": meta["streak"]}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:star_sign":
                data["type"] = "star_sign"
                if meta.get("emoji"):
                    data["icon"] = {"type": "emoji", "data": meta["emoji"]}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:locket_count":
                data["type"] = "locket_count"
                data["icon"] = {"type": "sf_symbol", "data": "heart.fill", "color": icon_color}
                if isinstance(meta.get("count"), int):
                    data["payload"] = {"count": meta["count"]}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:battery":
                bat = meta.get("battery") or {}
                data["type"] = "battery"
                data["icon"] = {"type": "sf_symbol", "data": "bolt.fill" if bat.get("charging") else "battery.100", "color": icon_color}
                if isinstance(bat.get("level"), int):
                    data["payload"] = {"level": bat["level"], "charging": bool(bat.get("charging"))}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:distance":
                dist = meta.get("distance") or {}
                data["type"] = "distance"
                data["icon"] = {"type": "sf_symbol", "data": "location.fill", "color": icon_color}
                if isinstance(dist.get("km"), (int, float)):
                    data["payload"] = {"km": dist["km"], "peerName": dist.get("peerName") or ""}
                overlay["alt_text"] = data.get("text") or ""
            elif oid == "caption:standard" and meta.get("emoji"):
                data["icon"] = {"type": "emoji", "data": meta["emoji"]}
                overlay["alt_text"] = f"{meta['emoji']} {data.get('text') or ''}".strip()

            if meta.get("colors"):
                bg["colors"] = list(meta["colors"])
                bg["material_blur"] = "regular"
            if meta.get("textColor"):
                data["text_color"] = meta["textColor"]
            return overlay

        self.client.moments.build_overlay = patched

        # the SDK re-encodes every upload to WebP q85; the server already sends a high-quality WebP,
        # so pass those through instead of compressing them a second time
        convert = self.client.moments._convert_to_webp

        def keep_webp(image_data: bytes, quality: int = 85) -> bytes:
            if isinstance(image_data, (bytes, bytearray)) and image_data[:4] == b"RIFF" and image_data[8:12] == b"WEBP":
                return bytes(image_data)
            return convert(image_data, quality)

        self.client.moments._convert_to_webp = keep_webp

    # ---------------------------------------------------------------- helpers
    @property
    def uid(self) -> str:
        return self.client.session.uid

    @property
    def store(self) -> MomentStore:
        with self._lock:
            if self._store is None:
                self._store = get_moment_store(self.uid)
        self._ensure_cache_loaded()
        return self._store

    def _ensure_cache_loaded(self) -> None:
        if self._cache_loaded or not self.uid:
            return
        with self._lock:
            if self._cache_loaded or not self.uid:
                return
            if self._account_cache is None:
                self._account_cache = get_account_cache(self.uid)
            profiles, conv_updated, chat_full_done, comments = self._account_cache.snapshot()
            with self._state_lock:
                for uid, item in profiles.items():
                    self._profiles.setdefault(uid, item)
                for cid, ts in conv_updated.items():
                    self._conv_updated.setdefault(cid, ts)
                if chat_full_done and not self._chat_full_done:
                    self._chat_full_done = True
                for mid, rows in comments.items():
                    self._comments.setdefault(mid, rows)
            self._cache_loaded = True

    def _persist_cache(self, *, profiles: bool = False, chat: bool = False) -> None:
        if not self.uid:
            return
        self._ensure_cache_loaded()
        if self._account_cache is None:
            return
        with self._state_lock:
            prof_snap = dict(self._profiles) if profiles else None
            conv_snap = dict(self._conv_updated) if chat else None
            done_snap = self._chat_full_done if chat else None
            comm_snap = {k: list(v) for k, v in self._comments.items()} if chat else None
        try:
            self._account_cache.save(
                profiles=prof_snap,
                conv_updated=conv_snap,
                chat_full_done=done_snap,
                comments=comm_snap,
            )
        except OSError as exc:
            log.debug("Account cache save failed: %s", exc)

    def is_authenticated(self) -> bool:
        return self.client.is_authenticated()

    def _token(self) -> str:
        with self._lock:
            try:
                return self.client.session.get_valid_token()
            except AuthenticationError as exc:
                raise AuthExpired() from exc
            except requests.RequestException as exc:
                raise ProviderError("Không kết nối được máy chủ Locket.", 502) from exc

    def _api(self, endpoint: str, payload: Optional[dict] = None) -> dict:
        self._token()
        res = self.client.post_api(endpoint, payload or {})
        if not isinstance(res, dict):
            return {"data": res}
        status = res.get("status")
        if isinstance(status, dict):  # google.rpc style error body
            status = status.get("code")
        failed = res.get("error") or res.get("errors") or (isinstance(status, int) and status not in (200, 304))
        if failed and "data" not in res:
            detail = res.get("error") or res.get("errors") or res.get("message") or f"HTTP {status}"
            if isinstance(detail, (dict, list)):
                detail = json.dumps(detail, ensure_ascii=False)[:200]
            # The token was validated a moment ago, so a 401 here is Locket refusing this particular
            # call (seen on deleteMomentV2), not an expired session: never sign the user out for it.
            code = status if isinstance(status, int) and 400 <= status < 600 and status != 401 else 502
            raise ProviderError(f"Locket từ chối yêu cầu ({endpoint}): {detail}", code)
        return res

    def _firestore_list(self, path: str, page_size: int = 300, order_by: Optional[str] = None, max_docs: int = 600,
                        mask: Optional[tuple] = None) -> list:
        token = self._token()
        docs: list = []
        page_token = None
        params_base = {"pageSize": page_size}
        if order_by:
            params_base["orderBy"] = order_by
        if mask:
            params_base["mask.fieldPaths"] = list(mask)
        while len(docs) < max_docs:
            params = dict(params_base)
            params["pageSize"] = min(page_size, max_docs - len(docs))
            if page_token:
                params["pageToken"] = page_token
            try:
                res = self._http.get(f"{FIRESTORE}/{path}", params=params,
                                   headers={"Authorization": f"Bearer {token}"}, timeout=20)
            except requests.RequestException as exc:
                raise ProviderError("Không kết nối được máy chủ Locket.", 502) from exc
            if res.status_code == 401:
                raise AuthExpired()
            if res.status_code != 200:
                if order_by and not docs:
                    return self._firestore_list(path, page_size=page_size, order_by=None, max_docs=max_docs, mask=mask)
                raise ProviderError(f"Locket từ chối truy vấn dữ liệu ({path.split('/')[-1]}, HTTP {res.status_code}).", 502)
            body = res.json()
            docs.extend(body.get("documents", []))
            page_token = body.get("nextPageToken")
            if not page_token:
                break
        return docs

    def _fetch_firestore_user_doc(self, uid: str) -> Optional[dict]:
        """Best-effort read of `users/{uid}` in Firestore to inspect official subscription / Gold fields."""
        if not uid:
            return None
        try:
            token = self._token()
            res = self._http.get(
                f"{FIRESTORE}/users/{uid}",
                headers={"Authorization": f"Bearer {token}"},
                timeout=4,
            )
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict):
                    return data
        except Exception as exc:
            log.debug("Firestore user Gold check skipped for %s: %s", uid, exc)
        return None

    def _user_from_profile(self, profile: dict, uid: Optional[str] = None, firestore_doc: Optional[dict] = None) -> dict:
        raw_profile = profile or {}
        inner = raw_profile["user"] if isinstance(raw_profile.get("user"), dict) else raw_profile
        first = inner.get("first_name") or ""
        last = inner.get("last_name") or ""
        username = inner.get("username") or ""
        badge = inner.get("badge")
        official_gold, official_since = detect_official_gold(raw_profile, firestore_doc)
        norm_badge = badge if isinstance(badge, str) and badge else ("locket_gold" if official_gold else None)
        out = {
            "uid": inner.get("uid") or uid or "",
            "firstName": first,
            "lastName": last,
            "name": display_name(first, last, username),
            "username": username,
            "avatar": proxied(inner.get("profile_picture_url")),
            "badge": norm_badge,
            "officialGold": bool(official_gold),
        }
        if official_gold and official_since:
            out["officialGoldSince"] = official_since
        return out

    def _user(self, uid: str) -> dict:
        if not uid:
            return self._user_from_profile({}, "")
        self._ensure_cache_loaded()
        with self._state_lock:
            if uid == self.uid and self._me:
                return self._me
            hit = self._profiles.get(uid)
            if hit and time.time() - hit[0] < PROFILE_TTL:
                return hit[1]
        try:
            res = self._api("fetchUserV2", {"user_uid": uid})
            user = self._user_from_profile(res.get("data", res), uid)
        except AuthExpired:
            raise
        except ProviderError:
            if hit:
                return hit[1]
            user = self._user_from_profile({}, uid)
        now = time.time()
        should_save = False
        with self._state_lock:
            self._profiles[uid] = (now, user)
            if now - self._profiles_dirty_at > 30:
                self._profiles_dirty_at = now
                should_save = True
        if should_save:
            self._persist_cache(profiles=True)
        return user

    def _users(self, uids) -> dict:
        self._ensure_cache_loaded()
        unique = [u for u in dict.fromkeys(uids) if u]
        if not unique:
            return {}
        now = time.time()
        result: dict = {}
        missing: list = []
        with self._state_lock:
            for u in unique:
                if u == self.uid and self._me:
                    result[u] = self._me
                    continue
                hit = self._profiles.get(u)
                if hit and now - hit[0] < PROFILE_TTL:
                    result[u] = hit[1]
                else:
                    missing.append(u)
        if missing:
            self._token()
            fetched = dict(zip(missing, self._pool.map(self._user, missing)))
            result.update(fetched)
            self._persist_cache(profiles=True)
        return result

    # ---------------------------------------------------------------- account
    def login(self, email: str, password: str) -> dict:
        try:
            self.client.login(email, password)
        except AuthenticationError as exc:
            raw = str(exc)
            for code, friendly in LOGIN_ERRORS.items():
                if code in raw:
                    raise ProviderError(friendly, 401) from exc
            raise ProviderError("Đăng nhập thất bại. Kiểm tra lại email và mật khẩu.", 401) from exc
        except (requests.RequestException, ValueError, KeyError) as exc:
            err = ProviderError("Không kết nối được máy chủ Locket. Kiểm tra mạng rồi thử lại.", 502)
            err.unavailable = True
            raise err from exc
        return self.me(refresh=True)

    def me(self, refresh: bool = False) -> dict:
        # re-read after ME_TTL so a name / avatar changed in the iPhone app shows up here too
        self._ensure_cache_loaded()
        now = time.time()
        with self._state_lock:
            if self._me and not refresh and now - self._me_at < self.ME_TTL:
                return self._me
            cached_self = self._profiles.get(self.uid)
            if not self._me and cached_self and not refresh and now - cached_self[0] < PROFILE_TTL:
                self._me = dict(cached_self[1])
                self._me.setdefault("email", self.client.session.email)
                self._me_at = cached_self[0]
                return self._me
            fallback = self._me or (dict(cached_self[1]) if cached_self else None)
        self._token()
        try:
            profile = self.client.user.get_profile()
        except AuthenticationError as exc:
            raise AuthExpired() from exc
        except (requests.RequestException, LocketAPIError):
            if fallback:
                return fallback              # Locket unreachable: keep serving the last known profile
            raise ProviderError("Không kết nối được máy chủ Locket.", 502)
        if not isinstance(profile, dict):
            profile = {}
        if (profile.get("error") or profile.get("errors")) and not profile.get("first_name") and not profile.get("username"):
            if fallback:
                return fallback
            raise ProviderError("Không kết nối được máy chủ Locket.", 502)
        # Tier 1 Official Gold: if fetchUserV2 did not expose subscription fields directly,
        # inspect the Firestore users/{uid} document on refresh (login, GET /api/me, Restore Purchase).
        fs_doc = None
        already_official, _ = detect_official_gold(profile)
        if refresh and not already_official and self.uid:
            fs_doc = self._fetch_firestore_user_doc(self.uid)
        user = self._user_from_profile(profile, self.uid, firestore_doc=fs_doc)
        user["email"] = profile.get("email") or self.client.session.email
        user["birthdate"] = profile.get("birthdate")
        user["phone"] = profile.get("phone") or profile.get("phone_number") or ""
        user["createdAt"] = to_ms(profile.get("created_at")) or 0
        now = time.time()
        with self._state_lock:
            self._me = user
            self._me_at = now
            self._profiles[self.uid] = (now, user)
        self._persist_cache(profiles=True)
        return user

    def update_name(self, first_name: str, last_name: str) -> dict:
        self._api("changeProfileInfo", {"first_name": first_name, "last_name": last_name})
        return self.me(refresh=True)

    def update_birthdate(self, birthdate: str) -> dict:
        self._api("changeProfileInfo", {"birthdate": birthdate})
        updated = dict(self.me(refresh=True))
        updated["birthdate"] = birthdate
        with self._state_lock:
            if self._me is not None:
                self._me["birthdate"] = birthdate
        return updated

    def update_badge(self, badge: Optional[str]) -> dict:
        self._token()
        synced = False
        try:
            res = self.client.post_api("changeProfileInfo", {"badge": badge})
            if isinstance(res, dict) and not res.get("error") and not res.get("errors"):
                synced = True
                with self._state_lock:
                    if self._me is not None:
                        self._me["badge"] = badge
        except Exception as exc:
            log.debug("Upstream badge sync skipped: %s", exc)
        return {"syncedUpstream": synced, "badge": badge}

    def update_email(self, new_email: str) -> dict:
        clean = (new_email or "").strip()
        token = self._token()
        url = f"{self.client.session.FIREBASE_AUTH_URL}:update?key={self.client.session.FIREBASE_API_KEY}"
        headers = {
            "User-Agent": self.client.device.user_agent,
            "X-Ios-Bundle-Identifier": self.client.device.bundle_id,
            "Content-Type": "application/json",
        }
        try:
            res = self._http.post(url, json={"idToken": token, "email": clean, "returnSecureToken": True}, headers=headers, timeout=12)
        except requests.RequestException as exc:
            raise ProviderError("Không kết nối được máy chủ xác thực Locket.", 502) from exc
        if res.status_code != 200:
            raw = res.text or ""
            if "EMAIL_EXISTS" in raw:
                raise ProviderError("Địa chỉ email này đã được gắn với một tài khoản Locket khác.", 400)
            if "INVALID_EMAIL" in raw:
                raise ProviderError("Địa chỉ email không hợp lệ.", 400)
            if "CREDENTIAL_TOO_OLD_LOGIN_AGAIN" in raw:
                raise ProviderError("Phiên đăng nhập đã lâu. Hãy đăng xuất và đăng nhập lại trước khi đổi email.", 400)
            raise ProviderError("Locket yêu cầu xác minh thiết bị khi đổi email trực tiếp.", 400)
        data = res.json()
        with self._lock:
            self.client.session.email = clean
            self.client.session.id_token = data.get("idToken", token)
            self.client.session.refresh_token = data.get("refreshToken", self.client.session.refresh_token)
            self.client.session.save()
        try:
            self.client.post_api("updateEmailAddress", {"email": clean})
        except Exception:
            pass
        updated = dict(self.me(refresh=True))
        updated["email"] = clean
        with self._state_lock:
            if self._me is not None:
                self._me["email"] = clean
        return updated

    def server_filters(self) -> list:
        now = time.time()
        with self._state_lock:
            if self._filters_cache and now - self._filters_cache[0] < 600:
                return self._filters_cache[1]
        self._token()
        out = []
        try:
            raw = self.client.moments.get_filters()
            items = raw.get("filters", raw) if isinstance(raw, dict) else raw
            if isinstance(items, list):
                for it in items[:40]:
                    if isinstance(it, dict):
                        out.append({
                            "id": str(it.get("id") or it.get("filter_id") or "")[:64],
                            "name": str(it.get("name") or it.get("title") or "")[:64],
                            "type": str(it.get("type") or "")[:32],
                        })
        except Exception as exc:
            log.debug("getFilters upstream unavailable: %s", exc)
        with self._state_lock:
            self._filters_cache = (now, out)
        return out

    def rollcall(self, force: bool = False) -> list:
        now = time.time()
        if not force:
            with self._state_lock:
                if self._rollcall_cache and now - self._rollcall_cache[0] < 300:
                    return self._rollcall_cache[1]
        self._token()
        posts = []
        try:
            raw = self.client.moments.get_rollcall_posts()
            items = raw.get("posts", raw.get("items", raw)) if isinstance(raw, dict) else raw
            if isinstance(items, list):
                uids = [str(it.get("user") or it.get("user_uid") or "") for it in items if isinstance(it, dict)]
                users = self._users(uids) if uids else {}
                for it in items[:30]:
                    if not isinstance(it, dict):
                        continue
                    uid = str(it.get("user") or it.get("user_uid") or "")
                    img = it.get("main_url") or it.get("image_url") or it.get("thumbnail_url")
                    if not img:
                        continue
                    posts.append({
                        "id": str(it.get("uid") or it.get("canonical_uid") or it.get("id") or len(posts)),
                        "user": users.get(uid) or self._user_from_profile({}, uid),
                        "image": proxied(img),
                        "caption": str(it.get("caption") or "")[:200],
                        "createdAt": to_ms(it.get("date") or it.get("created_at")),
                    })
        except Exception as exc:
            log.debug("getRollcallPosts upstream unavailable: %s", exc)
        with self._state_lock:
            self._rollcall_cache = (now, posts)
        return posts

    def change_password(self, new_password: str) -> dict:
        token = self._token()
        url = f"{self.client.session.FIREBASE_AUTH_URL}:update?key={self.client.session.FIREBASE_API_KEY}"
        headers = {
            "User-Agent": self.client.device.user_agent,
            "X-Ios-Bundle-Identifier": self.client.device.bundle_id,
            "Content-Type": "application/json",
        }
        try:
            res = self._http.post(url, json={"idToken": token, "password": new_password, "returnSecureToken": True}, headers=headers, timeout=12)
        except requests.RequestException as exc:
            raise ProviderError("Không kết nối được máy chủ xác thực Locket.", 502) from exc
        if res.status_code != 200:
            raw = res.text or ""
            if "CREDENTIAL_TOO_OLD_LOGIN_AGAIN" in raw:
                raise ProviderError("Phiên đăng nhập đã lâu. Hãy đăng xuất rồi đăng nhập lại, hoặc chọn gửi Email đặt lại mật khẩu.", 400)
            if "WEAK_PASSWORD" in raw:
                raise ProviderError("Mật khẩu mới quá yếu (cần tối thiểu 6 ký tự).", 400)
            raise ProviderError("Không đổi được mật khẩu trực tiếp. Hãy thử gửi Email đặt lại mật khẩu.", 400)
        data = res.json()
        with self._lock:
            self.client.session.id_token = data.get("idToken", token)
            self.client.session.refresh_token = data.get("refreshToken", self.client.session.refresh_token)
            self.client.session.save()
        return {"ok": True}

    def send_password_reset(self, email: Optional[str] = None) -> dict:
        target = (email or self.client.session.email or "").strip()
        if not target:
            me_data = self.me()
            target = (me_data.get("email") or "").strip()
        if not target:
            raise ProviderError("Tài khoản này chưa gắn địa chỉ email.", 400)
        url = f"{self.client.session.FIREBASE_AUTH_URL}:sendOobCode?key={self.client.session.FIREBASE_API_KEY}"
        headers = {
            "User-Agent": self.client.device.user_agent,
            "X-Ios-Bundle-Identifier": self.client.device.bundle_id,
            "Content-Type": "application/json",
        }
        try:
            res = self._http.post(url, json={"requestType": "PASSWORD_RESET", "email": target}, headers=headers, timeout=12)
        except requests.RequestException as exc:
            raise ProviderError("Không gửi được email đặt lại mật khẩu.", 502) from exc
        if res.status_code != 200:
            raise ProviderError("Locket từ chối gửi email đặt lại mật khẩu lúc này.", 400)
        return {"ok": True, "email": target}

    def update_avatar(self, image: bytes) -> dict:
        self._token()
        try:
            res = self.client.user.update_avatar(image)
        except Exception as exc:
            raise ProviderError("Không cập nhật được ảnh đại diện.", 502) from exc
        if res.get("status") != 200:
            raise ProviderError("Không cập nhật được ảnh đại diện.", 502)
        return self.me(refresh=True)

    def set_notifications(self, enabled: bool) -> dict:
        self._api("setClientData", {"client_data": {
            "ios_version": f"{self.client.device.app_version}.{self.client.device.build_number}",
            "push_notifications_enabled": bool(enabled),
        }})
        return {"enabled": bool(enabled)}

    def close(self) -> None:
        """Release worker pools and HTTP connections while keeping session.json on disk."""
        self._pool.shutdown(wait=False)
        self._notif_pool.shutdown(wait=False)
        try:
            self._http.close()
        except Exception as exc:
            log.debug("HTTP session close error: %s", exc)

    def logout(self) -> None:
        self.close()
        shutil.rmtree(self.session_dir, ignore_errors=True)
