"""
Application configuration loaded from environment variables / .env file.
All settings are validated by pydantic-settings at startup.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path


class Settings(BaseSettings):
    """Central settings object — read from .env or environment variables."""

    # General
    dev_mode: bool = False
    """
    When True: auth is disabled and a dummy admin user is injected.
    Off by default (secure by default); opt in with DEV_MODE=true for local development.
    """

    database_url: str = "sqlite+aiosqlite:///./data/subcontrol.db"
    """SQLite connection string.  The directory must exist before startup."""

    secret_key: str = "change-me-in-production"
    """Used for signing internal tokens (not Keycloak JWTs)."""

    frontend_origin: str = ""
    """
    Production URL of the React frontend, e.g. 'https://subcontrol.example.com'.
    Used to configure CORS in production.  Ignored in DEV_MODE.
    """

    # OIDC / Keycloak
    oidc_issuer_url: str = "http://localhost:8080/realms/subcontrol"
    """Issuer URL used by the *backend* to fetch JWKS and validate tokens."""

    oidc_public_issuer_url: str = ""
    """
    Public-facing issuer URL sent to the *frontend* for the browser OIDC flow.
    Set this when Keycloak is reachable by the backend on an internal Docker
    hostname (e.g. http://keycloak:8080/…) but by the browser on a different
    address (e.g. https://sso.example.com/…).
    Defaults to OIDC_ISSUER_URL when empty.
    """

    oidc_client_id: str = "subcontrol"
    oidc_client_secret: str = ""

    # AI chat — these override the app_settings DB values when set.
    # Leave empty to configure via the Settings UI instead.
    ai_api_url: str = ""
    ai_api_key: str = ""
    ai_model: str = ""

    # Legacy stdio MCP server (mcp_server/) — talks to the REST API over HTTP.
    subcontrol_api_url: str = "http://localhost:8000"
    subcontrol_api_key: str = ""

    # Remote MCP endpoint (Streamable HTTP at /mcp) for Claude custom connectors.
    mcp_enabled: bool = False
    """Mount /mcp and the OAuth protected-resource metadata."""

    public_base_url: str = ""
    """
    Public https URL of this deployment, e.g. 'https://subcontrol.example.com'.
    The canonical MCP resource is '<public_base_url>/mcp'; access tokens must
    carry it as audience.  Required when MCP_ENABLED=true outside DEV_MODE.
    """

    mcp_oidc_issuer_url: str = ""
    """
    Issuer of the OAuth provider that issues MCP access tokens, when it differs
    from OIDC_ISSUER_URL (authentik gives every provider its own issuer, e.g.
    '.../application/o/subcontrol-mcp/').  Defaults to OIDC_ISSUER_URL.
    """

    mcp_allowed_origins: str = "https://claude.ai,https://claude.com"
    """Comma-separated browser origins allowed to call /mcp (CORS, no credentials)."""

    model_config = SettingsConfigDict(
        env_file=Path(__file__).parent.parent / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


# Singleton — import this everywhere instead of creating new instances.
settings = Settings()
