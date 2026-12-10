# 04 · Screen specs

Each spec is the contract for one work package. Layouts are phone-first; "Desktop" notes what changes ≥1024px. Reference renders for Home live in `reference/`. All screens implement the states in 03-ux-model.md §3 and keep existing a11y behaviour.

## S0 · App shell
- Phone: sticky `PageHeader` (title or month nav + bucket chip), content, `BottomBar` (Home, Contracts, Import, Chat; `aria-current`), safe-area padding; floating coral *Add contract* only on Home and Contracts, above the bar, never covering content (content has bottom padding = bar + FAB + 16).
- Desktop: `Rail` 264px (brand, 4 destinations, bucket list with identity dots, profile menu at bottom), `PageHeader` with title, month nav, search field (opens search sheet), *Add contract*.
- Skip link, landmarks, route-change focus to `<h1>`, theme-color meta. Admin items only for admins.

## S1 · Home (the glance) · `pages/Dashboard.tsx`
- `MonthSummary` card: headline sentence with total inline (`Money size=total`), comparison sentence ("That's 125,30 € more than usual." / "That's 38,00 € less than usual." / "That's what you usually pay."), `Track` with *usual* tick, legend (Usual · Yearly and one-off). Source: `/dashboard?mode=real` vs `mode=average` (two queries; `usual` = average total).
- *Coming up* card: next 5 due charges of the month as `DateColumnRow`s; "See all N" link → Contracts filtered to the month. Empty month: "Nothing is due in December."
- Desktop second column: *Where it goes* (category bars, `bucket`/ink fills, sorted, top 5 + "other"), *The year so far* (12-month bars, current month emphasised, tap/keyboard-selectable months, text alternative).
- Month nav = two `IconButton`s + label; `MonthPicker` becomes a sheet on phone. Remove the mode toggle (average/real are now one sentence); keep category drill-down as a filter chip row.
- States: skeleton of the summary; error `QueryError`; "Updating…" while changing month.

## S2 · Contracts · replaces `pages/Subscriptions/SubscriptionList.tsx`, `pages/Insurances/InsuranceList.tsx`, `pages/Buckets/BucketList.tsx` (list part)
- Header: title, count, scope chip. Filter row: `SegmentedControl` *All · Subscriptions · Insurance*; search field; *Filters* button (sheet: category, owner, interval, ends-soon); active filters as removable chips with count.
- List: one grouped surface of `ContractRow`s grouped by "Due this month / Later / Ended"; row = day column or interval, name, `OwnerChip`, amount; trailing overflow menu (Edit, Duplicate, Not a duplicate, Delete). Whole row opens the edit sheet.
- *Select* mode with sticky bulk bar (selection excludes hidden-by-filter items; count states "3 selected, 2 hidden by filters" if any).
- *Review* tab: duplicates / ending soon / most expensive as separate cards (see flow 4).
- Desktop: table-like rows (columns: Due, Name, Owner, Interval, Amount) with sortable headers (button + `aria-sort`), same component.
- Empty: "No contracts in {bucket} yet. Add your first one." + coral action + secondary "Import from a file".

## S3 · Contract sheet (view/edit) and Add flow · `SubscriptionForm.tsx`, `InsuranceForm.tsx` (merged `ContractForm`)
- Entry sheet (Add): three large choices (Type it in · From a document · From a CSV).
- Form sheet: groups **Contract** (Name, Company, Kind toggle Subscription/Insurance), **Money** (Amount, Currency select, How often, Last payment, Ends), **Who** (Owner, Category), **More** (Policy number and Notes for insurance; collapsed). Sticky footer Save/Cancel; inline errors; unsaved-changes guard; focus to first invalid.
- Below fold: *Documents* (FileDropZone, AI "Suggested changes" review), *History*.
- Phone = bottom sheet (full height), desktop = centred dialog 560px.

## S4 · Import · `pages/Import/*`
- Hub: four option cards in a list (From a document, Find insurances, CSV, Wallos) each with one plain sentence and a chevron; selected one opens inline, not as 5 tabs.
- AI document review = flow 3. Find insurances = list of candidates with *Suggested* insurer, explicit "Move N to Insurance" confirm stating deletion consequences. CSV: stage → preview → import → result stays open. Wallos: form, "Safe to run again" note, result.
- All progress UIs: cancel, elapsed time, `role="status"`.

## S5 · Chat · `pages/Chat.tsx`
- Single column; thread bubbles: user = `ground-deep`, assistant = surface; input bar above the bottom bar with attach (CSV) and send/stop (coral); History opens as sheet on phone, persistent list on desktop.
- Suggested prompts when empty ("What's due this month?", "Which contracts end soon?", "Add Netflix, 12,99 € monthly").

## S6 · Settings (profile menu) · `pages/Settings.tsx`, `pages/Users/UserList.tsx`, bucket management from `BucketList.tsx`
- Sections as a list on phone, side tabs on desktop: **AI** (endpoint, model, key masked), **Buckets** (rename, delete with counts, CSV export, owners), **Users** (admin: roles, bucket access sheet), **Maintenance** (logo refresh).
- Destructive actions use the standard confirm; saving is atomic (`PUT /api/settings`).

## S7 · Search sheet · `pages/Search.tsx`, `components/TopBar.tsx` search
- ⌘K / search icon opens a sheet: input, grouped results (Contracts, Buckets, Actions), arrow-key navigation, Enter opens. Empty query shows recent contracts. Keep `/search` as a redirect.

## S8 · Sign-in callback · `pages/AuthCallback.tsx`
- Centred card on ground: spinner with "Signing you in…" (`role="status"`); error card with plain text and *Try again* (existing logic untouched).
