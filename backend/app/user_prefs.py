"""Per-account synced user preferences, Streak Restoration days, opt-in friend distances,
and web-submitted Weekly Rollcall posts.

Stored under `config.ACCOUNTS_DIR/<uid_hash>/prefs.json` and `config.ADMIN_DIR/rollcall_local.json`
so everything is automatically AES-encrypted and synced to Private Hugging Face Dataset.
"""
from __future__ import annotations

import copy
import hashlib
import json
import logging
import math
import os
import re
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from . import config, state_sync

log = logging.getLogger(__name__)

_LOCK = threading.RLock()
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VALID_THEMES = frozenset({
    "classic", "gold_luxe", "berry", "coquette", "midnight", "matcha",
    "sand", "olive", "sage", "film35", "polaroid",
})

DEFAULT_PREFS: dict = {
    "cameraTheme": "classic",
    "appIcon": "classic",
    "watermark": True,
    "ghostView": False,
    "filmDateStamp": False,
    "closeFriends": [],
    "restoredDays": [],
    "hidden_moments": [],
    "hiddenMoments": [],
    "lastLocation": None,
    "updatedAt": 0,
}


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


def _uid_hash(uid: str) -> str:
    return hashlib.sha256((uid or "").encode("utf-8")).hexdigest()[:32]


def _prefs_path(uid: str) -> Path:
    return config.ACCOUNTS_DIR / _uid_hash(uid) / "prefs.json"


def _rollcall_path() -> Path:
    return config.ADMIN_DIR / "rollcall_local.json"


def _sanitize_groups(raw: object) -> list[dict]:
    if not isinstance(raw, list):
        return []
    out: list[dict] = []
    seen_names: set[str] = set()
    for item in raw[:12]:
        if not isinstance(item, dict):
            continue
        gid = re.sub(r"[^a-zA-Z0-9_-]", "", str(item.get("id") or ""))[:32] or f"g{len(out)+1}"
        name = str(item.get("name") or "").strip()[:24]
        uids_raw = item.get("uids")
        if not name or not isinstance(uids_raw, list):
            continue
        uids = list(dict.fromkeys(str(u).strip()[:64] for u in uids_raw if isinstance(u, str) and u.strip()))[:60]
        if not uids:
            continue
        key = name.lower()
        if key in seen_names:
            continue
        seen_names.add(key)
        out.append({"id": gid, "name": name, "uids": uids})
    return out


def _sanitize_restored_days(raw: object) -> list[str]:
    if not isinstance(raw, list):
        return []
    out = []
    seen: set[str] = set()
    for d in raw:
        s = str(d or "").strip()
        if _ISO_DATE_RE.match(s) and s not in seen:
            seen.add(s)
            out.append(s)
    out.sort()
    return out[-30:]


def _sanitize_location(raw: object) -> Optional[dict]:
    if raw is None:
        return None
    if not isinstance(raw, dict):
        return None
    try:
        lat = float(raw.get("lat"))
        lon = float(raw.get("lon"))
    except (TypeError, ValueError):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    return {
        "lat": round(lat, 4),
        "lon": round(lon, 4),
        "city": str(raw.get("city") or "").strip()[:64],
        "updatedAt": int(raw.get("updatedAt") or time.time() * 1000),
    }


def _sanitize_hidden_moments(raw: object) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for mid in raw:
        s = str(mid or "").strip()[:120]
        if s and s not in seen:
            seen.add(s)
            out.append(s)
    return out[-500:]


def _merge_prefs(raw: object) -> dict:
    base = copy.deepcopy(DEFAULT_PREFS)
    if not isinstance(raw, dict):
        return base
    theme = str(raw.get("cameraTheme") or "classic").strip()
    base["cameraTheme"] = theme if theme in VALID_THEMES else "classic"
    icon = re.sub(r"[^a-zA-Z0-9_-]", "", str(raw.get("appIcon") or "classic"))[:40]
    base["appIcon"] = icon or "classic"
    base["watermark"] = bool(raw.get("watermark", True))
    base["ghostView"] = bool(raw.get("ghostView", False))
    base["filmDateStamp"] = bool(raw.get("filmDateStamp", False))
    base["closeFriends"] = _sanitize_groups(raw.get("closeFriends"))
    base["restoredDays"] = _sanitize_restored_days(raw.get("restoredDays"))
    hidden_raw = raw.get("hidden_moments") if "hidden_moments" in raw else raw.get("hiddenMoments")
    hidden = _sanitize_hidden_moments(hidden_raw)
    base["hidden_moments"] = hidden
    base["hiddenMoments"] = hidden
    base["lastLocation"] = _sanitize_location(raw.get("lastLocation"))
    base["updatedAt"] = int(raw.get("updatedAt") or 0)
    return base


def get_prefs(uid: str) -> dict:
    u = (uid or "").strip()
    if not u:
        return copy.deepcopy(DEFAULT_PREFS)
    with _LOCK:
        return _merge_prefs(_read_json(_prefs_path(u), DEFAULT_PREFS))


def update_prefs(uid: str, patch: dict) -> dict:
    u = (uid or "").strip()
    if not u:
        return copy.deepcopy(DEFAULT_PREFS)
    with _LOCK:
        cur = _merge_prefs(_read_json(_prefs_path(u), DEFAULT_PREFS))
        if isinstance(patch, dict):
            if "cameraTheme" in patch:
                cur["cameraTheme"] = patch["cameraTheme"]
            if "appIcon" in patch:
                cur["appIcon"] = patch["appIcon"]
            if "watermark" in patch:
                cur["watermark"] = bool(patch["watermark"])
            if "ghostView" in patch:
                cur["ghostView"] = bool(patch["ghostView"])
            if "filmDateStamp" in patch:
                cur["filmDateStamp"] = bool(patch["filmDateStamp"])
            if "closeFriends" in patch:
                cur["closeFriends"] = patch["closeFriends"]
            if "hidden_moments" in patch:
                cur["hidden_moments"] = patch["hidden_moments"]
                cur["hiddenMoments"] = patch["hidden_moments"]
            elif "hiddenMoments" in patch:
                cur["hidden_moments"] = patch["hiddenMoments"]
                cur["hiddenMoments"] = patch["hiddenMoments"]
            if "lastLocation" in patch:
                cur["lastLocation"] = patch["lastLocation"]
        merged = _merge_prefs(cur)
        merged["updatedAt"] = int(time.time() * 1000)
        _atomic_write_json(_prefs_path(u), merged)
    state_sync.mark_dirty()
    return merged


def hide_moment(uid: str, moment_id: str) -> list[str]:
    u = (uid or "").strip()
    mid = (moment_id or "").strip()[:120]
    if not u or not mid:
        return []
    with _LOCK:
        cur = _merge_prefs(_read_json(_prefs_path(u), DEFAULT_PREFS))
        items = list(cur["hidden_moments"])
        if mid not in items:
            items.append(mid)
        clean = _sanitize_hidden_moments(items)
        cur["hidden_moments"] = clean
        cur["hiddenMoments"] = clean
        cur["updatedAt"] = int(time.time() * 1000)
        _atomic_write_json(_prefs_path(u), cur)
    state_sync.mark_dirty(urgent=True)
    return clean


def unhide_moment(uid: str, moment_id: str) -> list[str]:
    u = (uid or "").strip()
    mid = (moment_id or "").strip()[:120]
    if not u or not mid:
        return []
    with _LOCK:
        cur = _merge_prefs(_read_json(_prefs_path(u), DEFAULT_PREFS))
        clean = _sanitize_hidden_moments([x for x in cur["hidden_moments"] if x != mid])
        cur["hidden_moments"] = clean
        cur["hiddenMoments"] = clean
        cur["updatedAt"] = int(time.time() * 1000)
        _atomic_write_json(_prefs_path(u), cur)
    state_sync.mark_dirty(urgent=True)
    return clean


def get_restored_days(uid: str) -> list[str]:
    return get_prefs(uid).get("restoredDays") or []


def restore_streak_day(uid: str, day_iso: Optional[str] = None, tz_minutes: int = 0) -> tuple[str, list[str]]:
    """Record a restored date (default: yesterday in user's local timezone) for Gold Streak Restoration."""
    u = (uid or "").strip()
    if not u:
        raise ValueError("Thiếu mã người dùng.")
    now_local = datetime.now(timezone.utc) + timedelta(minutes=tz_minutes)
    today_date = now_local.date()
    if day_iso:
        raw = day_iso.strip()
        if not _ISO_DATE_RE.match(raw):
            raise ValueError("Ngày khôi phục không hợp lệ (YYYY-MM-DD).")
        target_date = datetime.strptime(raw, "%Y-%m-%d").date()
        delta = (today_date - target_date).days
        if delta < 0 or delta > 14:
            raise ValueError("Chỉ có thể khôi phục chuỗi trong vòng 14 ngày gần nhất.")
    else:
        target_date = today_date - timedelta(days=1)

    target_iso = target_date.isoformat()
    with _LOCK:
        cur = _merge_prefs(_read_json(_prefs_path(u), DEFAULT_PREFS))
        days = set(cur["restoredDays"])
        days.add(target_iso)
        cur["restoredDays"] = _sanitize_restored_days(list(days))
        cur["updatedAt"] = int(time.time() * 1000)
        _atomic_write_json(_prefs_path(u), cur)
    state_sync.mark_dirty(urgent=True)
    return target_iso, cur["restoredDays"]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return 6371.0 * 2.0 * math.asin(min(1.0, math.sqrt(a)))


def friend_distances(uid: str, lat: float, lon: float, friends: list[dict], *, share: bool = True, city: str = "") -> list[dict]:
    """Optionally persist caller's approximate coordinates and compute distances to opted-in friends."""
    if share and uid:
        update_prefs(uid, {"lastLocation": {"lat": lat, "lon": lon, "city": city, "updatedAt": int(time.time() * 1000)}})
    out = []
    cutoff_ms = int((time.time() - 30 * 86400) * 1000)
    for f in friends or []:
        fuid = str(f.get("uid") or "").strip()
        if not fuid or fuid == uid:
            continue
        fprefs = get_prefs(fuid)
        loc = fprefs.get("lastLocation")
        if not loc or int(loc.get("updatedAt") or 0) < cutoff_ms:
            continue
        km = round(haversine_km(lat, lon, float(loc["lat"]), float(loc["lon"])), 1)
        out.append({
            "user": f,
            "km": km,
            "city": loc.get("city") or "",
            "updatedAt": loc.get("updatedAt") or 0,
        })
    out.sort(key=lambda r: r["km"])
    return out


# ------------------------------------------------------------------ Web Weekly Rollcall posts
def add_rollcall_post(user: dict, image: str, caption: str = "", moment_id: str = "") -> dict:
    now_ms = int(time.time() * 1000)
    post = {
        "id": f"rcw_{moment_id or now_ms}",
        "uid": str((user or {}).get("uid") or ""),
        "user": {
            "uid": str((user or {}).get("uid") or ""),
            "name": str((user or {}).get("name") or "Bạn"),
            "firstName": str((user or {}).get("firstName") or ""),
            "username": str((user or {}).get("username") or ""),
            "avatar": (user or {}).get("avatar"),
            "badge": (user or {}).get("badge"),
        },
        "image": image,
        "caption": (caption or "").strip()[:200],
        "createdAt": now_ms,
        "source": "web",
    }
    cutoff = now_ms - 14 * 86400 * 1000
    with _LOCK:
        rows = _read_json(_rollcall_path(), [])
        if not isinstance(rows, list):
            rows = []
        rows = [r for r in rows if isinstance(r, dict) and int(r.get("createdAt") or 0) >= cutoff]
        rows.insert(0, post)
        rows = rows[:120]
        _atomic_write_json(_rollcall_path(), rows)
    state_sync.mark_dirty()
    return post


def list_rollcall_posts(allowed_uids: set[str]) -> list[dict]:
    cutoff = int((time.time() - 14 * 86400) * 1000)
    with _LOCK:
        rows = _read_json(_rollcall_path(), [])
    if not isinstance(rows, list):
        return []
    out = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        uid = str(r.get("uid") or (r.get("user") or {}).get("uid") or "")
        if uid in allowed_uids and int(r.get("createdAt") or 0) >= cutoff and r.get("image"):
            out.append(copy.deepcopy(r))
    return out[:30]


# ------------------------------------------------------------------ Lockscreen Wallpaper tokens (for iOS Shortcuts)
def _wallpaper_index_path() -> Path:
    return config.ADMIN_DIR / "wallpaper_tokens.json"


def _load_wp_index() -> dict:
    raw = _read_json(_wallpaper_index_path(), {})
    return raw if isinstance(raw, dict) else {}


def get_or_create_wallpaper_token(uid: str) -> str:
    """Return a stable revocable token mapping to `uid` for iOS Shortcuts lockscreen wallpaper fetches."""
    u = (uid or "").strip()
    if not u:
        raise ValueError("Thiếu mã người dùng.")
    with _LOCK:
        idx = _load_wp_index()
        for tok, owner in idx.items():
            if owner == u and isinstance(tok, str) and len(tok) >= 16:
                return tok
        tok = secrets.token_urlsafe(24)
        idx[tok] = u
        _atomic_write_json(_wallpaper_index_path(), idx)
    state_sync.mark_dirty()
    return tok


def rotate_wallpaper_token(uid: str) -> str:
    """Revoke previous wallpaper token(s) for `uid` and issue a fresh token."""
    u = (uid or "").strip()
    if not u:
        raise ValueError("Thiếu mã người dùng.")
    with _LOCK:
        idx = _load_wp_index()
        idx = {tok: owner for tok, owner in idx.items() if owner != u}
        tok = secrets.token_urlsafe(24)
        idx[tok] = u
        _atomic_write_json(_wallpaper_index_path(), idx)
    state_sync.mark_dirty()
    return tok


def resolve_wallpaper_token(token: str) -> Optional[str]:
    t = (token or "").strip()
    if not t or len(t) < 16 or len(t) > 128:
        return None
    with _LOCK:
        idx = _load_wp_index()
        owner = idx.get(t)
        return str(owner).strip() if owner else None
