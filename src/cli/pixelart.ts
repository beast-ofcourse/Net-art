#!/usr/bin/env node
import { Command } from "commander";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { asEngineError, editPixels, readPixels, toSnapshot, writePixels } from "../engine/engine.js";
import { loadProject, saveProject } from "../engine/store.js";
import { renderPng } from "../export/png.js";
import { startServer } from "../server/http.js";
import { type EngineError, type ProjectState } from "../engine/types.js";

const EXIT_VALIDATION = 1;
const EXIT_CONFLICT = 2;
const EXIT_IO = 3;
const EXIT_NOT_FOUND = 4;

const program = new Command();
program.name("pixelart").version("0.0.1").description("Agent-native pixel art engine").option("--json", "JSON output", true);

program
  .command("write_pixels")
  .description("Create or overwrite a canvas in one batch")
  .requiredOption("--size <n>", "8 | 16 | 32", (value) => Number(value))
  .requiredOption("--pixels <file>", "flat row-major pixel array JSON, or - for stdin")
  .option("--palette <file>", "palette JSON array")
  .option("--name <name>", "project name")
  .option("--project <file>", "project file", "pixelart.json")
  .option("--server <url>", "use running server as single writer")
  .action(async (opts: { size: number; pixels: string; palette?: string; name?: string; project: string; server?: string }) => {
    await run(async () => {
      const pixels = await readJsonInput(opts.pixels);
      const payload: Record<string, unknown> = { size: opts.size, pixels };
      if (opts.palette !== undefined) payload["palette"] = await readJsonInput(opts.palette);
      if (opts.name !== undefined) payload["name"] = opts.name;

      if (opts.server !== undefined) {
        const result = await requestJson(opts.server, "POST", "/api/write_pixels", payload);
        print(result);
        return;
      }

      const current = await loadProjectOrNull(opts.project);
      const result = writePixels(current, payload);
      if (!result.ok) throw new CliError(result.error);
      await saveProject(opts.project, result.data.state);
      print({ ...toSnapshot(result.data.state), ok: true });
    });
  });

program
  .command("read_pixels")
  .description("Read current canonical snapshot")
  .option("--project <file>", "project file", "pixelart.json")
  .option("--server <url>", "use running server")
  .action(async (opts: { project: string; server?: string }) => {
    await run(async () => {
      if (opts.server !== undefined) {
        print(await requestJson(opts.server, "GET", "/api/read_pixels"));
        return;
      }
      const state = await loadProject(opts.project);
      const result = readPixels(state);
      if (!result.ok) throw new CliError(result.error);
      print(result.data);
    });
  });

program
  .command("edit_pixels")
  .description("Apply atomic edit ops")
  .requiredOption("--ops <file>", "ops JSON, or - for stdin")
  .option("--base-revision <n>", "expected revision", (value) => Number(value))
  .option("--project <file>", "project file", "pixelart.json")
  .option("--server <url>", "use running server as single writer")
  .action(async (opts: { ops: string; baseRevision?: number; project: string; server?: string }) => {
    await run(async () => {
      const opsRaw = await readJsonInput(opts.ops);
      const ops = Array.isArray(opsRaw) ? opsRaw : (opsRaw as { ops?: unknown }).ops;
      const baseRevision = opts.baseRevision ?? (opsRaw as { base_revision?: unknown }).base_revision;
      const payload: Record<string, unknown> = { ops };
      if (baseRevision !== undefined) payload["base_revision"] = baseRevision;

      if (opts.server !== undefined) {
        print(await requestJson(opts.server, "POST", "/api/edit_pixels", payload));
        return;
      }

      const state = await loadProject(opts.project);
      const result = editPixels(state, payload);
      if (!result.ok) throw new CliError(result.error);
      await saveProject(opts.project, result.data.state);
      print({
        ...toSnapshot(result.data.state),
        ok: true,
        applied: result.data.applied,
        changed_pixels: result.data.changedPixels,
      });
    });
  });

program
  .command("serve")
  .description("Start self-hosted webapp")
  .option("--project <file>", "project file", "pixelart.json")
  .option("--port <n>", "port", (value) => Number(value), 4173)
  .option("--host <host>", "host", "127.0.0.1")
  .action(async (opts: { project: string; port: number; host: string }) => {
    await run(async () => {
      const webRoot = fileURLToPath(new URL("../web", import.meta.url));
      const running = await startServer({ projectPath: resolve(opts.project), port: opts.port, host: opts.host, webRoot });
      print({ ok: true, url: running.url, project: resolve(opts.project) });
      const shutdown = async (): Promise<void> => {
        await running.close();
        process.exit(0);
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
      await new Promise(() => {});
    });
  });

program
  .command("export")
  .description("Export PNG")
  .requiredOption("--out <file>", "output PNG")
  .option("--scale <n>", "integer scale", (value) => Number(value), 16)
  .option("--project <file>", "project file", "pixelart.json")
  .action(async (opts: { out: string; scale: number; project: string }) => {
    await run(async () => {
      const state = await loadProject(opts.project);
      const png = renderPng(state, opts.scale);
      await writeFile(opts.out, png);
      print({ ok: true, out: resolve(opts.out), scale: opts.scale, size: state.size, revision: state.revision });
    });
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  fail(asEngineError(error, "internal_error"));
});

async function run(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
  } catch (error) {
    if (error instanceof CliError) {
      fail(error.engineError);
      return;
    }
    fail(asEngineError(error, "io_error"));
  }
}

function fail(error: EngineError): void {
  print({ ok: false, error });
  process.exitCode = exitCodeFor(error.code);
}

function exitCodeFor(code: EngineError["code"]): number {
  switch (code) {
    case "revision_conflict": return EXIT_CONFLICT;
    case "not_found": return EXIT_NOT_FOUND;
    case "io_error": return EXIT_IO;
    case "internal_error": return EXIT_IO;
    case "validation_error": return EXIT_VALIDATION;
  }
}

async function readJsonInput(source: string): Promise<unknown> {
  const raw = source === "-" ? await readStdin() : await readFile(source, "utf8");
  return JSON.parse(raw) as unknown;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  return Buffer.concat(chunks).toString("utf8");
}

async function loadProjectOrNull(projectPath: string): Promise<ProjectState | null> {
  try {
    return await loadProject(projectPath);
  } catch (error) {
    if (asEngineError(error).code === "not_found") return null;
    throw error;
  }
}

async function requestJson(server: string, method: string, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = { method, headers: { "content-type": "application/json" } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch(new URL(path, server.endsWith("/") ? server : `${server}/`), init);
  const json = (await response.json()) as { ok?: boolean; error?: EngineError };
  if (!response.ok || json.ok === false) throw new CliError(json.error ?? { code: "internal_error", message: `server ${response.status}` });
  return json;
}

function print(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

class CliError extends Error {
  readonly engineError: EngineError;
  constructor(engineError: EngineError) {
    super(engineError.message);
    this.engineError = engineError;
  }
}

export {};
