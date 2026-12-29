// Diagram blocks: lazy Mermaid previews/export/fullscreen viewer plus
// KaTeX math blocks and SVG graphing-calculator blocks.
import { MERMAID_TEMPLATE, isMermaidLang, mermaidThemeVariables, mermaidErrorText, mermaidSvgIntrinsicSize, mermaidFitView, mermaidZoomView, mermaidPanView, mermaidExportFileName, mermaidSvgForExport, mermaidBackgroundColor } from "../mermaid-block.js";
import { sampleGraph, graphNiceTicks } from "../graph-model.js";
import { themeForSlot } from "../themes.js";
import { autosizeBlockSource } from "./code-blocks.js";
import type { ElBuilder } from "./types.js";

interface DiagramState {
  theme: any;
  fontOptions: any;
  selection: any;
}

export interface DiagramBlockContext {
  el: ElBuilder;
  state: DiagramState;
  api: { exportDiagramSvg?: (args: any) => Promise<any>; [key: string]: any };
  showToast: (message: string) => void;
  escapeHtml: (text: string) => string;
  setTablerIcon: (node: any, icon: string) => void;
  setActiveBlock: (uid: any) => void;
  blocksCommit: () => void;
}

export function createDiagramBlockFeature(ctx: DiagramBlockContext) {
  const { el, state, api, showToast, escapeHtml, setTablerIcon, setActiveBlock, blocksCommit } = ctx;
  let mermaidLibPromise: any = null;
  let mermaidRenderSeq = 0;

  function loadMermaidLib(): Promise<any> {
    if (!mermaidLibPromise) {
      // @ts-expect-error generated mermaid bundle has no declaration
      mermaidLibPromise = import("../mermaid.bundle.js").then((mod: any) => mod.default || mod);
    }
    return mermaidLibPromise;
  }

  /** Debounced Mermaid render into a preview host (stale renders are ignored). */
  function scheduleMermaidRender(host: any, text: string, immediate = false): void {
    if (!host) return;
    host.__mermaidText = text;
    if (host.__mermaidTimer) clearTimeout(host.__mermaidTimer);
    host.__mermaidTimer = setTimeout(() => {
      host.__mermaidTimer = null;
      renderMermaidPreview(host, text);
    }, immediate ? 0 : 180);
  }

  async function renderMermaidPreview(host: any, text: string): Promise<void> {
    if (!host || !host.isConnected) return;
    const seq = (host.__mermaidSeq || 0) + 1;
    host.__mermaidSeq = seq;
    const src = String(text || "").trim();
    host.classList.remove("has-error");
    if (!src) {
      host.replaceChildren(el("div", { class: "mermaid-loading" }, "Write a Mermaid diagram to preview it."));
      return;
    }
    host.replaceChildren(el("div", { class: "mermaid-loading" }, "Rendering diagram…"));
    try {
      const mermaid = await loadMermaidLib();
      if (!host.isConnected || host.__mermaidSeq !== seq) return;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        themeVariables: mermaidThemeVariables(themeForSlot(state.theme, "graph"), state.fontOptions),
        fontFamily: "inherit",
      });
      await mermaid.parse(src);
      if (!host.isConnected || host.__mermaidSeq !== seq) return;
      const renderId = `mermaid-diagram-${++mermaidRenderSeq}`;
      const { svg } = await mermaid.render(renderId, src);
      if (!host.isConnected || host.__mermaidSeq !== seq) return;
      const diagram = el("div", { class: "mermaid-diagram" });
      diagram.innerHTML = svg;
      host.replaceChildren(diagram);
      host.classList.remove("has-error");
    } catch (err: any) {
      if (!host.isConnected || host.__mermaidSeq !== seq) return;
      host.classList.add("has-error");
      host.replaceChildren(el("div", { class: "mermaid-error", role: "status" }, mermaidErrorText(err)));
    }
  }

  /** Best title for naming/saving the current page's diagram. */
  function mermaidDiagramTitle(): string {
    const sel = state.selection;
    if (sel?.kind === "page" && sel.data?.title) return sel.data.title;
    if (sel?.kind === "database" && sel.data?.name) return sel.data.name;
    return "diagram";
  }

  let mermaidBgMenuClose: any = null;
  let mermaidBgMenuAnchor: any = null;

  /** Close the open Mermaid background dropdown (if any). */
  function closeMermaidBgMenu(): void {
    const close = mermaidBgMenuClose;
    mermaidBgMenuClose = null;
    mermaidBgMenuAnchor = null;
    if (close) close();
  }

  /** Open (or toggle) the Mermaid background dropdown: Light, Dark, Default,
   *  with a checkmark on the current setting. Anchored to `anchor`. */
  function openMermaidBgMenu(anchor: any, currentMode: any, onPick: (mode: any) => void): void {
    const sameAnchor = mermaidBgMenuAnchor === anchor;
    closeMermaidBgMenu();
    if (sameAnchor) return;
    const current = currentMode === "light" || currentMode === "dark" ? currentMode : "default";
    const menu = el("div", { class: "mermaid-bg-menu", role: "menu", "aria-label": "Diagram background" });
    const close = () => {
      menu.remove();
      document.removeEventListener("mousedown", onOutside, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", close);
      anchor.setAttribute("aria-expanded", "false");
      if (mermaidBgMenuClose === close) mermaidBgMenuClose = null;
      if (mermaidBgMenuAnchor === anchor) mermaidBgMenuAnchor = null;
    };
    const onOutside = (e: any) => {
      if (!menu.contains(e.target) && !anchor.contains?.(e.target)) close();
    };
    const onKey = (e: any) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
      anchor.focus?.({ preventScroll: true });
    };
    for (const [mode, label] of [["light", "Light"], ["dark", "Dark"], ["default", "Default"]]) {
      const selected = current === mode;
      menu.append(el("button", {
        class: "mermaid-bg-menu-item", type: "button", role: "menuitemradio",
        "aria-checked": selected ? "true" : "false", "data-bg-mode": mode,
        onmousedown: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          close();
          onPick(mode === "default" ? "" : mode);
        },
      },
        el("span", { class: "mermaid-bg-menu-label" }, label),
        el("span", { class: "mermaid-bg-menu-check", "aria-hidden": "true" }, selected ? "✓" : ""),
      ));
    }
    document.body.append(menu);
    const rect = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth || 150;
    const mh = menu.offsetHeight || 104;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 8, rect.left));
    let top = rect.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 4);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    anchor.setAttribute("aria-expanded", "true");
    document.addEventListener("mousedown", onOutside, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", close);
    mermaidBgMenuClose = close;
    mermaidBgMenuAnchor = anchor;
  }

  /** Save a rendered Mermaid SVG (host element or raw SVG markup) as a file. */
  async function exportMermaidSvg(source: any, title = "", backgroundOverride = ""): Promise<void> {
    const svgEl = typeof source === "string" ? null : source?.querySelector?.(".mermaid-diagram svg");
    const markup = typeof source === "string" ? source : svgEl?.outerHTML || "";
    if (!markup) { showToast("Diagram is not ready yet"); return; }
    const mode = backgroundOverride || (typeof source === "string" ? "" : source?.dataset?.mermaidBg || "");
    const themeBackground = mermaidThemeVariables(themeForSlot(state.theme, "graph"), state.fontOptions).background;
    const background = mermaidBackgroundColor(mode, themeBackground);
    const svg = mermaidSvgForExport(markup, { background });
    const fileName = mermaidExportFileName(title || mermaidDiagramTitle());
    try {
      if (api?.exportDiagramSvg) {
        const res = await api.exportDiagramSvg({ svg, fileName });
        if (res?.canceled) return;
        if (res?.ok) { showToast("SVG saved"); return; }
        showToast(`Could not save SVG${res?.error ? `: ${res.error}` : ""}`);
        return;
      }
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = el("a", { href: url, download: fileName });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast("SVG exported");
    } catch {
      showToast("Could not save SVG");
    }
  }

  /** Open a Mermaid diagram in a fullscreen viewer with buttons for zoom/fit,
   *  SVG save, drag-to-pan and Ctrl+wheel zoom around the pointer. */
  function openMermaidFullscreen(host: any, title = ""): void {
    document.querySelector(".mermaid-fullscreen-overlay")?.remove();
    const sourceSvg = host?.querySelector?.(".mermaid-diagram svg");
    if (!sourceSvg) { showToast("Diagram is not ready yet"); return; }
    const markup = sourceSvg.outerHTML;
    const { width: contentWidth, height: contentHeight } = mermaidSvgIntrinsicSize(markup);
    const diagramTitle = title || mermaidDiagramTitle();
    const previousActive = document.activeElement;
    const initialBg = host?.dataset?.mermaidBg;
    let backgroundMode = initialBg === "light" || initialBg === "dark" ? initialBg : "";

    let view = { scale: 1, tx: 0, ty: 0 };
    const overlay = el("div", {
      class: "mermaid-fullscreen-overlay", role: "dialog", "aria-modal": "true",
      "aria-label": "Mermaid diagram full screen", tabindex: "-1",
    });
    const toolbar = el("div", { class: "mermaid-fullscreen-toolbar" });
    const titleEl = el("div", { class: "mermaid-fullscreen-title" }, diagramTitle);
    const controls = el("div", { class: "mermaid-fullscreen-controls" });
    const viewport = el("div", { class: "mermaid-fullscreen-viewport", title: "Drag to pan · Ctrl+wheel to zoom" });
    const stage = el("div", {
      class: "mermaid-fullscreen-stage",
      style: `width:${contentWidth}px;height:${contentHeight}px`,
    });
    const clone = sourceSvg.cloneNode(true);
    clone.setAttribute("width", String(contentWidth));
    clone.setAttribute("height", String(contentHeight));
    clone.style.display = "block";
    clone.style.width = "100%";
    clone.style.height = "100%";
    clone.style.maxWidth = "none";
    stage.append(clone);
    viewport.append(stage);

    const zoomLabel = el("span", { class: "mermaid-fullscreen-zoom", "aria-live": "polite" }, "100%");
    const applyView = () => {
      stage.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`;
      zoomLabel.textContent = `${Math.round(view.scale * 100)}%`;
    };
    const viewportSize = () => ({
      width: viewport.clientWidth || window.innerWidth || 1,
      height: viewport.clientHeight || window.innerHeight || 1,
    });
    const fit = () => {
      const { width, height } = viewportSize();
      view = mermaidFitView({
        contentWidth, contentHeight, viewportWidth: width, viewportHeight: height, padding: 40,
      });
      applyView();
    };
    const actualSize = () => {
      const { width, height } = viewportSize();
      view = { scale: 1, tx: (width - contentWidth) / 2, ty: (height - contentHeight) / 2 };
      applyView();
    };
    const zoomBy = (factor: number, clientX: any = null, clientY: any = null) => {
      const r = viewport.getBoundingClientRect();
      const cx = clientX == null ? (r.width || viewportSize().width) / 2 : clientX - r.left;
      const cy = clientY == null ? (r.height || viewportSize().height) / 2 : clientY - r.top;
      view = mermaidZoomView(view, factor, { x: cx, y: cy });
      applyView();
    };
    const close = () => {
      closeMermaidBgMenu();
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      if (previousActive && previousActive.isConnected && typeof (previousActive as any).focus === "function") {
        (previousActive as any).focus({ preventScroll: true });
      }
    };
    const btn = (glyph: any, titleText: any, action: any, extraClass = "") => el("button", {
      class: `mermaid-fullscreen-btn mi${extraClass ? ` ${extraClass}` : ""}`,
      type: "button", title: titleText, "aria-label": titleText,
      onclick: (e: any) => { e.preventDefault(); action(); },
    }, glyph);

    const bgBtn = btn("format_color_fill", "Background color", () => openMermaidBgMenu(bgBtn, backgroundMode, (mode: any) => setBackground(mode)), "mermaid-fullscreen-bg");
    bgBtn.setAttribute("aria-haspopup", "menu");
    bgBtn.setAttribute("aria-expanded", "false");
    bgBtn.classList.toggle("active", backgroundMode !== "");
    function setBackground(mode: any): void {
      backgroundMode = mode === "light" || mode === "dark" ? mode : "";
      if (backgroundMode) viewport.dataset.mermaidBg = backgroundMode;
      else delete viewport.dataset.mermaidBg;
      if (host?.__setMermaidBg) host.__setMermaidBg(backgroundMode);
      else if (host) {
        if (backgroundMode) host.dataset.mermaidBg = backgroundMode;
        else delete host.dataset.mermaidBg;
      }
      bgBtn.classList.toggle("active", backgroundMode !== "");
      bgBtn.setAttribute("aria-pressed", backgroundMode !== "" ? "true" : "false");
    }
    if (backgroundMode) viewport.dataset.mermaidBg = backgroundMode;

    controls.append(
      btn("zoom_out", "Zoom out", () => zoomBy(1 / 1.25)),
      zoomLabel,
      btn("zoom_in", "Zoom in", () => zoomBy(1.25)),
      btn("fit_screen", "Fit diagram to window", fit),
      btn("view_real_size", "Reset zoom to 100%", actualSize),
      bgBtn,
      btn("download", "Save diagram as SVG", () => { void exportMermaidSvg(markup, diagramTitle, backgroundMode); }, "mermaid-fullscreen-save"),
      btn("close", "Close full screen (Esc)", close, "mermaid-fullscreen-close"),
    );
    toolbar.append(titleEl, controls);
    overlay.append(toolbar, viewport);

    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomBy(1.25); return; }
      if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomBy(1 / 1.25); return; }
      if (e.key === "0") { e.preventDefault(); fit(); }
    };
    const onResize = () => fit();
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);

    let drag: any = null;
    viewport.addEventListener("pointerdown", (e: any) => {
      if (e.button !== 0) return;
      drag = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
      viewport.classList.add("panning");
      try { viewport.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
    });
    viewport.addEventListener("pointermove", (e: any) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      view = mermaidPanView(
        { scale: view.scale, tx: drag.tx, ty: drag.ty },
        e.clientX - drag.x,
        e.clientY - drag.y,
      );
      applyView();
    });
    const endDrag = (e: any) => {
      if (!drag || (e && e.pointerId !== drag.pointerId)) return;
      drag = null;
      viewport.classList.remove("panning");
    };
    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);
    viewport.addEventListener("wheel", (e: any) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
      } else {
        view = mermaidPanView(view, -e.deltaX, -e.deltaY);
        applyView();
      }
    }, { passive: false });

    document.body.append(overlay);
    overlay.focus({ preventScroll: true });
    fit();
  }

  /** Highlight code with hljs (falls back to escaped plain text). */
  // ---- Math blocks (bundled KaTeX, MathML output, lazy-loaded) ---------------
  let katexLibPromise: any = null;
  function loadKatexLib(): Promise<any> {
    if (!katexLibPromise) katexLibPromise = import("../math.bundle.js").then((mod) => mod.default || mod);
    return katexLibPromise;
  }

  function scheduleMathRender(host: any, text: string, immediate = false): void {
    if (!host) return;
    host.__mathText = text;
    if (host.__mathTimer) clearTimeout(host.__mathTimer);
    host.__mathTimer = setTimeout(() => {
      host.__mathTimer = null;
      void renderMathPreview(host, host.__mathText);
    }, immediate ? 0 : 120);
  }

  async function renderMathPreview(host: any, text: string): Promise<void> {
    if (!host || !host.isConnected) return;
    const seq = (host.__mathSeq || 0) + 1;
    host.__mathSeq = seq;
    const src = String(text ?? "").trim();
    host.classList.remove("has-error");
    if (!src) {
      host.replaceChildren(el("div", { class: "math-placeholder" }, "Type LaTeX math, for example \\frac{a}{b} = c"));
      return;
    }
    try {
      const katex = await loadKatexLib();
      if (!host.isConnected || host.__mathSeq !== seq) return;
      const html = katex.renderToString(src, { output: "mathml", displayMode: true, throwOnError: true, strict: "ignore" });
      const rendered = el("div", { class: "math-render" });
      rendered.innerHTML = html;
      host.replaceChildren(rendered);
      host.classList.remove("has-error");
    } catch (err: any) {
      if (!host.isConnected || host.__mathSeq !== seq) return;
      host.classList.add("has-error");
      const message = String((err && err.message) || err || "Invalid math").replace(/^KaTeX parse error:\s*/i, "");
      host.replaceChildren(el("div", { class: "math-error", role: "status" }, `Math error: ${message}`));
    }
  }

  function renderMathBlock(block: any, uid: any, blocks: any): any {
    const preview = el("div", { class: "math-preview", "aria-label": "Rendered math" });
    const source = el("textarea", {
      class: "math-source", spellcheck: "false", wrap: "off", "data-uid": String(uid),
      placeholder: "LaTeX math, e.g. \\frac{a}{b} = \\sqrt{x}",
      "aria-label": "LaTeX math source",
    });
    source.value = block.text || "";
    const toggleBtn = el("button", {
      class: "small-btn math-source-toggle", type: "button", title: "Hide formula", "aria-label": "Hide formula", "aria-pressed": "false",
      onmousedown: (e: any) => {
        e.preventDefault();
        block.preview_only = block.preview_only !== true;
        syncSourceVisibility();
        blocksCommit();
        if (!block.preview_only) requestAnimationFrame(() => { autosizeBlockSource(source); source.focus(); });
      },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "code_off"));
    const copyBtn = el("button", {
      class: "small-btn math-copy", type: "button", title: "Copy LaTeX", "aria-label": "Copy LaTeX",
      onmousedown: (e: any) => { e.preventDefault(); try { navigator.clipboard?.writeText(block.text || "").catch(() => {}); } catch { /* ignore */ } showToast("Copied math"); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "copy"));
    const wrap = el("div", { class: "math-block" },
      el("div", { class: "math-toolbar" }, el("span", { class: "math-label" }, "LaTeX math"), el("span", { class: "math-spacer" }), toggleBtn, copyBtn),
      preview,
      source,
    );
    function syncSourceVisibility() {
      const hidden = block.preview_only === true;
      wrap.classList.toggle("source-hidden", hidden);
      source.hidden = hidden;
      setTablerIcon(toggleBtn, hidden ? "code" : "code_off");
      const label = hidden ? "Show formula" : "Hide formula";
      toggleBtn.title = label;
      toggleBtn.setAttribute("aria-label", label);
      toggleBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    }
    syncSourceVisibility();
    source.addEventListener("input", () => {
      block.text = source.value;
      scheduleMathRender(preview, block.text);
      autosizeBlockSource(source);
      blocksCommit();
    });
    source.addEventListener("focus", () => setActiveBlock(uid));
    scheduleMathRender(preview, block.text, true);
    requestAnimationFrame(() => autosizeBlockSource(source));
    return wrap;
  }

  // ---- Graphing calculator blocks (SVG function graphs) ----------------------
  let graphSvgSeq = 0;

  function formatGraphNumber(n: any): string {
    const v = Number(n);
    if (!Number.isFinite(v)) return "";
    if (Math.abs(v) < 1e-10) return "0";
    const abs = Math.abs(v);
    if (abs >= 1e6 || abs < 1e-4) return v.toExponential(2).replace(/\.?0+e/, "e");
    return String(Math.round(v * 1e6) / 1e6);
  }

  function graphSvgMarkup(sampled: any): string {
    const W = 640;
    const H = 400;
    const pad = { left: 48, right: 18, top: 16, bottom: 32 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const { xmin, xmax, ymin, ymax } = sampled.window;
    const sx = (x: number) => pad.left + ((x - xmin) / (xmax - xmin)) * plotW;
    const sy = (y: number) => pad.top + (1 - (y - ymin) / (ymax - ymin)) * plotH;
    const clipId = `graph-clip-${++graphSvgSeq}`;
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="graph-svg" role="img" aria-label="Function graph">`);
    out.push(`<defs><clipPath id="${clipId}"><rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}"/></clipPath></defs>`);
    const xTicks = graphNiceTicks(xmin, xmax, 8);
    const yTicks = graphNiceTicks(ymin, ymax, 8);
    if (sampled.grid) {
      out.push('<g class="graph-grid">');
      for (const x of xTicks as number[]) {
        const px = sx(x);
        if (px >= pad.left - 0.5 && px <= pad.left + plotW + 0.5) out.push(`<line class="graph-grid-line" x1="${px.toFixed(1)}" y1="${pad.top}" x2="${px.toFixed(1)}" y2="${pad.top + plotH}"/>`);
      }
      for (const y of yTicks as number[]) {
        const py = sy(y);
        if (py >= pad.top - 0.5 && py <= pad.top + plotH + 0.5) out.push(`<line class="graph-grid-line" x1="${pad.left}" y1="${py.toFixed(1)}" x2="${pad.left + plotW}" y2="${py.toFixed(1)}"/>`);
      }
      out.push("</g>");
    }
    if (xmin <= 0 && xmax >= 0) {
      const ax = sx(0);
      out.push(`<line class="graph-axis-line" x1="${ax.toFixed(1)}" y1="${pad.top}" x2="${ax.toFixed(1)}" y2="${pad.top + plotH}"/>`);
    }
    if (ymin <= 0 && ymax >= 0) {
      const ay = sy(0);
      out.push(`<line class="graph-axis-line" x1="${pad.left}" y1="${ay.toFixed(1)}" x2="${pad.left + plotW}" y2="${ay.toFixed(1)}"/>`);
    }
    out.push('<g class="graph-labels">');
    for (const x of xTicks as number[]) {
      const px = sx(x);
      if (px < pad.left - 0.5 || px > pad.left + plotW + 0.5) continue;
      out.push(`<text class="graph-tick-label" x="${px.toFixed(1)}" y="${pad.top + plotH + 19}" text-anchor="middle">${escapeHtml(formatGraphNumber(x))}</text>`);
    }
    for (const y of yTicks as number[]) {
      const py = sy(y);
      if (py < pad.top - 0.5 || py > pad.top + plotH + 0.5) continue;
      out.push(`<text class="graph-tick-label" x="${pad.left - 8}" y="${py.toFixed(1)}" text-anchor="end" dominant-baseline="middle">${escapeHtml(formatGraphNumber(y))}</text>`);
    }
    out.push("</g>");
    const spanY = ymax - ymin;
    out.push(`<g class="graph-curves" clip-path="url(#${clipId})">`);
    for (const curve of sampled.curves) {
      const parts = [];
      for (const seg of curve.segments) {
        for (let i = 0; i < seg.length; i++) {
          const p = seg[i];
          const clampedY = Math.max(ymin - spanY * 4, Math.min(ymax + spanY * 4, p.y));
          parts.push(`${i === 0 ? "M" : "L"}${sx(p.x).toFixed(2)} ${sy(clampedY).toFixed(2)}`);
        }
      }
      if (parts.length) out.push(`<path class="graph-curve" d="${parts.join(" ")}" fill="none" stroke="${curve.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><title>${escapeHtml(curve.source)}</title></path>`);
    }
    out.push("</g>");
    out.push(`<rect class="graph-plot-border" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="none"/>`);
    out.push("</svg>");
    return out.join("");
  }

  function renderGraphPreview(host: any, block: any, zoomLabel: any = null): void {
    if (!host) return;
    const source = String(block.text || "").trim();
    if (!source) {
      host.classList.remove("has-error");
      host.replaceChildren(el("div", { class: "graph-placeholder" }, "Type a function such as y = sin(x) to draw it. Multiple lines plot multiple curves; use xmin/xmax/ymin/ymax to set the window."));
      if (zoomLabel) zoomLabel.textContent = "";
      return;
    }
    const sampled = sampleGraph(source, { samples: 720, zoom: Number(block.__graphZoom) || 1 });
    const wrap = el("div", { class: "graph-render" });
    wrap.innerHTML = graphSvgMarkup(sampled);
    if (sampled.curves.length) {
      wrap.append(el("div", { class: "graph-legend" }, ...sampled.curves.map((curve) =>
        el("span", { class: "graph-legend-item" }, el("span", { class: "graph-legend-dot", style: `background:${curve.color}` }), curve.source),
      )));
    }
    if (sampled.errors.length) {
      wrap.append(el("div", { class: "graph-errors", role: "status" }, ...sampled.errors.map((msg) => el("div", { class: "graph-error" }, msg))));
    }
    host.classList.toggle("has-error", sampled.curves.length === 0 && sampled.errors.length > 0);
    host.replaceChildren(wrap);
    if (zoomLabel) {
      const w = sampled.window;
      zoomLabel.textContent = `x [${formatGraphNumber(w.xmin)}, ${formatGraphNumber(w.xmax)}] · y [${formatGraphNumber(w.ymin)}, ${formatGraphNumber(w.ymax)}]`;
    }
  }

  function renderGraphBlock(block: any, uid: any, blocks: any): any {
    const preview = el("div", { class: "graph-preview", "aria-label": "Function graph preview" });
    const zoomLabel = el("span", { class: "graph-window-label" });
    const source = el("textarea", {
      class: "graph-source", spellcheck: "false", wrap: "off", "data-uid": String(uid),
      placeholder: "y = sin(x)\n# optional window:\nxmin = -10\nxmax = 10\nymin = -10\nymax = 10",
      "aria-label": "Graphing calculator expressions",
    });
    source.value = block.text || "";
    let timer: any = 0;
    const rerender = () => {
      if (timer) { clearTimeout(timer); timer = 0; }
      renderGraphPreview(preview, block, zoomLabel);
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = 0; renderGraphPreview(preview, block, zoomLabel); }, 100);
    };
    const zoom = (factor: number) => {
      const cur = Number(block.__graphZoom) || 1;
      block.__graphZoom = Math.max(0.1, Math.min(100, cur * factor));
      rerender();
    };
    const toggleBtn = el("button", {
      class: "small-btn graph-source-toggle", type: "button", title: "Hide formula", "aria-label": "Hide formula", "aria-pressed": "false",
      onmousedown: (e: any) => {
        e.preventDefault();
        block.preview_only = block.preview_only !== true;
        syncSourceVisibility();
        blocksCommit();
        if (!block.preview_only) requestAnimationFrame(() => { autosizeBlockSource(source); source.focus(); });
      },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "code_off"));
    const copyBtn = el("button", {
      class: "small-btn", type: "button", title: "Copy expressions", "aria-label": "Copy expressions",
      onmousedown: (e: any) => { e.preventDefault(); try { navigator.clipboard?.writeText(block.text || "").catch(() => {}); } catch { /* ignore */ } showToast("Copied graph expressions"); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "copy"));
    const zoomOut = el("button", { class: "small-btn graph-zoom-btn", type: "button", title: "Zoom out", "aria-label": "Zoom out", onmousedown: (e: any) => { e.preventDefault(); zoom(0.8); } }, "−");
    const zoomIn = el("button", { class: "small-btn graph-zoom-btn", type: "button", title: "Zoom in", "aria-label": "Zoom in", onmousedown: (e: any) => { e.preventDefault(); zoom(1.25); } }, "+");
    const zoomReset = el("button", { class: "small-btn graph-zoom-btn", type: "button", title: "Reset zoom", "aria-label": "Reset zoom", onmousedown: (e: any) => { e.preventDefault(); block.__graphZoom = 1; rerender(); } }, "Reset");
    const wrap = el("div", { class: "graph-block" },
      el("div", { class: "graph-toolbar" },
        el("span", { class: "graph-label" }, "Graphing calculator"),
        el("span", { class: "graph-spacer" }),
        zoomLabel,
        el("span", { class: "graph-zoom-controls" }, zoomOut, zoomIn, zoomReset),
        toggleBtn,
        copyBtn,
      ),
      preview,
      source,
    );
    function syncSourceVisibility() {
      const hidden = block.preview_only === true;
      wrap.classList.toggle("source-hidden", hidden);
      source.hidden = hidden;
      setTablerIcon(toggleBtn, hidden ? "code" : "code_off");
      const label = hidden ? "Show formula" : "Hide formula";
      toggleBtn.title = label;
      toggleBtn.setAttribute("aria-label", label);
      toggleBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    }
    syncSourceVisibility();
    source.addEventListener("input", () => {
      block.text = source.value;
      schedule();
      autosizeBlockSource(source);
      blocksCommit();
    });
    source.addEventListener("focus", () => setActiveBlock(uid));
    rerender();
    requestAnimationFrame(() => autosizeBlockSource(source));
    return wrap;
  }
  return {
    scheduleMermaidRender, renderMermaidPreview, mermaidDiagramTitle, closeMermaidBgMenu,
    exportMermaidSvg, openMermaidFullscreen, openMermaidBgMenu, scheduleMathRender, renderMathPreview,
    renderMathBlock, renderGraphPreview, renderGraphBlock,
  };
}
