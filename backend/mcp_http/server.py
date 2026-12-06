"""Builds the ``subcontrol`` MCP server and mounts its Streamable HTTP app at ``/mcp``."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

from fastapi import FastAPI
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import AnyHttpUrl
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from backend.config import settings
from backend.mcp_http import tools
from backend.mcp_http.auth import (
    CHALLENGE_SCOPE,
    READ_SCOPE,
    WRITE_SCOPE,
    McpTokenVerifier,
    mcp_issuer,
    mcp_resource,
)
from backend.mcp_http.cors import allowed_origins
from backend.mcp_http.runtime import McpRuntime

SERVER_NAME = "subcontrol"

#: Most recently built server (tests use it to run the session manager).
_LAST_SERVER: MCPServer | None = None

INSTRUCTIONS = """\
SubControl tracks the user's recurring costs: subscriptions and insurance policies, grouped \
in buckets (e.g. household, business), with providers, categories and owners.

Working with it:
- Start with get_overview: it returns today's date and the buckets the user can access. Every \
other tool needs a bucket_id from there. IDs are opaque strings; never invent one.
- Amounts are per recurring_interval (daily, weekly, monthly, quarterly, half-year, yearly) and \
in the item's currency. recurring_date is the anchor (last) payment date, YYYY-MM-DD.
- For totals use get_dashboard (mode 'average' = monthly average, 'real' = what is actually due \
in a given month) instead of adding numbers yourself.
- Read an item before changing it, and pass only the fields that should change. Provider, \
category and owner names are created on the fly.
- Deleting is permanent: only call delete_* after the user explicitly agreed, with confirm=true.
- Errors say what to do next; follow them.\
"""


class ScopedMCPServer(MCPServer):
    """Checks per tool that the token may write (read-only tools need only ``subcontrol:read``)."""

    async def call_tool(self, name: str, arguments: dict[str, Any], context: Any = None) -> Any:
        tool = self._tool_manager.get_tool(name)
        read_only = bool(tool and tool.annotations and tool.annotations.read_only_hint)
        if tool is not None and not read_only:
            token = get_access_token()
            if token is None or WRITE_SCOPE not in token.scopes:
                raise ToolError(
                    f"insufficient_scope: '{name}' changes data and needs the {WRITE_SCOPE} "
                    "scope, which this connection was not granted. Ask the user to remove and "
                    "re-add the SubControl connector and allow write access."
                )
        return await super().call_tool(name, arguments, context)


def build_server(app: FastAPI) -> MCPServer:
    issuer = mcp_issuer()
    auth = AuthSettings(
        issuer_url=AnyHttpUrl(issuer),
        resource_server_url=AnyHttpUrl(mcp_resource()),
        required_scopes=[READ_SCOPE],
        validate_token_resource=True,
    )
    server = ScopedMCPServer(
        name=SERVER_NAME,
        version="1.0.0",
        instructions=INSTRUCTIONS,
        token_verifier=McpTokenVerifier(McpRuntime(app).db),
        auth=auth,
    )
    tools.register(server, McpRuntime(app))
    global _LAST_SERVER
    _LAST_SERVER = server
    return server


class McpEndpoint:
    """ASGI entry for the exact path ``/mcp``.

    Adds what the SDK does not: Host / Origin validation (DNS rebinding) and the ``scope``
    parameter on 401/403 challenges so claude.ai asks for the right scopes.
    """

    def __init__(self, asgi: ASGIApp) -> None:
        self._asgi = asgi

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        headers = Headers(scope=scope)
        if not settings.dev_mode and settings.public_base_url:
            expected = urlsplit(settings.public_base_url).netloc.lower()
            if headers.get("host", "").lower() != expected:
                await JSONResponse({"error": "invalid host"}, status_code=403)(scope, receive, send)
                return
        origin = headers.get("origin")
        if origin is not None and origin not in allowed_origins() and not settings.dev_mode:
            await JSONResponse({"error": "origin not allowed"}, status_code=403)(
                scope, receive, send
            )
            return

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start" and message["status"] in (401, 403):
                out = MutableHeaders(scope=message)
                challenge = out.get("www-authenticate")
                if challenge and "scope=" not in challenge.replace("error_description", ""):
                    value = CHALLENGE_SCOPE if message["status"] == 401 else READ_SCOPE
                    out["www-authenticate"] = f'{challenge}, scope="{value}"'
            await send(message)

        await self._asgi({**scope, "path": "/"}, receive, send_wrapper)


def mount_mcp(app: FastAPI) -> MCPServer:
    """Add ``/mcp`` to ``app``.  Call before the SPA fallback route is registered.

    The caller must run ``server.session_manager.run()`` for the app's lifetime.
    """
    if not settings.dev_mode and not settings.public_base_url:
        raise RuntimeError("MCP_ENABLED=true requires PUBLIC_BASE_URL (https URL of this app).")
    server = build_server(app)
    asgi = server.streamable_http_app(
        streamable_http_path="/",
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
    app.router.routes.append(Route("/mcp", endpoint=McpEndpoint(asgi)))
    return server
