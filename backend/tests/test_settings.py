"""
Tests for /api/settings (app settings CRUD).
"""

from __future__ import annotations

from httpx import AsyncClient


class TestSettings:
    async def test_get_settings_returns_list(self, client: AsyncClient) -> None:
        resp = await client.get("/api/settings")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    async def test_default_settings_seeded(self, client: AsyncClient) -> None:
        resp = await client.get("/api/settings")
        keys = [s["key"] for s in resp.json()]
        assert "ai_api_url" in keys
        assert "ai_api_key" in keys
        assert "ai_model" in keys

    async def test_update_setting(self, client: AsyncClient) -> None:
        resp = await client.put(
            "/api/settings/ai_model",
            json={"value": "gpt-4o"},
        )
        assert resp.status_code == 200
        assert resp.json()["value"] == "gpt-4o"

    async def test_update_creates_new_key(self, client: AsyncClient) -> None:
        resp = await client.put(
            "/api/settings/custom_key",
            json={"value": "custom_value"},
        )
        assert resp.status_code == 200
        assert resp.json()["key"] == "custom_key"

    async def test_get_single_setting(self, client: AsyncClient) -> None:
        await client.put("/api/settings/ai_model", json={"value": "gpt-4o-mini"})
        resp = await client.get("/api/settings/ai_model")
        assert resp.status_code == 200
        assert resp.json()["value"] == "gpt-4o-mini"

    async def test_get_nonexistent_setting_returns_404(
        self, client: AsyncClient
    ) -> None:
        resp = await client.get("/api/settings/does_not_exist")
        assert resp.status_code == 404


class TestSecretsAndBulk:
    async def test_api_key_is_masked_on_read(self, client: AsyncClient) -> None:
        await client.put("/api/settings/ai_api_key", json={"value": "sk-super-secret"})
        listing = (await client.get("/api/settings")).json()
        key = next(s for s in listing if s["key"] == "ai_api_key")
        assert key["value"] == "********" and key["secret"] is True
        single = (await client.get("/api/settings/ai_api_key")).json()
        assert "sk-super-secret" not in str(single)

    async def test_mask_roundtrip_keeps_stored_key(self, client: AsyncClient) -> None:
        import aiosqlite
        from backend.database import get_db_path

        await client.put("/api/settings/ai_api_key", json={"value": "sk-keep-me"})
        await client.put("/api/settings", json={"values": {"ai_api_key": "********", "ai_model": "m1"}})
        async with aiosqlite.connect(get_db_path()) as raw:
            cur = await raw.execute("SELECT value FROM app_settings WHERE key='ai_api_key'")
            assert (await cur.fetchone())[0] == "sk-keep-me"

    async def test_bulk_is_atomic_and_validates_keys(self, client: AsyncClient) -> None:
        resp = await client.put(
            "/api/settings", json={"values": {"ai_model": "x", "evil_key": "y"}}
        )
        assert resp.status_code == 422
        model = (await client.get("/api/settings/ai_model")).json()["value"]
        assert model != "x"

    async def test_bulk_saves_all(self, client: AsyncClient) -> None:
        resp = await client.put(
            "/api/settings",
            json={"values": {"ai_api_url": "https://api.example/v1", "ai_model": "gpt-x"}},
        )
        assert resp.status_code == 200
        assert (await client.get("/api/settings/ai_model")).json()["value"] == "gpt-x"
