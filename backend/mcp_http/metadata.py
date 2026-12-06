"""Protected Resource Metadata (RFC 9728) so Claude can find the authorization server."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from backend.config import settings
from backend.mcp_http.auth import ADVERTISED_SCOPES, mcp_issuer, mcp_public_issuer, mcp_resource

router = APIRouter(include_in_schema=False)


@router.get("/.well-known/oauth-protected-resource")
@router.get("/.well-known/oauth-protected-resource/mcp")
async def protected_resource() -> JSONResponse:
    if not settings.public_base_url or not mcp_issuer():
        return JSONResponse({"error": "authorization server unavailable"}, status_code=503)
    issuer = mcp_public_issuer()
    return JSONResponse(
        {
            "resource": mcp_resource(),
            "authorization_servers": [issuer],
            "scopes_supported": list(ADVERTISED_SCOPES),
            "bearer_methods_supported": ["header"],
            "resource_name": "SubControl",
        },
        headers={"Cache-Control": "public, max-age=300"},
    )
