// Drawing model for Baseless's own SVG drawing blocks. Pure (no DOM) so the
// geometry and compact markdown serialization are covered by node:test.
import { compressToBase64, decompressFromBase64 } from "./lz-string.js";

export const DRAWING_SCHEMA_VERSION = 1;
export const DRAWING_DEFAULT_STROKE = "#1e1e1e";
export const DRAWING_DEFAULT_LINK_FILL = "#eef2ff";
export const DRAWING_DEFAULT_LINK_STROKE = "#4b5cc4";

let idSeq = 0;
function newId() {
  idSeq += 1;
  const rand = Math.floor(Math.random() * 0xfffff).toString(36);
  return `el-${Date.now().toString(36)}-${idSeq.toString(36)}-${rand}`;
}

function round1(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}
function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clampSize(v) { return Math.max(1, num(v, 1)); }

export function emptyDrawing() {
  return { v: DRAWING_SCHEMA_VERSION, type: "drawing", elements: [] };
}

export function addShape(scene, type, opts = {}) {
  if (!["rect", "ellipse", "diamond"].includes(type)) throw new Error(`unknown shape: ${type}`);
  const w = clampSize(opts.w ?? 120);
  const h = clampSize(opts.h ?? 80);
  const el = {
    id: opts.id || newId(),
    type,
    x: num(opts.x), y: num(opts.y), w, h,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    fill: opts.fill || "transparent",
    strokeWidth: num(opts.strokeWidth, 2),
  };
  scene.elements.push(el);
  return el;
}

export function addText(scene, opts = {}) {
  const text = String(opts.text ?? "");
  const fontSize = Math.max(8, num(opts.fontSize, 18));
  const fontWeight = opts.fontWeight === "bold" ? "bold" : "normal";
  const lines = text.split("\n");
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const w = clampSize(opts.w ?? Math.max(40, longest * fontSize * 0.58 + 8));
  const h = clampSize(opts.h ?? Math.max(fontSize * 1.25, lines.length * fontSize * 1.3 + 4));
  const el = {
    id: opts.id || newId(), type: "text",
    x: num(opts.x), y: num(opts.y), w, h,
    text, fontSize, fontWeight,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
  };
  scene.elements.push(el);
  return el;
}

export function addFreehand(scene, opts = {}) {
  const raw = Array.isArray(opts.points) ? opts.points.filter((p) => Array.isArray(p) && p.length >= 2) : [];
  const points = (raw.length ? raw : [[0, 0], [1, 1]]).map((p) => [num(p[0]), num(p[1])]);
  const b = pointsBounds(points);
  const el = {
    id: opts.id || newId(), type: "freehand",
    x: b.x, y: b.y, w: b.w, h: b.h,
    points,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    strokeWidth: num(opts.strokeWidth, 2.5),
  };
  scene.elements.push(el);
  return el;
}

function normalizeAnchor(a, fallback) {
  if (a && typeof a === "object" && typeof a.id === "string" && a.id) {
    const sides = ["auto", "top", "right", "bottom", "left"];
    return { id: a.id, side: sides.includes(a.side) ? a.side : "auto" };
  }
  if (a && typeof a === "object") return { x: num(a.x, fallback.x), y: num(a.y, fallback.y) };
  return { x: fallback.x, y: fallback.y };
}

export function addArrow(scene, opts = {}) {
  const from = normalizeAnchor(opts.from, { x: 0, y: 0 });
  const to = normalizeAnchor(opts.to, { x: 140, y: 0 });
  const el = {
    id: opts.id || newId(), type: "arrow",
    from, to,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    strokeWidth: num(opts.strokeWidth, 2),
  };
  scene.elements.push(el);
  return el;
}

export function addLink(scene, opts = {}) {
  const kind = opts.kind === "database" ? "database" : "page";
  const target = String(opts.target || "").trim();
  if (!target) throw new Error("link target is required");
  const el = {
    id: opts.id || newId(), type: "link",
    kind, target,
    label: typeof opts.label === "string" ? opts.label : "",
    x: num(opts.x), y: num(opts.y),
    w: clampSize(opts.w ?? 190), h: clampSize(opts.h ?? 58),
    stroke: opts.stroke || DRAWING_DEFAULT_LINK_STROKE,
    fill: opts.fill || DRAWING_DEFAULT_LINK_FILL,
  };
  scene.elements.push(el);
  return el;
}

export function getElement(scene, id) {
  return (scene?.elements || []).find((e) => e.id === id) || null;
}

function pointsBounds(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    const x = num(p[0]), y = num(p[1]);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

function centerOfBounds(b) {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function anchorPoint(el, side, toward = null) {
  const b = elementBounds(null, el);
  let s = side || "auto";
  if (s === "auto" && toward) {
    const c = centerOfBounds(b);
    const dx = toward.x - c.x;
    const dy = toward.y - c.y;
    s = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : (dy >= 0 ? "bottom" : "top");
  }
  switch (s) {
    case "top": return { x: b.x + b.w / 2, y: b.y };
    case "bottom": return { x: b.x + b.w / 2, y: b.y + b.h };
    case "left": return { x: b.x, y: b.y + b.h / 2 };
    case "right": return { x: b.x + b.w, y: b.y + b.h / 2 };
    default: return centerOfBounds(b);
  }
}

export function resolveArrow(scene, arrow) {
  const fromEl = arrow.from && arrow.from.id ? getElement(scene, arrow.from.id) : null;
  const toEl = arrow.to && arrow.to.id ? getElement(scene, arrow.to.id) : null;
  const fromCenter = fromEl ? centerOfBounds(elementBounds(scene, fromEl)) : { x: num(arrow.from?.x), y: num(arrow.from?.y) };
  const toCenter = toEl ? centerOfBounds(elementBounds(scene, toEl)) : { x: num(arrow.to?.x, fromCenter.x + 120), y: num(arrow.to?.y, fromCenter.y) };
  const p1 = fromEl ? anchorPoint(fromEl, arrow.from?.side || "auto", toCenter) : fromCenter;
  const p2 = toEl ? anchorPoint(toEl, arrow.to?.side || "auto", fromCenter) : toCenter;
  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
}

export function elementBounds(scene, elOrId) {
  const el = typeof elOrId === "string" ? getElement(scene, elOrId) : elOrId;
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  if (el.type === "arrow") {
    const r = resolveArrow(scene || { elements: [el] }, el);
    const x = Math.min(r.x1, r.x2), y = Math.min(r.y1, r.y2);
    return { x, y, w: Math.max(1, Math.abs(r.x2 - r.x1)), h: Math.max(1, Math.abs(r.y2 - r.y1)) };
  }
  return { x: num(el.x), y: num(el.y), w: Math.max(0, num(el.w)), h: Math.max(0, num(el.h)) };
}

export function moveElement(scene, id, dx, dy) {
  const el = getElement(scene, id);
  if (!el) return false;
  dx = num(dx); dy = num(dy);
  if (el.type === "arrow") {
    if (!el.from?.id) { el.from = { x: num(el.from?.x) + dx, y: num(el.from?.y) + dy }; }
    if (!el.to?.id) { el.to = { x: num(el.to?.x) + dx, y: num(el.to?.y) + dy }; }
    return true;
  }
  if (el.type === "freehand") {
    el.x = num(el.x) + dx; el.y = num(el.y) + dy;
    el.points = (el.points || []).map((p) => [num(p[0]) + dx, num(p[1]) + dy]);
    return true;
  }
  el.x = num(el.x) + dx; el.y = num(el.y) + dy;
  return true;
}

export function resizeElement(scene, id, box) {
  const el = getElement(scene, id);
  if (!el || el.type === "arrow") return false;
  const x = num(box.x), y = num(box.y), w = clampSize(box.w), h = clampSize(box.h);
  if (el.type === "freehand") {
    const old = elementBounds(scene, el);
    const sx = old.w ? w / old.w : 1;
    const sy = old.h ? h / old.h : 1;
    el.x = x; el.y = y; el.w = w; el.h = h;
    el.points = (el.points || []).map((p) => [x + (num(p[0]) - old.x) * sx, y + (num(p[1]) - old.y) * sy]);
    return true;
  }
  el.x = x; el.y = y; el.w = w; el.h = h;
  return true;
}

export function deleteElement(scene, id) {
  const before = scene.elements.length;
  scene.elements = scene.elements.filter((e) => {
    if (e.id === id) return false;
    if (e.type === "arrow" && (e.from?.id === id || e.to?.id === id)) return false;
    return true;
  });
  return scene.elements.length !== before;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function hitTest(scene, x, y, tolerance = 6) {
  const els = scene?.elements || [];
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i];
    if (el.type === "arrow") {
      const r = resolveArrow(scene, el);
      if (distToSegment(x, y, r.x1, r.y1, r.x2, r.y2) <= Math.max(tolerance, num(el.strokeWidth, 2) + 4)) return el;
      continue;
    }
    if (el.type === "freehand") {
      const pts = el.points || [];
      const tol = Math.max(tolerance, num(el.strokeWidth, 2) + 4);
      if (pts.length === 1) {
        if (Math.hypot(x - pts[0][0], y - pts[0][1]) <= tol) return el;
      } else {
        for (let j = 1; j < pts.length; j++) {
          if (distToSegment(x, y, pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1]) <= tol) return el;
        }
      }
      continue;
    }
    const b = elementBounds(scene, el);
    if (x >= b.x - tolerance && x <= b.x + b.w + tolerance && y >= b.y - tolerance && y <= b.y + b.h + tolerance) return el;
  }
  return null;
}

function canonicalAnchor(a) {
  if (a && typeof a === "object" && a.id) return { id: String(a.id), side: a.side || "auto" };
  return { x: round1(a?.x), y: round1(a?.y) };
}

function canonicalElement(el) {
  switch (el.type) {
    case "rect": case "ellipse": case "diamond":
      return {
        id: String(el.id), type: el.type,
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        fill: String(el.fill || "transparent"),
        strokeWidth: round1(num(el.strokeWidth, 2)),
      };
    case "text":
      return {
        id: String(el.id), type: "text",
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        text: String(el.text ?? ""), fontSize: round1(Math.max(8, num(el.fontSize, 18))),
        fontWeight: el.fontWeight === "bold" ? "bold" : "normal",
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
      };
    case "freehand":
      return {
        id: String(el.id), type: "freehand",
        x: round1(el.x), y: round1(el.y), w: round1(Math.max(0, num(el.w))), h: round1(Math.max(0, num(el.h))),
        points: (el.points || []).map((p) => [round1(p[0]), round1(p[1])]),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        strokeWidth: round1(num(el.strokeWidth, 2.5)),
      };
    case "arrow":
      return {
        id: String(el.id), type: "arrow",
        from: canonicalAnchor(el.from), to: canonicalAnchor(el.to),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        strokeWidth: round1(num(el.strokeWidth, 2)),
      };
    case "link":
      return {
        id: String(el.id), type: "link",
        kind: el.kind === "database" ? "database" : "page",
        target: String(el.target || ""),
        label: String(el.label || ""),
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        stroke: String(el.stroke || DRAWING_DEFAULT_LINK_STROKE),
        fill: String(el.fill || DRAWING_DEFAULT_LINK_FILL),
      };
    default:
      return null;
  }
}

export function canonicalScene(scene) {
  const elements = (scene?.elements || []).map(canonicalElement).filter(Boolean);
  return { v: DRAWING_SCHEMA_VERSION, type: "drawing", elements };
}

export function serializeDrawingBlock(scene) {
  const json = JSON.stringify(canonicalScene(scene));
  const packed = compressToBase64(json);
  const chunks = [];
  for (let i = 0; i < packed.length; i += 256) chunks.push(packed.slice(i, i + 256));
  return chunks.join("\n\n");
}

export function parseDrawingBlock(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return emptyDrawing();
  let json = raw;
  if (!raw.startsWith("{")) {
    const packed = raw.replace(/\s+/g, "");
    const decompressed = decompressFromBase64(packed);
    if (!decompressed) return null;
    json = decompressed;
  }
  let obj;
  try { obj = JSON.parse(json); } catch { return null; }
  if (!obj || obj.type !== "drawing" || !Array.isArray(obj.elements)) return null;
  const scene = emptyDrawing();
  scene.elements = obj.elements.map(canonicalElement).filter(Boolean);
  return scene;
}
