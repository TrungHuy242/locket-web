"""Tests for OpenRouter 4-model free round-robin rotation, failover cooldown, Admin AI config, and caption suggestions."""
from __future__ import annotations

import asyncio
import io
import json

import httpx
from fastapi.testclient import TestClient
from PIL import Image

from backend.app import config, main, tools
from backend.app.admin_store import admin_store

WEB_H = {"X-Locket-Client": "web"}


def _sample_jpeg() -> bytes:
    img = Image.new("RGB", (200, 200), (220, 175, 110))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def test_openrouter_default_4_models_and_round_robin(monkeypatch):
    tools._OPENROUTER_COOLDOWN.clear()
    tools._OPENROUTER_RR_INDEX = 0
    monkeypatch.delenv("OPENROUTER_MODELS", raising=False)

    defaults = config.get_openrouter_default_models()
    assert defaults == [
        "openrouter/free",
        "nvidia/nemotron-3-ultra:free",
        "google/gemma-4-31b-it:free",
        "liquid/lfm-3.1-8b-instruct:free",
    ]

    catalog = {
        "openrouter/free": {"text", "image"},
        "nvidia/nemotron-3.5-super-vl:free": {"text", "image"},
        "nvidia/nemotron-3-ultra-550b-a55b:free": {"text"},
        "google/gemma-4-31b-it:free": {"text", "image"},
        "liquid/lfm-3-1.7b:free": {"text"},
    }

    # 4 consecutive text requests rotate starting slot across all 4 configured models
    first_models = [
        tools.build_openrouter_plan(defaults, has_image=False, catalog=catalog)[0][0]
        for _ in range(4)
    ]
    assert first_models == [
        "openrouter/free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "google/gemma-4-31b-it:free",
        "liquid/lfm-3-1.7b:free",
    ]

    # Vision requests map nemotron ultra -> vision sibling and place vision models before text fallback
    tools._OPENROUTER_RR_INDEX = 1
    vision_plan = tools.build_openrouter_plan(defaults, has_image=True, catalog=catalog)
    assert vision_plan[0] == ("nvidia/nemotron-3.5-super-vl:free", True)
    assert ("google/gemma-4-31b-it:free", True) in vision_plan
    assert ("openrouter/free", True) in vision_plan
    assert ("liquid/lfm-3-1.7b:free", False) in vision_plan


def test_openrouter_429_failover_and_cooldown(monkeypatch):
    tools._OPENROUTER_COOLDOWN.clear()
    tools._OPENROUTER_RR_INDEX = 0
    calls: list[str] = []

    sample_json = json.dumps([
        {"tone": "funny", "label": "Hài hước", "text": "Nắng quá nên mặt hơi ngơ 😅"},
        {"tone": "chill", "label": "Chill", "text": "Chiều nhẹ nhàng cùng ly trà đá 🧋"},
        {"tone": "cute", "label": "Dễ thương", "text": "Gửi bạn một chút nắng ấm ☀️"},
        {"tone": "genz", "label": "Gen Z", "text": "Vibe hôm nay 10 điểm không nhưng ✨"},
    ], ensure_ascii=False)

    async def fake_catalog(_client, _key):
        return {
            "openrouter/free": {"text", "image"},
            "google/gemma-4-31b-it:free": {"text", "image"},
            "nvidia/nemotron-3.5-super-vl:free": {"text", "image"},
        }

    async def fake_post(self, url, headers=None, json=None, **kwargs):
        mdl = (json or {}).get("model", "")
        calls.append(mdl)
        if mdl == "openrouter/free":
            return httpx.Response(429, json={"error": {"message": "Rate limited"}})
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": f"<think>draft</think>{sample_json}"}}]},
        )

    monkeypatch.setattr(tools, "_refresh_openrouter_catalog", fake_catalog)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    res = asyncio.run(
        tools.suggest_captions(
            _sample_jpeg(),
            openrouter_key="sk-or-v1-test-key",
            openrouter_models=[
                "openrouter/free",
                "nvidia/nemotron-3-ultra:free",
                "google/gemma-4-31b-it:free",
                "liquid/lfm-3.1-8b-instruct:free",
            ],
        )
    )
    assert len(res) == 4
    assert res[0]["tone"] == "funny"
    assert calls[0] == "openrouter/free"
    assert calls[1] == "nvidia/nemotron-3.5-super-vl:free"
    # Rate-limited model is now on cooldown
    assert tools._is_openrouter_cooled_down("openrouter/free") is True


def test_admin_store_openrouter_config_and_endpoint(isolated_data, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    admin_store.reload_from_disk()

    saved = admin_store.set_ai_config(
        openrouter_api_key="sk-or-v1-secret1234567890abcd",
        openrouter_models=[
            "openrouter/free",
            "nvidia/nemotron-3-ultra:free",
            "google/gemma-4-31b-it:free",
            "liquid/lfm-3.1-8b-instruct:free",
        ],
        actor="owner",
    )
    assert saved["openrouterConfigured"] is True
    assert saved["provider"] == "openrouter"
    assert len(saved["openrouterModels"]) == 4
    assert "secret1234" not in saved["openrouterMaskedKey"]

    class _FakeProv:
        def me(self):
            return {"uid": "u_or", "email": "or@example.com"}

    monkeypatch.setattr(main.store, "get", lambda s: _FakeProv() if s == "o" * 32 else None)

    async def fake_suggest(*args, **kwargs):
        assert kwargs.get("openrouter_key") == "sk-or-v1-secret1234567890abcd"
        assert len(kwargs.get("openrouter_models") or []) == 4
        return [{"tone": "chill", "label": "Chill", "text": "Chiều chill ghê ☁️"}]

    monkeypatch.setattr(tools, "suggest_captions", fake_suggest)

    client = TestClient(main.app, cookies={config.COOKIE_NAME: "o" * 32})
    r = client.post(
        "/api/tools/suggest-caption",
        files={"image": ("shot.jpg", _sample_jpeg(), "image/jpeg")},
        headers=WEB_H,
    )
    assert r.status_code == 200
    assert r.json()["suggestions"][0]["text"] == "Chiều chill ghê ☁️"
