"""Scheduled Locket backend queue and background dispatcher.

Users can schedule a moment to be published automatically at a chosen future timestamp.
Jobs and their cleaned JPEG images are stored under `config.ACCOUNTS_DIR/<uid_hash>/scheduled/`
so they are automatically AES-encrypted and persisted via Private Hugging Face sync.
"""
from __future__ import annotations

import copy
import hashlib
import json
import logging
import os
import secrets
import threading
import time
from pathlib import Path
from typing import Callable, Optional

from . import config, state_sync
from .admin_store import admin_store
from .sessions import store

log = logging.getLogger(__name__)

_LOCK = threading.RLock()
_STOP = threading.Event()
_THREAD: Optional[threading.Thread] = None
_ON_SENT_CALLBACKS: list[Callable[[str, dict], None]] = []

MAX_PENDING_PER_USER = 20
MAX_SCHEDULE_AHEAD_MS = 30 * 86400 * 1000
POLL_INTERVAL_SECONDS = 25.0


def register_on_sent_hook(cb: Callable[[str, dict], None]) -> None:
    if cb not in _ON_SENT_CALLBACKS:
        _ON_SENT_CALLBACKS.append(cb)


def _uid_hash(uid: str) -> str:
    return hashlib.sha256((uid or "").encode("utf-8")).hexdigest()[:32]


def _sched_dir(uid: str) -> Path:
    return config.ACCOUNTS_DIR / _uid_hash(uid) / "scheduled"


def _queue_path(uid: str) -> Path:
    return _sched_dir(uid) / "queue.json"


def _index_path() -> Path:
    return config.ADMIN_DIR / "scheduled_index.json"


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


def _public_job(job: dict) -> dict:
    return {
        "id": job["id"],
        "caption": job.get("caption") or "",
        "preset": job.get("preset"),
        "recipients": job.get("recipients") or [],
        "private": bool(job.get("private")),
        "sendAt": int(job.get("sendAt") or 0),
        "createdAt": int(job.get("createdAt") or 0),
        "sentAt": int(job.get("sentAt") or 0) or None,
        "status": job.get("status") or "pending",
        "error": job.get("error") or None,
        "momentId": job.get("momentId") or None,
        "imageUrl": f"/api/scheduled/{job['id']}/image" if job.get("hasImage") else None,
    }


def enqueue_job(
    uid: str,
    image_bytes: bytes,
    *,
    send_at_ms: int,
    caption: str = "",
    preset: Optional[str] = None,
    overlay_meta: Optional[dict] = None,
    recipients: Optional[list[str]] = None,
    private: bool = False,
) -> dict:
    u = (uid or "").strip()
    if not u:
        raise ValueError("Thiếu mã người dùng.")
    if not image_bytes:
        raise ValueError("Thiếu ảnh để hẹn giờ đăng.")
    now_ms = int(time.time() * 1000)
    if send_at_ms < now_ms - 5_000:
        raise ValueError("Thời gian hẹn giờ phải nằm trong tương lai.")
    if send_at_ms > now_ms + MAX_SCHEDULE_AHEAD_MS:
        raise ValueError("Chỉ hỗ trợ hẹn giờ trước tối đa 30 ngày.")

    job_id = f"sch_{now_ms}_{secrets.token_hex(4)}"
    folder = _sched_dir(u)
    img_path = folder / f"{job_id}.jpg"

    with _LOCK:
        queue = _read_json(_queue_path(u), [])
        if not isinstance(queue, list):
            queue = []
        pending_count = sum(1 for j in queue if isinstance(j, dict) and j.get("status") == "pending")
        if pending_count >= MAX_PENDING_PER_USER:
            raise ValueError(f"Bạn đã có tối đa {MAX_PENDING_PER_USER} khoảnh khắc đang chờ hẹn giờ.")

        folder.mkdir(parents=True, exist_ok=True)
        img_path.write_bytes(image_bytes)

        job = {
            "id": job_id,
            "uid": u,
            "caption": (caption or "").strip()[:300],
            "preset": (preset or "").strip() or None,
            "overlayMeta": overlay_meta if isinstance(overlay_meta, dict) else None,
            "recipients": [str(r).strip() for r in (recipients or []) if str(r).strip()][:60],
            "private": bool(private),
            "sendAt": int(send_at_ms),
            "createdAt": now_ms,
            "sentAt": 0,
            "status": "pending",
            "error": None,
            "momentId": None,
            "hasImage": True,
        }
        queue.insert(0, job)
        queue = queue[:60]
        _atomic_write_json(_queue_path(u), queue)

        idx = _read_json(_index_path(), [])
        if not isinstance(idx, list):
            idx = []
        idx.append({"id": job_id, "uid": u, "sendAt": int(send_at_ms)})
        _atomic_write_json(_index_path(), idx)

    state_sync.mark_dirty(urgent=True)
    return _public_job(job)


def list_jobs(uid: str) -> list[dict]:
    u = (uid or "").strip()
    if not u:
        return []
    with _LOCK:
        queue = _read_json(_queue_path(u), [])
    if not isinstance(queue, list):
        return []
    items = [_public_job(j) for j in queue if isinstance(j, dict) and j.get("id")]
    items.sort(key=lambda j: (0 if j["status"] == "pending" else 1, j["sendAt"] if j["status"] == "pending" else -j["sendAt"]))
    return items


def get_job_image(uid: str, job_id: str) -> Optional[bytes]:
    u = (uid or "").strip()
    jid = (job_id or "").strip()
    if not u or not jid or "/" in jid or "\\" in jid or ".." in jid:
        return None
    path = _sched_dir(u) / f"{jid}.jpg"
    if not path.is_file():
        return None
    try:
        return path.read_bytes()
    except OSError:
        return None


def cancel_job(uid: str, job_id: str) -> bool:
    u = (uid or "").strip()
    jid = (job_id or "").strip()
    if not u or not jid:
        return False
    removed = False
    with _LOCK:
        queue = _read_json(_queue_path(u), [])
        if isinstance(queue, list):
            next_q = []
            for j in queue:
                if isinstance(j, dict) and j.get("id") == jid:
                    removed = True
                    continue
                next_q.append(j)
            if removed:
                _atomic_write_json(_queue_path(u), next_q)
        idx = _read_json(_index_path(), [])
        if isinstance(idx, list):
            next_idx = [e for e in idx if not (isinstance(e, dict) and e.get("id") == jid)]
            if len(next_idx) != len(idx):
                _atomic_write_json(_index_path(), next_idx)
        img_path = _sched_dir(u) / f"{jid}.jpg"
        try:
            img_path.unlink(missing_ok=True)
        except OSError:
            pass
    if removed:
        state_sync.mark_dirty(urgent=True)
    return removed


def process_due_jobs(
    now_ms: Optional[int] = None,
    provider_resolver: Optional[Callable[[str], object]] = None,
) -> int:
    """Dispatch all due scheduled moments where sendAt <= now_ms. Returns count processed."""
    now = int(now_ms if now_ms is not None else time.time() * 1000)
    resolver = provider_resolver or store.get_provider_for_uid

    with _LOCK:
        idx = _read_json(_index_path(), [])
        if not isinstance(idx, list) or not idx:
            return 0
        due = [e for e in idx if isinstance(e, dict) and int(e.get("sendAt") or 0) <= now]

    if not due:
        return 0

    processed = 0
    done_ids: set[str] = set()

    for entry in due:
        jid = str(entry.get("id") or "")
        uid = str(entry.get("uid") or "")
        if not jid or not uid:
            done_ids.add(jid)
            continue

        job = None
        img_bytes = None
        with _LOCK:
            queue = _read_json(_queue_path(uid), [])
            if isinstance(queue, list):
                for item in queue:
                    if isinstance(item, dict) and item.get("id") == jid:
                        job = copy.deepcopy(item)
                        break
            if job and job.get("status") == "pending":
                img_path = _sched_dir(uid) / f"{jid}.jpg"
                if img_path.is_file():
                    try:
                        img_bytes = img_path.read_bytes()
                    except OSError:
                        img_bytes = None

        if not job or job.get("status") != "pending":
            done_ids.add(jid)
            continue

        status = "failed"
        error_msg = None
        moment_id = None
        sent_at = 0

        if not img_bytes:
            error_msg = "Không tìm thấy tệp ảnh đã hẹn giờ."
        else:
            prov = resolver(uid)
            if prov is None:
                error_msg = "Phiên đăng nhập đã hết hạn trước giờ hẹn. Hãy đăng nhập lại."
            else:
                try:
                    posted = prov.post_moment(
                        img_bytes,
                        None,
                        job.get("caption") or "",
                        job.get("preset"),
                        job.get("recipients") or [],
                        private=bool(job.get("private")),
                        overlay_meta=job.get("overlayMeta"),
                    )
                    moment_id = str((posted or {}).get("id") or "")
                    status = "sent"
                    sent_at = int(time.time() * 1000)
                    admin_store.record_event(uid, "photo")
                except Exception as exc:
                    error_msg = str(exc)[:220] or "Lỗi khi tự động đăng khoảnh khắc."

        with _LOCK:
            queue = _read_json(_queue_path(uid), [])
            if isinstance(queue, list):
                for item in queue:
                    if isinstance(item, dict) and item.get("id") == jid:
                        item["status"] = status
                        item["error"] = error_msg
                        item["momentId"] = moment_id
                        item["sentAt"] = sent_at
                        break
                _atomic_write_json(_queue_path(uid), queue)

        done_ids.add(jid)
        processed += 1
        if status == "sent":
            for cb in list(_ON_SENT_CALLBACKS):
                try:
                    cb(uid, {"id": jid, "momentId": moment_id, "caption": job.get("caption") or ""})
                except Exception as exc:
                    log.debug("Scheduled on-sent hook failed: %s", exc)

    if done_ids:
        with _LOCK:
            idx = _read_json(_index_path(), [])
            if isinstance(idx, list):
                next_idx = [e for e in idx if str((e or {}).get("id") or "") not in done_ids]
                _atomic_write_json(_index_path(), next_idx)
        state_sync.mark_dirty(urgent=True)

    return processed


def _worker_loop() -> None:
    log.info("Scheduled Locket worker started (poll=%.0fs)", POLL_INTERVAL_SECONDS)
    while not _STOP.wait(POLL_INTERVAL_SECONDS):
        try:
            process_due_jobs()
        except Exception as exc:
            log.warning("Scheduled Locket worker cycle failed: %s", exc)


def start() -> None:
    global _THREAD
    if os.environ.get("LOCKET_DISABLE_SCHEDULER") == "1":
        return
    if _THREAD is not None and _THREAD.is_alive():
        return
    _STOP.clear()
    _THREAD = threading.Thread(target=_worker_loop, name="locket-scheduler", daemon=True)
    _THREAD.start()


def stop() -> None:
    global _THREAD
    _STOP.set()
    t = _THREAD
    _THREAD = None
    if t is not None and t.is_alive():
        t.join(timeout=2.0)
