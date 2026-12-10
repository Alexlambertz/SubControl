# SubControl redesign framework

Direction: **Warm Consumer App** (chosen from the impeccable direction round). Mode: Operate. Core task: **the glance**.

| Read in this order | What it is |
|---|---|
| [../../PRODUCT.md](../../PRODUCT.md) | Product truth (users, purpose, positioning, principles) |
| [01-direction.md](01-direction.md) | The world, signature move, borrowed disciplines, refusals, risks |
| [02-design-system.md](02-design-system.md) + [tokens.css](tokens.css) | Colour roles, type, layout, shape, motion, component catalogue |
| [03-ux-model.md](03-ux-model.md) | Flatter IA, route map, key flows, state vocabulary, copy voice |
| [04-screen-specs.md](04-screen-specs.md) | One contract per screen (S0–S8) |
| [05-work-packages.md](05-work-packages.md) + [work-packages.json](work-packages.json) | Waves, ownership, seams, gates, agent brief template, e2e impact |
| `reference/glance-phone.png`, `glance-desktop.png` (+ `.html`) | Pixel reference for Home on phone and desktop |
| `verify.sh` | Gate runner: `docs/redesign/verify.sh WP2 "/"` |

Baseline ("before") screenshots: `.impeccable/review/baseline/` (18 files: 6 routes × phone/tablet/desktop).
Machine contract: `.impeccable/surfaces/frontend-src-pages-dashboard-tsx.md` (direction contract, seed:0e47eb7ee4e330a7).

## How to run it

1. Wave 0: one agent (stronger model) executes WP0 from the brief template. Commit.
2. Wave 1: WP1. Commit.
3. Wave 2: launch WP2–WP8 in parallel (one agent each, brief template filled from `work-packages.json`). After they report, run the full gates once, fix seam mismatches, commit one commit per package, run a fresh finish reviewer over the screenshots.
4. Wave 3: WP9 integration and polish (single agent). Wave 4: WP10 QA, `DESIGN.md`, release.

Before starting: confirm the open decisions in 01-direction.md (merge Insurances into Contracts; dark theme deferred).
