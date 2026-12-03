"""Locket web backend: a thin, credential-holding API in front of the locketlam SDK."""
from __future__ import annotations

import asyncio
import hashlib
import importlib.util
import io
import json
import logging
import os
import shutil
import tempfile
import threading
import time
import weakref
import zipfile
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from . import cache as disk_cache
from . import captions, config, scheduler, state_sync, tools, user_prefs, video, wallpaper, webpush
from .admin_routes import is_request_admin, router as admin_router
from .admin_store import admin_store
from .providers.base import AuthExpired, Provider, ProviderError
from .providers.live import LiveProvider
from .sessions import provider_identity, store

config.configure_logging()
log = logging.getLogger(__name__)


def _has_h2() -> bool:
    return importlib.util.find_spec("h2") is not None


_HTTP2 = _has_h2()
_media_clients: weakref.WeakKeyDictionary = weakref.WeakKeyDictionary()
_thumb_sems: weakref.WeakKeyDictionary = weakref.WeakKeyDictionary()
_thumb_locks: weakref.WeakKeyDictionary = weakref.WeakKeyDictionary()


def _get_media_client() -> httpx.AsyncClient:
    """Shared async HTTP/2 keep-alive client per event loop for streaming Locket media."""
    loop = asyncio.get_running_loop()
    client = _media_clients.get(loop)
    if client is None or client.is_closed:
        client = httpx.AsyncClient(
            http2=_HTTP2,
            follow_redirects=False,
            timeout=httpx.Timeout(20.0, connect=10.0),
            limits=httpx.Limits(max_connections=40, max_keepalive_connections=20),
        )
        _media_clients[loop] = client
    return client


async def _close_media_client() -> None:
    loop = asyncio.get_running_loop()
    client = _media_clients.pop(loop, None)
    if client is not None and not client.is_closed:
        await client.aclose()


class _SelectiveGZipMiddleware:
    """Compress JSON/text responses while skipping binary media proxy streams."""

    def __init__(self, app, minimum_size: int = 500):
        self.app = app
        self.gzip = GZipMiddleware(app, minimum_size=minimum_size)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("path", "") not in ("/api/media", "/api/thumb", "/api/memories/export"):
            await self.gzip(scope, receive, send)
            return
        await self.app(scope, receive, send)


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    await run_in_threadpool(state_sync.start)
    await run_in_threadpool(admin_store.reload_from_disk)
    scheduler.register_on_sent_hook(
        lambda uid, info: webpush.send_push_to_uid(
            uid,
            "Đã đăng Locket hẹn giờ!",
            info.get("caption") or "Khoảnh khắc hẹn giờ của bạn vừa được chia sẻ lên Locket.",
            url="/",
            tag="locket-scheduled",
        )
    )
    await run_in_threadpool(scheduler.start)
    try:
        yield
    finally:
        await run_in_threadpool(scheduler.stop)
        await _close_media_client()
        await run_in_threadpool(admin_store.flush)
        await run_in_threadpool(state_sync.stop)


app = FastAPI(title="Locket Web", docs_url=None, redoc_url=None, openapi_url=None, lifespan=_lifespan)
app.add_middleware(_SelectiveGZipMiddleware, minimum_size=500)


# --------------------------------------------------------------------------- plumbing
@app.middleware("http")
async def security_headers(request: Request, call_next):
    path = request.url.path
    is_api = path.startswith("/api/")
    if is_api and request.method not in ("GET", "HEAD", "OPTIONS"):
        # Cookies are SameSite=Strict; the custom header adds a second CSRF barrier,
        # since a cross-site form cannot set it.
        if request.headers.get("x-locket-client") != "web":
            return JSONResponse({"error": "Yêu cầu không hợp lệ."}, status_code=403)
    t0 = time.perf_counter() if is_api else 0.0
    try:
        response = await call_next(request)
    except Exception as exc:
        if is_api:
            admin_store.record_request(
                request.method,
                path,
                500,
                (time.perf_counter() - t0) * 1000.0,
                detail=f"{type(exc).__name__}: {exc}",
            )
        raise
    if is_api and path != "/api/health":
        admin_store.record_request(
            request.method,
            path,
            response.status_code,
            (time.perf_counter() - t0) * 1000.0,
            detail=getattr(request.state, "err_detail", ""),
        )
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; "
        "img-src 'self' blob: data: https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.locketcamera.com https://locket-img.appspot.com https://lh3.googleusercontent.com https://*.mzstatic.com https://*.scdn.co https://*.dzcdn.net; "
        "media-src 'self' blob: https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.locketcamera.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; "
        "script-src 'self'; "
        "connect-src 'self' https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.locketcamera.com https://locket-img.appspot.com https://lh3.googleusercontent.com; "
        "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    )
    if is_api:
        response.headers.setdefault("Cache-Control", "no-store")
    elif path.startswith("/assets/"):
        # Vite file names carry a content hash: cache them for good (the service worker precaches them too)
        response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
    elif path.startswith(("/icons/", "/splash/", "/booth/")):
        response.headers.setdefault("Cache-Control", "public, max-age=86400")
    else:
        # index.html, sw.js and the manifest must be revalidated so updates reach installed apps
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


@app.exception_handler(ProviderError)
async def provider_error_handler(request: Request, exc: ProviderError):
    if exc.status >= 500:
        request.state.err_detail = exc.message
        log.warning("Provider error %s on %s %s: %s", exc.status, request.method, request.url.path, exc.message)
    body = {"error": exc.message}
    if getattr(exc, "unavailable", False):
        body["unavailable"] = True
    response = JSONResponse(body, status_code=exc.status)
    if isinstance(exc, AuthExpired):
        store.destroy(request.cookies.get(config.COOKIE_NAME))
        response.delete_cookie(config.COOKIE_NAME, path="/")
    return response


def _is_caller_admin(request: Request, provider: Optional[Provider] = None) -> bool:
    if is_request_admin(request)[0]:
        return True
    if provider is not None:
        uid, email = provider_identity(provider)
        if config.is_admin_identity(uid, email):
            return True
    return False


def _require_feature(request: Request, provider: Provider, flag: str, label: str) -> None:
    if admin_store.feature_enabled(flag):
        return
    if _is_caller_admin(request, provider):
        return
    raise HTTPException(status_code=403, detail=f"Tính năng {label} đang được quản trị viên tạm tắt.")


def current(request: Request) -> Provider:
    sid = request.cookies.get(config.COOKIE_NAME)
    provider = store.get(sid)
    if provider is None:
        raise HTTPException(status_code=401, detail="Chưa đăng nhập")
    uid, email = provider_identity(provider)
    is_adm = _is_caller_admin(request, provider)
    if not is_adm:
        if uid or email:
            ban = admin_store.is_banned(uid, email)
            if ban:
                store.destroy(sid)
                reason = f" Lý do: {ban['reason']}" if ban.get("reason") else ""
                raise HTTPException(status_code=403, detail=f"Tài khoản của bạn đã bị hạn chế truy cập.{reason}")
        if admin_store.is_maintenance():
            raise HTTPException(status_code=503, detail=admin_store.maintenance_message())
    if uid:
        admin_store.touch_user(uid, email=email)
    return provider


@app.exception_handler(HTTPException)
async def http_error_handler(request: Request, exc: HTTPException):
    if exc.status_code >= 500:
        request.state.err_detail = exc.detail if isinstance(exc.detail, str) else f"HTTP {exc.status_code}"
    return JSONResponse({"error": exc.detail if isinstance(exc.detail, str) else "Lỗi"}, status_code=exc.status_code)


VAULT_COOKIE = f"{config.COOKIE_NAME}_vault"
ICON_COOKIE = f"{config.COOKIE_NAME}_icon"
MAX_SAVED_ACCOUNTS = 5


def _set_cookie(response: Response, request: Request, sid: str) -> None:
    response.set_cookie(
        config.COOKIE_NAME, sid, max_age=config.SESSION_MAX_AGE, httponly=True, samesite="strict",
        secure=config.COOKIE_SECURE or request.url.scheme == "https", path="/",
    )


def _valid_sid_token(token: str) -> bool:
    return bool(token) and 16 <= len(token) <= 96 and all(ch.isalnum() or ch in "-_" for ch in token)


def _read_vault_sids(request: Request) -> list[str]:
    """Return opaque session IDs saved in THIS browser's HttpOnly vault cookie (+ active cookie)."""
    out: list[str] = []
    seen: set[str] = set()
    active_sid = (request.cookies.get(config.COOKIE_NAME) or "").strip()
    raw_vault = (request.cookies.get(VAULT_COOKIE) or "").strip()
    candidates = [active_sid] + (raw_vault.split(",") if raw_vault else [])
    for tok in candidates:
        s = tok.strip()
        if _valid_sid_token(s) and s not in seen:
            seen.add(s)
            out.append(s)
        if len(out) >= MAX_SAVED_ACCOUNTS:
            break
    return out


def _set_vault_cookie(response: Response, request: Request, sids: list[str]) -> None:
    clean: list[str] = []
    seen: set[str] = set()
    for tok in sids:
        s = (tok or "").strip()
        if _valid_sid_token(s) and s not in seen and store.get(s) is not None:
            seen.add(s)
            clean.append(s)
        if len(clean) >= MAX_SAVED_ACCOUNTS:
            break
    if not clean:
        response.delete_cookie(VAULT_COOKIE, path="/")
        return
    response.set_cookie(
        VAULT_COOKIE, ",".join(clean), max_age=config.SESSION_MAX_AGE, httponly=True, samesite="strict",
        secure=config.COOKIE_SECURE or request.url.scheme == "https", path="/",
    )


_attempts: dict = defaultdict(deque)
_attempts_lock = threading.Lock()


def _client_ip(request: Request) -> str:
    xff = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if xff:
        return xff[:64]
    xri = (request.headers.get("x-real-ip") or "").strip()
    if xri:
        return xri[:64]
    return request.client.host if request.client else "?"


def _throttle(request: Request, limit: int = 8, window: int = 300) -> None:
    key = _client_ip(request)
    now = time.time()
    with _attempts_lock:
        if len(_attempts) > 2000:
            stale = [k for k, q in _attempts.items() if not q or now - q[-1] > window]
            for k in stale:
                _attempts.pop(k, None)
        bucket = _attempts[key]
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(status_code=429, detail="Bạn thử đăng nhập quá nhiều lần. Đợi vài phút rồi thử lại.")
        bucket.append(now)


def _read_upload(upload: UploadFile, limit: int) -> bytes:
    data = upload.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail="Tệp quá lớn.")
    return data


def _save_upload_temp(upload: UploadFile, limit: int, prefix: str = "locket-upload-") -> Path:
    """Stream a large upload to a temporary file in 256 KB chunks instead of buffering it in RAM."""
    fd, raw_path = tempfile.mkstemp(prefix=prefix)
    path = Path(raw_path)
    total = 0
    try:
        with os.fdopen(fd, "wb") as fh:
            while True:
                chunk = upload.file.read(256 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > limit:
                    raise HTTPException(status_code=413, detail="Tệp quá lớn.")
                fh.write(chunk)
    except BaseException:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass
        raise
    return path


def _clean_image(data: bytes, max_side: int = 1440, fmt: str = "JPEG") -> bytes:
    """Decode, fix orientation, drop metadata (EXIF/GPS) and re-encode fast before upload."""
    try:
        img = Image.open(io.BytesIO(data))
        # Fast-path: client already sent a clean square WebP <= max_side with no EXIF rotation
        if (
            fmt == "WEBP"
            and img.format == "WEBP"
            and img.width <= max_side
            and img.height <= max_side
            and not img.getexif()
            and len(data) <= 600 * 1024
        ):
            return data
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Ảnh không hợp lệ.") from exc
    img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    if fmt == "WEBP":
        # method=2 is ~6x faster than method=6 on shared Render vCPUs with near-identical visual quality
        img.save(out, "WEBP", quality=86, method=2)
    else:
        img.save(out, "JPEG", quality=88)
    return out.getvalue()


# --------------------------------------------------------------------------- auth
class LoginBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)
    inviteCode: str = Field(default="", max_length=64)
    keepSession: bool = False


class SwitchAccountBody(BaseModel):
    uid: str = Field(min_length=1, max_length=128)


def _apply_gold_profile(
    user: Optional[dict],
    *,
    uid: str,
    email: str,
    is_admin: bool,
) -> dict:
    """Attach unified 3-tier Locket Gold fields (`isGold`, `goldSource`, `gold`, `badge`, `goldSince`)."""
    enriched = dict(user or {})
    username = str(enriched.get("username") or "").strip()
    native_badge = enriched.get("badge")
    official_gold = bool(enriched.get("officialGold"))
    official_since = str(enriched.get("officialGoldSince") or "")
    gold = admin_store.gold_info(
        uid,
        email,
        username=username,
        is_admin=is_admin,
        native_badge=native_badge,
        official_gold=official_gold,
        official_since=official_since,
    )
    pub_badge, pub_since = admin_store.resolve_public_badge(
        uid,
        email,
        username=username,
        is_admin=is_admin,
        native_badge=native_badge,
        official_gold=official_gold,
        official_since=official_since,
    )
    enriched["gold"] = gold
    enriched["isGold"] = bool(gold["active"])
    enriched["goldSource"] = gold["source"]
    enriched["badge"] = pub_badge
    if pub_badge == "locket_gold" and pub_since:
        enriched["goldSince"] = pub_since
    return enriched


@app.get("/api/session")
def get_session(request: Request, response: Response):
    sid = request.cookies.get(config.COOKIE_NAME)
    provider = store.get(sid)
    if provider is None:
        return {"authenticated": False}
    user = provider.me()
    uid, email = provider_identity(provider)
    uid = uid or str((user or {}).get("uid") or "")
    email = email or str((user or {}).get("email") or "")
    is_adm = is_request_admin(request)[0] or config.is_admin_identity(uid, email)
    if not is_adm:
        ban = admin_store.is_banned(uid, email)
        if ban:
            store.destroy(sid)
            response.delete_cookie(config.COOKIE_NAME, path="/")
            return {"authenticated": False, "banned": True, "reason": ban.get("reason") or ""}
    if uid:
        admin_store.touch_user(uid, user_info=user, email=email)
    enriched = _apply_gold_profile(user, uid=uid, email=email, is_admin=is_adm)
    out = {"authenticated": True, "user": enriched}
    if is_adm:
        out["isAdmin"] = True
    return out


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request, response: Response):
    _throttle(request)
    email_clean = body.email.strip()
    is_adm_pre = is_request_admin(request)[0] or config.is_admin_identity(None, email_clean)
    pre_err = admin_store.check_pre_login(email_clean, is_admin=is_adm_pre)
    if pre_err is not None:
        raise HTTPException(status_code=pre_err[0], detail=pre_err[1])

    old_sid = (request.cookies.get(config.COOKIE_NAME) or "").strip()
    vault_sids = _read_vault_sids(request)
    if not body.keepSession and old_sid:
        store.destroy(old_sid)
        vault_sids = [s for s in vault_sids if s != old_sid]

    sid = store.new_id()
    folder = store.folder(sid)
    provider = LiveProvider(folder)
    try:
        user = provider.login(email_clean, body.password)
    except Exception:
        provider.logout()
        shutil.rmtree(folder, ignore_errors=True)
        raise

    uid = str((user or {}).get("uid") or "") or provider_identity(provider)[0]
    is_adm = is_adm_pre or config.is_admin_identity(uid, email_clean)
    post_err, used_invite = admin_store.check_and_consume_login_access(
        uid, email_clean, body.inviteCode.strip(), is_admin=is_adm,
    )
    if post_err is not None:
        provider.logout()
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=post_err[0], detail=post_err[1])

    # Replace any stale saved session in THIS browser's vault for the same uid so accounts never duplicate
    deduped_vault: list[str] = []
    for existing_sid in vault_sids:
        existing_prov = store.get(existing_sid)
        if existing_prov is None:
            continue
        ex_uid, _ = provider_identity(existing_prov)
        if uid and ex_uid == uid:
            store.destroy(existing_sid)
            continue
        deduped_vault.append(existing_sid)

    store.register(sid, provider)
    next_vault = [sid] + deduped_vault
    if len(next_vault) > MAX_SAVED_ACCOUNTS:
        for evicted in next_vault[MAX_SAVED_ACCOUNTS:]:
            store.destroy(evicted)
        next_vault = next_vault[:MAX_SAVED_ACCOUNTS]

    _set_cookie(response, request, sid)
    _set_vault_cookie(response, request, next_vault)
    client_ip = _client_ip(request)
    admin_store.record_login(user, email=email_clean, ip=client_ip, invited=used_invite)
    enriched = _apply_gold_profile(user, uid=uid, email=email_clean, is_admin=is_adm)
    out = {"authenticated": True, "user": enriched}
    if is_adm:
        out["isAdmin"] = True
    return out


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    cur_sid = (request.cookies.get(config.COOKIE_NAME) or "").strip()
    remaining = [s for s in _read_vault_sids(request) if s != cur_sid]
    store.destroy(cur_sid)
    response.delete_cookie(config.COOKIE_NAME, path="/")
    _set_vault_cookie(response, request, remaining)
    # drop friends' photos / videos that /api/media let the browser cache privately on this device
    response.headers["Clear-Site-Data"] = '"cache"'
    return {"ok": True}


@app.get("/api/auth/accounts")
def list_saved_accounts(request: Request, response: Response, p: Provider = Depends(current)):
    """List saved Locket accounts strictly scoped to THIS browser's HttpOnly vault cookie."""
    active_sid = (request.cookies.get(config.COOKIE_NAME) or "").strip()
    vault_sids = _read_vault_sids(request)
    accounts: list[dict] = []
    valid_sids: list[str] = []
    seen_uids: set[str] = set()
    for sid in vault_sids:
        prov = store.get(sid)
        if prov is None:
            continue
        try:
            u = prov.me(refresh=False)
        except Exception:
            continue
        uid, email = provider_identity(prov)
        uid = uid or str((u or {}).get("uid") or "")
        email = email or str((u or {}).get("email") or "")
        if not uid or uid in seen_uids:
            continue
        is_adm = is_request_admin(request)[0] or config.is_admin_identity(uid, email)
        if not is_adm and admin_store.is_banned(uid, email):
            continue
        seen_uids.add(uid)
        valid_sids.append(sid)
        enriched = _apply_gold_profile(u, uid=uid, email=email, is_admin=is_adm)
        accounts.append({
            "uid": uid,
            "name": enriched.get("name") or enriched.get("firstName") or email or "Locket",
            "firstName": enriched.get("firstName") or "",
            "username": enriched.get("username") or "",
            "email": email,
            "avatar": enriched.get("avatar"),
            "badge": enriched.get("badge"),
            "isGold": bool(enriched.get("isGold")),
            "goldSource": enriched.get("goldSource"),
            "active": sid == active_sid,
        })
    if valid_sids:
        _set_vault_cookie(response, request, valid_sids)
    return {"accounts": accounts}


@app.post("/api/auth/switch")
def switch_saved_account(body: SwitchAccountBody, request: Request, response: Response, p: Provider = Depends(current)):
    """Switch active HttpOnly session cookie to another saved account from THIS browser's vault."""
    target_uid = body.uid.strip()
    vault_sids = _read_vault_sids(request)
    chosen_sid = None
    chosen_prov = None
    for sid in vault_sids:
        prov = store.get(sid)
        if prov is None:
            continue
        uid, _ = provider_identity(prov)
        if not uid:
            try:
                uid = str((prov.me(refresh=False) or {}).get("uid") or "")
            except Exception:
                uid = ""
        if uid == target_uid:
            chosen_sid = sid
            chosen_prov = prov
            break
    if chosen_sid is None or chosen_prov is None:
        raise HTTPException(status_code=404, detail="Phiên của tài khoản này không còn trên thiết bị. Hãy đăng nhập lại.")
    user = chosen_prov.me(refresh=False)
    uid, email = provider_identity(chosen_prov)
    uid = uid or str((user or {}).get("uid") or "")
    email = email or str((user or {}).get("email") or "")
    is_adm = is_request_admin(request)[0] or config.is_admin_identity(uid, email)
    if not is_adm:
        ban = admin_store.is_banned(uid, email)
        if ban:
            store.destroy(chosen_sid)
            _set_vault_cookie(response, request, [s for s in vault_sids if s != chosen_sid])
            reason = f" Lý do: {ban['reason']}" if ban.get("reason") else ""
            raise HTTPException(status_code=403, detail=f"Tài khoản này đã bị hạn chế truy cập.{reason}")
        if admin_store.is_maintenance():
            raise HTTPException(status_code=503, detail=admin_store.maintenance_message())
    if uid:
        admin_store.touch_user(uid, user_info=user, email=email)
    _set_cookie(response, request, chosen_sid)
    reordered = [chosen_sid] + [s for s in vault_sids if s != chosen_sid]
    _set_vault_cookie(response, request, reordered)
    enriched = _apply_gold_profile(user, uid=uid, email=email, is_admin=is_adm)
    out = {"authenticated": True, "user": enriched}
    if is_adm:
        out["isAdmin"] = True
    return out


@app.delete("/api/auth/accounts/{target_uid}")
def remove_saved_account(target_uid: str, request: Request, response: Response, p: Provider = Depends(current)):
    """Remove a saved session from THIS browser's vault cookie and destroy it on the server."""
    active_sid = (request.cookies.get(config.COOKIE_NAME) or "").strip()
    vault_sids = _read_vault_sids(request)
    removed_sid = None
    for sid in vault_sids:
        prov = store.get(sid)
        if prov is None:
            continue
        uid, _ = provider_identity(prov)
        if not uid:
            try:
                uid = str((prov.me(refresh=False) or {}).get("uid") or "")
            except Exception:
                uid = ""
        if uid == target_uid.strip():
            removed_sid = sid
            break
    if removed_sid is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên tài khoản cần gỡ.")
    store.destroy(removed_sid)
    remaining = [s for s in vault_sids if s != removed_sid]
    _set_vault_cookie(response, request, remaining)
    signed_out = removed_sid == active_sid
    if signed_out:
        response.delete_cookie(config.COOKIE_NAME, path="/")
    return {"ok": True, "signedOut": signed_out}


# --------------------------------------------------------------------------- account
class NameBody(BaseModel):
    firstName: str = Field(min_length=1, max_length=40)
    lastName: str = Field(default="", max_length=40)


class BirthdateBody(BaseModel):
    birthdate: str = Field(min_length=10, max_length=10)


class PasswordBody(BaseModel):
    newPassword: str = Field(min_length=6, max_length=128)


class EmailBody(BaseModel):
    email: str = Field(min_length=5, max_length=254)


class ToggleBody(BaseModel):
    enabled: bool


class FeedbackBody(BaseModel):
    category: str = Field(default="suggestion", max_length=32)
    title: str = Field(default="", max_length=120)
    message: str = Field(min_length=2, max_length=1500)
    meta: Optional[dict] = None


_fb_attempts: dict = defaultdict(deque)
_fb_lock = threading.Lock()


def _enrich_me(user: dict, request: Request, provider: Provider) -> dict:
    uid, email = provider_identity(provider)
    uid = uid or str((user or {}).get("uid") or "")
    email = email or str((user or {}).get("email") or "")
    is_adm = _is_caller_admin(request, provider)
    if uid and isinstance(user, dict):
        admin_store.touch_user(uid, user_info=user, email=email)
    return _apply_gold_profile(user, uid=uid, email=email, is_admin=is_adm)


def _with_public_badges(obj):
    """Return a copy of payload with every nested user/peer dict enriched with public Locket Gold badge."""
    if isinstance(obj, list):
        return [_with_public_badges(item) for item in obj]
    if isinstance(obj, dict):
        if "uid" in obj and ("name" in obj or "firstName" in obj or "username" in obj or "avatar" in obj):
            enriched = admin_store.enrich_user_public(obj)
            for k, v in list(enriched.items()):
                if isinstance(v, (dict, list)):
                    enriched[k] = _with_public_badges(v)
            return enriched
        return {k: _with_public_badges(v) if isinstance(v, (dict, list)) else v for k, v in obj.items()}
    return obj


@app.get("/api/me")
def me(request: Request, refresh: bool = True, p: Provider = Depends(current)):
    return _enrich_me(p.me(refresh=refresh), request, p)


@app.post("/api/me/gold/restore")
def restore_gold_purchase(request: Request, p: Provider = Depends(current)):
    """Force-refresh profile & Firestore subscription status from upstream Locket API ('Khôi phục đơn hàng')."""
    enriched = _enrich_me(p.me(refresh=True), request, p)
    return {
        "ok": True,
        "restored": bool(enriched.get("isGold")),
        "isGold": bool(enriched.get("isGold")),
        "goldSource": enriched.get("goldSource"),
        "user": enriched,
    }


@app.patch("/api/me")
def update_me(body: NameBody, request: Request, p: Provider = Depends(current)):
    return _enrich_me(p.update_name(body.firstName.strip(), body.lastName.strip()), request, p)


@app.patch("/api/me/birthdate")
def update_birthdate(body: BirthdateBody, request: Request, p: Provider = Depends(current)):
    raw = body.birthdate.strip()
    try:
        dt = datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Ngày sinh không hợp lệ (định dạng YYYY-MM-DD).") from exc
    today = datetime.now(timezone.utc).date()
    if dt.year < 1905 or dt > today:
        raise HTTPException(status_code=422, detail="Năm sinh không hợp lệ.")
    return _enrich_me(p.update_birthdate(raw), request, p)


@app.patch("/api/me/email")
def update_email(body: EmailBody, request: Request, p: Provider = Depends(current)):
    clean = body.email.strip()
    if "@" not in clean or "." not in clean.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Địa chỉ email không hợp lệ.")
    return _enrich_me(p.update_email(clean), request, p)


@app.post("/api/me/badge")
def update_gold_badge(body: ToggleBody, request: Request, p: Provider = Depends(current)):
    me_info = _enrich_me(p.me(), request, p)
    if not (me_info.get("gold") or {}).get("active"):
        raise HTTPException(status_code=403, detail="Cần quyền Locket Gold VIP để bật huy hiệu này.")
    uid, email = provider_identity(p)
    uid = uid or str(me_info.get("uid") or "")
    email = email or str(me_info.get("email") or "")
    admin_store.set_gold_badge_visible(uid, body.enabled, email=email)
    res = p.update_badge("locket_gold" if body.enabled else None)
    return {
        "ok": True,
        "badge": "locket_gold" if body.enabled else None,
        "badgeVisible": bool(body.enabled),
        "syncedUpstream": bool((res or {}).get("syncedUpstream")),
    }


class StreakRestoreBody(BaseModel):
    date: Optional[str] = Field(default=None, max_length=10)
    tz: int = Field(default=0, ge=-840, le=840)


class HideMomentBody(BaseModel):
    momentId: str = Field(min_length=1, max_length=120)


@app.get("/api/me/prefs")
def get_my_prefs(request: Request, response: Response, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    prefs = user_prefs.get_prefs(uid)
    custom = user_prefs.get_custom_app_icon_info(uid)
    if custom:
        uh, icon_id = custom
        prefs["appIconUrls"] = {
            "uidHash": uh,
            "iconId": icon_id,
            "url180": f"/pwa-icon/{uh}/{icon_id}/180.png",
            "url192": f"/pwa-icon/{uh}/{icon_id}/192.png",
            "url512": f"/pwa-icon/{uh}/{icon_id}/512.png",
            "manifestUrl": f"/manifest.webmanifest?v={icon_id}",
        }
        expected_cookie = f"{uh}:{icon_id}"
        if request.cookies.get(ICON_COOKIE) != expected_cookie:
            response.set_cookie(
                ICON_COOKIE,
                expected_cookie,
                max_age=365 * 86400,
                httponly=False,
                samesite="lax",
                secure=config.COOKIE_SECURE or request.url.scheme == "https",
                path="/",
            )
    return prefs


@app.put("/api/me/prefs")
def put_my_prefs(patch: dict, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    return user_prefs.update_prefs(uid, patch)


@app.post("/api/me/app-icon")
def upload_custom_app_icon(
    request: Request,
    response: Response,
    icon_id: str = Form("classic"),
    image: Optional[UploadFile] = File(None),
    p: Provider = Depends(current),
):
    """Save the user's chosen PWA Home Screen icon PNG on the server and set a cookie so
    `/` (`apple-touch-icon`) and `/manifest.webmanifest` serve the real custom icon immediately."""
    me_info = _enrich_me(p.me(), request, p)
    uid, _ = provider_identity(p)
    uid = uid or str(me_info.get("uid") or "")
    has_gold = bool((me_info.get("gold") or {}).get("active"))
    clean_id = (icon_id or "classic").strip() or "classic"
    if clean_id != "classic" and not has_gold:
        raise HTTPException(status_code=403, detail="Cần quyền Locket Gold để đổi biểu tượng ứng dụng.")
    png_bytes = _read_upload(image, 2 * 1024 * 1024) if (image is not None and clean_id != "classic") else None
    try:
        info = user_prefs.save_custom_app_icon(uid, clean_id, png_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    secure_cookie = config.COOKIE_SECURE or request.url.scheme == "https"
    if info.get("custom") and info.get("uidHash"):
        response.set_cookie(
            ICON_COOKIE,
            f"{info['uidHash']}:{info['iconId']}",
            max_age=365 * 86400,
            httponly=False,
            samesite="lax",
            secure=secure_cookie,
            path="/",
        )
    else:
        response.delete_cookie(ICON_COOKIE, path="/")
    return {"ok": True, **info}


def _resolve_request_app_icon(request: Request) -> Optional[tuple[str, str]]:
    """Resolve (uid_hash, icon_id) for dynamic PWA icon / manifest / apple-touch-icon injection."""
    sid = request.cookies.get(config.COOKIE_NAME)
    if sid:
        prov = store.get(sid)
        if prov is not None:
            uid, _ = provider_identity(prov)
            if not uid:
                try:
                    uid = str((prov.me() or {}).get("uid") or "")
                except Exception:
                    uid = ""
            if uid:
                info = user_prefs.get_custom_app_icon_info(uid)
                if info:
                    return info
    raw_cookie = (request.cookies.get(ICON_COOKIE) or "").strip()
    if ":" in raw_cookie:
        uh, icon_id = raw_cookie.split(":", 1)
        if user_prefs.has_custom_app_icon(uh, icon_id):
            return uh, icon_id
    return None


@app.get("/pwa-icon/{uid_hash_str}/{icon_id}/{size}.png")
def serve_pwa_custom_icon(uid_hash_str: str, icon_id: str, size: int):
    """Public immutable PNG endpoint for iOS apple-touch-icon & Android WebAPK manifest icons."""
    if size not in (180, 192, 512):
        raise HTTPException(status_code=404, detail="Not found")
    data = user_prefs.load_custom_app_icon(uid_hash_str, icon_id, size)
    if data:
        return Response(data, media_type="image/png", headers={"Cache-Control": "public, max-age=31536000, immutable"})
    fallback_name = "apple-touch-icon.png" if size == 180 else f"icon-{size}.png"
    fallback_path = config.FRONTEND_DIR / "icons" / fallback_name
    if fallback_path.is_file():
        return FileResponse(fallback_path, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})
    raise HTTPException(status_code=404, detail="Icon not found")


@app.get("/manifest.webmanifest")
def serve_dynamic_manifest(request: Request):
    """Serve PWA manifest dynamically patched with the user's chosen Home Screen icon."""
    manifest_path = config.FRONTEND_DIR / "manifest.webmanifest"
    if not manifest_path.is_file():
        manifest_path = Path(__file__).resolve().parents[2] / "frontend" / "public" / "manifest.webmanifest"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception:
        manifest = {
            "id": "/",
            "name": "Locket Web",
            "short_name": "Locket",
            "start_url": "/?source=pwa",
            "scope": "/",
            "display": "standalone",
            "background_color": "#000000",
            "theme_color": "#000000",
            "icons": [
                {"src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                {"src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            ],
        }
    custom = _resolve_request_app_icon(request)
    if custom:
        uh, icon_id = custom
        url192 = f"/pwa-icon/{uh}/{icon_id}/192.png"
        url512 = f"/pwa-icon/{uh}/{icon_id}/512.png"
        manifest["icons"] = [
            {"src": url192, "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": url512, "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": url512, "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ]
        if isinstance(manifest.get("shortcuts"), list):
            for sc in manifest["shortcuts"]:
                if isinstance(sc, dict):
                    sc["icons"] = [{"src": url192, "sizes": "192x192", "type": "image/png"}]
    return JSONResponse(
        manifest,
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-store", "Vary": "Cookie"},
    )


@app.post("/api/me/hidden-moments")
def hide_my_moment(body: HideMomentBody, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    hidden = user_prefs.hide_moment(uid, body.momentId)
    return {"ok": True, "hidden_moments": hidden, "hiddenMoments": hidden}


@app.delete("/api/me/hidden-moments/{moment_id}")
def unhide_my_moment(moment_id: str, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    hidden = user_prefs.unhide_moment(uid, moment_id)
    return {"ok": True, "hidden_moments": hidden, "hiddenMoments": hidden}


@app.post("/api/me/streak-restore")
def restore_my_streak(body: StreakRestoreBody, request: Request, p: Provider = Depends(current)):
    me_info = _enrich_me(p.me(), request, p)
    if not (me_info.get("gold") or {}).get("active"):
        raise HTTPException(status_code=403, detail="Tính năng Khôi phục chuỗi chỉ dành cho thành viên Locket Gold.")
    uid, _ = provider_identity(p)
    uid = uid or str(me_info.get("uid") or "")
    try:
        restored_date, days = user_prefs.restore_streak_day(uid, body.date, tz_minutes=body.tz)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    stats_out = None
    try:
        stats_out = p.stats(tz_minutes=body.tz)
    except Exception:
        stats_out = None
    return {"ok": True, "restoredDate": restored_date, "restoredDays": days, "stats": stats_out}


@app.get("/api/rollcall")
def get_rollcall(refresh: bool = False, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    upstream = p.rollcall(force=refresh) or []
    allowed = {uid} if uid else set()
    try:
        fr = p.friends() or {}
        for f in fr.get("friends") or []:
            if f.get("uid"):
                allowed.add(str(f["uid"]))
    except Exception:
        pass
    local_posts = user_prefs.list_rollcall_posts(allowed)
    merged = list(local_posts)
    seen = {str(x.get("id") or "") for x in merged}
    for item in upstream:
        iid = str((item or {}).get("id") or "")
        if iid not in seen:
            merged.append(item)
            seen.add(iid)
    merged.sort(key=lambda x: int((x or {}).get("createdAt") or 0), reverse=True)
    return _with_public_badges({"posts": merged[:30]})


@app.post("/api/rollcall")
def post_rollcall(
    request: Request,
    image: Optional[UploadFile] = File(None),
    momentId: str = Form(""),
    caption: str = Form(""),
    p: Provider = Depends(current),
):
    me_info = _enrich_me(p.me(), request, p)
    clean_cap = (caption or "").strip()[:200]
    img_url = ""
    posted_mid = ""
    if image is not None:
        raw_img = _clean_image(_read_upload(image, config.MAX_IMAGE_BYTES), 1020, "WEBP")
        rc_caption = f"Rollcall tuần · {clean_cap}" if clean_cap else "Rollcall tuần"
        posted = p.post_moment(raw_img, None, rc_caption[:300], None, [], private=False)
        img_url = str((posted or {}).get("image") or "")
        posted_mid = str((posted or {}).get("id") or "")
        uid, _ = provider_identity(p)
        admin_store.record_event(uid, "photo")
    elif momentId.strip():
        m = p.moment(momentId.strip())
        img_url = str((m or {}).get("image") or "")
        posted_mid = str((m or {}).get("id") or momentId.strip())
    else:
        raise HTTPException(status_code=422, detail="Hãy chụp hoặc chọn ảnh cho bài Rollcall tuần.")
    if not img_url:
        raise HTTPException(status_code=502, detail="Không lấy được ảnh bài Rollcall.")
    post = user_prefs.add_rollcall_post(me_info, img_url, clean_cap or "Rollcall tuần của mình", posted_mid)
    return _with_public_badges({"ok": True, "post": post})


@app.get("/api/friends/distances")
def get_friend_distances(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    share: bool = True,
    city: str = Query(default="", max_length=64),
    p: Provider = Depends(current),
):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    fr = (p.friends() or {}).get("friends") or []
    rows = user_prefs.friend_distances(uid, lat, lon, fr, share=share, city=city)
    return _with_public_badges({"distances": rows, "shared": bool(share)})


@app.get("/api/filters")
def get_server_filters(p: Provider = Depends(current)):
    return {"filters": p.server_filters()}


@app.post("/api/me/password")
def change_password(body: PasswordBody, p: Provider = Depends(current)):
    return p.change_password(body.newPassword)


@app.post("/api/me/password-reset")
def password_reset(p: Provider = Depends(current)):
    return p.send_password_reset()


@app.post("/api/me/avatar")
def update_avatar(request: Request, image: UploadFile = File(...), p: Provider = Depends(current)):
    return _enrich_me(p.update_avatar(_clean_image(_read_upload(image, config.MAX_IMAGE_BYTES), 720)), request, p)


@app.post("/api/me/notifications")
def notifications(body: ToggleBody, p: Provider = Depends(current)):
    return p.set_notifications(body.enabled)


@app.post("/api/feedback")
def submit_feedback(body: FeedbackBody, request: Request, p: Provider = Depends(current)):
    uid, email = provider_identity(p)
    key = uid or _client_ip(request)
    now = time.time()
    with _fb_lock:
        bucket = _fb_attempts[key]
        while bucket and now - bucket[0] > 600:
            bucket.popleft()
        if len(bucket) >= 10:
            raise HTTPException(status_code=429, detail="Bạn vừa gửi nhiều phản hồi liên tiếp. Vui lòng thử lại sau ít phút.")
        bucket.append(now)
    user_info = dict(p.me() or {})
    if uid and not user_info.get("uid"):
        user_info["uid"] = uid
    if email and not user_info.get("email"):
        user_info["email"] = email
    try:
        item = admin_store.submit_feedback(
            user=user_info,
            category=body.category,
            title=body.title,
            message=body.message,
            meta=body.meta,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"ok": True, "id": item["id"]}


# --------------------------------------------------------------------------- moments
class ReactBody(BaseModel):
    emoji: str = Field(min_length=1, max_length=32)


@app.get("/api/captions")
def get_captions(p: Provider = Depends(current)):
    return {"presets": captions.presets()}


@app.get("/api/feed")
async def feed(
    before: Optional[str] = Query(default=None, max_length=80),
    limit: int = Query(default=30, ge=1, le=60),
    refresh: bool = False,
    p: Provider = Depends(current),
):
    """One page of the moment history, newest first. Pre-warms 128/360 WebP thumbs for newest 15 moments in background."""
    data = await run_in_threadpool(p.feed, before, limit, refresh)
    result = _with_public_badges(data)
    if not before and isinstance(result, dict):
        urls = _extract_warm_image_urls(result.get("moments") or [], limit=15)
        if urls:
            asyncio.create_task(_prewarm_thumbnails(urls))
    return result


@app.get("/api/memories")
async def memories(
    before: Optional[str] = Query(default=None, max_length=80),
    limit: int = Query(default=60, ge=1, le=120),
    kind: str = Query(default="all", pattern="^(all|photo|video)$"),
    author: Optional[str] = Query(default=None, max_length=64),
    q: str = Query(default="", max_length=100),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    tz: int = Query(default=0, ge=-840, le=840, description="browser UTC offset in minutes"),
    p: Provider = Depends(current),
):
    """The whole synced history, newest first, filtered by type / author / period / text, with facet counts."""
    data = await run_in_threadpool(
        lambda: p.memories(
            before=before,
            limit=limit,
            kind=kind,
            author=author or None,
            q=q.strip(),
            year=year,
            month=month if year else None,
            tz_minutes=tz,
        )
    )
    result = _with_public_badges(data)
    if not before and isinstance(result, dict):
        urls = _extract_warm_image_urls(result.get("moments") or [], limit=15)
        if urls:
            asyncio.create_task(_prewarm_thumbnails(urls))
    return result


class ExportBody(BaseModel):
    ids: list[str] = Field(default_factory=list, max_length=60)
    author: Optional[str] = Field(default=None, max_length=64)


@app.get("/api/memories/stats")
def memories_stats(
    tz: int = Query(default=0, ge=-840, le=840, description="browser UTC offset in minutes"),
    p: Provider = Depends(current),
):
    return p.stats(tz_minutes=tz)


def _unlink_silent(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


@app.post("/api/memories/export")
async def memories_export(body: ExportBody, request: Request, p: Provider = Depends(current)):
    """Download up to 60 of the authenticated user's synced moments (or a specific friend's album) as an uncompressed ZIP archive."""
    _require_feature(request, p, "zipExport", "Xuất ZIP Kỷ niệm")
    ids = list(body.ids or [])
    if not ids and body.author:
        mem_page = await run_in_threadpool(lambda: p.memories(author=body.author.strip(), limit=60))
        ids = [str(m.get("id") or "") for m in (mem_page.get("moments") or []) if isinstance(m, dict) and m.get("id")][:60]
    if not ids:
        raise HTTPException(status_code=422, detail="Chưa có khoảnh khắc nào để xuất ZIP.")
    targets = await run_in_threadpool(p.export_targets, ids)
    if not targets:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoảnh khắc nào để tải xuống.")

    client = _get_media_client()
    sem = asyncio.Semaphore(4)

    async def fetch_one(item: dict):
        url = item["url"]
        parsed = urlparse(url)
        if parsed.scheme != "https" or not _host_allowed(parsed.hostname or "") or parsed.port not in (None, 443):
            return None
        async with sem:
            try:
                async with client.stream("GET", url) as resp:
                    if resp.status_code != 200:
                        return None
                    ctype = (resp.headers.get("content-type") or "").lower()
                    if not ctype.startswith(("image/", "video/")) or "svg" in ctype:
                        return None
                    limit = 12 * 1024 * 1024 if item["is_video"] else config.MAX_IMAGE_BYTES
                    buf = bytearray()
                    async for chunk in resp.aiter_bytes(64 * 1024):
                        buf.extend(chunk)
                        if len(buf) > limit:
                            return None
                    ext = "mp4" if item["is_video"] else ("webp" if "webp" in ctype else "png" if "png" in ctype else "jpg")
                    ts = item.get("createdAt") or 0
                    stamp = datetime.fromtimestamp(ts / 1000, tz=timezone.utc).strftime("%Y%m%d-%H%M%S") if ts else "moment"
                    safe_id = "".join(ch for ch in item["id"] if ch.isalnum() or ch in "-_")[:24] or "item"
                    return f"{stamp}_{safe_id}.{ext}", bytes(buf)
            except httpx.HTTPError:
                return None

    results = await asyncio.gather(*(fetch_one(t) for t in targets))
    files = [r for r in results if r is not None]
    if not files:
        raise HTTPException(status_code=502, detail="Không tải được tệp nào từ máy chủ ảnh.")

    fd, tmp_name = tempfile.mkstemp(prefix="locket-export-", suffix=".zip")
    os.close(fd)
    zip_path = Path(tmp_name)

    def _write_zip():
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
            used_names: set[str] = set()
            for name, data in files:
                final_name = name
                n = 2
                while final_name in used_names:
                    stem, _, ext = name.rpartition(".")
                    final_name = f"{stem}_{n}.{ext}"
                    n += 1
                used_names.add(final_name)
                zf.writestr(final_name, data)

    try:
        await run_in_threadpool(_write_zip)
    except BaseException:
        _unlink_silent(zip_path)
        raise

    filename = f"locket-memories-{datetime.now(timezone.utc).strftime('%Y%m%d')}.zip"
    uid, _ = provider_identity(p)
    admin_store.record_event(uid, "export")
    return FileResponse(
        zip_path,
        media_type="application/zip",
        filename=filename,
        background=BackgroundTask(_unlink_silent, zip_path),
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/moments")
def post_moment(
    request: Request,
    image: Optional[UploadFile] = File(None),
    video: Optional[UploadFile] = File(None),
    caption: str = Form(""),
    preset: str = Form(""),
    overlay_meta: str = Form(""),
    recipients: str = Form("[]"),
    private: bool = Form(False),
    from_booth: bool = Form(False),
    video_mirror: bool = Form(False),
    video_start: float = Form(0.0, ge=0, le=36000),
    video_length: float = Form(0.0, ge=0, le=60),
    p: Provider = Depends(current),
):
    if from_booth:
        _require_feature(request, p, "photobooth", "Photobooth")
        if video is not None:
            _require_feature(request, p, "boothVideo", "Video động Photobooth")
    try:
        targets = json.loads(recipients or "[]")
        assert isinstance(targets, list) and all(isinstance(t, str) and len(t) < 64 for t in targets)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Danh sách người nhận không hợp lệ.") from exc
    if preset and not captions.is_valid(preset):
        raise HTTPException(status_code=422, detail="Kiểu chú thích không hợp lệ.")
    parsed_meta = None
    if overlay_meta:
        try:
            raw_meta = json.loads(overlay_meta)
            assert isinstance(raw_meta, dict)
            parsed_meta = captions.sanitize_overlay_meta(raw_meta)
        except Exception as exc:
            raise HTTPException(status_code=422, detail="Dữ liệu kiểu chú thích không hợp lệ.") from exc
    # Locket's own photos are 1020x1020 WebP
    if image is None and video is None:
        raise HTTPException(status_code=422, detail="Chưa có ảnh hoặc video để đăng.")
    # a library clip the browser cannot decode comes without a still: the SDK extracts one from the video
    image_bytes = _clean_image(_read_upload(image, config.MAX_IMAGE_BYTES), 1020, "WEBP") if image is not None else None
    video_path = _save_upload_temp(video, config.MAX_VIDEO_BYTES, prefix="locket-vid-up-") if video is not None else None
    try:
        result = p.post_moment(image_bytes, video_path, caption.strip()[:300], preset or None,
                               [] if private else targets[:200], private=private, mirror_video=video_mirror,
                               video_start=video_start, video_length=video_length, overlay_meta=parsed_meta)
        uid, _ = provider_identity(p)
        admin_store.record_event(uid, "video" if video_path is not None else "photo")
        if from_booth:
            admin_store.record_event(uid, "photobooth")
        return _with_public_badges(result)
    finally:
        if video_path is not None:
            try:
                video_path.unlink(missing_ok=True)
            except OSError:
                pass


@app.delete("/api/moments/{moment_id}")
def delete_moment(moment_id: str, p: Provider = Depends(current)):
    p.delete_moment(moment_id)
    return {"ok": True}


@app.post("/api/moments/{moment_id}/react")
def react(moment_id: str, body: ReactBody, p: Provider = Depends(current)):
    return {"ok": True, **(p.react(moment_id, body.emoji) or {})}


@app.post("/api/moments/{moment_id}/view")
def view(moment_id: str, p: Provider = Depends(current)):
    p.mark_viewed(moment_id)
    return {"ok": True}


@app.get("/api/moments/{moment_id}")
def moment(moment_id: str, p: Provider = Depends(current)):
    return _with_public_badges(p.moment(moment_id))


@app.get("/api/moments/{moment_id}/activity")
def activity(moment_id: str, p: Provider = Depends(current)):
    return _with_public_badges(p.activity(moment_id))


@app.get("/api/moments/{moment_id}/comments")
def comments(moment_id: str, p: Provider = Depends(current)):
    return _with_public_badges(p.comments(moment_id))


class CommentBody(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    to: Optional[str] = Field(default=None, max_length=64)


@app.post("/api/moments/{moment_id}/comments")
def add_comment(moment_id: str, body: CommentBody, p: Provider = Depends(current)):
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Bình luận trống.")
    return _with_public_badges(p.add_comment(moment_id, text, body.to))


# --------------------------------------------------------------------------- friends
class UidBody(BaseModel):
    uid: str = Field(min_length=1, max_length=64)


@app.get("/api/friends")
def friends(p: Provider = Depends(current)):
    return _with_public_badges(p.friends())


@app.get("/api/friends/lookup")
def lookup(username: str = Query(min_length=1, max_length=64), p: Provider = Depends(current)):
    cleaned = username.strip().lstrip("@").rsplit("/", 1)[-1]
    if not cleaned or not all(ch.isalnum() or ch in "._-" for ch in cleaned):
        raise HTTPException(status_code=422, detail="Tên người dùng không hợp lệ.")
    user = p.lookup(cleaned)
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng này.")
    return _with_public_badges(user)


@app.post("/api/friends/requests")
def send_request(body: UidBody, p: Provider = Depends(current)):
    p.send_request(body.uid)
    return {"ok": True}


@app.post("/api/friends/{uid}/accept")
def accept(uid: str, p: Provider = Depends(current)):
    p.accept_request(uid)
    return {"ok": True}


@app.delete("/api/friends/{uid}")
def remove_friend(uid: str, p: Provider = Depends(current)):
    p.remove_friend(uid)
    return {"ok": True}


@app.post("/api/friends/{uid}/block")
def block(uid: str, p: Provider = Depends(current)):
    p.block(uid)
    return {"ok": True}


@app.post("/api/friends/{uid}/unblock")
def unblock(uid: str, p: Provider = Depends(current)):
    p.unblock(uid)
    return {"ok": True}


@app.post("/api/friends/{uid}/decline")
def decline(uid: str, p: Provider = Depends(current)):
    p.delete_request(uid, "incoming")
    return {"ok": True}


@app.post("/api/friends/{uid}/cancel")
def cancel(uid: str, p: Provider = Depends(current)):
    p.delete_request(uid, "outgoing")
    return {"ok": True}


@app.get("/api/friends/{uid}/profile")
def friend_profile(uid: str, p: Provider = Depends(current)):
    if not uid.isalnum() or len(uid) > 64:
        raise HTTPException(status_code=422, detail="Mã người dùng không hợp lệ.")
    return _with_public_badges(p.friend_profile(uid))


# --------------------------------------------------------------------------- chat
class MessageBody(BaseModel):
    text: str = Field(default="", max_length=1000)
    momentId: Optional[str] = Field(default=None, max_length=64)


class ReadBody(BaseModel):
    conversationId: Optional[str] = Field(default=None, max_length=64)
    receipt: bool = True


class MessageReactBody(BaseModel):
    emoji: Optional[str] = Field(default=None, max_length=32)


class NotifReadBody(BaseModel):
    ids: list[str] = Field(default_factory=list, max_length=500)
    all: bool = False


@app.get("/api/notifications")
def notifications_list(refresh: bool = False, p: Provider = Depends(current)):
    """Notifications assembled from real Locket events (Locket has no inbox API of its own)."""
    return _with_public_badges(p.notifications(refresh=refresh))


@app.post("/api/notifications/read")
def notifications_read(body: NotifReadBody, p: Provider = Depends(current)):
    return p.mark_notifications(body.ids, everything=body.all)


@app.get("/api/conversations")
def conversations(request: Request, p: Provider = Depends(current)):
    _require_feature(request, p, "chat", "Tin nhắn")
    return _with_public_badges({"conversations": p.conversations()})


@app.get("/api/chats/{peer_uid}")
def messages(request: Request, peer_uid: str, limit: int = Query(default=50, ge=1, le=200), before: Optional[int] = Query(default=None, ge=0),
             p: Provider = Depends(current)):
    """Messages with one friend, oldest -> newest. `before` (ms, from `nextBefore`) pages back through history."""
    _require_feature(request, p, "chat", "Tin nhắn")
    return p.messages(peer_uid, limit=limit, before=before)


@app.websocket("/api/chats/{peer_uid}/live")
async def chat_live(ws: WebSocket, peer_uid: str):
    """Relay of Locket's realtime chat socket. The browser cannot attach the Firebase token to a WebSocket
    (and must never see it), so the server opens the upstream connection and forwards every event."""
    origin = urlparse(ws.headers.get("origin") or "")
    if origin.netloc and origin.netloc != ws.headers.get("host"):
        await ws.close(code=4403)                      # cross-site socket: refuse
        return
    provider = store.get(ws.cookies.get(config.COOKIE_NAME))
    if provider is None or not hasattr(provider, "realtime_target"):
        await ws.close(code=4401)
        return
    import websockets
    try:
        url, headers = await run_in_threadpool(provider.realtime_target, peer_uid)
    except ProviderError:
        await ws.close(code=4401)
        return
    await ws.accept()
    try:
        async with websockets.connect(url, additional_headers=headers, open_timeout=15, ping_interval=25) as upstream:
            await ws.send_json({"type": "ready"})

            async def pump_up():
                async for raw in upstream:
                    try:
                        data = json.loads(raw)
                    except (TypeError, ValueError):
                        data = None
                    await ws.send_json({"type": "event", "data": data})

            async def pump_down():
                while True:
                    msg = await ws.receive_text()      # the browser only sends keep-alives
                    if msg == "ping":
                        await ws.send_json({"type": "pong"})

            done, pending = await asyncio.wait([asyncio.create_task(pump_up()), asyncio.create_task(pump_down())],
                                               return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            for task in done:
                if task.exception() and not isinstance(task.exception(), WebSocketDisconnect):
                    raise task.exception()
            if any(isinstance(t.exception(), WebSocketDisconnect) for t in done):
                return                                 # the browser left: nothing more to do
    except WebSocketDisconnect:
        return
    except Exception as exc:                           # upstream refused or dropped
        log.warning("Realtime chat relay dropped (%s): %s", type(exc).__name__, exc)
        try:
            await ws.send_json({"type": "error", "message": f"Mất kết nối thời gian thực với Locket ({type(exc).__name__})."})
        except Exception:
            pass
    try:
        await ws.close(code=1011)
    except Exception:
        pass


@app.post("/api/chats/{peer_uid}")
def send_message(peer_uid: str, body: MessageBody, request: Request, p: Provider = Depends(current)):
    _require_feature(request, p, "chat", "Tin nhắn")
    text = body.text.strip()
    if not text and not body.momentId:
        raise HTTPException(status_code=422, detail="Tin nhắn trống.")
    result = p.send_message(peer_uid, text, body.momentId)
    uid, _ = provider_identity(p)
    admin_store.record_event(uid, "message")
    return result


@app.post("/api/chats/{peer_uid}/read")
def mark_read(peer_uid: str, body: ReadBody, p: Provider = Depends(current)):
    p.mark_read(peer_uid, body.conversationId, body.receipt)
    return {"ok": True}


@app.put("/api/conversations/{conversation_id}/messages/{message_id}/reaction")
def react_message(conversation_id: str, message_id: str, body: MessageReactBody, p: Provider = Depends(current)):
    p.react_message(conversation_id, message_id, body.emoji)
    return {"ok": True}


@app.delete("/api/conversations/{conversation_id}/messages/{message_id}")
def delete_message(conversation_id: str, message_id: str, p: Provider = Depends(current)):
    p.delete_message(conversation_id, message_id)
    return {"ok": True}


# --------------------------------------------------------------------------- media
def _host_allowed(host: str) -> bool:
    host = (host or "").lower()
    return host in config.MEDIA_HOST_ALLOWLIST or host.endswith(config.MEDIA_HOST_SUFFIX_ALLOWLIST)


THUMB_WIDTHS = (128, 360)
THUMB_CACHE_HEADER = "private, max-age=2592000, immutable"
MEDIA_CACHE_HEADER = "private, max-age=2592000, immutable"
_warming_urls: set[str] = set()


def _extract_warm_image_urls(moments: list, limit: int = 15) -> list[str]:
    """Extract up to `limit` unique allowed upstream image URLs from feed/memories moments for pre-warming."""
    out: list[str] = []
    seen: set[str] = set()
    for m in moments or []:
        if not isinstance(m, dict):
            continue
        raw = str(m.get("rawImage") or "").strip()
        if not raw:
            img = str(m.get("image") or "").strip()
            if img.startswith(("/api/media", "/api/thumb")):
                qs = parse_qs(urlparse(img).query)
                raw = (qs.get("u") or [""])[0].strip()
            else:
                raw = img
        if not raw or raw in seen:
            continue
        parsed = urlparse(raw)
        if parsed.scheme != "https" or not _host_allowed(parsed.hostname or "") or parsed.port not in (None, 443):
            continue
        seen.add(raw)
        out.append(raw)
        if len(out) >= limit:
            break
    return out


async def _prewarm_thumbnails(urls: list[str]) -> int:
    """Background pre-warmer: downloads each uncached moment image ONCE and encodes both 128px & 360px WebP thumbs."""
    if not urls:
        return 0
    sem = asyncio.Semaphore(3)
    warmed = 0

    async def _warm_one(url: str) -> None:
        nonlocal warmed
        h = hashlib.sha256(url.encode()).hexdigest()[:40]
        missing = [w for w in THUMB_WIDTHS if not (config.THUMBS_DIR / f"{h}_{w}.webp").exists()]
        if not missing or url in _warming_urls:
            return
        _warming_urls.add(url)
        try:
            async with sem:
                # Re-check inside semaphore
                missing = [w for w in THUMB_WIDTHS if not (config.THUMBS_DIR / f"{h}_{w}.webp").exists()]
                if not missing:
                    return
                client = _get_media_client()
                async with client.stream("GET", url) as upstream:
                    if upstream.status_code != 200 or not upstream.headers.get("content-type", "").startswith("image/"):
                        return
                    if "svg" in upstream.headers.get("content-type", "").lower():
                        return
                    buf = bytearray()
                    async for chunk in upstream.aiter_bytes(64 * 1024):
                        buf.extend(chunk)
                        if len(buf) > config.MAX_IMAGE_BYTES:
                            return
                    raw = bytes(buf)
                for w in missing:
                    cache_path = config.THUMBS_DIR / f"{h}_{w}.webp"
                    if not cache_path.exists():
                        await run_in_threadpool(_encode_thumb, raw, w, cache_path)
                        warmed += 1
        except Exception as exc:
            log.debug("Thumbnail pre-warm skipped for %s: %s", url[:60], exc)
        finally:
            _warming_urls.discard(url)

    await asyncio.gather(*(_warm_one(u) for u in urls), return_exceptions=True)
    return warmed


@app.get("/api/thumb")
async def thumb_endpoint(
    u: str = Query(max_length=2000),
    w: int = Query(default=360),
    p: Provider = Depends(current),
):
    """Dedicated fast WebP thumbnail endpoint (128px & 360px) sharing disk cache with /api/media."""
    parsed = urlparse(u)
    if parsed.scheme != "https" or not _host_allowed(parsed.hostname or "") or parsed.port not in (None, 443):
        raise HTTPException(status_code=400, detail="Nguồn media không được phép.")
    width = 128 if w <= 192 else 360
    return await _thumbnail(u, width)


def _encode_thumb(raw: bytes, width: int, cache: Path) -> bytes:
    """Decode and save a fast-encoded WebP thumbnail (method=0 is ~6-8x faster on shared vCPUs)."""
    tmp = cache.with_suffix(".tmp%d" % (time.time_ns() % 100000))
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        img.thumbnail((width, width), Image.Resampling.BILINEAR)
        img.save(tmp, "WEBP", quality=78, method=0)
        tmp.replace(cache)
        disk_cache.schedule_prune(config.THUMBS_DIR, config.THUMBS_MAX_BYTES)
        return cache.read_bytes()
    except Exception as exc:
        tmp.unlink(missing_ok=True)
        raise HTTPException(status_code=415, detail="Định dạng ảnh không được hỗ trợ.") from exc


async def _thumbnail(url: str, width: int) -> Response:
    """Downscaled copy for grids and avatars, cached on disk with per-key dedupe and CPU throttling."""
    key = f"{hashlib.sha256(url.encode()).hexdigest()[:40]}_{width}"
    cache = config.THUMBS_DIR / f"{key}.webp"
    if cache.exists():
        disk_cache.touch_if_old(cache)
        data = await run_in_threadpool(cache.read_bytes)
        return Response(data, media_type="image/webp", headers={"Cache-Control": THUMB_CACHE_HEADER})

    loop = asyncio.get_running_loop()
    locks = _thumb_locks.setdefault(loop, {})
    slot = locks.get(key)
    if slot is None:
        slot = [asyncio.Lock(), 0]
        locks[key] = slot
    slot[1] += 1
    try:
        async with slot[0]:
            if cache.exists():
                disk_cache.touch_if_old(cache)
                data = await run_in_threadpool(cache.read_bytes)
                return Response(data, media_type="image/webp", headers={"Cache-Control": THUMB_CACHE_HEADER})

            client = _get_media_client()
            try:
                async with client.stream("GET", url) as upstream:
                    if upstream.status_code != 200 or not upstream.headers.get("content-type", "").startswith("image/"):
                        raise HTTPException(status_code=404, detail="Không tải được media.")
                    if "svg" in upstream.headers.get("content-type", "").lower():
                        raise HTTPException(status_code=415, detail="Định dạng ảnh không được hỗ trợ.")
                    buf = bytearray()
                    async for chunk in upstream.aiter_bytes(64 * 1024):
                        buf.extend(chunk)
                        if len(buf) > config.MAX_IMAGE_BYTES:
                            raise HTTPException(status_code=413, detail="Ảnh quá lớn.")
                    raw = bytes(buf)
            except httpx.HTTPError as exc:
                raise HTTPException(status_code=502, detail="Không tải được media.") from exc

            sem = _thumb_sems.get(loop)
            if sem is None:
                sem = asyncio.Semaphore(2)
                _thumb_sems[loop] = sem
            async with sem:
                data = await run_in_threadpool(_encode_thumb, raw, width, cache)
            return Response(data, media_type="image/webp", headers={"Cache-Control": THUMB_CACHE_HEADER})
    finally:
        slot[1] -= 1
        if slot[1] <= 0 and locks.get(key) is slot:
            locks.pop(key, None)


@app.get("/api/media")
async def media(request: Request, u: str = Query(max_length=2000), w: Optional[int] = Query(default=None),
                v: Optional[str] = Query(default=None, max_length=8), p: Provider = Depends(current)):
    """Streams Locket media asynchronously through an HTTP/2 keep-alive pool."""
    parsed = urlparse(u)
    if parsed.scheme != "https" or not _host_allowed(parsed.hostname or "") or parsed.port not in (None, 443):
        raise HTTPException(status_code=400, detail="Nguồn media không được phép.")
    if w in THUMB_WIDTHS:
        return await _thumbnail(u, w)
    if v == "h264":
        # Locket clips are HEVC; this serves a cached H.264 copy (FileResponse handles Range requests)
        path = await run_in_threadpool(video.h264_copy, u)
        return FileResponse(path, media_type="video/mp4", headers={"Cache-Control": THUMB_CACHE_HEADER})
    headers = {}
    if request.headers.get("range"):
        headers["Range"] = request.headers["range"]
    client = _get_media_client()
    try:
        req = client.build_request("GET", u, headers=headers)
        upstream = await client.send(req, stream=True)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Không tải được media.") from exc
    if upstream.status_code not in (200, 206):
        await upstream.aclose()
        raise HTTPException(status_code=404, detail="Không tải được media.")
    content_type = upstream.headers.get("content-type", "application/octet-stream")
    # SVG can carry script and would be served from this origin: never proxy it
    if not content_type.startswith(("image/", "video/", "audio/")) or "svg" in content_type.lower():
        await upstream.aclose()
        raise HTTPException(status_code=415, detail="Định dạng media không được hỗ trợ.")
    # iTunes audio previews often return audio/x-m4p (AAC-in-MP4), which Chrome/Firefox refuse unless normalized
    if content_type.split(";")[0].strip().lower() in ("audio/x-m4p", "audio/x-m4a"):
        content_type = "audio/mp4"
    out_headers = {"Cache-Control": MEDIA_CACHE_HEADER, "Accept-Ranges": "bytes"}
    for name in ("Content-Length", "Content-Range"):
        val = upstream.headers.get(name)
        if val:
            out_headers[name] = val

    async def _stream():
        try:
            async for chunk in upstream.aiter_bytes(64 * 1024):
                yield chunk
        finally:
            await upstream.aclose()

    return StreamingResponse(_stream(), status_code=upstream.status_code,
                             media_type=content_type, headers=out_headers)


# --------------------------------------------------------------------------- smart tools & sync status
@app.get("/api/tools/music")
async def search_music(request: Request, q: str = Query(min_length=1, max_length=300), p: Provider = Depends(current)):
    """Search songs via iTunes + Deezer fallback or resolve pasted Spotify/Apple/YouTube/SoundCloud links."""
    _require_feature(request, p, "smartCaptions", "Chú thích thông minh")
    tracks = await tools.search_music(q)
    uid, _ = provider_identity(p)
    admin_store.record_event(uid, "music")
    return {"tracks": tracks}


@app.get("/api/tools/music/trending")
async def trending_music(request: Request, p: Provider = Depends(current)):
    """Return Top Trending Vietnam songs (cached 2h) for instant Music caption discovery."""
    _require_feature(request, p, "smartCaptions", "Chú thích thông minh")
    return {"tracks": await tools.trending_music(12)}


@app.get("/api/tools/weather")
async def lookup_weather(
    request: Request,
    q: str = Query(default="", max_length=80),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lon: Optional[float] = Query(default=None, ge=-180, le=180),
    p: Provider = Depends(current),
):
    """Fetch live weather + AQI via MET Norway -> Open-Meteo -> wttr.in with VN city lookup & GPS reverse-geocoding."""
    _require_feature(request, p, "smartCaptions", "Chú thích thông minh")
    try:
        res = await tools.lookup_weather(q=q, lat=lat, lon=lon)
        uid, _ = provider_identity(p)
        admin_store.record_event(uid, "weather")
        return res
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        log.warning("Weather lookup failed (q=%r, lat=%r, lon=%r): %s", q, lat, lon, exc)
        raise HTTPException(status_code=502, detail="Không lấy được dữ liệu thời tiết lúc này.") from exc


@app.get("/api/tools/places")
async def lookup_places(
    request: Request,
    q: str = Query(default="", max_length=100),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lon: Optional[float] = Query(default=None, ge=-180, le=180),
    p: Provider = Depends(current),
):
    """Resolve GPS coordinates (+ nearby POIs) or search places (with optional GPS proximity bias)."""
    _require_feature(request, p, "smartCaptions", "Chú thích thông minh")
    uid, _ = provider_identity(p)
    if q.strip():
        res = {"places": await tools.search_places(q, lat=lat, lon=lon)}
        admin_store.record_event(uid, "places")
        return res
    if lat is not None and lon is not None:
        res = await tools.reverse_geocode(lat, lon)
        admin_store.record_event(uid, "places")
        return res
    raise HTTPException(status_code=422, detail="Nhập tên địa điểm hoặc bật vị trí.")


@app.get("/api/sync/status")
def sync_status(p: Provider = Depends(current)):
    return state_sync.status()


@app.post("/api/tools/ai-look")
async def ai_look_transform(
    request: Request,
    image: UploadFile = File(...),
    prompt: str = Form(""),
    lookId: str = Form(""),
    look_id: str = Form(""),
    p: Provider = Depends(current),
):
    """Transform a selfie using Gemini Image ('Nano Banana') powering Locket Looks."""
    _require_feature(request, p, "cameraLooks", "Diện mạo Locket Looks")
    api_key, _ = admin_store.get_gemini_key()
    model = admin_store.get_gemini_model()
    raw_bytes = await run_in_threadpool(_read_upload, image, config.MAX_IMAGE_BYTES)
    resolved_look_id = (lookId or look_id).strip()[:64]
    try:
        out_bytes = await tools.generate_ai_look(
            raw_bytes,
            prompt=prompt.strip()[:400],
            api_key=api_key,
            model=model,
            look_id=resolved_look_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        log.warning("AI Look generation failed: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc) or "Không tạo được diện mạo AI lúc này.") from exc

    uid, _ = provider_identity(p)
    admin_store.record_event(uid, "ai_look")
    return Response(out_bytes, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@app.post("/api/tools/suggest-caption")
async def suggest_caption(
    request: Request,
    image: UploadFile = File(...),
    p: Provider = Depends(current),
):
    """Analyze a captured photo with OpenRouter (4-model free rotation) or Gemini fallback
    and return 4 natural Vietnamese captions."""
    or_key, _ = admin_store.get_openrouter_key()
    or_models = admin_store.get_openrouter_models()
    api_key, _ = admin_store.get_gemini_key()
    model = admin_store.get_gemini_model()
    raw_bytes = await run_in_threadpool(_read_upload, image, config.MAX_IMAGE_BYTES)
    try:
        suggestions = await tools.suggest_captions(
            raw_bytes,
            api_key=api_key,
            model=model,
            openrouter_key=or_key,
            openrouter_models=or_models,
        )
    except LookupError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        log.warning("AI Caption suggestion failed: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc) or "Không tạo được gợi ý caption lúc này.") from exc

    uid, _ = provider_identity(p)
    admin_store.record_event(uid, "ai_caption")
    return {"suggestions": suggestions}


# --------------------------------------------------------------------------- Stage 3: Lockscreen Wallpaper & Scheduled Locket
@app.get("/api/me/wallpaper-token")
def get_wallpaper_token(request: Request, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    tok = user_prefs.get_or_create_wallpaper_token(uid)
    base = str(request.base_url).rstrip("/")
    return {"token": tok, "url": f"{base}/api/tools/lockscreen-wallpaper?token={tok}"}


@app.post("/api/me/wallpaper-token")
def rotate_wallpaper_token(request: Request, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    tok = user_prefs.rotate_wallpaper_token(uid)
    base = str(request.base_url).rstrip("/")
    return {"token": tok, "url": f"{base}/api/tools/lockscreen-wallpaper?token={tok}"}


def _extract_upstream_media_url(raw_url: str) -> Optional[str]:
    if not raw_url:
        return None
    if raw_url.startswith("/api/media"):
        qs = parse_qs(urlparse(raw_url).query)
        raw_url = (qs.get("u") or [""])[0]
    parsed = urlparse(raw_url)
    if parsed.scheme == "https" and _host_allowed(parsed.hostname or "") and parsed.port in (None, 443):
        return raw_url
    return None


@app.get("/api/tools/lockscreen-wallpaper")
async def lockscreen_wallpaper(
    request: Request,
    token: str = Query(default="", max_length=128),
    tz: int = Query(default=420, ge=-840, le=840),
):
    """Generate a dynamic 1170x2532 (9:19.5) Lockscreen Wallpaper with latest Locket photo + streak.
    Authenticates via browser session cookie OR ?token=<wallpaperToken> for iOS Shortcuts automation.
    """
    provider: Optional[Provider] = None
    if token.strip():
        uid = user_prefs.resolve_wallpaper_token(token.strip())
        if not uid:
            raise HTTPException(status_code=401, detail="Token hình nền không hợp lệ hoặc đã bị thu hồi.")
        provider = await run_in_threadpool(store.get_provider_for_uid, uid)
        if provider is None:
            raise HTTPException(status_code=401, detail="Phiên Locket của bạn đã hết hạn. Hãy đăng nhập lại trên web.")
    else:
        sid = request.cookies.get(config.COOKIE_NAME)
        provider = store.get(sid)
        if provider is None:
            raise HTTPException(status_code=401, detail="Phiên đăng nhập đã hết hạn.")

    feed_data = await run_in_threadpool(provider.feed, None, 5, False)
    moments = (feed_data or {}).get("moments") or []
    latest = moments[0] if moments else None

    streak = 0
    try:
        st = await run_in_threadpool(provider.stats, tz)
        streak = int((st or {}).get("myStreak") or (st or {}).get("currentStreak") or 0)
    except Exception:
        streak = 0

    photo_bytes: Optional[bytes] = None
    sender_name = "Locket"
    caption = ""
    date_label = ""
    if isinstance(latest, dict):
        u_obj = latest.get("user") or {}
        sender_name = str(u_obj.get("firstName") or u_obj.get("name") or "Bạn bè")
        caption = str(latest.get("caption") or (latest.get("overlay") or {}).get("text") or "")
        created = int(latest.get("createdAt") or 0)
        if created:
            dt = datetime.fromtimestamp(created / 1000.0, tz=timezone.utc)
            local_dt = datetime.fromtimestamp((created / 1000.0) + tz * 60, tz=timezone.utc)
            date_label = local_dt.strftime("%H:%M · %d/%m/%Y")
            del dt
        upstream_url = _extract_upstream_media_url(str(latest.get("image") or ""))
        if upstream_url:
            try:
                client = _get_media_client()
                resp = await client.get(upstream_url)
                if resp.status_code == 200 and resp.headers.get("content-type", "").startswith("image/"):
                    photo_bytes = resp.content[: config.MAX_IMAGE_BYTES]
            except Exception as exc:
                log.debug("Lockscreen wallpaper upstream photo fetch skipped: %s", exc)

    jpg = await run_in_threadpool(
        wallpaper.render_lockscreen_wallpaper,
        photo_bytes,
        sender_name=sender_name,
        caption=caption,
        streak=streak,
        date_label=date_label,
    )
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@app.get("/api/scheduled")
def get_scheduled_moments(p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    return {"jobs": scheduler.list_jobs(uid)}


@app.post("/api/scheduled")
def create_scheduled_moment(
    image: UploadFile = File(...),
    sendAt: int = Form(...),
    caption: str = Form(""),
    preset: str = Form(""),
    overlay_meta: str = Form(""),
    recipients: str = Form("[]"),
    private: bool = Form(False),
    p: Provider = Depends(current),
):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    raw_img = _clean_image(_read_upload(image, config.MAX_IMAGE_BYTES), 1020, "JPEG")
    try:
        rec_list = json.loads(recipients or "[]")
        if not isinstance(rec_list, list):
            rec_list = []
    except Exception:
        rec_list = []
    meta_obj = None
    if overlay_meta.strip():
        try:
            meta_obj = captions.sanitize_overlay_meta(json.loads(overlay_meta))
        except Exception:
            meta_obj = None
    try:
        job = scheduler.enqueue_job(
            uid,
            raw_img,
            send_at_ms=int(sendAt),
            caption=caption,
            preset=preset or None,
            overlay_meta=meta_obj,
            recipients=rec_list,
            private=bool(private),
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"ok": True, "job": job}


@app.get("/api/scheduled/{job_id}/image")
def get_scheduled_image(job_id: str, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    data = scheduler.get_job_image(uid, job_id)
    if not data:
        raise HTTPException(status_code=404, detail="Không tìm thấy ảnh hẹn giờ.")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})


@app.delete("/api/scheduled/{job_id}")
def delete_scheduled_moment(job_id: str, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    ok = scheduler.cancel_job(uid, job_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy lịch hẹn giờ này.")
    return {"ok": True}


# --------------------------------------------------------------------------- Stage 4: Real Web Push (VAPID)
class PushUnsubscribeBody(BaseModel):
    endpoint: str = Field(default="", max_length=2000)


@app.get("/api/push/vapid-key")
def get_push_vapid_key(p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    return {
        "enabled": webpush.is_available(),
        "publicKey": webpush.public_key(),
        "subscribedCount": len(webpush.list_subscriptions(uid)),
    }


@app.post("/api/push/subscribe")
def subscribe_web_push(subscription: dict, request: Request, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    try:
        count = webpush.save_subscription(uid, subscription, user_agent=request.headers.get("user-agent", ""))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"ok": True, "subscribedCount": count}


@app.post("/api/push/unsubscribe")
def unsubscribe_web_push(body: PushUnsubscribeBody, p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    count = webpush.remove_subscription(uid, body.endpoint)
    return {"ok": True, "subscribedCount": count}


@app.post("/api/push/test")
async def test_web_push(p: Provider = Depends(current)):
    uid, _ = provider_identity(p)
    uid = uid or str((p.me() or {}).get("uid") or "")
    res = await run_in_threadpool(
        webpush.send_push_to_uid,
        uid,
        "Locket Web Push đã sẵn sàng!",
        "Bạn sẽ nhận thông báo tức thì khi có khoảnh khắc hẹn giờ hoặc cập nhật mới.",
        url="/",
        tag="locket-test",
    )
    if res.get("total", 0) == 0:
        raise HTTPException(status_code=400, detail="Thiết bị này chưa đăng ký nhận Web Push. Hãy bật công tắc trước.")
    return {"ok": res.get("sent", 0) > 0, **res}


@app.post("/api/sync/now")
async def sync_now(p: Provider = Depends(current)):
    synced = await run_in_threadpool(state_sync.flush)
    return {"synced": bool(synced), "status": state_sync.status()}


@app.api_route("/ping", methods=["GET", "HEAD"])
def ping():
    """Ultra-lightweight keep-alive probe for Render anti-sleep monitors (GitHub Actions / UptimeRobot / cron-job)."""
    return Response("ok", media_type="text/plain", headers={"Cache-Control": "no-store"})


@app.get("/api/health")
def health():
    return {"ok": True}


app.include_router(admin_router)


def _render_index_html(request: Request) -> Response:
    index_path = config.FRONTEND_DIR / "index.html"
    html = index_path.read_text(encoding="utf-8")
    custom = _resolve_request_app_icon(request)
    if custom:
        uh, icon_id = custom
        url180 = f"/pwa-icon/{uh}/{icon_id}/180.png"
        url192 = f"/pwa-icon/{uh}/{icon_id}/192.png"
        html = html.replace('href="/icons/apple-touch-icon.png"', f'href="{url180}"')
        html = html.replace('href="/icons/favicon-32.png"', f'href="{url192}"')
        html = html.replace('href="/manifest.webmanifest"', f'href="/manifest.webmanifest?v={icon_id}"')
        html = html.replace('src="/icons/icon-192.png"', f'src="{url192}"')
    return Response(
        html,
        media_type="text/html; charset=utf-8",
        headers={"Cache-Control": "no-cache", "Vary": "Cookie"},
    )


if not config._flag("LOCKET_SKIP_FRONTEND", False):
    if not (config.FRONTEND_DIR / "index.html").exists():
        raise RuntimeError("Chưa build giao diện React. Chạy: cd frontend && npm install && npm run build")

    @app.get("/", include_in_schema=False)
    def serve_root_html(request: Request):
        return _render_index_html(request)

    @app.get("/index.html", include_in_schema=False)
    def serve_index_html(request: Request):
        return _render_index_html(request)

    app.mount("/", StaticFiles(directory=str(config.FRONTEND_DIR), html=True), name="frontend")
