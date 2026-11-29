---
name: Net-art
description: Use the Net-art pixel-art CLI or live server to generate, inspect, atomically edit, and export canonical 8x8, 16x16, or 32x32 pixel art. Produce high-quality pixel art with clear silhouettes, limited coherent palettes, intentional shading, and readback verification.
---

# Net-art for AI agents

Use this skill when driving Net-art, producing or fixing pixel art, or verifying agent-visible canvas state. Net-art has exactly three engine tools: `write_pixels`, `read_pixels`, `edit_pixels`. PNG export is separate, not a fourth engine tool. No MCP, layers, animation, non-square canvases, cloud service, or hidden state.

## Interface

From a Net-art repo checkout, run `npm install`, `npm run build`, then `node dist/cli/pixelart.js ...`. From an installed package, use `pixelart ...`. CLI output is JSON on stdout; do not require a TTY. Stable errors are `{ "ok": false, "error": { "code", "message", "field?" } }`. Exit codes: `0` success, `1` validation, `2` revision conflict, `3` IO, `4` not found/server. JSON input can be a file path or `-` for stdin.

Default project is `pixelart.json`. `write_pixels`, `read_pixels`, and `edit_pixels` accept `--project <path>`. Agent shells and humans share the same canonical state. Offline mode edits the file; `pixelart serve --project pixelart.json --port 4173` starts one local writer. With `--server http://127.0.0.1:4173`, send commands through that server. Pick one writer per project; do not edit the file directly while serving.

## Canonical state

- `size` is exactly `8`, `16`, or `32`; canvas is square.
- `pixels` is a flat row-major array length `size * size`; `(x,y) -> y*size + x`.
- Colors output as lowercase `#rrggbbaa`; transparent is `#00000000`.
- Accepted input colors include `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `"transparent"`, and `null`; canonical output is always `#rrggbbaa`.
- `name` is optional display name. `palette` is optional; pixels are truth. If `palette` is omitted, it is derived in first-appearance order. `revision` starts at `0`; increments only on canonical change; no-op writes/edits do not bump it; callers cannot set or reset `revision`.
- Successful reads return `ok`, `revision`, `size`, `name`, `pixels`, `palette`, `updatedAt`. `edit_pixels` also returns `applied` and `changed_pixels: [{x,y,from,to}]`.

## `write_pixels`

Create or overwrite the whole canvas in one batch. Never emit individual per-pixel writes. Supply every pixel; no partial update. Full batch is required before reading back.

```bash
pixelart write_pixels \
  --project pixelart.json \
  --size 8 \
  --pixels pixels.json \
  [--palette palette.json] \
  [--name sprite] \
  [--server http://127.0.0.1:4173]
```

`pixels.json` is `["#00000000", "#ff0000ff", ...]` length `size*size`. `pixels` may be `-` for stdin. Output includes canonical snapshot. `write_pixels` can overwrite `size` only with a complete matching `pixels` array.

## `read_pixels`

```bash
pixelart read_pixels --project pixelart.json
pixelart read_pixels --server http://127.0.0.1:4173
```

No mutation. Use `revision` before `edit_pixels`. Verify `ok`, `size`, full `pixels`, `palette`, and canonical colors; do not assume generation succeeded.

## `edit_pixels`

Atomic ordered edit; validate all; no partial mutation. Prefer targeted edits for mistakes instead of rewriting the whole canvas.

```bash
pixelart edit_pixels \
  --project pixelart.json \
  --ops ops.json \
  [--base-revision 3] \
  [--server http://127.0.0.1:4173]
```

`ops.json` is `{ "base_revision": 3, "ops": [...] }` or a bare array. `base_revision` may be in file or `--base-revision`. If present it must equal current `revision`; mismatch returns `revision_conflict`, exit `2`, no mutation. If omitted, last-write-wins. Retry safe pattern: `read_pixels` -> recompute -> `edit_pixels` with `base_revision`.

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

- `set`: integer in-bounds `x,y`; `color` `"transparent"`/`null` erases.
- `rect`: integer `x,y,w,h`, `w>=1`, `h>=1`; clipped to canvas; filled `color`.
- `fill`: 4-neighbor flood fill same-color region from `x,y`.
- `clear`: all transparent; size retained.
Ops are ordered; invalid op rejects entire edit. No extra ops. Human UI edits use `edit_pixels` with `base_revision`; undo/redo are local UI, not engine tools.

## PNG export

PNG is not a fourth tool. `pixelart export --project pixelart.json --out art.png --scale 16`. `scale` is positive integer; no anti-aliasing; transparency preserved; output size `size*scale`. Server `GET /api/export.png?scale=16`. Web UI exports PNG. Verify signature/dimensions if needed; do not claim visual inspection without seeing pixels.

## Live server / web UI

`pixelart serve --project pixelart.json --port 4173 --host 127.0.0.1`. APIs: `GET /api/read_pixels`, `POST /api/write_pixels`, `POST /api/edit_pixels`, `GET /api/export.png`, `GET /api/health`. WebSocket `/ws` sends `{type:"hello",...}` then `{type:"state",...}`; one broadcast per mutation. Web UI is vanilla canvas; no extra engine tools.

## Agent workflow for high-quality pixel art

1. **Brief.** Choose `size` `8|16|32`, square sprite/icon/tile/scene, subject, viewpoint, pose, background transparent vs filled, light direction, outline policy, symmetry, palette size, target scale, PNG output. Ask only if ambiguity changes work; otherwise choose sensible defaults. `8x8` = tiny symbol; `16x16` = readable sprite; `32x32` = detailed sprite with restraint.
2. **Plan silhouette first.** Ensure readable silhouette at `1x`; no noisy stray pixels; cluster shapes; align intentionally; use symmetry where it serves subject; keep simple negative space. Do not anti-alias canvas pixels. Canvas `image-rendering:pixelated`.
3. **Plan palette.** Limited coherent palette. `8x8` usually 2-4 colors; `16x16` 4-8; `32x32` still limited. Pick transparent `#00000000`, outline, base, shadow, highlight, one accent. Use harmonious ramps; shadows cooler/darker, highlights warmer/lighter as appropriate; avoid pure black/white unless intentional. `palette` optional but no unlisted accidental colors. Keep transparency separate from dark outline.
4. **Draw in one full `write_pixels`.** Produce complete row-major `size*size` canonical `#rrggbbaa`. No per-pixel calls. Simple art may have few colors; do not fill every pixel accidentally. Use `#00000000` for transparent. 
5. **Construct deliberately.** Use `fill` for contiguous regions, `rect` for clean spans, `set` for details. No random dithering on `8x8`; use sparse intentional dithering on `16/32` only. Keep outlines consistent; avoid isolated shading; shade clusters; no AA; no half-alpha unless purposeful; preserve canonical color independence from chrome.
6. **Read back.** `read_pixels`; verify `ok`, `size`, length, canonical lowercase colors, no unintended palette drift, `revision`, changed pixels. Compare to intended composition. 
7. **Fix mistakes atomically.** `edit_pixels` targeted `set`/`rect`/`fill`/`clear`, with `base_revision` from read. Do not claim success before readback. On `revision_conflict`, re-read and recompute. On validation, no partial mutation. 
8. **Verify output.** Re-read final state; export PNG integer scale; check PNG signature/dimensions `size*scale`; no AA; transparency. Report what was generated/checked, not visual claims without evidence. 
9. **Persist safely.** Project JSON atomic; corrupt project rejected, not silently reset. No secrets in project. 

## Non-goals

No AI generation inside Net-art; no MCP; no auth/cloud; no multi-user CRDT; no layers/animation; no non-square; no `swap_color`, `shift`, `flip`, `rotate`, `set_palette`; no engine undo; no `idempotency_key`; no GIF/sprite sheet; no `region` reads. 

## Minimal reliable pattern

```bash
# 1. full batch
pixelart write_pixels --project pixelart.json --size 8 --pixels pixels.json --name sprite
# 2. read
pixelart read_pixels --project pixelart.json
# 3. targeted atomic fix with current revision
pixelart edit_pixels --project pixelart.json --ops ops.json --base-revision 1
# 4. verify
pixelart read_pixels --project pixelart.json
pixelart export --project pixelart.json --out sprite.png --scale 16
```
