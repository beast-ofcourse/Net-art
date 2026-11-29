---
name: Net-art
description: Calm graphite instrument for agent-driven pixel art with live human editing.
colors:
  graphite-bg: "#0e1014"
  panel: "#141821"
  panel-raised: "#181d27"
  hover: "#1f2531"
  ink: "#f3f6fb"
  muted: "#aab4c4"
  hairline: "#2a3240"
  hairline-strong: "#3a4556"
  accent: "#7dd3fc"
  accent-ink: "#061018"
  danger: "#fb7185"
  transparent-a: "#1a1d24"
  transparent-b: "#22262f"
  focus: "#7dd3fc"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.45
    letterSpacing: "-0.01em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
rounded:
  sm: "4px"
  md: "6px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  button-secondary:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  button-danger:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.danger}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  button-tool:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  input:
    backgroundColor: "{colors.graphite-bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 8px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "{spacing.3}"
  canvas:
    backgroundColor: "{colors.transparent-b}"
    textColor: "{colors.ink}"
    rounded: "0px"
    padding: "0px"
---

# Design System: Net-art

## Overview

**Creative North Star: "The Calm Instrument"**

Net-art is a dense operating surface for making pixel art quickly without losing control. Graphite surfaces, hairline seams, tabular state, and a single live accent keep attention on canonical pixels, revision, connection, and current tool. The world is technical but not theatrical; no hero, dashboard storytelling, glass, ornament, or icon costume.

The system is flat and measured. Depth comes from one-step surface contrast and borders; no shadow-heavy cards. Motion is limited to pressed feedback and a short revision outline; reduced motion disables it. Keyboard focus is always visible. Canvas pixels and transparency checkerboard are independent of chrome and never tinted.

**Key Characteristics:**
- Graphite working field with hairline panels
- One accent for active/selected/state; danger reserved for destructive actions
- Compact sans + monospaced tabular readouts
- Canvas dominant; tool rail + inspector + status seams
- No kicker, no nested cards, no glyph icons, no shadow stack
- Responsive collapse by priority; canvas first on narrow screens

## Colors

Quiet dark neutrals with one operational accent; canvas colors are user data, not brand tokens.

### Primary
- **Live accent** (`#7dd3fc`): active tool, selected palette, focus, revision pulse, connection/state emphasis.

### Neutral
- **Graphite bg** (`#0e1014`): app background and input background.
- **Panel** (`#141821`): appbar, toolrail, inspector, statusbar.
- **Panel raised** (`#181d27`): buttons, selects, raised hairline surfaces.
- **Hover** (`#1f2531`): button hover only.
- **Ink** (`#f3f6fb`): primary text.
- **Muted** (`#aab4c4`): labels, readouts, op log, secondary text.
- **Hairline** (`#2a3240`): panel seams, button borders, separators.
- **Hairline strong** (`#3a4556`): canvas border, scrollbar thumb, strong seam.
- **Transparent a/b** (`#1a1d24` / `#22262f`): canvas + swatch checkerboard.
- **Danger** (`#fb7185`): destructive action text/border only.

### Named Rules
**The Canonical Canvas Rule.** User pixel `#rrggbbaa` values render exactly; chrome colors never recolor canvas pixels.
**The One Accent Rule.** `#7dd3fc` is for active/focus/state, not decoration; danger `#fb7185` is only for destructive actions.
**The No-Shadow Rule.** Depth is tonal + hairline; no shadow cards. Revision pulse uses outline, not shadow.

## Typography

**Display Font:** system sans (`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`)
**Body Font:** same system sans
**Label/Mono Font:** `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for revision, size, cursor, readouts

**Character:** Compact operational type; no webfont dependency; precise alignment; clear hierarchy by size/weight, not decoration.

### Hierarchy
- **Display** (650, 15px, 1.45, -0.01em): app name `Net-art`.
- **Body** (400, 14px, 1.45): controls, status, inspector.
- **Title** (650, 12px, 1.45): section titles; uppercase not relied on for meaning.
- **Label** (400, 12px, 1.45): field labels, `field-label`.
- **Mono** (400, 12px/13px, 1.45, tabular-nums): `revision`, `size`, `cursor`, `zoom`, `#rrggbbaa`, saved state.

### Named Rules
**The Tabular Truth Rule.** Revision, coordinates, size, color values use monospaced `font-variant-numeric: tabular-nums`.
**The No-Glyph-Icon Rule.** Controls use words; no Unicode/emoji/icon-font stand-ins.

## Layout

App shell: fixed appbar, `grid-template-rows: auto 1fr auto`. Workspace `grid-template-columns: 132px minmax(0,1fr) 280px`, gap 12px, padding 12px; toolrail left, canvas center, inspector right. Toolrail width 112px at <=980px; inspector full-width below; at <=680px single column, canvas `order:-1`, toolrail 3 columns, inspector stacked. Panels are not nested cards. Spacing scale 4/8/12/16/24. Canvas `image-rendering:pixelated`, integer zoom, grid, checkerboard; stage scrolls. Appbar/status wrap. Body measure not issue for operate UI; controls compact.

### Named Rules
**The Canvas-First Rule.** Canvas gets the largest region; on mobile it moves first.
**The Priority-Collapse Rule.** Collapse inspector/toolrail before shrinking canvas; no horizontal page scroll.

## Elevation & Depth

No shadows. Depth = `--panel` vs `--panel-raised` + 1px hairlines + hover tonal shift. Buttons `:active` `translateY(1px)`. Focus outline 2px `#7dd3fc` offset 2. `revision-pulse` 220ms outline, disabled by reduced motion. Scrollbars/selection themed. No glass/blur (checkerboard is canvas transparency, not glass).

### Named Rules
**The Flat-By-Default Rule.** Surfaces flat at rest; no shadow except none. No one-sided accent bar.

## Shapes

Radius 6px buttons/panels/inputs/selects; 4px swatches; canvas 0; swatch inner 4px. 1px full borders; separators full-width `<hr>`; no one-sided border accent. Pixel rendering pixelated; no AA on canvas. No geometric masks/icons.

## Components

### Buttons
- **Shape:** radius 6px, min-height 34px, padding 7px 10px.
- **Secondary:** `panel-raised` bg, hairline border, ink; hover hairline-strong + hover bg; active translateY(1px); disabled 0.5.
- **Tool:** same as secondary, full width, `aria-pressed` active accent + accent-ink on `{colors.panel}`.
- **Danger:** panel-raised + danger text/border; deliberate separation in `danger-zone`.
- **Focus:** 2px `focus` outline offset 2. No shadow.

### Inputs / Fields
- Text `graphite-bg`, hairline, radius 6, padding 6px 8; width 14ch name. `type=color` 44x34. `<select>` same. `:focus-visible` outline. Labels `field-label`. Disabled reduced.

### Navigation
- Toolrail `<nav aria-label="Pixel tools">`, `<button>`; `aria-pressed`; keyboard B/E/I/F/R, Ctrl/Cmd+Z/Y, arrows on canvas, +/- zoom, G grid. Skip link. No kicker.

### Panel
- Not card scaffold; `panel`, 1px border, radius 6, padding 12; no nesting. Sections separated by full-width hairlines. No shadow.

### Canvas
- `<canvas>` 1px strong border, `image-rendering:pixelated`, `touch-action:none`, `tabindex=0`, `role=img`, `aria-label`. Grid, checkerboard, keyboard focus ring. `revision-pulse` outline.

### Swatch / Palette
- `role=list`/`listitem`, `aria-pressed`, `title`, checkerboard under `#rrggbbaa`, `:hover` accent; context menu remove. 8-col grid. Words for add/remove not glyphs.

### Signature Component: Revision Readout
- `#revision` mono tabular `aria-live=polite`; `revision-pulse` on change; `#op-status` `role=status`; `#connection`; `#op-log`. 

## Do's and Don'ts

### Do:
- **Do** keep canonical pixels independent; render `#rrggbbaa` exactly with `image-rendering:pixelated`.
- **Do** use hairlines + tonal steps, not shadows.
- **Do** preserve `aria-pressed`, `aria-live`, `role=status`, `aria-label`, `:focus-visible`, keyboard, reduced motion, selection/scrollbar theming.
- **Do** keep one accent; reserve danger; isolate clear.
- **Do** use real words for controls; no kicker/eyebrow, section numbers, hero, nested cards, glyph icons.
- **Do** collapse by priority on mobile; canvas first.

### Don't:
- **Don't** add shadow-heavy cards, glass/blur decoration, gradient text, hard offset shadows, one-sided accent bars.
- **Don't** canonize banned craft-floor devices.
- **Don't** recolor canvas pixels or transparency checkerboard with chrome.
- **Don't** add extra engine tools in UI; human edits use `edit_pixels`/`write_pixels`, undo local.
- **Don't** hide state; `revision`, `size`, `connection`, `saved`, errors recoverable.
