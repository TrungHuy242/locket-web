"""Tests for Render /ping keep-alive, dynamic server-backed PWA app icons, and WebP image fast-path."""
from __future__ import annotations

import io
from types import SimpleNamespace

from fastapi.testclient import TestClient
from PIL import Image

from backend.app import config, main

WEB_H = {"X-Locket-Client": "web"}


class _FakeGoldProvider:
    def __init__(self, uid: str, email: str, is_gold: bool = True):
        self._uid = uid
        self._email = email
        self._user = {
            "uid": uid,
            "email": email,
            "name": "Tester Gold",
            "firstName": "Tester",
            "lastName": "Gold",
            "username": "testergold",
            "avatar": None,
            "badge": "locket_gold" if is_gold else None,
            "officialGold": is_gold,
        }

    def me(self, refresh: bool = False):
        return dict(self._user)


def _sample_png(size: int = 256, color: tuple[int, int, int] = (245, 184, 65)) -> bytes:
    img = Image.new("RGB", (size, size), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_ping_get_and_head_endpoints():
    client = TestClient(main.app)
    r_get = client.get("/ping")
    assert r_get.status_code == 200
    assert r_get.text == "ok"
    assert "no-store" in r_get.headers.get("cache-control", "")

    r_head = client.head("/ping")
    assert r_head.status_code == 200
    assert "no-store" in r_head.headers.get("cache-control", "")


def test_custom_pwa_app_icon_end_to_end(isolated_data, monkeypatch):
    gold_prov = _FakeGoldProvider("uid_gold_icon", "gold@example.com", is_gold=True)
    free_prov = _FakeGoldProvider("uid_free_icon", "free@example.com", is_gold=False)
    sid_gold = "g" * 32
    sid_free = "f" * 32
    monkeypatch.setattr(main.store, "get", lambda s: gold_prov if s == sid_gold else (free_prov if s == sid_free else None))

    # Non-gold user cannot set a non-classic custom icon
    c_free = TestClient(main.app, cookies={config.COOKIE_NAME: sid_free})
    r_deny = c_free.post(
        "/api/me/app-icon",
        data={"icon_id": "dark_gold_3d"},
        files={"image": ("icon.png", _sample_png(), "image/png")},
        headers=WEB_H,
    )
    assert r_deny.status_code == 403

    # Gold user uploads custom icon PNG
    c_gold = TestClient(main.app, cookies={config.COOKIE_NAME: sid_gold})
    r_ok = c_gold.post(
        "/api/me/app-icon",
        data={"icon_id": "dark_gold_3d"},
        files={"image": ("icon.png", _sample_png(), "image/png")},
        headers=WEB_H,
    )
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert body["ok"] is True
    assert body["custom"] is True
    assert body["iconId"] == "dark_gold_3d"
    uh = body["uidHash"]
    assert body["url180"] == f"/pwa-icon/{uh}/dark_gold_3d/180.png"
    assert body["url192"] == f"/pwa-icon/{uh}/dark_gold_3d/192.png"
    assert body["url512"] == f"/pwa-icon/{uh}/dark_gold_3d/512.png"

    # Public PNG icon endpoints return exact resized PNGs without needing auth cookie
    anon = TestClient(main.app)
    for sz in (180, 192, 512):
        ri = anon.get(f"/pwa-icon/{uh}/dark_gold_3d/{sz}.png")
        assert ri.status_code == 200
        assert ri.headers["content-type"].startswith("image/png")
        im = Image.open(io.BytesIO(ri.content))
        assert im.size == (sz, sz)

    # Dynamic manifest reflects custom icon URLs for the user
    rm = c_gold.get("/manifest.webmanifest")
    assert rm.status_code == 200
    assert "no-store" in rm.headers.get("cache-control", "")
    mdata = rm.json()
    srcs = [ic["src"] for ic in mdata["icons"]]
    assert f"/pwa-icon/{uh}/dark_gold_3d/192.png" in srcs
    assert f"/pwa-icon/{uh}/dark_gold_3d/512.png" in srcs

    # GET /api/me/prefs exposes appIconUrls
    prefs = c_gold.get("/api/me/prefs").json()
    assert prefs["appIcon"] == "dark_gold_3d"
    assert prefs["appIconUrls"]["url180"] == f"/pwa-icon/{uh}/dark_gold_3d/180.png"

    # Dynamic index.html injection patches apple-touch-icon and manifest link
    fake_dist = isolated_data / "fake_dist"
    fake_dist.mkdir(parents=True, exist_ok=True)
    (fake_dist / "index.html").write_text(
        '<link rel="manifest" href="/manifest.webmanifest">'
        '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">'
        '<img src="/icons/icon-192.png">',
        encoding="utf-8",
    )
    monkeypatch.setattr(config, "FRONTEND_DIR", fake_dist)
    fake_req = SimpleNamespace(cookies={config.COOKIE_NAME: sid_gold})
    rendered = main._render_index_html(fake_req)
    html_text = rendered.body.decode("utf-8")
    assert f'href="/pwa-icon/{uh}/dark_gold_3d/180.png"' in html_text
    assert 'href="/manifest.webmanifest?v=dark_gold_3d"' in html_text
    assert f'src="/pwa-icon/{uh}/dark_gold_3d/192.png"' in html_text

    # Reset back to classic restores default icons in manifest
    r_reset = c_gold.post("/api/me/app-icon", data={"icon_id": "classic"}, headers=WEB_H)
    assert r_reset.status_code == 200
    assert r_reset.json()["custom"] is False
    rm_default = c_gold.get("/manifest.webmanifest").json()
    assert any(ic["src"] == "/icons/icon-192.png" for ic in rm_default["icons"])


def test_clean_image_webp_fast_path():
    # Clean 1020x1020 WebP with no EXIF passes straight through without slow re-encode
    img = Image.new("RGB", (1020, 1020), (30, 60, 90))
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=85, method=2)
    raw_webp = buf.getvalue()

    out = main._clean_image(raw_webp, 1020, "WEBP")
    assert out == raw_webp

    # Oversized PNG gets resized down cleanly to <= 1020 WebP
    big_png = _sample_png(1400)
    out2 = main._clean_image(big_png, 1020, "WEBP")
    im2 = Image.open(io.BytesIO(out2))
    assert im2.format == "WEBP"
    assert max(im2.size) == 1020
