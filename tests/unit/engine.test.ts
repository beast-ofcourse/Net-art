import { describe, expect, it } from "vitest";
import { derivePalette, parseColor } from "../../src/engine/colors.js";
import { editPixels, writePixels, readPixels } from "../../src/engine/engine.js";
import { parseProject, serializeProject } from "../../src/engine/serialize.js";
import { renderPng } from "../../src/export/png.js";

describe("colors", () => {
  it("canonicalizes accepted inputs to #rrggbbaa", () => {
    expect(parseColor("#f00")).toBe("#ff0000ff");
    expect(parseColor("#ff0000")).toBe("#ff0000ff");
    expect(parseColor("#FF0000FF")).toBe("#ff0000ff");
    expect(parseColor("#f00f")).toBe("#ff0000ff");
    expect(parseColor("transparent")).toBe("#00000000");
    expect(parseColor(null)).toBe("#00000000");
    expect(parseColor("#00000000")).toBe("#00000000");
  });

  it("rejects bad colors", () => {
    expect(() => parseColor("red")).toThrow();
    expect(() => parseColor("#12")).toThrow();
    expect(() => parseColor("#gggggg")).toThrow();
    expect(() => parseColor(5)).toThrow();
  });

  it("derives palette in first-appearance order", () => {
    expect(derivePalette(["#ff0000ff", "#000000ff", "#ff0000ff", "#00000000"])).toEqual(["#ff0000ff", "#000000ff", "#00000000"]);
  });
});

describe("write_pixels", () => {
  it("writes a full batch once, canonical output, revision 1", () => {
    const result = writePixels(null, { size: 8, name: "x", pixels: Array.from({ length: 64 }, () => "#f00") });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state.revision).toBe(1);
    expect(result.data.state.pixels[0]).toBe("#ff0000ff");
    expect(result.data.state.pixels).toHaveLength(64);
    expect(result.data.state.palette).toEqual(["#ff0000ff"]);
  });

  it("rejects wrong length without creating state", () => {
    const result = writePixels(null, { size: 8, pixels: ["#000000ff"] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("validation_error");
  });

  it("no-op identical write does not bump revision", () => {
    const created = writePixels(null, { size: 8, pixels: Array.from({ length: 64 }, () => "#00000000"), palette: [], name: "u" }, "2026-01-01T00:00:00.000Z");
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const again = writePixels(created.data.state, { size: 8, pixels: Array.from({ length: 64 }, () => "#00000000"), palette: [], name: "u" }, "2026-01-02T00:00:00.000Z");
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(again.data.changed).toBe(false);
    expect(again.data.state.revision).toBe(1);
    expect(again.data.state.updatedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("roundtrips through read_pixels and project serialization", () => {
    const created = writePixels(null, { size: 16, pixels: Array.from({ length: 256 }, (_, i) => (i % 2 === 0 ? "#ff0000ff" : "#00000000")), name: "rt" }, "2026-01-01T00:00:00.000Z");
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const snapshot = readPixels(created.data.state);
    expect(snapshot.ok).toBe(true);
    const restored = parseProject(JSON.parse(serializeProject(created.data.state)) as unknown);
    expect(restored).toEqual(created.data.state);
    expect(readPixels(restored)).toEqual(snapshot);
  });
});

describe("edit_pixels", () => {
  function base(): { state: import("../../src/engine/types.js").ProjectState } {
    const created = writePixels(null, { size: 8, pixels: Array.from({ length: 64 }, () => "#00000000"), name: "e" }, "2026-01-01T00:00:00.000Z");
    if (!created.ok) throw new Error("setup failed");
    return { state: created.data.state };
  }

  it("applies set, rect, fill, clear atomically", () => {
    const { state } = base();
    const result = editPixels(state, { ops: [
      { type: "set", x: 1, y: 1, color: "#ff0000ff" },
      { type: "rect", x: 0, y: 0, w: 2, h: 2, color: "#00ff00ff" },
      { type: "fill", x: 7, y: 7, color: "#0000ffff" },
      { type: "set", x: 3, y: 3, color: "#ff00ffff" },
    ] }, "2026-01-02T00:00:00.000Z");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.applied).toBe(4);
    expect(result.data.changed).toBe(true);
    expect(result.data.state.pixels[1 * 8 + 1]).toBe("#00ff00ff");
    expect(result.data.state.pixels[0]).toBe("#00ff00ff");
    expect(result.data.state.pixels[7 * 8 + 7]).toBe("#0000ffff");
    expect(result.data.state.pixels[3 * 8 + 3]).toBe("#ff00ffff");
    expect(result.data.state.revision).toBe(2);
  });

  it("clips rect and no-ops fill on already-target", () => {
    const { state } = base();
    const result = editPixels(state, { ops: [{ type: "rect", x: -1, y: -1, w: 3, h: 3, color: "#ffffffff" }, { type: "fill", x: 4, y: 4, color: "#00000000" }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state.pixels[0]).toBe("#ffffffff");
    expect(result.data.state.pixels[1 * 8 + 1]).toBe("#ffffffff");
    expect(result.data.changedPixels.some((p) => p.x === 4 && p.y === 4)).toBe(false);
  });

  it("clear resets all pixels, keeps size", () => {
    const { state } = base();
    const result = editPixels(state, { ops: [{ type: "set", x: 0, y: 0, color: "#ff0000ff" }, { type: "clear" }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state.pixels.every((p) => p === "#00000000")).toBe(true);
    expect(result.data.changed).toBe(false);
    expect(result.data.state.revision).toBe(1);
  });

  it("rejects invalid op without partial mutation", () => {
    const { state } = base();
    const result = editPixels(state, { ops: [{ type: "set", x: 0, y: 0, color: "#ff0000ff" }, { type: "set", x: 99, y: 0, color: "#00ff00ff" }] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("validation_error");
    expect(state.pixels[0]).toBe("#00000000");
    expect(state.revision).toBe(1);
  });

  it("enforces base_revision", () => {
    const { state } = base();
    const ok = editPixels(state, { base_revision: 1, ops: [{ type: "clear" }] });
    expect(ok.ok).toBe(true);
    const conflict = editPixels(state, { base_revision: 99, ops: [{ type: "clear" }] });
    expect(conflict.ok).toBe(false);
    if (conflict.ok) return;
    expect(conflict.error.code).toBe("revision_conflict");
  });

  it("no-op edit does not bump revision", () => {
    const { state } = base();
    const result = editPixels(state, { ops: [{ type: "set", x: 0, y: 0, color: "#00000000" }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.changed).toBe(false);
    expect(result.data.changedPixels).toEqual([]);
    expect(result.data.state.revision).toBe(state.revision);
  });
});

describe("PNG export", () => {
  it("renders canonical pixels at integer scale", () => {
    const created = writePixels(null, { size: 8, pixels: Array.from({ length: 64 }, () => "#ff0000ff"), name: "p" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const png = renderPng(created.data.state, 2);
    expect(png.length).toBeGreaterThan(0);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  });
});
