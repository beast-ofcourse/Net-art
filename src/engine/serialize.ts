import { parseName, parsePalette, parsePixelArray, parseSize } from "./canvas.js";
import { PROJECT_VERSION, type ProjectState } from "./types.js";

export function parseProject(raw: unknown): ProjectState {
  if (!raw || typeof raw !== "object") throw validation("project must be object", undefined);
  const input = raw as Record<string, unknown>;
  if (input["version"] !== PROJECT_VERSION) throw validation(`unsupported project version`, "version");
  const size = parseSize(input["size"]);
  const pixels = parsePixelArray(input["pixels"], size);
  const palette = parsePalette(input["palette"] ?? []);
  const revision = input["revision"];
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0) throw validation("revision must be non-negative integer", "revision");
  const updatedAt = input["updatedAt"];
  if (typeof updatedAt !== "string" || updatedAt.length === 0) throw validation("updatedAt must be ISO string", "updatedAt");
  return {
    version: PROJECT_VERSION,
    name: parseName(input["name"], "untitled"),
    size,
    pixels,
    palette,
    revision,
    updatedAt,
  };
}

export function serializeProject(state: ProjectState): string {
  return JSON.stringify(toProjectJson(state), null, 2);
}

export function toProjectJson(state: ProjectState): Record<string, unknown> {
  return {
    version: state.version,
    name: state.name,
    size: state.size,
    pixels: [...state.pixels],
    palette: [...state.palette],
    revision: state.revision,
    updatedAt: state.updatedAt,
  };
}
function validation(message: string, field: string | undefined): Error {
  const error = new Error(message) as Error & { code: string; field?: string };
  error.code = "validation_error";
  if (field !== undefined) error.field = field;
  return error;
}
