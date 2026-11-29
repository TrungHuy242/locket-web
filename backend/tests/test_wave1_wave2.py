"""Tests for Wave 1 (hidden moments per uid) and Wave 2 (Multi-Account vault & Friend ZIP export)."""
from __future__ import annotations

import zipfile
import io

from fastapi.testclient import TestClient

from backend.app import config, main

WEB_H = {"X-Locket-Client": "web"}


class _FakeProvider:
    def __init__(self, uid: str, email: str, name: str, username: str):
        self._uid = uid
        self._email = email
        self._user = {
            "uid": uid,
            "email": email,
            "name": name,
            "firstName": (name.split() or [""])[0],
            "lastName": "",
            "username": username,
            "avatar": None,
        }
        self._moments = [
            {"id": f"m_{uid}_1", "author": "friend_alice", "image": "https://firebasestorage.googleapis.com/a1.jpg", "createdAt": 1700000001000},
            {"id": f"m_{uid}_2", "author": "friend_bob", "image": "https://firebasestorage.googleapis.com/b1.jpg", "createdAt": 1700000002000},
        ]

    def me(self, refresh: bool = False):
        return dict(self._user)

    def logout(self):
        return None

    def memories(self, author=None, limit=60, **kw):
        rows = [m for m in self._moments if not author or m["author"] == author][:limit]
        return {"moments": rows}

    def export_targets(self, ids: list[str]):
        by_id = {m["id"]: m for m in self._moments}
        out = []
        for mid in ids:
            m = by_id.get(mid)
            if m:
                out.append({"id": m["id"], "url": m["image"], "is_video": False, "createdAt": m["createdAt"]})
        return out


def test_hidden_moments_per_uid_endpoints(isolated_data, monkeypatch):
    prov_a = _FakeProvider("uid_a", "a@example.com", "Alice", "alice")
    prov_b = _FakeProvider("uid_b", "b@example.com", "Bob", "bob")
    sid_a, sid_b = "a" * 32, "b" * 32
    monkeypatch.setattr(main.store, "get", lambda s: prov_a if s == sid_a else (prov_b if s == sid_b else None))

    ca = TestClient(main.app, cookies={config.COOKIE_NAME: sid_a})
    cb = TestClient(main.app, cookies={config.COOKIE_NAME: sid_b})

    r1 = ca.post("/api/me/hidden-moments", json={"momentId": "mom_001"}, headers=WEB_H)
    assert r1.status_code == 200
    assert r1.json()["hiddenMoments"] == ["mom_001"]

    r2 = ca.post("/api/me/hidden-moments", json={"momentId": "mom_002"}, headers=WEB_H)
    assert r2.status_code == 200
    assert r2.json()["hiddenMoments"] == ["mom_001", "mom_002"]

    # Persisted in /api/me/prefs for uid_a, isolated from uid_b
    pa = ca.get("/api/me/prefs").json()
    pb = cb.get("/api/me/prefs").json()
    assert pa["hidden_moments"] == ["mom_001", "mom_002"]
    assert pa["hiddenMoments"] == ["mom_001", "mom_002"]
    assert pb["hidden_moments"] == []

    # Unhide works
    r3 = ca.delete("/api/me/hidden-moments/mom_001", headers=WEB_H)
    assert r3.status_code == 200
    assert r3.json()["hiddenMoments"] == ["mom_002"]


def test_multi_account_vault_and_browser_isolation(isolated_data, monkeypatch):
    main._attempts.clear()
    sessions: dict[str, _FakeProvider] = {}
    counter = {"n": 0}

    class _FakeLiveProvider(_FakeProvider):
        def __init__(self, folder):
            super().__init__("", "", "", "")
            self.folder = folder

        def login(self, email: str, password: str):
            uid = "uid_one" if "one@" in email else "uid_two"
            name = "Account One" if uid == "uid_one" else "Account Two"
            uname = "acctone" if uid == "uid_one" else "accttwo"
            self._uid = uid
            self._email = email
            self._user = {"uid": uid, "email": email, "name": name, "firstName": name.split()[0], "username": uname}
            return dict(self._user)

    def fake_new_id():
        counter["n"] += 1
        return f"sid_{counter['n']:024d}"

    monkeypatch.setattr(main, "LiveProvider", _FakeLiveProvider)
    monkeypatch.setattr(main.store, "new_id", fake_new_id)
    monkeypatch.setattr(main.store, "register", lambda sid, prov: sessions.__setitem__(sid, prov))
    monkeypatch.setattr(main.store, "get", lambda sid: sessions.get(sid))
    monkeypatch.setattr(main.store, "destroy", lambda sid: sessions.pop(sid, None))

    browser_a = TestClient(main.app)
    # 1. Sign in first account
    r1 = browser_a.post("/api/auth/login", json={"email": "one@example.com", "password": "pw"}, headers=WEB_H)
    assert r1.status_code == 200
    assert r1.json()["user"]["uid"] == "uid_one"

    # 2. Add second account with keepSession=True
    r2 = browser_a.post(
        "/api/auth/login",
        json={"email": "two@example.com", "password": "pw", "keepSession": True},
        headers=WEB_H,
    )
    assert r2.status_code == 200
    assert r2.json()["user"]["uid"] == "uid_two"

    # 3. Browser A sees both accounts in its vault, with uid_two active
    accts = browser_a.get("/api/auth/accounts").json()["accounts"]
    assert {a["uid"] for a in accts} == {"uid_one", "uid_two"}
    active_map = {a["uid"]: a["active"] for a in accts}
    assert active_map == {"uid_one": False, "uid_two": True}

    # 4. Browser A switches back to uid_one in 1 tap
    sw = browser_a.post("/api/auth/switch", json={"uid": "uid_one"}, headers=WEB_H)
    assert sw.status_code == 200
    assert sw.json()["user"]["uid"] == "uid_one"
    assert browser_a.get("/api/session").json()["user"]["uid"] == "uid_one"

    # 5. Browser B (different browser with its own session) CANNOT see or switch to Browser A's accounts
    sid_other = "z" * 32
    sessions[sid_other] = _FakeProvider("uid_other", "other@example.com", "Other", "other")
    browser_b = TestClient(main.app, cookies={config.COOKIE_NAME: sid_other})
    b_accts = browser_b.get("/api/auth/accounts").json()["accounts"]
    assert [a["uid"] for a in b_accts] == ["uid_other"]
    assert browser_b.post("/api/auth/switch", json={"uid": "uid_one"}, headers=WEB_H).status_code == 404
    assert browser_b.delete("/api/auth/accounts/uid_one", headers=WEB_H).status_code == 404

    # 6. Browser A removes saved uid_two -> stays signed in as uid_one
    rm = browser_a.delete("/api/auth/accounts/uid_two", headers=WEB_H)
    assert rm.status_code == 200
    assert rm.json()["signedOut"] is False
    left = browser_a.get("/api/auth/accounts").json()["accounts"]
    assert [a["uid"] for a in left] == ["uid_one"]


def test_friend_zip_export_by_author(isolated_data, monkeypatch):
    prov = _FakeProvider("uid_me", "me@example.com", "Me", "me")
    sid = "m" * 32
    monkeypatch.setattr(main.store, "get", lambda s: prov if s == sid else None)

    class _FakeResp:
        status_code = 200
        headers = {"content-type": "image/jpeg"}

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def aiter_bytes(self, chunk_size=65536):
            yield b"\xff\xd8\xff\xe0jpeg-bytes"

    class _FakeClient:
        def stream(self, method, url):
            return _FakeResp()

    monkeypatch.setattr(main, "_get_media_client", lambda: _FakeClient())

    c = TestClient(main.app, cookies={config.COOKIE_NAME: sid})
    res = c.post("/api/memories/export", json={"author": "friend_alice"}, headers=WEB_H)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(res.content)) as zf:
        names = zf.namelist()
        assert len(names) == 1
        assert "m_uid_me_1" in names[0]
        assert zf.read(names[0]) == b"\xff\xd8\xff\xe0jpeg-bytes"
