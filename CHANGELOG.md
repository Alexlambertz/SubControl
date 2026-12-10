# Changelog

All notable changes to SubControl are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
SubControl uses [Semantic Versioning](https://semver.org/).

---

## [2.8.0] — 2026-12-10

### Changed: complete redesign (see `docs/redesign/` and `DESIGN.md`)
- New visual system: warm ground, one action colour used only on pressable things, bucket identity colours, Nunito (self-hosted), light and **dark** theme (System / Light / Dark).
- Flatter navigation: Home, Contracts, Import, Chat in a bottom bar (phone) or side rail (desktop); a global bucket switcher; Settings, Users and bucket management behind the account menu. Old URLs redirect.
- **Home** tells the month as a sentence ("You'll pay … in December") with a "usual" marker, then what is coming up, where it goes and the year.
- **Contracts** merges subscriptions and insurances into one list with filters, bulk actions and a Review tab (possible duplicates, ending soon, most expensive).
- One add/edit form for both kinds; adding starts from typing, a document or a CSV; a confirmation with **Undo** follows.
- Global search sheet (⌘K / Ctrl K); redesigned Import, Chat, Settings, sign-in and not-found screens.
- Company logos in contract rows.

### API
- Dashboard items include `bucket_id` and, in `mode=real`, `due_date`.

### Removed
- `recharts` dependency.

---

## [2.7.0] — 2026-12-06

### Added
- Remote MCP connector at `/mcp` (Streamable HTTP, OAuth 2.1 resource server) with 20 tools for subscriptions, insurances, dashboards and search. See `docs/mcp-server.md`.

### Changed (UI/UX review, see `docs/review-2026-12/`)
- Shared accessible `Modal`, `ConfirmDialog` (pending/error), `QueryError`, `SegmentedControl` and keyboard-operable `FileDropZone`; global focus ring and reduced-motion support.
- Failed loads show an error with retry instead of empty-state copy; mutations report errors and block double submits.
- Subscription/insurance forms: inline validation, labelled fields, dirty-discard guard, sticky save bar.
- Bulk edit/delete apply only to visible selected rows; CSV import shows every failed row; AI import and insurance migration no longer lose failed rows, show no silent defaults and confirm destructive migration.
- Mobile: drawer is inert when closed, chat history reachable, chart months selectable by keyboard.

### Security
- SPA catch-all no longer serves files outside `backend/static` (path traversal).
- `GET`/`PUT /api/buckets/{id}` now require bucket membership.
- A failed request rolls back uncommitted writes on the shared DB connection (bulk update leaked partial writes).
- AI chat tools can only write to buckets the user may access; chat can only append to the user's own conversations; chat input sizes are bounded; tool arguments are no longer logged.
- The AI API key is returned masked; settings can be saved atomically via `PUT /api/settings`.
- Wallos import re-validates every redirect hop and all resolved IPv4/IPv6 addresses against internal ranges.
- CSV exports neutralise spreadsheet formulas; export filenames are sanitised; search treats `%`/`_` literally.
- Auth: JWKS refetched on unknown key id (key rotation), tokens without `sub` rejected, first-user admin promotion is atomic, an admin cannot delete their own account.
- `DEV_MODE` now defaults to `false` (set `DEV_MODE=true` for local development).

### Changed (data integrity)
- Stricter API validation: non-blank names/providers, amount >= 0, real `YYYY-MM-DD` dates, 3-letter currency codes. Violations return 422.
- Creating a bucket assigns the creator to it; deleting a bucket removes its attachment files.
- Migrating a subscription to an insurance keeps the owner and moves the attached documents.
- Wallos import skips subscriptions already in the bucket (same name + provider); `skip_duplicates: false` restores the old behaviour.
- `GET /api/buckets` includes `subscription_count` / `insurance_count`; dashboard rows include `id`.
- Concurrent creation of the same new provider/category/owner no longer fails with a 500.

### Fixed
- `/api/dashboard` returns 422 instead of 500 for an invalid month such as `2026-13`.

---

## [1.0.0] — 2026-05-25

### Added

#### Backend
- FastAPI application factory with lifespan-based migration runner
- Versioned SQL migration system (`backend/migrations/runner.py`)
- Initial schema: `buckets`, `users`, `user_buckets`, `providers`, `categories`, `subscriptions`, `app_settings`, `schema_version`
- `updated_at` trigger on subscriptions table
- Dev mode: dummy admin user injected, no auth required
- Production mode: Keycloak OIDC JWT validation, first-user admin promotion
- Full CRUD routers for: buckets, users, subscriptions, providers, categories
- Dashboard service: average-monthly and real-monthly modes with per-interval factors
- Logo fetch service: Clearbit with Google Favicon fallback (async, fire-and-forget)
- CSV import service with per-row error reporting
- App settings router (admin-only) for AI configuration
- AI chat router: SSE streaming, OpenAI-compatible, tool calls for create/update subscription
- MCP server: 7 tools via stdio transport
- 95 backend tests (pytest + pytest-asyncio + respx)

#### Frontend
- React 19 + TypeScript + Vite SPA
- Tailwind CSS v4
- @tanstack/react-query for all server state
- Pages: Dashboard, Bucket List, Subscription List + Form, CSV Import, Users, Chat, Settings
- Dashboard: average/real mode toggle, month picker, bucket filter, bar chart by category
- Subscription form: modal with provider autocomplete, all interval options, logo preview
- CSV import UI with drag-and-drop and per-row result display
- AI Chat: SSE streaming chat interface with conversation history
- Settings page: AI endpoint configuration
- Global search (top bar)
- SortableTable generic component
- CurrencyDisplay, IntervalBadge, ProviderLogo components
- 13 Vitest unit tests
- Playwright E2E specs for all major flows

#### Infrastructure
- Multi-stage Dockerfile (Node build → Python serve)
- docker-compose.yml with optional Keycloak profile
- GitHub Actions CI: backend tests, frontend tests, E2E tests, Docker build smoke test

---

## [0.1.0] — 2026-05-20

### Added
- Initial project scaffold
- CLAUDE.md, README.md, .env.example
- Project specification and architecture plan
