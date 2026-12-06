# SubControl backend API inventory (read-only review)

Scope: `backend/routers/*.py`, `backend/dependencies.py`, plus the services and `main.py`/`database.py`/`config.py` they depend on. No project files were edited. Scratch verification scripts live in `/private/tmp/claude-501/s/732939978003/scratchpad/` (`verify_bulk.py`, `verify_misc.py`, `verify_traversal.py`).

Legend
- Auth: `U` = `get_current_user` (any authenticated user), `A` = `require_admin`, `public` = no auth dependency.
- BA = bucket membership enforced via `_check_bucket_access` (subscriptions.py:155) or an equivalent inline check. "scoped" = result set filtered by membership in SQL.
- Type: R = read-only, W = write (non-destructive), D = destructive (deletes data).

---

## 1. Endpoint table

### 1a. Auth, users, buckets

| # | Method | Path | Defined at | Auth | Request (query/body/form) | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 1 | GET | /api/auth/me | auth.py:61 | U | none | `UserProfile {id, username, is_admin, last_login?}` | none | R |
| 2 | POST | /api/auth/login | auth.py:90 | U | none | `UserProfile` | Upserts `users` row; sets `last_login`; first user (COUNT=0) promoted to admin | W |
| 3 | POST | /api/auth/exchange | auth.py:135 | public | `{code: str, code_verifier: str, redirect_uri: str}` | `{access_token, refresh_token?, expires_in}` | Outbound POST to IdP token endpoint (adds client_secret server-side) | R (external) |
| 4 | POST | /api/auth/refresh | auth.py:198 | public | `{refresh_token: str}` | same as 3 | Outbound token refresh | R (external) |
| 5 | GET | /api/buckets | buckets.py:78 | U | none | `[{id, name, created_at}]` (admins: all; others: member buckets) | none | R, scoped |
| 6 | POST | /api/buckets | buckets.py:104 | U | `{name: str}` (stripped, non-empty) | 201 `{id, name, created_at}`; 409 on duplicate | Inserts bucket; does **not** add creator to `user_buckets` | W |
| 7 | GET | /api/buckets/{bucket_id} | buckets.py:126 | U | path | `{id, name, created_at}` | none | R, **no BA check** |
| 8 | PUT | /api/buckets/{bucket_id} | buckets.py:135 | U | `{name: str}` | `{id, name, created_at}`; 409 on duplicate | Renames bucket, **no BA check, no admin check** | W |
| 9 | DELETE | /api/buckets/{bucket_id} | buckets.py:157 | A | path | 204 | Cascade-deletes subscriptions, insurances, owners, user_buckets, history rows; attachment files on disk are **not** removed | D |
| 10 | POST | /api/buckets/{bucket_id}/users/{user_id} | buckets.py:174 | A | path | `{user_id, bucket_id}` | `INSERT OR IGNORE` into `user_buckets` | W |
| 11 | DELETE | /api/buckets/{bucket_id}/users/{user_id} | buckets.py:196 | A | path | `{user_id, bucket_id}` (200 even if no membership) | Deletes membership row | D |
| 12 | GET | /api/users | users.py:71 | A | none | `[{id, username, is_admin, last_login?, created_at}]` | none | R |
| 13 | GET | /api/users/{user_id} | users.py:84 | A | path | `UserResponse` | none | R |
| 14 | PATCH | /api/users/{user_id} | users.py:94 | A | `{is_admin: bool}` | `UserResponse`; 400 if self-demotion | Sets `users.is_admin` | W |
| 15 | GET | /api/users/{user_id}/buckets | users.py:117 | A | path | `[bucket_id: str]` | none | R |
| 16 | DELETE | /api/users/{user_id} | users.py:132 | A | path | 204 | Deletes user; cascades memberships and chat conversations; no self-delete or last-admin guard | D |

### 1b. Subscriptions (bucket-scoped)

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 17 | GET | /api/buckets/{bucket_id}/subscriptions | subscriptions.py:304 | U + BA (314) | none | `[SubscriptionResponse]` incl. `attachments[]`, ordered by name | none | R |
| 18 | POST | /api/buckets/{bucket_id}/subscriptions | subscriptions.py:359 | U + BA (371) | `SubscriptionCreate {name*, provider_name*, recurring_interval* (enum daily/weekly/monthly/quarterly/half-year/yearly), recurring_date?: str, end_date?: str, amount: float=0.0, currency: str="EUR", category_name?: str, owner_name?: str}` | 201 `SubscriptionResponse` | Get-or-create provider, category, owner (owner bucket-scoped); inserts row; background logo fetch | W |
| 19 | GET | /api/buckets/{bucket_id}/subscriptions/{sub_id} | subscriptions.py:426 | U + BA (436) | path | `SubscriptionResponse` | none | R |
| 20 | PUT | /api/buckets/{bucket_id}/subscriptions/{sub_id} | subscriptions.py:569 | U + BA (580) | `SubscriptionUpdate` (all optional: name, provider_name, recurring_interval (enum), recurring_date, end_date, amount: float, currency, category_name, owner_name, image_url) | `SubscriptionResponse` | Update row; writes `subscription_history` per changed field; logo refresh if provider changed | W |
| 21 | PATCH | /api/buckets/{bucket_id}/subscriptions/bulk | subscriptions.py:598 | U + BA (608) | `{ids: [str], update: SubscriptionUpdate}` | `{updated: int}` | Loops `_apply_subscription_update`, single commit at end (see C1) | W |
| 22 | PATCH | /api/buckets/{bucket_id}/subscriptions/{sub_id}/ignore-duplicate | subscriptions.py:619 | U + BA (638) | `{ignore_duplicate: bool}` | `SubscriptionResponse` | Sets flag; deliberately no history row | W |
| 23 | DELETE | /api/buckets/{bucket_id}/subscriptions/{sub_id} | subscriptions.py:652 | U + BA (663) | path | 204 | Deletes row (cascades attachment rows); unlinks attachment files | D |
| 24 | POST | /api/buckets/{bucket_id}/subscriptions/{sub_id}/attachments | subscriptions.py:686 | U + BA (698) | multipart `file`; ext in {.pdf,.png,.jpg,.jpeg,.doc,.docx}; max 20 MB | 201 `{attachment: {id, filename, content_type, size_bytes, uploaded_at}, suggested_updates: {}}` | Writes file under `attachments/<sub_id>/`; inserts row; **synchronous** external AI analysis of the document | W (+ external) |
| 25 | GET | /api/buckets/{bucket_id}/subscriptions/{sub_id}/attachments/{attachment_id} | subscriptions.py:740 | U + BA (750) | path | file (`FileResponse`, client-supplied content type) | none | R |
| 26 | DELETE | /api/buckets/{bucket_id}/subscriptions/{sub_id}/attachments/{attachment_id} | subscriptions.py:765 | U + BA (777) | path | 204 | Deletes row and file | D |
| 27 | GET | /api/buckets/{bucket_id}/subscriptions/{sub_id}/history | subscriptions.py:789 | U + BA (799) | path | `[HistoryEntryResponse]` (max 200, newest first) | none | R |

### 1c. Subscription import/export and logos (import_csv.py, same path prefix)

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 28 | POST | /api/buckets/{bucket_id}/subscriptions/import | import_csv.py:41 | U + inline BA (58-64) | multipart CSV, max 10 MB | `{imported, failed[], ...}` from `services/csv_import.py` | Inserts subscriptions; background logo fetch | W |
| 29 | POST | /api/buckets/{bucket_id}/subscriptions/refresh-logos | import_csv.py:92 | U + inline BA (107-113) | none | `{status: "started", subscriptions: int}` | Background task fetches external logos and writes `image_url` | W (external) |
| 30 | GET | /api/buckets/{bucket_id}/subscriptions/export | import_csv.py:132 | U + inline BA (149-155) | none | `text/csv` attachment | none | R |

### 1d. Insurances (bucket-scoped)

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 31 | GET | /api/buckets/{bucket_id}/insurances | insurances.py:257 | U + BA (267) | none | `[InsuranceResponse]` incl. attachments | none | R |
| 32 | POST | /api/buckets/{bucket_id}/insurances | insurances.py:310 | U + BA (322) | `InsuranceCreate {name*, insurer*, policy_number?, recurring_interval* (enum), recurring_date?, end_date?, amount=0.0, currency="EUR", category_name?, owner_name?, notes?}` | 201 `InsuranceResponse` | Get-or-create category/owner; insert | W |
| 33 | GET | /api/buckets/{bucket_id}/insurances/export | insurances.py:371 | U + BA (385) | none | `text/csv` attachment | none | R |
| 34 | GET | /api/buckets/{bucket_id}/insurances/{insurance_id} | insurances.py:430 | U + BA (440) | path | `InsuranceResponse` | none | R |
| 35 | PUT | /api/buckets/{bucket_id}/insurances/{insurance_id} | insurances.py:550 | U + BA (561) | `InsuranceUpdate` (all optional, same fields as create minus required-ness) | `InsuranceResponse` | Update; `insurance_history` rows | W |
| 36 | PATCH | /api/buckets/{bucket_id}/insurances/bulk | insurances.py:579 | U + BA (589) | `{ids: [str], update: InsuranceUpdate}` | `{updated: int}` | Loop + single commit (see C1) | W |
| 37 | DELETE | /api/buckets/{bucket_id}/insurances/{insurance_id} | insurances.py:596 | U + BA (607) | path | 204 | Deletes row; unlinks attachment files | D |
| 38 | POST | /api/buckets/{bucket_id}/insurances/{insurance_id}/attachments | insurances.py:630 | U + BA (642) | multipart `file` (same allowlist, 20 MB) | 201 `{attachment, suggested_updates}` | Writes file + row; synchronous external AI analysis | W (+ external) |
| 39 | GET | /api/buckets/{bucket_id}/insurances/{insurance_id}/attachments/{attachment_id} | insurances.py:686 | U + BA (696) | path | file | none | R |
| 40 | DELETE | /api/buckets/{bucket_id}/insurances/{insurance_id}/attachments/{attachment_id} | insurances.py:711 | U + BA (723) | path | 204 | Deletes row and file | D |
| 41 | GET | /api/buckets/{bucket_id}/insurances/{insurance_id}/history | insurances.py:735 | U + BA (745) | path | `[HistoryEntryResponse]` | none | R |
| 42 | POST | /api/buckets/{bucket_id}/insurances/detect-candidates | insurances.py:757 | U + BA (772) | none; 400 if AI not configured | `{candidates: [{subscription_id, name, provider_name?, amount, currency, recurring_interval, suggested_insurer, suggested_category, confidence, reason}]}` | Read-only, but sends every bucket subscription's name/provider/amount to the external AI | R (external) |
| 43 | POST | /api/buckets/{bucket_id}/subscriptions/{sub_id}/migrate-to-insurance | insurances.py:801 | U + BA (818) | `{insurer*, policy_number?, category_name?, notes?}` | 201 `InsuranceResponse` | Inserts insurance copying billing fields; **deletes the subscription** (no owner, image or file carry-over) | D |

### 1e. Owners, providers, categories, search, dashboard

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 44 | GET | /api/buckets/{bucket_id}/owners | owners.py:43 | U + BA (50) | none | `[{id: int, name}]` | none | R |
| 45 | POST | /api/buckets/{bucket_id}/owners | owners.py:59 | U + BA (67) | `{name: str}` (stripped, non-empty) | 201 `{id, name}`; 409 on duplicate in bucket | Insert | W |
| 46 | GET | /api/providers | providers_categories.py:53 | U | none | `[{id: int, name}]` (global) | none | R |
| 47 | POST | /api/providers | providers_categories.py:63 | U | `{name: str}` (no validation) | 201 `{id, name}`; 409 | Insert into global list | W |
| 48 | GET | /api/categories | providers_categories.py:90 | U | none | `[{id: int, name}]` (global) | none | R |
| 49 | POST | /api/categories | providers_categories.py:100 | U | `{name: str}` (no validation) | 201; 409 | Insert into global list | W |
| 50 | GET | /api/search | search.py:24 | U, scoped | `q` (1-200 chars, required), `limit` (1-200, default 50) | `{query, results: [{type: bucket\|subscription, ...}]}` | none | R, scoped |
| 51 | GET | /api/dashboard | dashboard.py:68 | U, scoped + inline BA (92-98) | `mode` (average\|real, default average), `month` YYYY-MM (required for real), `bucket_id?`, `category_id?: int` | `DashboardResponse {total_monthly, subscriptions[], by_category[]}`; covers subscriptions and insurances | none | R, scoped |
| 52 | GET | /api/dashboard/yearly | dashboard.py:181 | U, scoped + inline BA (194-200) | `year` (2000-2100, required), `bucket_id?` | `{year, months: [12 x {month, label, baseline, on_top, total}]}` | none | R, scoped |

### 1f. Settings, AI import, external import, chat

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 53 | GET | /api/settings | settings.py:63 | A | none | `[{key, value}]` (env fallback merged; **AI API key returned in clear**) | none | R |
| 54 | GET | /api/settings/{key} | settings.py:74 | A | path | `{key, value}` | none | R |
| 55 | PUT | /api/settings/{key} | settings.py:90 | A | `{value: str}`; any key accepted | `{key, value}` | Upsert `app_settings` | W |
| 56 | POST | /api/buckets/{bucket_id}/ai-import/extract | ai_import.py:59 | U + BA (69-70) | multipart `file` (pdf/png/jpg, max 20 MB) | `{records: [{type, confidence, fields}]}` | Nothing persisted; document sent to external AI | R (external) |
| 57 | POST | /api/import/wallos | import_external.py:84 | U + inline BA (103-110) | `{url, api_key, bucket_id, skip_inactive=true}` | `{imported, skipped, failed[]}` | Outbound HTTP to user-supplied URL; inserts subscriptions; background logo fetch | W (external) |
| 58 | POST | /api/chat/message | chat.py:129 | U, **no BA check** | `{message: str, history: [{role, content}], bucket_id?: unused, csv_content?: str, conversation_id?: str}` | SSE `text/event-stream`; header `X-Conversation-Id` | Creates or appends conversation/messages; AI tool calls may create/update subscriptions and insurances (see 2c) | W |
| 59 | GET | /api/chat/conversations | chat.py:165 | U, own only | none | `[{id, title, created_at, updated_at}]` (max 50) | none | R |
| 60 | GET | /api/chat/conversations/{conversation_id} | chat.py:199 | U, own only (404 otherwise) | path | `{..., messages: [{role, content, created_at}]}` | none | R |
| 61 | DELETE | /api/chat/conversations/{conversation_id} | chat.py:221 | U, own only | path | 204 | Deletes conversation and messages | D |

### 1g. System (main.py) and SPA

| # | Method | Path | Defined at | Auth | Request | Response | Side effects | Type |
|---|---|---|---|---|---|---|---|---|
| 62 | GET | /api/health | main.py:212 | public | none | `{status, version}` | none | R |
| 63 | GET | /api/config | main.py:216 | public | none | `{dev_mode, oidc_issuer_url, oidc_client_id}` | none | R |
| 64 | GET | /{full_path:path} | main.py:167 | public | path | static file from `backend/static` or `index.html` | none | R (see A2) |

Docs endpoints (`/api/docs`, `/api/openapi.json`) are only mounted when `DEV_MODE` is true (main.py:76-78).

---

## 2. Bucket-level access control

### 2a. Model
- `buckets` (name UNIQUE) ← `subscriptions`, `insurances`, `owners` (all `ON DELETE CASCADE`), and `user_buckets(user_id, bucket_id)` (migration 0001 lines 22-23, cascade on both sides).
- Admin status is `users.is_admin` read from the DB on every request (dependencies.py:90-103). The JWT realm role is only a fallback for users not yet in the DB (dependencies.py:102-103, 209-212).
- Admin bypass is repeated by hand: `_check_bucket_access` (subscriptions.py:159), `list_buckets` (buckets.py:84), search (search.py:44, 74), dashboard `_scope` (dashboard.py:104, 205), chat context loaders (services/ai_chat.py:299-350).

### 2b. Where the check is enforced
- Helper `_check_bucket_access` (subscriptions.py:155-166) is called by: subscriptions 17-27, insurances 31-43 (incl. migrate at 818 and detect at 772), owners 44-45, ai-import 56.
- Inline duplicates of the same SQL: import_csv.py:58-64, 107-113, 149-155; import_external.py:104-110; dashboard.py:92-98, 194-200.
- Query-level scoping (membership subquery in SQL): buckets list (5), search (50), dashboard (51, 52), chat context.
- Membership is checked before writes in all subscription/insurance/owner routes, so the subscription/insurance surface is consistent.

### 2c. Endpoints that skip or bypass the check
| Endpoint | Gap | Location |
|---|---|---|
| GET /api/buckets/{bucket_id} | No BA check: any authenticated user can read any bucket's name and created_at by id | buckets.py:126-132 |
| PUT /api/buckets/{bucket_id} | No BA check and no admin check: any authenticated user can rename any bucket | buckets.py:135-154 |
| POST /api/chat/message `conversation_id` | Conversation ownership not verified before `_save_message` writes into it (read endpoints do check ownership) | chat.py:138-143 (read check at 183-196 is not applied on write) |
| POST /api/chat/message `bucket_id` | Field accepted but never used or checked | chat.py:35 |
| AI tools (LLM-chosen `bucket_id`) | `create_subscription`, `update_subscription`, `create_insurance`, `update_insurance`, `create_subscriptions_bulk` only verify the bucket exists (or the row is in that bucket). No user-membership check, and `_dispatch_tool` has no user argument | services/ai_chat.py: `_tool_create_subscription` 401 (bucket check ~407-412), `_tool_update_subscription` 477 (line 226-231 checks row-in-bucket only), `_tool_create_insurance` 535, `_tool_update_insurance` 590, `_tool_create_subscriptions_bulk` 651 (bucket check ~670-674), dispatcher 756 |
| List endpoints (subscriptions 314, insurances 266, owners 49, dashboard, ai-import 69) | Existence check (404) runs before the membership check (403), so a non-member can tell whether a bucket id exists. Low impact because ids are random hex | subscriptions.py:313-314, insurances.py:266-267, owners.py:49-50, ai_import.py:69-70, import_csv.py:53-64 |
| POST /api/buckets | Creating a bucket does not grant membership, so a non-admin creator cannot see their own bucket afterwards | buckets.py:104-123 |

Endpoints correctly enforced by design: user-scoped routes (`/api/chat/conversations*` reads and delete), admin-only routes (buckets 9-11, users 12-16, settings 53-55), and the global providers/categories lists (shared master data by design).

---

## 3. Correctness and security issues

Severity: H = high, M = medium, L = low. "Verified" means reproduced with a scratch script against the real app (`create_app`, dev mode, temp DB).

### Security
- **A1 (H) Bucket rename and read without access check.** buckets.py:126-154. Any authenticated user can rename any bucket (PUT) or read its metadata (GET). Fix: `_check_bucket_access` on both, plus admin-only for PUT if renaming is admin-only.
- **A2 (H) Path traversal in the SPA catch-all.** main.py:167-175 builds `static_dir / full_path` with no `resolve()` / `relative_to()` check. The production image copies the frontend into `backend/static` (Dockerfile:49-50), so the catch-all is live in production. Verified with a replica of the same handler: `GET /..%2Fsecret.txt` and `/%2e%2e/secret.txt` return the file contents. Reachable files include `.env`, the SQLite DB (which holds `app_settings.ai_api_key`) and attachments. Fix: resolve the path and reject anything outside `static_dir`.
- **A3 (H) AI chat tools write to any bucket.** services/ai_chat.py: `_tool_create_subscription` (401), `_tool_update_subscription` (477), `_tool_create_insurance` (535), `_tool_update_insurance` (590), `_tool_create_subscriptions_bulk` (651). Bucket id comes from model output (which can be steered by uploaded CSV or document text) and membership is never checked. Fix: pass `user_id`/`is_admin` into `_dispatch_tool` and check `user_buckets` before any write. Also: tool args are logged in full at ai_chat.py:478 and 591 (financial data in logs).
- **A4 (M) Chat writes into other users' conversations.** chat.py:138-143 accepts any `conversation_id` and appends the user message and streamed assistant reply without checking `user_id` (`_get_conversation_or_404` at 183-196 is only used for reads). Verified by reading; not executed.
- **A5 (M) JWKS cache never refreshes.** dependencies.py:120, 166-171: `_jwks_cache` is fetched once per process. Key rotation at the IdP breaks all logins until restart. Fix: re-fetch on unknown `kid` or on a TTL.
- **A6 (M) Wallos import SSRF guard is bypassable.** import_external.py:36-68 validates only the submitted URL, and the hostname check uses `gethostbyname` (IPv4 only, resolved once, so DNS rebinding applies). wallos_import.py:245 uses `follow_redirects=True`, so a public URL can redirect to an internal address. Fix: disable redirects or validate each hop; resolve and pin the IP.
- **A7 (M) Config default is dev mode.** config.py:14 `dev_mode: bool = True`. docker-compose.yml:11 and Dockerfile:57 default to false, but a bare `uvicorn` start with no `.env` gives an app with every request authenticated as an admin (dependencies.py:77-78). Fix: default to false, or refuse to start when bound to non-localhost.
- **A8 (M) Users can delete themselves and the last admin.** users.py:132-142 has no self-delete or last-admin guard. Only self-demotion is blocked (users.py:102-106).
- **A9 (M) Settings GET returns the AI API key in clear.** settings.py:63-71 and 74-87 return `ai_api_key` (and the env fallback value) to admins. settings.py:90-108 accepts any key name and any value, including `ai_api_url`, which then receives all AI traffic. Fix: mask secrets on read; allowlist keys.
- **A10 (L) Unauthenticated token-proxy endpoints.** auth.py:135-195 and 198-232 forward `redirect_uri` and tokens to the IdP with no rate limit. Low risk because PKCE and the IdP guard the code, but worth a limit.
- **A11 (L) First-user admin promotion race.** auth.py:104-108 checks `COUNT(*) == 0` and then inserts in a separate statement, so two concurrent first logins can both become admin.
- **A12 (L) Attachments: client-supplied content type and no content sniffing.** subscriptions.py:702 and insurances.py:646 take `file.content_type` from the client and store it. Download uses it as `media_type` (subscriptions.py:754-761, insurances.py:700-708). Starlette sends `Content-Disposition: attachment` because a filename is set, and nosniff is set in main.py:104, so impact is limited. The extension is the only server-side check (attachments.py:47-53).
- **A13 (L) CSV formula injection in exports.** import_csv.py:183 and insurances.py:416 write user text unescaped. Cells starting with `= + - @` run as formulas in Excel or Sheets.
- **A14 (L) Unsanitized bucket name in Content-Disposition.** insurances.py:419-426 and import_csv.py:186-193 build the header from the raw bucket name (only spaces are replaced). A `"` in the name breaks the quoted filename.
- **A15 (L) LIKE wildcards not escaped.** search.py:40, 46, 97-99 pass `%` and `_` from the query into LIKE with no ESCAPE. Read-only, so low.
- **A16 (L) Unbounded chat input.** chat.py:32-37 has no length limit on `message`, `history` or `csv_content`, all of which go to a paid model.
- **A17 (L) Attachment files outlive their rows.** buckets.py:157-166 (bucket delete) and insurances.py:868-869 (migrate, subscription rows cascade but files are not unlinked) leave files on disk. Upload writes the file before the DB insert (attachments.py:67, subscriptions.py:701-714), so a failed insert leaves an orphan.
- **A18 (L) Data egress to the AI provider by design.** Attachment content (subscriptions.py:716-732, insurances.py:660-683), all subscription names and amounts (insurances.py:795), and document content (ai_import.py:96) go to the configured external model. Worth stating in the privacy notes.
- **A19 (L) Logs contain sensitive values.** auth.py:160-166 logs `redirect_uri`; auth.py:123-125 logs usernames; ai_chat.py:478, 591 log all tool arguments; search.py:124 logs the query.

### Correctness
- **C1 (H) Failed bulk updates leave partial writes pending on the shared connection.** database.py:53-78 hands one app-wide connection to every request, and nothing rolls back on exception. The bulk loops (subscriptions.py:609-611, insurances.py:590-592) execute UPDATEs before the next id raises 404, and the commit at the end never runs. The pending writes are then committed by the next request's commit. Verified (`verify_bulk.py`): bulk PATCH with `[valid_id, "does-not-exist"]` returned 404, then an unrelated `POST /api/categories` committed, and the valid subscription's amount was 99 in the DB. Fix: validate all ids first, or wrap the request in a transaction that rolls back on exception (a `get_db` that calls `rollback()` on error).
- **C2 (M) Dashboard 500 on invalid month.** dashboard.py:152-158 (average and real) call `_date(year, month, 1)` and `int(...)` on regex-valid input such as `2026-13` or `2026-00`, which raises ValueError. Verified: both return 500. Fix: validate the month range and return 422.
- **C3 (M) Creator loses access to a bucket they create.** buckets.py:104-123 does not insert into `user_buckets`. A non-admin gets 201 and then cannot list, read or write the bucket (buckets.py:84-100, subscriptions.py:155-166).
- **C4 (M) Validation gaps on subscription/insurance input.** Verified by `verify_misc.py`:
  - `provider_name: ""` is accepted and creates an empty-named provider row (subscriptions.py:66, 227-242).
  - `amount: -5` is accepted (subscriptions.py:68, 96; insurances.py:83, 113).
  - `recurring_date: "not-a-date"` is accepted (subscriptions.py:66-67; no date validation on any create or update model). This is a risk for the relativedelta path in services/dashboard.py.
  - `PUT` with `name: ""` returns 200 (`SubscriptionUpdate` at subscriptions.py:90-109 has no name validator; `InsuranceUpdate` at insurances.py:106-126 likewise).
  - Owner and provider names are not stripped (subscriptions.py:379-383, 486-489; insurances.py:329-333), so `"  "` creates a whitespace owner.
  - `currency` is any string (subscriptions.py:69, 97; insurances.py:84, 113).
- **C5 (M) Migrate-to-insurance loses data.** insurances.py:820-827 does not select `owner_id`, so the owner is dropped. `image_url` is not carried over. Subscription history rows are deleted by cascade (migration 0007:6). Subscription attachment files are orphaned on disk. Fix: copy owner and image, and move or record history.
- **C6 (L) Get-or-create race.** subscriptions.py:227-279 is check-then-insert with a commit between. Concurrent requests with the same new provider or category can hit IntegrityError (UNIQUE on providers/categories name per migration 0001) and return 500.
- **C7 (L) Duplicate-name owner check is case-sensitive.** `UNIQUE(bucket_id, name)` (migration 0008:9) and the `WHERE name = ?` lookups are both case-sensitive, so "Anna" and "anna" are separate owners.
- **C8 (L) Attachment analysis blocks the upload response.** subscriptions.py:716-732 and insurances.py:660-683 await the external AI call inside the request. The docstring says analysis "never blocks the upload", but it only means failures are swallowed (ai_extract.py:402-404). Upload latency includes the model call.
- **C9 (L) Background tasks without references.** subscriptions.py:414, 564; import_csv.py:85, 122; import_external.py:141 use bare `asyncio.create_task`, which can be garbage-collected mid-run. Keep a reference set.
- **C10 (L) Providers and categories are global and unvalidated.** providers_categories.py:30-40, 63-82, 100-120 accept empty names, and 409 bodies reveal existing names to any user.
- **C11 (L) Auth fallback reads an empty subject.** dependencies.py:205 uses `payload.get("sub", "")`, so a token without `sub` maps to user id `""`.
- **C12 (L) Dashboard counts insurances and subscriptions together** (dashboard.py:117-145). This is probably intended. The `category_id` filter only exists on the monthly endpoint (dashboard.py:112-114 vs 205-213), so the two endpoints disagree.

---

## 4. Recommended MCP tools

The existing server (`mcp_server/server.py:49-160`, `mcp_server/tools.py`) already has 7 tools: list_subscriptions, get_subscription, create_subscription, update_subscription, delete_subscription, list_buckets, get_dashboard_summary. The list below keeps all 7 and adds 17. Tools marked "blocked" depend on a fix in section 3.

| # | MCP tool | Wraps (endpoint / service) | Type | Notes |
|---|---|---|---|---|
| 1 | list_buckets | GET /api/buckets (buckets.py:78) | R | Existing |
| 2 | create_bucket | POST /api/buckets (buckets.py:104) | W | Also grant membership after C3 is fixed |
| 3 | rename_bucket | PUT /api/buckets/{id} (buckets.py:135) | W | Blocked on A1 |
| 4 | list_subscriptions | GET /api/buckets/{b}/subscriptions (subscriptions.py:304) | R | Existing |
| 5 | get_subscription | GET .../subscriptions/{id} (subscriptions.py:426) | R | Existing; includes attachment metadata |
| 6 | create_subscription | POST .../subscriptions (subscriptions.py:359) | W | Existing; validate per C4 first |
| 7 | update_subscription | PUT .../subscriptions/{id} (subscriptions.py:569) | W | Existing |
| 8 | bulk_update_subscriptions | PATCH .../subscriptions/bulk (subscriptions.py:598) | W | Blocked on C1 |
| 9 | delete_subscription | DELETE .../subscriptions/{id} (subscriptions.py:652) | D | Existing; require confirmation |
| 10 | get_subscription_history | GET .../subscriptions/{id}/history (subscriptions.py:789) | R | |
| 11 | list_insurances | GET /api/buckets/{b}/insurances (insurances.py:257) | R | |
| 12 | get_insurance | GET .../insurances/{id} (insurances.py:430) | R | |
| 13 | create_insurance | POST .../insurances (insurances.py:310) | W | |
| 14 | update_insurance | PUT .../insurances/{id} (insurances.py:550) | W | |
| 15 | delete_insurance | DELETE .../insurances/{id} (insurances.py:596) | D | Require confirmation |
| 16 | migrate_subscription_to_insurance | POST .../subscriptions/{id}/migrate-to-insurance (insurances.py:801) | D | Deletes the subscription; fix C5 first |
| 17 | get_insurance_history | GET .../insurances/{id}/history (insurances.py:735) | R | |
| 18 | detect_insurance_candidates | POST .../insurances/detect-candidates (insurances.py:757) | R | Calls external AI; surface that to the user |
| 19 | get_dashboard_summary | GET /api/dashboard (dashboard.py:68) | R | Existing; expose mode, month, bucket_id, category_id |
| 20 | get_yearly_dashboard | GET /api/dashboard/yearly (dashboard.py:181) | R | |
| 21 | search | GET /api/search (search.py:24) | R | Covers buckets and subscriptions only; insurances are not searched |
| 22 | list_categories | GET /api/categories (providers_categories.py:90) | R | Categories are created implicitly on write, so no create tool is needed |
| 23 | list_owners | GET /api/buckets/{b}/owners (owners.py:43) | R | Owners are created implicitly on write |
| 24 | create_owner | POST /api/buckets/{b}/owners (owners.py:59) | W | |

Deliberately excluded: attachment upload/download (needs binary transport), CSV import (multipart), user and settings administration, the Wallos import (outbound SSRF surface, A6), and the chat endpoints (streaming SSE, and the tool-write path in A3).

Count: 24 tools (7 existing and 17 new).

---

## 5. Verification log
- `verify_bulk.py` (C1, C2): bulk PATCH with an unknown id returned 404, the valid row's amount was persisted as 99 after an unrelated commit, and `/api/dashboard` with `month=2026-13` and `mode=real&month=2026-00` both returned 500.
- `verify_misc.py` (C4, C5 check): create with `provider_name=""`, `amount=-5`, `recurring_date="not-a-date"` returned 201. PUT with `name=""` returned 200.
- `verify_traversal.py` (A2): replica of main.py:167-175 served `secret.txt` for `/..%2Fsecret.txt` and `/%2e%2e/secret.txt`.
- Not executed (read-only by reading the code): A1, A3, A4, A5, A6, A7, A8, A9. The statuses above come from the code paths cited.
