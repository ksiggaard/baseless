// Pure geometry + Canvas 2D drawing for image annotation layers.
// Layer shapes (all coordinates normalized 0..1 relative to the visible box):
//   rect    { kind:"rect",    x, y, w, h, color, stroke }
//   ellipse { kind:"ellipse", x, y, w, h, color, stroke }
//   line    { kind:"line",    x0, y0, x1, y1, bend?, color, stroke }
//   arrow   { kind:"arrow",   x0, y0, x1, y1, bend?, color, stroke }
//   (bend = perpendicular midpoint offset in *pixel* units at natural size,
//    signed; 0/undefined = straight line)
//   pen     { kind:"pen",     points:[[x,y],...], color, stroke }
//   text    { kind:"text",    x, y, w, h, text, size, color }
// stroke width px = stroke * 0.01 * max(w,h) (so stroke 1..3 ≈ 1%..3% of long side).

export const LAYER_KINDS = ["rect", "ellipse", "line", "arrow", "pen", "text"];

export function clamp01(n) {
  return Math.max(0, Math.min(1, Number(n) || 0));
}

/** Convert a client point to normalized canvas coords, clamped to the rect. */
export function clampPoint(clientX, clientY, rect) {
  return {
    x: clamp01((clientX - rect.left) / (rect.width || 1)),
    y: clamp01((clientY - rect.top) / (rect.height || 1)),
  };
}

/** Stroke width is an absolute pixel width at natural resolution (min 1). */
export function strokePx(stroke) {
  return Math.max(1, Number(stroke) || 1);
}

/**
 * Word-wrap `text` into lines that fit `maxWidth` px with the given ctx font.
 * Words longer than the width are hard-broken. Explicit "\n" starts new lines.
 */
export function wrapText(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const word of words) {
      const cand = line ? `${line} ${word}` : word;
      if (ctx.measureText(cand).width <= maxWidth) { line = cand; continue; }
      if (line) out.push(line);
      // Hard-break a word that alone exceeds maxWidth.
      let rest = word;
      while (ctx.measureText(rest).width > maxWidth && rest.length > 1) {
        let n = rest.length;
        while (n > 1 && ctx.measureText(rest.slice(0, n)).width > maxWidth) n--;
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    if (line) out.push(line);
  }
  return out;
}

export function layerBounds(layer) {
  switch (layer.kind) {
    case "rect":
    case "ellipse":
    case "text": {
      const x = layer.x, y = layer.y, w = layer.w || 0, h = layer.h || 0;
      return { x0: Math.min(x, x + w), y0: Math.min(y, y + h), x1: Math.max(x, x + w), y1: Math.max(y, y + h) };
    }
    case "line":
    case "arrow": {
      // Bézier with a perpendicular mid-point offset `bend`.
      const pts = linePoints(layer);
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    }
    case "pen": {
      const pts = layer.points || [];
      if (!pts.length) return { x0: 0, y0: 0, x1: 0, y1: 0 };
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      return { x0, y0, x1, y1 };
    }
    default:
      return { x0: 0, y0: 0, x1: 0, y1: 0 };
  }
}

/** Mid-point control offset vector for a bent line (normalized units). */
function bendVector(layer) {
  const bend = Number(layer.bend) || 0;
  if (!bend) return [0, 0];
  // `bend` is in natural-image pixels; normalized space is uniform-ish per
  // axis, so express the offset in each axis' fraction (perpendicular to the
  // line in *screen* space needs the aspect). We store the control point as
  // a perpendicular offset in normalized units scaled by bend / 1000.
  const dx = layer.x1 - layer.x0, dy = layer.y1 - layer.y0;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular unit vector × desired midpoint offset (bend is in units of
  // 0.001 of the visible box's long side, i.e. bend 200 → 0.2 offset).
  const k = bend * 0.001;
  return [(-dy / len) * k, (dx / len) * k];
}

/** Points along a line/arrow (sample a quadratic Bézier when bent). */
export function linePoints(layer, samples = 24) {
  const [mx, my] = bendVector(layer);
  if (!mx && !my) return [[layer.x0, layer.y0], [layer.x1, layer.y1]];
  // Control point at the midpoint offset by 2× the desired mid displacement
  // (a quadratic Bézier passes the midpoint offset at t=0.5 = ctrl/2).
  const cx = (layer.x0 + layer.x1) / 2 + mx * 2, cy = (layer.y0 + layer.y1) / 2 + my * 2;
  const out = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples, u = 1 - t;
    out.push([u * u * layer.x0 + 2 * u * t * cx + t * t * layer.x1, u * u * layer.y0 + 2 * u * t * cy + t * t * layer.y1]);
  }
  return out;
}

/** Midpoint (for the bend handle) of a line/arrow: where the curve passes at t=0.5. */
export function lineMidpoint(layer) {
  const [mx, my] = bendVector(layer);
  return [(layer.x0 + layer.x1) / 2 + mx, (layer.y0 + layer.y1) / 2 + my];
}

/** Tangent direction at the end of the curve (for the arrow head). */
export function lineEndTangent(layer) {
  const [mx, my] = bendVector(layer);
  if (!mx && !my) return [layer.x1, layer.y1, Math.atan2(layer.y1 - layer.y0, layer.x1 - layer.x0)];
  const cx = (layer.x0 + layer.x1) / 2 + mx * 2, cy = (layer.y0 + layer.y1) / 2 + my * 2;
  // derivative at t=1: 2*(P1 - C)
  const tx = 2 * (layer.x1 - cx), ty = 2 * (layer.y1 - cy);
  return [layer.x1, layer.y1, Math.atan2(ty, tx)];
}

/** Arrow head points for a curved arrow (tangent-aware). */
export function curveArrowHeadPoints(layer, size) {
  const [px, py, ang] = lineEndTangent(layer);
  const spread = Math.PI / 7;
  return [
    [px + Math.cos(ang + Math.PI - spread) * size, py + Math.sin(ang + Math.PI - spread) * size],
    [px + Math.cos(ang + Math.PI + spread) * size, py + Math.sin(ang + Math.PI + spread) * size],
  ];
}

function distToSegment(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

export function hitTestLayer(layer, px, py, tol = 0.02) {
  const b = layerBounds(layer);
  if (px < b.x0 - tol || px > b.x1 + tol || py < b.y0 - tol || py > b.y1 + tol) return false;
  if (layer.kind === "line" || layer.kind === "arrow") {
    if (layer.bend) {
      const pts = linePoints(layer, 24);
      for (let i = 1; i < pts.length; i++) {
        if (distToSegment(px, py, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= tol) return true;
      }
      return false;
    }
    return distToSegment(px, py, layer.x0, layer.y0, layer.x1, layer.y1) <= tol;
  }
  if (layer.kind === "pen") {
    const pts = layer.points || [];
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(px, py, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= tol) return true;
    }
    return pts.length === 1 && Math.hypot(px - pts[0][0], py - pts[0][1]) <= tol;
  }
  return true; // rect / ellipse / text: bounding box
}

/** Two wing points for an arrow head at (x1,y1) coming from (x0,y0), length px. */
export function arrowHeadPoints(x0, y0, x1, y1, size) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const spread = Math.PI / 7; // ~25.7°
  const a1 = ang + Math.PI - spread;
  const a2 = ang + Math.PI + spread;
  return [
    [x1 + Math.cos(a1) * size, y1 + Math.sin(a1) * size],
    [x1 + Math.cos(a2) * size, y1 + Math.sin(a2) * size],
  ];
}

/** Font string for a text layer's style options. */
export function textFont(layer, sizePx) {
  const weight = layer.bold ? 700 : 400;
  const style = layer.italic ? "italic " : "";
  const fam = layer.mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : 'system-ui, -apple-system, "Segoe UI", sans-serif';
  return `${style}${weight} ${sizePx}px ${fam}`;
}

/** Draw a text layer (wrapped to its box width when `layer.w` is set). */
export function drawTextLayer(ctx, layer, px, py, sizePx, w, h) {
  ctx.font = textFont(layer, sizePx);
  ctx.textBaseline = "top";
  ctx.fillStyle = layer.color || "#ff4d4f";
  const lines = layer.w ? wrapText(ctx, layer.text || "", layer.w * w) : String(layer.text || "").split("\n");
  const lineH = sizePx * 1.25;
  lines.forEach((line, i) => ctx.fillText(line, px, py + i * lineH));
}

/**
 * Draw all layers on a Canvas 2D context sized w×h. Layers are normalized to
 * that box, so this works for the editor preview (display size) and for the
 * flattened output (natural resolution) with identical results.
 */
export function drawLayers(ctx, layers, w, h) {
  for (const layer of layers) {
    if (!layer) continue;
    const color = layer.color || "#ff4d4f";
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (layer.kind === "text") {
      const px = layer.x * w, py = layer.y * h;
      const size = Math.max(8, (layer.size || 0.06) * h);
      if (layer.rot) {
        const cx = (layer.x + (layer.w || 0) / 2) * w, cy = (layer.y + (layer.h || 0) / 2) * h;
        ctx.translate(cx, cy); ctx.rotate((layer.rot * Math.PI) / 180); ctx.translate(-cx, -cy);
      }
      drawTextLayer(ctx, layer, px, py, size, w, h);
    } else {
      const lw = strokePx(layer.stroke, w, h);
      ctx.lineWidth = lw;
      switch (layer.kind) {
        case "rect": {
          const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
          const rw = Math.abs(layer.w) * w, rh = Math.abs(layer.h) * h;
          if (layer.rot) {
            ctx.translate(cx, cy); ctx.rotate((layer.rot * Math.PI) / 180);
            ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
          } else {
            ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
          }
          break;
        }
        case "ellipse": {
          const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
          const rx = Math.abs(layer.w / 2) * w, ry = Math.abs(layer.h / 2) * h;
          ctx.beginPath();
          if (layer.rot) { ctx.translate(cx, cy); ctx.rotate((layer.rot * Math.PI) / 180); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); }
          else ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case "line": {
          const pts = linePoints(layer, 24);
          ctx.beginPath();
          ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
          ctx.stroke();
          break;
        }
        case "arrow": {
          const pts = linePoints(layer, 24);
          const x1 = pts[pts.length - 1][0] * w, y1 = pts[pts.length - 1][1] * h;
          const chord = Math.hypot(layer.x1 - layer.x0, layer.y1 - layer.y0);
          const headSize = Math.min(Math.max(10, lw * 4), (chord * Math.max(w, h)) * 0.5 || 10);
          ctx.beginPath();
          ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
          ctx.stroke();
          const tangent = lineEndTangent(layer);
          const ang = tangent[2];
          const spread = Math.PI / 7;
          const a = [x1 + Math.cos(ang + Math.PI - spread) * headSize, y1 + Math.sin(ang + Math.PI - spread) * headSize];
          const b = [x1 + Math.cos(ang + Math.PI + spread) * headSize, y1 + Math.sin(ang + Math.PI + spread) * headSize];
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(x1, y1);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
          break;
        }
        case "pen": {
          const pts = layer.points || [];
          if (!pts.length) break;
          ctx.beginPath();
          ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.restore();
  }
}

/** Rotate point (px,py) around (cx,cy) by angle (radians). */
export function rotatePoint(px, py, cx, cy, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = px - cx, dy = py - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

/**
 * Resize a layer's bounding content from a handle drag. `layer` is mutated in
 * place; `orig` is the snapshot at drag start. `which` is one of the 8
 * compass handles ("n","ne","e","se","s","sw","w","nw"). Returns nothing.
 * For line/arrow layers only endpoints map (handled by caller via endpoints).
 */
export function resizeLayerFromHandle(layer, orig, which, dx, dy) {
  const b = { x0: orig.x, y0: orig.y, x1: orig.x + (orig.w || 0), y1: orig.y + (orig.h || 0) };
  let { x0, y0, x1, y1 } = b;
  const k = (s) => s.includes("w") || s === "w", e = (s) => s.includes("e") || s === "e";
  const n = (s) => s.includes("n") || s === "n", s = (q) => q.includes("s") || q === "s";
  if (k(which)) x0 += dx; else if (e(which)) x1 += dx;
  if (n(which)) y0 += dy; else if (s(which)) y1 += dy;
  // Don't allow flipping past the opposite edge (clamp to a tiny minimum).
  const MIN = 0.01;
  if (x1 - x0 < MIN) { if (k(which)) x0 = x1 - MIN; else x1 = x0 + MIN; }
  if (y1 - y0 < MIN) { if (n(which)) y0 = y1 - MIN; else y1 = y0 + MIN; }
  // Keep uniform aspect for corners? No — free resize on edges, shift = uniform
  // handled by caller passing proportional dx/dy. Here: direct bbox update.
  layer.x = x0; layer.y = y0; layer.w = x1 - x0; layer.h = y1 - y0;
}

/** Resize a rotated rect layer from a handle; keeps rotation. */
export function resizeRotatedLayer(layer, orig, which, dx, dy) {
  const angle = -(orig.rot || 0) * Math.PI / 180; // inverse rotation
  const [lx, ly] = rotatePoint(dx, dy, 0, 0, angle);
  // Handle offsets in local (unrotated) space.
  const b = { x0: 0, y0: 0, x1: orig.w || 0, y1: orig.h || 0 };
  const k = (s) => s.includes("w") || s === "w", e = (s) => s.includes("e") || s === "e";
  const n = (s) => s.includes("n") || s === "n", s = (q) => q.includes("s") || q === "s";
  let { x0, y0, x1, y1 } = b;
  if (k(which)) x0 += lx; else if (e(which)) x1 += lx;
  if (n(which)) y0 += ly; else if (s(which)) y1 += ly;
  const MIN = 0.01;
  if (x1 - x0 < MIN) { if (k(which)) x0 = x1 - MIN; else x1 = x0 + MIN; }
  if (y1 - y0 < MIN) { if (n(which)) y0 = y1 - MIN; else y1 = y0 + MIN; }
  // Rotation is around the box's center; recompute the center so the anchor
  // (opposite edge) stays fixed: the center moves by the local delta rotated back.
  const ocx = orig.x + orig.w / 2, ocy = orig.y + orig.h / 2;
  const oldLocalCx = orig.w / 2, oldLocalCy = orig.h / 2;
  const newLocalCx = (x0 + x1) / 2, newLocalCy = (y0 + y1) / 2;
  const dcx = newLocalCx - oldLocalCx, dcy = newLocalCy - oldLocalCy;
  const [wdx, wdy] = rotatePoint(dcx, dcy, 0, 0, (orig.rot || 0) * Math.PI / 180);
  const nw = x1 - x0, nh = y1 - y0;
  layer.w = nw; layer.h = nh;
  layer.x = ocx + wdx - nw / 2; layer.y = ocy + wdy - nh / 2;
  layer.rot = orig.rot || 0;
}
