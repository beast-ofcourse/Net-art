import { TRANSPARENT, type CanonicalColor } from "./types.js";

const HEX = /^[0-9a-f]+$/;

export function parseColor(input: unknown, field = "color"): CanonicalColor {
  if (input === null) return TRANSPARENT;
  if (typeof input !== "string") throw validation(`expected color string or null`, field);
  const value = input.trim().toLowerCase();
  if (value === "transparent") return TRANSPARENT;

  if (!value.startsWith("#")) throw validation(`unknown color "${input}"`, field);
  const hex = value.slice(1);
  if (!HEX.test(hex)) throw validation(`invalid hex color "${input}"`, field);

  switch (hex.length) {
    case 3: {
      const [r, g, b] = [...hex];
      return `#${expand(r)}${expand(g)}${expand(b)}ff` as CanonicalColor;
    }
    case 4: {
      const [r, g, b, a] = [...hex];
      return `#${expand(r)}${expand(g)}${expand(b)}${expand(a)}` as CanonicalColor;
    }
    case 6:
      return `#${hex}ff` as CanonicalColor;
    case 8:
      return `#${hex}` as CanonicalColor;
    default:
      throw validation(`invalid color length "${input}"`, field);
  }
}

export function canonicalColor(input: unknown, field = "color"): CanonicalColor {
  return parseColor(input, field);
}

export function derivePalette(pixels: readonly CanonicalColor[]): CanonicalColor[] {
  const seen = new Set<CanonicalColor>();
  const palette: CanonicalColor[] = [];
  for (const pixel of pixels) {
    if (!seen.has(pixel)) {
      seen.add(pixel);
      palette.push(pixel);
    }
  }
  return palette;
}

function expand(nibble: string | undefined): string {
  if (nibble === undefined) throw validation(`invalid hex digit`, "color");
  return `${nibble}${nibble}`;
}

function validation(message: string, field: string): Error {
  const error = new Error(message) as Error & { code: string; field: string };
  error.code = "validation_error";
  error.field = field;
  return error;
}
