import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseProject, serializeProject } from "./serialize.js";
import { type ProjectState } from "./types.js";

export async function loadProject(projectPath: string): Promise<ProjectState> {
  let raw: string;
  try {
    raw = await readFile(projectPath, "utf8");
  } catch (error) {
    throw ioOrNotFound(`cannot read project ${projectPath}`, error);
  }
  try {
    return parseProject(JSON.parse(raw) as unknown);
  } catch (error) {
    throw validationError(`invalid project file ${projectPath}`, error);
  }
}

export async function saveProject(projectPath: string, state: ProjectState): Promise<void> {
  const absolute = resolve(projectPath);
  const directory = dirname(absolute);
  const temporary = `${absolute}.${process.pid}.${Date.now()}.tmp`;
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(temporary, serializeProject(state), "utf8");
    await rename(temporary, absolute);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw ioError(`cannot save project ${projectPath}`, error);
  }
}

function ioOrNotFound(message: string, cause: unknown): Error & { code: string } {
  const code = (cause as { code?: string }).code === "ENOENT" ? "not_found" : "io_error";
  const error = new Error(`${message}: ${cause instanceof Error ? cause.message : String(cause)}`) as Error & { code: string };
  error.code = code;
  return error;
}

function ioError(message: string, cause: unknown): Error & { code: string } {
  const error = new Error(`${message}: ${cause instanceof Error ? cause.message : String(cause)}`) as Error & { code: string };
  error.code = "io_error";
  return error;
}

function validationError(message: string, cause: unknown): Error & { code: string } {
  const error = new Error(`${message}: ${cause instanceof Error ? cause.message : String(cause)}`) as Error & { code: string };
  error.code = "validation_error";
  return error;
}