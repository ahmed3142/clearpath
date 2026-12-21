---
name: ClearPath
description: Invoice in, Bill of Entry out. A declaration co-pilot that looks like the customs form it fills.
colors:
  form: "#2a3ca0"
  form-ink: "#1f2d82"
  form-tint: "#edeff8"
  stamp: "#bf3320"
  stamp-tint: "#fbeeeb"
  carbon: "#d6961c"
  carbon-ink: "#764800"
  carbon-tint: "#faf3e3"
  paper: "#f5f5f3"
  card: "#ffffff"
  raised: "#ececea"
  ink: "#141519"
  ink-2: "#484a52"
  ink-3: "#666870"
  rule: "rgb(23 32 51 / 0.1)"
  rule-strong: "rgb(23 32 51 / 0.2)"
typography:
  display:
    fontFamily: "Anek Latin, Anek Bangla, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(40px, 6vw, 56px)"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 120"
  headline:
    fontFamily: "Anek Latin, Anek Bangla, ui-sans-serif, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 116"
  title:
    fontFamily: "Anek Latin, Anek Bangla, ui-sans-serif, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 118"
  body:
    fontFamily: "Anek Latin, Anek Bangla, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum' 1"
  label:
    fontFamily: "Anek Latin, Anek Bangla, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum' 1"
rounded:
  cell: "2px"
  control: "8px"
  card: "12px"
  panel: "16px"
spacing:
  gutter-sm: "20px"
  gutter-md: "32px"
  gutter-lg: "48px"
  container: "1376px"
  header: "56px"
components:
  button-primary:
    backgroundColor: "{colors.form}"
    textColor: "{colors.card}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.form-ink}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-secondary-hover:
    textColor: "{colors.form-ink}"
  button-quiet:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-quiet-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  sad-cell:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.cell}"
    padding: "8px 12px 10px"
  sad-cell-stamped:
    backgroundColor: "{colors.form-tint}"
  sad-cell-blocked:
    backgroundColor: "{colors.stamp-tint}"
  box-tag:
    backgroundColor: "{colors.card}"
    textColor: "{colors.form-ink}"
    rounded: "{rounded.cell}"
    padding: "0 4px"
    height: "18px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "16px"
  panel:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.panel}"
    padding: "24px"
  note-confirm:
    backgroundColor: "{colors.carbon-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px 16px"
  nav-link:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  nav-link-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
---

# Design System: ClearPath

## Overview

**Creative North Star: "The Customs Form"**

ClearPath does not describe a declaration; it is one. Every value that will land in the Bill of Entry wears its SAD box number, sits in a square-cornered numbered cell, and is ruled off with blue-ink hairlines on graphite paper. The interface around the form (buttons, cards, the step bar, the app panel) is softly rounded, so the eye can always tell the paper form apart from the tool that fills it.

The palette is a customs desk: black type on graphite paper, the officer's blue ballpoint, one red rubber stamp, one amber carbon copy. Main buttons are ink, so the blue stays rare: it marks what is selected, done or settled. Colour is semantic before it is decorative; red means a shipment will stall, amber means a human must confirm, blue means the box is settled. Density is desk-grade (36px controls from `sm` up, 44px tap targets on phones), with tabular figures on every number because the product is mostly numbers.

Depth is flat. Bands of the landing page are separated by full-width form rules, not by alternating backgrounds or floating cards. Motion is short and settling: a value arrives in its box, a stamp lands, nothing bounces. Moving to a later step slides the step in from the right (28px, 360ms, `ease-form`), an earlier step from the left, other routes fade and rise 8px; the header stays put and the current-step underline glides to the new step (React `<ViewTransition>`, `components/motion/PageTransition.tsx`).

**Key Characteristics:**
- Square form cells (2px) against softly rounded controls (8px), cards (12px) and panels (16px).
- SAD box tags on every value bound for the declaration, and nowhere else.
- Rubber-stamp marks (2px border, rotated -3deg) for confirmed and blocked states.
- Wide Anek (width 112-120%) at weight 500 for display; size carries hierarchy, not weight.
- Tabular figures everywhere; Anek Bangla for every Bangla label, set with `lang="bn"`.
- Bangla second labels carry the `bn` class and are off by default; the বাংলা switch in the app header shows them (saved per device). Inline Bangla that is content, not a gloss, keeps `lang="bn"` without `bn`.
- Flat surfaces, hairline rules, no gradients, no glows.

## Colors

Three hues, each with one job, on a graphite paper-and-ink neutral base.

### Primary
- **Ballpoint Blue** (form): the officer's pen. Box tags, focus rings, accent and caret colour, the "Confirmed" stamp, done step markers, selection highlight.
- **Deep Ballpoint** (form-ink): the text colour of box numbers and blue-on-tint text.
- **Form Wash** (form-tint): the fill of a stamped (confirmed) SAD cell and the text-selection background.

### Secondary
- **Stamp Red** (stamp): only for a shipment-stalling block, such as a missing BSW permit. Its border and text form the "Missing" stamp.
- **Stamp Wash** (stamp-tint): the fill of a blocked SAD cell.

### Tertiary
- **Carbon Amber** (carbon): only for "needs your confirmation". Used at 40% as a border on confirmation notes, never as text.
- **Carbon Ink** (carbon-ink): readable amber-family text inside confirmation notes.
- **Carbon Wash** (carbon-tint): the fill of confirmation notes ("Codes waiting", VAT warnings).

### Neutral
- **Cool Form Paper** (paper): the page ground and sticky header background.
- **Clean Sheet** (card): cells, cards, the app panel, secondary buttons.
- **Raised Paper** (raised): hover fill for quiet controls, plain-language notes, the document viewer well.
- **Ink Navy** (ink): headings, values, primary text.
- **Ink Navy Secondary** (ink-2): leads, labels, Bangla glosses, inactive navigation.
- **Ink Navy Tertiary** (ink-3): least-important metadata.
- **Hairline Rule** (rule) and **Strong Rule** (rule-strong): borders, dividers, section rules, the dashed line in an unfilled cell.

### Named Rules
**The One Stamp Rule.** Stamp red marks a shipment-stalling block, one at a time. It is never used for emphasis, for errors in general, or for decoration.

**The Carbon Means Confirm Rule.** Amber appears only where a human must confirm something. If nothing waits on the user, there is no amber on screen.

**The No Blend Rule.** No gradients between hues and no glows. Every surface is one flat colour.

## Typography

**Display Font:** Anek Latin (with Anek Bangla, ui-sans-serif, system-ui)
**Body Font:** Anek Latin (with Anek Bangla)
**Bangla:** Anek Bangla (with Anek Latin), applied to anything with `lang="bn"`

**Character:** A single variable family with a width axis. Headings are stretched wide at a steady weight of 500, like stencilled form headings. Body text sits at normal width. The matching Bangla cut lets English and Bangla labels sit side by side in one cell.

### Hierarchy
- **Display** (500, 40px to 56px, 1.02, width 120%): the landing hero headline only.
- **Headline** (500, 28px to 40px, 1.12, width 116%): landing section headings, at most 64ch wide. Large figures in the clearance timeline (32px to 44px, line-height 1) use the same setting.
- **Title** (500, 28px to 32px, 1.08, width 118%, the `display` utility): app step titles such as "Demo declaration". The `display-soft` utility (width 112%, 1.15) sets stamps and smaller wide labels.
- **Body** (400, 14px to 18px, 1.5): app copy at 14px, landing leads at 16px to 18px, kept to 44ch to 64ch.
- **Label** (400 or 500, 11px to 12px): cell labels, Bangla glosses and box tags (11px, 500). Sentence case, never uppercase-tracked.

### Named Rules
**The Width Not Weight Rule.** Hierarchy comes from size and font width (112% to 120%). Weight stays at 500 for headings and 400 for text; nothing goes heavier except the stamp mark (600).

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on the body and inherited everywhere. HS codes, duty amounts and box numbers line up in columns.

## Layout

The landing uses a single container (max 1376px, with 20px, 32px and 48px gutters at mobile, `md` and `lg`). At `lg` it becomes a 12-column grid: the hero puts copy in five columns and the live form excerpt in seven. Each section opens with a full-width form rule and 64px to 80px of space above it, so the page reads as bands of one form. Section headings sit 40px to 48px above their content.

The app is wider (max 1600px). Below a 56px sticky header there is a step bar, a central rounded panel that holds each step, and a declaration rail that fills as the steps complete. The step bar scrolls sideways on narrow screens and becomes a vertical list at `xl`. On small screens the rail moves into a drawer. Anchor jumps clear the header and the pinned bars (`scroll-padding` of 72px at the top and 88px at the bottom).

For print, only the SAD form is printed, on A4 portrait with 10mm margins. Bands and item blocks are not split across pages.

## Elevation & Depth

The system is flat. Depth comes from tonal steps (paper, then raised, then card) and hairline rules, not shadows. The sticky app header is paper at 95% with a light backdrop blur, separated by a bottom rule.

### Shadow Vocabulary
- **Paper sheet** (`box-shadow: 0 1px 2px rgb(23 32 51 / 0.06), 0 10px 28px -12px rgb(23 32 51 / 0.22)`): only on a rendered source document (the sample invoice), so it reads as a sheet of paper lying on the desk.
- **Tooltip** (`box-shadow: 0 2px 8px rgb(23 32 51 / 0.12)`): only on floating chart tooltips.

### Named Rules
**The Flat Desk Rule.** Cards, cells, panels and buttons have no shadow. A shadow means a physical sheet of paper or a floating tooltip, nothing else.

## Shapes

Corners show what an element is. Form material is square: SAD cells and box tags use a 2px radius. Tools are soft: controls 8px, cards 12px, the app panel and the queue table 16px. Step markers are full circles so they never read as box tags. Stamps use a 4px radius, a 2px border and a -3deg tilt. Borders are 1px hairlines in `rule` or `rule-strong`. State shows as a whole-cell tint plus a coloured border at 40% to 50%, never as a coloured stripe down one side.

## Components

### Buttons
Desk-grade and plain.
- **Shape:** gently rounded (8px).
- **Primary:** ink fill, white 500-weight text. 44px tall on phones, 36px from `sm` up, 14px horizontal padding. The large size is 48px tall with 20px padding.
- **Hover / Focus / Press:** primary lightens to ink at 85%. Secondary gets a blue border (form at 50%) and form-ink text. The colour transition is 150ms on `ease-form`; a press scales to 0.98. Focus is a 2px blue outline offset by 2px.
- **Secondary:** a white sheet with a strong rule border and ink text.
- **Quiet:** no fill; ink-2 text; on hover, a raised fill and ink text.
- **Icons:** Lucide line icons at 16px with a 1.5 stroke.

### Cards / Containers
- **Corner Style:** 12px for cards, 16px for the app panel and queue table.
- **Background:** card white with a hairline border. Plain-language notes use raised at 60% with no border. Confirmation notes are white with a strong rule border and an amber icon; small "Needs your confirmation" tags keep the carbon-tint fill.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Internal Padding:** 16px for cards, 12px by 16px for notes, 16px to 24px for the panel.

### Navigation
- **Landing:** a sticky 56px paper bar with a bottom rule. Links are ink-2, 14px, weight 500, on 36px rounded hit areas, with a raised fill and ink text on hover. On mobile, a 44px menu toggle opens a full-width list of 44px rows. Escape closes it.
- **App step bar:** each step is a rounded 8px row (44px tall, 36px at `xl`). The current step gets a white fill and a strong rule border. Each step has a round 24px marker: ink when current, ballpoint blue with a check when done, raised when pending. Bangla step names appear at `xl`.

### SAD Cell (signature)
One numbered box of the Bill of Entry. Square (2px), white, hairline border, padded 8px by 12px. The header holds the box tag, the English label and an optional Bangla label (12px, ink-2). An empty cell shows a dashed rule-strong baseline. A filled value (14px, weight 500) arrives with the `box-in` animation (320ms, fade plus 4px rise, `ease-form`). A stamped cell turns form-tint with a "Confirmed" stamp. A blocked cell turns stamp-tint with a "Missing" stamp.

### Box Tag (signature)
The SAD box number: an 18px-tall square chip with a form border at 45%, form-ink 11px tabular number, and an optional Bangla name. It appears on every value bound for the declaration, and nowhere else.

### Stamp (signature)
A rubber-stamp mark: 2px border and text in ballpoint blue (confirmed or ready) or stamp red (blocking), weight 600, width 112%, rotated -3deg. Comes in small (inside a cell), medium, and large (the "Ready to file" mark).

### Sample Note
"Round 1 prototype · sample data" in 12px ink-2 plain text, not a badge. Every app screen carries it.

## Do's and Don'ts

### Do:
- **Do** put a box tag on every value that will land in the Bill of Entry, and keep box tags off everything else.
- **Do** keep form material square (2px) and UI chrome soft (8px, 12px, 16px).
- **Do** show state as a whole-cell tint, a 40% to 50% border and a rubber stamp.
- **Do** set headings in wide Anek at weight 500 (width 112% to 120%) and let size carry the hierarchy.
- **Do** separate landing sections with a full-width hairline form rule.
- **Do** mark Bangla text with `lang="bn"` so it renders in Anek Bangla.
- **Do** keep motion at 150ms for state changes and 320ms for a value arriving, on `cubic-bezier(0.22, 1, 0.36, 1)`, and show end states under reduced motion.

### Don't:
- **Don't** use stamp red for anything except a shipment-stalling block, and show only one at a time.
- **Don't** use carbon amber except where something waits for the user's confirmation.
- **Don't** add hues beyond blue, red, amber and the graphite neutrals, and never blend hues in a gradient or add a glow.
- **Don't** put a shadow on cards, cells, panels or buttons.
- **Don't** mark state with a coloured stripe down one side of a cell or card.
- **Don't** use square step markers or square badges outside the form, because they read as SAD box tags.
- **Don't** set labels in uppercase with wide tracking.
