// Pure SVG renderer for drawing scenes. Shared by the editor and SVG export.
import { elementBounds, elementWorldBounds, resolveArrow, shapeTextLayout, connectorPoints, connectorArchHandle, connectorTextMidpoint, wrapDrawingText, DRAWING_GRID_SIZE } from "./drawing-model.js";
import { resolveDrawingStroke, resolveDrawingFill, resolveShapeTextStroke } from "./drawing-colors.js";
import { DRAWING_FONT_CSS, DRAWING_FONT_FAMILY } from "./drawing-font.js";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function r1(n) { const v = Number(n); return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; }
function px(n) { return r1(n); }
function slopScale(el) {
  const v = Number(el?.sloppiness);
  return v === 0 ? 0.18 : v === 2 ? 1.9 : 1;
}
function dashAttr(el) {
  const s = el?.strokeStyle;
  if (s === "dashed") return ' stroke-dasharray="8 6"';
  if (s === "dotted") return ' stroke-dasharray="1 8"';
  return "";
}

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

function closedSmoothPath(points) {
  if (!points.length) return "";
  if (points.length < 3) return sketchPath(points);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(points[points.length - 1], points[0]);
  let d = `M ${px(start[0])} ${px(start[1])}`;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], next = points[(i + 1) % points.length], m = mid(p, next);
    d += ` Q ${px(p[0])} ${px(p[1])} ${px(m[0])} ${px(m[1])}`;
  }
  return `${d} Z`;
}

/** Rounded rectangle outline sampled along real quarter-circle corner arcs. */
function roundedRectPath(el, rng, jitter) {
  const { x, y, w, h } = el;
  const r = Math.min(18, Math.min(w, h) * 0.22);
  if (r < 0.5) {
    return sketchPath(roughPolyline([
      jitterPoint(x, y, rng, jitter), jitterPoint(x + w, y, rng, jitter),
      jitterPoint(x + w, y + h, rng, jitter), jitterPoint(x, y + h, rng, jitter),
      jitterPoint(x, y, rng, jitter),
    ], rng, jitter));
  }
  const base = [];
  const addLine = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.round(len / 45));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      base.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  };
  const addArc = (cx, cy, a0, a1) => {
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      base.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  addLine(x + r, y, x + w - r, y);
  addArc(x + w - r, y + r, -Math.PI / 2, 0);
  addLine(x + w, y + r, x + w, y + h - r);
  addArc(x + w - r, y + h - r, 0, Math.PI / 2);
  addLine(x + w - r, y + h, x + r, y + h);
  addArc(x + r, y + h - r, Math.PI / 2, Math.PI);
  addLine(x, y + h - r, x, y + r);
  addArc(x + r, y + r, Math.PI, Math.PI * 1.5);
  const pts = base.map(([a, b]) => jitterPoint(a, b, rng, jitter * 0.7));
  return closedSmoothPath(pts);
}

function renderShapeText(el, palette, ink) {
  const layout = shapeTextLayout(el);
  if (!layout.lines.length) return "";
  const align = layout.textAlign;
  const anchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
  const sidePad = Math.max(layout.padding, (el.w - layout.maxWidth) / 2);
  const tx = align === "left" ? px(el.x + sidePad) : align === "right" ? px(el.x + el.w - sidePad) : px(el.x + el.w / 2);
  const top = el.y + Math.max(layout.padding, (el.h - layout.textHeight) / 2);
  const weight = layout.fontWeight === "bold" ? "700" : "400";
  const textStroke = resolveShapeTextStroke(el, palette, ink);
  const tspans = layout.lines.map((line, i) =>
    `<tspan x="${tx}" y="${px(top + layout.fontSize * 0.92 + i * layout.lineHeight)}">${esc(line)}</tspan>`).join("");
  return `<text class="drawing-shape-text" text-anchor="${anchor}" font-family="${DRAWING_FONT_FAMILY}" font-size="${px(layout.fontSize)}" font-weight="${weight}" fill="${esc(textStroke)}">${tspans}</text>`;
}

function renderShape(el, palette, ink) {
  const rng = mulberry32(hashString(el.id || "shape"));
  const jitter = Math.min(3.0, Math.max(0.9, Math.min(el.w, el.h) / 45)) * slopScale(el);
  const pass = (j) => {
    if (el.type === "rect" && el.rounded) return roundedRectPath(el, rng, j);
    const pts = shapePoints(el, rng, j);
    if (el.type === "ellipse") return smoothPath(pts);
    return sketchPath(roughPolyline(pts, rng, j));
  };
  const d1 = pass(jitter);
  const d2 = pass(jitter * 0.5);
  const sw = px(el.strokeWidth ?? 2);
  const stroke = esc(resolveDrawingStroke(el.stroke, palette, ink));
  const fill = esc(resolveDrawingFill(el.fill, palette, ink));
  const strokeAttrs = `fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(el)}`;
  let fillShape = "";
  if (fill !== "transparent" && fill !== "none") {
    if (el.type === "ellipse") {
      fillShape = `<ellipse cx="${px(el.x + el.w / 2)}" cy="${px(el.y + el.h / 2)}" rx="${px(el.w / 2)}" ry="${px(el.h / 2)}" fill="${fill}" fill-opacity="0.55" stroke="none"/>`;
    } else if (el.type === "diamond") {
      fillShape = `<polygon points="${px(el.x + el.w / 2)},${px(el.y)} ${px(el.x + el.w)},${px(el.y + el.h / 2)} ${px(el.x + el.w / 2)},${px(el.y + el.h)} ${px(el.x)},${px(el.y + el.h / 2)}" fill="${fill}" fill-opacity="0.55" stroke="none"/>`;
    } else {
      const r = el.rounded ? Math.min(18, Math.min(el.w, el.h) * 0.22) : 0;
      fillShape = `<rect x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}"${r ? ` rx="${px(r)}"` : ""} fill="${fill}" fill-opacity="0.55" stroke="none"/>`;
    }
  }
  return `${fillShape}<path class="drawing-sketch" d="${d1}" ${strokeAttrs} stroke-width="${px(sw * 1.1)}"/><path class="drawing-sketch drawing-sketch-second" d="${d2}" ${strokeAttrs} opacity="0.42"/>${renderShapeText(el, palette, ink)}`;
}

function renderText(el, palette, ink) {
  const fs = Number(el.fontSize) || 18;
  const weight = el.fontWeight === "bold" ? "700" : "400";
  const lines = String(el.text ?? "").split("\n");
  const x = px(el.x + 4);
  const firstY = px(el.y + fs);
  const tspans = lines.map((line, i) =>
    `<tspan x="${x}" ${i === 0 ? 'dy="0"' : `dy="${px(fs * 1.3)}"`}>${esc(line)}</tspan>`).join("");
  return `<rect class="drawing-text-hit" x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}" fill="transparent" stroke="none"/>` +
    `<text x="${x}" y="${firstY}" font-family="${DRAWING_FONT_FAMILY}" font-size="${px(fs)}" font-weight="${weight}" fill="${esc(resolveDrawingStroke(el.stroke, palette, ink))}">${tspans}</text>`;
}

function renderFreehand(el, palette, ink) {
  const stroke = esc(resolveDrawingStroke(el.stroke, palette, ink));
  return `<path d="${smoothPath(el.points || [])}" fill="none" stroke="${stroke}" stroke-width="${px(el.strokeWidth ?? 2.5)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(el)}/>`;
}

function roughPolylinePath(points, rng, amount) {
  if (!points || points.length < 2) return "";
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (i === 1) out.push([px(a[0]), px(a[1])]);
    if (len < 0.5) { out.push([px(b[0]), px(b[1])]); continue; }
    const nx = -dy / len, ny = dx / len;
    const steps = Math.max(1, Math.min(8, Math.round(len / 42)));
    const bow = Math.min(1.4, len * 0.006) * (rng() - 0.5);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const off = k === steps ? 0 : (rng() - 0.5) * 2 * amount + Math.sin(t * Math.PI) * bow;
      out.push([px(a[0] + dx * t + nx * off), px(a[1] + dy * t + ny * off)]);
    }
  }
  return sketchPath(out);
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
    if (i > 0 && i < steps) off = (rng() - 0.5) * 2 * amount + Math.sin(t * Math.PI) * bow;
    pts.push([px(x1 + dx * t + nx * off), px(y1 + dy * t + ny * off)]);
  }
  return sketchPath(pts);
}

function renderConnectorStrokes(el, pts, classes, palette, ink) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const amount = Math.max(0.5, Math.min(1.1, total / 300)) * slopScale(el);
  const rng = mulberry32(hashString(el.id || "connector"));
  const d1 = roughPolylinePath(pts, rng, amount);
  const d2 = roughPolylinePath(pts, rng, amount * 0.55);
  const sw = px(el.strokeWidth ?? 2);
  const stroke = esc(resolveDrawingStroke(el.stroke, palette, ink));
  const attrs = `fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dashAttr(el)}`;
  return `<path class="drawing-connector-hit" d="${d1}" fill="none" stroke="transparent" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" pointer-events="stroke"/>` +
    `<path class="drawing-sketch drawing-connector ${classes}" d="${d1}" ${attrs}/>` +
    `<path class="drawing-sketch drawing-sketch-second drawing-connector ${classes}-second" d="${d2}" ${attrs} opacity="0.42"/>`;
}

function renderArrowHeadAt(el, tipPoint, angle, label, palette, ink) {
  const tip = Array.isArray(tipPoint) ? { x: tipPoint[0], y: tipPoint[1] } : tipPoint;
  const head = 12;
  const spread = 0.48;
  const rng = mulberry32(hashString(`${el.id || "arrow"}-${label}`));
  const j = () => (rng() - 0.5) * 0.8;
  const hx1 = tip.x - head * Math.cos(angle - spread) + j();
  const hy1 = tip.y - head * Math.sin(angle - spread) + j();
  const hx2 = tip.x - head * Math.cos(angle + spread) + j();
  const hy2 = tip.y - head * Math.sin(angle + spread) + j();
  const tx = tip.x + j(), ty = tip.y + j();
  const sw = px(el.strokeWidth ?? 2);
  const stroke = esc(resolveDrawingStroke(el.stroke, palette, ink));
  const attrs = `fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const arm = (amount) => `${roughConnectorPath(hx1, hy1, tx, ty, rng, amount)} ${roughConnectorPath(tx, ty, hx2, hy2, rng, amount)}`;
  const data = `data-arrow-head="${label}"`;
  return `<path class="drawing-arrow-head-hit" d="${arm(0.75)}" fill="none" stroke="transparent" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" pointer-events="stroke"/>` +
    `<path class="drawing-sketch drawing-arrow-head" ${data} d="${arm(0.75)}" ${attrs}/>` +
    `<path class="drawing-sketch drawing-sketch-second drawing-arrow-head drawing-arrow-head-second" ${data} d="${arm(0.45)}" ${attrs} opacity="0.42"/>`;
}

function renderConnectorText(el, scene, palette, ink, background) {
  const text = String(el.text ?? "").trim();
  if (!text) return "";
  const mid = connectorTextMidpoint(scene, el);
  const fontSize = Math.max(8, Number(el.fontSize) || 18);
  const lineHeight = px(fontSize * 1.22);
  const lines = wrapDrawingText(text, 180, fontSize);
  if (!lines.length) return "";
  const totalHeight = lines.length * lineHeight;
  const firstY = mid.y - totalHeight / 2 + fontSize * 0.92;
  const weight = el.fontWeight === "bold" ? "700" : "400";
  const fill = esc(resolveDrawingStroke(el.stroke, palette, ink));
  const halo = esc(background || "#fffdf8");
  const maxChars = Math.max(1, ...lines.map((line) => line.length));
  const boxW = Math.min(190, maxChars * fontSize * 0.56) + 12;
  const boxH = totalHeight + 4;
  const boxX = mid.x - boxW / 2;
  const boxY = mid.y - totalHeight / 2 - 2;
  const tspans = lines.map((line, i) =>
    `<tspan x="${px(mid.x)}" y="${px(firstY + i * lineHeight)}">${esc(line)}</tspan>`).join("");
  return `<rect class="drawing-connector-text-bg" x="${px(boxX)}" y="${px(boxY)}" width="${px(boxW)}" height="${px(boxH)}" rx="4" fill="${halo}" stroke="none" pointer-events="none"/>` +
    `<text class="drawing-connector-text" text-anchor="middle" font-family="${DRAWING_FONT_FAMILY}" font-size="${px(fontSize)}" font-weight="${weight}" fill="${fill}">${tspans}</text>`;
}

function renderArrow(scene, el, palette, ink, background) {
  const pts = connectorPoints(scene, el);
  let out = renderConnectorStrokes(el, pts, "drawing-arrow-shaft", palette, ink);
  if (el.headEnd !== false && pts.length >= 2) {
    const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
    out += renderArrowHeadAt(el, tip, Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), "end", palette, ink);
  }
  if (el.headStart === true && pts.length >= 2) {
    const tip = pts[0], next = pts[1];
    out += renderArrowHeadAt(el, tip, Math.atan2(tip[1] - next[1], tip[0] - next[0]), "start", palette, ink);
  }
  out += renderConnectorText(el, scene, palette, ink, background);
  return out;
}

function renderLine(scene, el, palette, ink, background) {
  const pts = connectorPoints(scene, el);
  return renderConnectorStrokes(el, pts, "drawing-line-stroke", palette, ink) + renderConnectorText(el, scene, palette, ink, background);
}

function fitText(text, maxChars) {
  const s = String(text || "");
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 1))}…` : s;
}

function renderLink(el, resolveLink, palette, ink) {
  const info = typeof resolveLink === "function" ? resolveLink(el.kind, el.target) : null;
  const title = fitText((info && info.title) || el.label || el.target, Math.max(6, Math.floor((el.w - 24) / 7.4)));
  const kindLabel = el.kind === "database" ? "DATABASE" : "PAGE";
  const stroke = esc(resolveDrawingStroke(el.stroke, palette, ink));
  const fill = esc(resolveDrawingFill(el.fill, palette, ink));
  return `<rect x="${px(el.x)}" y="${px(el.y)}" width="${px(el.w)}" height="${px(el.h)}" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
    `<text x="${px(el.x + 12)}" y="${px(el.y + 18)}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="9" font-weight="700" letter-spacing="0.7" fill="${stroke}">${kindLabel}</text>` +
    `<text x="${px(el.x + 12)}" y="${px(el.y + 39)}" font-family="${DRAWING_FONT_FAMILY}" font-size="14" font-weight="400" fill="var(--drawing-ink, #1e1e1e)">${esc(title)}</text>`;
}

function renderMultiSelectionItem(el, scene) {
  if (el.type === "arrow" || el.type === "line") return "";
  const b = elementBounds(scene, el);
  const pad = 5;
  return `<rect class="drawing-selection drawing-selection-item" x="${px(b.x - pad)}" y="${px(b.y - pad)}" width="${px(b.w + pad * 2)}" height="${px(b.h + pad * 2)}" fill="none" stroke="#6f8cff" stroke-width="1.25" stroke-dasharray="4 3" pointer-events="none"/>`;
}

function renderGrid(view, color, size = DRAWING_GRID_SIZE) {
  const step = Math.max(4, Number(size) || DRAWING_GRID_SIZE);
  const major = step * 5;
  const xEnd = view.x + view.w, yEnd = view.y + view.h;
  const minor = [], majorLines = [];
  for (let x = Math.ceil(view.x / step) * step; x <= xEnd; x += step) {
    const line = `M ${px(x)} ${px(view.y)} V ${px(yEnd)}`;
    const isMajor = Math.abs(x / major - Math.round(x / major)) < 1e-6;
    (isMajor ? majorLines : minor).push(line);
  }
  for (let y = Math.ceil(view.y / step) * step; y <= yEnd; y += step) {
    const line = `M ${px(view.x)} ${px(y)} H ${px(xEnd)}`;
    const isMajor = Math.abs(y / major - Math.round(y / major)) < 1e-6;
    (isMajor ? majorLines : minor).push(line);
  }
  const marks = [];
  const mxs = [], mys = [];
  for (let x = Math.ceil(view.x / major) * major; x <= xEnd; x += major) mxs.push(x);
  for (let y = Math.ceil(view.y / major) * major; y <= yEnd; y += major) mys.push(y);
  if (mxs.length * mys.length <= 240) {
    for (const x of mxs) for (const y of mys) marks.push(`M ${px(x - 2)} ${px(y)} H ${px(x + 2)} M ${px(x)} ${px(y - 2)} V ${px(y + 2)}`);
  }
  const stroke = esc(color || "#111111");
  return `<g class="drawing-grid" data-grid-size="${step}" pointer-events="none">` +
    `<path class="drawing-grid-minor" d="${minor.join(" ")}" fill="none" stroke="${stroke}" stroke-width="0.7" opacity="0.10"/>` +
    `<path class="drawing-grid-major" d="${majorLines.join(" ")}" fill="none" stroke="${stroke}" stroke-width="1" opacity="0.16"/>` +
    (marks.length ? `<path class="drawing-grid-marks" d="${marks.join(" ")}" fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linecap="round" opacity="0.24"/>` : "") +
    `</g>`;
}

function renderCropGuide(view, crop) {
  const outer = `M ${px(view.x)} ${px(view.y)} H ${px(view.x + view.w)} V ${px(view.y + view.h)} H ${px(view.x)} Z`;
  const inner = `M ${px(crop.x)} ${px(crop.y)} H ${px(crop.x + crop.w)} V ${px(crop.y + crop.h)} H ${px(crop.x)} Z`;
  return `<path class="drawing-crop-dim" d="${outer} ${inner}" fill="rgba(0,0,0,0.36)" fill-rule="evenodd" pointer-events="none"/>` +
    `<rect class="drawing-crop-frame" data-crop-frame="true" x="${px(crop.x)}" y="${px(crop.y)}" width="${px(crop.w)}" height="${px(crop.h)}" fill="none" stroke="#6f8cff" stroke-width="1.6" stroke-dasharray="7 4" pointer-events="none"/>`;
}

function renderSelection(el, scene) {
  if (el.type === "arrow" || el.type === "line") {
    const r = resolveArrow(scene, el);
    const endpoint = (name, x, y) =>
      `<circle class="drawing-endpoint-halo" cx="${px(x)}" cy="${px(y)}" r="14" fill="#6f8cff" fill-opacity="0.18" pointer-events="none"/>` +
      `<circle class="drawing-handle drawing-endpoint-hit" data-endpoint="${name}" cx="${px(x)}" cy="${px(y)}" r="16" fill="transparent" stroke="none"/>` +
      `<circle class="drawing-handle drawing-endpoint-handle" data-endpoint="${name}" cx="${px(x)}" cy="${px(y)}" r="8" fill="#ffffff" stroke="#6f8cff" stroke-width="2.5"/>`;
    let out = endpoint("start", r.x1, r.y1) + endpoint("end", r.x2, r.y2);
    if ((el.route || "straight") === "curved") {
      const arch = connectorArchHandle(scene, el);
      out += `<circle class="drawing-handle drawing-arch-hit" data-arch="1" cx="${px(arch.x)}" cy="${px(arch.y)}" r="14" fill="transparent" stroke="none"/>` +
        `<circle class="drawing-handle drawing-arch-handle" data-arch="1" cx="${px(arch.x)}" cy="${px(arch.y)}" r="6" fill="#ffffff" stroke="#6f8cff" stroke-width="2"/>`;
    }
    if ((el.route || "straight") === "orthogonal") {
      const pts = connectorPoints(scene, el);
      for (let i = 1; i < pts.length - 1; i++) {
        const [x, y] = pts[i];
        out += `<circle class="drawing-handle drawing-elbow-hit" data-elbow="${i - 1}" cx="${px(x)}" cy="${px(y)}" r="14" fill="transparent" stroke="none"/>` +
          `<circle class="drawing-handle drawing-elbow-handle" data-elbow="${i - 1}" cx="${px(x)}" cy="${px(y)}" r="6" fill="#ffffff" stroke="#6f8cff" stroke-width="2"/>`;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 18) continue;
        const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        out += `<circle class="drawing-handle drawing-elbow-add-hit" data-add-elbow="${i}" cx="${px(x)}" cy="${px(y)}" r="12" fill="transparent" stroke="none"/>` +
          `<circle class="drawing-handle drawing-elbow-add" data-add-elbow="${i}" cx="${px(x)}" cy="${px(y)}" r="4.5" fill="#6f8cff" fill-opacity="0.18" stroke="#6f8cff" stroke-width="1.5"/>`;
      }
    }
    return out;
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
  const selectedIdSet = new Set();
  if (!exportMode) {
    if (opts.selectedIds && typeof opts.selectedIds[Symbol.iterator] === "function") {
      for (const id of opts.selectedIds) if (id) selectedIdSet.add(String(id));
    }
    if (selectedId) selectedIdSet.add(String(selectedId));
  }
  const palette = opts.palette;
  const ink = opts.ink || "#1e1e1e";
  const background = opts.background || "#fffdf8";
  const elements = Array.isArray(scene?.elements) ? scene.elements : [];
  const body = [];
  if (exportMode) {
    body.push(`<style>${DRAWING_FONT_CSS}</style>`);
    body.push(`<rect x="${px(view.x)}" y="${px(view.y)}" width="${px(view.w)}" height="${px(view.h)}" fill="${esc(background)}"/>`);
  }
  if (scene?.grid === true) body.push(renderGrid(view, ink));
  for (const el of elements) {
    let inner = "";
    if (el.type === "rect" || el.type === "ellipse" || el.type === "diamond") inner = renderShape(el, palette, ink);
    else if (el.type === "text") inner = renderText(el, palette, ink);
    else if (el.type === "freehand") inner = renderFreehand(el, palette, ink);
    else if (el.type === "arrow") inner = renderArrow(scene, el, palette, ink, background);
    else if (el.type === "line") inner = renderLine(scene, el, palette, ink, background);
    else if (el.type === "link") inner = renderLink(el, opts.resolveLink, palette, ink);
    const op = Number(el.opacity);
    if (Number.isFinite(op) && op >= 0 && op < 1) {
      const opText = Math.round(Math.max(0, Math.min(1, op)) * 100) / 100;
      inner = `<g class="drawing-opacity-group" opacity="${opText}" data-opacity="${opText}">${inner}</g>`;
    }
    if (selectedIdSet.has(el.id)) {
      inner += selectedIdSet.size === 1 ? renderSelection(el, scene) : renderMultiSelectionItem(el, scene);
    }
    const rot = Number(el.rotation) || 0;
    if (rot && el.type !== "arrow" && el.type !== "line") {
      const b = elementBounds(scene, el);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      inner = `<g transform="rotate(${px(rot)} ${px(cx)} ${px(cy)})">${inner}</g>`;
    }
    const selected = selectedIdSet.has(el.id) && !exportMode ? ' data-selected="true"' : "";
    const linkAttrs = el.type === "link" ? ` data-link-kind="${esc(el.kind)}" data-link-target="${esc(el.target)}"` : "";
    const routeAttrs = (el.type === "arrow" || el.type === "line") && el.route && el.route !== "straight" ? ` data-route="${esc(el.route)}"` : "";
    body.push(`<g data-element-id="${esc(el.id)}"${routeAttrs}${linkAttrs}${selected}>${inner}</g>`);
  }
  if (!exportMode && opts.cropFrame) body.push(renderCropGuide(view, opts.cropFrame));
  if (selectedIdSet.size > 1) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of elements) {
      if (!selectedIdSet.has(el.id)) continue;
      const b = elementWorldBounds(scene, el);
      minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
    }
    if (Number.isFinite(minX)) {
      const pad = 7;
      body.push(`<rect class="drawing-selection drawing-selection-group" data-selection-group="true" x="${px(minX - pad)}" y="${px(minY - pad)}" width="${px(Math.max(1, maxX - minX + pad * 2))}" height="${px(Math.max(1, maxY - minY + pad * 2))}" fill="none" stroke="#6f8cff" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`);
    }
  }
  const box = `${px(view.x)} ${px(view.y)} ${px(view.w)} ${px(view.h)}`;
  if (exportMode) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${px(view.w)}" height="${px(view.h)}">${body.join("")}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMidYMid meet" class="drawing-svg" data-drawing-svg="1">${body.join("")}</svg>`;
}
