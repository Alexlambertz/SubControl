# 05 · Work packages and agent framework

Goal: apply the redesign in small, independently verifiable pieces. Each package is one agent, owns a **disjoint set of files**, builds against the same specs, and proves itself with the same gates. Packages in a wave run in parallel; waves run in order.

## Waves and dependencies

```
W0  WP0 Foundation ───────────────┐
W1  WP1 Shell & navigation ───────┤
W2  WP2 Home   WP3 Contracts   WP4 Contract sheet   WP5 Import   WP6 Chat   WP7 Settings & admin   WP8 Search & callback   (parallel)
W3  WP9 Integration & polish
W4  WP10 QA, finish review, DESIGN.md, release
```

| WP | Scope | Owns (only these files) | Depends | Model* |
|---|---|---|---|---|
| **WP0** | Tokens into `index.css` (`tokens.css`), `@fontsource-variable/nunito`, `theme-color`; dark theme (`useTheme`, no-flash script, token overrides); new primitives `Button`, `IconButton`, `Card`, `Chip` (`BucketChip`,`OwnerChip`), `Field`, `Notice`, `EmptyState`, `Skeleton`, `Money`, `Icon`; restyle `Modal`/`Sheet`, `ConfirmDialog`, `SegmentedControl`, `QueryError`, `FileDropZone`; **seam stubs** (below) | `frontend/index.html`, `package.json`, `src/index.css`, `src/state/theme.tsx`, `src/components/{Button,IconButton,Card,Chip,Field,Notice,EmptyState,Skeleton,Money,Icon,Sheet,Modal,ConfirmDialog,SegmentedControl,QueryError,FileDropZone,CurrencyDisplay}.tsx`, seam stub files, `src/__tests__/*` for these | none | stronger |
| **WP1** | S0 shell: `Rail`, `BottomBar`, `PageHeader`, profile menu, `BucketScope` context + `useBucketScope`, route map + redirects, bucket chip | `src/components/{Layout,Sidebar→Rail,TopBar→PageHeader,BottomBar,BucketTabs,ProfileMenu}.tsx` (profile menu hosts the theme switch), `src/router.tsx`, `src/state/bucketScope.tsx` | WP0 | stronger |
| **WP2** | S1 Home: `MonthSummary`, `Track`, Coming up, Where it goes, Year | `src/pages/Dashboard.tsx`, `src/components/{MonthSummary,Track,MonthPicker,IntervalBadge}.tsx`, `src/__tests__/dashboard.test.ts`, `src/api/dashboard.ts` types if needed | WP1 | stronger |
| **WP3** | S2 Contracts: unified list, `ContractRow`, filters sheet, bulk bar, Review tab | `src/pages/Contracts/*` (new), `src/pages/Subscriptions/SubscriptionList.tsx`, `src/pages/Insurances/InsuranceList.tsx` (retire or thin wrappers), `src/components/{ContractRow,ListFilterBar,SortableTable,BulkEditModal,DuplicatesPanel,ChangeHistory}.tsx` | WP1, seam `ContractSheet` | Haiku |
| **WP4** | S3 contract sheet + add flow: merged `ContractForm`, entry sheet, `DateField`, suggestions review | `src/components/{ContractSheet,ContractForm,AddContractSheet,DateField,FieldUpdateReview,ProviderLogo}.tsx`, `src/pages/Subscriptions/SubscriptionForm.tsx`, `src/pages/Insurances/InsuranceForm.tsx` | WP0 | Haiku |
| **WP5** | S4 Import hub and panels | `src/pages/Import/*`, `src/pages/Subscriptions/CsvImport.tsx`, `src/components/ImportResultCard.tsx` | WP0, WP1 | Haiku |
| **WP6** | S5 Chat | `src/pages/Chat.tsx`, `src/utils/markdown.tsx` | WP0, WP1 | Haiku |
| **WP7** | S6 Settings: AI, Buckets (from `BucketList`), Users, Maintenance | `src/pages/Settings.tsx`, `src/pages/Settings/*` (new), `src/pages/Users/UserList.tsx`, `src/pages/Buckets/BucketList.tsx` | WP0, WP1 | Haiku |
| **WP8** | S7 search sheet, S8 callback, 404/error routes | `src/pages/Search.tsx`, `src/components/SearchSheet.tsx`, `src/pages/AuthCallback.tsx`, `src/pages/NotFound.tsx` | WP0, WP1 | Haiku |
| **WP9** | Integration: responsive pass 360/390/768/1024/1440, copy pass vs 03-ux-model §4, motion (track settle), remove dead components/classes, update e2e specs | any file, **sequential, single agent** | W2 | stronger |
| **WP10** | QA: detector, screenshots, finish reviewer, `DESIGN.md` + sidecar, CHANGELOG, version bump (minor), release | docs, `.impeccable/` | WP9 | main thread |

\* *Model (orchestrator's choice, decided): Sonnet 5.5 for WP0-WP4 and WP9 (they set the look or carry the heaviest behaviour); Haiku 5.5 for WP5-WP8 (restyle of screens whose behaviour is already fixed and tested). A Haiku package that fails its gates twice is re-run on Sonnet. Screenshots in every package are checked in light **and** dark.*

## Seams (so parallel packages never block each other)

WP0 creates these files **with their final prop signatures** so later packages import them from day one; the owning package replaces the body.

| Seam | File | Signature | Owner of the real implementation |
|---|---|---|---|
| Contract sheet | `components/ContractSheet.tsx` | `ContractSheet({ bucketId: string, kind: 'subscription'\|'insurance', contractId?: string, onClose(): void, onSaved(): void })`. WP0 stub renders the existing `SubscriptionForm`/`InsuranceForm`. | WP4 |
| Add contract entry | `components/AddContractSheet.tsx` | `AddContractSheet({ bucketId?: string, onClose(): void })` | WP4 |
| Bucket scope | `state/bucketScope.tsx` | `useBucketScope(): { bucketId: string \| 'all', setBucketId(id: string \| 'all'): void, buckets: Bucket[], bucketColor(id: string): string }` (stub: first bucket, localStorage) | WP1 |
| Search sheet | `components/SearchSheet.tsx` | `SearchSheet({ open: boolean, onClose(): void })` | WP8 |
| Page chrome (component) | `components/PageHeader.tsx` | `PageHeader({ title: ReactNode, back?: { label: string; to?: string; onClick?(): void }, nav?: ReactNode, actions?: ReactNode })` | WP1 |
| Page chrome (hook) | `state/pageChrome.tsx` | `usePageChrome({ title: string, nav?: ReactNode, actions?: ReactNode, back?: … }, deps?)`: a page calls it; the shell's `Layout` renders the `PageHeader` (plus search, scope chip, Add contract). Pages never render their own top header. | WP1 |
| Bucket switcher | `components/BucketSwitcher.tsx` | `BucketSwitcher()` reads/writes `useBucketScope()`; rendered by the shell on scope-aware routes (`/`, `/contracts`, `/import`) | WP1 |

A package may **use** a seam but must not edit a file it does not own. Need a change to a seam's signature? Stop and report; the orchestrator updates WP0's file and informs the others.

## Gates every package must pass (copy into the agent's report)

Run from `frontend/` unless noted. `docs/redesign/verify.sh WPn "<routes>"` runs 1-5 and the capture.

1. `npx tsc -b` clean.
2. `npx eslint <changed files>`: no new errors (3 legacy errors exist: `AuthContext.tsx` ×2, `SubscriptionList.tsx` effect).
3. `npx vitest run` green (update or add unit tests for logic you touch; no tests for pure styling).
4. `npm run test:e2e`: green. Update selectors only when the **intended** UI changed (e.g. renamed button); never weaken an assertion.
5. Detector: `~/.claude/skills/impeccable/scripts/impeccable detect --json <changed files>`: fix every mechanical finding (side-stripes, gradient text, hard shadows, low contrast, etc.).
6. Screenshots at 390 / 768 / 1440, **light and dark**, into `.impeccable/review/<wp>/` via the capture spec; the agent **opens and checks each file** against its screen spec and `reference/*.png`.
7. Self-check, answered in the report (yes/no + one line each): covers the name, is it still unmistakably *this* product? · is coral used only on pressable things? · do bucket colours appear only as identity? · every state in 03-ux-model §3 implemented? · keyboard path works end-to-end? · nothing from the Refusals list present? · all text ≥13px and ≥4.5:1?

## Definition of done (per package)

Gates 1-7 green · owned files only changed (`git diff --name-only` ⊆ Owns) · no regression of previously fixed a11y behaviour (focus trap, Escape, dirty guard, aria, error states) · no TODO/placeholder copy · report delivered in the format below.

## Merge protocol

Packages in a wave edit disjoint files in the same working tree; they are never both writing the same file. After each wave the orchestrator runs the full gate set once (`tsc`, `eslint`, `vitest`, e2e, capture all routes), fixes seam mismatches, **commits** one commit per package (`feat(ui): WPn <name>`), and only then starts the next wave. A wave is reviewed by a fresh `impeccable-finish-reviewer` with the screenshots, the direction contract and `reference/*.png`; its `fix` list becomes a follow-up batch before the next wave.

## Rollback

Each package is one commit: `git revert` it. Old routes redirect, so partial rollout never 404s. The data model and API are untouched, so there is no migration risk.

## Agent brief template

Fill the `{{…}}` and send as the agent prompt. Read-only reference paths are absolute.

```
You are implementing work package {{WP}} ({{NAME}}) of the SubControl UI redesign.
Project: /Users/alexander/Programming/SubControl (frontend in /frontend, React 19, Tailwind v4, lucide-react).

READ FIRST, in full:
- docs/redesign/01-direction.md, 02-design-system.md, 03-ux-model.md
- docs/redesign/04-screen-specs.md sections {{SCREEN SPECS}}
- docs/redesign/tokens.css and docs/redesign/reference/glance-phone.png + glance-desktop.png (open the PNGs)
- /Users/alexander/.claude/skills/impeccable/reference/craft-floor.md (verify list + refusals; they bind you)
- the current implementation of the files you own, and the baseline screenshots in .impeccable/review/baseline/ for your routes

YOU OWN (edit only these; create files only inside these paths): {{OWNED FILES}}
SEAMS you may import but not edit: {{SEAMS USED}}   SEAMS you must implement: {{SEAMS PROVIDED}}

TASK: {{TASKS FROM THE SPEC, as a checklist}}
RULES: tokens from index.css only (no raw hex, no arbitrary colours); components from docs/redesign/02-design-system.md; keep ALL existing behaviour and accessibility (focus trap, Escape, dirty-discard, aria, error/empty/loading states, destructive confirms); no new dependencies; no `any`; no narrating comments.

VERIFY (all must pass, show output): docs/redesign/verify.sh {{WP}} "{{ROUTES}}"; then open every screenshot in .impeccable/review/{{wp}}/ and compare with the spec and reference.
REPORT (max 30 lines): done checklist · files changed · gate results · self-check answers (docs/redesign/05-work-packages.md §Gates 7) · anything you could not do and why · seam changes you need.
```

## E2E impact (selectors that encode today's UI; update only with the owning package)

| Spec | Asserts today | Changes in | Owner |
|---|---|---|---|
| `dashboard.spec.ts` | "Real spend in…" text, *Real monthly*/*Average monthly* toggle, bucket `<select>` labelled "Bucket" | mode toggle removed (one sentence), bucket chip replaces select | WP2 (+WP1 for chip) |
| `subscriptions.spec.ts` | route `/buckets/:id/subscriptions`, button "Add subscription", placeholders "e.g. Netflix Premium"/"9.99", submit "Add", empty text "No subscriptions" | route redirects to `/contracts`, button "Add contract", entry sheet, empty copy | WP3 + WP4 |
| `buckets.spec.ts` | `/buckets` page, create/rename/delete bucket | moves to Settings → Buckets | WP7 |
| `import.spec.ts` | "Import CSV" button in the bucket list, staged "Import 2 rows", "2 rows not imported" | CSV entry moves to Import hub and add flow | WP5 |
| `chat.spec.ts` | empty-state prompt text, Enter sends | suggested prompts, same behaviour | WP6 |
| `accessibility.spec.ts` | `dialog` role, Escape dirty-guard, `#app-sidebar` drawer | drawer becomes `BottomBar`/`Rail`; dialog/sheet semantics unchanged | WP1 + WP4 |

Rule: behaviour assertions (saves a contract, shows failed rows, guards unsaved changes) must keep passing unchanged; only locators/copy follow the new UI.
