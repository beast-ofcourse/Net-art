export type PixelSize = 8 | 16 | 32;
export type CanonicalColor = `#${string}`;
export type ColorInput = string | null;

export const PIXEL_SIZES = [8, 16, 32] as const;
export const TRANSPARENT: CanonicalColor = "#00000000";
export const PROJECT_VERSION = 1 as const;

export interface ProjectState {
  readonly version: typeof PROJECT_VERSION;
  readonly name: string;
  readonly size: PixelSize;
  readonly pixels: readonly CanonicalColor[];
  readonly palette: readonly CanonicalColor[];
  readonly revision: number;
  readonly updatedAt: string;
}

export type EditOp =
  | { readonly type: "set"; readonly x: number; readonly y: number; readonly color: CanonicalColor }
  | { readonly type: "rect"; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color: CanonicalColor }
  | { readonly type: "fill"; readonly x: number; readonly y: number; readonly color: CanonicalColor }
  | { readonly type: "clear" };

export type EditOpInput =
  | { readonly type: "set"; readonly x: number; readonly y: number; readonly color: unknown }
  | { readonly type: "rect"; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color: unknown }
  | { readonly type: "fill"; readonly x: number; readonly y: number; readonly color: unknown }
  | { readonly type: "clear" };

export interface ChangedPixel {
  readonly x: number;
  readonly y: number;
  readonly from: CanonicalColor;
  readonly to: CanonicalColor;
}

export type EngineErrorCode =
  | "validation_error"
  | "revision_conflict"
  | "not_found"
  | "io_error"
  | "internal_error";

export interface EngineError {
  readonly code: EngineErrorCode;
  readonly message: string;
  readonly field?: string;
}

export type Result<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: EngineError };

export interface WriteOutcome {
  readonly state: ProjectState;
  readonly changed: boolean;
}

export interface EditOutcome {
  readonly state: ProjectState;
  readonly applied: number;
  readonly changedPixels: readonly ChangedPixel[];
  readonly changed: boolean;
}

export interface ReadSnapshot {
  readonly ok: true;
  readonly revision: number;
  readonly size: PixelSize;
  readonly name: string;
  readonly pixels: readonly CanonicalColor[];
  readonly palette: readonly CanonicalColor[];
  readonly updatedAt: string;
}
