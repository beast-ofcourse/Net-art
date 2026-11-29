import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../../src/server/http.js";

let directory: string;
let server: RunningServer | null = null;

beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "pixelart-server-")); });
afterEach(async () => {
  if (server) await server.close();
  server = null;
  await rm(directory, { recursive: true, force: true });
});

describe("server e2e", () => {
  it("serves UI, 3 APIs, persistence, conflict, PNG", async () => {
    const project = join(directory, "pixelart.json");
    server = await startServer({ projectPath: project, port: 0, host: "127.0.0.1", webRoot: resolve("dist/web") });
    const base = server.url;

    const html = await fetch(`${base}/`);
    expect(html.status).toBe(200);
    expect(await html.text()).toContain("Net-art");

    const initial = await (await fetch(`${base}/api/read_pixels`)).json() as { ok: boolean; size: number; revision: number };
    expect(initial.ok).toBe(true);
    expect(initial.size).toBe(8);
    expect(initial.revision).toBe(0);

    const pixels = Array.from({ length: 64 }, () => "#00000000");
    pixels[0] = "#ff0000ff";
    const write = await fetch(`${base}/api/write_pixels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ size: 8, pixels, name: "srv" }) });
    expect(write.status).toBe(200);
    const written = await write.json() as { ok: boolean; revision: number; pixels: string[] };
    expect(written.ok).toBe(true);
    expect(written.revision).toBe(1);
    expect(written.pixels[0]).toBe("#ff0000ff");

    const read = await (await fetch(`${base}/api/read_pixels`)).json() as { revision: number };
    expect(read.revision).toBe(1);

    const edit = await fetch(`${base}/api/edit_pixels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ base_revision: 1, ops: [{ type: "set", x: 1, y: 1, color: "#00ff00ff" }] }) });
    expect(edit.status).toBe(200);
    const edited = await edit.json() as { revision: number; applied: number; changed_pixels: unknown[] };
    expect(edited.revision).toBe(2);
    expect(edited.applied).toBe(1);
    expect(edited.changed_pixels).toHaveLength(1);

    const conflict = await fetch(`${base}/api/edit_pixels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ base_revision: 1, ops: [{ type: "clear" }] }) });
    expect(conflict.status).toBe(409);
    const conflictBody = await conflict.json() as { ok: boolean; error: { code: string } };
    expect(conflictBody.ok).toBe(false);
    expect(conflictBody.error.code).toBe("revision_conflict");

    const png = await fetch(`${base}/api/export.png?scale=2`);
    expect(png.status).toBe(200);
    expect(png.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await png.arrayBuffer()).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

    await server.close();
    server = null;
    server = await startServer({ projectPath: project, port: 0, host: "127.0.0.1", webRoot: resolve("dist/web") });
    const reloaded = await (await fetch(`${server.url}/api/read_pixels`)).json() as { revision: number; pixels: string[] };
    expect(reloaded.revision).toBe(2);
    expect(reloaded.pixels[1 * 8 + 1]).toBe("#00ff00ff");
  });

  it("does not silently overwrite a corrupt project file", async () => {
    const project = join(directory, "pixelart.json");
    await writeFile(project, "{not json");
    await expect(startServer({ projectPath: project, port: 0, host: "127.0.0.1", webRoot: resolve("dist/web") })).rejects.toThrow();
    expect(await (await import("node:fs/promises")).readFile(project, "utf8")).toBe("{not json");
  });
});
