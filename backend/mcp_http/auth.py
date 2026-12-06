"""
Bearer verification for ``/mcp``.

``/mcp`` is an OAuth 2.1 *resource server* only: the identity provider
(authentik, Keycloak, ...) issues, refreshes and revokes every token; Claude
registers itself there (DCR) and discovers it through the protected-resource
metadata served by ``metadata.py``.  Tokens are accepted only when

* the signature verifies against the issuer's JWKS,
* ``iss`` equals ``OIDC_ISSUER_URL``,
* ``aud`` contains the canonical resource ``<PUBLIC_BASE_URL>/mcp`` (no token
  passthrough: the web app's own access tokens are rejected here), and
* ``sub`` belongs to a user who has signed in to SubControl before.

In ``DEV_MODE`` the dummy admin is injected with every scope (local testing).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx
from jose import JWTError, jwt
from mcp.server.auth.provider import AccessToken

from backend import dependencies
from backend.config import settings
from backend.dependencies import CurrentUser

logger = logging.getLogger(__name__)

READ_SCOPE = "subcontrol:read"
WRITE_SCOPE = "subcontrol:write"
OFFLINE_ACCESS_SCOPE = "offline_access"
#: Scopes that grant permissions.
SUPPORTED_SCOPES: frozenset[str] = frozenset({READ_SCOPE, WRITE_SCOPE})
#: Advertised to clients.  ``offline_access`` makes the IdP issue a refresh
#: token so the connector stays authorized; it is never a permission.
ADVERTISED_SCOPES: tuple[str, ...] = (READ_SCOPE, WRITE_SCOPE, OFFLINE_ACCESS_SCOPE)
CHALLENGE_SCOPE = f"{READ_SCOPE} {WRITE_SCOPE} {OFFLINE_ACCESS_SCOPE}"

_ALGORITHMS = ["RS256", "RS384", "RS512", "ES256", "ES384", "PS256"]


def mcp_issuer() -> str:
    """Issuer that signs MCP access tokens (backend-side URL, used for ``iss`` and JWKS)."""
    return settings.mcp_oidc_issuer_url or settings.oidc_issuer_url


def mcp_public_issuer() -> str:
    """Issuer URL advertised to MCP clients as the authorization server."""
    return settings.mcp_oidc_issuer_url or settings.oidc_public_issuer_url or settings.oidc_issuer_url


def mcp_resource() -> str:
    """Canonical resource URI (also the required token audience)."""
    base = settings.public_base_url.rstrip("/") or "http://localhost:8000"
    return f"{base}/mcp"


def scopes_from_claim(claim: object) -> frozenset[str]:
    """Space-separated ``scope`` claim (or a list), reduced to known permissions."""
    if isinstance(claim, str):
        items = claim.split()
    elif isinstance(claim, list):
        items = [str(i) for i in claim]
    else:
        return frozenset()
    return frozenset(s for s in items if s in SUPPORTED_SCOPES)


@dataclass(frozen=True)
class McpIdentity:
    """Travels in ``AccessToken.claims`` from the verifier to the tools."""

    user: CurrentUser
    client_label: str


_jwks_cache: dict | None = None
_jwks_issuer: str | None = None


async def _jwks_uri(issuer: str) -> str:
    if issuer == settings.oidc_issuer_url:
        return (await dependencies.get_oidc_metadata())["jwks_uri"]
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{issuer.rstrip('/')}/.well-known/openid-configuration", timeout=5
        )
        resp.raise_for_status()
        return resp.json()["jwks_uri"]


async def _jwks(force_refresh: bool = False) -> dict:
    """JWKS of the MCP issuer (cached; refreshed on key rotation or issuer change)."""
    global _jwks_cache, _jwks_issuer
    issuer = mcp_issuer()
    if _jwks_cache is None or force_refresh or _jwks_issuer != issuer:
        async with httpx.AsyncClient() as client:
            resp = await client.get(await _jwks_uri(issuer), timeout=5)
            resp.raise_for_status()
            _jwks_cache, _jwks_issuer = resp.json(), issuer
    return _jwks_cache


async def _decode(token: str) -> dict | None:
    """Verify signature, issuer, expiry and audience.  ``None`` if invalid."""
    try:
        kid = jwt.get_unverified_header(token).get("kid")
        keys = await _jwks()
        if kid and not any(k.get("kid") == kid for k in keys.get("keys", [])):
            keys = await _jwks(force_refresh=True)  # key rotation
        return jwt.decode(
            token,
            keys,
            algorithms=_ALGORITHMS,
            audience=mcp_resource(),
            issuer=mcp_issuer(),
        )
    except JWTError as exc:
        logger.info("MCP token rejected: %s", exc)
    except Exception as exc:  # noqa: BLE001 — IdP unreachable etc.
        logger.error("MCP token verification failed: %s", exc)
    return None


class McpTokenVerifier:
    """``TokenVerifier`` for the MCP SDK.  The user travels in ``claims``."""

    def __init__(self, get_db_conn) -> None:
        self._get_db_conn = get_db_conn

    async def verify_token(self, token: str) -> AccessToken | None:
        if settings.dev_mode:
            return AccessToken(
                token=token or "dev",
                client_id="dev",
                scopes=sorted(SUPPORTED_SCOPES),
                resource=mcp_resource(),
                claims={"identity": McpIdentity(dependencies._DEV_USER, "dev")},
            )
        if not settings.public_base_url:
            return None
        payload = await _decode(token)
        if payload is None:
            return None
        scopes = scopes_from_claim(payload.get("scope", payload.get("scp")))
        if READ_SCOPE not in scopes:
            return None
        sub = str(payload.get("sub") or "")
        if not sub:
            return None

        db = await self._get_db_conn()
        async with db.execute(
            "SELECT id, username, is_admin FROM users WHERE id = ?", (sub,)
        ) as cur:
            row = await cur.fetchone()
        if row is None:
            # Never provision (or promote to first-user admin) from the MCP path.
            logger.info("MCP token for unknown user %s: sign in to the web app first", sub)
            return None

        user = CurrentUser(id=row["id"], username=row["username"], is_admin=bool(row["is_admin"]))
        label = str(payload.get("azp") or payload.get("client_id") or "mcp")
        exp = payload.get("exp")
        return AccessToken(
            token=token,
            client_id=label,
            scopes=sorted(scopes),
            expires_at=int(exp) if isinstance(exp, int | float) else None,
            resource=mcp_resource(),
            claims={"identity": McpIdentity(user, label)},
        )
