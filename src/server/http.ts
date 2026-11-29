import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { asEngineError, editPixels, toSnapshot, writePixels } from "../engine/engine.js";
import { loadProject, saveProject } from "../engine/store.js";
import { renderPng } from "../export/png.js";
import { type EngineError, type ProjectState, type Result } from "../engine/types.js";

export interface ServerOptions {
  readonly projectPath: string;
  readonly port: number;
  readonly host?: string;
  readonly webRoot: string;
}

export interface RunningServer {
  readonly server: Server;
  readonly url: string;
  close(): Promise<void>;
}

const MAX_BODY = 4 * 1024 * 1024;

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  let state: ProjectState;
  try {
    state = await loadProject(options.projectPath);
  } catch (error) {
    if (asEngineError(error).code !== "not_found") throw error;
    const initial = writePixels(null, { size: 8, pixels: emptyPixels(8), name: "untitled" });
    if (!initial.ok) throw new Error("failed to create empty project");
    state = { ...initial.data.state, revision: 0 };
    await saveProject(options.projectPath, state);
  }

  let queue: Promise<unknown> = Promise.resolve();
  const clients = new Set<WebSocket>();

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  function broadcast(event: unknown): void {
    const payload = JSON.stringify(event);
    for (const client of clients) {
      if (client.readyState === client.OPEN) client.send(payload);
    }
  }

  const server = createServer(async (req, res) => {
    try {
      await route(req, res);
    } catch (error) {
      sendError(res, statusFor(error), asEngineError(error, "internal_error"));
    }
  });

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const method = req.method ?? "GET";

    if (url.pathname === "/api/health" && method === "GET") {
      sendJson(res, 200, { ok: true, revision: state.revision });
      return;
    }

    if (url.pathname === "/api/read_pixels" && method === "GET") {
      sendJson(res, 200, toSnapshot(state));
      return;
    }

    if (url.pathname === "/api/write_pixels" && method === "POST") {
      const body = await readJsonBody(req);
      const result = await enqueue(async (): Promise<Result<unknown>> => {
        const applied = writePixels(state, body);
        if (!applied.ok) return applied;
        await saveProject(options.projectPath, applied.data.state);
        state = applied.data.state;
        broadcast({ type: "state", state: toSnapshot(state) });
        return applied;
      });
      if (!result.ok) {
        sendError(res, statusFor(result.error), result.error);
        return;
      }
      sendJson(res, 200, { ...toSnapshot(state), ok: true });
      return;
    }

    if (url.pathname === "/api/edit_pixels" && method === "POST") {
      const body = await readJsonBody(req);
      const result = await enqueue(async (): Promise<Result<unknown>> => {
        const applied = editPixels(state, body);
        if (!applied.ok) return applied;
        await saveProject(options.projectPath, applied.data.state);
        state = applied.data.state;
        broadcast({ type: "state", state: toSnapshot(state), applied: applied.data.applied, changed_pixels: applied.data.changedPixels });
        return applied;
      });
      if (!result.ok) {
        sendError(res, statusFor(result.error), result.error);
        return;
      }
      const applied = result.data as { applied: number; changedPixels: readonly unknown[] };
      sendJson(res, 200, { ...toSnapshot(state), ok: true, applied: applied.applied, changed_pixels: applied.changedPixels });
      return;
    }

    if (url.pathname === "/api/export.png" && method === "GET") {
      const scale = Number(url.searchParams.get("scale") ?? "16");
      try {
        const png = renderPng(state, Number.isInteger(scale) && scale >= 1 ? scale : 16);
        res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
        res.end(png);
      } catch (error) {
        sendError(res, 400, asEngineError(error, "validation_error"));
      }
      return;
    }

    if (method === "GET") {
      await serveStatic(res, url.pathname, options.webRoot);
      return;
    }

    sendError(res, 404, { code: "not_found", message: "not found" });
  }

  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (socket) => {
    clients.add(socket);
    socket.send(JSON.stringify({ type: "hello", revision: state.revision, state: toSnapshot(state) }));
    socket.on("close", () => clients.delete(socket));
    socket.on("error", () => clients.delete(socket));
  });

  const host = options.host ?? "127.0.0.1";
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(options.port, host, () => {
      server.off("error", reject);
      resolveListen();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : options.port;
  return {
    server,
    url: `http://${host}:${actualPort}`,
    close: () =>
      new Promise((resolveClose, reject) => {
        wss.close(() => {
          server.close((error) => (error ? reject(error) : resolveClose()));
        });
      }),
  };
}

function statusFor(error: EngineError | unknown): number {
  const engineError = asEngineError(error);
  if (engineError.code === "revision_conflict") return 409;
  if (engineError.code === "not_found") return 404;
  if (engineError.code === "validation_error") return 400;
  return 500;
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
    size += buffer.length;
    if (size > MAX_BODY) throw new Error("body too large");
    chunks.push(buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw.length === 0) return {};
  return JSON.parse(raw) as unknown;
}

async function serveStatic(res: ServerResponse, pathname: string, webRoot: string): Promise<void> {
  const root = resolve(webRoot);
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const filePath = resolve(root, relative);
  if (filePath !== root && !filePath.startsWith(root + sep)) {
    sendError(res, 403, { code: "not_found", message: "forbidden" });
    return;
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": contentType(extname(filePath)), "cache-control": "no-cache" });
    res.end(data);
  } catch {
    if (pathname !== "/" && !extname(pathname)) {
      try {
        const data = await readFile(resolve(root, "index.html"));
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
        res.end(data);
        return;
      } catch {
        // fall through
      }
    }
    sendError(res, 404, { code: "not_found", message: "not found" });
  }
}

function contentType(extension: string): string {
  switch (extension) {
    case ".html": return "text/html; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    case ".json": return "application/json; charset=utf-8";
    case ".png": return "image/png";
    case ".svg": return "image/svg+xml";
    default: return "application/octet-stream";
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number, error: EngineError): void {
  sendJson(res, status, { ok: false, error });
}

function emptyPixels(size: number): string[] {
  return Array.from({ length: size * size }, () => "#00000000");
}
