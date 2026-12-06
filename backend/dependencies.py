"""
FastAPI dependency providers.

get_current_user
----------------
In development mode (DEV_MODE=true) a fixed dummy admin user is returned
without any token validation.  This allows local testing without Keycloak.

In production mode the Authorization header is validated as a Bearer JWT
issued by the configured Keycloak realm.  The JWKS endpoint is fetched once
and cached for the lifetime of the process.

Admin status
------------
After the JWT is validated, the database is checked for the user's
is_admin flag.  This makes the database the authoritative source of truth,
so that in-app admin grants (e.g. first-user promotion) are respected even
when the Keycloak token does not carry the 'admin' realm role.
If the user is not yet in the database (first request before /auth/login),
the JWT realm_access.roles claim is used as a fallback.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Optional

import aiosqlite
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.config import settings
from backend.database import get_db

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# User dataclass (lightweight; not stored in DB directly by this module)
# ---------------------------------------------------------------------------


@dataclass
class CurrentUser:
    """Represents the authenticated user for the current request."""

    id: str
    username: str
    is_admin: bool


# Dummy user injected in DEV_MODE
_DEV_USER = CurrentUser(
    id="00000000000000000000000000000001",
    username="dev_admin",
    is_admin=True,
)

# ---------------------------------------------------------------------------
# HTTP Bearer scheme (optional so dev mode can omit the header entirely)
# ---------------------------------------------------------------------------

_bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: aiosqlite.Connection = Depends(get_db),
) -> CurrentUser:
    """
    Return the current authenticated user.

    - DEV_MODE=true  → always returns the dummy admin user.
    - DEV_MODE=false → validates the Bearer JWT from Keycloak, then looks up
                       the user's is_admin flag in the database (authoritative).
    """
    if settings.dev_mode:
        return _DEV_USER

    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    user = await _validate_jwt(token)

    # Override is_admin with the value stored in the database.
    # This ensures first-user promotion and any in-app admin grants take
    # effect immediately, regardless of Keycloak realm roles.
    async with db.execute(
        "SELECT is_admin FROM users WHERE id = ?", (user.id,)
    ) as cur:
        row = await cur.fetchone()

    if row is not None:
        # Use DB as source of truth
        return CurrentUser(id=user.id, username=user.username, is_admin=bool(row["is_admin"]))

    # User not yet in DB (hasn't hit /auth/login yet) — fall back to JWT claim
    return user


async def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """Dependency that requires the current user to be an admin."""
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return user


# ---------------------------------------------------------------------------
# JWT validation (production path)
# ---------------------------------------------------------------------------

_jwks_cache: Optional[dict] = None
_oidc_metadata: Optional[dict] = None


async def get_oidc_metadata() -> dict:
    """Return the provider's OIDC discovery document (cached).

    Works with any compliant provider (authentik, Keycloak, ...) instead of
    assuming Keycloak's /protocol/openid-connect/* paths.  Falls back to the
    Keycloak layout if discovery is unavailable.
    """
    import httpx

    global _oidc_metadata
    if _oidc_metadata is None:
        issuer = settings.oidc_issuer_url.rstrip("/")
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(
                    f"{issuer}/.well-known/openid-configuration", timeout=5
                )
                resp.raise_for_status()
                _oidc_metadata = resp.json()
        except Exception as exc:  # noqa: BLE001
            logger.warning("OIDC discovery failed (%s); using Keycloak paths", exc)
            return {
                "jwks_uri": f"{issuer}/protocol/openid-connect/certs",
                "token_endpoint": f"{issuer}/protocol/openid-connect/token",
            }
    return _oidc_metadata


async def _validate_jwt(token: str) -> CurrentUser:
    """
    Validate a Keycloak-issued JWT.

    Fetches the JWKS from the Keycloak issuer on first call and caches it
    for subsequent requests.  Raises HTTP 401 on any validation failure.
    """
    import httpx
    from jose import JWTError, jwt

    global _jwks_cache

    try:
        # Fetch JWKS if not cached; refetch once when the token's key id is
        # unknown so IdP key rotation does not require a restart.
        kid = jwt.get_unverified_header(token).get("kid")
        stale = _jwks_cache is not None and kid and not any(
            k.get("kid") == kid for k in _jwks_cache.get("keys", [])
        )
        if _jwks_cache is None or stale:
            jwks_url = (await get_oidc_metadata())["jwks_uri"]
            async with httpx.AsyncClient() as client:
                resp = await client.get(jwks_url, timeout=5)
                resp.raise_for_status()
                _jwks_cache = resp.json()

        # Decode and validate.
        # Try strict audience validation first; fall back to checking `azp`
        # because Keycloak typically sets aud=["account"] on access tokens
        # rather than the client_id.
        try:
            payload = jwt.decode(
                token,
                _jwks_cache,
                algorithms=["RS256"],
                audience=settings.oidc_client_id,
                issuer=settings.oidc_issuer_url,
            )
        except JWTError:
            # Relax audience check — accept if azp or aud contains our client_id
            payload = jwt.decode(
                token,
                _jwks_cache,
                algorithms=["RS256"],
                options={"verify_aud": False},
                issuer=settings.oidc_issuer_url,
            )
            azp = payload.get("azp", "")
            aud = payload.get("aud", [])
            if isinstance(aud, str):
                aud = [aud]
            if azp != settings.oidc_client_id and settings.oidc_client_id not in aud:
                raise JWTError(
                    f"Token not issued for client '{settings.oidc_client_id}' "
                    f"(azp={azp!r}, aud={aud!r})"
                )

        if not payload.get("sub"):
            raise JWTError("Token has no subject")

        return CurrentUser(
            id=payload["sub"],
            username=payload.get("preferred_username", payload.get("sub", "")),
            # JWT claim used only as fallback; DB value takes precedence in
            # get_current_user after this function returns.
            is_admin=(
                "admin" in payload.get("realm_access", {}).get("roles", [])
                or "admin" in (payload.get("roles") or [])
            ),
        )

    except JWTError as exc:
        logger.warning("JWT validation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except Exception as exc:
        logger.error("Unexpected auth error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication service unavailable",
        ) from exc
