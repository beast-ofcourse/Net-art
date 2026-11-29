import { parseColor, derivePalette } from "./colors.js";
import {
  PIXEL_SIZES,
  PROJECT_VERSION,
  type CanonicalColor,
  type ChangedPixel,
  type EditOp,
  type PixelSize,
  type ProjectState,
} from "./types.js";

export function parseSize(value: unknown, field = "size"): PixelSize {
  if (value === 8 || value === 16 || value === 32) return value;
  throw validation(`size must be one of 8, 16, 32`, field);
}

export function createEmptyState(size: PixelSize, name: string, now = new Date().toISOString()): ProjectState {
  return {
    version: PROJECT_VERSION,
    name,
    size,
    pixels: Array.from({ length: size * size }, () => "#00000000" as CanonicalColor),
    palette: [],
    revision: 0,
    updatedAt: now,
  };
}

export function cloneState(state: ProjectState): ProjectState {
  return { ...state, pixels: [...state.pixels], palette: [...state.palette] };
}

export function parsePixelArray(raw: unknown, size: PixelSize, field = "pixels"): CanonicalColor[] {
  if (!Array.isArray(raw)) throw validation(`expected array`, field);
  if (raw.length !== size * size) throw validation(`expected ${size * size} pixels, got ${raw.length}`, field);
  return raw.map((pixel, index) => parseColor(pixel, `${field}[${index}]`));
}

export function parsePalette(raw: unknown, field = "palette"): CanonicalColor[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw validation(`expected array`, field);
  return raw.map((color, index) => parseColor(color, `${field}[${index}]`));
}

export function parseName(raw: unknown, fallback = "untitled", field = "name"): string {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== "string") throw validation(`expected string`, field);
  const name = raw.trim();
  if (name.length === 0) throw validation(`name must not be empty`, field);
  return name;
}

export function parseEditOps(raw: unknown, size: PixelSize, field = "ops"): EditOp[] {
  const opsRaw = Array.isArray(raw) ? raw : raw && typeof raw === "object" && "ops" in raw ? (raw as { ops: unknown }).ops : undefined;
  if (!Array.isArray(opsRaw) || opsRaw.length === 0) throw validation(`expected non-empty ops array`, field);

  return opsRaw.map((opRaw, index) => parseEditOp(opRaw, size, `${field}[${index}]`));
}

export function applyEditOps(pixels: readonly CanonicalColor[], size: PixelSize, ops: readonly EditOp[]): CanonicalColor[] {
  const next = [...pixels];
  for (const op of ops) {
    switch (op.type) {
      case "set":
        next[op.y * size + op.x] = op.color;
        break;
      case "rect": {
        const startX = Math.max(0, op.x);
        const startY = Math.max(0, op.y);
        const endX = Math.min(size, op.x + op.w);
        const endY = Math.min(size, op.y + op.h);
        for (let y = startY; y < endY; y += 1) {
          for (let x = startX; x < endX; x += 1) {
            next[y * size + x] = op.color;
          }
        }
        break;
      }
      case "fill":
        floodFill(next, size, op.x, op.y, op.color);
        break;
      case "clear":
        next.fill("#00000000" as CanonicalColor);
        break;
    }
  }
  return next;
}

export function diffPixels(before: readonly CanonicalColor[], after: readonly CanonicalColor[], size: PixelSize): ChangedPixel[] {
  const changed: ChangedPixel[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x;
      const from = before[index] as CanonicalColor;
      const to = after[index] as CanonicalColor;
      if (from !== to) changed.push({ x, y, from, to });
    }
  }
  return changed;
}

export function isPixelSize(value: unknown): value is PixelSize {
  return typeof value === "number" && (PIXEL_SIZES as readonly number[]).includes(value);
}

function parseEditOp(raw: unknown, size: PixelSize, field: string): EditOp {
  if (!raw || typeof raw !== "object") throw validation(`expected object`, field);
  const op = raw as Record<string, unknown>;
  const type = op["type"];
  switch (type) {
    case "set": {
      const x = requireInt(op["x"], `${field}.x`, 0, size - 1);
      const y = requireInt(op["y"], `${field}.y`, 0, size - 1);
      return { type, x, y, color: parseColor(op["color"], `${field}.color`) };
    }
    case "rect": {
      const x = requireInt(op["x"], `${field}.x`, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
      const y = requireInt(op["y"], `${field}.y`, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
      const w = requireInt(op["w"], `${field}.w`, 1, Number.POSITIVE_INFINITY);
      const h = requireInt(op["h"], `${field}.h`, 1, Number.POSITIVE_INFINITY);
      return { type, x, y, w, h, color: parseColor(op["color"], `${field}.color`) };
    }
    case "fill": {
      const x = requireInt(op["x"], `${field}.x`, 0, size - 1);
      const y = requireInt(op["y"], `${field}.y`, 0, size - 1);
      return { type, x, y, color: parseColor(op["color"], `${field}.color`) };
    }
    case "clear":
      return { type };
    default:
      throw validation(`unknown op type "${String(type)}"`, `${field}.type`);
  }
}

function requireInt(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) throw validation(`expected integer`, field);
  if (value < min || value > max) throw validation(`out of range`, field);
  return value;
}

function floodFill(pixels: CanonicalColor[], size: PixelSize, x: number, y: number, color: CanonicalColor): void {
  const target = pixels[y * size + x] as CanonicalColor;
  if (target === color) return;
  const stack: Array<[number, number]> = [[x, y]];
  const seen = new Set<number>();
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    const [cx, cy] = current;
    const index = cy * size + cx;
    if (cx < 0 || cy < 0 || cx >= size || cy >= size || seen.has(index) || pixels[index] !== target) continue;
    seen.add(index);
    pixels[index] = color;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
}

function validation(message: string, field: string): Error {
  const error = new Error(message) as Error & { code: string; field: string };
  error.code = "validation_error";
  error.field = field;
  return error;
}
