import { type CanonicalColor, type EditOp, type PixelSize, type ReadSnapshot } from "../engine/types.js";

type Tool = "paint" | "erase" | "eyedropper" | "fill" | "rect";

const TRANSPARENT: CanonicalColor = "#00000000";
const PALETTE_KEY = "pixelart.palette.v1";
const DEFAULT_PALETTE: CanonicalColor[] = ["#000000ff", "#ffffffff", "#00000000", "#ff0000ff", "#00ff00ff", "#0000ffff", "#ffff00ff", "#ff00ffff", "#00ffffff", "#ff8000ff", "#8000ffff", "#808080ff", "#ff8000ff"];

const canvas = must<HTMLCanvasElement>("canvas");
const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("canvas 2d unavailable");

let state: ReadSnapshot = emptySnapshot(8);
let tool: Tool = "paint";
let currentColor: CanonicalColor = "#000000ff";
let palette: CanonicalColor[] = loadPalette();
let zoom = 16;
let showGrid = true;
let rectStart: { x: number; y: number } | null = null;
let keyboardPixel = { x: 0, y: 0 };
let painting = false;
let lastPainted = "";
let opLog: string[] = [];
let history: ReadSnapshot[] = [];
let redoStack: ReadSnapshot[] = [];

const nameInput = must<HTMLInputElement>("name");
const colorInput = must<HTMLInputElement>("color");
const currentColorOutput = must<HTMLElement>("current-color");
const newSizeSelect = must<HTMLSelectElement>("new-size");

nameInput.addEventListener("change", () => { void applyName(nameInput.value); });
nameInput.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); void applyName(nameInput.value); nameInput.blur(); } });
colorInput.addEventListener("input", () => setCurrentColor(normalizeColor(colorInput.value)));
must<HTMLButtonElement>("set-transparent").addEventListener("click", setTransparent);
must<HTMLButtonElement>("add-palette").addEventListener("click", () => addPalette(currentColor));
must<HTMLButtonElement>("clear").addEventListener("click", () => { void applyOps([{ type: "clear" }], "clear"); });
must<HTMLButtonElement>("undo").addEventListener("click", () => { void undo(); });
must<HTMLButtonElement>("redo").addEventListener("click", () => { void redo(); });
must<HTMLButtonElement>("toggle-grid").addEventListener("click", () => { showGrid = !showGrid; must<HTMLButtonElement>("toggle-grid").setAttribute("aria-pressed", String(showGrid)); renderCanvas(); });
must<HTMLButtonElement>("zoom-in").addEventListener("click", () => setZoom(zoom + 4));
must<HTMLButtonElement>("zoom-out").addEventListener("click", () => setZoom(zoom - 4));
must<HTMLButtonElement>("export").addEventListener("click", downloadPng);
must<HTMLButtonElement>("new-canvas").addEventListener("click", () => { void newCanvas(Number(newSizeSelect.value) as PixelSize); });

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
  button.addEventListener("click", () => setTool((button.dataset["tool"] ?? "paint") as Tool));
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerCancel);
canvas.addEventListener("pointerleave", () => { if (!painting) renderCanvas(); });
canvas.addEventListener("keydown", onCanvasKeyDown);
document.addEventListener("keydown", onDocumentKeyDown);

setTool("paint");
setCurrentColor(currentColor);
render();
void requestState();
connect();

function onPointerDown(event: PointerEvent): void {
  event.preventDefault();
  canvas.focus();
  const pixel = eventToPixel(event);
  if (!pixel) return;
  painting = true;
  canvas.setPointerCapture(event.pointerId);
  lastPainted = "";
  if (tool === "rect") {
    rectStart = pixel;
    return;
  }
  void paintAt(pixel.x, pixel.y);
}

function onPointerMove(event: PointerEvent): void {
  const pixel = eventToPixel(event);
  if (pixel) must<HTMLElement>("cursor").textContent = `x=${pixel.x} y=${pixel.y}`;
  if (!painting || !pixel || tool === "rect" || tool === "eyedropper") return;
  const key = `${pixel.x},${pixel.y}`;
  if (key === lastPainted) return;
  lastPainted = key;
  void paintAt(pixel.x, pixel.y);
}

function onPointerUp(event: PointerEvent): void {
  if (!painting) return;
  painting = false;
  try { canvas.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
  if (tool === "rect" && rectStart) {
    const end = eventToPixel(event) ?? rectStart;
    const x = Math.min(rectStart.x, end.x);
    const y = Math.min(rectStart.y, end.y);
    const w = Math.abs(end.x - rectStart.x) + 1;
    const h = Math.abs(end.y - rectStart.y) + 1;
    void applyRect(x, y, w, h, currentColor);
    rectStart = null;
  }
}

function onPointerCancel(): void { painting = false; rectStart = null; }

function onCanvasKeyDown(event: KeyboardEvent): void {
  const size = state.size;
  if (event.key === "ArrowLeft") { event.preventDefault(); keyboardPixel = { x: Math.max(0, keyboardPixel.x - 1), y: keyboardPixel.y }; renderCanvas(); return; }
  if (event.key === "ArrowRight") { event.preventDefault(); keyboardPixel = { x: Math.min(size - 1, keyboardPixel.x + 1), y: keyboardPixel.y }; renderCanvas(); return; }
  if (event.key === "ArrowUp") { event.preventDefault(); keyboardPixel = { x: keyboardPixel.x, y: Math.max(0, keyboardPixel.y - 1) }; renderCanvas(); return; }
  if (event.key === "ArrowDown") { event.preventDefault(); keyboardPixel = { x: keyboardPixel.x, y: Math.min(size - 1, keyboardPixel.y + 1) }; renderCanvas(); return; }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const pixel = currentPixelFromKeyboard();
    void paintAt(pixel.x, pixel.y);
  }
}

function onDocumentKeyDown(event: KeyboardEvent): void {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && key === "z") { event.preventDefault(); void (event.shiftKey ? redo() : undo()); return; }
  if ((event.metaKey || event.ctrlKey) && key === "y") { event.preventDefault(); void redo(); return; }
  if (key === "b") setTool("paint");
  else if (key === "e") setTool("erase");
  else if (key === "i") setTool("eyedropper");
  else if (key === "f") setTool("fill");
  else if (key === "r") setTool("rect");
  else if (key === "g") { showGrid = !showGrid; must<HTMLButtonElement>("toggle-grid").setAttribute("aria-pressed", String(showGrid)); renderCanvas(); }
  else if (key === "+" || key === "=") setZoom(zoom + 4);
  else if (key === "-") setZoom(zoom - 4);
}

function currentPixelFromKeyboard(): { x: number; y: number } { return keyboardPixel; }

async function paintAt(x: number, y: number): Promise<void> {
  if (tool === "eyedropper") {
    setCurrentColor(getPixel(x, y));
    return;
  }
  if (tool === "fill") {
    await applyOps([{ type: "fill", x, y, color: currentColor }], `fill at ${x},${y}`);
    return;
  }
  if (tool === "paint") {
    await applyOps([{ type: "set", x, y, color: currentColor }], `set ${x},${y}`);
    return;
  }
  if (tool === "erase") {
    await applyOps([{ type: "set", x, y, color: TRANSPARENT }], `erase ${x},${y}`);
  }
}

async function applyOps(ops: readonly EditOp[], label: string): Promise<boolean> {
  if (!state || ops.length === 0) return false;
  const previous = clone(state);
  setOpStatus(`applying ${label}`);
  try {
    const result = await api("/api/edit_pixels", { method: "POST", body: { ops, base_revision: state.revision } });
    const snapshot = asSnapshot(result);
    setState(snapshot);
    history.push(previous);
    redoStack = [];
    addLog(label);
    setOpStatus(`applied ${label}`);
    return true;
  } catch {
    await requestState();
    addLog(`rejected ${label}`);
    setOpStatus(`rejected ${label}; reloaded`);
    return false;
  }
}

async function applySnapshot(snapshot: ReadSnapshot, label: string): Promise<void> {
  try {
    const result = await api("/api/write_pixels", {
      method: "POST",
      body: { size: snapshot.size, name: snapshot.name, pixels: [...snapshot.pixels], palette: [...snapshot.palette] },
    });
    setState(asSnapshot(result));
    addLog(label);
    setOpStatus(label);
  } catch {
    await requestState();
    setOpStatus(`${label} rejected; reloaded`);
  }
}

async function applyName(name: string): Promise<void> {
  const trimmed = name.trim();
  if (trimmed.length === 0) { nameInput.value = state.name; return; }
  if (trimmed === state.name) return;
  try {
    const result = await api("/api/write_pixels", { method: "POST", body: { size: state.size, name: trimmed, pixels: [...state.pixels], palette: [...state.palette] } });
    setState(asSnapshot(result));
    addLog(`name ${trimmed}`);
  } catch { await requestState(); }
}

async function newCanvas(size: PixelSize): Promise<void> {
  const pixels = Array.from({ length: size * size }, () => TRANSPARENT);
  try {
    const result = await api("/api/write_pixels", { method: "POST", body: { size, name: state.name, pixels, palette: [...palette] } });
    history = [];
    redoStack = [];
    setState(asSnapshot(result));
    addLog(`new ${size}x${size}`);
  } catch { await requestState(); }
}

async function undo(): Promise<void> {
  const previous = history.pop();
  if (!previous) return;
  redoStack.push(clone(state));
  await applySnapshot(previous, "undo");
}

async function redo(): Promise<void> {
  const next = redoStack.pop();
  if (!next) return;
  history.push(clone(state));
  await applySnapshot(next, "redo");
}

async function applyRect(x: number, y: number, w: number, h: number, color: CanonicalColor): Promise<void> { await applyOps([{ type: "rect", x, y, w, h, color }], `rect ${w}x${h}`); }

async function requestState(): Promise<void> {
  try { setState(asSnapshot(await api("/api/read_pixels", { method: "GET" }))); } catch { setConnection("error"); }
}

function connect(): void {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const socket = new WebSocket(`${protocol}://${location.host}/ws`);
  setConnection("connecting");
  socket.addEventListener("open", () => setConnection("connected"));
  socket.addEventListener("close", () => setConnection("offline"));
  socket.addEventListener("error", () => setConnection("error"));
  socket.addEventListener("message", (event) => {
    try {
      const data = JSON.parse(String(event.data)) as { type?: string; state?: ReadSnapshot; revision?: number };
      if (data.type === "hello" && data.state) setState(data.state);
      else if (data.type === "state" && data.state) setState(data.state);
    } catch { /* ignore */ }
  });
}

function asSnapshot(value: unknown): ReadSnapshot {
  const snapshot = value as ReadSnapshot;
  if (!snapshot || snapshot.ok !== true || !Array.isArray(snapshot.pixels)) throw new Error("bad snapshot");
  return { ...snapshot, pixels: [...snapshot.pixels], palette: [...snapshot.palette] };
}

function setState(next: ReadSnapshot): void {
  const previousRevision = state?.revision;
  state = { ...next, pixels: [...next.pixels], palette: [...next.palette] };
  render();
  if (previousRevision !== undefined && previousRevision !== state.revision) {
    canvas.classList.remove("revision-pulse");
    void canvas.offsetWidth;
    canvas.classList.add("revision-pulse");
    window.setTimeout(() => canvas.classList.remove("revision-pulse"), 240);
  }
}

function render(): void { renderCanvas(); renderStatus(); renderPalette(); nameInput.value = state.name; }

function renderCanvas(): void {
  const size = state.size;
  const scale = zoom;
  canvas.width = size * scale;
  canvas.height = size * scale;
  ctx!.imageSmoothingEnabled = false;
  drawCheckerboard(size * scale);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const color = state.pixels[y * size + x] as CanonicalColor;
      ctx!.fillStyle = color;
      ctx!.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  if (showGrid && scale >= 4) {
    ctx!.strokeStyle = "rgba(255,255,255,0.12)";
    ctx!.lineWidth = 1;
    ctx!.beginPath();
    for (let i = 0; i <= size; i += 1) {
      ctx!.moveTo(i * scale + 0.5, 0);
      ctx!.lineTo(i * scale + 0.5, size * scale);
      ctx!.moveTo(0, i * scale + 0.5);
      ctx!.lineTo(size * scale, i * scale + 0.5);
    }
    ctx!.stroke();
  }
  ctx!.strokeStyle = "#3a4556";
  ctx!.lineWidth = 1;
  ctx!.strokeRect(0.5, 0.5, size * scale - 1, size * scale - 1);
  if (document.activeElement === canvas) {
    ctx!.strokeStyle = "#7dd3fc";
    ctx!.lineWidth = 2;
    ctx!.strokeRect(keyboardPixel.x * scale + 1.5, keyboardPixel.y * scale + 1.5, scale - 3, scale - 3);
  }
}

function drawCheckerboard(px: number): void {
  const cell = Math.max(4, zoom);
  ctx!.fillStyle = "#1a1d24";
  ctx!.fillRect(0, 0, px, px);
  ctx!.fillStyle = "#22262f";
  for (let y = 0; y < px; y += cell) {
    for (let x = 0; x < px; x += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) ctx!.fillRect(x, y, cell, cell);
    }
  }
}

function renderStatus(): void {
  must<HTMLElement>("size").textContent = `${state.size}x${state.size}`;
  must<HTMLElement>("revision").textContent = String(state.revision);
  must<HTMLElement>("zoom-status").textContent = `zoom ${zoom}`;
  must<HTMLElement>("saved").textContent = `saved rev ${state.revision}`;
  document.title = `${state.name} · rev ${state.revision} · Net-art`;
}

function renderPalette(): void {
  const root = must<HTMLElement>("palette");
  root.replaceChildren(...palette.map((color, index) => {
    const item = document.createElement("div");
    item.setAttribute("role", "listitem");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    button.title = color;
    button.setAttribute("aria-label", `Use ${color}`);
    button.setAttribute("aria-pressed", String(color === currentColor));
    button.addEventListener("click", () => setCurrentColor(color));
    const swatch = document.createElement("span");
    swatch.className = "swatch-color";
    swatch.style.backgroundColor = color;
    button.append(swatch);
    item.append(button);
    button.addEventListener("contextmenu", (event) => { event.preventDefault(); removePalette(index); });
    return item;
  }));
}

function renderOpLog(): void {
  const root = must<HTMLElement>("op-log");
  root.replaceChildren(...opLog.slice(-12).map((entry) => { const li = document.createElement("li"); li.textContent = entry; return li; }));
}

function addLog(label: string): void { opLog.push(label); renderOpLog(); }

function setTool(next: Tool): void {
  tool = next;
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
    button.setAttribute("aria-pressed", String(button.dataset["tool"] === next));
  }
  setOpStatus(`tool ${next}`);
}

function setCurrentColor(color: CanonicalColor): void {
  currentColor = color;
  currentColorOutput.textContent = color;
  colorInput.value = color.slice(0, 7);
  renderPalette();
}

function setTransparent(): void { setCurrentColor(TRANSPARENT); }

function addPalette(color: CanonicalColor): void {
  if (!palette.includes(color)) palette.push(color);
  savePalette();
  renderPalette();
}

function removePalette(index: number): void { palette.splice(index, 1); savePalette(); renderPalette(); }

function setZoom(next: number): void { zoom = Math.max(4, Math.min(64, Math.round(next))); renderCanvas(); renderStatus(); }

function setConnection(value: string): void { must<HTMLElement>("connection").textContent = value; }

function setOpStatus(value: string): void { must<HTMLElement>("op-status").textContent = value; }

function downloadPng(): void {
  const anchor = document.createElement("a");
  anchor.href = `/api/export.png?scale=16&rev=${state.revision}`;
  anchor.download = `${state.name.replace(/[^a-z0-9-_]+/gi, "_") || "pixel-art"}.png`;
  anchor.click();
}

function eventToPixel(event: PointerEvent): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect();
  const size = state.size;
  const x = Math.floor((event.clientX - rect.left) / rect.width * size);
  const y = Math.floor((event.clientY - rect.top) / rect.height * size);
  if (x < 0 || y < 0 || x >= size || y >= size) return null;
  return { x, y };
}

function getPixel(x: number, y: number): CanonicalColor { return state.pixels[y * state.size + x] as CanonicalColor; }

function clone(snapshot: ReadSnapshot): ReadSnapshot { return { ...snapshot, pixels: [...snapshot.pixels], palette: [...snapshot.palette] }; }

function emptySnapshot(size: PixelSize): ReadSnapshot {
  return { ok: true, revision: 0, size, name: "untitled", pixels: Array.from({ length: size * size }, () => TRANSPARENT), palette: [], updatedAt: new Date().toISOString() };
}

function normalizeColor(value: string): CanonicalColor {
  const v = value.trim().toLowerCase();
  if (v === "transparent") return TRANSPARENT;
  if (/^#[0-9a-f]{6}$/.test(v)) return `${v}ff` as CanonicalColor;
  if (/^#[0-9a-f]{8}$/.test(v)) return v as CanonicalColor;
  return v as CanonicalColor;
}

function loadPalette(): CanonicalColor[] {
  try {
    const stored = localStorage.getItem(PALETTE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as unknown;
      if (Array.isArray(parsed) && parsed.every((c) => typeof c === "string")) return parsed as CanonicalColor[];
    }
  } catch { /* ignore */ }
  return [...DEFAULT_PALETTE];
}

function savePalette(): void { try { localStorage.setItem(PALETTE_KEY, JSON.stringify(palette)); } catch { /* ignore */ } }

async function api(path: string, init: { method: string; body?: unknown }): Promise<unknown> {
  const requestInit: RequestInit = { method: init.method, headers: { "content-type": "application/json" } };
  if (init.body !== undefined) requestInit.body = JSON.stringify(init.body);
  const response = await fetch(path, requestInit);
  const json = (await response.json()) as { ok?: boolean; error?: { message?: string } };
  if (!response.ok || json.ok === false) throw new Error(json.error?.message ?? `request failed ${response.status}`);
  return json;
}

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing element #${id}`);
  return element as T;
}