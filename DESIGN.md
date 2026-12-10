---
name: SubControl
description: A warm household money app where one coral means "you can press this" and the month is told as a sentence.
colors:
  ground: "#FBF1E6"
  ground-deep: "#F4E6D6"
  surface: "#FFFFFF"
  hairline: "#EFE0CF"
  field-border: "#9C8672"
  ink: "#2B2320"
  ink-soft: "#5E5048"
  ink-muted: "#6F5F54"
  action: "#CF3D19"
  action-text: "#B93616"
  action-soft: "#FFE3D8"
  focus: "#CF3D19"
  on-action: "#FFFFFF"
  scrim: "rgb(43 35 32 / 0.45)"
  success: "#1F7A4D"
  success-soft: "#E3F3EA"
  warning: "#8A5A00"
  warning-soft: "#FFF1CC"
  danger: "#B3261E"
  danger-soft: "#FDE7E4"
  bucket-1: "#0F8B8D"
  bucket-2: "#4B5BD6"
  bucket-3: "#A23B8C"
  bucket-4: "#5E7D1E"
  bucket-5: "#B07800"
  bucket-6: "#2F7BC0"
  bucket-7: "#5B6B7A"
  bucket-8: "#3C7D5A"
  track: "#F0E2D2"
  track-ontop: "#B0764A"
  ground-dark: "#1C1511"
  ground-deep-dark: "#140E0B"
  surface-dark: "#2A211C"
  hairline-dark: "#3A2E26"
  field-border-dark: "#8E7863"
  ink-dark: "#F7EDE0"
  ink-soft-dark: "#D8C8B8"
  ink-muted-dark: "#BCA996"
  action-dark: "#CF3D19"
  action-text-dark: "#FF8F6B"
  action-soft-dark: "#4A2418"
  focus-dark: "#FF8F6B"
  scrim-dark: "rgb(0 0 0 / 0.6)"
  success-dark: "#6FD3A0"
  success-soft-dark: "#17382B"
  warning-dark: "#F2C14E"
  warning-soft-dark: "#3D3013"
  danger-dark: "#FF9A92"
  danger-soft-dark: "#432220"
  bucket-1-dark: "#3FC1C3"
  bucket-2-dark: "#8A97FF"
  bucket-3-dark: "#E27BCB"
  bucket-4-dark: "#9CC152"
  bucket-5-dark: "#E0A92E"
  bucket-6-dark: "#6AB0F0"
  bucket-7-dark: "#9FB0C0"
  bucket-8-dark: "#6FC595"
  track-dark: "#3A2E26"
  track-ontop-dark: "#D49A6A"
typography:
  total:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 2rem + 2.6vw, 3.5rem)"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\""
  headline:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "clamp(1.625rem, 1.2rem + 1.6vw, 2.25rem)"
    fontWeight: 800
    lineHeight: 1.25
  title:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
  lead:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
  body:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
  label:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
  caption:
    fontFamily: "Nunito Variable, Nunito, ui-rounded, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
rounded:
  logo-sm: "7px"
  logo: "10px"
  field: "14px"
  card: "24px"
  sheet: "28px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  rail: "264px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 24px"
    height: "48px"
  button-primary-sm:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 24px"
    height: "48px"
  button-secondary-hover:
    backgroundColor: "{colors.ground-deep}"
  button-ghost:
    textColor: "{colors.action-text}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 24px"
    height: "48px"
  button-ghost-hover:
    backgroundColor: "{colors.action-soft}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "0 24px"
    height: "48px"
  icon-button:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.full}"
    size: "44px"
  icon-button-hover:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "20px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0 16px"
    height: "48px"
  chip-owner:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
  nav-item:
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "48px"
  nav-item-active:
    backgroundColor: "{colors.action-soft}"
    textColor: "{colors.action-text}"
  segmented-control:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.full}"
    padding: "4px"
  segmented-control-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  notice-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "12px 16px"
---

# Design System: SubControl

## Overview

**Creative North Star: "Money, Said Plainly"**

SubControl looks like a warm consumer app that two people share, and it talks about money the way a person would: "You'll pay 212,22 € in December. That's 77,00 € more than usual." A tinted cream ground holds soft white cards with large radii, text is a warm near-black, and one coral is reserved for things you can press. The rounded humanist sans carries both the sentences and the figures, with tabular numerals wherever money or dates line up.

The system is phone-first and unhurried. A screen holds a few cards, each with one idea; rows are generous and tappable; management depth sits one step away in sheets and menus. Dark mode is the same world at night: a brown-black ground, lifted brown cards, cream ink, and the same coral fill.

It rejects three looks: the generic SaaS dashboard (a row of KPI tiles on white), cold fintech, and anything playful or gamified.

**Key Characteristics:**
- Warm tinted ground, soft cards, a single coral that is always pressable.
- The key figure lives inside a sentence, not in a tile.
- Amounts are the heaviest thing in any row.
- Each bucket owns an identity hue; state colours are a separate set.
- Due dates form a strict, aligned day-numeral column.
- Light and dark from the same semantic tokens.

## Colors

A warm, low-glare palette of creams and browns with one saturated coral, plus two small sets of colour that carry meaning: bucket identity and state. Every light token has a `-dark` counterpart in the frontmatter; components use the semantic name and the theme swaps the value.

### Primary
- **Pressable Coral** (`action`): fill of primary buttons, the send button, the checked switch, drop-target borders, native accent and caret. The fill is the same in both themes, with `on-action` white text on buttons.
- **Coral Ink** (`action-text`): coral as text, for links, ghost buttons and the active navigation label. It is darker than the fill on light and lighter on dark so it stays readable.
- **Coral Wash** (`action-soft`): the active navigation pill, selected rows, removable filter chips, ghost hover and text selection.
- **Focus Coral** (`focus`): the 3px keyboard focus outline.

### Secondary
Bucket identity hues (`bucket-1` teal, `bucket-2` indigo, `bucket-3` plum, `bucket-4` olive, `bucket-5` ochre, `bucket-6` sky, `bucket-7` slate, `bucket-8` pine). They are assigned by bucket creation order and wrap after eight; slate is the fallback for an unknown bucket. They appear as a 10px dot and as a 12% tint behind a bucket chip. Text on the tint stays `ink`.

### Tertiary
State: `success`, `warning` and `danger`, each with a `-soft` background. Warning marks "Possible duplicate", upcoming end dates and review counts; danger marks errors and destructive confirms.

### Neutral
- **Cream Ground** (`ground`): the page, the desktop rail and the sticky header.
- **Deep Cream** (`ground-deep`): hover fill, wells, owner chips, avatar and logo placeholders, segmented-control track, skeletons.
- **Card White** (`surface`): cards, sheets, menus, inputs, the bottom bar.
- **Hairline** (`hairline`): row dividers inside a surface, menu and bottom-bar edges.
- **Field Border** (`field-border`): the 1.5px outline of inputs, secondary buttons and drop zones.
- **Warm Ink** (`ink`), **Soft Ink** (`ink-soft`), **Muted Ink** (`ink-muted`): primary text, supporting text and icons, and metadata. Muted is the lightest text colour.
- **Track** (`track`) and **Caramel** (`track-ontop`): the empty part of a data bar, and the portion of this month that is above usual.

### Named Rules
**The Pressable Coral Rule.** If it is coral, you can press it or it shows where your input is (focus, caret, selection, current page). Data bars, headings and illustrations never use it.

**The Identity Is Not State Rule.** Bucket hues say whose or which; green, amber and red say how it is going. Neither set borrows from the other.

**The Ink Data Rule.** Quantities are drawn in `ink` on `track`: category bars, the selected month in the year chart, the usual part of the money track.

## Typography

**Display Font:** Nunito Variable (with Nunito, ui-rounded, system-ui)
**Body Font:** the same family; self-hosted, no external requests.

**Character:** One rounded humanist sans does everything. Contrast comes from weight (500 for reading, 700 for names and controls, 800 for headings and money), not from a second typeface.

### Hierarchy
- **Total** (800, fluid 40 to 56px, 1.1, -0.02em): the month's amount inside the summary sentence. On narrow phones it is capped at 10.5vw; on desktop it is fixed at 3.25rem.
- **Headline** (800, fluid 26 to 36px, 1.25): the summary sentence and the desktop page title.
- **Title** (800, 22px): card and sheet headings, the phone page title, day numerals.
- **Lead** (500 to 800, 17px): the comparison sentence, empty-state text, row amounts (800), phone card headings (800).
- **Body** (500, 15px): all running text. Short explanatory text is held to about 40ch.
- **Label** (700, 15px): buttons, navigation, row names, menu items.
- **Caption** (13px, usually 700): field labels, chips, helper text, weekdays, bottom-bar labels. Nothing is set smaller.

### Named Rules
**The Tabular Money Rule.** Every amount and date column uses tabular figures. Amounts are formatted German style with two decimals and the symbol after (`212,22 €`).

**The Sentence Case Rule.** Labels and headings are sentence case. Uppercase appears only in the weekday or month abbreviation under a day numeral (and the single-letter logo fallback).

## Layout

Spacing sits on a 4px grid; 8, 12 and 16px do most of the work. Cards are 16px inside on phones and 20px from 640px, with the summary card roomier (20, 24, 28px). Cards are separated by 12px on phones and 20px on desktop.

Below 1024px: one centred column (max 672px, 816px from 768px), a sticky one-row header with title, month arrows or bucket switcher, and account; a fixed four-item bottom bar; a floating "Add contract" button above it on Home and Contracts. Scroll padding keeps keyboard focus clear of the fixed chrome, and the bottom bar respects safe-area insets.

From 1024px: a fixed 264px left rail replaces the bottom bar, content widens to max 1264px with 32px gutters, and "Add contract" moves into the header. Home is a two-column grid (1.35fr and 1fr): summary and coming up on the left, categories and year on the right. The header search becomes a wide pill from 1280px.

Lists are one wide surface. Contract rows stack into day, name, amount and menu with metadata underneath on phones, and open into table columns (Due, Name, Owner, How often, Amount) from 1024px. Below 360px logos hide and the amount drops under the name.

## Elevation & Depth

Depth is mostly tonal: white cards on cream, deep cream for anything recessed. Shadows are warm-tinted (brown, not grey) and come in exactly two levels; dark mode deepens both.

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 2px rgb(70 40 15 / 0.06), 0 10px 28px -14px rgb(70 40 15 / 0.18)`): resting cards, list surfaces, the bucket switcher pill, the selected segment, assistant chat bubbles.
- **Float** (`box-shadow: 0 2px 4px rgb(70 40 15 / 0.10), 0 16px 32px -12px rgb(70 40 15 / 0.30)`): things above the page: floating add button, sheets, dialogs, menus, toasts, skip link.

### Named Rules
**The Two Heights Rule.** Something either rests on the page (card) or floats over it (float). There is no third level and no hover lift; hover changes fill.

## Shapes

Everything is soft. Anything you press as a single control (buttons, chips, nav items, segmented control, search pill) is fully round. Containers use 24px (`card`); bottom sheets and the bottom bar round their top corners at 28px (`sheet`); form fields, notices, menu items and row hovers use 14px (`field`). Logo tiles are small rounded squares (7px, 10px on desktop). Borders are 1.5px on controls and 1px hairlines between rows; a dashed 2px border marks only the file drop zone.

## Components

Soft, roomy and plain-spoken: big touch targets, quiet fills, words on the buttons.

### Buttons
- **Shape:** fully round, 48px tall (small: 40px, 44px on touch), bold 15px, optional leading 20px icon.
- **Primary:** coral fill, white text.
- **Secondary:** card white with a 1.5px field border; hover fills deep cream.
- **Ghost:** coral text, coral wash on hover.
- **Danger:** danger fill, used to confirm a destructive action.
- **States:** primary and danger darken (brightness 90%) on hover; all scale to 0.98 on press over 140ms ease-out-quart; disabled is 60% opacity; loading shows a spinner and disables.
- **Icon button:** 44px round, soft ink, deep cream hover, always has an accessible name.

### Chips
- **Owner chip:** deep cream pill, 10px bucket dot, name in bold caption.
- **Bucket chip:** same shape, tinted with the bucket hue at 12%.
- **Filter chip:** coral wash with coral text and a close icon, because pressing it removes the filter.

### Cards / Containers
- **Corner Style:** 24px.
- **Background:** card white, card shadow, no border.
- **Content:** one idea per card, headed by an 800-weight title. Cards are never nested; rows inside are separated by hairlines.
- **Empty state:** one centred sentence and at most one action, no illustration.

### Inputs / Fields
- **Style:** 48px, 14px radius, card white, 1.5px field border, bold caption label above. The list search is the same control as a pill.
- **Focus:** the global 3px focus outline, 2px offset.
- **Error / Disabled:** border turns danger and a bold danger message with an icon sits below; disabled is 60% opacity.

### Navigation
- **Rail (desktop):** cream, no divider; wordmark in title weight, four destinations as 48px pills with 22px icons, then the bucket list with identity dots, account row at the foot. Active destination is coral wash with coral ink.
- **Bottom bar (phone):** white, 28px top corners, hairline edge; icon in a 56 by 32px pill over a caption label. Active state matches the rail.
- **View switches:** the segmented control (white selected segment on deep cream) and underline tabs (3px ink underline) change what you look at without using coral.

### Sheets, Menus and Feedback
- **Sheet:** bottom sheet with a drag handle below 768px, centred dialog from 768px, over a warm scrim. Slides or fades in over 240ms.
- **Menu:** anchored popover (24px radius, hairline, float shadow) on wide screens, a sheet on phones; 48px items.
- **Notice:** 14px-radius soft-state block with a matching icon and ink text.
- **Toast:** one at a time, bold message with Undo and dismiss; pauses while hovered or focused.
- **Skeleton:** deep cream shimmer in the shape of the content.
- **Icons:** Lucide, stroke 1.75, 20px in controls and 22px in navigation (14 to 16px inline with captions).

### Month Summary and Money Track (signature)
The month as a sentence in a card, with the amount set at Total size inside the line, followed by the comparison in soft ink. Below it a 14px round track: ink up to the usual amount, caramel for anything above, and a labelled "usual" tick. A caption legend states both figures in text, and the track has a full text alternative. On load or month change the fill grows from the left over 700ms and the tick fades in after; this is the one authored motion, and reduced motion turns it off.

### Date Column Row (signature)
A fixed-width column with a two-digit day in 800 Title over an uppercase weekday (month for later dates), then logo tile, name with owner chip or bucket dot, and the amount in 800 Lead at the right edge. The whole row opens the contract; hover fills deep cream.

## Do's and Don'ts

### Do:
- **Do** use semantic colour tokens so both themes work; check new screens in light and dark.
- **Do** keep coral for pressable things and input position.
- **Do** say what a number means in a plain sentence ("That's 77,00 € more than usual.").
- **Do** show whose cost it is with a bucket dot or chip, and give a name wherever more than one bucket is in view.
- **Do** pair every state colour with words or an icon.
- **Do** keep touch targets at least 44px and respect reduced motion.
- **Do** keep logo images on a white plate in both themes.

### Don't:
- **Don't** open a screen with a row of KPI tiles.
- **Don't** use cold greys or a pure white page background.
- **Don't** add playful or gamified elements such as streaks, badges for effort or celebratory animation.
- **Don't** use coral for chart bars, decoration or status.
- **Don't** use a bucket hue to mean success, warning or error.
- **Don't** nest a card inside a card.
- **Don't** set text smaller than 13px or lighter than muted ink.
