# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated. v0.0.1 uses plain self-hosted TypeScript + Node + static vanilla canvas UI; no external service. (Inferred from brief; user said "everything according to you.")

## Users

Primary users are AI agents driving pixel art generation through a CLI, and humans watching live and manually editing pixels in a self-hosted local webapp. Inferred from explicit brief.

## Product Purpose

Agent-native pixel art engine for extremely fast generation. Agent passes pixel colors in one batch, reads back canonical pixels, edits mistakes atomically. Human sees live agent work and can edit manually. Success = correct 8×8/16×16/32×32 art, fast, self-hosted, tested.

## Positioning

One shared canonical canvas + revision; 3 engine tools (`write_pixels`, `read_pixels`, `edit_pixels`); agent CLI + live web UI + human editing over same state. Not a general image editor; not cloud; not AI generation inside engine. Inferred.

## Operating Context

Local self-hosted `pixelart serve`; agent shells out to CLI JSON; human opens localhost; no cloud/auth; project persisted as JSON; PNG export. v0.0.1.

## Capabilities and Constraints

- Canvas: square 8 | 16 | 32.
- Colors canonical `#rrggbbaa`; transparent supported.
- Flat row-major pixels length size*size.
- 3 engine tools exactly; CLI JSON; no TTY; no MCP v0.0.1.
- Atomic ops; optional `base_revision`; last-write-wins fallback; no locks.
- JSON project file; atomic write; PNG export.
- Human UI tools: paint, erase, eyedropper, flood fill, rect, clear, palette, undo/redo, zoom/grid, transparency, new canvas, PNG.
- No layers/animation/non-square/multi-user CRDT/remote auth.

## Brand Commitments

Name "Net-art" / CLI `pixelart`. No existing assets/logo. Voice: precise, operational, no hype. No external brand references. Inferred.

## Evidence on Hand

User's explicit plan in conversation. No screenshots, tests, customers, benchmarks, or production claims. Synthetic example pixels may be used in tests; not real user art. (Assumption.)

## Product Principles

- Canonical truth over convenience; one state, one revision.
- Agent speed through one batch, no per-pixel round trips, no hidden state.
- Atomic correctness; reject invalid without partial mutation.
- Same engine for agent + human; live sync; revision conflict, no silent overwrite.
- Local, lean, self-hosted; no unnecessary infrastructure.

## Accessibility & Inclusion

Keyboard-operable controls; visible focus; semantic buttons; labels; sufficient contrast; not color-only; responsive; reduced-motion respect. Inferred minimum; no specialized user requirements provided.
