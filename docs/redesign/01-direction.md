# 01 · Direction: "Warm Consumer App"

Chosen by the owner from the impeccable direction round (seed:0e47eb7ee4e330a7). The roll assigned *Binder Spines*; the owner took the *Warm Consumer App* challenger. Mode: **Operate** (a tool people use to complete a task). Product truth lives in [../../PRODUCT.md](../../PRODUCT.md); the machine-readable contract lives in `.impeccable/surfaces/frontend-src-pages-dashboard-tsx.md`.

## What the redesign must achieve (owner's words)

- Core task: **the glance**: "what do we pay and what is due this month?" in seconds, on a phone.
- Success: looks like a product, not a template · phone-first · fewer clicks, less navigation.
- Must not feel like: a generic SaaS dashboard, a cold fintech app, or playful/gamified.
- Nothing is sacred in navigation, layout and flows. Data model, API and MCP tools are out of scope.

## The world in one paragraph

A warm tinted ground, white surfaces with large soft radii, plain-language sentences, and **one saturated colour (coral) that only ever means "you can do something here"**. Money is set in tabular numerals. The month is told as a sentence ("You'll pay 412,30 € in December. That's 125,30 € more than usual.") with a *usual* tick on the track, instead of a KPI tile.

## The signature move

**The sentence summary with the "usual" tick.** It is the product's mechanism made visible (real vs. average monthly cost) and the one thing a neighbouring tracker cannot copy-paste. It replaces the hero-metric template. Everything else is deliberately quiet so this moment carries.

## Disciplines borrowed (so the world does not collapse into the template)

| From | Discipline we keep | What we do not take |
|---|---|---|
| Transit diagram | **One colour = one bucket**, end to end (dot, chip tint, chart series) and *never reused for state* | the diagram layout, dark enamel ground |
| Aushangfahrplan (timetable) | Day numerals in a **strict aligned column** (due-date rhythm) | yellow signage, condensed type |
| Datamatics field | **Tabular numerals** in every money and date column | monochrome, strobing |
| Lexicon page | Long lists name the **span in view** (first to last row) in the sticky head | colour-in-plates, serif |

## Refusals (impeccable craft floor, binding on every work package)

- No kicker/eyebrow above a heading. No section numbers. No hero-metric tile (big number + small label + stats).
- Cards hold **one idea**; never nested; never an icon+heading+text grid as page structure. Lists are one grouped surface with hairline separators, not a card per row.
- No coloured side-stripes on rows/cards/alerts. No hard offset shadows (shadows have offset **and** blur). No gradient text. No glass/blur decoration.
- No emoji or Unicode glyphs as icons: `lucide-react` only, stroke 1.75, 20/22px.
- No modal when a sheet, inline edit or page will do. Confirm only destructive or irreversible steps.
- Coral is **never decoration**. If it is coral, it is pressable.

## Risks we are consciously managing

1. *Template drift:* soft cards + rounded type is the default look of many apps. Mitigation: the sentence summary, identity-colour discipline, date column, no kickers, no tile grids, plain copy. Review gate: "cover the name; could this be any budgeting app?"
2. *Coral contrast:* the catalog coral (#FF5A36) fails 4.5:1 with white text. We use `--color-action #CF3D19` (4.84:1) and `--color-action-text #B93616` (5.8:1).
3. *Evening use:* the use scene includes couch use at night. **Decided: a dark theme ships with the redesign** ("evening": warm near-black ground, same coral/identity logic, all pairs contrast-verified in `tokens.css`). System preference by default, manual override Light / Dark / System in the profile menu.

## Open decisions (owner)

## Decided (owner)

- Merge Insurances into one Contracts list: **yes**. - Dark theme: **yes, implemented with the redesign**. - Models: orchestrator's choice.

## Still open

- German UI copy: not decided; UI stays English, money/dates use `de-DE` formats.
