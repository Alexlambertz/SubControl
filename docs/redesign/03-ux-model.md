# 03 · UX model

Today's structure (verified in `frontend/src/router.tsx`): Dashboard `/`, Buckets `/buckets`, per-bucket Subscriptions `/buckets/:id/subscriptions` and Insurances `/buckets/:id/insurances`, Search `/search`, Chat `/chat`, Import `/import`, Users `/users` and Settings `/settings` (admin). Seven sidebar entries plus a bucket quick-list; the same list/form pattern is built twice (subscriptions, insurances); the glance needs a bucket page detour.

## 1. Information architecture (flatter)

Four destinations in the bottom bar / rail, one global scope, one profile menu.

| Destination | What lives there | Old home |
|---|---|---|
| **Home** (`/`) | The glance: month summary, coming up, where it goes, the year | Dashboard |
| **Contracts** (`/contracts`) | All subscriptions and insurances of the scoped bucket(s): filter chips *All · Subscriptions · Insurance*, search, owner/category filters, "Review" (duplicates, ending soon) | Buckets list + Subscriptions + Insurances |
| **Import** (`/import`) | Bring in contracts: From a document (AI) · Find insurances · CSV · Wallos | Import hub |
| **Chat** (`/chat`) | Ask or change things in plain language | Chat |
| *Profile menu* (avatar) | **Theme (System · Light · Dark)**, Settings (AI, Buckets, Maintenance), Users (admin), Sign out | Settings, Users, Buckets page, TopBar |

**Global scope = the bucket chip** (top of Home/Contracts/Import; "All buckets" is an option). It is persisted per user in `localStorage` and drives the dashboard, lists and import target. This removes the Buckets page from primary navigation: bucket *management* (create, rename, delete, CSV export, owner management) moves to Settings → Buckets.

**Global search** is a command sheet (⌘K / search icon): contracts first, then buckets, then actions ("Add contract", "Import"). Replaces `/search` as a destination (route stays and redirects with `?q=`).

### Route map (old → new; old routes redirect, nothing 404s)

`/` → `/` · `/buckets` → `/settings/buckets` · `/buckets/:id/subscriptions` → `/contracts?bucket=:id&kind=subscription` · `/buckets/:id/insurances` → `/contracts?bucket=:id&kind=insurance` · `/search?q=` → `/contracts?q=` (and opens search sheet) · `/chat`, `/import` unchanged · `/users` → `/settings/users` · `/settings` → `/settings/ai`.

> **Decided: yes.** Unify Subscriptions and Insurances into one **Contracts** list on the client (two API calls merged by the UI; backend untouched). They differ by `insurer`/`policy_number`/`notes`; the list row, filters, bulk actions and history are identical. Approved by the owner.

## 2. Key flows (target: fewest taps)

1. **Glance** (phone, ≤2s): open app → Home shows the sentence, track, next five charges. Month arrows and bucket chip are the only controls above the fold. Tapping a row opens its sheet.
2. **Add a contract** (≤3 taps to a saved item): coral *Add contract* → entry sheet with three equal choices *Type it in · From a document · From a CSV* → form sheet (Name, Provider, Amount, How often, Next/last payment, Who; More details collapsed) → Save. After save: toast "Added Netflix · next charge Dec 3" with *Undo*.
3. **From a document (AI)**: pick file → progress with cancel → **review sheet**: each proposed value labelled *Suggested*, editable, low-confidence marked "Check this"; nothing is created until *Add N contracts*; failed rows stay listed with a reason and *Retry*.
4. **Review and trim**: Contracts → *Review* tab shows cards for *Possible duplicates*, *Ending soon (30 days)*, *Most expensive*. Each item offers the one sensible action (Keep both / Merge / Delete) with a plain consequence sentence.
5. **Change a contract**: row → sheet with fields inline-editable, history under "History", attachments under "Documents". Autosave is **not** used: explicit Save/Cancel with unsaved-changes guard (existing behaviour).
6. **Bulk**: long-press or *Select* → bar "3 selected · Edit · Delete"; hidden-by-filter items never included (existing guarantee).
7. **Admin**: profile → Settings → Buckets / AI / Users; destructive actions state what is removed.

## 3. State vocabulary (every screen must implement all that apply)

| State | Pattern |
|---|---|
| Loading | `Skeleton` in the final layout (rows, card); never a bare "Loading…"; announce with `role="status"` sr-only text |
| Empty | `EmptyState`: one sentence saying why + one coral action (e.g. "No contracts in Household yet. Add your first one.") |
| Error | `QueryError` / `Notice role="alert"`: what failed in plain words + Try again; **never** empty-state copy for a failed load |
| Partial | Result summary stays open, failed items listed with reasons (CSV, bulk, import) |
| Destructive | `ConfirmDialog`, danger button named after the action ("Delete Netflix"), one sentence of consequence, pending + error handled |
| AI | Always *Suggested*, editable, source visible, cancellable; never silently defaulted |
| Offline/stale | refetch indicator "Updating…" `role="status"`, keep previous data (`keepPreviousData`) |

## 4. Copy voice

Plain, direct, sentence case, second person where natural ("You'll pay…"). Controls are verbs naming the result. Errors: what happened + what to do. No jargon, no exclamation marks, no emoji. Money `412,30 €` (de-DE), dates `03.12.2026` in forms and `Dec 3` in sentences.

| Today (field/jargon) | Say |
|---|---|
| recurring_interval | How often |
| recurring_date | Last payment (or "Next payment" when derived) |
| provider / insurer | Company |
| bucket | Bucket (keep; explain once in empty state: "Buckets keep contracts apart, like Household and Business") |
| average / real monthly | Usual / This month |
| ignore_duplicate | "Not a duplicate" |
| migrate to insurance | "Move to Insurance" with consequence line |
