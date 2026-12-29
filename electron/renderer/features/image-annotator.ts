// Image annotation editor: Markup-style layer editor, crop overlay and
// flatten-on-apply output for image blocks.
import { clampPoint, clamp01, strokePx, layerBounds, hitTestLayer, drawLayers, textFont, wrapText, linePoints, lineMidpoint, lineEndTangent, resizeLayerFromHandle, resizeRotatedLayer, rotatePoint } from "../annotate.js";
import { parseImageLine, formatImageLine } from "../image-block.js";
import { formatShortcut } from "../workspace-ui.js";
import type { ElBuilder } from "./types.js";

export interface ImageAnnotatorContext {
  el: ElBuilder;
  api: Record<string, any>;
  assetFileUrl: (rel: string) => string;
  blockEditorData: () => any;
  blocksCommit: () => void;
  canAddImages: () => boolean;
  confirmDialog: (opts: any) => Promise<boolean>;
  createElement: (kind: string, opts?: any) => Promise<any>;
  editorBlocks: () => any[];
  rerenderMain: () => void;
  showToast: (message: string) => void;
  platform: string;
  compressImageForStorage: (name: string, base64: string, mime?: string) => Promise<any>;
}

export function createImageAnnotatorFeature(ctx: ImageAnnotatorContext) {
  const {
    el, api, assetFileUrl, blockEditorData, blocksCommit, canAddImages, confirmDialog, createElement,
    editorBlocks, rerenderMain, showToast, platform, compressImageForStorage,
  } = ctx;
  const ANNOTATE_COLORS = ["#ff4d4f", "#ffd166", "#4ade80", "#60a5fa", "#ffffff", "#111111"];
  const ANNOTATE_STROKES = [2, 4, 8];
  const ANNOTATE_TEXT_SIZES = [0.04, 0.06, 0.09, 0.14]; // fraction of image height
  let annotator: any = null; // { overlay, layers, redo, tool, color, stroke, selectedId, ... }

  /** Parse "#rrggbb" / "rgb(r,g,b)" to a normalized "#rrggbb" (or null). */
  function normalizeColor(input: any): any {
    const s = String(input || "").trim();
    let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (m) {
      const h = m[1]?.length === 3 ? m[1].split("").map((c: any) => c + c).join("") : (m[1] || "");
      return "#" + h.toLowerCase();
    }
    m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);
    if (m) {
      const v = [m[1], m[2], m[3]].map((n: any) => Math.min(255, Number(n)));
      return "#" + v.map((n: any) => n.toString(16).padStart(2, "0")).join("");
    }
    return null;
  }

  function svgEl(tag: string, attrs: any = {}): any {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v));
    return n;
  }

  /** Build an SVG element for one layer inside a w×h box (mirrors drawLayers). */
  function svgLayerEl(layer: any, w: number, h: number): any {
    const color = layer.color || ANNOTATE_COLORS[0];
    const lw = strokePx(layer.stroke || 1, w, h);
    switch (layer.kind) {
      case "rect": {
        const x = Math.min(layer.x, layer.x + layer.w) * w, y = Math.min(layer.y, layer.y + layer.h) * h;
        const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
        const rot = layer.rot ? ` rotate(${layer.rot} ${cx} ${cy})` : "";
        return svgEl("rect", { x, y, width: Math.abs(layer.w) * w, height: Math.abs(layer.h) * h, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", transform: rot || null });
      }
      case "ellipse": {
        const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
        const rot = layer.rot ? ` rotate(${layer.rot} ${cx} ${cy})` : "";
        return svgEl("ellipse", { cx, cy, rx: Math.abs(layer.w / 2) * w, ry: Math.abs(layer.h / 2) * h, fill: "none", stroke: color, "stroke-width": lw, transform: rot || null });
      }
      case "line": {
        const pts = linePoints(layer, 24).map(([x, y]: any) => `${x * w},${y * h}`).join(" ");
        return svgEl("polyline", { points: pts, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" });
      }
      case "arrow": {
        const g = svgEl("g");
        const pts = linePoints(layer, 24);
        const xy = pts.map(([x, y]: any) => `${x * w},${y * h}`).join(" ");
        const chord = Math.hypot(layer.x1 - layer.x0, layer.y1 - layer.y0);
        const headSize = Math.min(Math.max(10, lw * 4), (chord * Math.max(w, h)) * 0.5 || 10);
        g.append(svgEl("polyline", { points: xy, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        const tip: any = pts[pts.length - 1];
        const tangent = lineEndTangent(layer);
        const ang = tangent[2];
        const spread = Math.PI / 7;
        const a: any = [tip[0] + Math.cos(ang + Math.PI - spread) * headSize / w, tip[1] + Math.sin(ang + Math.PI - spread) * headSize / h];
        const b: any = [tip[0] + Math.cos(ang + Math.PI + spread) * headSize / w, tip[1] + Math.sin(ang + Math.PI + spread) * headSize / h];
        g.append(svgEl("polyline", { points: `${a[0] * w},${a[1] * h} ${tip[0] * w},${tip[1] * h} ${b[0] * w},${b[1] * h}`, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        return g;
      }
      case "pen": {
        const pts = layer.points || [];
        const ptsStr = pts.map(([x, y]: any) => `${x * w},${y * h}`).join(" ");
        return svgEl("polyline", { points: ptsStr, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" });
      }
      case "text": {
        const sizePx = Math.max(8, (layer.size || 0.06) * h);
        // Measure + wrap with a scratch canvas so the preview matches the flatten.
        const scratch = (svgLayerEl as any).__scratch || ((svgLayerEl as any).__scratch = document.createElement("canvas").getContext("2d"));
        scratch.font = textFont(layer, sizePx);
        const lines = layer.w ? wrapText(scratch, layer.text || "", layer.w * w) : String(layer.text || "").split("\n");
        const t = svgEl("text", {
          x: layer.x * w, y: layer.y * h, transform: layer.rot ? `rotate(${layer.rot} ${(layer.x + (layer.w || 0) / 2) * w} ${(layer.y + (layer.h || 0) / 2) * h})` : null,
          fill: color, "font-size": sizePx, "font-weight": layer.bold ? 700 : 400,
          "font-style": layer.italic ? "italic" : "normal",
          "font-family": layer.mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "system-ui, -apple-system, sans-serif",
          "dominant-baseline": "text-before-edge",
        });
        lines.forEach((line: any, i: any) => {
          const ts = svgEl("tspan", { x: layer.x * w, dy: i === 0 ? 0 : sizePx * 1.25 });
          ts.textContent = line;
          t.append(ts);
        });
        return t;
      }
      default:
        return svgEl("g");
    }
  }

  /** Render the layer list into the editor's SVG preview. */
  function renderAnnotateLayers(): void {
    if (!annotator) return;
    const { svg, layers, selectedId, box } = annotator;
    const w = box.width, h = box.height;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    const nodes = [];
    if (annotator && annotator.tool === "crop") { svg.replaceChildren(); annotator.onChange?.(); return; }
    for (const layer of layers) {
      // Each layer lives in its own <g> so the selection outline is a sibling
      // (never a child of a <rect>/<ellipse>).
      const g = svgEl("g");
      g.append(svgLayerEl(layer, w, h));
      if (selectedId && layer.id === selectedId) {
        const rot = layer.rot ? ` rotate(${layer.rot} ${(layer.x + (layer.w || 0) / 2) * w} ${(layer.y + (layer.h || 0) / 2) * h})` : null;
        const b = layerBounds(layer);
        const pad = 4 / Math.max(w, h);
        g.append(svgEl("rect", { x: (b.x0 - pad) * w, y: (b.y0 - pad) * h, width: (b.x1 - b.x0 + pad * 2) * w, height: (b.y1 - b.y0 + pad * 2) * h, fill: "none", stroke: "#8fb8ff", "stroke-width": 1.5, "stroke-dasharray": "4 3", "pointer-events": "none", transform: rot }));
        if (layer.kind === "line" || layer.kind === "arrow") {
          const P = (x: number, y: number): [number, number] => [x * w, y * h];
          const [p0, p1] = [P(layer.x0, layer.y0), P(layer.x1, layer.y1)];
          const [mx, my] = P(...lineMidpoint(layer));
          for (const [x, y, cls] of [[p0[0], p0[1], "end"], [p1[0], p1[1], "end"], [mx, my, "bend"]] as any[]) {
            const c = svgEl("circle", { cx: x, cy: y, r: 5, class: `annotate-handle annotate-handle-${cls}`, "data-handle": cls });
            g.append(c);
          }
        } else if (layer.kind === "rect" || layer.kind === "ellipse" || layer.kind === "text") {
          // 8 resize handles around the (rotated) bbox + a rotate handle above.
          const hx: any = [b.x0, (b.x0 + b.x1) / 2, b.x1], hy: any = [b.y0, (b.y0 + b.y1) / 2, b.y1];
          const names: any = [["nw", "n", "ne"], ["w", null, "e"], ["sw", "s", "se"]];
          for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
            const name = names[r][c];
            if (!name) continue;
            const [rx, ry] = rotatePoint(hx[c] * w, hy[r] * h, (layer.x + (layer.w || 0) / 2) * w, (layer.y + (layer.h || 0) / 2) * h, (layer.rot || 0) * Math.PI / 180);
            g.append(svgEl("rect", { x: rx - 4, y: ry - 4, width: 8, height: 8, rx: 1.5, class: `annotate-handle annotate-handle-${name}`, "data-handle": name }));
          }
          const cx = (layer.x + (layer.w || 0) / 2) * w, cy = (layer.y + (layer.h || 0) / 2) * h;
          const [rhx, rhy] = rotatePoint(cx, b.y0 * h - 24, cx, cy, (layer.rot || 0) * Math.PI / 180);
          g.append(svgEl("line", { x1: cx, y1: cy, x2: rhx, y2: rhy, stroke: "#8fb8ff", "stroke-width": 1, "pointer-events": "none", transform: rot }));
          g.append(svgEl("circle", { cx: rhx, cy: rhy, r: 5, class: "annotate-handle annotate-handle-rotate", "data-handle": "rotate" }));
        }
      }
      nodes.push(g);
    }
    svg.replaceChildren(...nodes);
    annotator?.onChange?.();
  }

  function openImageAnnotator(block: any, uid: any): void {
    closeAnnotator();
    const info = parseImageLine(block.text || "");
    if (!info) return;
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    if (!row) return;

    // Editor shows the currently visible region (crop applied) fit to the window.
    const crop = info.crop || [0, 0, 0, 0];
    const [cl, ct, cr, cb] = crop;
    const cw = Math.max(0.01, 1 - cl - cr), ch = Math.max(0.01, 1 - ct - cb);
    const imageEl = el("img", { class: "annotate-img", src: assetFileUrl(info.path), alt: "", draggable: "false", crossorigin: "anonymous" });
    const overlay = el("div", { class: "annotate-overlay" });
    const panel = el("div", { class: "annotate-panel" });
    const svg = svgEl("svg", { class: "annotate-svg" });
    const stage = el("div", { class: "annotate-stage" }, imageEl, svg);
    const sizeHint = el("span", { class: "annotate-size" });

    const state: any = {
      overlay, stage, svg, imageEl, block, uid, info,
      layers: [], redo: [],
      tool: "rect", color: ANNOTATE_COLORS[0], stroke: ANNOTATE_STROKES[1],
      textSize: 0.06, textBold: false, textItalic: false, textMono: false,
      selectedId: null, box: { width: 400, height: 300 }, idSeq: 1,
    };
    annotator = state;
    state.cropDraft = info.crop ? [...info.crop] : null; // pending crop in source fractions

    // ---- Crop overlay (shown when the Crop tool is active over the full source) ----
    let cropLayer: any = null;
    let cropDrag: any = null;
    const renderCropOverlay = () => {
      cropLayer?.remove();
      cropLayer = null;
      if (state.tool !== "crop") return;
      const w = state.box.width, h = state.box.height;
      const layer = svgEl("g", { class: "annotate-crop-layer" });
      // Dim everything, punch a hole via 4 shade rects around the selection.
      const [l, t, r, b] = state.cropSel || [0, 0, 0, 0];
      const x0 = l * w, y0 = t * h, x1 = (1 - r) * w, y1 = (1 - b) * h;
      const shade = (x: number, y: number, ww: number, hh: number) => svgEl("rect", { x, y, width: Math.max(0, ww), height: Math.max(0, hh), fill: "rgba(10,12,16,0.6)", "pointer-events": "none" });
      layer.append(
        shade(0, 0, w, y0), shade(0, y1, w, h - y1), shade(0, y0, x0, y1 - y0), shade(x1, y0, w - x1, y1 - y0),
        svgEl("rect", { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0), fill: "none", stroke: "#8fb8ff", "stroke-width": 1.5, "stroke-dasharray": "4 3", "pointer-events": "none" }),
      );
      for (const [hx, hy, name] of [[x0, y0, "nw"], [x1, y0, "ne"], [x0, y1, "sw"], [x1, y1, "se"], [(x0 + x1) / 2, y0, "n"], [(x0 + x1) / 2, y1, "s"], [x0, (y0 + y1) / 2, "w"], [x1, (y0 + y1) / 2, "e"]] as any[]) {
        layer.append(svgEl("rect", { x: hx - 4, y: hy - 4, width: 8, height: 8, rx: 1.5, class: `annotate-handle annotate-crop-handle annotate-handle-${name}`, "data-crop-handle": name }));
      }
      svg.append(layer);
      cropLayer = layer;
    };

    const fit = (fullSource = false) => {
      const nw = imageEl.naturalWidth || 600, nh = imageEl.naturalHeight || 400;
      // In crop mode the whole source is shown; otherwise the visible (cropped) region.
      const srcW = fullSource ? Math.max(1, Math.round(nw)) : Math.max(1, Math.round(nw * cw));
      const srcH = fullSource ? Math.max(1, Math.round(nh)) : Math.max(1, Math.round(nh * ch));
      const maxW = Math.max(200, window.innerWidth - 80), maxH = Math.max(160, window.innerHeight - 150);
      const k = Math.min(maxW / srcW, maxH / srcH, 1);
      // Preserve the source aspect: clamp the long side, derive the short side.
      let w = Math.round(srcW * k), h = Math.round(srcH * k);
      if (w < 80 || h < 60) {
        if (srcW >= srcH) { w = Math.max(80, w); h = Math.max(1, Math.round((w * srcH) / srcW)); }
        else { h = Math.max(60, h); w = Math.max(1, Math.round((h * srcW) / srcH)); }
      }
      state.box = { width: w, height: h };
      state.cropView = fullSource;
      stage.classList.toggle("crop-mode", fullSource);
      stage.style.width = `${w}px`;
      stage.style.height = `${h}px`;
      if (fullSource) {
        imageEl.style.width = `${w}px`;
        imageEl.style.height = `${h}px`;
        imageEl.style.left = "0px";
        imageEl.style.top = "0px";
        sizeHint.textContent = `${srcW} × ${srcH}`;
      } else {
        imageEl.style.width = `${w / cw}px`;
        imageEl.style.height = `${h / ch}px`;
        imageEl.style.left = `${(-cl / cw) * w}px`;
        imageEl.style.top = `${(-ct / ch) * h}px`;
        sizeHint.textContent = `${srcW} × ${srcH}`;
      }
      renderAnnotateLayers();
      if (fullSource) renderCropOverlay();
    };
    if (imageEl.complete && imageEl.naturalWidth) fit();
    else imageEl.addEventListener("load", () => fit(state.tool === "crop"), { once: true });

    // History: every layer mutation goes through pushLayer / remove / clear so
    // Undo and Redo work symmetrically.
    const record = (fn: any) => { state.redo = []; fn(); };
    const clearHistory = () => { state.redo = []; };
    const undo = () => {
      if (!state.layers.length) return;
      const last = state.layers.pop();
      state.redo.push(last);
      if (state.selectedId === last.id) state.selectedId = null;
      syncSelectionUI();
      renderAnnotateLayers();
    };
    const redo = () => {
      if (!state.redo.length) return;
      const layer = state.redo.pop();
      state.layers.push(layer);
      state.idSeq = Math.max(state.idSeq, (layer.id || 0) + 1);
      syncSelectionUI();
      renderAnnotateLayers();
    };
    const pushLayer = (layer: any) => record(() => { state.layers.push(layer); });
    const dropLayer = (layer: any) => record(() => { state.layers = state.layers.filter((l: any) => l !== layer); });

    // ---- Toolbar ----
    // Simple inline SVG glyphs (crisper than unicode: the old "▷" read as a play
    // symbol and "╱" read as a divider).
    const GLYPH: Record<string, string> = {
      select:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M3 1.5v11.2l2.9-2.7 1.9 4.2 1.7-.8-1.9-4.1h3.9L3 1.5z"/></svg>',
      rect:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2.2" y="3.6" width="11.6" height="8.8" rx="1.2"/></svg>',
      ellipse:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><ellipse cx="8" cy="8" rx="6" ry="4.6"/></svg>',
      line:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><line x1="2.6" y1="13.4" x2="13.4" y2="2.6"/></svg>',
      arrow:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2.6" y1="13.4" x2="12.6" y2="3.4"/><polyline points="6.4,3.4 12.6,3.4 12.6,9.6"/></svg>',
      pen:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 10.4c1.4-2.6 2.8-2.6 4.2-0.6s2.8 2 4.2-0.6 2.8-2 4.2 0.2"/><path d="M12.4 2.6l1 1-6.6 6.6-1.6.6.6-1.6z" fill="currentColor" stroke="none" opacity="0.85"/></svg>',
      text:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M2.4 2.2h11.2v2.4h-1.4V3.6H8.8v8.8h2v1.4H5.2v-1.4h2.2V3.6H4V4.6H2.4z"/></svg>',
      undo:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 3.2 2.4 6l2.8 2.8"/><path d="M2.8 6h6.4a3.6 3.6 0 0 1 0 7.2H6.6"/></svg>',
      redo:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.8 3.2 13.6 6l-2.8 2.8"/><path d="M13.2 6H6.8a3.6 3.6 0 0 0 0 7.2h2.6"/></svg>',
      clear:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2"/></svg>',
      crop:
        '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 1.8v9.6h9.6"/><path d="M1.8 4.6h9.6v9.6"/></svg>',
    };
    const glyphEl = (name: any) => { const s = el("span", { class: "annotate-glyph" }); s.innerHTML = GLYPH[name]; return s; };

    const toolDefs = [
      ["select", "Select — click a layer to move it, Delete removes it", "V"],
      ["rect", "Rectangle", "R"],
      ["ellipse", "Ellipse", "O"],
      ["line", "Line", "L"],
      ["arrow", "Arrow", "A"],
      ["pen", "Freehand", "P"],
      ["text", "Text — click to type at a point, or drag to draw a text box", "T"],
      ["crop", "Crop — drag to choose the visible area, then Apply", "C"],
    ];
    const toolBtns = new Map();
    const setTool = (t: any) => {
      const prev = state.tool;
      state.tool = t;
      for (const [k, b] of toolBtns) b.classList.toggle("active", k === t);
      // The text-box sub-controls only show while the Text tool is active.
      textOpts.style.display = t === "text" ? "flex" : "none";
      svg.style.cursor = t === "select" ? "default" : t === "text" ? "text" : "crosshair";
      if (t !== "select") { state.selectedId = null; renderAnnotateLayers(); }
      // Crop mode shows the full source image; leaving crop restores the view.
      if (t === "crop") { state.cropPreview = state.cropDraft || info.crop || null; state.cropSel = state.cropDraft || info.crop || null; fit(true); renderCropOverlay(); }
      else if (prev === "crop") { state.cropSel = null; renderCropOverlay(); fit(false); }
      renderAnnotateLayers();
    };
    const toolRow = el("div", { class: "annotate-row" });
    for (const [key, title, skey] of toolDefs) {
      const b = el("button", { class: "annotate-tool", title: `${title} (${skey})`, onmousedown: (ev: any) => { ev.preventDefault(); setTool(key); } }, glyphEl(key));
      toolBtns.set(key, b);
      toolRow.append(b);
    }

    // Colors: quick swatches + custom picker + hex/rgb field.
    const colorRow = el("div", { class: "annotate-row" });
    const syncColorUI = () => {
      const preset = ANNOTATE_COLORS.includes(state.color);
      colorRow.querySelectorAll(".annotate-swatch[data-color]").forEach((s: any) => {
        if (!s.dataset.color) return; // custom storage circle handled below
        s.classList.toggle("active", normalizeColor(s.dataset.color) === state.color);
      });
      colorRow.querySelector(".annotate-rainbow")?.classList.toggle("active", !preset);
      const custom = state.customColor;
      if (custom) {
        customSwatch.style.display = "inline-block";
        customSwatch.dataset.color = custom;
        customSwatch.style.background = custom;
        customSwatch.title = `Custom color ${custom}`;
        customSwatch.classList.toggle("active", state.color === custom);
      } else {
        customSwatch.style.display = "none";
      }
      state.colorPicker.value = state.color;
    };
    const selectedLayer = () => (state.selectedId ? state.layers.find((l: any) => l.id === state.selectedId) : null);
    const setColor = (c: any) => {
      const n = normalizeColor(c);
      if (!n) return false;
      state.color = n;
      const sel = selectedLayer();
      if (sel) {
        record(() => { sel.color = n; });
        renderAnnotateLayers();
      }
      syncColorUI();
      return true;
    };
    for (const c of ANNOTATE_COLORS) {
      const b = el("button", { class: "annotate-swatch", title: c, "data-color": c, style: `background:${c}`, onmousedown: (ev: any) => { ev.preventDefault(); setColor(c); } });
      colorRow.append(b);
    }
    // Custom color: a rainbow-gradient circle the same size as the swatches; the
    // real <input type=color> sits invisibly on top so clicking opens the picker.
    const CUSTOM_COLOR_KEY = "baseless.annotateCustomColor";
    state.colorPicker = el("input", {
      class: "annotate-color-input", type: "color", title: "Custom color",
      oninput: (ev: any) => {
        const n = normalizeColor(ev.target.value);
        if (n && !ANNOTATE_COLORS.includes(n)) {
          state.customColor = n;
          try { localStorage.setItem(CUSTOM_COLOR_KEY, n); } catch { /* ignore */ }
        }
        setColor(ev.target.value);
      },
    });
    const rainbow = el("label", { class: "annotate-swatch annotate-rainbow", title: "Custom color" }, state.colorPicker);
    // Single "last picked" storage circle for a custom color so it can be reused.
    state.customColor = (() => {
      try { return localStorage.getItem(CUSTOM_COLOR_KEY) || null; } catch { return null; }
    })();
    const customSwatch = el("button", {
      class: "annotate-swatch annotate-custom-swatch", title: "Last custom color", "data-color": "",
      onmousedown: (ev: any) => { ev.preventDefault(); if (state.customColor) setColor(state.customColor); },
    });
    colorRow.append(rainbow, customSwatch);

    // Stroke width: presets + numeric custom field.
    const strokeRow = el("div", { class: "annotate-row annotate-stroke-row" });
    const strokeBtns = new Map();
    const syncStrokeUI = () => {
      for (const [k, btn] of strokeBtns) btn.classList.toggle("active", Number(k) === Number(state.stroke));
      state.strokeNum.value = String(state.stroke);
    };
    const setStroke = (n: any) => {
      const v = Math.max(1, Math.min(200, Math.round(Number(n) || 0)));
      if (!Number.isFinite(v) || v < 1) return;
      state.stroke = v;
      const sel = selectedLayer();
      if (sel && sel.kind !== "text") {
        record(() => { sel.stroke = v; });
        renderAnnotateLayers();
      }
      syncStrokeUI();
    };
    for (const st of ANNOTATE_STROKES) {
      const b = el("button", { class: "annotate-stroke-btn", title: `Stroke ${st}px`, onmousedown: (ev: any) => { ev.preventDefault(); setStroke(st); } },
        el("span", { style: `height:${Math.max(2, Math.min(12, st))}px` }));
      strokeBtns.set(st, b);
      strokeRow.append(b);
    }
    state.strokeNum = el("input", { class: "annotate-stroke-num", type: "number", min: "1", max: "200", step: "1", title: "Custom stroke width (px)", value: String(state.stroke) });
    state.strokeNum.addEventListener("keydown", (ev: any) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { ev.preventDefault(); setStroke(state.strokeNum.value); state.strokeNum.blur(); }
      else if (ev.key === "Escape") { ev.preventDefault(); state.strokeNum.value = String(state.stroke); state.strokeNum.blur(); }
    });
    state.strokeNum.addEventListener("change", () => setStroke(state.strokeNum.value));
    strokeRow.append(state.strokeNum, el("span", { class: "annotate-size" }, "px"));

    // Text options (size presets + B/I/M), shown when the Text tool is active.
    const textOpts = el("div", { class: "annotate-row annotate-text-opts" });
    const textSizeBtns = new Map();
    const syncTextUI = () => {
      for (const [k, btn] of textSizeBtns) btn.classList.toggle("active", Math.abs(Number(k) - state.textSize) < 1e-9);
      const selText = selectedLayer()?.kind === "text" ? selectedLayer() : null;
      state.textBoldBtn.classList.toggle("active", selText ? !!selText.bold : state.textBold);
      state.textItalicBtn.classList.toggle("active", selText ? !!selText.italic : state.textItalic);
      state.textMonoBtn.classList.toggle("active", selText ? !!selText.mono : state.textMono);
      if (selText) {
        state.textSizeNum.value = String(Math.round((selText.size || 0.06) * 100));
        for (const [k, btn] of textSizeBtns) btn.classList.toggle("active", Math.abs(Number(k) - (selText.size || 0.06)) < 1e-9);
      } else {
        state.textSizeNum.value = String(Math.round(state.textSize * 100));
      }
    };
    for (const size of ANNOTATE_TEXT_SIZES) {
      const b = el("button", { class: "annotate-tool annotate-text-style", title: `Text size ${Math.round(size * 100)}% of image height`, onmousedown: (ev: any) => {
        ev.preventDefault();
        state.textSize = size;
        const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null;
        if (selT) { record(() => { selT.size = size; selT.h = Math.max(selT.h || 0, size * 1.3); }); renderAnnotateLayers(); }
        syncTextUI();
      } }, `${Math.round(size * 100)}`);
      b.style.fontSize = `${9 + Math.round(size * 60)}px`;
      textSizeBtns.set(size, b);
      textOpts.append(b);
    }
    state.textSizeNum = el("input", { class: "annotate-stroke-num", type: "number", min: "2", max: "40", step: "1", title: "Text size (% of image height)", value: String(Math.round(state.textSize * 100)) });
    const onTextSize = () => {
      const v = Number(state.textSizeNum.value);
      if (!Number.isFinite(v) || v < 1) { syncTextUI(); return; }
      const size = Math.max(0.01, Math.min(0.5, v / 100));
      state.textSize = size;
      const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null;
      if (selT) { record(() => { selT.size = size; selT.h = Math.max(selT.h || 0, size * 1.3); }); renderAnnotateLayers(); }
      syncTextUI();
    };
    state.textSizeNum.addEventListener("keydown", (ev: any) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); onTextSize(); state.textSizeNum.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); state.textSizeNum.value = String(Math.round(state.textSize * 100)); state.textSizeNum.blur(); } });
    state.textSizeNum.addEventListener("change", onTextSize);
    textOpts.append(state.textSizeNum, el("span", { class: "annotate-size" }, "%"));
    state.textBoldBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Bold", onmousedown: (ev: any) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.bold = !selT.bold; }); renderAnnotateLayers(); } else state.textBold = !state.textBold; syncTextUI(); } }, el("b", {}, "B"));
    state.textItalicBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Italic", onmousedown: (ev: any) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.italic = !selT.italic; }); renderAnnotateLayers(); } else state.textItalic = !state.textItalic; syncTextUI(); } }, el("i", {}, "I"));
    state.textMonoBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Monospace", onmousedown: (ev: any) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.mono = !selT.mono; }); renderAnnotateLayers(); } else state.textMono = !state.textMono; syncTextUI(); } }, "M");
    textOpts.append(state.textBoldBtn, state.textItalicBtn, state.textMonoBtn);

    const undoBtn = el("button", { class: "annotate-tool", title: `Undo (${formatShortcut("Z", platform)})`, onmousedown: (ev: any) => { ev.preventDefault(); if (!undoBtn.disabled) undo(); } }, glyphEl("undo"));
    const redoBtn = el("button", { class: "annotate-tool", title: `Redo (${formatShortcut("Shift+Z", platform)})`, onmousedown: (ev: any) => { ev.preventDefault(); if (!redoBtn.disabled) redo(); } }, glyphEl("redo"));
    const clearBtn = el("button", { class: "annotate-tool", title: "Reset / clear all annotations", onmousedown: (ev: any) => { ev.preventDefault(); if (clearBtn.disabled) return; record(() => { state.layers = []; state.redo = []; state.selectedId = null; }); renderAnnotateLayers(); } }, glyphEl("clear"));
    const cancelBtn = el("button", { class: "annotate-btn", onmousedown: (ev: any) => { ev.preventDefault(); state.requestClose?.(); } }, "Cancel");
    const applyBtn = el("button", { class: "annotate-btn primary", onmousedown: (ev: any) => { ev.preventDefault(); applyAnnotator(); } }, "Apply");

    const group = (label: string, ...nodes: any[]) =>
      el("div", { class: "annotate-group" },
        el("span", { class: "annotate-group-label" }, label),
        el("div", { class: "annotate-group-body" }, ...nodes),
      );
    const bar = el("div", { class: "annotate-bar" },
      group("Tools", toolRow, textOpts),
      group("Color", colorRow),
      group("Stroke", strokeRow),
      group("History", undoBtn, redoBtn, clearBtn),
      el("div", { class: "annotate-spacer" }),
      el("div", { class: "annotate-row" }, sizeHint, cancelBtn, applyBtn),
    );

    // Disable history buttons when there is nothing to do.
    const syncHistoryUI = () => {
      undoBtn.disabled = state.layers.length === 0;
      redoBtn.disabled = state.redo.length === 0;
      clearBtn.disabled = state.layers.length === 0;
    };
    const _renderAnnotateLayers = renderAnnotateLayers;
    // (renderAnnotateLayers is a module function using global annotator; wrap via annotator hook)
    state.onChange = syncHistoryUI;
    panel.append(bar, stage);
    overlay.append(panel);
    overlay.addEventListener("mousedown", (ev: any) => { if (ev.target === overlay) state.requestClose?.(); });
    document.body.append(overlay);
    setTool("rect");
    syncColorUI();
    syncStrokeUI();
    syncTextUI();
    syncHistoryUI();
    renderAnnotateLayers();

    // Reflect the selected layer's style in the toolbar (changing the toolbar
    // then edits that selection).
    const syncSelectionUI = () => {
      const sel = selectedLayer();
      if (sel) {
        state.color = normalizeColor(sel.color) || state.color;
        if (sel.kind !== "text") state.stroke = Number(sel.stroke) || state.stroke;
        if (sel.kind === "text") {
          state.textSize = sel.size || state.textSize;
          state.textBold = !!sel.bold; state.textItalic = !!sel.italic; state.textMono = !!sel.mono;
        }
      }
      syncColorUI();
      syncStrokeUI();
      syncTextUI();
    };

    // ---- Interaction ----
    const pt = (ev: any) => clampPoint(ev.clientX, ev.clientY, svg.getBoundingClientRect());
    let draw: any = null; // { layer, sx, sy }
    let move: any = null; // { layer, snapshot, px, py }
    let handleDrag: any = null; // { handle, layer, snapshot, px, py, cx, cy, startAngle, startRot }

    // Start dragging a selection handle: resize (8 compass handles), rotate, or a
    // line/arrow endpoint ("end") / bend midpoint ("bend").
    function startHandleDrag(handle: any, layer: any, p: any) {
      if (handle === "bend" && (layer.kind === "line" || layer.kind === "arrow")) {
        const [mx, my] = lineMidpoint(layer);
        handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), ox: mx, oy: my, px: p.x, py: p.y };
        return;
      }
      if (handle === "end" && (layer.kind === "line" || layer.kind === "arrow")) {
        // Which endpoint is closer to the pointer?
        const d0 = Math.hypot(p.x - layer.x0, p.y - layer.y0);
        const d1 = Math.hypot(p.x - layer.x1, p.y - layer.y1);
        handleDrag = { handle, which: d0 <= d1 ? 0 : 1, layer, snapshot: JSON.parse(JSON.stringify(layer)) };
        return;
      }
      if (handle === "rotate") {
        const cx = layer.x + (layer.w || 0) / 2, cy = layer.y + (layer.h || 0) / 2;
        handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), cx, cy, startAngle: Math.atan2(p.y - cy, p.x - cx), startRot: layer.rot || 0 };
        return;
      }
      if (["n", "s", "e", "w", "ne", "nw", "se", "sw"].includes(handle)) {
        handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), px: p.x, py: p.y };
      }
    }

    // Inline text editing. `box` (optional) is the layer's text box (normalized);
    // without it, text is a single free-flowing line at the clicked point.
    const editText = (layerOrNull: any, at: any, { isNewBox = false }: any = {}) => {
      // `isNewBox`: layerOrNull is a not-yet-pushed text layer carrying the
      // drawn box (x,y,w,h); committing pushes it to the layer list.
      const layer = layerOrNull;
      const layerId = layer ? layer.id : state.idSeq++;
      const text = layer ? layer.text : "";
      const color = layer ? layer.color : state.color;
      const size = layer ? layer.size : state.textSize;
      const fontStyle = layer
        ? { bold: !!layer.bold, italic: !!layer.italic, mono: !!layer.mono }
        : { bold: state.textBold, italic: state.textItalic, mono: state.textMono };
      const sizePx = Math.max(10, size * state.box.height);
      // Multiline contenteditable-style textarea: Shift+Enter adds a line, Enter commits.
      const t = el("textarea", { class: "annotate-text-input", rows: "1", placeholder: "Type text…", spellcheck: "false" });
      t.value = text;
      const bx = layer ? layer.x : at.x, by = layer ? layer.y : at.y;
      const bw = layer && layer.w ? layer.w : null, bh = layer && layer.h ? layer.h : null;
      t.style.left = `${bx * state.box.width}px`;
      t.style.top = `${by * state.box.height}px`;
      t.style.fontSize = `${sizePx}px`;
      t.style.color = color;
      t.style.fontFamily = fontStyle.mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "system-ui, -apple-system, sans-serif";
      t.style.fontWeight = fontStyle.bold ? "700" : "400";
      t.style.fontStyle = fontStyle.italic ? "italic" : "normal";
      if (bw) {
        t.style.width = `${Math.max(24, bw * state.box.width)}px`;
        t.style.minHeight = `${Math.max(sizePx * 1.3, (bh || 0) * state.box.height)}px`;
        t.addEventListener("input", () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; });
      }
      stage.append(t);
      t.focus();
      if (layer) t.select();
      let done = false;
      const commit = () => {
        if (done) return;
        done = true;
        const v = t.value.trim();
        const hPx = t.scrollHeight || sizePx * 1.3;
        t.remove();
        if (layer && !isNewBox) {
          if (v) {
            // Editing an existing layer: update in place; the edit is itself a
            // history step, so the redo branch clears.
            layer.text = v;
            if (bw) layer.w = bw;
            layer.h = Math.max(layer.h || 0, hPx / state.box.height);
            clearHistory();
          } else {
            dropLayer(layer);
          }
        } else if (v) {
          const existing = state.layers.find((l: any) => l.id === layerId);
          const newLayer: any = { id: layerId, kind: "text", x: clamp01(bx), y: clamp01(by), text: v, size, color, ...fontStyle };
          if (layer && isNewBox) newLayer.id = layer.id;
          if (bw) {
            newLayer.w = clamp01(bw);
            newLayer.h = Math.min(1 - clamp01(by), hPx / state.box.height);
          } else {
            // Free-flowing text: no box width → one line, width from the text.
            const scratch = (svgLayerEl as any).__scratch || ((svgLayerEl as any).__scratch = document.createElement("canvas").getContext("2d"));
            scratch.font = textFont(newLayer, sizePx);
            newLayer.w = Math.max(0.01, Math.min(1 - clamp01(bx), scratch.measureText(v).width / state.box.width));
            newLayer.h = Math.min(1 - clamp01(by), sizePx * 1.3 / state.box.height);
          }
          if (existing) Object.assign(existing, newLayer);
          else pushLayer(newLayer);
        }
        renderAnnotateLayers();
      };
      t.addEventListener("keydown", (ev: any) => {
        ev.stopPropagation();
        if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); commit(); }
        else if (ev.key === "Escape") { ev.preventDefault(); done = true; t.remove(); renderAnnotateLayers(); }
      });
      t.addEventListener("blur", commit);
    };

    const topLayerAt = (p: any, kinds: any = null) => {
      for (let i = state.layers.length - 1; i >= 0; i--) {
        const L = state.layers[i];
        if (kinds && !kinds.includes(L.kind)) continue;
        if (hitTestLayer(L, p.x, p.y, 0.03)) return L;
      }
      return null;
    };

    const onDown = (ev: any) => {
      if (ev.button !== 0 || ev.target.closest(".annotate-text-input")) return;
      ev.preventDefault();
      const p = pt(ev);
      if (state.tool === "crop") {
        const handle = ev.target.closest?.(".annotate-crop-handle");
        const cur = state.cropSel || [0, 0, 0, 0];
        if (handle) {
          const name = handle.dataset.cropHandle;
          const x0 = cur[0], y0 = cur[1], x1 = 1 - cur[2], y1 = 1 - cur[3];
          cropDrag = {
            handle: name, start: { x0, y0, x1, y1 },
            anchor: { x: name.includes("w") ? x1 : name.includes("e") ? x0 : (x0 + x1) / 2, y: name.includes("n") ? y1 : name.includes("s") ? y0 : (y0 + y1) / 2 },
          };
        } else {
          cropDrag = { newSel: true, start: { x: p.x, y: p.y } };
          state.cropSel = [p.x, p.y, 1 - p.x, 1 - p.y];
        }
        renderCropOverlay();
        return;
      }
      if (state.tool === "select") {
        // Handles take priority over layer hit-testing.
        const handle = ev.target.closest?.(".annotate-handle");
        const sel = selectedLayer();
        if (handle && sel) {
          startHandleDrag(handle.dataset.handle, sel, p);
          return;
        }
        const hit = topLayerAt(p);
        state.selectedId = hit ? hit.id : null;
        syncSelectionUI();
        renderAnnotateLayers();
        if (hit) move = { layer: hit, snapshot: JSON.parse(JSON.stringify(hit)), px: p.x, py: p.y };
        return;
      }
      if (state.tool === "text") {
        // Text with no drag = "type from this point". Waiting for mouseup tells
        // us whether the user is drawing a box instead.
        draw = { textStart: p, sx: p.x, sy: p.y };
        return;
      }
      const base = { id: state.idSeq++, color: state.color, stroke: state.stroke };
      let layer;
      if (state.tool === "pen") layer = { ...base, kind: "pen", points: [[p.x, p.y]] };
      else if (state.tool === "rect" || state.tool === "ellipse") layer = { ...base, kind: state.tool, x: p.x, y: p.y, w: 0, h: 0 };
      else layer = { ...base, kind: state.tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      state.layers.push(layer);
      draw = { layer, sx: p.x, sy: p.y };
      renderAnnotateLayers();
    };

    const onMove = (ev: any) => {
      if (!draw && !move && !handleDrag && !cropDrag) return;
      const p = pt(ev);
      if (cropDrag) {
        if (cropDrag.newSel) {
          const sx = cropDrag.start.x, sy = cropDrag.start.y;
          const x0 = Math.min(sx, p.x), x1 = Math.max(sx, p.x), y0 = Math.min(sy, p.y), y1 = Math.max(sy, p.y);
          state.cropSel = [x0, y0, 1 - x1, 1 - y1];
        } else {
          const s0 = cropDrag.start, a = cropDrag.anchor, h = cropDrag.handle;
          let x0 = s0.x0, y0 = s0.y0, x1 = s0.x1, y1 = s0.y1;
          if (h.includes("n")) { y0 = Math.min(p.y, a.y - 0.02); y1 = a.y; }
          if (h.includes("s")) { y1 = Math.max(p.y, a.y + 0.02); y0 = a.y; }
          if (h.includes("w")) { x0 = Math.min(p.x, a.x - 0.02); x1 = a.x; }
          if (h.includes("e")) { x1 = Math.max(p.x, a.x + 0.02); x0 = a.x; }
          if (h === "n" || h === "s") { x0 = s0.x0; x1 = s0.x1; }
          if (h === "w" || h === "e") { y0 = s0.y0; y1 = s0.y1; }
          const cl = Math.max(0, Math.round(x0 * 1000) / 1000), ct = Math.max(0, Math.round(y0 * 1000) / 1000);
          const cr = Math.max(0, Math.round((1 - x1) * 1000) / 1000), cb = Math.max(0, Math.round((1 - y1) * 1000) / 1000);
          state.cropSel = [cl, ct, cr, cb];
        }
        renderCropOverlay();
        return;
      }
      if (handleDrag) {
        const h = handleDrag, L = h.layer, s = h.snapshot;
        if (h.handle === "rotate") {
          const ang = Math.atan2(p.y - h.cy, p.x - h.cx) - h.startAngle;
          let deg = h.startRot + (ang * 180) / Math.PI;
          if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
          L.rot = Math.round(deg * 10) / 10;
          syncSelectionUI(); // (no-op for rotate)
        } else if (h.handle === "bend") {
          // Compute the perpendicular offset that puts the curve midpoint under
          // the pointer: bend = (p - chordMidpoint) projected / normalised.
          const chordDx = s.x1 - s.x0, chordDy = s.y1 - s.y0;
          const len = Math.hypot(chordDx, chordDy) || 1;
          const nx = -chordDy / len, ny = chordDx / len; // unit normal
          const dx = p.x - (s.x0 + s.x1) / 2, dy = p.y - (s.y0 + s.y1) / 2;
          const off = dx * nx + dy * ny; // normalized perpendicular distance
          L.bend = Math.round(off * len * 1000);
        } else if (h.handle === "end") {
          const dx = p.x - (h.which === 0 ? s.x0 : s.x1), dy = p.y - (h.which === 0 ? s.y0 : s.y1);
          if (h.which === 0) {
            L.x0 = Math.max(0, Math.min(1, s.x0 + dx)); L.y0 = Math.max(0, Math.min(1, s.y0 + dy));
          } else {
            L.x1 = Math.max(0, Math.min(1, s.x1 + dx)); L.y1 = Math.max(0, Math.min(1, s.y1 + dy));
          }
        } else {
          const dx = p.x - h.px, dy = p.y - h.py;
          if (L.rot) resizeRotatedLayer(L, s, h.handle, dx, dy);
          else resizeLayerFromHandle(L, s, h.handle, dx, dy);
        }
        renderAnnotateLayers();
        return;
      }
      if (move) {
        const L = move.layer, s = move.snapshot;
        // Clamp the delta as a whole using the layer's bounding box so the
        // shape never squeezes/deforms at the edges.
        const b = layerBounds(s);
        let dx = p.x - move.px, dy = p.y - move.py;
        dx = Math.max(-b.x0, Math.min(1 - b.x1, dx));
        dy = Math.max(-b.y0, Math.min(1 - b.y1, dy));
        const shift = (x: any, y: any) => [Math.max(0, Math.min(1, x + dx)), Math.max(0, Math.min(1, y + dy))];
        if (L.kind === "rect" || L.kind === "ellipse" || L.kind === "text") {
          L.x = s.x + dx; L.y = s.y + dy;
        } else if (L.kind === "pen") {
          L.points = s.points.map(([x, y]: any) => shift(x, y));
        } else {
          [L.x0, L.y0] = shift(s.x0, s.y0);
          [L.x1, L.y1] = shift(s.x1, s.y1);
        }
        renderAnnotateLayers();
        return;
      }
      if (draw.textStart) {
        // Text-box drag preview (a faint dashed rectangle while dragging).
        if (!draw.preview) {
          draw.preview = svgEl("rect", { class: "annotate-textbox-preview", fill: "rgba(111,140,255,0.08)", stroke: "#8fb8ff", "stroke-width": 1.2, "stroke-dasharray": "4 3", "pointer-events": "none" });
          svg.append(draw.preview);
          draw.box = { x: draw.textStart.x, y: draw.textStart.y, w: 0, h: 0 };
        }
        const w = p.x - draw.sx, h = p.y - draw.sy;
        const box = { x: Math.min(draw.sx, p.x), y: Math.min(draw.sy, p.y), w: Math.abs(w), h: Math.abs(h) };
        draw.box = box;
        draw.preview.setAttribute("x", box.x * state.box.width);
        draw.preview.setAttribute("y", box.y * state.box.height);
        draw.preview.setAttribute("width", box.w * state.box.width);
        draw.preview.setAttribute("height", box.h * state.box.height);
        return;
      }
      const L = draw.layer;
      if (L.kind === "pen") {
        const last = L.points[L.points.length - 1];
        if (Math.hypot(p.x - last[0], p.y - last[1]) > 0.002) L.points.push([p.x, p.y]);
      } else if (L.kind === "rect" || L.kind === "ellipse") {
        L.x = Math.min(draw.sx, p.x); L.y = Math.min(draw.sy, p.y);
        L.w = Math.abs(p.x - draw.sx); L.h = Math.abs(p.y - draw.sy);
      } else {
        L.x1 = p.x; L.y1 = p.y;
      }
      renderAnnotateLayers();
    };

    const onUp = () => {
      if (cropDrag) {
        const [l, t, r, b] = state.cropSel || [0, 0, 0, 0];
        // Normalize: a zero-area selection means the full image.
        state.cropSel = [l, t, r, b].map((n: any) => Math.max(0, Math.min(1, Math.round(n * 1000) / 1000)));
        const cw2 = 1 - state.cropSel[0] - state.cropSel[2], ch2 = 1 - state.cropSel[1] - state.cropSel[3];
        state.cropDraft = cw2 > 0.01 && ch2 > 0.01 ? state.cropSel : null;
        cropDrag = null;
        return;
      }
      if (handleDrag) {
        clearHistory();
        handleDrag = null;
        return;
      }
      if (draw?.textStart) {
        const start = draw.textStart, box = draw.box;
        draw.preview?.remove();
        if (box && box.w > 0.02 && box.h > 0.02) {
          // Drawn rectangle → constrained text box.
          editText({ id: state.idSeq++, kind: "text", x: box.x, y: box.y, w: box.w, h: box.h, text: "", size: state.textSize, color: state.color,
            bold: state.textBold, italic: state.textItalic, mono: state.textMono }, { x: box.x, y: box.y }, { isNewBox: true });
        } else {
          // Plain click → free-flowing text from that point.
          editText(null, start);
        }
        draw = null;
        move = null;
        return;
      }
      if (draw) {
        const L = draw.layer;
        const b = layerBounds(L);
        const tiny = L.kind === "pen"
          ? (L.points || []).length < 2
          : b.x1 - b.x0 < 0.01 && b.y1 - b.y0 < 0.01;
        if (tiny) {
          state.layers = state.layers.filter((x: any) => x !== L);
          renderAnnotateLayers();
        } else {
          // A new layer is a history step: clear the redo branch.
          clearHistory();
        }
      }
      if (move) clearHistory();
      draw = null;
      move = null;
    };

    const onDblClick = (ev: any) => {
      if (state.tool !== "select") return;
      const p = pt(ev);
      const hit = topLayerAt(p, ["text"]);
      if (!hit) return;
      ev.preventDefault();
      editText(hit, { x: hit.x, y: hit.y });
    };

    const hasChanges = () => state.layers.length > 0
      || JSON.stringify(state.cropDraft || null) !== JSON.stringify(info.crop || null);
    state.requestClose = async () => {
      if (!hasChanges()) { closeAnnotator(); return; }
      const ok = await confirmDialog({
        title: "Discard changes?",
        message: "You have unsaved changes to this image. Close the editor and discard them?",
        confirmLabel: "Discard",
      });
      if (ok) closeAnnotator();
    };
    const onKey = (ev: any) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        if (document.activeElement?.matches?.(".annotate-text-input")) return; // text box handles its own Esc
        state.requestClose();
        return;
      }
      if (document.activeElement?.matches?.("input, textarea")) return;
      const k = ev.key.toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && k === "s") { ev.preventDefault(); applyAnnotator(); return; }
      if ((ev.ctrlKey || ev.metaKey) && k === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo(); else undo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && k === "y") {
        ev.preventDefault();
        redo();
        return;
      }
      if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const hit = toolDefs.find(([, , skey]: any) => skey.toLowerCase() === k);
        if (hit) { ev.preventDefault(); setTool(hit[0]); return; }
      }
      if ((ev.key === "Delete" || ev.key === "Backspace") && state.tool === "select" && state.selectedId) {
        ev.preventDefault();
        const id = state.selectedId;
        record(() => { state.layers = state.layers.filter((x: any) => x.id !== id); state.selectedId = null; });
        renderAnnotateLayers();
      }
    };

    // A toolbar button mousedown prevents default focus handling; if the user
    // releases over the toolbar, the window-level mouseup/pointerup still ends
    // the drag. `blur` covers the window losing focus mid-drag.
    const endDrag = () => { draw?.preview?.remove(); draw = null; move = null; handleDrag = null; cropDrag = null; };
    svg.addEventListener("mousedown", onDown);
    svg.addEventListener("dblclick", onDblClick);
    document.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("blur", endDrag);
    document.addEventListener("keydown", onKey);
    state.cleanup = () => {
      document.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("blur", endDrag);
      document.removeEventListener("keydown", onKey);
    };
  }

  function closeAnnotator() {
    if (!annotator) return;
    annotator.cleanup?.();
    annotator.overlay.remove();
    annotator = null;
  }

  /** Flatten layers into a new PNG asset and rewrite the block to point at it. */
  async function applyAnnotator() {
    const state = annotator;
    if (!state || state.applying) return;
    // Commit any open inline text box before flattening.
    if (document.activeElement?.matches?.(".annotate-text-input")) (document.activeElement as any).blur();
    const info = state.info;
    const nextCrop = state.cropDraft && state.cropDraft.some((n: any) => n > 0.0005) ? state.cropDraft : null;
    const cropChanged = JSON.stringify(nextCrop || null) !== JSON.stringify(info.crop || null);
    if (!state.layers.length && !cropChanged) { closeAnnotator(); return; }
    state.applying = true;
    const { block } = state;
    // Crop-only change: keep the existing asset and just store the new crop region
    // (non-destructive, like the old crop tool).
    if (!state.layers.length) {
      block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: nextCrop } as any);
      closeAnnotator();
      blocksCommit();
      rerenderMain();
      return;
    }
    const img = state.imageEl;
    if (!img.complete || !img.naturalWidth) { showToast("Image not loaded yet"); state.applying = false; return; }
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const [l, t, r, b] = nextCrop || [0, 0, 0, 0];
    const cw = Math.max(0.01, 1 - l - r), ch = Math.max(0.01, 1 - t - b);
    const srcX = Math.round(nw * l), srcY = Math.round(nh * t);
    const outW = Math.max(1, Math.round(nw * cw)), outH = Math.max(1, Math.round(nh * ch));
    const canvas = document.createElement("canvas");
    canvas.width = outW; canvas.height = outH;
    const ctx: any = canvas.getContext("2d");
    ctx.drawImage(img, srcX, srcY, outW, outH, 0, 0, outW, outH);
    drawLayers(ctx, state.layers, outW, outH);
    if (!canAddImages()) { showToast("Images are disabled in this workspace"); state.applying = false; return; }
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const processed = await compressImageForStorage("annotated.png", base64, "image/png");
    const res = await api.request("store_asset", { filename: processed.name || "annotated.webp", data_base64: processed.base64 });
    if (!res.ok) { showToast(`Couldn't save annotated image: ${res.error}`); state.applying = false; return; }
    block.__prevAnnotatePath = info.path;
    block.text = formatImageLine({ alt: info.alt, path: res.result.path, width: info.width, crop: null });
    closeAnnotator();
    blocksCommit();
    rerenderMain();
  }

  // Clicking anywhere outside an image (or pressing Escape) deselects it and
  // hides its resize handles / tools.
  document.addEventListener("mousedown", (e: any) => {
    if (e.target.closest?.(".image-wrap")) return;
    document.querySelectorAll(".image-wrap.selected").forEach((w: any) => w.classList.remove("selected"));
  }, true);
  document.addEventListener("keydown", (e: any) => {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".image-wrap.selected").forEach((w: any) => w.classList.remove("selected"));
    const cropping = document.querySelector(".image-wrap.cropping");
    if (cropping) (cropping as any).__cancelCrop?.();
  });

  /**
   * Crop mode. All overlay elements live INSIDE `.image-view`, positioned in
   * view-relative px, so the selection always lines up with what's visible.
   * The crop stored is absolute source fractions taking any existing crop into
   * account (re-cropping narrows the current crop, never shifts it).
   */
  function enterImageCrop(block: any, uid: any) {
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    const wrap = row?.querySelector(".image-wrap");
    const view = wrap?.querySelector(".image-view");
    if (!wrap || !view || wrap.classList.contains("cropping")) return;
    wrap.classList.add("cropping");
    const info = parseImageLine(block.text || "");
    const oldCrop = info?.crop || [0, 0, 0, 0];

    const stage = el("div", { class: "image-crop-stage" });
    const shade = el("div", { class: "image-crop-shade" });
    const sel = el("div", { class: "image-crop-sel" });
    const bar = el(
      "div",
      { class: "image-crop-bar" },
      el("span", { class: "image-crop-hint" }, "Drag to select the crop area"),
      el("button", { class: "image-tool-btn", onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); cancel(); } }, "Cancel"),
      el("button", { class: "image-tool-btn primary", onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); apply(); } }, "Apply"),
    );
    stage.append(shade, sel, bar);
    view.append(stage);

    let drag: any = null;
    const clearSel = () => { sel.style.display = "none"; sel.style.left = ""; sel.style.top = ""; sel.style.width = ""; sel.style.height = ""; };
    const teardown = () => {
      wrap.classList.remove("cropping");
      stage.remove();
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      (wrap as any).__cancelCrop = undefined;
    };
    const cancel = () => { drag = null; teardown(); };
    (wrap as any).__cancelCrop = cancel;

    const onDown = (ev: any) => {
      if (ev.target.closest(".image-crop-bar")) return;
      ev.preventDefault();
      ev.stopPropagation();
      const v = view.getBoundingClientRect();
      const x0 = Math.max(v.left, Math.min(v.right, ev.clientX));
      const y0 = Math.max(v.top, Math.min(v.bottom, ev.clientY));
      drag = { x0, y0, v };
      sel.style.display = "block";
      sel.style.left = `${x0 - v.left}px`;
      sel.style.top = `${y0 - v.top}px`;
      sel.style.width = "0px";
      sel.style.height = "0px";
    };
    const onMove = (ev: any) => {
      if (!drag) return;
      const v = drag.v;
      const x1 = Math.max(v.left, Math.min(v.right, ev.clientX));
      const y1 = Math.max(v.top, Math.min(v.bottom, ev.clientY));
      const l = Math.min(drag.x0, x1), t = Math.min(drag.y0, y1);
      sel.style.left = `${l - v.left}px`;
      sel.style.top = `${t - v.top}px`;
      sel.style.width = `${Math.abs(x1 - drag.x0)}px`;
      sel.style.height = `${Math.abs(y1 - drag.y0)}px`;
    };
    const onUp = () => { drag = null; };

    const apply = () => {
      const v = view.getBoundingClientRect();
      const sr = sel.getBoundingClientRect();
      let nextCrop = info?.crop ?? null;
      if (info && sr.width > 4 && sr.height > 4) {
        // Selection as fractions of the currently visible viewport.
        const vl = Math.max(0, (sr.left - v.left) / v.width);
        const vt = Math.max(0, (sr.top - v.top) / v.height);
        const vr = Math.max(0, (v.right - sr.right) / v.width);
        const vb = Math.max(0, (v.bottom - sr.bottom) / v.height);
        // Map through the existing crop to absolute source fractions.
        const cw = 1 - oldCrop[0] - oldCrop[2], ch = 1 - oldCrop[1] - oldCrop[3];
        const l = oldCrop[0] + vl * cw, t = oldCrop[1] + vt * ch;
        const r = oldCrop[2] + vr * cw, b = oldCrop[3] + vb * ch;
        nextCrop = [l, t, r, b].map((n: any) => Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000) as any;
      }
      teardown();
      if (info) {
        block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: nextCrop } as any);
        blocksCommit();
        rerenderMain();
      }
    };

    view.addEventListener("mousedown", onDown, true);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }
  return { openImageAnnotator, closeAnnotator, applyAnnotator, enterImageCrop };
}
