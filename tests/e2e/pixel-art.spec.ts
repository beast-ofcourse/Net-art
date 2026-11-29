import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
let resetRevision = 0;

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/api/write_pixels", { data: { size: 8, name: "e2e", pixels: Array.from({ length: 64 }, () => "#00000000") } });
  expect(reset.ok()).toBe(true);
  const state = await reset.json() as { revision: number; size: number; pixels: string[] };
  resetRevision = state.revision;
  expect(state.pixels).toHaveLength(state.size * state.size);
});

test("loads live UI, human paints, agent sees revision, undo works", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator("#connection")).toHaveText("connected");
  await expect(page.locator("#size")).toHaveText("8x8");
  await expect(page.locator("#revision")).toHaveText(String(resetRevision));
  await expect(page.locator("#canvas")).toBeVisible();

  const canvas = page.locator("#canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const pixelX = box!.width / 8;
  const pixelY = box!.height / 8;
  await canvas.click({ position: { x: pixelX * 1.5, y: pixelY * 1.5 } });

  await expect(page.locator("#revision")).toHaveText(String(resetRevision + 1));
  const human = await request.get("/api/read_pixels");
  const humanState = await human.json() as { pixels: string[]; revision: number };
  expect(humanState.revision).toBe(resetRevision + 1);
  expect(humanState.pixels[1 * 8 + 1]).toBe("#000000ff");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#revision")).toHaveText(String(resetRevision + 2));
  const undone = await request.get("/api/read_pixels");
  const undoneState = await undone.json() as { pixels: string[] };
  expect(undoneState.pixels[1 * 8 + 1]).toBe("#00000000");

  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.locator("#revision")).toHaveText(String(resetRevision + 3));
});

test("agent batch write appears live; human edit is readable by agent", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator("#connection")).toHaveText("connected");

  const pixels = Array.from({ length: 64 }, () => "#00000000");
  pixels[0] = "#ff0000ff";
  pixels[63] = "#0000ffff";
  const agentWrite = await request.post("/api/write_pixels", { data: { size: 8, name: "agent", pixels } });
  expect(agentWrite.ok()).toBe(true);

  await expect(page.locator("#revision")).toHaveText(String(resetRevision + 1));
  await expect(page.locator("#name")).toHaveValue("agent");

  const read = await request.get("/api/read_pixels");
  const state = await read.json() as { pixels: string[]; name: string; revision: number };
  expect(state.name).toBe("agent");
  expect(state.pixels[0]).toBe("#ff0000ff");
  expect(state.pixels[63]).toBe("#0000ffff");
  expect(state.revision).toBe(resetRevision + 1);
});

test("tool controls, palette, keyboard, new size", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Erase" }).click();
  await expect(page.getByRole("button", { name: "Erase" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Flood fill" }).click();
  await expect(page.getByRole("button", { name: "Flood fill" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Filled rectangle" }).click();
  await expect(page.getByRole("button", { name: "Filled rectangle" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Eyedropper" }).click();
  await expect(page.getByRole("button", { name: "Eyedropper" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Paint" }).click();

  await page.getByRole("button", { name: "Transparent" }).click();
  await expect(page.locator("#current-color")).toHaveText("#00000000");

  await page.keyboard.press("b");
  await expect(page.getByRole("button", { name: "Paint" })).toHaveAttribute("aria-pressed", "true");

  await page.locator("#new-size").selectOption("16");
  await page.getByRole("button", { name: "New canvas" }).click();
  await expect(page.locator("#size")).toHaveText("16x16");
});

test("PNG export downloads real PNG", async ({ page }) => {
  await page.goto("/");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PNG" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();
  const png = await readFile(path!);
  expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE);
  expect(png.length).toBeGreaterThan(0);
});

test("captures desktop and mobile screenshots", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#connection")).toHaveText("connected");
  await page.screenshot({ path: "test-results/pixel-art-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/pixel-art-mobile.png", fullPage: true });
});
