import { PNG } from "pngjs";
import { type CanonicalColor, type ProjectState } from "../engine/types.js";

export function renderPng(state: ProjectState, scale = 1): Buffer {
  if (!Number.isInteger(scale) || scale < 1) throw new Error("scale must be integer >= 1");
  const size = state.size;
  const width = size * scale;
  const png = new PNG({ width, height: width });
  png.data.fill(0);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const color = state.pixels[y * size + x] as CanonicalColor;
      const [r, g, b, a] = rgba(color);
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const offset = ((y * scale + dy) * width + (x * scale + dx)) * 4;
          png.data[offset] = r;
          png.data[offset + 1] = g;
          png.data[offset + 2] = b;
          png.data[offset + 3] = a;
        }
      }
    }
  }
  return PNG.sync.write(png);
}

function rgba(color: CanonicalColor): [number, number, number, number] {
  const hex = color.slice(1);
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
    parseInt(hex.slice(6, 8), 16),
  ];
}
