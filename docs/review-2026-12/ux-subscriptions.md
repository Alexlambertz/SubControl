# UX review: Subscriptions, Buckets and shared subscription components

Scope: `frontend/src/pages/Subscriptions/*` (SubscriptionList, SubscriptionForm, CsvImport), `frontend/src/pages/Buckets/BucketList.tsx`, and components BulkEditModal, DuplicatesPanel, ChangeHistory, DateField, ProviderLogo, FieldUpdateReview.

Method: source-only review (no browser run). Line numbers refer to the files as read. Severity: P0 data loss or blocked core task, P1 serious bug or a11y blocker, P2 clear usability or accessibility problem, P3 polish.

Project context: no PRODUCT.md or DESIGN.md exists, so the review uses general Operate-mode heuristics (scanability, native expectations, consistency, accessibility). Nothing was edited.

---

## Top findings (summary)

1. **P1 CsvImport.tsx:25-38, SubscriptionList.tsx:535-538.** Import closes the modal as soon as any row imports, so the result summary and the failed-row list are never shown in the normal partial-success case.
2. **P1 SubscriptionList.tsx:156, 324.** Bulk edit applies to all selected IDs, including rows hidden by the active filter, and the count shows them too. Users can overwrite records they cannot see.
3. **P1 DateField.tsx:27-30.** Local segment state is initialised once from `value` and never resyncs. When the parent changes the date (FieldUpdateReview applies a suggestion, SubscriptionForm.tsx:177), the displayed date is stale while the saved value differs.
4. **P1 Keyboard access.** Rows in SubscriptionList (400-406) and BucketList (95-98) are click-only divs. The drop zones (CsvImport.tsx:68-91, SubscriptionForm.tsx:446-472) are non-focusable divs and the file inputs are `hidden`, so keyboard users cannot import or attach files.
5. **P1 Error states show empty-state copy.** `useQuery` defaults make a failed list load render "No subscriptions in this bucket yet" (SubscriptionList.tsx:382-384), "No buckets yet" (BucketList.tsx:89-91) and "No changes recorded yet" (ChangeHistory.tsx:64-65).

---

## Findings

### Forms: SubscriptionForm.tsx and DateField.tsx

**F1 P1. Form has no field-level validation or inline errors. SubscriptionForm.tsx:207-210, 377-379.**
Only the name is checked, and it is reported in a single red line at the bottom of the form, far from the field. Provider and Amount carry `*` (lines 230, 289) but are not validated. `parseFloat('')` produces NaN and is sent to the API (line 124), so the error comes back as a server message.
Fix: keep an `errors` map keyed by field. Validate name, provider, amount (finite, >= 0) and currency (3 letters) on submit. Render each message under its field with `id`, `aria-invalid` and `aria-describedby`, and move focus to the first invalid field. Show server errors with `role="alert"` and map them to fields where possible.

**F2 P1. Labels are not associated with inputs. SubscriptionForm.tsx:216-224, 229-238, 248-263, 288-300, 303-311, 317-327, 349-357; DateField.tsx:60-62, 67-123.**
`<label>` has no `htmlFor` and the inputs have no `id`, so clicking a label does not focus the field and screen readers announce unnamed controls. The DD/MM/YYYY segments have only placeholders.
Fix: add `id` and `htmlFor` (or wrap inputs). For DateField, give the group `role="group"` with `aria-labelledby` and give each segment an `aria-label` ("Day", "Month", "Year").

**F3 P1. Modal dialog semantics and focus management. SubscriptionForm.tsx:187-190; CsvImport.tsx:53-55; BulkEditModal.tsx:113-115.**
The overlays have no `role="dialog"`, `aria-modal`, `aria-labelledby`, initial focus, focus trap, or Escape-to-close. Focus can escape behind the backdrop, and the close X buttons (SubscriptionForm.tsx:195-200, CsvImport.tsx:58-60) have no `aria-label`.
Fix: use one shared dialog primitive (ConfirmDialog probably needs the same) with these behaviours, and restore focus to the trigger on close.

**F4 P2. Backdrop click and X discard unsaved edits silently. SubscriptionForm.tsx:189, 196, 521.**
A long edit can be lost by one stray click outside the card.
Fix: close silently only when the form is pristine. When dirty, confirm with "Discard changes?" or keep the draft.

**F5 P2. Form is one flat list of nine fields. SubscriptionForm.tsx:214-375.**
Fields are not grouped by purpose. Billing (interval, last payment date, end date, amount, currency) and Identity (name, provider, category, owner) are mixed, and the attachments and history sit below a Save button that is far from the top.
Fix: group into two `<fieldset>`s with legends ("Service" and "Billing"). Put Save in a sticky footer so it is reachable from the attachments section.

**F6 P2. Currency is free text. SubscriptionForm.tsx:302-311.**
Uppercasing and `maxLength=3` do not guarantee a valid code. Bulk edit has the same free-text field (SubscriptionList.tsx:39).
Fix: use a `<select>` of supported currencies, or validate against the list.

**F7 P2. Clear buttons overlap long values. SubscriptionForm.tsx:321-337, 352-368.**
The inputs have no right padding (`pr-8`) for the absolutely positioned X, so long category or owner names run under the icon. The X has only a `title`.
Fix: add `pr-8` to the input and `aria-label="Clear category"` to the button.

**F8 P2. Date fields do not fit narrow screens. SubscriptionForm.tsx:267, 286; DateField.tsx:63-138.**
`grid-cols-2` gives about 130px per column at 375px. The DateField pill needs roughly 170px (fixed `w-8`, `w-8`, `w-12` segments, dots, padding and clear button), so it overflows.
Fix: stack the date fields on small screens (`grid-cols-1 sm:grid-cols-2`) and let the pill shrink (`min-w-0`).

**F9 P2. Date validation depends on `Date` parsing and silently clears the value. DateField.tsx:36-48.**
`new Date('2026-02-31')` rolls over in some engines and is invalid in others. A partial entry (typing "05", then stopping) sets the parent value to '' with no message, so a previously saved date disappears while the user is still typing.
Fix: validate day, month and year ranges explicitly (days per month, leap years). Show an inline "Enter a valid date" message and leave the saved value unchanged until the date is complete and valid.

**F10 P2. DateField is not a controlled input. DateField.tsx:27-30. (Listed as P1 in summary.)**
Segments are seeded once. `FieldUpdateReview` applies a suggested date through `setRecurringDate` (SubscriptionForm.tsx:177), but the segments keep the old day, month and year. The user sees one date and the form state holds another, and a later save writes the value that is not on screen.
Fix: derive the segment values from `value` on each render (or sync with a `useEffect` keyed on `value`), keeping only the in-progress partial text as local state.

**F11 P3. Backspace does not move to the previous segment and two handlers are empty. DateField.tsx:80-84, 102-106.**
Fix: when the caret is at position 0 and the field is empty, focus the previous segment. Remove the no-op handlers.

**F12 P2. Field labels for "Last payment date" and the amount column are ambiguous. SubscriptionForm.tsx:269; SubscriptionList.tsx:450-452.**
Users may not know whether "last payment" means the most recent charge or the anchor for the recurrence. The list shows the bare date under the amount with no label.
Fix: add helper text under the label ("Most recent charge; the next one is calculated from it") and show the date with a small label or tooltip in the list.

**F13 P2. Provider is marked required but is not validated. SubscriptionForm.tsx:230.**
Fix: validate it with F1, or drop the asterisk if it is optional.

**F14 P2. Server errors and failed mutations are shown only as one line. SubscriptionForm.tsx:134, 377-379.**
Fix: `role="alert"` on the error container, plus field mapping as in F1.

**F15 P2. Attachment delete has no confirmation and no error handling. SubscriptionForm.tsx:158-163, 433-440.**
Deleting a document removes it immediately, and a failed request leaves an unhandled rejection with no feedback.
Fix: confirm with `ConfirmDialog` ("Delete invoice.pdf? This cannot be undone."), wrap in try/catch, and show `attachError` on failure.

**F16 P2. Download has no error handling. SubscriptionForm.tsx:423-427.**
Fix: wrap in try/catch and show a message.

**F17 P1. Attachment drop zone is not keyboard accessible. SubscriptionForm.tsx:446-472.**
The clickable div has no `role="button"`, `tabIndex`, or key handler, and the file input has `className="hidden"` (line 467). Keyboard and screen-reader users cannot attach files.
Fix: make the zone a `<button>` (or `role="button"` with `tabIndex=0` and Enter/Space handling), or keep a visible, focusable `<input type="file">` with a label.

**F18 P2. Size limit is stated but not checked before upload. SubscriptionForm.tsx:137-156, 463.**
The text says "max 20 MB", but nothing is checked client-side. Oversized or wrong-type files go to the server and fail with a generic message. Drag-and-drop also bypasses the `accept` filter.
Fix: check size and type in `handleFiles` and show a specific message per file ("report.zip is not a supported type").

**F19 P2. Upload errors and suggestion errors are unhandled. SubscriptionForm.tsx:171-185; FieldUpdateReview.tsx:50-61.**
`handleApplyUpdates` has no catch, and FieldUpdateReview's `finally` rethrows, so a failure leaves the panel open with no feedback.
Fix: catch in FieldUpdateReview and show an inline error, keeping the panel open for retry.

**F20 P2. Applying suggestions overwrites in-progress typing. SubscriptionForm.tsx:174-182.**
Any field named in the suggestions is replaced with the server's value even if the user has typed there since the upload.
Fix: only apply fields the user has not edited, or show the current value and let the user choose (FieldUpdateReview already shows it).

**F21 P3. Drop-zone dragging state flickers. SubscriptionForm.tsx:446-449; CsvImport.tsx:72-73.**
`dragleave` fires when the pointer moves over a child element.
Fix: check `e.currentTarget.contains(e.relatedTarget)` in `onDragLeave`, or count enter/leave events.

**F22 P3. Form does not focus the first field when opened. SubscriptionForm.tsx:219.**
Fix: `autoFocus` on Name for new subscriptions.

### Tables and lists: SubscriptionList.tsx, DuplicatesPanel.tsx

**F23 P1. Bulk edit can overwrite hidden selected rows. SubscriptionList.tsx:154-160, 324, 572.**
`selectedIds` is not cleared or intersected when filters change, so `handleBulkApply` sends IDs the user cannot see. The bar says "N selected" with no indication that some are hidden.
Fix: intersect `selectedIds` with `filteredSubs` before apply, clear selection when filters change, and show "3 selected (2 hidden by filters)". Also add "Select all visible".

**F24 P1. Row click is the only way to open a subscription from the keyboard, and it is not reachable. SubscriptionList.tsx:400-406.**
Rows are divs with `onClick`, so keyboard users must tab to the small pencil button. Mouse-only row activation is also inconsistent with select mode.
Fix: make the name a `<button>` (or link to `/subscriptions/:id`) and keep the row as a visual container.

**F25 P2. Icon-only row actions have only `title`. SubscriptionList.tsx:493-506; DuplicatesPanel.tsx:177-183.**
Fix: `aria-label="Edit Netflix"` and `aria-label="Delete Netflix"` so each button names its row.

**F26 P2. Auto-resolve silently skips groups with three or more entries and reports only the pair count. SubscriptionList.tsx:219, 555-567.**
Users may believe all duplicates are handled.
Fix: state the skipped count ("2 groups with 3 entries are not included; resolve them manually").

**F27 P1. Batch auto-resolve stops on the first error and reports nothing. SubscriptionList.tsx:227-240.**
The loop awaits each delete without a try/catch. A failure midway leaves some losers deleted, an unhandled rejection, and no message saying how many were removed.
Fix: use `Promise.allSettled` (or a bulk delete endpoint), then report "Deleted 3 of 4. 1 failed: <reason>."

**F28 P2. Single delete has no error handling. SubscriptionList.tsx:132-138.**
On failure the confirm dialog stays open with no explanation.
Fix: add `onError` to show a message inside the dialog.

**F29 P2. "Keep newest" and "Keep priciest" are deletion actions. DuplicatesPanel.tsx:77-84, 108-129; SubscriptionList.tsx:218-224.**
"Keep" usually means retain. These buttons delete the other entry, and the global version is confirmed only afterward.
Fix: name the action by its result: "Delete older" / "Delete cheaper". Or make the verb "Resolve" and make the consequence explicit in the label ("Keep newest, delete the other").

**F30 P2. Sorting is missing and the list has no column headers. SubscriptionList.tsx:391-513.**
With many subscriptions, users cannot sort by name, amount or next payment, which are the main questions for a subscription list. CLAUDE.md lists a SortableTable component already; it is not used here.
Fix: add a header row with sortable columns on desktop (`aria-sort` on the active header), and keep the stacked card layout below `md`.

**F31 P2. No select-all, and bulk actions are limited to edit. SubscriptionList.tsx:263-305, 320-344.**
Fix: add a select-all checkbox (indeterminate when partial) scoped to visible rows, and consider bulk delete using the existing confirm pattern.

**F32 P2. Empty states have no next action. SubscriptionList.tsx:382-389.**
"No subscriptions in this bucket yet." gives no path forward. The filtered-empty state also has no way to clear the filters.
Fix: empty bucket: "Add your first subscription" button and "Import CSV" link. Filtered: "No matches for 'x'. Clear filters" button.

**F33 P2. Failed list load looks like an empty bucket. SubscriptionList.tsx:84-88, 382-384.**
`subs` defaults to `[]`, and `isError` is never checked.
Fix: check `isError` and show "Couldn't load subscriptions. Retry" with a retry button.

**F34 P2. Filter options show raw enum values. SubscriptionList.tsx:101-104, 316.**
Interval options show "half-year" rather than the INTERVAL_LABELS label. Fix: map values through `INTERVAL_LABELS`.

**F35 P3. Expiry check uses the UTC date. SubscriptionList.tsx:395-397.**
`toISOString()` is UTC, so an end date of today can show "Ended" or "Ends" incorrectly for users east or west of UTC around midnight. Fix: compare against a local date string.

**F36 P2. Row density and wrapping. SubscriptionList.tsx:424-508.**
Each row has up to five badges plus two icon buttons, with provider as plain grey text and category as a pill. The mix is inconsistent and dense.
Fix: standardise on one badge style for provider, category and owner. Keep the amount in a fixed right column.

**F37 P2. Duplicate header and actions are cramped on mobile. DuplicatesPanel.tsx:97-131, 137-186.**
Each row places logo, text, interval badge, amount, Keep and Delete side by side with no responsive stacking.
Fix: at small widths, stack the amount and actions below the text (`flex-wrap`, or a grid that collapses).

**F38 P2. Duplicate toggle has no expanded state. SubscriptionList.tsx:265-278.**
Fix: `aria-expanded={showDuplicates}` and `aria-controls` pointing at the panel.

**F39 P2. Select toggle does not expose its pressed state. SubscriptionList.tsx:280-290.**
The label changes between "Select" and "Cancel select". Fix: a fixed label "Select" with `aria-pressed={selectMode}`, or keep the label and add `aria-pressed`.

**F40 P3. Duplicate-group header truncation does not work. DuplicatesPanel.tsx:97-100.**
`truncate` inside a `flex-wrap` parent without `min-w-0` does not truncate. Fix: `min-w-0` on the name span.

**F41 P3. Delete-confirm copy does not say what else is affected. SubscriptionList.tsx:546.**
Fix: keep it, and add the provider and amount ("Netflix, €12.99 monthly").

**F42 P3. Loading state is plain text. SubscriptionList.tsx:380-381.**
Fix: skeleton rows that match the row height, to avoid layout shift.

### Bulk edit: BulkEditModal.tsx

**F43 P2. Checkboxes and inputs are not labelled. BulkEditModal.tsx:136-146, 176-185.**
The checkbox has no accessible name and the `<label>` has no `htmlFor`.
Fix: link them with `id`/`htmlFor` and give the checkbox `aria-label={field.label}` if the visual label stays separate.

**F44 P2. Errors are not announced. BulkEditModal.tsx:193.**
Fix: `role="alert"`.

**F45 P2. No confirmation or summary before overwriting N records. BulkEditModal.tsx:203-210.**
Fix: show a summary line above Apply ("Set Billing interval to Yearly on 4 subscriptions. This overwrites existing values.").

**F46 P2. Date input is inconsistent with the rest of the app. BulkEditModal.tsx:177.**
It uses native `type="date"` while the forms use DateField (DD.MM.YYYY). Fix: reuse DateField here, or document the choice.

**F47 P3. Number input has no step. BulkEditModal.tsx:177.**
Amount steps by 1, which is wrong for currency. Fix: `step="0.01"` and `min="0"`.

### Duplicates, change history, FieldUpdateReview and ProviderLogo

**F48 P2. Delete icon has no accessible name. DuplicatesPanel.tsx:177-183.**
Fix: `aria-label="Delete this subscription"`.

**F49 P3. "Keep" gives no feedback and no undo. DuplicatesPanel.tsx:169-176.**
Fix: a short toast ("Marked Netflix as intentional. Undo"). Marking is reversible, but the user cannot see that it happened.

**F50 P2. History toggle lacks `aria-expanded`. ChangeHistory.tsx:50-58.**
Fix: `aria-expanded={expanded}` and `aria-controls`.

**F51 P2. History error shows the empty message. ChangeHistory.tsx:40-46, 64-65.**
A failed fetch reads "No changes recorded yet."
Fix: check `isError` and show a retry link.

**F52 P3. History values use raw formats. ChangeHistory.tsx:19-22, 76-79.**
Dates show as `2026-01-05` while the UI shows localised dates elsewhere, and intervals show raw keys.
Fix: format with the same helpers as the form and list.

**F53 P2. Checkboxes in suggestions are unlabelled and interval values are raw. FieldUpdateReview.tsx:25-28, 77-95.**
Labels are not linked. Values such as `half-year` appear as raw keys and amounts are unformatted.
Fix: link labels, and format values with the labels and currency helpers. `truncate` on long values hides the comparison; allow wrapping.

**F54 P1. Contrast of `text-gray-400` for small text fails WCAG AA. Used across SubscriptionList.tsx (e.g. 419, 450, 484), SubscriptionForm.tsx (409, 420, 463), ChangeHistory.tsx (63-65, 81), DuplicatesPanel.tsx (154-157), CsvImport.tsx (87, 154).**
`#9ca3af` on white is about 2.5:1 against the 4.5:1 requirement for body-size text. This covers the dates and metadata users most need to read.
Fix: use `text-gray-500` (about 4.6:1) for meaningful text, and keep `text-gray-400` for decorative icons only.

**F55 P3. ProviderLogo alt text duplicates adjacent text. ProviderLogo.tsx:33; SubscriptionList.tsx:418, 464; DuplicatesPanel.tsx:141, 146.**
Screen readers read the provider name twice.
Fix: `alt=""` when the name is printed next to the logo. The fallback icon should be `aria-hidden`.

**F56 P3. ProviderLogo keeps a failed state after the URL changes. ProviderLogo.tsx:16-18.**
`error` is never reset. Fix: reset it in an effect when `imageUrl` changes, or use `key={imageUrl}` on the parent.

### Buckets: BucketList.tsx

**F57 P1. Bucket rows are click-only divs. BucketList.tsx:95-98.**
Keyboard users cannot open a bucket. Fix: make the name a link (`<Link to>`) and keep the row as a container.

**F58 P2. Create input has no label. BucketList.tsx:67-72.**
Placeholder only. Fix: a visible or `sr-only` label "Bucket name".

**F59 P2. Rename errors show in the create section. BucketList.tsx:81, 34-44.**
`error` is shared, so a failed rename appears at the top of the page, far from the row.
Fix: separate `createError` and `editError`, with the rename error inside the row.

**F60 P2. Rename allows an empty or whitespace-only name. BucketList.tsx:104-108.**
Create trims and checks (line 64), rename does not. Fix: the same check, with an inline message.

**F61 P2. Double submit is possible. BucketList.tsx:73-79.**
The Create button is not disabled while pending. Fix: `disabled={createMut.isPending}`.

**F62 P2. Failed list load shows the empty message. BucketList.tsx:85-91.**
Same pattern as F33. Fix: `isError` handling with retry.

**F63 P2. Bucket delete does not say how much data goes. BucketList.tsx:169-177; delete has no error handler (line 47-53).**
The message says "and all its subscriptions" but not how many. A failure is silent.
Fix: include the count ("and 14 subscriptions"), and show an error in the dialog on failure.

**F64 P3. Escape does not cancel rename, and rows have no summary. BucketList.tsx:100-128.**
Fix: Escape cancels. Consider a per-bucket summary (subscription count, monthly total) so the list is useful beyond a name.

### Import / export: CsvImport.tsx

**F65 P1. Import summary and failed rows are never shown when any row succeeds. CsvImport.tsx:25-38; SubscriptionList.tsx:535-538.**
`handleFile` calls `onImported()` when `imported > 0`, and the parent sets `showImport(false)`, which unmounts the modal and discards `result`. Users with partial failures are never told which rows failed.
Fix: do not close on import. Refresh the list in the background and keep the modal open with the summary. Close only on user action.

**F66 P1. Import is keyboard-inaccessible. CsvImport.tsx:68-91, 93-102.**
Same pattern as F17: a clickable div and a `hidden` file input.
Fix: use a focusable button or a visible labelled input.

**F67 P2. No preview or duplicate guard before import. CsvImport.tsx:25-32.**
A file is imported on selection. Re-importing the same file creates duplicate subscriptions, which the duplicate panel then has to clean up.
Fix: show a preview ("12 rows: 10 new, 2 look like duplicates") and an Import button, or warn when names match existing subscriptions.

**F68 P2. Drag-and-drop accepts any file type. CsvImport.tsx:74-79.**
Only the picker is filtered by `accept`. Fix: check `file.name` and `type` before calling `handleFile`, and show "Please choose a .csv file".

**F69 P2. Long failure lists overflow the modal. CsvImport.tsx:55, 128-135.**
The card has no `max-h`/`overflow-y-auto` (SubscriptionForm has them). On small screens the list runs off the bottom.
Fix: `max-h-[90vh] overflow-y-auto` on the card and a capped list height in the results.

**F70 P2. Column hint is incomplete. CsvImport.tsx:87-90.**
Owner is missing from the list of columns, even though the form and bulk edit support it. Fix: add `owner` and link a downloadable template.

**F71 P3. "Row N" is ambiguous. CsvImport.tsx:129-133.**
Users may count the header. Fix: "Line N" and state whether it counts the header.

**F72 P3. Export errors show in the import section. CsvImport.tsx:40-50, 108-110.**
Fix: a separate error for export, next to the Download button.

**F73 P3. Import is not disabled while loading and drop is possible. CsvImport.tsx:25-38, 72-79.**
Fix: ignore drops while `loading` and disable the zone.

---

## Recommended order

1. F65, F23, F10 (data correctness, P1).
2. F17, F24, F57, F66 (keyboard access, P1).
3. F27, F33, F62, F51 (error states that mislead or hide failures).
4. F1, F2, F3, F54 (validation, labels, dialogs, contrast).
5. F5, F8, F30, F32 (structure, responsive layout, sorting, empty states).
6. The remaining P2 and P3 items as a polish pass.
