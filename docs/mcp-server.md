# MCP server

SubControl exposes subscription and insurance management to Claude (claude.ai, Claude Desktop, Claude Code) in two ways:

1. **Remote connector (recommended)** — Streamable HTTP at `<PUBLIC_BASE_URL>/mcp`, mounted in the FastAPI app, OAuth 2.1 via your identity provider. Same design as the NestNotes / Employees connectors.
2. **Legacy stdio server** (`mcp_server/`, see the end of this page) — deprecated: 7 tools, no insurances, and incompatible with `mcp` >= 2.

## Remote connector

### How it works
- `/mcp` is an OAuth 2.1 **resource server only**. The IdP (authentik / Keycloak) issues, refreshes and revokes tokens; Claude registers itself via Dynamic Client Registration and discovers the IdP through `GET /.well-known/oauth-protected-resource/mcp` (RFC 9728).
- Tools call the REST handlers in-process, so validation and bucket access rules are the same as in the web UI. A user only sees buckets they are assigned to (admins see all).
- A token is accepted only if signature (JWKS), `iss`, expiry and **`aud` = `<PUBLIC_BASE_URL>/mcp`** verify. The web app's own tokens are *not* accepted (no token passthrough).
- The token's `sub` must belong to a user who has **signed in to the web app at least once**. The MCP path never provisions users and never promotes anyone to admin.
- `Host` must equal the host of `PUBLIC_BASE_URL` and `Origin`, if present, must be in `MCP_ALLOWED_ORIGINS` (DNS-rebinding protection). CORS answers only allowed origins, without credentials.

### Environment
| Variable | Default | Description |
|---|---|---|
| `MCP_ENABLED` | `false` | Mount `/mcp` and the metadata endpoints |
| `PUBLIC_BASE_URL` | – | Public https URL, e.g. `https://subcontrol.example.com`. Required (also determines the audience) |
| `MCP_ALLOWED_ORIGINS` | `https://claude.ai,https://claude.com` | Allowed browser origins |
| `OIDC_ISSUER_URL` | – | Existing setting; must be the issuer in the token's `iss` |
| `MCP_OIDC_ISSUER_URL` | `OIDC_ISSUER_URL` | Issuer of the provider that issues MCP tokens, when it differs from the web login (authentik: one issuer per provider, e.g. `https://auth.example.com/application/o/subcontrol-mcp/`) |
| `OIDC_PUBLIC_ISSUER_URL` | – | Optional; advertised as `authorization_servers` when the backend uses an internal issuer URL |

The reverse proxy must publish `/mcp` and `/.well-known/oauth-protected-resource*`, and the IdP must be reachable from the public internet over HTTPS.

### Scopes
| Scope | Allows |
|---|---|
| `subcontrol:read` | All read tools (required for any access) |
| `subcontrol:write` | Create / update / delete tools |
| `offline_access` | Not a permission; advertised so the IdP returns a refresh token and the connector stays authorized |

### Authentik setup used here (auth.lambertz.host)
- Application `subcontrol-mcp` with OAuth2 provider "Provider for SubControl MCP": **public** client (PKCE), client id `https://subcontrol.lambertz.host/mcp` (= the resource, so `aud` matches), `sub` mode `user_uuid` (same as the web login provider, so `sub` matches `users.id`), redirect URIs `https://claude.ai/api/mcp/auth_callback` and `https://claude.com/api/mcp/auth_callback`.
- Scope mappings `subcontrol:read` and `subcontrol:write` plus `openid`, `profile`, `email`, `offline_access`.
- Same access policy as the SubControl app (group *Lea&Alex*).
- Backend env: `MCP_ENABLED=true`, `PUBLIC_BASE_URL=https://subcontrol.lambertz.host`, `MCP_OIDC_ISSUER_URL=https://auth.lambertz.host/application/o/subcontrol-mcp/`.
- In Claude: *Settings → Connectors → Add custom connector* → `https://subcontrol.lambertz.host/mcp`, *Advanced settings* → OAuth client ID `https://subcontrol.lambertz.host/mcp` (no secret; Authentik has no anonymous DCR here).

### Generic IdP setup (authentik; Keycloak is analogous)
1. Create scope mappings `subcontrol:read` and `subcontrol:write`, and make `offline_access` available.
2. Make access tokens carry `aud = <PUBLIC_BASE_URL>/mcp` (a property/audience mapping, applied to dynamically registered clients).
3. Enable Dynamic Client Registration for `https://claude.ai/api/mcp/auth_callback` (and `https://claude.com/...`), PKCE S256, public clients. Or pre-create a public client and enter its id under *Advanced settings* in Claude.
4. In Claude: *Settings → Connectors → Add custom connector* → `<PUBLIC_BASE_URL>/mcp`.

### Local development
With `DEV_MODE=true MCP_ENABLED=true` the dummy admin is used and no token is verified, but the MCP SDK still requires an `Authorization: Bearer <anything>` header. Example (Claude Code):
`claude mcp add --transport http subcontrol http://localhost:8000/mcp --header "Authorization: Bearer dev"`

### Tools
| Tool | Type | Description |
|---|---|---|
| `get_overview` | read | User, today's date, accessible buckets. **Call first** |
| `list_buckets` | read | Buckets |
| `list_subscriptions` / `get_subscription` / `get_subscription_history` | read | Subscriptions of a bucket, one item, change history |
| `list_insurances` / `get_insurance` / `get_insurance_history` | read | Same for insurance policies |
| `get_dashboard` | read | Cost summary, `mode=average` or `real` (+`month`), optional bucket/category |
| `get_yearly_dashboard` | read | Real monthly totals for a year |
| `search` | read | Buckets and subscriptions (insurances are not searched) |
| `list_categories`, `list_owners` | read | Master data |
| `create_subscription` / `update_subscription` | write | Provider, category and owner names are created on the fly; update changes only passed fields |
| `create_insurance` / `update_insurance` | write | Same for insurances |
| `create_owner` | write | |
| `delete_subscription` / `delete_insurance` | destructive | Require `confirm=true`; `destructiveHint` is set |

Not exposed on purpose: attachment upload/download, CSV and Wallos import, AI document import, user and settings administration, chat, and migrate-subscription-to-insurance (it drops data, see the review notes).

---

## Legacy stdio server (deprecated)

SubControl ships a standalone MCP (Model Context Protocol) server that exposes subscription management as tools to any MCP-compatible AI agent (Claude Desktop, etc.).

## Running

```bash
cd mcp_server
pip install -e .
python server.py
```

Or as an MCP tool entry point (stdio transport):

```json
{
  "mcpServers": {
    "subcontrol": {
      "command": "python",
      "args": ["/path/to/SubControl/mcp_server/server.py"],
      "env": {
        "SUBCONTROL_API_URL": "http://localhost:8000",
        "SUBCONTROL_API_KEY": "your-api-key"
      }
    }
  }
}
```

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `SUBCONTROL_API_URL` | `http://localhost:8000` | SubControl backend URL |
| `SUBCONTROL_API_KEY` | (empty) | Bearer token for auth |

## Tools

### `list_subscriptions`
List subscriptions, optionally filtered.

| Arg | Required | Description |
|-----|----------|-------------|
| `bucket_id` | No | Filter to a specific bucket (if omitted, all buckets) |
| `category_id` | No | Filter by category |
| `provider_id` | No | Filter by provider |

### `get_subscription`
Get a single subscription by ID.

| Arg | Required |
|-----|----------|
| `subscription_id` | Yes |
| `bucket_id` | Yes |

### `create_subscription`
Create a new subscription.

| Arg | Required |
|-----|----------|
| `bucket_id` | Yes |
| `name` | Yes |
| `recurring_interval` | Yes |
| `amount` | Yes |
| `provider_name` | No |
| `recurring_date` | No |
| `currency` | No (default EUR) |
| `category_name` | No |

### `update_subscription`
Update an existing subscription (all fields except IDs are optional).

### `delete_subscription`
Delete a subscription. Returns `{"deleted": true}`.

### `list_buckets`
List all buckets.

### `get_dashboard_summary`
Get the spending summary.

| Arg | Required | Description |
|-----|----------|-------------|
| `mode` | No | `average` (default) or `real` |
| `month` | No | `YYYY-MM` (for real mode) |
| `bucket_id` | No | Filter to a bucket |
