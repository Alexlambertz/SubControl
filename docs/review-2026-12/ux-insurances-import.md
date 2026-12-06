# UX review: Insurances + Import (read-only)

Scope: `frontend/src/pages/Insurances/{InsuranceList,InsuranceForm}.tsx`, `frontend/src/pages/Import/{ImportHub,AiDocumentImportPanel,FindInsurancesPanel,WallosImport}.tsx`. Code review only, no browser run. Mode: Operate (app UI). No PRODUCT.md or DESIGN.md exists, so findings are judged against the incumbent Tailwind patterns in the codebase.

Severity: P0 data loss or blocking, P1 real user harm or a core flow broken, P2 friction or a11y gap, P3 polish.

## Top findings

1. **P1, AiDocumentImportPanel.tsx:131** (also FindInsurancesPanel.tsx:90). After "Create selected", the filter removes every selected row, including the ones that failed. Failed records disappear with their edits and the user cannot retry them. Fix: remove only the succeeded `clientId`s, keep failed rows selected, and show the error on each row.
2. **P1, FindInsurancesPanel.tsx:187-196 and copy at :97-101.** "Migrate N selected" calls `migrate-to-insurance`, which deletes the source subscription (backend `insurances.py:~815`, "delete the original subscription"). The button has no confirmation and the copy never says the subscription is removed. Fix: use `ConfirmDialog` (already used by InsuranceList:339) that names the count and states "subscriptions will be deleted and replaced by insurances". Change the button label to match.
3. **P1, AiDocumentImportPanel.tsx:36-38, 272, 118-119.** Silent defaults shown as extracted data. `toRow` injects `currency: 'EUR'`, the interval select falls back to `'monthly'` when nothing was extracted, and create uses the same fallback. The user reviews a "Monthly" value the AI never found. Fix: show "Not detected" placeholders and a visible "defaulted" marker, and block create until interval and amount are set.
4. **P1, InsuranceForm.tsx:417-443.** The policy-document drop zone is a `div` with `onClick` and no `role`, `tabIndex`, or key handler. Keyboard users cannot attach documents. Fix: make it a `<label>` wrapping the hidden input (or a `<button>`), and keep the `focus-visible` ring.
5. **P1, WallosImport.tsx:124-140.** The "Skip inactive" switch is a `div role="checkbox"` with `onClick`. It is not focusable, has no key handler, and the wrapping `<label>` has no labelable control, so clicking the text does nothing. Fix: use a real `<input type="checkbox" class="sr-only peer">` inside the label, or a `<button role="switch" aria-checked>`.

Further P1s are below (AI race, attachment-after-create duplicate, tabs overflow on mobile, modal data loss).

## Findings by file

### InsuranceList.tsx

- **P2, :216-224.** A failed list fetch shows "No insurances in this bucket yet." because `insurances` defaults to `[]` and `isError` is not handled. Fix: add an error state with a Retry button. Also add an empty-state CTA ("Add insurance", same button as the header) at :218.
- **P2, :101-107, 129-135.** `deleteMut` has no `onError`, so on failure the dialog stays open with no message. `handleBulkApply` has no try/catch. Fix: show an error inside `ConfirmDialog` and keep the modal open on bulk failure.
- **P2, :233, 237-249.** Each row is a clickable `div` containing a checkbox. The row is not reachable by keyboard and has no `role` or name. Fix: make the name a `<button>` that opens the edit form. In select mode, let the checkbox be the target and keep the row as a label.
- **P2, :305-319.** Edit and Delete are `p-1.5` icon buttons (about 26px) with `title` only. Fix: `aria-label="Edit {name}"` and a 32px+ hit area.
- **P3, :228.** `new Date().toISOString().slice(0,10)` compares in UTC, so "Ended" can flip near midnight. Fix: use local date.
- **P3, :214-215.** Loading is a bare "Loading…". Fix: skeleton rows matching row height to avoid layout jump (same as Subscriptions list).
- **P3, :176-185.** Search placeholder "Search name or insurer…" does not say the filter covers only the loaded list. Acceptable, but add a result count near the filter bar ("3 of 12").

### InsuranceForm.tsx

- **P1, :173-176.** The modal has no `role="dialog"`, `aria-modal`, `aria-labelledby`, Escape handler, focus trap, or initial focus. Backdrop click at :175 closes the form and discards unsaved edits with no warning. Fix: add dialog semantics, Escape to close, and a dirty-check confirm on backdrop or Escape close.
- **P1, :119, 350.** Validation messages are set in one `error` string and rendered at the very bottom (:350), after the attachments are off-screen. Required fields are not linked (`aria-invalid`, `aria-describedby`). Fix: inline error per field with `aria-describedby`, and focus the first invalid field.
- **P2, :197, 208, 219, 232, 261, 273, 286, 313, 340.** Labels are not associated with inputs (no `htmlFor`/`id`). Required `*` is visual only. Fix: `id`/`htmlFor` on each pair, `required` or `aria-required`.
- **P2, :107.** `parseFloat('')` produces `NaN`, which is sent to the API. The field is marked `*` but not validated. Fix: validate `amount > 0` before submit, the same way name and insurer are checked at :190-191.
- **P2, :181-183, 296-304, 322-331.** Close X and clear-category/owner buttons are icon-only with no `aria-label` (the clear buttons have `title`, which is only a fallback). Fix: `aria-label` on each.
- **P2, :352-367 vs :371-458.** Save is at the middle of the scrolling modal. Attachments and change history sit below it, so users scroll past Save to reach them. Fix: sticky footer for Save/Cancel (`sticky bottom-0`) and move attachments above it, or into a second section with its own save state.
- **P2, :379-381, 117.** Creating an insurance closes the modal immediately, so attachments can only be added later via Edit. The most natural next step after creation is hidden. Fix: keep the modal open after create and switch to edit mode, or queue dropped files and upload them after save (as AiDocumentImportPanel does).
- **P2, :142-147.** Attachment delete has no confirmation and no error handling. A policy document is hard to recreate. Fix: `ConfirmDialog` with the filename, and an error message if it fails.
- **P2, :420-441.** No client-side size check, although the copy says "max 20 MB" (:434). Fix: reject oversize files before upload with a message naming the file.
- **P2, :130-134.** Multi-file drop overwrites `suggestedUpdates` per file, so a later file with no suggestions clears earlier ones (`null` at :131). Contradicts the comment at :129. Fix: merge suggestions per file or show a review per file.
- **P3, :390.** Filename is truncated with no `title`. Fix: `title={a.filename}`.
- **P3, :288-305, 314-336.** Category and Owner are free text with a datalist. A typo silently creates a new category or owner. Fix: a combobox that shows "Create 'X'" as an explicit option, and an existing-match hint.
- **P3, :439.** Currency is free text, `maxLength=3`, uppercased but not validated against the list. Fix: select (or validate `/^[A-Z]{3}$/`).
- **P3, :180-200.** Error and success are not in a live region. Fix: `role="alert"` on error text and `aria-live="polite"` on upload status.

### ImportHub.tsx

- **P1, :285-300.** Tab bar is `w-fit` with five labelled tabs and no wrap or horizontal scroll. Measured by estimate, it is roughly 650-700px wide, so on a 375px phone it overflows the viewport. Fix: `flex-wrap` or `overflow-x-auto` with `snap`, and shorter labels on small screens.
- **P2, :285-300.** Tabs have no `role="tablist"`, `role="tab"`, `aria-selected`, or arrow-key navigation, and the panel has no `role="tabpanel"`. Fix: WAI-ARIA tabs pattern. Also persist the active tab in the URL (`?tab=`) so refresh and back do not reset to AI Document Import.
- **P2, :24-30, 27.** "WallOS" casing; the product is "Wallos" (WallosImport.tsx:61-67). Also "Find Insurances" is a conversion tool for existing subscriptions, which sits oddly under "Import". Fix: rename to "Wallos", and consider moving "Find insurances" next to the Insurances tab.
- **P2, :99-135 (CSV drop zone).** Click is ignored with no bucket selected and the zone is only dimmed, so the user gets no reason. Fix: show "Select a bucket first" inside the zone. Also `document.getElementById('csv-file-input')` (:123) should be a ref, as in the other panels.
- **P2, :99-135.** The drop zone is a `div` with `onClick`, no keyboard access (same as InsuranceForm:417). Fix: `<label>` around the input.
- **P3, :157-185.** Import result markup differs in every importer (see Consistency). Fix: one shared `ImportResultCard`.
- **P3, :232-268.** Export buttons say "Subscriptions" / "Insurances" with no file format or contents hint. Fix: one line of helper copy per bucket, or a "Download CSV" label with the type as subtitle.
- **P3, :200-222.** Export failure is a single global message with no link to which bucket failed. Fix: show the error on the row.

### AiDocumentImportPanel.tsx

- **P1, :59-74.** No guard against concurrent extraction. The drop zone stays clickable during "Extracting…", and changing bucket (:152) does not cancel a pending request. A slow earlier response can overwrite a newer one, and rows can be created against the wrong bucket. Fix: disable the zone while `extracting`, add an AbortController, and reset on bucket change.
- **P1, :82-84, 152.** Changing the bucket silently clears all extracted rows (`setRows(null)`). Fix: confirm if rows exist, or keep rows and re-target them.
- **P1, :120-122, 124-127.** For an insurance, the record is created first and the attachment second. If the upload fails, the row is reported as failed while the insurance exists. Retrying creates a duplicate. Fix: report "created, attachment failed" separately with a retry-attach action, or upload the attachment in the same step and roll back on failure.
- **P1 (AI trust), :204-208, 230-241 and whole flow.** The user cannot verify extraction against the source. The uploaded file is shown only as a name (:200). Fields have no link to their source text. Fix: a source preview (PDF/image thumbnail or iframe) beside the rows, and per-field "from document" / "guessed" indicators. Show confidence per field, not just per row.
- **P2, :180-183.** Extraction is "Extracting…" in the drop zone only. No progress, elapsed time, or cancel, for a call that can take many seconds. Fix: a progress panel with a Cancel button.
- **P2, :37.** Default selection is `confidence !== 'low'`, while FindInsurancesPanel selects only `high`. Inconsistent rule for the same review step. Fix: one rule in a shared helper, and state it in the copy ("Pre-selected: high and medium confidence").
- **P2, :230-240 and :212-213.** Confidence badge is shown but the row has no "Source" or "Needs review" signal. The low-confidence row is unchecked with no explanation. Fix: a one-line reason ("Could not find a due date") per low-confidence row.
- **P2, :221-229.** The type select sits inside a `<label>` with the checkbox, so the checkbox and select share one label, which makes the accessible name confusing. Fix: separate label for the checkbox ("Include record 2: Allianz household").
- **P3, :251-258.** When the type changes to insurance, the Insurer input shows `fields.insurer` (empty) even though `provider_name` is set, so the value appears to vanish. Fix: map provider to insurer when switching type, or show the shared value.
- **P3, :305-309.** The Last payment date is a `DateField` in a grid of plain inputs with `text-xs`. Density differs from the form (text-sm) used elsewhere. See Consistency.
- **P3, :327-352.** Result is a dismissible card, but created items have no link to view them. Fix: "View insurances" / "View subscriptions" links.

### FindInsurancesPanel.tsx

- **P1, :72-93 and :187-196.** Migration is sequential and not atomic across items. Each item deletes a subscription. The same bug as the AI panel applies: failed rows are removed with the successful ones (:90). Fix: as Finding 1, plus confirm (Finding 2).
- **P2, :143-149, 153-157.** Rows are `div`s with a checkbox, with no accessible name on the checkbox ("Migrate Netflix"). Fix: `aria-label` per row.
- **P2, :170-181.** Insurer and Category inputs have no label. They use inline classes instead of the shared `INPUT_CLS`. Fix: `aria-label` at minimum, shared input class.
- **P2, :144-153 and copy :97-101.** The reasoning field (`row.reason`) is shown at :166 in grey `text-xs`, which is the only evidence the user has for an AI guess. It is low contrast and easy to miss. Fix: show the reason as a labelled "Why flagged" line.
- **P3, :134-137.** Empty state has no next step. Fix: "Try another bucket, or add insurances manually from the Insurances tab."
- **P3, :111-127.** Scan button is disabled with no bucket and does not explain why. Fix: helper text under the select.

### WallosImport.tsx

- **P1, :124-140.** Keyboard-inoperable toggle (Finding 5). Also the label does not toggle on text click.
- **P2, :150 vs :31-34.** The submit button is `disabled` when a field is empty, so the "Please fill in all required fields" branch at :31-34 can never show. The user sees a dead button with no reason. Fix: enable the button, show inline per-field errors on submit, and keep the message.
- **P2, :75-121.** Labels not associated with inputs (see InsuranceForm). Fix: `id`/`htmlFor`.
- **P2, :142-146.** Error is not announced (`role="alert"`).
- **P2, :99-101.** "Found in Wallos → Settings → API." is a path the user must trust. Fix: a link to the Wallos docs or a "Show me how" note, and a note on what is created.
- **P2 (trust), :50-54 and backend `services/wallos_import.py`.** No dry run, no duplicate check against existing subscriptions in the bucket (I did not find one in the service code; verify). Re-running the import will likely duplicate every subscription. Fix: a preview step ("12 found, 3 inactive, 2 match existing names") before import, and a duplicate-skip.
- **P3, :92-101.** API key field has no show/hide toggle. Fix: toggle button with `aria-label`.
- **P3, :40-47.** No progress for a potentially long import. Fix: spinner is present, add "Importing 12 subscriptions…" once the count is known, or a stated expected duration.

## Consistency with Subscriptions screens (shared patterns to extract)

Subscriptions already has the same modal, select-mode and filter structure, so Insurances copies it. Shared components that should exist once:

1. **Modal shell.** `InsuranceForm.tsx:173-176` and `SubscriptionForm.tsx:188-190` are identical wrappers. Extract `FormModal` with dialog semantics, Escape, focus trap, and dirty-confirm (Findings in InsuranceForm).
2. **Bulk select bar and row checkbox.** Insurance list duplicates `SubscriptionList.tsx:281-289, 321+, 408`. Extract `BulkSelectBar` and a `SelectableRow`.
3. **Input class.** `INPUT_CLS` is defined separately in `InsuranceForm.tsx:23-24` (text-sm, px-3, py-2) and `AiDocumentImportPanel.tsx:29-30` (text-xs, px-2.5, py-1.5). `FindInsurancesPanel.tsx:174, 180` inlines a third variant. Extract one `inputClass` with size variants.
4. **Import result card.** Four separate blocks: `ImportHub.tsx:157-185` (CSV), `WallosImport.tsx:164-199`, `AiDocumentImportPanel.tsx:327-352`, `FindInsurancesPanel.tsx:200-225`. The titles, counts, and "failed" lists differ. Extract `ImportResultCard` with `success` count, `failed[]` (name, message), and a dismiss.
5. **Bucket select.** Repeated in CSV, AI, Find, Wallos, and the Subscriptions form. Extract `BucketSelect`, with the disabled and empty-state copy in one place.
6. **Drop zone.** Three copies (ImportHub CSV, AI Document, InsuranceForm attachments) with different disabled and keyboard behavior. Extract `FileDropZone` with `accept`, `maxSize`, `disabled`, `busy`, and a keyboard-operable label.
7. **Confidence badge.** `AiDocumentImportPanel.tsx:230-240` and `FindInsurancesPanel.tsx:23-27` duplicate the style map. Extract `ConfidenceBadge`.
8. **Default selection rule.** AI selects non-low (`:37`), Find selects high (`:54`). Pick one rule.
9. **Empty and error states.** Each list and panel has a different empty pattern (`InsuranceList.tsx:217-223` vs `FindInsurancesPanel.tsx:134-137` vs `ImportHub.tsx:235-236`). Extract `EmptyState` with an optional action.
10. **Loading.** Plain text "Loading…" in lists versus spinner in Wallos and text-in-dropzone in AI. Standardize on skeletons for lists and a spinner plus label for actions.
11. **Destructive confirm.** `ConfirmDialog` is used for delete, but migrate (Find) and attachment delete (InsuranceForm) are not. Standardize: every destructive or irreversible action goes through `ConfirmDialog`.
12. **Row actions.** Edit and Delete icon pairs (`InsuranceList.tsx:305-320`) should match Subscriptions exactly, with the same `aria-label` and hit-area.

## Accessibility summary

- Modals: no dialog role, no Escape, no focus management (InsuranceForm:173-176; SubscriptionForm likewise).
- Labels: not associated with controls across InsuranceForm, all import panels, and WallosImport.
- Keyboard: drop zones (InsuranceForm:417, ImportHub:99, AiDocument:162), row click targets (InsuranceList:233, FindInsurances:143), and the Wallos switch (:124-140) are not operable without a mouse.
- Tabs: ImportHub:285-300 lacks tab semantics.
- Icon-only buttons: no `aria-label` (InsuranceList:305-320, InsuranceForm:181, 296, 322, 392, 404).
- Errors and status: no `role="alert"` or `aria-live` for validation, upload, extraction, or import results.
- Target size: p-1.5 icon buttons (about 26px) below 44px.
- Color: confidence and "Ended" are conveyed by color and text; text is present, so acceptable. Low-contrast `text-gray-400` on white is used for reasons and helper text (FindInsurances:154, 166; InsuranceForm:434). Check contrast against WCAG AA (4.5:1); `gray-400` on white is about 2.9:1.

## Responsive

- ImportHub tab bar overflows below about 700px (:285). Highest-priority responsive fix.
- InsuranceForm `grid-cols-2` for dates (:249) and amount/currency (:259) gives about 140px per column at 375px. The segmented DateField may not fit. Verify at 375px.
- FindInsurances and AI rows use `grid-cols-2` inputs (:169, AI :243) with `text-xs`, which is tight but workable.

## Notes and assumptions

- No PRODUCT.md or DESIGN.md exists, so there is no approved design brief. Findings use the incumbent patterns.
- The Wallos duplicate-import risk is inferred from the service code; confirm against `backend/services/wallos_import.py` before filing.
- The InsuranceForm amount NaN behavior is inferred from `parseFloat` and was not tested against the API.
- No browser run was done, per the read-only scope. Overflow and contrast items should be verified at 375px and in a real render.
