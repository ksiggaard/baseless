// Drawing model for Baseless's own SVG drawing blocks. Pure (no DOM) so the
// geometry and compact markdown serialization are covered by node:test.
import { compressToBase64, decompressFromBase64 } from "./lz-string.js";

export const DRAWING_SCHEMA_VERSION = 1;
export const DRAWING_DEFAULT_STROKE = "default";
export const DRAWING_DEFAULT_LINK_FILL = "#eef2ff";
export const DRAWING_DEFAULT_LINK_STROKE = "#4b5cc4";
export const DRAWING_STROKE_WIDTHS = [1.5, 2.5, 4];
export const DRAWING_TEXT_SIZES = [14, 18, 26];
export const DRAWING_GRID_SIZE = 20;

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
function round2(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; }
export function normalizeOpacity(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return round2(Math.max(0, Math.min(1, n)));
}
export function normalizeRotation(deg) {
  let d = num(deg) % 360;
  if (d <= -180) d += 360;
  if (d > 180) d -= 360;
  return round1(d);
}
export function isShapeType(type) { return type === "rect" || type === "ellipse" || type === "diamond"; }
function normalizeStrokeStyle(v) { return v === "dashed" || v === "dotted" ? v : "solid"; }
function normalizeSloppiness(v) { const n = Number(v); return n === 0 || n === 2 ? n : 1; }
function normalizeRoute(v) { return v === "curved" || v === "orthogonal" ? v : "straight"; }
export function normalizeTextAlign(v) { return v === "left" || v === "right" ? v : "center"; }
function setConnectorTextFields(el, opts) {
  if (typeof opts.text === "string" && opts.text.trim()) {
    el.text = opts.text;
    el.fontSize = Math.max(8, num(opts.fontSize, 18));
    if (opts.fontWeight === "bold") el.fontWeight = "bold";
  }
}

/** Approximate word-wrap for shape-owned text (deterministic, no DOM metrics). */
export function wrapDrawingText(text, maxWidth, fontSize = 18) {
  const s = String(text ?? "");
  if (!s) return [];
  const charW = Math.max(1, num(fontSize, 18) * 0.56);
  const maxChars = Math.max(1, Math.floor(Math.max(1, num(maxWidth, 100)) / charW));
  const out = [];
  for (const para of s.split("\n")) {
    if (!para.length) { out.push(""); continue; }
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    const flush = () => { if (line) { out.push(line); line = ""; } };
    for (let word of words) {
      while (word.length > maxChars) {
        if (line) flush();
        out.push(word.slice(0, maxChars));
        word = word.slice(maxChars);
      }
      if (!word) continue;
      if (!line) line = word;
      else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
      else { flush(); line = word; }
    }
    if (line) out.push(line);
  }
  return out;
}

/** Wrapped lines / required height for text owned by a shape element. */
export function shapeTextLayout(el) {
  const text = String(el?.text ?? "");
  const fontSize = Math.max(8, num(el?.fontSize, 18));
  const fontWeight = el?.fontWeight === "bold" ? "bold" : "normal";
  const textAlign = normalizeTextAlign(el?.textAlign);
  const lineHeight = round1(fontSize * 1.22);
  const padding = 10;
  const maxWidth = Math.max(16, el?.type === "ellipse" ? num(el?.w) * 0.74 : el?.type === "diamond" ? num(el?.w) * 0.58 : num(el?.w) - padding * 2);
  const lines = wrapDrawingText(text, maxWidth, fontSize);
  const textHeight = lines.length * lineHeight;
  return { text, fontSize, fontWeight, textAlign, lineHeight, padding, maxWidth, lines, textHeight, requiredHeight: lines.length ? round1(textHeight + padding * 2) : 0 };
}

/** Grow a shape downwards (y and width unchanged) when its text needs more room. */
export function fitShapeText(el) {
  if (!el || !isShapeType(el.type) || !String(el.text ?? "").trim()) return false;
  const layout = shapeTextLayout(el);
  if (layout.requiredHeight > num(el.h)) {
    el.h = round1(layout.requiredHeight);
    return true;
  }
  return false;
}

/** Set text owned by a shape; keeps font size/style independent of shape scaling. */
export function setShapeText(scene, id, text, opts = {}) {
  const el = getElement(scene, id);
  if (!el || !isShapeType(el.type)) return false;
  const value = String(text ?? "");
  if (!value.trim()) {
    delete el.text; delete el.fontSize; delete el.fontWeight; delete el.textAlign;
    return true;
  }
  el.text = value;
  el.fontSize = Math.max(8, num(opts.fontSize ?? el.fontSize, 18));
  if ((opts.fontWeight ?? el.fontWeight) === "bold") el.fontWeight = "bold";
  else delete el.fontWeight;
  const align = normalizeTextAlign(opts.textAlign ?? el.textAlign);
  if (align === "center") delete el.textAlign; else el.textAlign = align;
  fitShapeText(el);
  return true;
}

function rotationOf(el) { return num(el?.rotation, 0); }
function rotateAround(x, y, cx, cy, deg) {
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  const dx = x - cx, dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}
function unrotateAround(x, y, cx, cy, deg) {
  return rotateAround(x, y, cx, cy, -deg);
}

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
    strokeWidth: num(opts.strokeWidth, 2.5),
    strokeStyle: normalizeStrokeStyle(opts.strokeStyle),
    sloppiness: normalizeSloppiness(opts.sloppiness),
    rounded: type === "rect" && opts.rounded === true,
  };
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  if (typeof opts.text === "string" && opts.text.trim()) {
    el.text = opts.text;
    el.fontSize = Math.max(8, num(opts.fontSize, 18));
    if (opts.fontWeight === "bold") el.fontWeight = "bold";
    const align = normalizeTextAlign(opts.textAlign);
    if (align !== "center") el.textAlign = align;
    fitShapeText(el);
  }
  const rot = normalizeRotation(opts.rotation);
  if (rot) el.rotation = rot;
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
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  const rot = normalizeRotation(opts.rotation);
  if (rot) el.rotation = rot;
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
    strokeStyle: normalizeStrokeStyle(opts.strokeStyle),
  };
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  const rot = normalizeRotation(opts.rotation);
  if (rot) el.rotation = rot;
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

function normalizeWaypoints(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const p of raw) {
    if (!p) continue;
    const x = Array.isArray(p) ? num(p[0], NaN) : num(p?.x, NaN);
    const y = Array.isArray(p) ? num(p[1], NaN) : num(p?.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push([round1(x), round1(y)]);
    if (out.length >= 64) break;
  }
  return out;
}

/** Signed perpendicular arch offset (px) for curved connectors; null = default arch. */
function normalizeArch(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(-2000, Math.min(2000, round1(n)));
}

export function addArrow(scene, opts = {}) {
  const from = normalizeAnchor(opts.from, { x: 0, y: 0 });
  const to = normalizeAnchor(opts.to, { x: 140, y: 0 });
  const el = {
    id: opts.id || newId(), type: "arrow",
    from, to,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    strokeWidth: num(opts.strokeWidth, 2.5),
    strokeStyle: normalizeStrokeStyle(opts.strokeStyle),
    sloppiness: normalizeSloppiness(opts.sloppiness),
    route: normalizeRoute(opts.route),
    headStart: opts.headStart === true,
    headEnd: opts.headEnd !== false,
  };
  const waypoints = normalizeWaypoints(opts.waypoints);
  if (waypoints.length) el.waypoints = waypoints;
  const arch = normalizeArch(opts.arch);
  if (arch != null && el.route === "curved") el.arch = arch;
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  setConnectorTextFields(el, opts);
  scene.elements.push(el);
  return el;
}

export function addLine(scene, opts = {}) {
  const from = normalizeAnchor(opts.from, { x: 0, y: 0 });
  const to = normalizeAnchor(opts.to, { x: 140, y: 0 });
  const el = {
    id: opts.id || newId(), type: "line",
    from, to,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    strokeWidth: num(opts.strokeWidth, 2.5),
    strokeStyle: normalizeStrokeStyle(opts.strokeStyle),
    sloppiness: normalizeSloppiness(opts.sloppiness),
    route: normalizeRoute(opts.route),
  };
  const waypoints = normalizeWaypoints(opts.waypoints);
  if (waypoints.length) el.waypoints = waypoints;
  const arch = normalizeArch(opts.arch);
  if (arch != null && el.route === "curved") el.arch = arch;
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  setConnectorTextFields(el, opts);
  scene.elements.push(el);
  return el;
}

/** Rebind or detach one endpoint of an arrow/line to a shape or free point. */
export function setConnectorEndpoint(scene, id, end, anchor) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return false;
  if (end !== "from" && end !== "to") return false;
  if (!anchor || typeof anchor !== "object") return false;
  el[end] = normalizeAnchor(anchor, { x: 0, y: 0 });
  return true;
}

/** Materialize the current rendered elbows as editable waypoints (stable drag indices). */
export function ensureConnectorWaypoints(scene, id) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return null;
  const pts = connectorPoints(scene, el);
  const interior = pts.slice(1, -1).map((p) => [round1(p[0]), round1(p[1])]);
  if (interior.length) el.waypoints = interior;
  else delete el.waypoints;
  return interior;
}

/** Move one elbow waypoint (used while dragging an elbow handle). */
export function setConnectorWaypoint(scene, id, index, point) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return false;
  const wp = normalizeWaypoints(el.waypoints);
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= wp.length) return false;
  const x = num(point?.x, NaN), y = num(point?.y, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  wp[i] = [round1(x), round1(y)];
  el.waypoints = wp;
  return true;
}

/** Insert a new waypoint at a segment's midpoint; returns the inserted index. */
export function insertConnectorWaypoint(scene, id, index, point) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return -1;
  let wp = normalizeWaypoints(el.waypoints);
  if (!wp.length) {
    const pts = connectorPoints(scene, el);
    wp = pts.slice(1, -1).map((p) => [round1(p[0]), round1(p[1])]);
  }
  const x = num(point?.x, NaN), y = num(point?.y, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  const n = Number(index);
  const at = Number.isInteger(n) ? Math.max(0, Math.min(wp.length, n)) : wp.length;
  wp.splice(at, 0, [round1(x), round1(y)]);
  el.waypoints = wp;
  return at;
}

export function clearConnectorWaypoints(scene, id) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return false;
  const had = Array.isArray(el.waypoints) && el.waypoints.length > 0;
  delete el.waypoints;
  return had;
}

export function setConnectorText(scene, id, text, opts = {}) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return false;
  const value = String(text ?? "");
  if (!value.trim()) { delete el.text; delete el.fontSize; delete el.fontWeight; return true; }
  el.text = value;
  el.fontSize = Math.max(8, num(opts.fontSize ?? el.fontSize, 18));
  if ((opts.fontWeight ?? el.fontWeight) === "bold") el.fontWeight = "bold";
  else delete el.fontWeight;
  return true;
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
  if (opts.opacity != null) el.opacity = normalizeOpacity(opts.opacity);
  const rot = normalizeRotation(opts.rotation);
  if (rot) el.rotation = rot;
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
  const c = centerOfBounds(b);
  const rot = rotationOf(el);
  let s = side || "auto";
  if (s === "auto" && toward) {
    const local = unrotateAround(toward.x, toward.y, c.x, c.y, rot);
    const dx = local.x - c.x;
    const dy = local.y - c.y;
    s = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : (dy >= 0 ? "bottom" : "top");
  }
  let p;
  switch (s) {
    case "top": p = { x: b.x + b.w / 2, y: b.y }; break;
    case "bottom": p = { x: b.x + b.w / 2, y: b.y + b.h }; break;
    case "left": p = { x: b.x, y: b.y + b.h / 2 }; break;
    case "right": p = { x: b.x + b.w, y: b.y + b.h / 2 }; break;
    default: p = c;
  }
  return rot ? rotateAround(p.x, p.y, c.x, c.y, rot) : p;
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

function orthogonalThrough(start, waypoints, end) {
  const chain = [start, ...waypoints, end];
  const out = [];
  let prevOrientation = null;
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], b = chain[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) continue;
    if (!out.length) out.push([a[0], a[1]]);
    else {
      const last = out[out.length - 1];
      if (Math.abs(last[0] - a[0]) > 1e-6 || Math.abs(last[1] - a[1]) > 1e-6) out.push([a[0], a[1]]);
    }
    if (Math.abs(dy) < 1e-6) {
      out.push([b[0], b[1]]);
      prevOrientation = "h";
    } else if (Math.abs(dx) < 1e-6) {
      out.push([b[0], b[1]]);
      prevOrientation = "v";
    } else {
      let first;
      if (prevOrientation === "h") first = "v";
      else if (prevOrientation === "v") first = "h";
      else first = Math.abs(dx) >= Math.abs(dy) ? "h" : "v";
      if (first === "h") {
        out.push([b[0], a[1]]);
        out.push([b[0], b[1]]);
        prevOrientation = "v";
      } else {
        out.push([a[0], b[1]]);
        out.push([b[0], b[1]]);
        prevOrientation = "h";
      }
    }
  }
  if (!out.length) return [[start[0], start[1]], [end[0], end[1]]];
  return out;
}

/** Polyline geometry for an arrow/line connector route (straight, arched, elbow). */
export function connectorPoints(scene, el) {
  const r = resolveArrow(scene, el);
  const route = normalizeRoute(el?.route);
  const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
  const len = Math.hypot(dx, dy);
  if (route === "curved" && len >= 2) {
    const stored = normalizeArch(el?.arch);
    const off = stored != null ? stored : Math.min(120, len * 0.35);
    const nx = dy / len, ny = -dx / len;
    const cx = (r.x1 + r.x2) / 2 + nx * off;
    const cy = (r.y1 + r.y2) / 2 + ny * off;
    const pts = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      pts.push([u * u * r.x1 + 2 * u * t * cx + t * t * r.x2, u * u * r.y1 + 2 * u * t * cy + t * t * r.y2]);
    }
    return pts;
  }
  if (route === "orthogonal" && len >= 1) {
    const waypoints = normalizeWaypoints(el?.waypoints);
    if (waypoints.length) return orthogonalThrough([r.x1, r.y1], waypoints, [r.x2, r.y2]);
    if (Math.abs(dy) < 1e-6 || Math.abs(dx) < 1e-6) return [[r.x1, r.y1], [r.x2, r.y2]];
    if (Math.abs(dx) >= Math.abs(dy)) {
      const mx = (r.x1 + r.x2) / 2;
      return [[r.x1, r.y1], [mx, r.y1], [mx, r.y2], [r.x2, r.y2]];
    }
    const my = (r.y1 + r.y2) / 2;
    return [[r.x1, r.y1], [r.x1, my], [r.x2, my], [r.x2, r.y2]];
  }
  return [[r.x1, r.y1], [r.x2, r.y2]];
}

/** Point on the rendered arch midpoint used by the draggable arch handle. */
export function connectorArchHandle(scene, elOrId) {
  const el = typeof elOrId === "string" ? getElement(scene, elOrId) : elOrId;
  if (!el) return { x: 0, y: 0 };
  const r = resolveArrow(scene || { elements: [el] }, el);
  const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
  const len = Math.hypot(dx, dy);
  const mx = (r.x1 + r.x2) / 2, my = (r.y1 + r.y2) / 2;
  if (len < 1) return { x: mx, y: my };
  const stored = normalizeArch(el.arch);
  const off = stored != null ? stored : Math.min(120, len * 0.35);
  const nx = dy / len, ny = -dx / len;
  return { x: mx + nx * off * 0.5, y: my + ny * off * 0.5 };
}

/** Steer a curved connector's arch so its midpoint passes through a world point. */
export function setConnectorArchFromPoint(scene, id, point) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line") || normalizeRoute(el.route) !== "curved") return false;
  const px = num(point?.x, NaN), py = num(point?.y, NaN);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  const r = resolveArrow(scene, el);
  const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return false;
  const mx = (r.x1 + r.x2) / 2, my = (r.y1 + r.y2) / 2;
  const nx = dy / len, ny = -dx / len;
  const offset = 2 * ((px - mx) * nx + (py - my) * ny);
  el.arch = Math.max(-2000, Math.min(2000, round1(offset)));
  return true;
}

export function resetConnectorArch(scene, id) {
  const el = getElement(scene, id);
  if (!el || (el.type !== "arrow" && el.type !== "line")) return false;
  const had = normalizeArch(el.arch) != null;
  delete el.arch;
  return had;
}

export function connectorTextMidpoint(scene, el) {
  const pts = connectorPoints(scene, el);
  if (!pts.length) return { x: 0, y: 0 };
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (total <= 0) return { x: pts[0][0], y: pts[0][1] };
  let remain = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (remain <= seg && seg > 0) {
      const t = remain / seg;
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
    }
    remain -= seg;
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1] };
}

export function elementBounds(scene, elOrId) {
  const el = typeof elOrId === "string" ? getElement(scene, elOrId) : elOrId;
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  if (el.type === "arrow" || el.type === "line") {
    const pts = connectorPoints(scene || { elements: [el] }, el);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  }
  return { x: num(el.x), y: num(el.y), w: Math.max(0, num(el.w)), h: Math.max(0, num(el.h)) };
}

export function elementWorldBounds(scene, elOrId) {
  const el = typeof elOrId === "string" ? getElement(scene, elOrId) : elOrId;
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  if (el.type === "arrow" || el.type === "line") return elementBounds(scene || { elements: [el] }, el);
  if (el.type === "freehand") {
    const pts = (el.points || []).map((p) => {
      if (!rotationOf(el)) return { x: num(p[0]), y: num(p[1]) };
      const c = { x: num(el.x) + num(el.w) / 2, y: num(el.y) + num(el.h) / 2 };
      return rotateAround(num(p[0]), num(p[1]), c.x, c.y, rotationOf(el));
    });
    if (!pts.length) return { x: num(el.x), y: num(el.y), w: 0, h: 0 };
    const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  const b = elementBounds(scene, el);
  const rot = rotationOf(el);
  if (!rot) return b;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const corners = [
    rotateAround(b.x, b.y, cx, cy, rot),
    rotateAround(b.x + b.w, b.y, cx, cy, rot),
    rotateAround(b.x + b.w, b.y + b.h, cx, cy, rot),
    rotateAround(b.x, b.y + b.h, cx, cy, rot),
  ];
  const xs = corners.map((p) => p.x), ys = corners.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function setRotation(scene, id, rotation) {
  const el = getElement(scene, id);
  if (!el || el.type === "arrow" || el.type === "line") return false;
  const rot = normalizeRotation(rotation);
  if (rot) el.rotation = rot; else delete el.rotation;
  return true;
}

/** Resize an element from a selection handle, accounting for rotation. `start`
 *  snapshots the original box (and freehand points) at drag start. */
export function resizeElementFromHandle(scene, id, handle, point, start = null) {
  const el = getElement(scene, id);
  if (!el || el.type === "arrow" || el.type === "line") return false;
  const orig = start || { x: num(el.x), y: num(el.y), w: clampSize(el.w), h: clampSize(el.h), rotation: rotationOf(el), points: el.points };
  const rot = num(orig.rotation);
  const cx = num(orig.x) + num(orig.w) / 2;
  const cy = num(orig.y) + num(orig.h) / 2;
  const local = rot ? unrotateAround(point.x, point.y, cx, cy, rot) : { x: point.x, y: point.y };
  const lx = local.x - cx, ly = local.y - cy;
  const hw = num(orig.w) / 2, hh = num(orig.h) / 2;
  const MIN = 16;
  let x0 = -hw, x1 = hw, y0 = -hh, y1 = hh;
  if (handle.includes("w")) x0 = Math.min(x1 - MIN, lx);
  if (handle.includes("e")) x1 = Math.max(x0 + MIN, lx);
  if (handle.includes("n")) y0 = Math.min(y1 - MIN, ly);
  if (handle.includes("s")) y1 = Math.max(y0 + MIN, ly);
  const nw = Math.max(MIN, x1 - x0), nh = Math.max(MIN, y1 - y0);
  const lcx = (x0 + x1) / 2, lcy = (y0 + y1) / 2;
  const worldCenter = rot ? rotateAround(cx + lcx, cy + lcy, cx, cy, rot) : { x: cx + lcx, y: cy + lcy };
  const nx = worldCenter.x - nw / 2, ny = worldCenter.y - nh / 2;
  if (el.type === "freehand") {
    const oldPts = orig.points || el.points || [];
    const sx = orig.w ? nw / num(orig.w) : 1;
    const sy = orig.h ? nh / num(orig.h) : 1;
    const oldX0 = -hw, oldY0 = -hh;
    // New local coordinates are relative to the old center, then converted to
    // unrotated coordinates around the new center so the rotation pivot follows.
    const newPoints = oldPts.map((p) => {
      const plx = num(p[0]) - cx, ply = num(p[1]) - cy;
      const newLocal = { x: x0 + (plx - oldX0) * sx, y: y0 + (ply - oldY0) * sy };
      return [worldCenter.x + (newLocal.x - lcx), worldCenter.y + (newLocal.y - lcy)];
    });
    el.x = round1(nx); el.y = round1(ny); el.w = round1(nw); el.h = round1(nh);
    el.points = newPoints.map((pt) => [round1(pt[0]), round1(pt[1])]);
  } else {
    el.x = round1(nx); el.y = round1(ny); el.w = round1(nw); el.h = round1(nh);
    if (isShapeType(el.type) && el.text) fitShapeText(el);
  }
  return true;
}

export function moveElement(scene, id, dx, dy) {
  const el = getElement(scene, id);
  if (!el) return false;
  dx = num(dx); dy = num(dy);
  if (el.type === "arrow" || el.type === "line") {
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
  if (!el || el.type === "arrow" || el.type === "line") return false;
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

/** Reorder elements on the z-axis. Later elements paint on top. */
export function arrangeElements(scene, ids, action) {
  const els = Array.isArray(scene?.elements) ? scene.elements : null;
  if (!els || !els.length) return false;
  const list = Array.isArray(ids) ? ids : [ids];
  const selected = new Set(list.filter((id) => id != null).map((id) => String(id)));
  if (!selected.size) return false;
  const isSelected = (el) => selected.has(String(el.id));
  if (!els.some(isSelected)) return false;
  const before = els.map((el) => el.id).join("\u0000");
  let next;
  if (action === "front" || action === "back") {
    const picked = els.filter(isSelected);
    const rest = els.filter((el) => !isSelected(el));
    next = action === "front" ? [...rest, ...picked] : [...picked, ...rest];
  } else if (action === "forward") {
    next = els.slice();
    for (let i = next.length - 2; i >= 0; i--) {
      if (isSelected(next[i]) && !isSelected(next[i + 1])) {
        [next[i], next[i + 1]] = [next[i + 1], next[i]];
      }
    }
  } else if (action === "backward") {
    next = els.slice();
    for (let i = 1; i < next.length; i++) {
      if (isSelected(next[i]) && !isSelected(next[i - 1])) {
        [next[i], next[i - 1]] = [next[i - 1], next[i]];
      }
    }
  } else {
    return false;
  }
  if (next.map((el) => el.id).join("\u0000") === before) return false;
  scene.elements = next;
  return true;
}

export function bringToFront(scene, ids) { return arrangeElements(scene, ids, "front"); }
export function bringForward(scene, ids) { return arrangeElements(scene, ids, "forward"); }
export function sendBackward(scene, ids) { return arrangeElements(scene, ids, "backward"); }
export function sendToBack(scene, ids) { return arrangeElements(scene, ids, "back"); }

export function deleteElement(scene, id) {
  const before = scene.elements.length;
  scene.elements = scene.elements.filter((e) => {
    if (e.id === id) return false;
    if ((e.type === "arrow" || e.type === "line") && (e.from?.id === id || e.to?.id === id)) return false;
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
    if (el.type === "arrow" || el.type === "line") {
      const pts = connectorPoints(scene, el);
      const tol = Math.max(tolerance, num(el.strokeWidth, 2.5) + 4);
      let hit = false;
      for (let j = 1; j < pts.length; j++) {
        if (distToSegment(x, y, pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1]) <= tol) { hit = true; break; }
      }
      if (hit) return el;
      continue;
    }
    const rot = rotationOf(el);
    const b = elementBounds(scene, el);
    const center = centerOfBounds(b);
    const local = rot ? unrotateAround(x, y, center.x, center.y, rot) : { x, y };
    const lx = local.x, ly = local.y;
    if (el.type === "freehand") {
      const pts = el.points || [];
      const tol = Math.max(tolerance, num(el.strokeWidth, 2.5) + 4);
      if (pts.length === 1) {
        if (Math.hypot(lx - pts[0][0], ly - pts[0][1]) <= tol) return el;
      } else {
        for (let j = 1; j < pts.length; j++) {
          if (distToSegment(lx, ly, pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1]) <= tol) return el;
        }
      }
      continue;
    }
    if (lx >= b.x - tolerance && lx <= b.x + b.w + tolerance && ly >= b.y - tolerance && ly <= b.y + b.h + tolerance) return el;
  }
  return null;
}

/** Canvas color mode: fixed light/dark or follow the active app theme. */
export function normalizeDrawingColorMode(v) {
  return v === "light" || v === "dark" ? v : "theme";
}
export function setDrawingColorMode(scene, mode) {
  const value = normalizeDrawingColorMode(mode);
  if (value === "theme") delete scene.colorMode;
  else scene.colorMode = value;
  return value;
}
export function setDrawingGrid(scene, on) {
  if (on) scene.grid = true;
  else delete scene.grid;
  return !!on;
}
export function setDrawingSnap(scene, on) {
  if (on) scene.snap = true;
  else delete scene.snap;
  return !!on;
}
/** Set whether an inline drawing block opts into the near-full-width layout. */
export function setDrawingFullWidth(scene, on) {
  if (on) scene.full_width = true;
  else delete scene.full_width;
  return !!on;
}
export function snapToGrid(value, size = DRAWING_GRID_SIZE) {
  const step = Math.max(1, num(size, DRAWING_GRID_SIZE));
  const snapped = Math.round(num(value) / step) * step;
  return snapped === 0 ? 0 : snapped;
}
export function snapPointToGrid(xOrPoint, yOrSize, size = DRAWING_GRID_SIZE) {
  if (xOrPoint && typeof xOrPoint === "object") {
    const step = yOrSize == null ? size : num(yOrSize, DRAWING_GRID_SIZE);
    return { x: snapToGrid(xOrPoint.x, step), y: snapToGrid(xOrPoint.y, step) };
  }
  return { x: snapToGrid(xOrPoint, size), y: snapToGrid(yOrSize, size) };
}

/** Normalise an optional reference to an existing drawing block. */
export function normalizeDrawingRef(ref) {
  if (!ref || typeof ref !== "object") return null;
  const pageId = typeof ref.pageId === "string" ? ref.pageId.trim() : "";
  if (!pageId) return null;
  return { pageId, blockIndex: Math.max(0, Math.trunc(num(ref.blockIndex, 0))) };
}
export function setDrawingRef(scene, ref) {
  const normalized = normalizeDrawingRef(ref);
  if (normalized) scene.ref = normalized;
  else delete scene.ref;
  return normalized;
}
export function drawingRefKey(ref) {
  const r = normalizeDrawingRef(ref);
  return r ? `${r.pageId}:${r.blockIndex}` : "";
}

/** Normalise an optional crop frame {x,y,w,h} stored in the scene. */
export function normalizeCrop(rect) {
  if (!rect || typeof rect !== "object") return null;
  const w = round1(Math.max(0, num(rect.w)));
  const h = round1(Math.max(0, num(rect.h)));
  if (w < 1 || h < 1) return null;
  return { x: round1(num(rect.x)), y: round1(num(rect.y)), w, h };
}

/** Set (or clear, with null) the inline crop frame for a drawing scene. */
export function setDrawingCrop(scene, rect) {
  const crop = normalizeCrop(rect);
  if (crop) scene.crop = crop;
  else delete scene.crop;
  return crop;
}

/** Element ids whose world bounds intersect a marquee rectangle. */
export function elementsInRect(scene, rect) {
  const x = num(rect?.x), y = num(rect?.y);
  const w = Math.max(0, num(rect?.w)), h = Math.max(0, num(rect?.h));
  const x2 = x + w, y2 = y + h;
  return (scene?.elements || []).filter((el) => {
    const b = elementWorldBounds(scene, el);
    return b.x <= x2 && b.x + b.w >= x && b.y <= y2 && b.y + b.h >= y;
  }).map((e) => e.id);
}

function canonicalAnchor(a) {
  if (a && typeof a === "object" && a.id) return { id: String(a.id), side: a.side || "auto" };
  return { x: round1(a?.x), y: round1(a?.y) };
}

function addCanonicalRotation(obj, el) {
  const rot = normalizeRotation(el.rotation);
  if (rot) obj.rotation = rot;
  if (el.opacity != null) {
    const op = normalizeOpacity(el.opacity);
    if (op !== 1) obj.opacity = op;
  }
  return obj;
}
function addCanonicalOpacity(obj, el) {
  if (el.opacity != null) {
    const op = normalizeOpacity(el.opacity);
    if (op !== 1) obj.opacity = op;
  }
  return obj;
}

function canonicalElement(el) {
  switch (el.type) {
    case "rect": case "ellipse": case "diamond": {
      const obj = {
        id: String(el.id), type: el.type,
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        fill: String(el.fill || "transparent"),
        strokeWidth: round1(num(el.strokeWidth, 2.5)),
      };
      if (normalizeStrokeStyle(el.strokeStyle) !== "solid") obj.strokeStyle = normalizeStrokeStyle(el.strokeStyle);
      if (normalizeSloppiness(el.sloppiness) !== 1) obj.sloppiness = normalizeSloppiness(el.sloppiness);
      if (el.type === "rect" && el.rounded === true) obj.rounded = true;
      if (typeof el.text === "string" && el.text.trim()) {
        obj.text = el.text;
        obj.fontSize = round1(Math.max(8, num(el.fontSize, 18)));
        if (el.fontWeight === "bold") obj.fontWeight = "bold";
        const align = normalizeTextAlign(el.textAlign);
        if (align !== "center") obj.textAlign = align;
      }
      return addCanonicalRotation(obj, el);
    }
    case "text":
      return addCanonicalRotation({
        id: String(el.id), type: "text",
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        text: String(el.text ?? ""), fontSize: round1(Math.max(8, num(el.fontSize, 18))),
        fontWeight: el.fontWeight === "bold" ? "bold" : "normal",
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
      }, el);
    case "freehand":
      {
        const obj = {
          id: String(el.id), type: "freehand",
          x: round1(el.x), y: round1(el.y), w: round1(Math.max(0, num(el.w))), h: round1(Math.max(0, num(el.h))),
          points: (el.points || []).map((p) => [round1(p[0]), round1(p[1])]),
          stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
          strokeWidth: round1(num(el.strokeWidth, 2.5)),
        };
        if (normalizeStrokeStyle(el.strokeStyle) !== "solid") obj.strokeStyle = normalizeStrokeStyle(el.strokeStyle);
        return addCanonicalRotation(obj, el);
      }
    case "arrow": case "line": {
      const obj = {
        id: String(el.id), type: el.type,
        from: canonicalAnchor(el.from), to: canonicalAnchor(el.to),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        strokeWidth: round1(num(el.strokeWidth, 2.5)),
      };
      if (normalizeStrokeStyle(el.strokeStyle) !== "solid") obj.strokeStyle = normalizeStrokeStyle(el.strokeStyle);
      if (normalizeSloppiness(el.sloppiness) !== 1) obj.sloppiness = normalizeSloppiness(el.sloppiness);
      if (normalizeRoute(el.route) !== "straight") obj.route = normalizeRoute(el.route);
      if (normalizeRoute(el.route) === "orthogonal") {
        const wp = normalizeWaypoints(el.waypoints);
        if (wp.length) obj.waypoints = wp;
      }
      if (normalizeRoute(el.route) === "curved") {
        const arch = normalizeArch(el.arch);
        if (arch != null) obj.arch = arch;
      }
      if (el.type === "arrow") {
        if (el.headStart === true) obj.headStart = true;
        if (el.headEnd === false) obj.headEnd = false;
      }
      if (typeof el.text === "string" && el.text.trim()) {
        obj.text = el.text;
        obj.fontSize = round1(Math.max(8, num(el.fontSize, 18)));
        if (el.fontWeight === "bold") obj.fontWeight = "bold";
      }
      return addCanonicalOpacity(obj, el);
    }
    case "link":
      return addCanonicalRotation({
        id: String(el.id), type: "link",
        kind: el.kind === "database" ? "database" : "page",
        target: String(el.target || ""),
        label: String(el.label || ""),
        x: round1(el.x), y: round1(el.y), w: round1(clampSize(el.w)), h: round1(clampSize(el.h)),
        stroke: String(el.stroke || DRAWING_DEFAULT_LINK_STROKE),
        fill: String(el.fill || DRAWING_DEFAULT_LINK_FILL),
      }, el);
    default:
      return null;
  }
}

export function canonicalScene(scene) {
  const elements = (scene?.elements || []).map(canonicalElement).filter(Boolean);
  const out = { v: DRAWING_SCHEMA_VERSION, type: "drawing", elements };
  const colorMode = normalizeDrawingColorMode(scene?.colorMode);
  if (colorMode !== "theme") out.colorMode = colorMode;
  if (scene?.grid === true) out.grid = true;
  if (scene?.snap === true) out.snap = true;
  if (scene?.full_width === true) out.full_width = true;
  const ref = normalizeDrawingRef(scene?.ref);
  if (ref) out.ref = ref;
  const crop = normalizeCrop(scene?.crop);
  if (crop) out.crop = crop;
  return out;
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
  const ref = normalizeDrawingRef(obj?.ref);
  if (!obj || obj.type !== "drawing" || (!Array.isArray(obj.elements) && !ref)) return null;
  const scene = emptyDrawing();
  scene.elements = Array.isArray(obj.elements) ? obj.elements.map(canonicalElement).filter(Boolean) : [];
  if (obj.colorMode === "light" || obj.colorMode === "dark") scene.colorMode = obj.colorMode;
  if (obj.grid === true) scene.grid = true;
  if (obj.snap === true) scene.snap = true;
  if (obj.full_width === true) scene.full_width = true;
  if (ref) scene.ref = ref;
  const crop = normalizeCrop(obj.crop);
  if (crop) scene.crop = crop;
  return scene;
}
