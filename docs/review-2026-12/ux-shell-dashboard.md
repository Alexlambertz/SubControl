# UX critique + audit: app shell, navigation, Dashboard, Search, Settings, Chat, AuthCallback, Users

Scope: `frontend/src/components/{Layout,Sidebar,TopBar,BucketTabs,MonthPicker,CurrencyDisplay,IntervalBadge,ConfirmDialog,SortableTable,ListFilterBar}.tsx`, `pages/{Dashboard,Search,Settings,Chat,AuthCallback}.tsx`, `pages/Users/UserList.tsx`, `index.css`, `router.tsx`, `main.tsx`.
Mode: Operate (app UI). Review was code-only; no browser run. Nothing in the project was edited.
Severity: P0 blocks use or data correctness for everyone, P1 breaks a core task or fails WCAG AA, P2 real friction or polish gap, P3 nit or hardening.

Context note: no PRODUCT.md or DESIGN.md exists. Findings are judged against the existing Tailwind (blue-600 primary, gray neutrals, rounded-2xl cards) system and Operate-mode norms. Impeccable's launcher reported `PRODUCT_INIT_REQUIRED`; this is a scoped review of existing code, so no init was run.

---

## Summary

- No P0 found.
- Core gaps: no error states on most queries, dialogs and tables that are not keyboard-operable, placeholder-only or unlabeled form and icon controls, and low-contrast gray text used in about 41 places across the scope.
- Mobile: AI chat history is invisible below `md`, and the Dashboard month axis can hide months on narrow widths.

---

## Findings

### P1 (fix first)

**P1-1. No error states; failures look like success or empty data.**
- `pages/Dashboard.tsx:72-87, 130-131, 454` — `isError` is never read. A failed summary request renders nothing (`: null` at 454). A failed yearly request shows an empty chart area.
- `pages/Users/UserList.tsx:131-134, 156-157` — on fetch error `users` defaults to `[]`, so the page says "No users found."
- `pages/Search.tsx:56-60, 111-119` — on error, the summary reads "0 results for …".
- `pages/Search.tsx:73-77, 261` — a failed edit-fetch makes the row click do nothing, with no feedback.
- Fix: destructure `isError` and `refetch` on every `useQuery`. Render a shared `<QueryError onRetry>` (role="alert", one-line message, "Try again" button) and check it before the empty state.

**P1-2. Mutations fail silently (no `onError`).**
- `pages/Users/UserList.tsx:136-148` — `adminMut` and `deleteMut` have no `onError`. The delete dialog stays open with no message.
- `pages/Users/UserList.tsx:42-50` — bucket assign/remove has no error path. The checkbox reverts with no explanation.
- `pages/Settings.tsx:52-63` — three sequential PUTs with no `onError`. A partial failure leaves a mixed state and shows nothing. Fix: add `onError`, show an inline `role="alert"` message, and ideally make the save one backend call or use a transaction.
- Fix: on delete error keep the dialog open and show its error; use `ConfirmDialog` with an `error` and `pending` prop (see P1-6).

**P1-3. Double-submit on destructive confirm.**
- `components/ConfirmDialog.tsx:47-56` — no pending state. `pages/Users/UserList.tsx:262` and `pages/Chat.tsx:160-167` can fire twice on a double click.
- Fix: add `pending?: boolean` to the props and disable both buttons while it is true.

**P1-4. Month selection on the Dashboard is mouse-only, and some months can be hidden.**
- `pages/Dashboard.tsx:177-185` — the chart `onClick` is the only selector. The axis `<text>` ticks at `217-227` are not focusable.
- `pages/Dashboard.tsx:201-205` — `XAxis` has no `interval`. Recharts defaults to `preserveEnd`, so on a 320–375px screen some of the 12 month labels can be dropped and become unselectable.
- Fix: add `interval={0}` at line 201. Add a keyboard-reachable control: a row of 12 `<button aria-pressed>` (or `<select>`) under the chart, or reuse the `MonthPicker` year grid.

**P1-5. Sidebar drawer stays in the accessibility tree when closed.**
- `components/Sidebar.tsx:51-62` — `-translate-x-full` hides the drawer visually only, so its links stay tabbable and read by screen readers on mobile.
- `components/Layout.tsx:20-31` — no Escape handler, no focus move into the drawer on open, no focus return on close.
- `components/TopBar.tsx:60-66` — the hamburger has no `aria-expanded` or `aria-controls`, and its label stays "Open menu" when the drawer is open.
- Fix: below `lg`, apply `inert` (or `visibility:hidden`) when closed. Add `onKeyDown` Escape to close. Set `aria-expanded={sidebarOpen}`. Toggle the label to "Close menu" or equivalent.

**P1-6. Dialogs are not dialogs.**
- `components/ConfirmDialog.tsx:26-59` — no `role="alertdialog"`, `aria-modal`, `aria-labelledby` or `aria-describedby`. No initial focus (Cancel should get focus for danger), no Escape, no focus trap, no focus restore.
- `pages/Users/UserList.tsx:63-66` — `BucketAccessModal` has the same problems and no `role="dialog"`. Its close X (`71-76`) has no `aria-label`.
- `pages/Search.tsx:261-268` — the `SubscriptionForm` modal is the same case.
- Fix: write one `Modal` primitive (dialog role, aria-modal, labelled-by, Escape, focus trap, restore focus) and use it everywhere.

**P1-7. Sortable table headers are not operable by keyboard.**
- `components/SortableTable.tsx:71-91` — sort is an `onClick` on `<th>`. It is not focusable, has no `aria-sort`, and the button role is missing.
- Fix: render the label inside `<button type="button">` inside the `<th>`, set `aria-sort` to `ascending|descending|none`, and keep the chevron `aria-hidden`.

**P1-8. Form controls with no accessible name.**
- `components/TopBar.tsx:84-89` — the global search input has only a placeholder. Fix: `aria-label="Search subscriptions and buckets"`.
- `components/ListFilterBar.tsx:66-86` — the `<label>`s are not associated with their inputs (no `id`/`htmlFor`). Fix: `useId()` and `htmlFor`.
- `pages/Settings.tsx:79-106` — same problem for API endpoint, model and key inputs. Fix: `htmlFor` plus `id`.
- `pages/Dashboard.tsx:117-126` — the bucket `<select>` has only a decorative Filter icon beside it. Fix: `aria-label="Bucket"`.
- `pages/Chat.tsx:268-286` — the message textarea has only a placeholder. Fix: `aria-label="Message"`.

**P1-9. Icon-only buttons with title-only or no names.**
- `components/MonthPicker.tsx:68-84` — prev/next year buttons have no `aria-label`. Month buttons (`92-103`) have no `aria-pressed` or `aria-current`. The trigger (`55-62`) has no `aria-haspopup`/`aria-expanded`, and Escape does not close the popover (only outside `mousedown`, `41`).
- `pages/Settings.tsx:115-121` — eye toggle: no `aria-label`, no `aria-pressed`. Fix: `aria-label={showKey ? 'Hide API key' : 'Show API key'}`.
- `pages/Chat.tsx:236-241` — remove-attachment X has no name. `pages/Chat.tsx:247-254` — paperclip has only `title`; add `aria-label="Attach CSV"`.
- `pages/Search.tsx:219-232` — Edit and Go-to-bucket use `title` only. Fix: `aria-label` including the subscription name.
- `pages/Users/UserList.tsx:193-239` — FolderKey, admin and delete icons use `title` only. Fix: `aria-label` including the username.

**P1-10. Chat history is unreachable on mobile and touch.**
- `pages/Chat.tsx:301` — the whole conversation list is `hidden md:flex`. Below 768px there is no way to reopen or delete a past conversation.
- `pages/Chat.tsx:316-344` — rows are `<div onClick>` (not keyboard-operable). The delete button is `opacity-0 group-hover:opacity-100`, so it is invisible to keyboard focus and unreachable on touch devices.
- Fix: add a "History" button in the chat header that opens a drawer on mobile. Make each row a `<button>` (or link) and the delete control a focusable button that is visible on `focus-visible` and always visible on touch.

**P1-11. Chat input loses its focus indicator.**
- `pages/Chat.tsx:284` — `outline-none` on the textarea, and the wrapper (`228`) has no `focus-within` ring. Keyboard users cannot see where focus is.
- Fix: `focus-within:ring-2 focus-within:ring-blue-500` on the wrapper.

**P1-12. Low-contrast gray body text (systemic).**
- `#9ca3af` (`text-gray-400`) on white is about **2.5:1**, failing WCAG AA 4.5:1 for text. It is used for captions, timestamps, empty-state text, loading text and icons. Count in scope: 41 occurrences.
- Examples: `pages/Dashboard.tsx:167` (explanatory caption), `:214` (axis tick fill), `pages/Search.tsx:100, 126, 199, 207, 209`, `pages/Chat.tsx:178, 189, 312, 329`, `pages/Users/UserList.tsx:69, 82, 84, 157, 182`, `components/Sidebar.tsx` version line, `components/TopBar.tsx:91` (⌘K hint).
- Fix: use `text-gray-500` (`#6b7280`, about 4.8:1) for any text. Keep `text-gray-400` for decorative icons and disabled states only.

**P1-13. Settings status and error text fails contrast and is not announced.**
- `pages/Settings.tsx:134` — "✓ Saved" in `text-green-600` (about 3.3:1). `pages/Settings.tsx:205` — error in `text-red-500` (about 3.8:1). Neither has `role="status"` or `role="alert"`.
- Fix: `text-green-700` and `text-red-600`, plus `role="status"` (success) and `role="alert"` (error).

**P1-14. Users page: a delete on an already-removed or error row is silent, and disabled-self controls are not focusable.** Merged into P1-2 and P2-7.

### P2

**P2-1. Shell: skip link and landmarks.** `components/Layout.tsx:33` — no skip-to-content link; the sidebar plus bucket quick-list is about 10+ tab stops before content. Sidebar `<nav>` (`Sidebar.tsx:51`) has no `aria-label`. Fix: add a visually hidden "Skip to content" link targeting `<main id="main">`, and `aria-label="Main"` on the nav.

**P2-2. Page title missing on mobile and wrong on Import.** `components/TopBar.tsx:71` — `<h1>` is `hidden sm:block`, so phones have no page title. `components/TopBar.tsx:14-23` — `PAGE_TITLES` has no `/import` entry (Sidebar.tsx:33 links to it), so the Import page is titled "SubControl". Fix: show the h1 on all sizes (truncated) and add `'/import': 'Import'`.

**P2-3. Touch targets are too small.** Many icon buttons are `p-1.5` around 15–16px icons (about 27px): `pages/Users/UserList.tsx:193-239`, `pages/Search.tsx:219-232`, `pages/Chat.tsx:333-342`, `pages/Settings.tsx:115-121`, `components/TopBar.tsx:108-116`. Fix: `min-h-11 min-w-11` (44px) on coarse pointers, or `p-2.5` on icon buttons.

**P2-4. Disabled self-protection controls are removed from focus order.** `pages/Users/UserList.tsx:202-224, 227-239` use `disabled` plus a `title` explaining why. Disabled buttons are not focusable and their tooltips often do not show. Fix: `aria-disabled="true"` with a click guard, and render the reason as visible text or `aria-describedby`.

**P2-5. Dashboard flicker and missing empty state.**
- `pages/Dashboard.tsx:77-81, 130-131` — `isLoading` is true for every new key (each month change), so the whole page blanks to "Loading…". Fix: `placeholderData: keepPreviousData`, and use `isPending` plus a subtle `isFetching` indicator.
- `pages/Dashboard.tsx:364-452` — a month with zero subscriptions shows €0.00 with nothing below and no message. Fix: empty state "No charges due in {Month}".

**P2-6. Dashboard labels and copy.**
- `pages/Dashboard.tsx:98-111` — "Average monthly" vs "Real monthly" is never explained in the UI, and the Total card (`:140`) doesn't say which mode it reflects. Fix: a one-line helper under the toggle and a mode-specific total label ("Average monthly spend" / "Real spend in {Month}").
- `pages/Dashboard.tsx:239` — hardcoded `€` and `k` formatting differs from the `Intl` formatter used elsewhere (`:25-26`). Fix: `Intl.NumberFormat` with `notation: 'compact'`.

**P2-7. Dashboard charts: no text alternative and a few color issues.**
- No `role="img"` or `aria-label` on the Recharts containers (`:176, :304`). Fix: add a summary `aria-label` (e.g. "Real costs for 2026; peak in March, €412"). Optionally add a visually hidden table.
- `pages/Dashboard.tsx:20-23, 346-356` — category colors are assigned by index, so the same category changes color between filters. Red and green carry meaning but mean nothing here. Fix: a stable category-to-color mapping, or a neutral sequential palette with direct labels.
- `pages/Dashboard.tsx:403-404` — `text-amber-600` on `bg-amber-50` is about 2.9:1. Fix: `text-amber-800`.
- `pages/Dashboard.tsx:447` — `rowKey` uses name, category and amount, so duplicates are possible (React key warnings and wrong rows). Fix: use the subscription id.

**P2-8. Dashboard category chart label width.** `pages/Dashboard.tsx:311-314` — `YAxis width={120}` leaves only about 150px of bars on a 375px screen, and long category names clip at the SVG edge. Fix: truncate with a `<title>` tooltip, or a width that scales with the container.

**P2-9. Currency columns do not align.** `components/CurrencyDisplay.tsx:25` — no `tabular-nums`. Fix: add `tabular-nums` to the span.

**P2-10. Search totals mix currencies.** `pages/Search.tsx:80-84, 245-250` — `totalMonthly` sums raw `amount` across rows with different `currency`, then labels the result EUR. Fix: group the totals per currency, or show totals only when all currencies match.

**P2-11. Search results: whole row as click target.** `pages/Search.tsx:172-184` — the row is a `<div onClick>`. Fix: make the name a `<button>` or link that stretches over the row (`after:absolute after:inset-0`), and keep the action buttons separate.

**P2-12. Chat: error and recovery copy.**
- `pages/Chat.tsx:125` — "Check your AI settings." has no link. Fix: link to `/settings`.
- `pages/Chat.tsx:56-58` — non-CSV files are ignored silently. Fix: inline error "Only .csv files are supported."
- `pages/Chat.tsx:144-158` — opening a conversation clears the thread and shows the empty-state hero during the fetch. Fix: a loading state.
- `pages/Chat.tsx:160-167` — delete failure is unhandled. Fix: show an error.

**P2-13. Chat: no way to stop a streaming reply.** `pages/Chat.tsx:288-295` — Send is disabled during `loading`, but `abortRef` (line 37) supports cancel. Fix: swap Send for a Stop button while loading.

**P2-14. Chat: thread not announced.** `pages/Chat.tsx:187` — no `role="log"` or `aria-live`. Fix: `role="log" aria-live="polite" aria-busy={loading}` on the thread; announce completion rather than every chunk.

**P2-15. Chat: IME composition sends early.** `pages/Chat.tsx:272-277` — Enter during IME composition (Japanese, Chinese, Korean) triggers send. Fix: `if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing)`.

**P2-16. Chat: height calc does not match the Layout chrome.** `pages/Chat.tsx:170` — `h-[calc(100vh-8rem)]`. Real chrome is header `h-16` (4rem) plus `main` padding (`p-4` on mobile = 2rem total, `p-6` on md = 3rem). On mobile the page is 2rem too tall and scrolls the outer `main`. On desktop it leaves an unneeded gap. Fix: `flex-1 min-h-0` inside Layout's column, or `h-[calc(100dvh-var(--shell-chrome))]`.

**P2-17. Chat: assistant markdown may render as raw syntax.** `pages/Chat.tsx:209-215` — `whitespace-pre-wrap` text. If the model returns markdown (bold, lists, tables), the user sees `**` and `|`. Verify against real responses; if so, add a markdown renderer with sanitization.

**P2-18. Chat: duplicate "New chat".** `pages/Chat.tsx:174-184` and `:302-308` — two identical buttons on desktop. Keep the sidebar one and drop the header one, or keep only the header one on mobile.

**P2-19. Settings: tab pattern.** `pages/Settings.tsx:225-240` — the tab bar is plain buttons with no `role="tablist"`/`tab`/`aria-selected` and no arrow-key support. Fix: either a true tabs pattern (roving tabindex and arrow keys) or `aria-pressed` segmented buttons.

**P2-20. Settings: form overwrites unsaved edits.** `pages/Settings.tsx:45-50` — the effect re-seeds all three fields whenever `settings` refetches (window focus, 30s staleTime), dropping typed-but-unsaved input. Fix: seed once on load, or track dirty state.

**P2-21. Settings: maintenance with no buckets.** `pages/Settings.tsx:152-158, 196-203` — with no buckets the select is empty and the button is disabled with no reason. Fix: "Create a bucket first" with a link to `/buckets`.

**P2-22. AuthCallback: user-facing jargon and raw server text.**
- `pages/AuthCallback.tsx:62, 84, 112, 124` — errors show "OIDC session state not found", a raw response body (`${detail}`), or other developer text. Fix: "Your sign-in expired. Please try again." Log details to `console` only.
- `pages/AuthCallback.tsx:119-134` — no `role="alert"`, and the heading is a `<p>`. Fix: `<h1>` plus `role="alert"`.
- `pages/AuthCallback.tsx:72-80` — no timeout, so the spinner can run forever. Fix: a 15s timeout that moves to the error state.

**P2-23. AuthCallback: effect runs twice in dev.** `pages/AuthCallback.tsx:41-117` with `main.tsx:7` StrictMode. The second run re-posts the same authorization code, which Keycloak rejects, so the error can show in development. Fix: guard the effect with a `useRef` "started" flag.

**P2-24. Focus and motion globally.** `index.css` has no `:focus-visible` rule (only the unused `App.css` has one). Fix: add `:focus-visible { outline: 2px solid var(--color-blue-600); outline-offset: 2px }` and `@media (prefers-reduced-motion: reduce)` to stop the `animate-spin` and sidebar transitions.

**P2-25. Users: silent error on row actions and no column semantics.** Merged into P1-2. Also `pages/Users/UserList.tsx:155-245` uses a div list with no column headers. Acceptable for four data points, but labels per cell help small screens.

**P2-26. Three segmented-control styles.** `pages/Dashboard.tsx:99-110` (solid), `pages/Settings.tsx:225-240` (gray track), `components/BucketTabs.tsx:19-28` (bordered). Fix: one `SegmentedControl` component.

**P2-27. Sidebar version text.** `components/Sidebar.tsx` footer `text-gray-400` (see P1-12). Fix: `text-gray-500`.

**P2-28. Confirm copy and scope.** `pages/Users/UserList.tsx:259-261` — "Remove user … This cannot be undone." does not say what is removed (their bucket access, subscriptions they created, login history). Fix: state the consequence explicitly (confirm with the backend first).

### P3 (nits and hardening)

- `components/TopBar.tsx:91` — ⌘K hint is shown to Windows and Linux users, and the handler accepts Ctrl too. Show "Ctrl K" when not on macOS.
- `pages/AuthCallback.tsx:109` — `returnTo` is not validated. Restrict to a same-origin path starting with a single `/`.
- `components/ConfirmDialog.tsx:21-23` — `danger` defaults to `true`, so non-destructive confirms turn red unless callers pass `danger={false}`. Make the default explicit (`danger` required or default `false`).
- `pages/Settings.tsx:61, 167` — `setTimeout` is not cleared on unmount. Clear it in an effect cleanup.
- `pages/Settings.tsx:169` — raw `err.message` shown. Map to user copy.
- `App.css` is an unused Vite template (not imported by `App.tsx`). Delete it.
- `components/Layout.tsx:20` — `h-screen` on iOS Safari under the toolbar. Use `h-dvh`.
- `pages/Search.tsx:98-104` — the empty-query splash could autofocus the search input in TopBar.
- `components/Sidebar.tsx:97-110` — the bucket quick-list is unbounded; cap it (e.g. 8) with "All buckets".
- `pages/AuthCallback.tsx:137-141` — spinner has no `role="status"`.
- `components/Sidebar.tsx:70` — brand text "SubControl" is not a link to Dashboard.
- `components/TopBar.tsx:110-117` — sign-out has `title` plus `aria-label`; keep both, fine.
- `components/IntervalBadge.tsx`, `components/CurrencyDisplay.tsx` — fine as-is.

---

## Accessibility (WCAG 2.2 AA lens)

| Area | Issue | Where | Sev |
|---|---|---|---|
| Names | Placeholder-only search and message inputs | TopBar.tsx:84-89, Chat.tsx:268-286 | P1 |
| Names | Labels not associated with inputs | ListFilterBar.tsx:66-86, Settings.tsx:79-106, Dashboard.tsx:117-126 | P1 |
| Names | Icon-only buttons: title-only or unnamed | MonthPicker.tsx:68-84, Settings.tsx:115-121, Chat.tsx:236-254, Search.tsx:219-232, UserList.tsx:193-239 | P1 |
| Focus | Chat textarea `outline-none` with no ring | Chat.tsx:284, 228 | P1 |
| Focus | No global `:focus-visible` | index.css | P2 |
| Focus | Hover-only delete (invisible to keyboard) | Chat.tsx:338 | P1 |
| Keyboard | Clickable `<div>` rows | Search.tsx:172-184, Chat.tsx:316-344 | P1 |
| Keyboard | Sortable `<th>` not focusable, no aria-sort | SortableTable.tsx:71-91 | P1 |
| Keyboard | Chart month selection mouse-only | Dashboard.tsx:177-185, 217-227 | P1 |
| Keyboard | No Escape on drawer, popover, dialogs | Layout.tsx, MonthPicker.tsx, ConfirmDialog.tsx, UserList.tsx:63 | P1 |
| Keyboard | Closed mobile drawer still tabbable | Sidebar.tsx:51-62 | P1 |
| Keyboard | Tab bar without tabs semantics | Settings.tsx:225-240 | P2 |
| ARIA | Dialogs lack role, aria-modal, labelledby | ConfirmDialog.tsx:26, UserList.tsx:63, Search.tsx:261 | P1 |
| ARIA | Disclosure lacks aria-expanded/controls | ListFilterBar.tsx:46-53, TopBar.tsx:60-66, MonthPicker.tsx:55-62 | P1 |
| ARIA | Selected states missing (aria-pressed/current) | Dashboard.tsx:100-110, MonthPicker.tsx:92-103 | P2 |
| Live regions | Save/logo status, search count, errors not announced | Settings.tsx:134, 204-207; Chat.tsx:187 | P1 |
| Contrast | gray-400 text (about 2.5:1) | 41 places, see P1-12 | P1 |
| Contrast | green-600 / red-500 small text (about 3.3–3.8:1) | Settings.tsx:134, 205 | P1 |
| Contrast | amber-600 on amber-50 (about 2.9:1) | Dashboard.tsx:403-404 | P2 |
| Contrast | Axis labels #9ca3af on white | Dashboard.tsx:214 | P1 |
| Charts | No text alternative for charts | Dashboard.tsx:176, 304 | P2 |
| Structure | No skip link; sidebar nav unlabeled | Layout.tsx:33, Sidebar.tsx:51 | P2 |
| Structure | h1 hidden on mobile | TopBar.tsx:71 | P2 |
| Structure | AuthCallback error is a `<p>` | AuthCallback.tsx:123 | P2 |
| Motion | `animate-spin` without reduced-motion handling | Layout/router/AuthCallback spinners | P3 |

Passing: Chat Send has `aria-label`; sidebar close, hamburger and sign-out have names; ConfirmDialog backdrop is `aria-hidden`; `text-blue-600` on white and `text-gray-500` text pass.

---

## Responsive (mobile first, 320–768px)

- **P1** `pages/Dashboard.tsx:201-205` — month ticks can be dropped by Recharts (`interval` default). Set `interval={0}` and provide a keyboard alternative (see P1-4).
- **P1** `pages/Chat.tsx:301` — chat history is hidden below `md` with no alternative (see P1-10).
- **P2** `pages/Chat.tsx:170` — calc height overshoots on mobile by about 2rem (see P2-16).
- **P2** `pages/Dashboard.tsx:311-314` — 120px category label column leaves about 150px for bars at 375px (see P2-8).
- **P2** `components/TopBar.tsx:71` — no page title on mobile (see P2-2).
- **P2** touch targets below 44px (see P2-3).
- **P2** hover-only affordances: Chat delete (`Chat.tsx:338`), Search external link (`Search.tsx:153`, decorative), Users tooltips (`UserList.tsx:215-221`). Tooltips do not exist on touch.
- **P3** `components/Layout.tsx:20` — `h-screen` vs `h-dvh` on iOS.
- **P3** `pages/Dashboard.tsx:311-333` — long Dashboard tables scroll horizontally inside `overflow-x-auto` (SortableTable.tsx:67); the Name column could be sticky.
- **OK** Sidebar drawer width (224px) fits 320px; TopBar collapses user name below `md` and admin badge below `sm`; ListFilterBar wraps; Settings tab bar and MonthPicker popover fit 320px.

---

## Empty, error, and loading states

| Screen | Loading | Empty | Error |
|---|---|---|---|
| Dashboard | "Loading…" text, blanks on every month change (P2-5) | Missing for zero-subscription month (P2-5) | None (P1-1) |
| Search | "Searching…" in summary (fine) | Good: "No results… Try a shorter term" | None; shows "0 results" (P1-1) |
| Search splash | n/a | Good copy, but no autofocus (P3) | n/a |
| Chat | Bubble shows "…" (good) | Good intro copy; no starter prompts (P3 idea) | Error bubble, no fix link (P2-12) |
| Chat history | None | "No conversations yet." (good) | None; delete unhandled (P2-12) |
| Settings AI | None on load | n/a | Save error silent (P1-2) |
| Settings Maintenance | None | No buckets: disabled, no reason (P2-21) | Shown but raw text (P3) |
| Users | "Loading…" | "No users found." (also shown on error) | None (P1-1) |
| Users bucket modal | "Loading…" | "No buckets exist yet." (good) | None (P1-2) |
| AuthCallback | Spinner, no timeout (P2-22) | n/a | Good heading/Try again; jargon, not a live region (P2-22) |

---

## UX copy notes

- Good: Dashboard explanatory caption (`:167-169`), Search splash and no-results copy, Settings intro (`:69-71`), "Logo refresh started for N subscriptions" (`Settings.tsx:165`), "Cannot change your own admin status" tooltip.
- Fix: "Total monthly spend" label should reflect mode (P2-6); "Check your AI settings" needs a link (P2-12); "Sign-in failed" body text should be user copy (P2-22); Users delete should say what is removed (P2-28).
- Terminology: "Real monthly" and "Average monthly" are not defined in the UI; "On top" is also undefined on first view (add a legend tooltip).

---

## Visual hierarchy, typography, color

- Hierarchy is clear on Dashboard: a single total card, then the yearly chart, category chart and table. Keep it.
- Section headings are inconsistent: Dashboard cards use `text-base font-semibold` h2 (`:152, :293, :425`); Search uses uppercase `text-xs` h2 (`Search.tsx:133, 163`). Pick one.
- Primary blue (`blue-600`) and gray neutrals are used consistently; the Baseline (blue) and On-top (amber) pairing is consistent across chart, legend and table badges. Good.
- Color meaning: category palette red/green (`Dashboard.tsx:20-23`) is index-based and semantically loaded (see P2-7).
- Amounts should use tabular figures (P2-9).

---

## Positives to keep

- Destructive actions go through `ConfirmDialog` with "This cannot be undone".
- Users page protects the current admin from self-demotion and self-deletion.
- Search rows have a clear secondary action (go to bucket) separate from the primary row click.
- Chat has a helpful empty-state explanation and a persistent conversation sidebar on desktop.
- Settings disables Save while pending and confirms success inline.
- Global ⌘K focuses search; Escape clears it.

---

## Suggested order of work

1. Shared primitives: `Modal` (P1-6), `QueryError` (P1-1), `SegmentedControl` (P2-26), labeled `Field` helper (P1-8).
2. Keyboard and names: SortableTable buttons (P1-7), Search/Chat row buttons (P1-10, P2-11), icon labels (P1-9).
3. Contrast sweep: replace `text-gray-400` text with `text-gray-500` and status colors (P1-12, P1-13).
4. Mobile: drawer inert and Escape (P1-5), Chat history drawer (P1-10), chart interval (P1-4), chat height (P2-16).
5. Feedback: mutation `onError` and pending states (P1-2, P1-3), empty states (P2-5), Chat/Settings copy (P2-12, P2-21).
