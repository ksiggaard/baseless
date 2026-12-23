// Pure SVG renderer for drawing scenes. Shared by the editor and SVG export.
import { elementBounds, elementWorldBounds, resolveArrow, shapeTextLayout } from "./drawing-model.js";
import { DRAWING_FONT_CSS, DRAWING_FONT_FAMILY } from "./drawing-font.js";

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
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const wobble = 1 + (rng() - 0.5) * Math.min(0.025, jitter / Math.max(24, Math.min(rx, ry) * 2.2));
      pts.push(jitterPoint(cx + Math.cos(a) * rx * wobble, cy + Math.sin(a) * ry * wobble, rng, jitter));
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

/** Break straight edges into slightly wavy hand-drawn segments. */
function roughPolyline(points, rng, amount) {
  if (points.length < 2) return "";
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const steps = Math.max(2, Math.min(6, Math.round(len / 45)));
    if (i === 0) out.push([px(a[0]), px(a[1])]);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      // The endpoint stays anchored; interior points wobble gently.
      const edge = k === steps ? 0 : amount * 0.65;
      const off = (rng() - 0.5) * 2 * edge;
      out.push([px(a[0] + dx * t + nx * off), px(a[1] + dy * t + ny * off)]);
    }
  }
  return out;
}

function sketchPath(points) {
  return `M ${points[0][0]} ${points[0][1]}` + points.slice(1).map((p) => ` L ${p[0]} ${p[1]}`).join("");
}

function renderShapeText(el) {
  const layout = shapeTextLayout(el);
  if (!layout.lines.length) return "";
  const cx = px(el.x + el.w / 2);
  const top = el.y + Math.max(layout.padding, (el.h - layout.textHeight) / 2);
  const firstY = px(top + layout.fontSize * 0.92);
  const weight = layout.fontWeight === "bold" ? "700" : "400";
  const tspans = layout.lines.map((line, i) =>
    `<tspan x="${cx}" y="${px(top + layout.fontSize * 0.92 + i * layout.lineHeight)}">${esc(line)}</tspan>`).join("");
  return `<text class="drawing-shape-text" text-anchor="middle" font-family="${DRAWING_FONT_FAMILY}" font-size="${px(layout.fontSize)}" font-weight="${weight}" fill="${esc(el.stroke)}">${tspans}</text>`;
}

function renderShape(el) {
  const rng = mulberry32(hashString(el.id || "shape"));
  const jitter = Math.min(3.0, Math.max(0.9, Math.min(el.w, el.h) / 45));
  const pass = (j) => {
    const pts = shapePoints(el, rng, j);
    if (el.type === "ellipse") return smoothPath(pts);
    return sketchPath(roughPolyline(pts, rng, j));
  };
  const d1 = pass(jitter);
  const d2 = pass(jitter * 0.5);
  const sw = px(el.strokeWidth ?? 2);
  const strokeAttrs = `fill="none" stroke="${esc(el.stroke)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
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
  return `${fillShape}<path class="drawing-sketch" d="${d1}" ${strokeAttrs} stroke-width="${px(sw * 1.1)}"/><path class="drawing-sketch drawing-sketch-second" d="${d2}" ${strokeAttrs} opacity="0.42"/>${renderShapeText(el)}`;
}

function renderText(el) {
  const fs = Number(el.fontSize) || 18;
  const weight = el.fontWeight === "bold" ? "700" : "400";
  const lines = String(el.text ?? "").split("\n");
  const x = px(el.x + 4);
  const firstY = px(el.y + fs);
  const tspans = lines.map((line, i) =>
    `<tspan x="${x}" ${i === 0 ? 'dy="0"' : `dy="${px(fs * 1.3)}"`}>${esc(line)}</tspan>`).join("");
  return `<rect class="drawing-text-hit" x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}" fill="transparent" stroke="none"/>` +
    `<text x="${x}" y="${firstY}" font-family="${DRAWING_FONT_FAMILY}" font-size="${px(fs)}" font-weight="${weight}" fill="${esc(el.stroke)}">${tspans}</text>`;
}

function renderFreehand(el) {
  return `<path d="${smoothPath(el.points || [])}" fill="none" stroke="${esc(el.stroke)}" stroke-width="${px(el.strokeWidth ?? 2.5)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function roughConnectorPath(x1, y1, x2, y2, rng, amount) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return `M ${px(x1)} ${px(y1)} L ${px(x2)} ${px(y2)}`;
  const nx = -dy / len, ny = dx / len;
  const steps = Math.max(3, Math.min(8, Math.round(len / 42)));
  const bow = Math.min(1.4, len * 0.006) * (rng() - 0.5);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let off = 0;
    if (i > 0 && i < steps) {
      off = (rng() - 0.5) * 2 * amount + Math.sin(t * Math.PI) * bow;
    }
    pts.push([px(x1 + dx * t + nx * off), px(y1 + dy * t + ny * off)]);
  }
  return sketchPath(pts);
}

function renderConnectorStrokes(el, r, classes) {
  const len = Math.hypot(r.x2 - r.x1, r.y2 - r.y1);
  const amount = Math.max(0.5, Math.min(1.1, len / 300));
  const rng = mulberry32(hashString(el.id || "connector"));
  const d1 = roughConnectorPath(r.x1, r.y1, r.x2, r.y2, rng, amount);
  const d2 = roughConnectorPath(r.x1, r.y1, r.x2, r.y2, rng, amount * 0.55);
  const sw = px(el.strokeWidth ?? 2);
  const attrs = `fill="none" stroke="${esc(el.stroke)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  return `<path class="drawing-connector-hit" d="${d1}" fill="none" stroke="transparent" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" pointer-events="stroke"/>` +
    `<path class="drawing-sketch drawing-connector ${classes}" d="${d1}" ${attrs}/>` +
    `<path class="drawing-sketch drawing-sketch-second drawing-connector ${classes}-second" d="${d2}" ${attrs} opacity="0.42"/>`;
}

function renderArrowHead(el, r) {
  const angle = Math.atan2(r.y2 - r.y1, r.x2 - r.x1);
  const head = 12;
  const spread = 0.48;
  const rng = mulberry32(hashString(el.id || "arrow-head"));
  const j = () => (rng() - 0.5) * 0.8;
  const hx1 = r.x2 - head * Math.cos(angle - spread) + j();
  const hy1 = r.y2 - head * Math.sin(angle - spread) + j();
  const hx2 = r.x2 - head * Math.cos(angle + spread) + j();
  const hy2 = r.y2 - head * Math.sin(angle + spread) + j();
  const tx = r.x2 + j(), ty = r.y2 + j();
  const sw = px(el.strokeWidth ?? 2);
  const attrs = `fill="none" stroke="${esc(el.stroke)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const arm = (amount) => `${roughConnectorPath(hx1, hy1, tx, ty, rng, amount)} ${roughConnectorPath(tx, ty, hx2, hy2, rng, amount)}`;
  return `<path class="drawing-arrow-head-hit" d="${arm(0.75)}" fill="none" stroke="transparent" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" pointer-events="stroke"/>` +
    `<path class="drawing-sketch drawing-arrow-head" d="${arm(0.75)}" ${attrs}/>` +
    `<path class="drawing-sketch drawing-sketch-second drawing-arrow-head drawing-arrow-head-second" d="${arm(0.45)}" ${attrs} opacity="0.42"/>`;
}

function renderArrow(scene, el) {
  const r = resolveArrow(scene, el);
  return renderConnectorStrokes(el, r, "drawing-arrow-shaft") + renderArrowHead(el, r);
}

function renderLine(scene, el) {
  const r = resolveArrow(scene, el);
  return renderConnectorStrokes(el, r, "drawing-line-stroke");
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
    `<text x="${px(el.x + 12)}" y="${px(el.y + 39)}" font-family="${DRAWING_FONT_FAMILY}" font-size="14" font-weight="400" fill="var(--drawing-ink, #1e1e1e)">${esc(title)}</text>`;
}

function renderSelection(el, scene) {
  if (el.type === "arrow" || el.type === "line") {
    const r = resolveArrow(scene, el);
    const endpoint = (name, x, y) =>
      `<circle class="drawing-endpoint-halo" cx="${px(x)}" cy="${px(y)}" r="14" fill="#6f8cff" fill-opacity="0.18" pointer-events="none"/>` +
      `<circle class="drawing-handle drawing-endpoint-hit" data-endpoint="${name}" cx="${px(x)}" cy="${px(y)}" r="16" fill="transparent" stroke="none"/>` +
      `<circle class="drawing-handle drawing-endpoint-handle" data-endpoint="${name}" cx="${px(x)}" cy="${px(y)}" r="8" fill="#ffffff" stroke="#6f8cff" stroke-width="2.5"/>`;
    return endpoint("start", r.x1, r.y1) + endpoint("end", r.x2, r.y2);
  }
  const b = elementBounds(scene, el);
  const pad = 5;
  const x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2;
  let out = `<rect class="drawing-selection" x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="none" stroke="#6f8cff" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`;
  const handles = [
    ["nw", x, y], ["n", x + w / 2, y], ["ne", x + w, y],
    ["e", x + w, y + h / 2], ["se", x + w, y + h], ["s", x + w / 2, y + h],
    ["sw", x, y + h], ["w", x, y + h / 2],
  ];
  for (const [name, cx, cy] of handles) {
    out += `<circle class="drawing-handle" data-handle="${name}" cx="${px(cx)}" cy="${px(cy)}" r="5" fill="#ffffff" stroke="#6f8cff" stroke-width="1.5"/>`;
  }
  const rx = x + w / 2, ry = y - 26;
  out += `<line class="drawing-rotate-stem" x1="${px(rx)}" y1="${px(y)}" x2="${px(rx)}" y2="${px(ry)}" stroke="#6f8cff" stroke-width="1.5" pointer-events="none"/>`;
  out += `<circle class="drawing-rotate-handle" data-rotate="1" cx="${px(rx)}" cy="${px(ry)}" r="6.5" fill="#ffffff" stroke="#6f8cff" stroke-width="1.5"/>`;
  out += `<path class="drawing-rotate-icon" d="M ${px(rx - 2.6)} ${px(ry)} a 2.6 2.6 0 1 1 1.4 2.3" fill="none" stroke="#6f8cff" stroke-width="1.2" stroke-linecap="round" pointer-events="none"/>`;
  return out;
}

export function svgExportBounds(scene) {
  const els = scene?.elements || [];
  if (!els.length) return { x: 0, y: 0, w: 400, h: 240 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of els) {
    const b = elementWorldBounds(scene, el);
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
    body.push(`<style>${DRAWING_FONT_CSS}</style>`);
    body.push(`<rect x="${px(view.x)}" y="${px(view.y)}" width="${px(view.w)}" height="${px(view.h)}" fill="#fffdf8"/>`);
  }
  for (const el of elements) {
    let inner = "";
    if (el.type === "rect" || el.type === "ellipse" || el.type === "diamond") inner = renderShape(el);
    else if (el.type === "text") inner = renderText(el);
    else if (el.type === "freehand") inner = renderFreehand(el);
    else if (el.type === "arrow") inner = renderArrow(scene, el);
    else if (el.type === "line") inner = renderLine(scene, el);
    else if (el.type === "link") inner = renderLink(el, opts.resolveLink);
    if (selectedId && el.id === selectedId) inner += renderSelection(el, scene);
    const rot = Number(el.rotation) || 0;
    if (rot && el.type !== "arrow" && el.type !== "line") {
      const b = elementBounds(scene, el);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      inner = `<g transform="rotate(${px(rot)} ${px(cx)} ${px(cy)})">${inner}</g>`;
    }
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
