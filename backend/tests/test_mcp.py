"""Tests for the remote MCP endpoint (/mcp): auth, scopes, tools, access control."""

from __future__ import annotations

import asyncio
import json
import time
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator

import pytest
import pytest_asyncio
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from httpx import ASGITransport, AsyncClient
from jose import jwk, jwt

BASE = "https://sc.example.com"
ISSUER = "https://idp.example.com/application/o/subcontrol/"
HEADERS = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}

_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PRIV_PEM = _KEY.private_bytes(
    serialization.Encoding.PEM,
    serialization.PrivateFormat.PKCS8,
    serialization.NoEncryption(),
).decode()
_PUB_PEM = _KEY.public_key().public_bytes(
    serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
).decode()
_JWKS = {"keys": [{**jwk.construct(_PUB_PEM, "RS256").to_dict(), "kid": "k1", "use": "sig"}]}


def make_token(
    sub: str = "u1",
    aud: str = f"{BASE}/mcp",
    scope: str = "subcontrol:read subcontrol:write",
    iss: str = ISSUER,
) -> str:
    now = int(time.time())
    claims = {"iss": iss, "sub": sub, "aud": aud, "scope": scope, "iat": now, "exp": now + 600}
    return jwt.encode(claims, _PRIV_PEM, algorithm="RS256", headers={"kid": "k1"})


async def rpc(client: AsyncClient, method: str, params: dict | None = None, token: str | None = None):
    headers = dict(HEADERS)
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    return await client.post("/mcp", json=body, headers=headers)


async def call(client: AsyncClient, name: str, args: dict, token: str | None = None) -> dict[str, Any]:
    resp = await rpc(client, "tools/call", {"name": name, "arguments": args}, token)
    assert resp.status_code == 200, resp.text
    return resp.json()["result"]


def payload(result: dict[str, Any]) -> Any:
    if result.get("structuredContent") is not None:
        return result["structuredContent"]
    return json.loads(result["content"][0]["text"])


@pytest_asyncio.fixture()
async def mcp_app(test_db_path: str) -> AsyncGenerator[Any, None]:
    from backend import config as cfg
    from backend.database import close_db
    from backend.mcp_http import auth as mcp_auth
    from backend.main import create_app

    s = cfg.settings
    saved = (s.database_url, s.dev_mode, s.mcp_enabled, s.public_base_url, s.oidc_issuer_url, s.secret_key)
    s.database_url = f"sqlite+aiosqlite:///{test_db_path}"
    s.mcp_enabled = True
    s.public_base_url = BASE
    s.oidc_issuer_url = ISSUER
    s.secret_key = "test"
    s.mcp_oidc_issuer_url = ""
    mcp_auth._jwks_cache, mcp_auth._jwks_issuer = _JWKS, ISSUER
    app = create_app()
    try:
        yield app
    finally:
        await close_db(app)
        mcp_auth._jwks_cache = None
        (s.database_url, s.dev_mode, s.mcp_enabled, s.public_base_url, s.oidc_issuer_url, s.secret_key) = saved


@asynccontextmanager
async def _serving(app, host: str = "sc.example.com") -> AsyncGenerator[AsyncClient, None]:
    """Run the MCP session manager in its own task (anyio scopes must enter/exit in one task)."""
    ready, stop = asyncio.Event(), asyncio.Event()

    async def runner() -> None:
        async with _find_manager(app).run():
            ready.set()
            await stop.wait()

    task = asyncio.create_task(runner())
    await ready.wait()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url=f"https://{host}") as c:
            yield c
    finally:
        stop.set()
        await task


@pytest_asyncio.fixture()
async def dev_mcp(mcp_app) -> AsyncGenerator[AsyncClient, None]:
    from backend import config as cfg

    cfg.settings.dev_mode = True
    async with _serving(mcp_app) as c:
        yield c


@pytest_asyncio.fixture()
async def prod_mcp(mcp_app) -> AsyncGenerator[AsyncClient, None]:
    from backend import config as cfg

    cfg.settings.dev_mode = False
    async with _serving(mcp_app) as c:
        yield c


def _find_manager(app):
    # create_app keeps the server in the lifespan closure; reach it through the mounted endpoint.
    route = next(r for r in app.router.routes if getattr(r, "path", "") == "/mcp")
    endpoint = route.endpoint
    # McpEndpoint wraps the SDK ASGI app, which holds the session manager on its lifespan state.
    from backend import mcp_http

    return mcp_http.server._LAST_SERVER.session_manager


async def _seed_user(user_id: str, *, admin: bool = False, bucket: str | None = None) -> None:
    import aiosqlite
    from backend.database import get_db_path

    async with aiosqlite.connect(get_db_path()) as db:
        await db.execute(
            "INSERT OR REPLACE INTO users (id, username, is_admin) VALUES (?, ?, ?)",
            (user_id, f"user-{user_id}", int(admin)),
        )
        if bucket:
            await db.execute("INSERT OR IGNORE INTO user_buckets (user_id, bucket_id) VALUES (?, ?)", (user_id, bucket))
        await db.commit()


async def _seed_bucket(name: str) -> str:
    import aiosqlite
    from backend.database import get_db_path

    async with aiosqlite.connect(get_db_path()) as db:
        async with db.execute("INSERT INTO buckets (name) VALUES (?) RETURNING id", (name,)) as cur:
            row = await cur.fetchone()
        await db.commit()
    return row[0]


class TestMetadataAndAuth:
    async def test_protected_resource_metadata(self, prod_mcp: AsyncClient) -> None:
        resp = await prod_mcp.get("/.well-known/oauth-protected-resource/mcp")
        assert resp.status_code == 200
        body = resp.json()
        assert body["resource"] == f"{BASE}/mcp"
        assert body["authorization_servers"] == [ISSUER]
        assert "offline_access" in body["scopes_supported"]

    async def test_no_token_is_401_with_challenge(self, prod_mcp: AsyncClient) -> None:
        resp = await rpc(prod_mcp, "tools/list")
        assert resp.status_code == 401
        challenge = resp.headers["www-authenticate"]
        assert "resource_metadata=" in challenge and "subcontrol:read" in challenge

    async def test_wrong_audience_rejected(self, prod_mcp: AsyncClient) -> None:
        await _seed_user("u1")
        resp = await rpc(prod_mcp, "tools/list", token=make_token(aud="subcontrol"))
        assert resp.status_code == 401

    async def test_separate_mcp_issuer(self, prod_mcp: AsyncClient) -> None:
        from backend import config as cfg
        from backend.mcp_http import auth as mcp_auth

        mcp_issuer = "https://idp.example.com/application/o/subcontrol-mcp/"
        cfg.settings.mcp_oidc_issuer_url = mcp_issuer
        mcp_auth._jwks_cache, mcp_auth._jwks_issuer = _JWKS, mcp_issuer
        await _seed_user("u1")
        ok = await rpc(prod_mcp, "tools/list", token=make_token(iss=mcp_issuer))
        assert ok.status_code == 200
        # A token from the web-login issuer is not accepted on /mcp.
        assert (await rpc(prod_mcp, "tools/list", token=make_token())).status_code == 401
        meta = (await prod_mcp.get("/.well-known/oauth-protected-resource/mcp")).json()
        assert meta["authorization_servers"] == [mcp_issuer]

    async def test_unknown_user_rejected(self, prod_mcp: AsyncClient) -> None:
        resp = await rpc(prod_mcp, "tools/list", token=make_token(sub="ghost"))
        assert resp.status_code == 401

    async def test_missing_read_scope_rejected(self, prod_mcp: AsyncClient) -> None:
        await _seed_user("u1")
        resp = await rpc(prod_mcp, "tools/list", token=make_token(scope="openid"))
        assert resp.status_code == 401

    async def test_bad_host_rejected(self, mcp_app) -> None:
        from backend import config as cfg

        cfg.settings.dev_mode = False
        async with _serving(mcp_app, host="evil.example.org") as c:
            resp = await rpc(c, "tools/list", token=make_token())
            assert resp.status_code == 403

    async def test_foreign_origin_rejected(self, prod_mcp: AsyncClient) -> None:
        await _seed_user("u1")
        headers = {**HEADERS, "Authorization": f"Bearer {make_token()}", "Origin": "https://evil.example.org"}
        resp = await prod_mcp.post(
            "/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, headers=headers
        )
        assert resp.status_code == 403


class TestTools:
    async def test_lists_tools(self, prod_mcp: AsyncClient) -> None:
        await _seed_user("u1")
        resp = await rpc(prod_mcp, "tools/list", token=make_token())
        assert resp.status_code == 200
        names = {t["name"] for t in resp.json()["result"]["tools"]}
        assert {"get_overview", "create_subscription", "delete_subscription", "get_dashboard"} <= names

    async def test_member_sees_only_own_buckets(self, prod_mcp: AsyncClient) -> None:
        mine = await _seed_bucket("mine")
        await _seed_bucket("theirs")
        await _seed_user("u1", bucket=mine)
        out = payload(await call(prod_mcp, "get_overview", {}, make_token()))
        assert [b["name"] for b in out["buckets"]] == ["mine"]

    async def test_access_denied_to_foreign_bucket(self, prod_mcp: AsyncClient) -> None:
        mine = await _seed_bucket("mine")
        theirs = await _seed_bucket("theirs")
        await _seed_user("u1", bucket=mine)
        result = await call(prod_mcp, "list_subscriptions", {"bucket_id": theirs}, make_token())
        assert result["isError"] is True
        assert "Permission denied" in result["content"][0]["text"]

    async def test_create_update_delete_subscription(self, prod_mcp: AsyncClient) -> None:
        b = await _seed_bucket("home")
        await _seed_user("u1", bucket=b)
        tok = make_token()
        created = payload(
            await call(
                prod_mcp,
                "create_subscription",
                {"bucket_id": b, "name": "Netflix", "provider_name": "Netflix",
                 "recurring_interval": "monthly", "amount": 12.99},
                tok,
            )
        )
        sid = created["id"]
        updated = payload(
            await call(prod_mcp, "update_subscription", {"bucket_id": b, "subscription_id": sid, "amount": 15.49}, tok)
        )
        assert updated["amount"] == 15.49 and updated["name"] == "Netflix"

        refused = await call(prod_mcp, "delete_subscription", {"bucket_id": b, "subscription_id": sid}, tok)
        assert refused["isError"] is True
        listing = payload(await call(prod_mcp, "list_subscriptions", {"bucket_id": b}, tok))
        assert listing["total"] == 1

        await call(prod_mcp, "delete_subscription", {"bucket_id": b, "subscription_id": sid, "confirm": True}, tok)
        listing = payload(await call(prod_mcp, "list_subscriptions", {"bucket_id": b}, tok))
        assert listing["total"] == 0

    async def test_read_only_scope_cannot_write(self, prod_mcp: AsyncClient) -> None:
        b = await _seed_bucket("home")
        await _seed_user("u1", bucket=b)
        tok = make_token(scope="subcontrol:read")
        result = await call(
            prod_mcp,
            "create_subscription",
            {"bucket_id": b, "name": "X", "provider_name": "X", "recurring_interval": "monthly", "amount": 1},
            tok,
        )
        assert result["isError"] is True
        assert "insufficient_scope" in result["content"][0]["text"]

    async def test_invalid_input_is_tool_error(self, prod_mcp: AsyncClient) -> None:
        b = await _seed_bucket("home")
        await _seed_user("u1", bucket=b)
        result = await call(
            prod_mcp,
            "create_subscription",
            {"bucket_id": b, "name": "X", "provider_name": "X", "recurring_interval": "fortnightly", "amount": 1},
            make_token(),
        )
        assert result["isError"] is True

    async def test_dashboard_real_requires_month(self, prod_mcp: AsyncClient) -> None:
        await _seed_user("u1")
        result = await call(prod_mcp, "get_dashboard", {"mode": "real"}, make_token())
        assert result["isError"] is True

    async def test_dev_mode_accepts_any_bearer(self, dev_mcp: AsyncClient) -> None:
        # The SDK requires a bearer header; in DEV_MODE its value is not checked.
        out = payload(await call(dev_mcp, "get_overview", {}, "dev"))
        assert out["user"]["username"] == "dev_admin"


class TestRegressions:
    """Fixes found during the review that the MCP tools depend on."""

    async def test_bucket_get_and_rename_require_membership(self, client: AsyncClient, monkeypatch) -> None:
        from backend import config as cfg
        from backend import dependencies

        b = await _seed_bucket("secret")
        await _seed_user("outsider")
        monkeypatch.setattr(cfg.settings, "dev_mode", False)
        monkeypatch.setattr(
            dependencies,
            "_validate_jwt",
            lambda token: _async(dependencies.CurrentUser("outsider", "o", False)),
        )
        h = {"Authorization": "Bearer x"}
        assert (await client.get(f"/api/buckets/{b}", headers=h)).status_code == 403
        assert (await client.put(f"/api/buckets/{b}", json={"name": "pwn"}, headers=h)).status_code == 403

    async def test_dashboard_invalid_month_is_422(self, client: AsyncClient) -> None:
        for mode in ("average", "real"):
            resp = await client.get("/api/dashboard", params={"mode": mode, "month": "2026-13"})
            assert resp.status_code == 422


async def _async(value):
    return value
