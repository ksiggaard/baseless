// App zoom shortcuts (Ctrl/Cmd + = / - / 0) and their per-install persisted
// factor. Pure helpers + small file I/O so node:test covers them without
// Electron.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
export const ZOOM_STEPS = Object.freeze([0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]);

export function normalizeZoomFactor(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(n * 100) / 100));
}

/** Map an Electron `before-input-event` input to "in" | "out" | "reset" | null. */
export function zoomAction(input, platform = process.platform) {
  if (!input || input.type !== "keyDown" || input.alt) return null;
  const primary = platform === "darwin" ? input.meta : input.control;
  if (!primary) return null;
  const key = input.key;
  if (key === "=" || key === "+" || key === "Add") return "in";
  if (key === "-" || key === "_" || key === "Subtract") return "out";
  if (key === "0") return "reset";
  return null;
}

export function nextZoomFactor(current, action) {
  const cur = normalizeZoomFactor(current);
  if (action === "reset") return 1;
  if (action === "in") return ZOOM_STEPS.find((s) => s > cur + 1e-9) ?? MAX_ZOOM;
  if (action === "out") return [...ZOOM_STEPS].reverse().find((s) => s < cur - 1e-9) ?? MIN_ZOOM;
  return cur;
}

export function readZoomFactor(file) {
  try {
    return normalizeZoomFactor(JSON.parse(readFileSync(file, "utf8")).factor);
  } catch {
    return 1;
  }
}

export function writeZoomFactor(file, factor) {
  const next = normalizeZoomFactor(factor);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify({ factor: next }, null, 2) + "\n");
  renameSync(tmp, file);
  return next;
}
