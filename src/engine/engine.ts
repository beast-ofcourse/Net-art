import { derivePalette } from "./colors.js";
import { applyEditOps, cloneState, diffPixels, parseEditOps, parseName, parsePalette, parsePixelArray, parseSize } from "./canvas.js";
import {
  PROJECT_VERSION,
  type CanonicalColor,
  type EditOutcome,
  type EngineError,
  type EngineErrorCode,
  type PixelSize,
  type ProjectState,
  type ReadSnapshot,
  type Result,
  type WriteOutcome,
} from "./types.js";

export function readPixels(state: ProjectState): Result<ReadSnapshot> {
  return ok(toSnapshot(state));
}

export function writePixels(current: ProjectState | null, raw: unknown, now = new Date().toISOString()): Result<WriteOutcome> {
  try {
    if (!raw || typeof raw !== "object") throw validation("expected object", undefined);
    const input = raw as Record<string, unknown>;
    const size = parseSize(input["size"]);
    const pixels = parsePixelArray(input["pixels"], size);
    const name = parseName(input["name"], current?.name ?? "untitled");
    const palette = input["palette"] === undefined ? derivePalette(pixels) : parsePalette(input["palette"]);

    const base: ProjectState = {
      version: PROJECT_VERSION,
      name,
      size,
      pixels,
      palette,
      revision: current?.revision ?? 0,
      updatedAt: current?.updatedAt ?? now,
    };

    const changed = current === null || !sameCanonical(current, base);
    const state: ProjectState = {
      ...base,
      revision: changed ? (current?.revision ?? 0) + 1 : (current?.revision ?? 0),
      updatedAt: changed ? now : (current?.updatedAt ?? now),
    };
    return ok({ state, changed });
  } catch (error) {
    return err(asEngineError(error));
  }
}

export function editPixels(current: ProjectState, raw: unknown, now = new Date().toISOString()): Result<EditOutcome> {
  try {
    if (!raw || typeof raw !== "object") throw validation("expected object", undefined);
    const input = raw as Record<string, unknown>;
    const baseRevision = input["base_revision"];
    if (baseRevision !== undefined) {
      if (typeof baseRevision !== "number" || !Number.isInteger(baseRevision)) throw validation("base_revision must be integer", "base_revision");
      if (baseRevision !== current.revision) {
        return err({ code: "revision_conflict", message: `base_revision ${baseRevision} does not match current revision ${current.revision}`, field: "base_revision" });
      }
    }

    const ops = parseEditOps(input["ops"], current.size);
    const before = current.pixels;
    const after = applyEditOps(before, current.size, ops);
    const changedPixels = diffPixels(before, after, current.size);
    const changed = changedPixels.length > 0;
    const state: ProjectState = changed
      ? { ...cloneState(current), pixels: after, revision: current.revision + 1, updatedAt: now }
      : cloneState(current);

    return ok({ state, applied: ops.length, changedPixels, changed });
  } catch (error) {
    return err(asEngineError(error));
  }
}

export function toSnapshot(state: ProjectState): ReadSnapshot {
  return {
    ok: true,
    revision: state.revision,
    size: state.size,
    name: state.name,
    pixels: state.pixels,
    palette: state.palette,
    updatedAt: state.updatedAt,
  };
}

export function sameCanonical(a: ProjectState, b: ProjectState): boolean {
  return (
    a.version === b.version &&
    a.name === b.name &&
    a.size === b.size &&
    a.pixels.length === b.pixels.length &&
    a.pixels.every((pixel, index) => pixel === b.pixels[index]) &&
    a.palette.length === b.palette.length &&
    a.palette.every((color, index) => color === b.palette[index])
  );
}

export function emptyPixels(size: PixelSize): CanonicalColor[] {
  return Array.from({ length: size * size }, () => "#00000000" as CanonicalColor);
}

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function err(error: EngineError): Result<never> {
  return { ok: false, error };
}

export function asEngineError(error: unknown, code: EngineErrorCode = "validation_error"): EngineError {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") {
    const candidate = error as { code: string; message?: string; field?: string };
    const known = ["validation_error", "revision_conflict", "not_found", "io_error", "internal_error"].includes(candidate.code);
    const field = candidate.field !== undefined ? { field: candidate.field } : {};
    return { code: known ? (candidate.code as EngineErrorCode) : code, message: candidate.message ?? "unknown error", ...field };
  }
  return { code, message: error instanceof Error ? error.message : String(error) };
}

export function validation(message: string, field: string | undefined): Error {
  const error = new Error(message) as Error & { code: string; field?: string };
  error.code = "validation_error";
  if (field !== undefined) error.field = field;
  return error;
}
