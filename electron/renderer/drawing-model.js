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
export function normalizeRotation(deg) {
  let d = num(deg) % 360;
  if (d <= -180) d += 360;
  if (d > 180) d -= 360;
  return round1(d);
}
export function isShapeType(type) { return type === "rect" || type === "ellipse" || type === "diamond"; }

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
  const lineHeight = round1(fontSize * 1.22);
  const padding = 10;
  const maxWidth = Math.max(16, el?.type === "ellipse" ? num(el?.w) * 0.74 : el?.type === "diamond" ? num(el?.w) * 0.58 : num(el?.w) - padding * 2);
  const lines = wrapDrawingText(text, maxWidth, fontSize);
  const textHeight = lines.length * lineHeight;
  return { text, fontSize, fontWeight, lineHeight, padding, maxWidth, lines, textHeight, requiredHeight: lines.length ? round1(textHeight + padding * 2) : 0 };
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
    delete el.text; delete el.fontSize; delete el.fontWeight;
    return true;
  }
  el.text = value;
  el.fontSize = Math.max(8, num(opts.fontSize ?? el.fontSize, 18));
  if ((opts.fontWeight ?? el.fontWeight) === "bold") el.fontWeight = "bold";
  else delete el.fontWeight;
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
    strokeWidth: num(opts.strokeWidth, 2),
  };
  if (typeof opts.text === "string" && opts.text.trim()) {
    el.text = opts.text;
    el.fontSize = Math.max(8, num(opts.fontSize, 18));
    if (opts.fontWeight === "bold") el.fontWeight = "bold";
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
  };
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

export function addLine(scene, opts = {}) {
  const from = normalizeAnchor(opts.from, { x: 0, y: 0 });
  const to = normalizeAnchor(opts.to, { x: 140, y: 0 });
  const el = {
    id: opts.id || newId(), type: "line",
    from, to,
    stroke: opts.stroke || DRAWING_DEFAULT_STROKE,
    strokeWidth: num(opts.strokeWidth, 2),
  };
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

export function elementBounds(scene, elOrId) {
  const el = typeof elOrId === "string" ? getElement(scene, elOrId) : elOrId;
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  if (el.type === "arrow" || el.type === "line") {
    const r = resolveArrow(scene || { elements: [el] }, el);
    const x = Math.min(r.x1, r.x2), y = Math.min(r.y1, r.y2);
    return { x, y, w: Math.max(1, Math.abs(r.x2 - r.x1)), h: Math.max(1, Math.abs(r.y2 - r.y1)) };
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
      const r = resolveArrow(scene, el);
      if (distToSegment(x, y, r.x1, r.y1, r.x2, r.y2) <= Math.max(tolerance, num(el.strokeWidth, 2) + 4)) return el;
      continue;
    }
    const rot = rotationOf(el);
    const b = elementBounds(scene, el);
    const center = centerOfBounds(b);
    const local = rot ? unrotateAround(x, y, center.x, center.y, rot) : { x, y };
    const lx = local.x, ly = local.y;
    if (el.type === "freehand") {
      const pts = el.points || [];
      const tol = Math.max(tolerance, num(el.strokeWidth, 2) + 4);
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

function canonicalAnchor(a) {
  if (a && typeof a === "object" && a.id) return { id: String(a.id), side: a.side || "auto" };
  return { x: round1(a?.x), y: round1(a?.y) };
}

function addCanonicalRotation(obj, el) {
  const rot = normalizeRotation(el.rotation);
  if (rot) obj.rotation = rot;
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
        strokeWidth: round1(num(el.strokeWidth, 2)),
      };
      if (typeof el.text === "string" && el.text.trim()) {
        obj.text = el.text;
        obj.fontSize = round1(Math.max(8, num(el.fontSize, 18)));
        if (el.fontWeight === "bold") obj.fontWeight = "bold";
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
      return addCanonicalRotation({
        id: String(el.id), type: "freehand",
        x: round1(el.x), y: round1(el.y), w: round1(Math.max(0, num(el.w))), h: round1(Math.max(0, num(el.h))),
        points: (el.points || []).map((p) => [round1(p[0]), round1(p[1])]),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        strokeWidth: round1(num(el.strokeWidth, 2.5)),
      }, el);
    case "arrow": case "line":
      return {
        id: String(el.id), type: el.type,
        from: canonicalAnchor(el.from), to: canonicalAnchor(el.to),
        stroke: String(el.stroke || DRAWING_DEFAULT_STROKE),
        strokeWidth: round1(num(el.strokeWidth, 2)),
      };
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
