# 02 · Design system

Canonical tokens: [tokens.css](tokens.css) (becomes `@theme` in `frontend/src/index.css` in WP0). Reference renders: `reference/glance-phone.png`, `reference/glance-desktop.png` (HTML sources beside them). Stack: Tailwind v4, React 19, `lucide-react`. Add **one** dependency: `@fontsource-variable/nunito` (self-hosted font, no external requests).

## Colour roles

| Role | Token | Use | Rule |
|---|---|---|---|
| Ground | `ground` #FBF1E6, `ground-deep` | page background, wells | never pure white page |
| Surface | `surface` #FFF | cards, sheets, inputs | |
| Ink | `ink` / `ink-soft` / `ink-muted` | text; muted is the smallest allowed (5.5:1) | no text below `ink-muted` |
| Action | `action`, `action-text`, `action-soft` | primary buttons, links, active nav, selected wash | **only things you can press**; never decoration |
| Identity | `bucket-1..8` | bucket dot, owner/bucket chip tint, chart series | assigned per bucket by creation order; **never for state** |
| State | `success`, `warning`, `danger` (+ `-soft`) | status text/badges/alerts | separate from identity; always with text/icon, never colour alone |
| Track | `track`, `track-ontop` | the money track | |

Contrast is verified: body ≥ 4.5:1, large ≥ 3:1, field borders ≥ 3:1 (`field-border` 3.46:1). Secondary text tints from ink, never from grey.

## Theming (light + dark)

All colours are semantic tokens; components never use raw hex or Tailwind palette colours. `tokens.css` defines the light theme in `@theme` and the **dark theme** as overrides (`:root[data-theme=dark]` and `prefers-color-scheme: dark` when no explicit light choice). A `useTheme()` hook (WP0) stores `light|dark|system` in `localStorage["theme"]`, sets `data-theme` and `color-scheme`, and updates `<meta name=theme-color>` (#FBF1E6 / #1C1511). An inline script in `index.html` applies the stored theme before first paint (no flash). Charts and the Track read tokens via CSS variables, so they theme for free; never hard-code series colours.

## Type

One family: **Nunito** (variable, self-hosted). Scale: caption 13 · body 15 · lead 17 · title 22 · headline `clamp(26px…36px)` · total `clamp(40px…56px)`. Weights: 500 body, 700 labels/names, 800 headings/money. Money and dates always `tabular-nums`. Measure ≤ 70ch. Headings `text-wrap: balance`. Minimum text size 13px.

## Layout

- 4px grid; card padding 20 (16 on phone); gap between cards 12 phone / 20 desktop.
- **Phone (<768):** single column, bottom bar (4 destinations), content max-width 640 centred on tablets.
- **Desktop (≥1024):** left rail 264px; content `max-w-[1200px]`; two columns (1.35fr / 1fr) on dashboard-type screens; lists are single wide column.
- Safe areas: pad the bottom bar by `env(safe-area-inset-bottom)`; use `dvh`, never `vh`.
- Touch targets ≥ 44×44 everywhere on coarse pointers.

## Shape and depth

Radii: field 14 · card 24 · sheet 28 (top corners) · chips/buttons fully round. Depth only via `--shadow-card` (cards) and `--shadow-float` (FAB, sheets). Hairlines (`hairline`) separate rows inside a surface.

## Motion

One authored moment: on load/month change the **track settles** (fill grows from 0, tick appears after) over 700ms ease-out-quart. Everything else: press feedback (scale .98, 140ms), sheet slide (240ms ease-out-quart), list/data changes fade 120ms. Respect `prefers-reduced-motion` (already global). Never animate layout properties on lists.

## Components (new or restyled; all in `frontend/src/components/`)

| Component | Spec | Replaces / extends |
|---|---|---|
| `Button` (new) | variants `primary` (coral fill, white text), `secondary` (surface + 1.5px field-border), `ghost`, `danger` (danger fill only inside confirm); sizes md 48px, sm 40px; loading state with spinner and disabled; full-width option | all ad-hoc `<button className=…>` |
| `IconButton` (new) | 44px round, `aria-label` required | icon buttons everywhere |
| `Card` (new) | surface, radius-card, shadow-card, padding 20; `as`; **no nesting** | `bg-white rounded-2xl border` blocks |
| `PageHeader` (new) | title (h1, 22px/800), optional back/month nav slot, actions slot; sticky on phone | `TopBar` titles |
| `BucketChip` / `OwnerChip` (new) | pill: identity dot + name; chip tint = bucket colour at 12% | inline bucket/owner text |
| `Money` (extends `CurrencyDisplay`) | `de-DE` formatting, tabular, optional `size` (`total`/`lead`/`body`), currency symbol after | `CurrencyDisplay` |
| `MonthSummary` (new, signature) | sentence headline + `Track` + legend; props: `total`, `usual`, `month`, `onTopLabel` | Dashboard total card |
| `Track` (new) | money track with `usual` tick and label; `role="img"` with full text alternative | chart bars |
| `DateColumnRow` / `ContractRow` (new) | day numeral + weekday column, name, chips, amount; whole row is the button (`<a>`/`<button>`), actions in a trailing menu | row divs in lists |
| `Field` (new) | label above, helper, error (`aria-describedby`, `aria-invalid`), 48px control, radius-field | label+input pairs |
| `Sheet` (extends `Modal`) | bottom sheet on phone, centred dialog ≥768; same focus/Escape/dirty rules as `Modal` | modals for forms |
| `Notice` (new) | status/alert banner: icon + text, `role` by severity | scattered red/green `<p>` |
| `EmptyState` (new) | sentence + one coral action; no illustration | "No X yet" blocks |
| `Skeleton` (new) | warm `ground-deep` shimmer, reduced-motion = static | "Loading…" text |
| `SegmentedControl` (restyle) | pill track on `ground-deep`, active = surface + ink | existing |
| `BottomBar`, `Rail` (new) | 4 destinations; active = `action-soft` pill + `action-text`; `aria-current="page"` | `Sidebar`, nav in `TopBar` |
| `QueryError`, `ConfirmDialog`, `FileDropZone` (restyle) | tokens only; behaviour unchanged | existing |

Existing accessibility behaviour (focus trap, Escape, dirty guard, `aria-*`, error states) **must not regress**; the redesign only changes presentation and structure.

## Icons

`lucide-react`, stroke 1.75 (set via a shared `Icon` wrapper default props), 20px in controls, 22px in bars. Icons accompany labels; icon-only needs `aria-label`.

## Browser surfaces (do not ship defaults)

Selection colour, caret and `accent-color` = action; themed scrollbars; focus ring 3px action with 2px offset; `text-underline-offset: 3px`; tabular figures; `color-scheme: light`; `<meta name="theme-color" content="#FBF1E6">`.

## Do / Don't

Do: sentence-case labels, plain verbs ("Add contract"), amounts after the name, owner and bucket as chips. Don't: Title Case Buttons, "Submit", raw field names (`recurring_interval`), colour-only state, more than one coral element per view region except repeated identical actions.
