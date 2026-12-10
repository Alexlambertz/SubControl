---
version: 1
slug: "frontend-src-pages-dashboard-tsx"
primary_target: "frontend/src/pages/Dashboard.tsx"
related_targets: ["frontend/src/components/Layout.tsx"]
---

# Surface brief: SubControl app (all screens)

Scope: the whole React app (shell, Dashboard "the glance", contracts lists/forms, import, chat, settings, users). Visitor mode: Operate.

Audience / job: a household of two reviewing recurring costs together, mostly as a quick glance on the phone ("what do we pay, what is due this month"), with management depth one step away on desktop. Success: looks like a product rather than a template, phone-first, flatter navigation. Must avoid: generic SaaS dashboard look, cold fintech look, playful/gamified. Nothing in navigation/layout/flows is sacred; data model, API and MCP tools are fixed.

Chosen direction: Warm Consumer App (user-chosen over the roll's Binder Spines). Memorable moment: the plain-language month summary ("You'll pay 412,30 € in December, 125,30 € more than usual") with a "usual" tick on the track.

Unresolved: German UI copy (not decided, UI stays English); desktop shell variant (side rail vs. top bar) is decided in the framework, not here.

## Direction contract

THESIS: One saturated colour that only ever means "you can do something here", on a warm ground, in plain sentences; the app talks about money like a person, and refuses the white-card admin dashboard by making the month summary a sentence with a "usual" tick, not a KPI tile row.

OWN-WORLD: warm tinted ground (#FBF1E6 family) with white cards and large 20-24px radii; one coral action colour (#FF5A36 family) strictly for actionable controls; warm near-black ink (#2B2320); rounded humanist sans (Nunito) with tabular numerals for money; each bucket owns an identity hue used end to end and never reused for state (donor: transit diagram); due-day numerals sit in a strict aligned column (donor: Fahrplan); state colours (green/amber/red) are separate and only carry meaning. Recognisable with content removed: warm ground, soft cards, a single coral that is always pressable.

STORY: A household member opens the app and within two seconds knows the month's total and how it compares to usual; one tap adds a contract; everything riskier (delete, migrate, import) tells them plainly what will happen.

FIRST VIEWPORT: phone 390x844: month title and bucket switcher on top; one large white card holding the sentence summary, the big tabular total and the track with a "usual" tick plus Monthly/On-top split; below it a "Coming up" card with date-column rows (day numeral, name, owner chip in the bucket's identity hue, amount); coral Add action; persistent bottom bar (Home, Contracts, Import, Chat) with the active tab in coral. Desktop 1440: left rail replaces the bottom bar; the same cards sit in a two-column grid (summary + coming up | by-category + yearly).

FORM: challenger digital-design-canon-warm-consumer-app-surface (user pick over the assigned direction), seed:0e47eb7ee4e330a7.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
