import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const CLI = new URL("../../dist/cli/pixelart.js", import.meta.url).pathname;

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "pixelart-cli-"));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

async function run(args: string[]): Promise<{ stdout: string; stderr: string }> {
  const result = await execFileAsync(process.execPath, [CLI, ...args], { cwd: directory, maxBuffer: 10 * 1024 * 1024 });
  return { stdout: result.stdout, stderr: result.stderr };
}

function runWithStdin(args: string[], input: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, [CLI, ...args], { cwd: directory, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stdout, stderr }));
      else resolve({ stdout, stderr });
    });
    child.stdin?.end(input);
  });
}

async function runExpectFailure(args: string[]): Promise<string> {
  try {
    await run(args);
  } catch (error) {
    return (error as { stdout?: string; stderr?: string; message?: string }).stdout ?? (error as Error).message;
  }
  throw new Error("expected command to fail");
}

describe("pixelart CLI e2e", () => {
  it("write_pixels -> read_pixels -> edit_pixels roundtrip, export PNG", async () => {
    const project = join(directory, "pixelart.json");
    const pixelsFile = join(directory, "pixels.json");
    const opsFile = join(directory, "ops.json");
    await writeFile(pixelsFile, JSON.stringify(Array.from({ length: 64 }, () => "#00000000")));
    await writeFile(opsFile, JSON.stringify({ ops: [{ type: "set", x: 0, y: 0, color: "#ff0000ff" }], base_revision: 1 }));

    const write = JSON.parse((await run(["write_pixels", "--size", "8", "--pixels", pixelsFile, "--project", project, "--name", "cli"])).stdout) as { ok: boolean; revision: number };
    expect(write.ok).toBe(true);
    expect(write.revision).toBe(1);

    const read = JSON.parse((await run(["read_pixels", "--project", project])).stdout) as { ok: boolean; size: number; pixels: string[]; revision: number };
    expect(read.ok).toBe(true);
    expect(read.size).toBe(8);
    expect(read.pixels).toHaveLength(64);
    expect(read.revision).toBe(1);

    const edit = JSON.parse((await run(["edit_pixels", "--ops", opsFile, "--project", project])).stdout) as { ok: boolean; revision: number; applied: number; changed_pixels: unknown[] };
    expect(edit.ok).toBe(true);
    expect(edit.revision).toBe(2);
    expect(edit.applied).toBe(1);
    expect(edit.changed_pixels).toHaveLength(1);

    const after = JSON.parse((await run(["read_pixels", "--project", project])).stdout) as { pixels: string[] };
    expect(after.pixels[0]).toBe("#ff0000ff");

    const out = join(directory, "art.png");
    const exported = JSON.parse((await run(["export", "--project", project, "--out", out, "--scale", "2"])).stdout) as { ok: boolean; out: string };
    expect(exported.ok).toBe(true);
    const png = await readFile(out);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  });

  it("accepts stdin for pixels", async () => {
    const project = join(directory, "stdin.json");
    const pixels = Array.from({ length: 64 }, () => "#00000000");
    const result = await runWithStdin(["write_pixels", "--size", "8", "--pixels", "-", "--project", project], JSON.stringify(pixels));
    expect(JSON.parse(result.stdout).ok).toBe(true);
  });

  it("rejects invalid size/length with no project created", async () => {
    const project = join(directory, "bad.json");
    const pixelsFile = join(directory, "bad-pixels.json");
    await writeFile(pixelsFile, JSON.stringify(["#00000000"]));
    const output = await runExpectFailure(["write_pixels", "--size", "8", "--pixels", pixelsFile, "--project", project]);
    expect(output).toContain("ok\":false");
    await expect(readFile(project, "utf8")).rejects.toThrow();
  });

  it("revision conflict exits non-zero and does not mutate", async () => {
    const project = join(directory, "conflict.json");
    const pixelsFile = join(directory, "pixels.json");
    const opsFile = join(directory, "ops.json");
    await writeFile(pixelsFile, JSON.stringify(Array.from({ length: 64 }, () => "#00000000")));
    await writeFile(opsFile, JSON.stringify({ ops: [{ type: "clear" }], base_revision: 99 }));
    await run(["write_pixels", "--size", "8", "--pixels", pixelsFile, "--project", project]);
    const before = await readFile(project, "utf8");
    const output = await runExpectFailure(["edit_pixels", "--ops", opsFile, "--project", project]);
    expect(output).toContain("revision_conflict");
    expect(await readFile(project, "utf8")).toBe(before);
  });
});
