# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A household sharing one instance (Authentik group "Lea&Alex"): two adults who review what they pay for recurring things together, add or cancel contracts, and look at the month ahead. They use it on desktop and on the phone, a few times a month, plus quick lookups. An admin role exists (user management, bucket assignment, AI settings). Other audiences are not confirmed.

## Product Purpose

SubControl keeps every recurring cost of a household in one place: subscriptions and insurance policies, grouped in buckets, assigned to owners, with providers, categories, attachments and change history. Success means the household always knows what it pays, what is due this month, and what to cancel or renegotiate, without maintaining a spreadsheet.

## Positioning

Confirmed differentiators:
- Real vs. average monthly cost: it shows what is actually due in a chosen month (not only a smoothed average), for subscriptions and insurances together.
- Self-hosted, private, SSO (Authentik): financial data stays on the household's own server.
- Buckets and owners: costs are grouped per household context and per person.
- AI import and chat, plus a Claude (MCP) connector, turn documents, CSVs and conversation into reviewed records.

## Operating Context

Self-hosted behind nginx and Authentik OIDC; SQLite; Docker image on ghcr.io. Imports come from CSV, Wallos, and AI extraction of letters and contracts (PDF, images). Claude uses the product through the remote MCP connector at /mcp. Dates are DD.MM.YYYY in the UI, EUR is the default currency, recurring intervals are daily, weekly, monthly, quarterly, half-year, yearly.

## Capabilities and Constraints

All current capabilities stay available: buckets, subscriptions, insurances, owners, categories, providers, bulk edit, duplicates review, change history, attachments, CSV and Wallos import, AI document import, insurance detection and migration, dashboard (average, real, yearly), global search, AI chat with saved conversations, user and bucket-access administration, AI settings. Per the owner, nothing in navigation, layout or flows is sacred: the redesign may change any of it. The API, data model and MCP tools are out of scope for a visual redesign. React 19, Tailwind v4, Vite, lucide-react, recharts, react-query are the stack. UI language is English (not decided to change).

## Evidence on Hand

Real product, running in production. No testimonials, customers or benchmarks exist and none may be invented. Review reports from December 2026 live in docs/review-2026-12/ (accessibility, states, data-safety findings, already largely fixed in v2.7.0).

## Product Principles

1. Money first, chrome last: the number the household cares about (what is due, what it totals) is always the most legible thing on screen.
2. Never lose or hide data: failures, partial results and destructive actions are shown plainly and recoverably.
3. Fast for a glance, complete on demand: a lookup takes seconds on a phone; management depth is one step away, not in the way.
4. AI proposes, people decide: every AI-derived value is visible, reviewable and editable before it becomes a record.
5. Shared by design: whose cost it is (bucket, owner) is always clear.

## Accessibility & Inclusion

Keyboard operable, WCAG 2.2 AA contrast, usable at 200% zoom and on small phones, reduced-motion respected. Two adults with different devices and habits share the app.
