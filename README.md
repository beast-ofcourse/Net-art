# Net-art v0.0.1

Agent-native pixel art engine for extremely fast pixel art generation. One canonical canvas, one revision, three engine tools. A self-hosted webapp shows live agent work and lets a human edit manually. No cloud, no external service.

## Requirements

- Node.js >= 22
- Chromium for Playwright e2e (`npx playwright install chromium`)

## Build / run

```bash
npm install
npm run build

# self-hosted live webapp
node dist/cli/pixelart.js serve --project pixelart.json --port 4173 --host 127.0.0.1
# open http://127.0.0.1:4173
```

When `pixelart` is installed as a package, the binary is `pixelart`. All commands below use `node dist/cli/pixelart.js` from a repo checkout.

## Agent-native CLI

No TTY. No interactive prompts. JSON on stdout. `--json` is default. Input JSON from file or `-` stdin. Stable error shape `{ "ok": false, "error": { "code", "message", "field?" } }`. Exit codes: `0` ok, `1` validation, `2` revision conflict, `3` io, `4` not found/server.

### The 3 engine tools

#### 1. `write_pixels`

Create or overwrite the whole canvas in **one batch**.

```bash
node dist/cli/pixelart.js write_pixels \
  --project pixelart.json \
  --size 8 \
  --pixels pixels.json \
  [--palette palette.json] \
  [--name mushroom] \
  [--server http://127.0.0.1:4173]
```

`pixels.json`: flat row-major array length `size * size`. `size` = `8 | 16 | 32`.

```json
["#00000000", "#ff0000ff", "#00ff00ff", "..."]
```

Accepted color input: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `"transparent"`, `null`. Canonical output `#rrggbbaa` lowercase; transparent `#00000000`. `palette` optional; pixels are truth. If `palette` omitted, derived in first-appearance order. Order `(x,y) -> y*size+x`.

Output: `{ ok:true, revision, size, name, pixels, palette, updatedAt }`.

#### 2. `read_pixels`

```bash
node dist/cli/pixelart.js read_pixels --project pixelart.json
node dist/cli/pixelart.js read_pixels --server http://127.0.0.1:4173
```

Output canonical snapshot. No mutation.

#### 3. `edit_pixels`

Atomic ordered ops. Validate all; no partial mutation.

```bash
node dist/cli/pixelart.js edit_pixels \
  --project pixelart.json \
  --ops ops.json \
  [--base-revision 3] \
  [--server http://127.0.0.1:4173]
```

`ops.json`: `{ "ops": [...] }` or bare `[...]`; `base_revision` can be in file or `--base-revision`.

```json
{
  "base_revision": 3,
  "ops": [
    { "type": "set", "x": 3, "y": 3, "color": "#00ff00ff" },
    { "type": "rect", "x": 0, "y": 0, "w": 8, "h": 1, "color": "#ffffffff" },
    { "type": "fill", "x": 4, "y": 4, "color": "#ff0000ff" },
    { "type": "clear" }
  ]
}
```

- `set`: `x,y` in bounds; `color` `"transparent"`/`null` erases.
- `rect`: integer `x,y,w,h`; `w/h>=1`; clipped to canvas.
- `fill`: 4-neighbor flood fill same-color region.
- `clear`: all transparent; size retained.

Output adds `applied`, `changed_pixels: [{x,y,from,to}]`.

### Stdin

```bash
node dist/cli/pixelart.js write_pixels --project pixelart.json --size 8 --pixels - < pixels.json
```

### Server mode (single writer)

Pick one per project. Offline CLI edits file; `serve` owns writes when `--server` is used. Do not edit the file directly while server runs.

```bash
node dist/cli/pixelart.js serve --project pixelart.json --port 4173
node dist/cli/pixelart.js edit_pixels --server http://127.0.0.1:4173 --ops ops.json --base-revision 3
```

### PNG export (not a 4th engine tool)

```bash
node dist/cli/pixelart.js export --project pixelart.json --out art.png --scale 16
```

Integer `scale`; no anti-aliasing; transparency preserved. Browser UI also exports PNG. Server `GET /api/export.png?scale=16`.

## Concurrency

- Single canonical `ProjectState`; mutations serialized; atomic; no silent partial.
- `revision` starts `0`; increments only when canonical `size`, `pixels`, `palette`, `name` changes; no-op returns `revision` unchanged, `changed_pixels: []`.
- `edit_pixels.base_revision` optional. If present must equal current; mismatch -> `revision_conflict`, no mutation. If omitted last-write-wins.
- Human UI uses `edit_pixels` with `base_revision`; human edits increment `revision` like agent edits. No locks in v0.0.1.
- Retry: `read_pixels` -> recompute -> `edit_pixels { base_revision }`.

## Project file

Default `pixelart.json`. Atomic tmp+rename. Corrupt file rejected, not silently reset.

```json
{
  "version": 1,
  "name": "mushroom",
  "size": 8,
  "pixels": ["#00000000"],
  "palette": ["#00000000"],
  "revision": 1,
  "updatedAt": "2026-11-29T00:00:00.000Z"
}
```

`pixels` length `size*size`. `version=1`. No secrets.

## Webapp

`pixelart serve` serves UI + API + WebSocket. No framework; vanilla TS canvas. Local self-hosted.

- Live `WebSocket /ws`: `{type:"hello",...}`, `{type:"state",...}`; one broadcast per mutation.
- APIs: `GET /api/read_pixels`, `POST /api/write_pixels`, `POST /api/edit_pixels`, `GET /api/export.png`, `GET /api/health`.
- Human tools: paint, erase, eyedropper, flood fill, filled rect, clear, palette, current color, transparent, undo/redo, zoom +/-, grid, keyboard, new `8/16/32`, rename, PNG.
- Canvas `image-rendering:pixelated`; transparency checkerboard; `aria` + keyboard + focus; reduced motion. No layers/animation.
- Keyboard: `B` paint, `E` erase, `I` pick, `F` fill, `R` rect, `G` grid, `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+Y`, arrows + Enter/Space on canvas, `+`/`-` zoom.

## Design

Operate mode. "The Calm Instrument." `PRODUCT.md`, `DESIGN.md`, `.impeccable/design.json`, `.impeccable/surfaces/src-web-index-html.md`. Impeccable used; mechanical detector `impeccable detect --json` returns no findings. Screenshots `.impeccable/review/`. No generated raster assets. No icons/fonts external.

## Non-goals v0.0.1

No AI generation inside engine; no MCP; no cloud/auth; no multi-user CRDT; no layers/animation; no non-square; no `swap_color`/`shift`/`flip`/`rotate`; no `set_palette` tool; no engine-level undo; no `idempotency_key`; no GIF/sprite sheet; no `region` reads.

## Tests

```bash
npm run typecheck
npm run build
npm test          # build + vitest unit + CLI + server + Playwright e2e
npm run test:unit
npm run test:cli
npm run test:server
npm run test:e2e   # Playwright; uses built dist
npx playwright install chromium
```

E2E uses Playwright Chromium. Verifies live UI, agent batch, human read, undo/redo, tools, keyboard, new size, PNG download, CLI, server, conflict, persistence, corrupt-file safety. Screenshots `test-results/pixel-art-*.png`.
