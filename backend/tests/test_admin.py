"""Comprehensive tests for Owner Admin Dashboard (Auth, Telemetry, Users/Ban/Kick, Invites, Branding/Flags, Ops/CSV/HF-Sync)."""
from __future__ import annotations

import os
import time
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import admin_routes, config, main
from backend.app.admin_store import admin_store
from backend.app.providers.base import Provider
from backend.app.providers.live import LiveProvider
from backend.app.state_sync import HFStateSync

HEADERS = {"X-Locket-Client": "web"}


class _MockUserProvider(Provider):
    def __init__(self, uid: str, email: str, name: str = "User", username: str = "user"):
        self.uid = uid
        self._me = {
            "uid": uid,
            "email": email,
            "name": name,
            "firstName": name,
            "lastName": "",
            "username": username,
            "avatar": None,
        }

    def me(self, refresh: bool = False) -> dict:
        return dict(self._me)

    def feed(self, before=None, limit: int = 30, refresh: bool = False) -> dict:
        return {
            "moments": [
                {"id": "m_owner", "user": {"uid": "uid_owner", "name": "Huy", "username": "trunghuy", "avatar": None, "badge": None}},
                {"id": "m_reg", "user": {"uid": "uid_reg", "name": "Lan", "username": "lan22", "avatar": None, "badge": None}},
            ],
            "nextCursor": None,
            "total": 2,
            "syncing": False,
            "syncError": None,
            "warnings": [],
        }

    def friends(self, force: bool = False) -> dict:
        return {
            "friends": [
                {"uid": "uid_owner", "name": "Huy", "username": "trunghuy", "avatar": None, "badge": None},
                {"uid": "uid_reg", "name": "Lan", "username": "lan22", "avatar": None, "badge": None},
            ],
            "incoming": [],
            "outgoing": [],
            "blocked": [],
        }

    def friend_profile(self, uid: str) -> dict:
        return {
            "user": {"uid": uid, "name": "Huy", "username": "trunghuy", "avatar": None, "badge": None},
            "relation": "friend",
            "since": 0,
            "stats": {"moments": 0, "videos": 0, "first": 0, "last": 0, "reactionsSent": 0, "comments": 0},
            "recent": [],
            "inviteLink": None,
        }

    def conversations(self) -> list:
        return [{"id": "c1", "peer": {"uid": "uid_owner", "name": "Huy", "username": "trunghuy", "avatar": None, "badge": None}, "unread": 0}]

    def send_message(self, peer_uid: str, text: str, moment_id=None) -> dict:
        return {"id": "msg1", "text": text}

    def update_birthdate(self, birthdate: str) -> dict:
        self._me["birthdate"] = birthdate
        return dict(self._me)

    def change_password(self, new_password: str) -> dict:
        return {"ok": True}

    def send_password_reset(self, email=None) -> dict:
        return {"ok": True, "email": email or self._me["email"]}

    def update_email(self, new_email: str) -> dict:
        self._me["email"] = new_email
        return dict(self._me)

    def update_badge(self, enabled: bool) -> dict:
        self._me["badge"] = "locket_gold" if enabled else None
        return {"ok": True, "badge": self._me["badge"], "syncedUpstream": True}

    def rollcall(self, force: bool = False) -> list:
        self.last_rollcall_force = force
        return [{"id": "rc1", "user": {"uid": self.uid, "name": self._me["name"]}, "image": "/api/media?u=https%3A%2F%2Fcdn.locketcamera.com%2Frc.jpg", "caption": "Tuần này", "createdAt": 1700000000000}]

    def server_filters(self) -> list:
        return [{"id": "f1", "name": "Warm Glow"}]

    def post_moment(self, image: bytes, video=None, caption: str = "", preset=None, recipients=None, *, private: bool = False, overlay_meta=None) -> dict:
        self.last_posted = {"caption": caption, "size": len(image or b""), "private": private, "recipients": recipients or []}
        return {"id": "m_posted_1", "image": "/api/media?u=https%3A%2F%2Fcdn.locketcamera.com%2Fposted.webp", "caption": caption, "createdAt": int(time.time() * 1000)}

    def stats(self, tz_minutes: int = 0) -> dict:
        return {"total": 5, "myStreak": 3, "myLongestStreak": 5, "currentStreak": 3, "activeDays": 4, "canRestoreStreak": False, "restoredDays": []}

    def logout(self) -> None:
        pass


def _reset_admin_limits():
    with admin_routes._admin_attempts_lock:
        admin_routes._admin_attempts.clear()
    with admin_routes._gate_attempts_lock:
        admin_routes._gate_attempts.clear()
    with main._attempts_lock:
        main._attempts.clear()


def _unlock_secret_portal(client: TestClient, slug: str, password: str) -> None:
    r_gate = client.get(f"/p/{slug}", follow_redirects=False)
    assert r_gate.status_code == 302
    assert r_gate.headers["location"] == "/?_gate=1"
    r_login = client.post("/api/admin/auth/login", json={"password": password}, headers=HEADERS)
    assert r_login.status_code == 200


def _make_disk_session(sid: str, uid: str, email: str, *, expires_at: int = 9999999999999, refresh_token: str = "ref"):
    folder = main.store.folder(sid)
    prov = LiveProvider(folder)
    prov.client.session.uid = uid
    prov.client.session.email = email
    prov.client.session.id_token = "tok-" + uid
    prov.client.session.refresh_token = refresh_token
    prov.client.session.expires_at = expires_at
    prov.client.session.save()
    main.store.register(sid, prov)
    return prov, folder


def test_stealth_admin_hides_existence_and_secret_portal_flow(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "cua-sau-bi-mat-9284")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "OwnerSecret!2026")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"boss@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset())

    c = TestClient(main.app)

    # Public /api/site-config never reveals whether admin exists
    site_cfg = c.get("/api/site-config").json()
    assert "adminConfigured" not in site_cfg

    # All unauthenticated probes return 404 Not Found (stealth — never 403/401!)
    assert c.get("/api/admin/overview").status_code == 404
    assert c.get("/api/admin/users").status_code == 404
    assert c.get("/api/admin/auth/status").status_code == 404
    assert c.post("/api/admin/auth/login", json={"password": "OwnerSecret!2026"}, headers=HEADERS).status_code == 404
    assert c.get("/p/admin", follow_redirects=False).status_code == 404
    assert c.get("/p/wrong-secret-path", follow_redirects=False).status_code == 404

    # Missing CSRF header still blocked on mutation
    assert c.post("/api/admin/auth/login", json={"password": "OwnerSecret!2026"}).status_code == 403

    # Opening the exact secret portal path sets lk_gate and redirects to /?_gate=1
    r_gate = c.get("/p/cua-sau-bi-mat-9284", follow_redirects=False)
    assert r_gate.status_code == 302
    assert r_gate.headers["location"] == "/?_gate=1"
    assert config.ADMIN_GATE_COOKIE in r_gate.cookies

    # With lk_gate cookie, status responds 200 (not signed in yet)
    st = c.get("/api/admin/auth/status").json()
    assert st["isAdmin"] is False
    assert st["passwordEnabled"] is True

    # Wrong password -> 401
    bad = c.post("/api/admin/auth/login", json={"password": "wrong"}, headers=HEADERS)
    assert bad.status_code == 401

    # Correct password -> sets HttpOnly lk_admin cookie & grants access
    ok = c.post("/api/admin/auth/login", json={"password": "OwnerSecret!2026"}, headers=HEADERS)
    assert ok.status_code == 200
    assert ok.json()["isAdmin"] is True
    assert config.ADMIN_COOKIE_NAME in ok.cookies

    st2 = c.get("/api/admin/auth/status").json()
    assert st2["isAdmin"] is True
    assert st2["via"] == "password"
    assert c.get("/api/admin/overview").status_code == 200

    # Logout drops admin + gate cookies -> reverts to stealth 404
    out = c.post("/api/admin/auth/logout", headers=HEADERS)
    assert out.status_code == 200
    assert c.get("/api/admin/overview").status_code == 404
    assert c.get("/api/admin/auth/status").status_code == 404


def test_secret_portal_disabled_without_min_length_path(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "admin")  # too short (< 8 chars) -> disabled
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "StrongPass!99")
    c = TestClient(main.app)
    assert c.get("/p/admin", follow_redirects=False).status_code == 404
    assert c.post("/api/admin/auth/login", json={"password": "StrongPass!99"}, headers=HEADERS).status_code == 404


def test_admin_password_rate_limit(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "secret-door-7788")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "RightPass123")
    c = TestClient(main.app)
    assert c.get("/p/secret-door-7788", follow_redirects=False).status_code == 302
    for _ in range(6):
        r = c.post("/api/admin/auth/login", json={"password": "nope"}, headers=HEADERS)
        assert r.status_code == 401
    r7 = c.post("/api/admin/auth/login", json={"password": "RightPass123"}, headers=HEADERS)
    assert r7.status_code == 429
    _reset_admin_limits()


def test_admin_via_locket_identity_and_non_admin_stealth_404(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"owner@locket.vn"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset())
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "")
    monkeypatch.setattr(config, "ADMIN_PATH", "")

    boss_prov = _MockUserProvider("uid_boss", "owner@locket.vn", "Huy", "trunghuy")
    guest_prov = _MockUserProvider("uid_guest", "guest@locket.vn", "Khach", "khach")
    monkeypatch.setattr(main.store, "get", lambda sid: boss_prov if sid == "b" * 40 else (guest_prov if sid == "g" * 40 else None))

    c_boss = TestClient(main.app, cookies={config.COOKIE_NAME: "b" * 40})
    s_boss = c_boss.get("/api/session").json()
    assert s_boss["authenticated"] is True
    assert s_boss["isAdmin"] is True
    assert c_boss.get("/api/admin/overview").status_code == 200

    # Regular user never even sees `isAdmin` key in /api/session and gets 404 on /api/admin/*
    c_guest = TestClient(main.app, cookies={config.COOKIE_NAME: "g" * 40})
    s_guest = c_guest.get("/api/session").json()
    assert s_guest["authenticated"] is True
    assert "isAdmin" not in s_guest
    assert c_guest.get("/api/admin/overview").status_code == 404
    assert c_guest.get("/api/admin/auth/status").status_code == 404


def test_telemetry_overview_and_csv_exports(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-telemetry-1")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "pw123")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset())
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset())

    admin_store.record_login({"uid": "u1", "name": "=EvilName", "username": "alice"}, email="alice@example.com", ip="1.2.3.4")
    admin_store.record_login({"uid": "u2", "name": "Bob", "username": "bob"}, email="bob@example.com", ip="1.2.3.5")
    admin_store.record_event("u1", "photo")
    admin_store.record_event("u1", "photobooth")
    admin_store.record_event("u2", "video")
    admin_store.record_event("u2", "message")
    admin_store.record_event("u1", "weather")
    admin_store.record_event("u1", "music")
    admin_store.record_event("u1", "places")
    admin_store.record_event("u1", "export")
    admin_store.record_request("GET", "/api/tools/weather", 502, 120.5, detail="Weather provider down")
    assert admin_store.flush() is True

    c = TestClient(main.app)
    _unlock_secret_portal(c, "portal-telemetry-1", "pw123")

    ov = c.get("/api/admin/overview").json()
    assert ov["kpi"]["totalUsers"] == 2
    assert ov["kpi"]["onlineNow"] == 2
    assert ov["kpi"]["dau"] == 2
    assert ov["kpi"]["wau"] == 2
    assert ov["kpi"]["mau"] == 2
    assert ov["kpi"]["newToday"] == 2
    assert ov["totals"]["moments"] == 2
    assert ov["totals"]["photos"] == 1
    assert ov["totals"]["videos"] == 1
    assert ov["totals"]["photobooth"] == 1
    assert ov["totals"]["messages"] == 1
    assert ov["totals"]["weather"] == 1
    assert ov["totals"]["music"] == 1
    assert ov["totals"]["places"] == 1
    assert ov["totals"]["exports"] == 1
    assert len(ov["series30"]) == 30
    assert ov["health"]["errors5xx"] >= 1

    # Users search & filter
    u_all = c.get("/api/admin/users").json()
    assert u_all["total"] == 2
    u_bob = c.get("/api/admin/users", params={"q": "bob"}).json()
    assert u_bob["filtered"] == 1 and u_bob["users"][0]["uid"] == "u2"
    u_on = c.get("/api/admin/users", params={"filter": "online"}).json()
    assert u_on["filtered"] == 2

    # Logs include recent 5xx error
    logs = c.get("/api/admin/logs").json()
    assert any(e["path"] == "/api/tools/weather" and e["status"] == 502 for e in logs["errors"])

    # CSV exports include BOM and escape formula injection (=EvilName -> '=EvilName)
    csv_u = c.get("/api/admin/export/users.csv")
    assert csv_u.status_code == 200
    assert "text/csv" in csv_u.headers["content-type"]
    text_u = csv_u.content.decode("utf-8")
    assert text_u.startswith("\ufeff")
    assert "'=EvilName" in text_u

    csv_m = c.get("/api/admin/export/metrics.csv")
    assert csv_m.status_code == 200
    assert csv_m.content.decode("utf-8").startswith("\ufeffNgày,DAU")


def test_ban_unban_kick_and_kick_all(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-ban-test-1")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "adminpass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"boss@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset({"uid_boss"}))

    # Clear live store items
    with main.store._lock:
        main.store._items.clear()

    sid_boss = main.store.new_id()
    sid_u1 = main.store.new_id()
    sid_u2 = main.store.new_id()
    _, f_boss = _make_disk_session(sid_boss, "uid_boss", "boss@example.com")
    _, f_u1 = _make_disk_session(sid_u1, "uid_u1", "u1@example.com")
    _, f_u2 = _make_disk_session(sid_u2, "uid_u2", "u2@example.com")

    admin_store.record_login({"uid": "uid_u1", "name": "User 1", "username": "u1"}, email="u1@example.com")
    admin_store.record_login({"uid": "uid_u2", "name": "User 2", "username": "u2"}, email="u2@example.com")

    c = TestClient(main.app)
    _unlock_secret_portal(c, "portal-ban-test-1", "adminpass")

    # Cannot ban an admin
    assert c.post("/api/admin/users/uid_boss/ban", json={"reason": "test"}, headers=HEADERS).status_code == 400

    # Ban u1 -> immediately destroys u1 session folder
    r_ban = c.post("/api/admin/users/uid_u1/ban", json={"reason": "Spam"}, headers=HEADERS)
    assert r_ban.status_code == 200
    assert r_ban.json()["revokedSessions"] == 1
    assert not f_u1.exists()
    assert f_u2.exists() and f_boss.exists()

    # Banned user (fresh browser, no lk_admin cookie) cannot log back in
    def fake_login(self, email, password):
        return {"uid": "uid_u1", "name": "User 1", "username": "u1", "email": email}

    monkeypatch.setattr(LiveProvider, "login", fake_login)
    anon = TestClient(main.app)
    r_login = anon.post("/api/auth/login", json={"email": "u1@example.com", "password": "pw"}, headers=HEADERS)
    assert r_login.status_code == 403
    assert "Spam" in r_login.json()["error"]

    # Unban restores login
    assert c.post("/api/admin/users/uid_u1/unban", headers=HEADERS).status_code == 200
    r_login_ok = anon.post("/api/auth/login", json={"email": "u1@example.com", "password": "pw"}, headers=HEADERS)
    assert r_login_ok.status_code == 200

    # Kick-all signs out u1 & u2 while preserving boss session
    r_kick_all = c.post("/api/admin/sessions/kick-all", headers=HEADERS)
    assert r_kick_all.status_code == 200
    assert r_kick_all.json()["revokedSessions"] >= 1
    assert f_boss.exists()
    assert not f_u2.exists()


def test_invite_only_whitelist_codes_and_max_users(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-invite-123")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "pw")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"boss@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset())

    c = TestClient(main.app)
    _unlock_secret_portal(c, "portal-invite-123", "pw")

    # Enable Invite-Only + whitelist friend@example.com + maxUsers=2
    r_acc = c.put(
        "/api/admin/access",
        json={"inviteOnly": True, "maxUsers": 2, "whitelist": ["friend@example.com"]},
        headers=HEADERS,
    )
    assert r_acc.status_code == 200
    assert c.get("/api/site-config").json()["inviteOnly"] is True

    # Create 1-use invite code
    inv = c.post("/api/admin/invites", json={"label": "VIP", "maxUses": 1, "expiresDays": 7}, headers=HEADERS).json()["invite"]
    code = inv["code"]
    assert code.startswith("LCK-")

    # Stub Firebase login
    def fake_login(self, email, password):
        uid = "uid_" + email.split("@")[0]
        self.client.session.uid = uid
        self.client.session.email = email
        return {"uid": uid, "name": uid, "username": uid, "email": email}

    monkeypatch.setattr(LiveProvider, "login", fake_login)

    # Uninvited stranger without code -> 403
    anon = TestClient(main.app)
    r1 = anon.post("/api/auth/login", json={"email": "stranger@example.com", "password": "pw"}, headers=HEADERS)
    assert r1.status_code == 403

    # Stranger with wrong code -> 403
    r2 = anon.post("/api/auth/login", json={"email": "stranger@example.com", "password": "pw", "inviteCode": "LCK-WRONG"}, headers=HEADERS)
    assert r2.status_code == 403

    # Whitelisted friend without code -> 200 (user #1)
    r3 = anon.post("/api/auth/login", json={"email": "friend@example.com", "password": "pw"}, headers=HEADERS)
    assert r3.status_code == 200

    # Stranger with valid 1-use code -> 200 (user #2, consumes code)
    r4 = anon.post("/api/auth/login", json={"email": "vip@example.com", "password": "pw", "inviteCode": code}, headers=HEADERS)
    assert r4.status_code == 200

    # Second use of exhausted code OR maxUsers cap -> 403
    r5 = anon.post("/api/auth/login", json={"email": "third@example.com", "password": "pw", "inviteCode": code}, headers=HEADERS)
    assert r5.status_code == 403

    # Existing invited user can log in again without re-entering code!
    r6 = anon.post("/api/auth/login", json={"email": "vip@example.com", "password": "pw"}, headers=HEADERS)
    assert r6.status_code == 200

    # Revoke code
    assert c.delete(f"/api/admin/invites/{code}", headers=HEADERS).json()["removed"] is True


def test_branding_maintenance_and_feature_flags(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "pw")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"boss@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset())

    boss_prov = _MockUserProvider("uid_boss", "boss@example.com", "Boss", "boss")
    guest_prov = _MockUserProvider("uid_guest", "guest@example.com", "Guest", "guest")
    monkeypatch.setattr(main.store, "get", lambda sid: boss_prov if sid == "b" * 40 else (guest_prov if sid == "g" * 40 else None))

    c_admin = TestClient(main.app, cookies={config.COOKIE_NAME: "b" * 40})
    c_guest = TestClient(main.app, cookies={config.COOKIE_NAME: "g" * 40})

    # Update live branding + announcement + disable chat & smartCaptions + sanitize unsafe link & bad color
    upd = c_admin.put(
        "/api/admin/config",
        json={
            "appName": "Huy's Locket",
            "tagline": "Góc nhỏ của Huy",
            "accentColor": "#ff6b9d",
            "announcement": {
                "enabled": True,
                "type": "update",
                "text": "Chào mừng bản mới!",
                "link": "javascript:alert(1)",
            },
            "features": {"chat": False, "smartCaptions": False},
        },
        headers=HEADERS,
    )
    assert upd.status_code == 200
    pub = c_guest.get("/api/site-config").json()
    assert pub["appName"] == "Huy's Locket"
    assert pub["accentColor"] == "#ff6b9d"
    assert pub["announcement"]["enabled"] is True
    assert pub["announcement"]["link"] == ""  # javascript: stripped!
    assert pub["features"]["chat"] is False

    # Guest blocked from disabled chat & tools; Admin can still access
    assert c_guest.get("/api/conversations").status_code == 403
    assert c_guest.get("/api/tools/music/trending").status_code == 403
    assert c_admin.get("/api/conversations").status_code == 200

    # Enable Maintenance Mode -> Guest gets 503 on API, Admin continues working
    c_admin.put("/api/admin/config", json={"maintenance": {"enabled": True, "message": "Đang nâng cấp server"}}, headers=HEADERS)
    r_m = c_guest.get("/api/feed")
    assert r_m.status_code == 503
    assert "nâng cấp" in r_m.json()["error"]
    assert c_admin.get("/api/feed").status_code == 200


def test_ops_clear_cache_prune_sessions_and_hf_sync_includes_admin(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-ops-test-9")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "pw")

    # Create dummy cache files
    (config.THUMBS_DIR / "a.webp").write_bytes(b"x" * 1024)
    (config.VIDEO_CACHE_DIR / "v.mp4").write_bytes(b"y" * 2048)

    # Create a broken expired session dir older than 60s
    bad_dir = config.SESSIONS_DIR / "dead00001111"
    bad_dir.mkdir(parents=True, exist_ok=True)
    (bad_dir / "session.json").write_text('{"uid":"x","expiresAt":1}', encoding="utf-8")
    old_ts = time.time() - 300
    os.utime(bad_dir, (old_ts, old_ts))

    c = TestClient(main.app)
    _unlock_secret_portal(c, "portal-ops-test-9", "pw")

    # Update site_config so admin/site_config.json exists on disk
    c.put("/api/admin/config", json={"appName": "Huy Studio"}, headers=HEADERS)

    # Clear cache
    cl = c.post("/api/admin/ops/clear-cache", json={"target": "all"}, headers=HEADERS).json()
    assert cl["deletedFiles"] == 2
    assert cl["freedBytes"] == 3072
    assert not (config.THUMBS_DIR / "a.webp").exists()

    # Prune sessions
    pr = c.post("/api/admin/ops/prune-sessions", headers=HEADERS).json()
    assert pr["removed"] == 1
    assert not bad_dir.exists()

    # Verify HFStateSync encrypts & restores admin/ files too!
    remote_store: dict[str, bytes] = {}

    class _FakeRepoInfo:
        private = True

    class _FakeApi:
        def repo_info(self, **kw):
            return _FakeRepoInfo()

        def create_commit(self, repo_id, operations, commit_message, repo_type=None, **kw):
            for op in operations:
                if hasattr(op, "path_or_fileobj"):
                    data = op.path_or_fileobj if isinstance(op.path_or_fileobj, bytes) else Path(op.path_or_fileobj).read_bytes()
                    remote_store[op.path_in_repo] = data
                else:
                    remote_store.pop(op.path_in_repo, None)

    def fake_snapshot_download(repo_id, repo_type, token, local_dir, allow_patterns, **kw):
        assert "admin/**" in allow_patterns
        root = Path(local_dir)
        for rel, payload in remote_store.items():
            target = root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
        return str(root)

    import huggingface_hub
    monkeypatch.setattr(huggingface_hub, "snapshot_download", fake_snapshot_download)

    sync = HFStateSync(repo_id="user/locket-data", token="hf_tok", backup_key="key123")
    assert sync.start(api=_FakeApi()) is True
    assert sync.flush() is True
    assert "admin/site_config.json.enc" in remote_store
    assert b"Huy Studio" not in remote_store["admin/site_config.json.enc"]

    # Wipe local admin/site_config.json and verify restore brings it back!
    cfg_file = config.ADMIN_DIR / "site_config.json"
    cfg_file.unlink()
    assert not cfg_file.exists()

    sync2 = HFStateSync(repo_id="user/locket-data", token="hf_tok", backup_key="key123")
    assert sync2.start(api=_FakeApi()) is True
    assert cfg_file.exists()
    assert "Huy Studio" in cfg_file.read_text(encoding="utf-8")


def test_admin_v2_user_drawer_notes_whitelist_sort_and_diagnostics(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-v2-check-99")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "v2pass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"boss@example.com"}))

    admin_store.record_login({"uid": "u_a", "name": "An", "username": "an"}, email="an@example.com")
    admin_store.record_login({"uid": "u_b", "name": "Binh", "username": "binh"}, email="binh@example.com")
    admin_store.record_event("u_b", "photo")
    admin_store.record_event("u_b", "photo")
    admin_store.record_event("u_b", "photobooth")

    c = TestClient(main.app)
    _unlock_secret_portal(c, "portal-v2-check-99", "v2pass")

    # Overview includes v2 fields: yesterday, topUsers, siteState, security, disk file counts
    ov = c.get("/api/admin/overview").json()
    assert "yesterday" in ov
    assert ov["topUsers"][0]["uid"] == "u_b"
    assert ov["siteState"]["maintenanceEnabled"] is False
    assert ov["security"]["stealth404"] is True
    assert ov["security"]["secretPortalEnabled"] is True
    assert "thumbsFiles" in ov["health"]["disk"]

    # Sort by moments puts u_b first
    sorted_u = c.get("/api/admin/users", params={"sort": "moments"}).json()
    assert sorted_u["users"][0]["uid"] == "u_b"

    # Save admin note & verify searchable + returned in user detail
    r_note = c.put("/api/admin/users/u_a/note", json={"note": "Bạn cùng lớp ĐH"}, headers=HEADERS)
    assert r_note.status_code == 200
    assert r_note.json()["note"] == "Bạn cùng lớp ĐH"
    det = c.get("/api/admin/users/u_a").json()
    assert det["note"] == "Bạn cùng lớp ĐH"
    assert c.get("/api/admin/users", params={"q": "cùng lớp"}).json()["filtered"] == 1

    # 1-tap toggle whitelist on user
    r_wl_on = c.post("/api/admin/users/u_a/whitelist", json={"enabled": True}, headers=HEADERS)
    assert r_wl_on.status_code == 200
    assert r_wl_on.json()["whitelisted"] is True
    wl_list = c.get("/api/admin/users", params={"filter": "whitelist"}).json()
    assert wl_list["filtered"] == 1 and wl_list["users"][0]["uid"] == "u_a"

    r_wl_off = c.post("/api/admin/users/u_a/whitelist", json={"enabled": False}, headers=HEADERS)
    assert r_wl_off.json()["whitelisted"] is False

    # Diagnostics probe (stub external tools for fast offline test)
    from backend.app import tools as tools_mod

    async def _fake_weather(q=""):
        return {"city": "Hà Nội", "temp": 26, "desc": "Nắng nhẹ"}

    async def _fake_music(limit=3):
        return [{"id": "1", "title": "Song"}]

    async def _fake_places(q):
        return [{"name": "Hồ Hoàn Kiếm"}]

    monkeypatch.setattr(tools_mod, "lookup_weather", _fake_weather)
    monkeypatch.setattr(tools_mod, "trending_music", _fake_music)
    monkeypatch.setattr(tools_mod, "search_places", _fake_places)

    diag = c.post("/api/admin/ops/diagnostics", headers=HEADERS)
    assert diag.status_code == 200
    checks = {ch["key"]: ch for ch in diag.json()["checks"]}
    assert checks["weather"]["ok"] is True
    assert "Nắng nhẹ" in checks["weather"]["detail"]
    assert checks["music"]["ok"] is True
    assert checks["places"]["ok"] is True


def test_locket_gold_vip_feedback_inbox_and_account_mutations(isolated_data, monkeypatch):
    _reset_admin_limits()
    with main._fb_lock:
        main._fb_attempts.clear()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-gold-vip-88")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "goldpass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"owner@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset({"uid_owner"}))

    # Register a regular user session and an owner session
    sid_user = main.store.new_id()
    main.store.register(sid_user, _MockUserProvider("uid_member", "member@example.com", "Minh", "minh24"))
    sid_owner = main.store.new_id()
    main.store.register(sid_owner, _MockUserProvider("uid_owner", "owner@example.com", "Huy", "trunghuy"))

    user_client = TestClient(main.app)
    user_client.cookies.set(config.COOKIE_NAME, sid_user)

    owner_client = TestClient(main.app)
    owner_client.cookies.set(config.COOKIE_NAME, sid_owner)

    # 1. Regular user defaults to non-Gold; Owner automatically has Gold
    s_user = user_client.get("/api/session").json()
    assert s_user["authenticated"] is True
    assert s_user["user"]["gold"]["active"] is False
    assert "isAdmin" not in s_user

    s_owner = owner_client.get("/api/session").json()
    assert s_owner["user"]["gold"]["active"] is True
    assert s_owner["isAdmin"] is True

    # 2. Regular user probing Admin Gold / Feedback routes gets Stealth 404
    assert user_client.get("/api/admin/feedback").status_code == 404
    assert user_client.post("/api/admin/users/uid_member/gold", json={"enabled": True}, headers=HEADERS).status_code == 404

    # 3. Regular user updates birthdate, changes password, and submits a Locket Gold request + bug report
    r_bd_bad = user_client.patch("/api/me/birthdate", json={"birthdate": "2099-99-99"}, headers=HEADERS)
    assert r_bd_bad.status_code == 422

    r_bd_ok = user_client.patch("/api/me/birthdate", json={"birthdate": "2004-08-15"}, headers=HEADERS)
    assert r_bd_ok.status_code == 200
    assert r_bd_ok.json()["birthdate"] == "2004-08-15"

    assert user_client.post("/api/me/password", json={"newPassword": "newsecurepassword"}, headers=HEADERS).status_code == 200
    assert user_client.post("/api/me/password-reset", headers=HEADERS).status_code == 200

    r_fb1 = user_client.post(
        "/api/feedback",
        json={
            "category": "gold_request",
            "title": "Xin mở khóa Locket Gold",
            "message": "Admin cấp Gold cho mình dùng chủ đề máy ảnh nhé!",
            "meta": {"platform": "iPhone", "appIcon": "classic"},
        },
        headers=HEADERS,
    )
    assert r_fb1.status_code == 200
    fb1_id = r_fb1.json()["id"]

    r_fb2 = user_client.post(
        "/api/feedback",
        json={"category": "bug", "title": "Lỗi nhỏ", "message": "Kiểm tra hộp thư báo lỗi"},
        headers=HEADERS,
    )
    assert r_fb2.status_code == 200
    fb2_id = r_fb2.json()["id"]

    # 4. Owner sees openFeedback=2 in Overview and manages Feedback + grants Locket Gold VIP
    ov = owner_client.get("/api/admin/overview").json()
    assert ov["kpi"]["openFeedback"] == 2
    assert ov["kpi"]["goldUsers"] == 0

    fb_gold = owner_client.get("/api/admin/feedback", params={"category": "gold_request"}).json()
    assert fb_gold["counts"]["gold_request"] == 1
    assert fb_gold["items"][0]["id"] == fb1_id
    assert fb_gold["items"][0]["isGold"] is False

    # Grant Gold VIP to uid_member
    r_grant = owner_client.post(
        "/api/admin/users/uid_member/gold",
        json={"enabled": True, "note": "Bạn thân VIP"},
        headers=HEADERS,
    )
    assert r_grant.status_code == 200
    assert r_grant.json()["isGold"] is True

    # Regular user immediately receives Gold VIP on /api/me and /api/session!
    me_after = user_client.get("/api/me").json()
    assert me_after["gold"]["active"] is True
    assert me_after["gold"]["tier"] == "vip"

    # Filter users by gold
    gold_users = owner_client.get("/api/admin/users", params={"filter": "gold"}).json()
    assert any(u["uid"] == "uid_member" and u["isGold"] is True for u in gold_users["users"])

    # Resolve Gold request & delete bug report
    r_patch = owner_client.patch(
        f"/api/admin/feedback/{fb1_id}",
        json={"status": "resolved", "adminNote": "Đã duyệt VIP"},
        headers=HEADERS,
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["item"]["status"] == "resolved"
    assert r_patch.json()["item"]["isGold"] is True

    assert owner_client.delete(f"/api/admin/feedback/{fb2_id}", headers=HEADERS).status_code == 200
    ov2 = owner_client.get("/api/admin/overview").json()
    assert ov2["kpi"]["openFeedback"] == 0
    assert ov2["kpi"]["goldUsers"] == 1

    # Revoke Gold VIP -> user reverts to free
    owner_client.post("/api/admin/users/uid_member/gold", json={"enabled": False}, headers=HEADERS)
    assert user_client.get("/api/session").json()["user"]["gold"]["active"] is False


def test_ai_looks_config_email_badge_rollcall_and_filters(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-ai-looks-99")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "aipass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"owner@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset({"uid_owner"}))
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    sid_user = main.store.new_id()
    user_prov = _MockUserProvider("uid_reg", "reg@example.com", "Lan", "lan22")
    main.store.register(sid_user, user_prov)

    sid_native_gold = main.store.new_id()
    native_prov = _MockUserProvider("uid_ios_gold", "ios@example.com", "Khoa", "khoagold")
    native_prov._me["badge"] = "locket_gold"
    main.store.register(sid_native_gold, native_prov)

    sid_owner = main.store.new_id()
    main.store.register(sid_owner, _MockUserProvider("uid_owner", "owner@example.com", "Huy", "trunghuy"))

    user_client = TestClient(main.app)
    user_client.cookies.set(config.COOKIE_NAME, sid_user)

    native_client = TestClient(main.app)
    native_client.cookies.set(config.COOKIE_NAME, sid_native_gold)

    owner_client = TestClient(main.app)
    owner_client.cookies.set(config.COOKIE_NAME, sid_owner)

    # 1. Native iOS Locket Gold badge ("locket_gold") automatically grants active Gold on web
    s_native = native_client.get("/api/session").json()
    assert s_native["user"]["gold"]["active"] is True
    assert s_native["user"]["gold"]["tier"] == "native"

    # 2. Stealth 404 for non-admins probing /api/admin/ai-config
    assert user_client.get("/api/admin/ai-config").status_code == 404
    assert user_client.put("/api/admin/ai-config", json={"apiKey": "AIzaFakeKey123456"}, headers=HEADERS).status_code == 404

    # 3. Initially aiLooksEnabled is False in public /api/site-config; raw key never exposed
    pub0 = user_client.get("/api/site-config").json()
    assert pub0["aiLooksEnabled"] is False

    # 4. Owner saves Gemini API Key -> masked in /api/admin/ai-config, boolean True in /api/site-config
    r_ai = owner_client.put(
        "/api/admin/ai-config",
        json={"apiKey": "AIzaSyTestSecretKey987654", "model": "gemini-2.5-flash-image"},
        headers=HEADERS,
    )
    assert r_ai.status_code == 200
    ai_json = r_ai.json()
    assert ai_json["hasKey"] is True
    assert "987654" not in ai_json["maskedKey"] or "AIza" in ai_json["maskedKey"]
    assert ai_json["maskedKey"] != "AIzaSyTestSecretKey987654"

    pub1 = user_client.get("/api/site-config").json()
    assert pub1["aiLooksEnabled"] is True
    assert "AIzaSyTestSecretKey987654" not in str(pub1)

    # 5. Test /api/tools/ai-look with mocked Gemini generator
    from backend.app import tools as tools_mod

    async def _fake_ai_look(img_bytes: bytes, *, prompt: str = "", api_key: str = "", model: str = "", look_id: str = "") -> bytes:
        assert len(img_bytes) > 0
        assert look_id == "princess"
        assert api_key == "AIzaSyTestSecretKey987654"
        return b"\xff\xd8\xff\xe0fakejpeg"

    monkeypatch.setattr(tools_mod, "generate_ai_look", _fake_ai_look)
    r_look = user_client.post(
        "/api/tools/ai-look",
        data={"lookId": "princess", "prompt": "Princess"},
        files={"image": ("selfie.jpg", b"\xff\xd8\xff\xe0input", "image/jpeg")},
        headers=HEADERS,
    )
    assert r_look.status_code == 200
    assert r_look.headers["content-type"] == "image/jpeg"
    assert r_look.content.startswith(b"\xff\xd8")
    # Stage 1 check: ai_look recorded under ai_look (NOT weather!)
    ov_ai = owner_client.get("/api/admin/overview").json()
    assert ov_ai["totals"]["ai_look"] >= 1
    assert ov_ai["totals"]["weather"] == 0

    # 6. Test /api/me/email, /api/me/badge (requires Gold), /api/rollcall, /api/filters
    assert user_client.patch("/api/me/email", json={"email": "not-an-email"}, headers=HEADERS).status_code == 422
    r_em = user_client.patch("/api/me/email", json={"email": "lan.new@example.com"}, headers=HEADERS)
    assert r_em.status_code == 200
    assert r_em.json()["email"] == "lan.new@example.com"

    # Non-Gold user cannot force Locket Gold badge upstream
    assert user_client.post("/api/me/badge", json={"enabled": True}, headers=HEADERS).status_code == 403
    # Native Gold / VIP / Owner can sync badge
    r_bg = native_client.post("/api/me/badge", json={"enabled": True}, headers=HEADERS)
    assert r_bg.status_code == 200
    assert r_bg.json()["badge"] == "locket_gold"

    r_rc = user_client.get("/api/rollcall?refresh=true")
    assert r_rc.status_code == 200
    assert len(r_rc.json()["posts"]) == 1
    assert r_rc.json()["posts"][0]["image"].startswith("/api/media")
    assert main.store.get(sid_user).last_rollcall_force is True

    # Stage 1 check: _throttle respects X-Forwarded-For per client IP
    _reset_admin_limits()
    from starlette.requests import Request as StarletteRequest
    req_a = StarletteRequest({"type": "http", "headers": [(b"x-forwarded-for", b"203.0.113.10, 10.0.0.1")], "client": ("10.0.0.1", 1234)})
    req_b = StarletteRequest({"type": "http", "headers": [(b"x-forwarded-for", b"203.0.113.20, 10.0.0.1")], "client": ("10.0.0.1", 1234)})
    for _ in range(3):
        main._throttle(req_a, limit=3, window=60)
    try:
        main._throttle(req_a, limit=3, window=60)
        assert False, "expected 429 for req_a"
    except main.HTTPException as exc:
        assert exc.status_code == 429
    main._throttle(req_b, limit=3, window=60)  # separate IP behind same proxy is not throttled!

    r_flt = user_client.get("/api/filters")
    assert r_flt.status_code == 200
    assert r_flt.json()["filters"][0]["name"] == "Warm Glow"

    # 7. Cross-user public visibility of Locket Gold badge:
    # Regular user (Lan) sees Owner (Huy)'s locket_gold badge across /api/friends, /api/feed, /api/conversations,
    # and sees an Admin-granted VIP Gold user's badge on /api/friends/{uid}/profile!
    owner_client.post("/api/admin/users/uidGold99/gold", json={"enabled": True}, headers=HEADERS)

    fr_list = user_client.get("/api/friends").json()["friends"]
    owner_in_friends = next(u for u in fr_list if u["uid"] == "uid_owner")
    reg_in_friends = next(u for u in fr_list if u["uid"] == "uid_reg")
    assert owner_in_friends["badge"] == "locket_gold"
    assert reg_in_friends["badge"] is None

    prof = user_client.get("/api/friends/uidGold99/profile").json()
    assert prof["user"]["badge"] == "locket_gold"
    assert user_client.get("/api/friends/uidRegular99/profile").json()["user"]["badge"] is None

    fd = user_client.get("/api/feed").json()["moments"]
    assert next(m for m in fd if m["id"] == "m_owner")["user"]["badge"] == "locket_gold"
    assert next(m for m in fd if m["id"] == "m_reg")["user"]["badge"] is None

    convs = user_client.get("/api/conversations").json()["conversations"]
    assert convs[0]["peer"]["badge"] == "locket_gold"

    # When Owner turns OFF their Locket Gold badge, other users immediately stop seeing it
    r_hide = owner_client.post("/api/me/badge", json={"enabled": False}, headers=HEADERS)
    assert r_hide.status_code == 200
    assert r_hide.json()["badgeVisible"] is False
    assert next(u for u in user_client.get("/api/friends").json()["friends"] if u["uid"] == "uid_owner")["badge"] is None
    assert next(m for m in user_client.get("/api/feed").json()["moments"] if m["id"] == "m_owner")["user"]["badge"] is None

    # Turn it back ON -> immediately visible to everyone again
    r_show = owner_client.post("/api/me/badge", json={"enabled": True}, headers=HEADERS)
    assert r_show.status_code == 200
    assert next(u for u in user_client.get("/api/friends").json()["friends"] if u["uid"] == "uid_owner")["badge"] == "locket_gold"


def test_stage2_prefs_streak_restore_rollcall_and_distances(isolated_data, monkeypatch):
    _reset_admin_limits()
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-stage2-77")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "s2pass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"owner@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset({"uid_owner"}))

    sid_user = main.store.new_id()
    user_prov = _MockUserProvider("uid_reg", "reg@example.com", "Lan", "lan22")
    main.store.register(sid_user, user_prov)

    sid_owner = main.store.new_id()
    owner_prov = _MockUserProvider("uid_owner", "owner@example.com", "Huy", "trunghuy")
    main.store.register(sid_owner, owner_prov)

    user_client = TestClient(main.app)
    user_client.cookies.set(config.COOKIE_NAME, sid_user)

    owner_client = TestClient(main.app)
    owner_client.cookies.set(config.COOKIE_NAME, sid_owner)

    # 1. Server-synced user preferences per uid (Camera Theme, Watermark, Ghost View, Close Friends)
    p0 = user_client.get("/api/me/prefs").json()
    assert p0["cameraTheme"] == "classic"
    assert p0["watermark"] is True
    assert p0["ghostView"] is False

    p1 = user_client.put(
        "/api/me/prefs",
        json={
            "cameraTheme": "film35",
            "watermark": False,
            "ghostView": True,
            "filmDateStamp": True,
            "closeFriends": [{"id": "g1", "name": "Hội bạn thân", "uids": ["uid_owner"]}],
        },
        headers=HEADERS,
    )
    assert p1.status_code == 200
    body1 = p1.json()
    assert body1["cameraTheme"] == "film35"
    assert body1["watermark"] is False
    assert body1["ghostView"] is True
    assert body1["filmDateStamp"] is True
    assert len(body1["closeFriends"]) == 1
    # Isolated per uid: owner still sees default prefs
    assert owner_client.get("/api/me/prefs").json()["cameraTheme"] == "classic"

    # 2. Streak Restoration is Gold-only
    r_sr_free = user_client.post("/api/me/streak-restore", json={"tz": 420}, headers=HEADERS)
    assert r_sr_free.status_code == 403

    r_sr_gold = owner_client.post("/api/me/streak-restore", json={"tz": 420}, headers=HEADERS)
    assert r_sr_gold.status_code == 200
    assert r_sr_gold.json()["ok"] is True
    assert len(r_sr_gold.json()["restoredDays"]) >= 1

    # 3. Post Weekly Rollcall using an uploaded JPEG image -> visible in GET /api/rollcall
    import io
    from PIL import Image as PilImage

    buf = io.BytesIO()
    PilImage.new("RGB", (64, 64), (255, 198, 41)).save(buf, format="JPEG")
    jpg_bytes = buf.getvalue()

    r_rc_post = owner_client.post(
        "/api/rollcall",
        data={"caption": "Rollcall cuối tuần vui quá!"},
        files={"image": ("rc.jpg", jpg_bytes, "image/jpeg")},
        headers=HEADERS,
    )
    assert r_rc_post.status_code == 200
    assert r_rc_post.json()["post"]["caption"] == "Rollcall cuối tuần vui quá!"

    rc_feed = user_client.get("/api/rollcall").json()["posts"]
    assert any(p.get("caption") == "Rollcall cuối tuần vui quá!" for p in rc_feed)

    # 4. Friend distances (Haversine Hà Nội <-> TP.HCM ~1136 km)
    owner_client.get("/api/friends/distances", params={"lat": 21.0285, "lon": 105.8542, "share": "true"})
    r_dist = user_client.get("/api/friends/distances", params={"lat": 10.7769, "lon": 106.7009, "share": "true"})
    assert r_dist.status_code == 200
    rows = r_dist.json()["distances"]
    owner_row = next((r for r in rows if r["user"]["uid"] == "uid_owner"), None)
    assert owner_row is not None
    assert 1100 <= owner_row["km"] <= 1200


def test_stage3_lockscreen_wallpaper_and_scheduled_locket(isolated_data, monkeypatch):
    _reset_admin_limits()
    from PIL import Image as PilImage
    import io
    from backend.app import scheduler as sched_mod

    sid = main.store.new_id()
    prov = _MockUserProvider("uid_s3", "s3@example.com", "Huy", "huy_s3")
    main.store.register(sid, prov)

    client = TestClient(main.app)
    client.cookies.set(config.COOKIE_NAME, sid)

    # 1. Dynamic 9:19.5 Lockscreen Wallpaper via logged-in session AND revocable iOS Shortcuts token
    r_tok1 = client.get("/api/me/wallpaper-token")
    assert r_tok1.status_code == 200
    tok1 = r_tok1.json()["token"]
    assert len(tok1) >= 20

    # Fetch without cookie using ?token= (simulating iOS Shortcuts)
    anon = TestClient(main.app)
    r_wp = anon.get(f"/api/tools/lockscreen-wallpaper?token={tok1}&tz=420")
    assert r_wp.status_code == 200
    assert r_wp.headers["content-type"] == "image/jpeg"
    img = PilImage.open(io.BytesIO(r_wp.content))
    assert img.size == (1170, 2532)

    # Rotating token revokes old token immediately
    r_tok2 = client.post("/api/me/wallpaper-token", headers=HEADERS)
    assert r_tok2.status_code == 200
    tok2 = r_tok2.json()["token"]
    assert tok2 != tok1
    assert anon.get(f"/api/tools/lockscreen-wallpaper?token={tok1}").status_code == 401
    assert anon.get(f"/api/tools/lockscreen-wallpaper?token={tok2}").status_code == 200

    # Cookie-authenticated wallpaper preview also works
    assert client.get("/api/tools/lockscreen-wallpaper").status_code == 200

    # 2. Scheduled Locket: enqueue, preview image, auto-dispatch at due time, delete
    buf = io.BytesIO()
    PilImage.new("RGB", (128, 128), (120, 180, 255)).save(buf, format="JPEG")
    jpg_bytes = buf.getvalue()

    past_ms = int(time.time() * 1000) - 60_000
    r_bad = client.post(
        "/api/scheduled",
        data={"sendAt": str(past_ms), "caption": "Quá khứ"},
        files={"image": ("s.jpg", jpg_bytes, "image/jpeg")},
        headers=HEADERS,
    )
    assert r_bad.status_code == 422

    future_ms = int(time.time() * 1000) + 120_000
    r_ok = client.post(
        "/api/scheduled",
        data={"sendAt": str(future_ms), "caption": "Chúc buổi sáng vui vẻ!"},
        files={"image": ("s.jpg", jpg_bytes, "image/jpeg")},
        headers=HEADERS,
    )
    assert r_ok.status_code == 200
    job = r_ok.json()["job"]
    assert job["status"] == "pending"

    r_img = client.get(job["imageUrl"])
    assert r_img.status_code == 200
    assert r_img.headers["content-type"] == "image/jpeg"

    # Not due yet -> 0 processed
    assert sched_mod.process_due_jobs(now_ms=future_ms - 5_000) == 0
    # Due now -> auto-posts to provider and marks sent!
    assert sched_mod.process_due_jobs(now_ms=future_ms + 5_000) == 1
    assert prov.last_posted["caption"] == "Chúc buổi sáng vui vẻ!"

    jobs_after = client.get("/api/scheduled").json()["jobs"]
    assert jobs_after[0]["id"] == job["id"]
    assert jobs_after[0]["status"] == "sent"
    assert jobs_after[0]["momentId"] == "m_posted_1"

    assert client.delete(f"/api/scheduled/{job['id']}", headers=HEADERS).status_code == 200
    assert client.get("/api/scheduled").json()["jobs"] == []


def test_stage4_webpush_vapid_subscribe_and_send(isolated_data, monkeypatch):
    _reset_admin_limits()
    from backend.app import webpush as wp_mod

    sid = main.store.new_id()
    main.store.register(sid, _MockUserProvider("uid_push", "push@example.com", "Huy", "huypush"))
    client = TestClient(main.app)
    client.cookies.set(config.COOKIE_NAME, sid)

    # 1. Auto-generates & persists EC P-256 VAPID keypair
    r_k1 = client.get("/api/push/vapid-key")
    assert r_k1.status_code == 200
    k1 = r_k1.json()
    assert k1["enabled"] is True
    assert len(k1["publicKey"]) >= 80
    assert k1["subscribedCount"] == 0
    # Stable across subsequent calls
    assert client.get("/api/push/vapid-key").json()["publicKey"] == k1["publicKey"]

    # 2. Invalid subscription rejected -> 422
    assert client.post("/api/push/subscribe", json={"endpoint": "http://bad"}, headers=HEADERS).status_code == 422

    # 3. Valid subscription stored
    sub_payload = {
        "endpoint": "https://fcm.googleapis.com/fcm/send/test-sub-123456",
        "keys": {
            "p256dh": "BOr7fakeKeyBase64UrlEncodedLengthAtLeast32Chars",
            "auth": "fakeAuthSecret1234",
        },
    }
    r_sub = client.post("/api/push/subscribe", json=sub_payload, headers=HEADERS)
    assert r_sub.status_code == 200
    assert r_sub.json()["subscribedCount"] == 1

    # 4. Real Web Push send path invoked via pywebpush (mocked network call)
    sent_calls = []

    def _fake_webpush(*, subscription_info, data, vapid_private_key, vapid_claims, ttl=0, timeout=0):
        sent_calls.append({"sub": subscription_info, "data": data, "priv": vapid_private_key, "claims": vapid_claims})

    monkeypatch.setattr(wp_mod, "_pywebpush_send", _fake_webpush)
    monkeypatch.setattr(wp_mod, "_HAS_WEBPUSH", True)

    r_test = client.post("/api/push/test", headers=HEADERS)
    assert r_test.status_code == 200
    assert r_test.json()["ok"] is True
    assert r_test.json()["sent"] == 1
    assert len(sent_calls) == 1
    assert sent_calls[0]["sub"]["endpoint"] == sub_payload["endpoint"]
    assert "Locket Web Push" in sent_calls[0]["data"]

    # 5. Expired 410 Gone subscription is pruned automatically
    class _FakeResp:
        status_code = 410

    def _fake_gone(**kwargs):
        exc = wp_mod.WebPushException("Gone")
        exc.response = _FakeResp()
        raise exc

    monkeypatch.setattr(wp_mod, "_pywebpush_send", _fake_gone)
    res_gone = wp_mod.send_push_to_uid("uid_push", "Title", "Body")
    assert res_gone["pruned"] == 1
    assert wp_mod.list_subscriptions("uid_push") == []

    # 6. Subscribe again then unsubscribe cleanly
    client.post("/api/push/subscribe", json=sub_payload, headers=HEADERS)
    r_unsub = client.post("/api/push/unsubscribe", json={"endpoint": sub_payload["endpoint"]}, headers=HEADERS)
    assert r_unsub.status_code == 200
    assert r_unsub.json()["subscribedCount"] == 0


def test_feed_speed_direct_cdn_thumb_alias_and_prewarm(isolated_data, monkeypatch):
    _reset_admin_limits()
    import asyncio
    import hashlib
    import io
    from PIL import Image as PilImage

    sid = main.store.new_id()
    main.store.register(sid, _MockUserProvider("uid_fast", "fast@example.com", "Huy", "huyfast"))
    client = TestClient(main.app)
    client.cookies.set(config.COOKIE_NAME, sid)

    # 1. CSP allows direct CDN image loading from firebasestorage & locketcamera
    r_health = client.get("/api/health")
    csp = r_health.headers.get("content-security-policy", "")
    assert "https://firebasestorage.googleapis.com" in csp
    assert "https://*.locketcamera.com" in csp

    # 2. Pre-warm background task downloads each URL ONCE and generates BOTH 128px and 360px WebP thumbs
    buf = io.BytesIO()
    PilImage.new("RGB", (600, 600), (255, 180, 60)).save(buf, format="JPEG")
    jpg_bytes = buf.getvalue()
    fetch_count = 0

    class _FakeStreamResp:
        status_code = 200
        headers = {"content-type": "image/jpeg"}

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def aiter_bytes(self, chunk_size=65536):
            yield jpg_bytes

    class _FakeHttpClient:
        def stream(self, method, url):
            nonlocal fetch_count
            fetch_count += 1
            return _FakeStreamResp()

    monkeypatch.setattr(main, "_get_media_client", lambda: _FakeHttpClient())

    cdn_url = "https://firebasestorage.googleapis.com/v0/b/locket-img/o/users%2Fu1%2Fmoments%2Fthumbnails%2Fm1.webp?alt=media"
    warmed = asyncio.run(main._prewarm_thumbnails([cdn_url]))
    assert warmed == 2
    assert fetch_count == 1  # single download produced BOTH 128 and 360 WebP cache files!

    h = hashlib.sha256(cdn_url.encode()).hexdigest()[:40]
    assert (config.THUMBS_DIR / f"{h}_128.webp").is_file()
    assert (config.THUMBS_DIR / f"{h}_360.webp").is_file()

    # 3. /api/thumb hits the pre-warmed disk cache directly (0 extra upstream fetches!)
    r_t128 = client.get("/api/thumb", params={"u": cdn_url, "w": 128})
    r_t360 = client.get("/api/thumb", params={"u": cdn_url, "w": 360})
    assert r_t128.status_code == 200 and r_t128.headers["content-type"] == "image/webp"
    assert r_t360.status_code == 200 and r_t360.headers["content-type"] == "image/webp"
    assert fetch_count == 1


def test_three_tier_gold_activation_priority_and_restore(isolated_data, monkeypatch):
    _reset_admin_limits()
    from backend.app.providers.live import detect_official_gold

    # 1. Tier 1 official detector covers SDK profile fields AND Firestore REST typed fields
    assert detect_official_gold({"badge": "locket_gold"})[0] is True
    assert detect_official_gold({"is_gold": True})[0] is True
    assert detect_official_gold({"gold_tier": "yearly"})[0] is True
    ok_sub, yr_sub = detect_official_gold({
        "subscription": {"active": True, "product_id": "locket_gold_annual", "started_at": "2025-05-01T00:00:00Z"},
    })
    assert ok_sub is True and yr_sub == "2025"
    # Expired subscription must NOT grant official Gold
    assert detect_official_gold({"subscription": {"expires_at": "2020-01-01T00:00:00Z"}})[0] is False
    # Firestore users/{uid} document fallback
    fs_doc = {
        "fields": {
            "subscription": {
                "mapValue": {
                    "fields": {
                        "status": {"stringValue": "active"},
                        "started_at": {"timestampValue": "2024-09-10T00:00:00Z"},
                    },
                },
            },
        },
    }
    ok_fs, yr_fs = detect_official_gold({"first_name": "An"}, fs_doc)
    assert ok_fs is True and yr_fs == "2024"

    # Setup Admin + Tier 2 LOCKET_GOLD_USERS env var (mixed case, @ prefix, whitespace)
    monkeypatch.setattr(config, "ADMIN_PATH", "portal-3tier-gold")
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "tierpass")
    monkeypatch.setattr(config, "ADMIN_EMAILS", frozenset({"owner@example.com"}))
    monkeypatch.setattr(config, "ADMIN_UIDS", frozenset({"uid_owner"}))
    monkeypatch.setattr(config, "GOLD_USERS", frozenset())
    monkeypatch.setenv("LOCKET_GOLD_USERS", " @VipUser , UID_ENV_99 ")

    # Register users for each tier
    sid_owner = main.store.new_id()
    main.store.register(sid_owner, _MockUserProvider("uid_owner", "owner@example.com", "Huy", "trunghuy"))

    sid_official = main.store.new_id()
    prov_official = _MockUserProvider("uid_off1", "off@example.com", "Mai", "vipuser")  # also matches env!
    prov_official._me["officialGold"] = True
    prov_official._me["officialGoldSince"] = "2025"
    main.store.register(sid_official, prov_official)

    sid_env_name = main.store.new_id()
    main.store.register(sid_env_name, _MockUserProvider("uid_env_name", "v1@example.com", "Nam", "VIPUSER"))

    sid_env_uid = main.store.new_id()
    main.store.register(sid_env_uid, _MockUserProvider("uid_env_99", "v2@example.com", "Linh", "linh99"))

    sid_free = main.store.new_id()
    prov_free = _MockUserProvider("uid_free1", "free@example.com", "Minh", "minhfree")
    main.store.register(sid_free, prov_free)

    c_owner = TestClient(main.app)
    c_owner.cookies.set(config.COOKIE_NAME, sid_owner)
    c_off = TestClient(main.app)
    c_off.cookies.set(config.COOKIE_NAME, sid_official)
    c_env1 = TestClient(main.app)
    c_env1.cookies.set(config.COOKIE_NAME, sid_env_name)
    c_env2 = TestClient(main.app)
    c_env2.cookies.set(config.COOKIE_NAME, sid_env_uid)
    c_free = TestClient(main.app)
    c_free.cookies.set(config.COOKIE_NAME, sid_free)

    # Tier 1 wins over Tier 2 & Tier 3 even when username is in LOCKET_GOLD_USERS
    me_off = c_off.get("/api/me").json()
    assert me_off["isGold"] is True
    assert me_off["goldSource"] == "official"
    assert me_off["badge"] == "locket_gold"
    assert me_off["gold"]["since"] == "2025"

    # Tier 2 matches username (case-insensitive, @ stripped) and UID without granting Admin access
    me_env1 = c_env1.get("/api/me").json()
    assert me_env1["isGold"] is True
    assert me_env1["goldSource"] == "vip"
    assert me_env1["badge"] == "locket_gold"
    assert c_env1.get("/api/admin/overview").status_code == 404

    me_env2 = c_env2.get("/api/me").json()
    assert me_env2["isGold"] is True
    assert me_env2["goldSource"] == "vip"
    assert me_env2["badge"] == "locket_gold"

    # Tier 2 public badge visible to friends automatically via enrich_user_public
    pub_env = admin_store.enrich_user_public({"uid": "uid_env_name", "username": "vipuser", "name": "Nam", "badge": None})
    assert pub_env["badge"] == "locket_gold"

    # Tier 3: regular user starts non-Gold, sends request with uid & username, Admin grants -> goldSource="admin"
    me_free0 = c_free.get("/api/me").json()
    assert me_free0["isGold"] is False
    assert me_free0["goldSource"] is None
    assert me_free0["badge"] is None
    assert c_free.post("/api/me/streak-restore", json={"tz": 420}, headers=HEADERS).status_code == 403

    r_req = c_free.post(
        "/api/feedback",
        json={"category": "gold_request", "title": "Xin mở Gold", "message": "Mở giúp @minhfree nhé"},
        headers=HEADERS,
    )
    assert r_req.status_code == 200
    fb_items = c_owner.get("/api/admin/feedback", params={"category": "gold_request"}).json()["items"]
    assert fb_items[0]["uid"] == "uid_free1" and fb_items[0]["username"] == "minhfree"

    r_grant = c_owner.post("/api/admin/users/uid_free1/gold", json={"enabled": True}, headers=HEADERS)
    assert r_grant.status_code == 200
    assert r_grant.json()["isGold"] is True
    assert r_grant.json()["goldSource"] == "admin"

    # Restore purchase endpoint & /api/me reflect Tier 3 immediately and unlock Streak Restoration
    r_restore = c_free.post("/api/me/gold/restore", headers=HEADERS)
    assert r_restore.status_code == 200
    assert r_restore.json()["restored"] is True
    assert r_restore.json()["isGold"] is True
    assert r_restore.json()["goldSource"] == "admin"
    assert r_restore.json()["user"]["badge"] == "locket_gold"
    assert c_free.post("/api/me/streak-restore", json={"tz": 420}, headers=HEADERS).status_code == 200

    # Tier 1 upgrade: if user later buys Official Gold on iPhone, Restore Purchase upgrades goldSource -> "official"
    prov_free._me["officialGold"] = True
    r_restore2 = c_free.post("/api/me/gold/restore", headers=HEADERS)
    assert r_restore2.status_code == 200
    assert r_restore2.json()["goldSource"] == "official"








