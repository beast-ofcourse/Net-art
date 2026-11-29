---
version: 1
slug: "src-web-index-html"
primary_target: "src/web/index.html"
related_targets: []
---

Scope and visitor mode: Operate; self-hosted pixel editor for an AI agent + human on one canonical canvas. Primary task: agent writes/reads/edits pixels; human watches live and manually paints/corrects; output inspectable PNG. Constraints: local, no cloud/auth; 8/16/32; 3 engine tools; no layers/animation; accessible keyboard + visible focus + reduced motion; nothing existing to preserve. Success: task + states findable; canvas accurate; no hype.

## Direction contract

THESIS: A calm precision instrument, not a decorative app. A graphite working field with hairline seams and measured spacing; the only saturated color is state accent; canvas pixels are never tinted by chrome. Refuses the hero/dashboard/card template and "cool AI tool" costume.

OWN-WORLD: Graphite neutrals, hairline seams, one-step elevation, no shadow-heavy cards; compact system sans + monospaced tabular figures; dense-but-scannable panels; one accent for active/selected/state; destructive actions isolated; panel collapse by priority. Canvas transparency checkerboard independent. Signature move: revision pulse on canvas + atomic op flash in inspector, not decoration.

STORY: User sees what agent is doing live; reads `revision`, size, tool state; can paint/erase/pick/fill/rect/clear, undo/redo, palette, zoom/grid, new 8/16/32, export PNG; errors name problem + recovery; agent edits don't steal manual state silently.

FIRST VIEWPORT: Top compact bar (name, size, revision, connection, new/export); left tool rail; center canvas large with grid + checkerboard; right inspector (current color, palette, op log); bottom status (coordinate, revision, saved). Primary action paint; canvas dominates; no hero; mobile collapses panels to stack with canvas first. Signature revision pulse on canvas.

FORM: Grounded Operate direction 3 of 7 (dark-first working surface, graphite + hairline + syntax-derived accent + focus-gated destructive + panel collapse), adapted to pixel editing; seed:e4d90652ee21b2ed. Challenger verdicts: orienteering=competitive (kept clear state/legend discipline), ticket=declined, dark-first=assigned, manual=declined, streaming=declined, datamatics=competitive (kept high-contrast discipline; not pure B/W canvas), + one grounded pixel-editor standard candidate not assigned (familiar layout risk) not chosen. Not comp-led; code-led.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
