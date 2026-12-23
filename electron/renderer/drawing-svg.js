// Pure SVG renderer for drawing scenes. Shared by the editor and SVG export.
import { elementBounds, resolveArrow } from "./drawing-model.js";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function r1(n) { const v = Number(n); return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; }
function px(n) { return r1(n); }

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jitterPoint(x, y, rng, amount) {
  return [px(x + (rng() - 0.5) * amount), px(y + (rng() - 0.5) * amount)];
}

function openPath(points) {
  if (!points.length) return "";
  return `M ${points[0][0]} ${points[0][1]}` + points.slice(1).map((p) => ` L ${p[0]} ${p[1]}`).join("");
}

function smoothPath(points) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${px(points[0][0])} ${px(points[0][1])} L ${px(points[0][0] + 0.1)} ${px(points[0][1])}`;
  let d = `M ${px(points[0][0])} ${px(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q ${px(points[i][0])} ${px(points[i][1])} ${px(mx)} ${px(my)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${px(last[0])} ${px(last[1])}`;
  return d;
}

function shapePoints(el, rng, jitter) {
  const { x, y, w, h } = el;
  if (el.type === "ellipse") {
    const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2;
    const pts = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      pts.push(jitterPoint(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, rng, jitter));
    }
    pts.push(pts[0]);
    return pts;
  }
  if (el.type === "diamond") {
    return [
      jitterPoint(x + w / 2, y, rng, jitter),
      jitterPoint(x + w, y + h / 2, rng, jitter),
      jitterPoint(x + w / 2, y + h, rng, jitter),
      jitterPoint(x, y + h / 2, rng, jitter),
      jitterPoint(x + w / 2, y, rng, jitter),
    ];
  }
  return [
    jitterPoint(x, y, rng, jitter),
    jitterPoint(x + w, y, rng, jitter),
    jitterPoint(x + w, y + h, rng, jitter),
    jitterPoint(x, y + h, rng, jitter),
    jitterPoint(x, y, rng, jitter),
  ];
}

function renderShape(el) {
  const rng = mulberry32(hashString(el.id || "shape"));
  const jitter = Math.min(4.5, Math.max(1.2, Math.min(el.w, el.h) / 32));
  const pts = shapePoints(el, rng, jitter);
  const path = el.type === "ellipse" ? smoothPath(pts) : openPath(pts);
  let fillShape = "";
  if (el.fill && el.fill !== "transparent" && el.fill !== "none") {
    if (el.type === "ellipse") {
      fillShape = `<ellipse cx="${px(el.x + el.w / 2)}" cy="${px(el.y + el.h / 2)}" rx="${px(el.w / 2)}" ry="${px(el.h / 2)}" fill="${esc(el.fill)}" stroke="none"/>`;
    } else if (el.type === "diamond") {
      fillShape = `<polygon points="${px(el.x + el.w / 2)},${px(el.y)} ${px(el.x + el.w)},${px(el.y + el.h / 2)} ${px(el.x + el.w / 2)},${px(el.y + el.h)} ${px(el.x)},${px(el.y + el.h / 2)}" fill="${esc(el.fill)}" stroke="none"/>`;
    } else {
      fillShape = `<rect x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}" fill="${esc(el.fill)}" stroke="none"/>`;
    }
  }
  return `${fillShape}<path d="${path}" fill="none" stroke="${esc(el.stroke)}" stroke-width="${px(el.strokeWidth ?? 2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function renderText(el) {
  const fs = Number(el.fontSize) || 18;
  const weight = el.fontWeight === "bold" ? "700" : "400";
  const lines = String(el.text ?? "").split("\n");
  const x = px(el.x + 4);
  const firstY = px(el.y + fs);
  const tspans = lines.map((line, i) =>
    `<tspan x="${x}" ${i === 0 ? 'dy="0"' : `dy="${px(fs * 1.3)}"`}>${esc(line)}</tspan>`).join("");
  return `<text x="${x}" y="${firstY}" font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${px(fs)}" font-weight="${weight}" fill="${esc(el.stroke)}">${tspans}</text>`;
}

function renderFreehand(el) {
  return `<path d="${smoothPath(el.points || [])}" fill="none" stroke="${esc(el.stroke)}" stroke-width="${px(el.strokeWidth ?? 2.5)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function renderArrow(scene, el) {
  const r = resolveArrow(scene, el);
  const angle = Math.atan2(r.y2 - r.y1, r.x2 - r.x1);
  const head = 11;
  const spread = 0.48;
  const hx1 = r.x2 - head * Math.cos(angle - spread);
  const hy1 = r.y2 - head * Math.sin(angle - spread);
  const hx2 = r.x2 - head * Math.cos(angle + spread);
  const hy2 = r.y2 - head * Math.sin(angle + spread);
  const sw = px(el.strokeWidth ?? 2);
  return `<path d="M ${px(r.x1)} ${px(r.y1)} L ${px(r.x2)} ${px(r.y2)}" fill="none" stroke="${esc(el.stroke)}" stroke-width="${sw}" stroke-linecap="round"/>` +
    `<polygon class="drawing-arrow-head" points="${px(r.x2)},${px(r.y2)} ${px(hx1)},${px(hy1)} ${px(hx2)},${px(hy2)}" fill="${esc(el.stroke)}"/>`;
}

function fitText(text, maxChars) {
  const s = String(text || "");
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 1))}…` : s;
}

function renderLink(el, resolveLink) {
  const info = typeof resolveLink === "function" ? resolveLink(el.kind, el.target) : null;
  const title = fitText((info && info.title) || el.label || el.target, Math.max(6, Math.floor((el.w - 24) / 7.4)));
  const kindLabel = el.kind === "database" ? "DATABASE" : "PAGE";
  return `<rect x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}" rx="9" fill="${esc(el.fill)}" stroke="${esc(el.stroke)}" stroke-width="1.6"/>` +
    `<text x="${px(el.x + 12)}" y="${px(el.y + 18)}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="9" font-weight="700" letter-spacing="0.7" fill="${esc(el.stroke)}">${kindLabel}</text>` +
    `<text x="${px(el.x + 12)}" y="${px(el.y + 39)}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="600" fill="var(--drawing-ink, #1e1e1e)">${esc(title)}</text>`;
}

function renderSelection(el, scene) {
  const b = elementBounds(scene, el);
  const pad = 5;
  const x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2;
  let out = `<rect class="drawing-selection" x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="none" stroke="#6f8cff" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`;
  if (el.type !== "arrow") {
    const corners = [
      ["nw", x, y], ["ne", x + w, y], ["se", x + w, y + h], ["sw", x, y + h],
    ];
    for (const [name, cx, cy] of corners) {
      out += `<circle class="drawing-handle" data-handle="${name}" cx="${px(cx)}" cy="${px(cy)}" r="5" fill="#ffffff" stroke="#6f8cff" stroke-width="1.5"/>`;
    }
  }
  return out;
}

export function svgExportBounds(scene) {
  const els = scene?.elements || [];
  if (!els.length) return { x: 0, y: 0, w: 400, h: 240 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of els) {
    const b = elementBounds(scene, el);
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 400, h: 240 };
  const pad = 24;
  return { x: minX - pad, y: minY - pad, w: Math.max(1, maxX - minX + pad * 2), h: Math.max(1, maxY - minY + pad * 2) };
}

export function renderDrawingSvg(scene, opts = {}) {
  const exportMode = opts.exportMode === true;
  const view = exportMode ? svgExportBounds(scene) : (opts.view || { x: 0, y: 0, w: 1000, h: 560 });
  const selectedId = exportMode ? null : opts.selectedId || null;
  const elements = Array.isArray(scene?.elements) ? scene.elements : [];
  const body = [];
  if (exportMode) {
    body.push(`<rect x="${px(view.x)}" y="${px(view.y)}" width="${px(view.w)}" height="${px(view.h)}" fill="#fffdf8"/>`);
  }
  for (const el of elements) {
    let inner = "";
    if (el.type === "rect" || el.type === "ellipse" || el.type === "diamond") inner = renderShape(el);
    else if (el.type === "text") inner = renderText(el);
    else if (el.type === "freehand") inner = renderFreehand(el);
    else if (el.type === "arrow") inner = renderArrow(scene, el);
    else if (el.type === "link") inner = renderLink(el, opts.resolveLink);
    if (selectedId && el.id === selectedId) inner += renderSelection(el, scene);
    const selected = selectedId && el.id === selectedId && !exportMode ? ' data-selected="true"' : "";
    const linkAttrs = el.type === "link" ? ` data-link-kind="${esc(el.kind)}" data-link-target="${esc(el.target)}"` : "";
    body.push(`<g data-element-id="${esc(el.id)}"${linkAttrs}${selected}>${inner}</g>`);
  }
  const box = `${px(view.x)} ${px(view.y)} ${px(view.w)} ${px(view.h)}`;
  if (exportMode) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${px(view.w)}" height="${px(view.h)}">${body.join("")}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMidYMid meet" class="drawing-svg" data-drawing-svg="1">${body.join("")}</svg>`;
}
