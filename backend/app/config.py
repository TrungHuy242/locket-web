"""Runtime configuration. Values come from environment variables or a local .env file."""
from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
# React app (frontend/), built by `npm run build` into frontend/dist and served from there
FRONTEND_DIR = ROOT_DIR / "frontend" / "dist"
VENDOR_SDK_DIR = ROOT_DIR / "vendor" / "locketlam"


def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(ROOT_DIR / ".env")

def ensure_sdk_path() -> Path:
    """Ensure the vendored locketlam SDK is importable."""
    if str(VENDOR_SDK_DIR) not in sys.path:
        sys.path.insert(0, str(VENDOR_SDK_DIR))
    return VENDOR_SDK_DIR


# The vendored SDK is imported straight from the cloned repository.
ensure_sdk_path()


def _flag(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


def _int_env(name: str, default: int, minimum: int = 1) -> int:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        return max(minimum, int(raw.strip()))
    except ValueError:
        return default


def configure_logging() -> None:
    """Attach a concise formatter to the `backend` logger without duplicating handlers."""
    level_name = os.environ.get("LOCKET_LOG_LEVEL", "INFO").strip().upper()
    level = getattr(logging, level_name, logging.INFO)
    pkg = logging.getLogger("backend")
    pkg.setLevel(level)
    if not pkg.handlers and not logging.getLogger().handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s", "%H:%M:%S"))
        pkg.addHandler(handler)


DATA_DIR = Path(os.environ.get("LOCKET_DATA_DIR", str(BACKEND_DIR / "data"))).resolve()
SESSIONS_DIR = DATA_DIR / "sessions"   # Firebase tokens, one folder per browser session
ACCOUNTS_DIR = DATA_DIR / "accounts"   # per-account moment history synced from Locket
THUMBS_DIR = DATA_DIR / "thumbs"       # downscaled image cache
VIDEO_CACHE_DIR = DATA_DIR / "videos"  # H.264 copies of HEVC clips for browsers without HEVC
ADMIN_DIR = DATA_DIR / "admin"         # owner dashboard stats, site branding, access rules, audit logs

COOKIE_NAME = "lk_sid"
COOKIE_SECURE = _flag("LOCKET_COOKIE_SECURE", False)
SESSION_MAX_AGE = 60 * 60 * 24 * 30
SESSION_IDLE_SECONDS = _int_env("LOCKET_SESSION_IDLE_SECONDS", 60 * 60 * 12, minimum=60)


def _csv_set(name: str, *, lower: bool = False) -> frozenset[str]:
    raw = os.environ.get(name, "")
    parts = (p.strip() for p in raw.split(","))
    if lower:
        return frozenset(p.lower() for p in parts if p)
    return frozenset(p for p in parts if p)


def _gold_users_set(raw: str | None = None) -> frozenset[str]:
    src = os.environ.get("LOCKET_GOLD_USERS", "") if raw is None else raw
    out = []
    for part in src.split(","):
        token = part.strip().lstrip("@").strip().lower()
        if token:
            out.append(token)
    return frozenset(out)


# Owner / Admin dashboard configuration (via Render environment variables or local .env)
ADMIN_COOKIE_NAME = "lk_admin"
ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
ADMIN_GATE_COOKIE = "lk_gate"
ADMIN_GATE_MAX_AGE = 60 * 15
ADMIN_EMAILS = _csv_set("LOCKET_ADMIN_EMAILS", lower=True)
ADMIN_UIDS = _csv_set("LOCKET_ADMIN_UIDS", lower=False)
# Tier 2 VIP Gold allowlist (comma-separated usernames or UIDs, case-insensitive)
GOLD_USERS = _gold_users_set()
ADMIN_PASSWORD = os.environ.get("LOCKET_ADMIN_PASSWORD", "").strip()
# Optional secret portal slug (min 8 chars, e.g. LOCKET_ADMIN_PATH=cua-sau-9284 -> /p/cua-sau-9284).
# When unset, NO public URL or password login exists: ONLY LOCKET_ADMIN_EMAILS/UIDS can access Admin.
ADMIN_PATH = os.environ.get("LOCKET_ADMIN_PATH", "").strip().strip("/")


def is_admin_identity(uid: str | None = None, email: str | None = None) -> bool:
    if uid and str(uid).strip() in ADMIN_UIDS:
        return True
    if email and str(email).strip().lower() in ADMIN_EMAILS:
        return True
    return False


def is_vip_gold_user(
    uid: str | None = None,
    username: str | None = None,
    email: str | None = None,
) -> bool:
    """Tier 2 check: match uid, username (with or without @), or email against LOCKET_GOLD_USERS (case-insensitive)."""
    raw_env = os.environ.get("LOCKET_GOLD_USERS")
    candidates = GOLD_USERS if raw_env is None else (GOLD_USERS | _gold_users_set(raw_env))
    if not candidates:
        return False
    for val in (uid, username, email):
        if not val:
            continue
        cleaned = str(val).strip().lstrip("@").strip().lower()
        if cleaned and cleaned in candidates:
            return True
    return False


def has_secret_admin_portal() -> bool:
    return len(ADMIN_PATH) >= 8 and bool(ADMIN_PASSWORD)


def is_admin_configured() -> bool:
    return bool(ADMIN_EMAILS or ADMIN_UIDS or has_secret_admin_portal())

MAX_IMAGE_BYTES = 12 * 1024 * 1024
MAX_VIDEO_BYTES = 200 * 1024 * 1024   # library clips are trimmed / re-encoded server-side
THUMBS_MAX_BYTES = _int_env("LOCKET_THUMBS_MAX_MB", 150, minimum=10) * 1024 * 1024
VIDEO_CACHE_MAX_BYTES = _int_env("LOCKET_VIDEO_CACHE_MAX_MB", 500, minimum=20) * 1024 * 1024
FFMPEG_THREADS = _int_env("LOCKET_FFMPEG_THREADS", 2, minimum=1)

# Default Gemini model alias (avoids retired versioned names returning HTTP 404)
GEMINI_DEFAULT_MODEL = "gemini-flash-latest"
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", GEMINI_DEFAULT_MODEL).strip() or GEMINI_DEFAULT_MODEL


def get_gemini_default_model() -> str:
    return os.environ.get("GEMINI_MODEL", "").strip() or GEMINI_MODEL


# Default OpenRouter free-tier rotating model pool (round-robin + automatic fallback on 429/404)
OPENROUTER_DEFAULT_MODELS: tuple[str, ...] = (
    "openrouter/free",
    "nvidia/nemotron-3-ultra:free",
    "google/gemma-4-31b-it:free",
    "liquid/lfm-3.1-8b-instruct:free",
)


def parse_model_list(raw: str | list[str] | tuple[str, ...] | None) -> list[str]:
    if raw is None:
        return []
    parts = raw if isinstance(raw, (list, tuple)) else str(raw).replace("\n", ",").replace(" ", ",").split(",")
    out: list[str] = []
    for item in parts:
        cleaned = str(item or "").strip()
        if cleaned and cleaned not in out:
            out.append(cleaned)
    return out


def get_openrouter_default_models() -> list[str]:
    env_models = parse_model_list(os.environ.get("OPENROUTER_MODELS", ""))
    return env_models or list(OPENROUTER_DEFAULT_MODELS)

# Optional persistent state sync to a PRIVATE Hugging Face Dataset (for ephemeral free PaaS containers)
HF_REPO = os.environ.get("LOCKET_HF_REPO", "").strip()
HF_TOKEN = (os.environ.get("LOCKET_HF_TOKEN") or os.environ.get("HF_TOKEN") or "").strip()
BACKUP_KEY = os.environ.get("LOCKET_BACKUP_KEY", "").strip()
HF_SYNC_INTERVAL = _int_env("LOCKET_HF_SYNC_INTERVAL", 90, minimum=10)
HF_URGENT_DELAY = _int_env("LOCKET_HF_URGENT_DELAY", 8, minimum=1)

# Hosts the media proxy is allowed to fetch from (Locket's storage buckets and CDNs).
MEDIA_HOST_ALLOWLIST = (
    "firebasestorage.googleapis.com",
    "storage.googleapis.com",
    "cdn.locketcamera.com",
    "locket-img.appspot.com",
    "lh3.googleusercontent.com",
    # music captions: album art and 30-second preview clips
    "i.scdn.co",
    "p.scdn.co",
    "audio-ssl.itunes.apple.com",
    "i.ytimg.com",
)
MEDIA_HOST_SUFFIX_ALLOWLIST = (".locketcamera.com", ".locket.cam", ".mzstatic.com", ".dzcdn.net")

for _d in (DATA_DIR, SESSIONS_DIR, ACCOUNTS_DIR, THUMBS_DIR, VIDEO_CACHE_DIR, ADMIN_DIR):
    _d.mkdir(parents=True, exist_ok=True)
