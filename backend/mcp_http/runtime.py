"""
Per-call runtime for MCP tools.

Tools call the REST handlers' own functions in-process (no HTTP loopback), passing
the verified user and the app's shared aiosqlite connection explicitly.  That keeps
a single implementation of validation and bucket-access rules for the web UI and
for Claude.  ``HTTPException`` raised by a handler becomes a ``ToolError`` whose text
tells the model what to do next.
"""

from __future__ import annotations

import inspect
import logging
from types import SimpleNamespace
from typing import Any

import aiosqlite
from fastapi import FastAPI, HTTPException
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import BaseModel, ValidationError

from backend.dependencies import CurrentUser
from backend.mcp_http.auth import McpIdentity
from backend.database import get_db

logger = logging.getLogger(__name__)

#: Cap on rows returned by list tools so one call cannot flood the context window.
MAX_ROWS = 200


class McpRuntime:
    def __init__(self, app: FastAPI) -> None:
        self._app = app

    async def db(self) -> aiosqlite.Connection:
        """The app's shared connection (same one the REST dependency yields)."""
        async for conn in get_db(SimpleNamespace(app=self._app)):  # type: ignore[arg-type]
            return conn
        raise RuntimeError("no database connection")  # pragma: no cover

    def identity(self) -> McpIdentity:
        token = get_access_token()
        identity = (token.claims if token is not None else {}).get("identity")
        if not isinstance(identity, McpIdentity):
            raise ToolError("Not authenticated: the request carries no valid MCP token.")
        return identity

    def user(self) -> CurrentUser:
        return self.identity().user

    async def run(self, handler, **kwargs: Any) -> Any:
        """Call a REST handler with ``user``/``db`` injected, mapping errors for the model."""
        identity = self.identity()
        db = await self.db()
        params = inspect.signature(handler).parameters
        user_key = "user" if "user" in params else "_user"
        try:
            result = await handler(**kwargs, **{user_key: identity.user}, db=db)
        except HTTPException as exc:
            await db.rollback()
            raise ToolError(_http_text(exc)) from exc
        except ValidationError as exc:
            await db.rollback()
            raise ToolError(_validation_text(exc)) from exc
        except Exception:
            await db.rollback()
            logger.exception("mcp tool %s failed", handler.__name__)
            raise ToolError("Internal error. The change was not saved; try again later.") from None
        logger.info(
            "mcp tool=%s user=%s client=%s",
            handler.__name__,
            identity.user.id,
            identity.client_label,
        )
        return result


def _http_text(exc: HTTPException) -> str:
    detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    if exc.status_code == 404:
        return f"Not found: {detail}. Use the ids returned by list_buckets / list_subscriptions."
    if exc.status_code == 403:
        return f"Permission denied: {detail}."
    if exc.status_code == 422:
        return f"Invalid input: {detail}"
    return f"Request failed ({exc.status_code}): {detail}"


def _validation_text(exc: ValidationError) -> str:
    parts = [f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()]
    return "Invalid input: " + "; ".join(parts)


def dump(obj: Any) -> Any:
    """Pydantic models / lists of them -> plain JSON-able data."""
    if isinstance(obj, BaseModel):
        return obj.model_dump(mode="json")
    if isinstance(obj, list):
        return [dump(i) for i in obj]
    if isinstance(obj, dict):
        return {k: dump(v) for k, v in obj.items()}
    return obj
