---
name: CarReviews
description: Restrained Nordic technical reference system for quote-verified automotive dossiers and side-by-side comparisons.
colors:
  primary: "#B45309"
  primary-hover: "#92400E"
  primary-soft: "#F4EAE0"
  paper-bg: "#F8F7F4"
  spine-bg: "#F1EFEA"
  rail-bg: "#F4F2ED"
  surface-white: "#FFFFFF"
  bar-charcoal: "#18191B"
  bar-input: "#26272B"
  bar-border: "#3A3C42"
  bar-ink: "#F8F7F4"
  bar-muted: "#B4B7BE"
  ink-primary: "#18191B"
  ink-secondary: "#34373D"
  ink-muted: "#595D64"
  rule-hairline: "#DFDCD3"
  rule-strong: "#18191B"
typography:
  display:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.08em"
  body:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.66
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.02em"
rounded:
  none: "0px"
  xs: "3px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "20px"
  lg: "28px"
  xl: "48px"
components:
  button-compare:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-white}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "5px 12px"
  button-compare-hover:
    backgroundColor: "{colors.primary-hover}"
  button-pin:
    backgroundColor: "{colors.paper-bg}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "6px 11px"
  button-pin-active:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.paper-bg}"
  input-search:
    backgroundColor: "{colors.bar-input}"
    textColor: "{colors.bar-ink}"
    rounded: "{rounded.xs}"
    padding: "7px 36px"
  chip-citation:
    backgroundColor: "{colors.spine-bg}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "1px 5px"
---

# Design System: CarReviews

## Overview

**Creative North Star: "The Graphite & Amber Test Monograph"**

CarReviews is a calm, quote-verified automotive reading system built for car buyers comparing real-world road tests across international publications. It pairs a disciplined matte charcoal navigation bar with warm uncoated-paper reading surfaces and stone side rails, reserving a single muted amber accent strictly for active reading depth, manufacturer-claim ticks, and the primary comparison action.

The system refuses glossy dealership photography, five-star marketing widgets, and multi-colored dashboard badges. Hierarchy comes from sharp 1px structural rules, deliberate whitespace, and clear typographic contrast between grotesque headings, a comfortable reading column, and tabular monospace data.

**Key Characteristics:**
- Warm paper ground framed by tonal stone rails and a matte charcoal top bar
- Single muted amber accent used sparingly so active depth, claims, and compare CTAs stand out immediately
- Strict visual separation between solid-ink publication-measured tests and amber-tick manufacturer claims
- Square-edged architectural containers with 1px structural rules rather than soft elevated cards

## Colors

A restrained neutral palette grounded in warm paper and matte charcoal, punctuated by one disciplined muted amber accent.

### Primary
- **Muted Signal Amber** (`#B45309`): Reserved exclusively for the active reading-depth indicator, manufacturer-claim scale ticks, negative sentiment flags, and the Compare CTA. Hover deepens to **Burnt Amber** (`#92400E`); subtle selection highlights use **Warm Amber Wash** (`#F4EAE0`).

### Neutral
- **Warm Paper** (`#F8F7F4`): Primary reading column background, tuned for glare-free extended reading.
- **Stone Spine** (`#F1EFEA`): Left depth-and-topic navigation rail and subtle tag surfaces.
- **Linen Rail** (`#F4F2ED`): Right calibrated measurement ledger rail.
- **Pure White** (`#FFFFFF`): Clean surface for search dropdowns, finding rows, and side-by-side comparison columns.
- **Matte Charcoal** (`#18191B`): Sticky top bar background, primary display/body ink, solid measured-test bars, and strong structural rules.
- **Graphite Ink** (`#34373D`) & **Slate Muted** (`#595D64`): Secondary copy, metadata strips, and provenance notes (maintaining ≥4.5:1 contrast against warm paper and stone rails).
- **Warm Hairline** (`#DFDCD3`): 1px dividers separating rows, rails, and comparison bands.

### Named Rules
**The One-Accent Restraint Rule.** Muted Signal Amber carries active position, manufacturer-claim markers, and the primary Compare action; never introduce competing secondary hues into badges or charts.

**The Measured-vs-Claimed Visual Rule.** Publication-measured test figures always render as solid Matte Charcoal bars; manufacturer WLTP/spec claims always render as vertical Muted Signal Amber hairline ticks in a separate section.

## Typography

**Display Font:** Archivo (with system-ui sans fallback)
**Body Font:** Source Sans 3 (with system-ui sans fallback)
**Data & Citation Font:** JetBrains Mono (with ui-monospace fallback)

**Character:** Compact, authoritative European grotesque headings paired with an open, fatigue-free humanist reading column and crisp tabular monospace strictly for citations, measurements, and provenance metadata.

### Hierarchy
- **Display** (700, `clamp(2rem, 3.2vw, 2.75rem)`, line-height 1.06, tracking `-0.025em`): Model titles and page headings; balanced wrapping.
- **Headline** (700, `0.8125rem`, line-height 1.2, tracking `0.08em`, uppercase): Section bars (`Short Synthesis`, `Measured vs. Claimed`, `Verified Strengths`).
- **Body** (400, `1.0625rem` / 17px, line-height 1.66): Cited consensus summaries constrained to a `66ch` measure.
- **Label / Data** (400–500, `0.6875rem–0.875rem`, `tabular-nums`): `[rN]` citation chips, measurement values, market tags, and LLM/run provenance lines.

### Named Rules
**The Data-Only Mono Rule.** JetBrains Mono is reserved for citations (`[rN]`), numerical measurements, market codes, and provenance metadata—never for running prose or primary titles.

## Layout

Desktop dossiers use a three-column architectural grid beneath a sticky `56px` charcoal top bar: a `240px` left depth/market/topic spine, a fluid center reading column capped at `820px` (`66ch` prose measure) with `34px 48px 64px` padding, and a `390px` right calibrated measurement rail.

At `≤1120px`, the right measurement rail wraps beneath the two-column dossier. At `≤760px`, the layout collapses to a single column with the reading column ordered first (`order: -1`) so the model title and active consensus summary remain immediately visible in the first viewport above the depth controls and measurement rail. Side-by-side comparisons center within a `1320px` max-width container using CSS grid columns (`--cols`).

## Elevation & Depth

Flat by default. Hierarchy relies on tonal ground shifts (`#F8F7F4` paper vs. `#F1EFEA` / `#F4F2ED` side rails) and crisp 1px borders (`#DFDCD3` and `#18191B`) rather than drop shadows.

### Shadow Vocabulary
- **Search Dropdown Overlay** (`box-shadow: 0 12px 28px rgba(24, 25, 27, 0.16)`): Used only on floating search results over content.

### Named Rules
**The Tonal Separation Rule.** Columns and sections separate via paper-to-stone tonal shifts and 1px hairlines; shadows appear only on transient floating overlays.

## Shapes

Square-edged architectural geometry (`0px` radius) across dossier panels, structural rails, topic lists, citation chips, and comparison tables. Subtle `3px` corners appear only on interactive top-bar chrome (search input, pinned model chips, and the Compare CTA). Browser defaults are themed to match: warm amber text selection (`#F4EAE0`), amber text caret, `2px` amber `:focus-visible` outline, and custom stone-toned scrollbars.

## Components

Tactile, restrained controls that prioritize instant comprehension over decorative flourish.

### Buttons
- **Shape:** Subtle `3px` radius for the top-bar Compare CTA; sharp `0px` corners for in-page dossier actions (`Pin to Compare`, depth/market toggles).
- **Primary (Compare CTA):** Muted Signal Amber (`#B45309`) with white monospace label, `5px 12px` padding, deepening to `#92400E` on hover.
- **Secondary (Pin to Compare):** Transparent ground with `1px solid #C8C4B8` border, switching to solid Matte Charcoal (`#18191B`) with a checkmark SVG when pinned.

### Chips & Citations
- **Citation Chip (`[rN]`):** Inline superscript button on stone tint (`#EAE7DF`) turning solid Muted Signal Amber with white text on hover or when actively inspected.
- **Pinned Model Chip:** Dark charcoal pill (`#26272B`) with `#3A3C42` border in the sticky top bar, paired with a quick remove button.

### Inputs
- **Top-Bar Search:** `#26272B` fill, `1px solid #3A3C42` stroke, `3px` radius, leading SVG magnifier, and `/` keyboard shortcut badge.

### Navigation
- **Reading Depth Spine:** Vertical list anchored by a `2px` stone rail; the active depth shifts to a `2px` Muted Signal Amber left indicator on warm paper ground, triggering a subtle `220ms` upward reveal (`depth-reveal`, disabled under `prefers-reduced-motion`).

### Signature Components
- **Calibrated Measured-vs-Claimed Scale:** A `5px` horizontal track displaying measured figures as solid Matte Charcoal bars and manufacturer claims as vertical Muted Signal Amber ticks, paired with test conditions and `[rN]` links.
- **Sticky Citation Inspector:** A `1px`-bordered paper box in the right rail that updates live when any `[rN]` marker is clicked, showing publication, market, variant trim, verbatim verified quote, and an outbound link to the original test.

## Do's and Don'ts

### Do:
- **Do** keep manufacturer claims (`is_manufacturer_claim=true`) visually and structurally separated from publication-measured tests at all times.
- **Do** render every `[rN]` marker as an interactive button linked to its verified verbatim quote and original publication URL.
- **Do** preserve the `66ch` reading measure and warm paper ground (`#F8F7F4`) across all reading surfaces.
- **Do** use consistent `1.5–2px` stroke inline SVGs for UI icons.

### Don't:
- **Don't** add kickers or eyebrows above headings—let the model title and section headings carry their own weight.
- **Don't** introduce extra accent colors beyond Muted Signal Amber (`#B45309`).
- **Don't** place one-sided accent bars on rounded containers, or use hard offset shadows, gradient text, or glassmorphism.
- **Don't** display unverified findings in consensus summaries or publish full article text instead of short credited quotes and links.
