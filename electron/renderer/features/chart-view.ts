// Chart blocks: database-backed SVG charts, host interactivity (tooltips,
// series highlighting, drag-to-zoom), cached table loading and settings dialog.
import { CHART_TYPES, CHART_AGGREGATIONS, CHART_LEGEND_POSITIONS, CHART_PALETTES, chartPaletteColors, defaultChartConfig, normalizeChartConfig, parseChartConfig, serializeChartConfig, buildChartData } from "../chart-model.js";
import { renderChartSvg } from "../chart-svg.js";
import { propTypeForColumn } from "../properties-model.js";
import { generalScheme, highlightPaletteFor, themeForSlot } from "../themes.js";
import type { ElBuilder } from "./types.js";

interface ChartState {
  theme: any;
  elements: any[];
}

export interface ChartContext {
  el: ElBuilder;
  state: ChartState;
  api: { request(cmd: string, args?: Record<string, unknown>): Promise<any> };
}

export function createChartFeature(ctx: ChartContext) {
  const { el, state, api } = ctx;
  const chartTableCache = new Map();
  let chartTooltipEl: any = null;

  function ensureChartTooltip(): any {
    if (chartTooltipEl && chartTooltipEl.isConnected) return chartTooltipEl;
    chartTooltipEl = el("div", { class: "chart-tooltip", role: "tooltip", hidden: "" });
    document.body.append(chartTooltipEl);
    return chartTooltipEl;
  }

  function hideChartTooltip() {
    if (!chartTooltipEl) return;
    chartTooltipEl.remove();
    chartTooltipEl = null;
  }

  function showChartTooltip(mark: any, clientX: number, clientY: number): void {
    let tip = null;
    try { tip = JSON.parse(mark.getAttribute("data-chart-tip") || "null"); } catch { tip = null; }
    if (!tip || typeof tip !== "object") return;
    const node = ensureChartTooltip();
    const heading = el("div", { class: "chart-tooltip-heading" },
      tip.title ? el("div", { class: "chart-tooltip-title" }, String(tip.title)) : null,
      tip.subtitle ? el("div", { class: "chart-tooltip-subtitle" }, String(tip.subtitle)) : null,
    );
    const head = el("div", { class: "chart-tooltip-head" },
      tip.color ? el("span", { class: "chart-tooltip-swatch", style: `background:${tip.color}` }) : null,
      heading,
    );
    const rows = Array.isArray(tip.rows) ? tip.rows.filter((r: any) => Array.isArray(r) && r.length >= 2) : [];
    const rowsNode = rows.length
      ? el("div", { class: "chart-tooltip-rows" },
          ...rows.map(([key, value]: [any, any]) => el("div", { class: "chart-tooltip-row" },
            el("span", { class: "chart-tooltip-key" }, String(key)),
            el("span", { class: "chart-tooltip-val" }, String(value)),
          )))
      : null;
    node.replaceChildren(head, rowsNode);
    node.hidden = false;
    const rect = node.getBoundingClientRect();
    const pad = 8;
    let left = clientX + 16;
    if (left + rect.width > window.innerWidth - pad) left = clientX - rect.width - 16;
    let top = clientY - rect.height - 14;
    if (top < pad) top = clientY + 18;
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - rect.height - pad);
    node.style.left = `${Math.round(Math.max(pad, left))}px`;
    node.style.top = `${Math.round(Math.max(pad, top))}px`;
  }

  function setChartSeriesHover(host: any, series: any): void {
    const diagram = host?.querySelector?.(".chart-diagram");
    if (!diagram) return;
    const key = series == null || series === "" ? null : String(series);
    for (const node of diagram.querySelectorAll("[data-chart-series]")) {
      const active = key != null && node.getAttribute("data-chart-series") === key;
      node.classList.toggle("chart-series-active", active);
      node.classList.toggle("chart-series-dim", key != null && !active);
    }
  }

  function chartMarkFromEvent(host: any, target: any): any {
    if (!(target instanceof Element)) return null;
    const mark = target.closest("[data-chart-tip], [data-chart-series]");
    return mark && host.contains(mark) ? mark : null;
  }

  function paintChartHost(host: any): void {
    const state = host?.__chartState;
    const diagram = host?.querySelector?.(".chart-diagram");
    if (!state || !diagram) return;
    hideChartTooltip();
    const svg = renderChartSvg(state.model, state.config, { ...state.opts, zoom: host.__chartZoom || null });
    diagram.innerHTML = svg;
    updateChartZoomControls(host);
  }

  function updateChartZoomControls(host: any): void {
    const controls = host?.querySelector?.(".chart-zoom-controls");
    if (!controls) return;
    const state = host.__chartState;
    const zoomable = !!(state && state.model && state.model.ok && (state.model.kind === "category" || state.model.kind === "xy"));
    controls.hidden = !zoomable;
    if (!zoomable) { controls.replaceChildren(); return; }
    const zoomed = !!host.__chartZoom;
    controls.replaceChildren(
      el("span", { class: "chart-zoom-hint" }, zoomed ? "Zoomed in" : "Drag over the plot to zoom"),
      el("button", {
        class: "small-btn chart-zoom-reset", type: "button", disabled: zoomed ? null : "disabled",
        title: "Reset zoom",
        onmousedown: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          if (!host.__chartZoom) return;
          host.__chartZoom = null;
          paintChartHost(host);
        },
      }, "Reset zoom"),
    );
  }

  function svgClientToViewBox(svg: any, clientX: number, clientY: number): any {
    try {
      if (svg.createSVGPoint && svg.getScreenCTM) {
        const pt = svg.createSVGPoint();
        pt.x = clientX; pt.y = clientY;
        const m = svg.getScreenCTM();
        if (m) { const p = pt.matrixTransform(m.inverse()); return { x: p.x, y: p.y }; }
      }
    } catch { /* fall through */ }
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox && svg.viewBox.baseVal;
    if (!vb) return null;
    return {
      x: vb.x + ((clientX - r.left) / Math.max(1, r.width)) * vb.width,
      y: vb.y + ((clientY - r.top) / Math.max(1, r.height)) * vb.height,
    };
  }

  function startChartZoomDrag(host: any, svg: any, e: any): void {
    const meta = svg.querySelector(".chart-zoom-meta");
    if (!meta) return;
    const plot = String(meta.getAttribute("data-zoom-plot") || "").split(/\s+/).map(Number);
    if (plot.length !== 4 || !plot.every(Number.isFinite)) return;
    const [px, py, pw, ph] = plot as [number, number, number, number];
    const rawStart = svgClientToViewBox(svg, e.clientX, e.clientY);
    if (!rawStart || rawStart.x < px || rawStart.x > px + pw || rawStart.y < py || rawStart.y > py + ph) return;
    const clip = (p: any) => ({
      x: Math.max(px, Math.min(px + pw, p.x)),
      y: Math.max(py, Math.min(py + ph, p.y)),
    });
    const start = clip(rawStart);
    const selection = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    selection.setAttribute("class", "chart-zoom-selection");
    selection.setAttribute("rx", "2");
    selection.setAttribute("pointer-events", "none");
    selection.setAttribute("x", start.x.toFixed(1));
    selection.setAttribute("y", start.y.toFixed(1));
    selection.setAttribute("width", "0");
    selection.setAttribute("height", "0");
    svg.append(selection);
    let moved = false;
    host.__chartZoomDragging = true;
    const onMove = (me: any) => {
      const raw = svgClientToViewBox(svg, me.clientX, me.clientY);
      if (!raw) return;
      const cur = clip(raw);
      const x = Math.min(start.x, cur.x), y = Math.min(start.y, cur.y);
      const w = Math.abs(cur.x - start.x), h = Math.abs(cur.y - start.y);
      if (!moved && (w > 6 || h > 6)) { moved = true; hideChartTooltip(); }
      if (w > 6 || h > 6) moved = true;
      selection.setAttribute("x", x.toFixed(1));
      selection.setAttribute("y", y.toFixed(1));
      selection.setAttribute("width", w.toFixed(1));
      selection.setAttribute("height", h.toFixed(1));
    };
    const onUp = (ue: any) => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      host.__chartZoomDragging = false;
      const rawCur = svgClientToViewBox(svg, ue.clientX, ue.clientY) || start;
      const cur = clip(rawCur);
      const x0 = Math.min(start.x, cur.x), x1 = Math.max(start.x, cur.x);
      const y0 = Math.min(start.y, cur.y), y1 = Math.max(start.y, cur.y);
      selection.remove();
      if (!moved || x1 - x0 < 8 || y1 - y0 < 8) return;
      const fx0 = Math.max(0, Math.min(1, (x0 - px) / pw));
      const fx1 = Math.max(0, Math.min(1, (x1 - px) / pw));
      const fy0 = Math.max(0, Math.min(1, (y0 - py) / ph));
      const fy1 = Math.max(0, Math.min(1, (y1 - py) / ph));
      const kind = meta.getAttribute("data-zoom-kind");
      if (kind === "category") {
        const startCat = Number(meta.getAttribute("data-zoom-cat-start")) || 0;
        const count = Number(meta.getAttribute("data-zoom-cat-count")) || 0;
        if (!count) return;
        const rel0 = Math.min(count - 1, Math.max(0, Math.floor(fx0 * count)));
        const rel1 = Math.min(count - 1, Math.max(0, Math.floor(fx1 * count)));
        const i0 = startCat + Math.min(rel0, rel1);
        const i1 = startCat + Math.max(rel0, rel1);
        const yMin = Number(meta.getAttribute("data-zoom-y-min"));
        const yMax = Number(meta.getAttribute("data-zoom-y-max"));
        if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || yMax === yMin) return;
        const span = yMax - yMin;
        const high = yMax - fy0 * span, low = yMax - fy1 * span;
        host.__chartZoom = { kind: "category", i0, i1, yMin: Math.min(high, low), yMax: Math.max(high, low) };
      } else if (kind === "xy") {
        const xMin = Number(meta.getAttribute("data-zoom-x-min")), xMax = Number(meta.getAttribute("data-zoom-x-max"));
        const yMin = Number(meta.getAttribute("data-zoom-y-min")), yMax = Number(meta.getAttribute("data-zoom-y-max"));
        if (![xMin, xMax, yMin, yMax].every(Number.isFinite)) return;
        const newX0 = xMin + (xMax - xMin) * fx0, newX1 = xMin + (xMax - xMin) * fx1;
        const span = yMax - yMin;
        const high = yMax - fy0 * span, low = yMax - fy1 * span;
        host.__chartZoom = { kind: "xy", xMin: newX0, xMax: newX1, yMin: Math.min(high, low), yMax: Math.max(high, low) };
      } else {
        return;
      }
      paintChartHost(host);
    };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
  }

  function installChartInteractivity(host: any): void {
    if (!host || host.__chartHoverBound) return;
    host.__chartHoverBound = true;
    host.addEventListener("pointermove", (e: any) => {
      if (host.__chartZoomDragging) return;
      const mark = chartMarkFromEvent(host, e.target);
      if (!mark) {
        hideChartTooltip();
        setChartSeriesHover(host, null);
        return;
      }
      const series = mark.getAttribute("data-chart-series");
      setChartSeriesHover(host, series);
      if (mark.hasAttribute("data-chart-tip")) showChartTooltip(mark, e.clientX, e.clientY);
      else hideChartTooltip();
    });
    host.addEventListener("pointerdown", (e: any) => {
      const mark = chartMarkFromEvent(host, e.target);
      if (mark) {
        setChartSeriesHover(host, mark.getAttribute("data-chart-series"));
        if (mark.hasAttribute("data-chart-tip")) showChartTooltip(mark, e.clientX, e.clientY);
      }
      if (e.button !== 0 || e.pointerType === "touch") return;
      const svg = e.target instanceof Element ? e.target.closest("svg.chart-svg") : null;
      if (svg && host.contains(svg) && svg.querySelector(".chart-zoom-meta")) startChartZoomDrag(host, svg, e);
    });
    const hide = () => {
      hideChartTooltip();
      setChartSeriesHover(host, null);
    };
    host.addEventListener("pointerleave", hide);
    host.addEventListener("pointercancel", hide);
  }

  async function fetchChartTable(tableId: string): Promise<any> {
    if (!tableId) return null;
    if (chartTableCache.has(tableId)) return chartTableCache.get(tableId);
    const r = await api.request("table", { tableId, raw: true });
    if (!r || !r.ok || !r.result) return null;
    const table = {
      id: tableId,
      name: r.result.name || tableId,
      column_defs: r.result.column_defs || [],
      rows: r.result.rows || [],
    };
    chartTableCache.set(tableId, table);
    return table;
  }

  function scheduleChartRender(host: any, text: string, immediate = false): void {
    if (!host) return;
    host.__chartText = text;
    if (host.__chartTimer) clearTimeout(host.__chartTimer);
    host.__chartTimer = setTimeout(() => {
      host.__chartTimer = null;
      void renderChartPreview(host, text);
    }, immediate ? 0 : 180);
  }

  async function renderChartPreview(host: any, text: string): Promise<void> {
    if (!host || !host.isConnected) return;
    hideChartTooltip();
    const seq = (host.__chartSeq || 0) + 1;
    host.__chartSeq = seq;
    const parsed = parseChartConfig(text);
    if (!parsed.ok) {
      host.replaceChildren(el("div", { class: "chart-empty chart-error", role: "status" }, parsed.error));
      return;
    }
    const cfg = parsed.config;
    if (!cfg.tableId) {
      host.replaceChildren(el("div", { class: "chart-empty" }, "Choose a database and properties in Chart settings."));
      return;
    }
    host.replaceChildren(el("div", { class: "chart-empty" }, "Loading chart…"));
    const table = await fetchChartTable(cfg.tableId);
    if (!host.isConnected || host.__chartSeq !== seq) return;
    if (!table) {
      host.replaceChildren(el("div", { class: "chart-empty chart-error", role: "status" }, "Could not load that database."));
      return;
    }
    const model = buildChartData(cfg, table);
    if (!model.ok) {
      host.replaceChildren(el("div", { class: "chart-empty chart-error", role: "status" }, model.error || "No chart data."));
      return;
    }
    const graphTheme = themeForSlot(state.theme, "graph");
    const scheme = generalScheme(graphTheme.general);
    const themeColors = highlightPaletteFor({ ...graphTheme, highlightPalette: "theme" }).map((c) => c.hex);
    host.__chartState = {
      model, config: cfg,
      opts: {
        colors: chartPaletteColors(cfg.palette, themeColors),
        text: scheme.text, muted: scheme.muted, grid: scheme.line, axis: scheme.lineStrong, panel: scheme.panel,
      },
    };
    host.__chartZoom = null;
    const diagram = el("div", { class: "chart-diagram" });
    const controls = el("div", { class: "chart-zoom-controls", hidden: "" });
    host.replaceChildren(diagram, controls);
    paintChartHost(host);
    installChartInteractivity(host);
  }

  async function openChartConfigDialog(sourceText: string, onSave: (next: string) => void): Promise<void> {
    document.querySelectorAll(".chart-config-overlay").forEach((n) => n.remove());
    const parsed = parseChartConfig(sourceText);
    const cfg = parsed.ok ? parsed.config : defaultChartConfig();
    let defs: any[] = [];
    if (cfg.tableId) {
      const t = await fetchChartTable(cfg.tableId);
      defs = t?.column_defs || [];
    }
    const fieldSelect = (label: string, options: any[], value: any = "", placeholder: string | null = null): any => {
      const sel = el("select", { class: "form-input" },
        ...(placeholder != null ? [el("option", { value: "" }, placeholder)] : []),
        ...options.map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === String(value) ? "selected" : null }, o.label))
      );
      sel.value = String(value ?? "");
      const field = el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, label), sel);
      field.__select = sel;
      return field;
    };
    const optsFromDefs = (cols: any[]) => cols.map((d: any) => ({ id: d.key, label: d.label || d.key }));
    const titleDef = defs.find((d: any) => d.key === "title" || d.key === "name") || defs[0] || null;
    const numericDef = defs.find((d: any) => d !== titleDef && ["number", "formula", "rollup"].includes(propTypeForColumn(d))) || defs.find((d: any) => d !== titleDef) || null;
    const initX = cfg.x || titleDef?.key || "";
    const initY = cfg.y || numericDef?.key || "";
    const titleInput = el("input", { class: "form-input", type: "text", value: cfg.title, placeholder: "Optional chart title", "aria-label": "Chart title" });
    const dbSelect = el("select", { class: "form-input", "aria-label": "Database" },
      el("option", { value: "" }, "Choose database…"),
      ...state.elements.filter((e: any) => e.kind === "database").map((e: any) => el("option", { value: e.id, selected: e.id === cfg.tableId ? "selected" : null }, e.title || e.id))
    );
    dbSelect.value = cfg.tableId || "";
    const typeSel = fieldSelect("Chart type", CHART_TYPES, cfg.type);
    const xSel = fieldSelect("Category / X property", optsFromDefs(defs), initX, "Choose property…");
    const ySel = fieldSelect("Value / Y property", optsFromDefs(defs), initY, "Choose property…");
    const aggSel = fieldSelect("Aggregation", CHART_AGGREGATIONS, cfg.aggregation);
    const groupSel = fieldSelect("Group by (series)", optsFromDefs(defs), cfg.groupBy, "None");
    const value2Sel = fieldSelect("Compare value (mixed)", optsFromDefs(defs), cfg.value2, "None");
    const sizeSel = fieldSelect("Size property (bubble)", optsFromDefs(defs), cfg.size, "None");
    const paletteSel = fieldSelect("Palette", Object.entries(CHART_PALETTES).map(([id, p]: [string, any]) => ({ id, label: p.name })), cfg.palette);
    const legendPosSel = fieldSelect("Legend position", CHART_LEGEND_POSITIONS.map((p: any) => ({ id: p, label: p[0].toUpperCase() + p.slice(1) })), cfg.legendPosition);
    const legendCheck = el("input", { type: "checkbox", checked: cfg.legend ? "checked" : null });
    const stackedCheck = el("input", { type: "checkbox", checked: cfg.stacked ? "checked" : null });
    const legendRow = el("label", { class: "chart-check-row" }, legendCheck, "Show legend");
    const stackedRow = el("label", { class: "chart-check-row" }, stackedCheck, "Stack bars");
    const refreshColumnSelects = (nextDefs: any[]) => {
      defs = nextDefs;
      const opts = optsFromDefs(defs);
      const tDef = defs.find((d: any) => d.key === "title" || d.key === "name") || defs[0] || null;
      const nDef = defs.find((d: any) => d !== tDef && ["number", "formula", "rollup"].includes(propTypeForColumn(d))) || defs.find((d: any) => d !== tDef) || null;
      const fill = (sel: any, list: any[], fallback = "") => {
        const prev = sel.value;
        sel.replaceChildren(el("option", { value: "" }, "None"), ...list.map((o) => el("option", { value: String(o.id) }, o.label)));
        sel.value = list.some((o) => String(o.id) === prev) ? prev : (list.some((o) => String(o.id) === fallback) ? String(fallback) : "");
      };
      const fillRequired = (sel: any, list: any[], fallback = "") => {
        const prev = sel.value;
        sel.replaceChildren(...list.map((o) => el("option", { value: String(o.id) }, o.label)));
        sel.value = list.some((o) => String(o.id) === prev) ? prev : (list.some((o) => String(o.id) === fallback) ? String(fallback) : (list[0] ? String(list[0].id) : ""));
      };
      fillRequired(xSel.__select, opts, tDef?.key || "");
      fillRequired(ySel.__select, opts, nDef?.key || "");
      fill(groupSel.__select, opts, "");
      fill(value2Sel.__select, opts, "");
      fill(sizeSel.__select, opts, "");
    };
    const filterOps: Array<[string, string]> = [
      ["=", "="], ["!=", "≠"], ["contains", "contains"], ["not_contains", "not contains"],
      [">", ">"], [">=", "≥"], ["<", "<"], ["<=", "≤"], ["is_empty", "is empty"], ["is_not_empty", "is not empty"],
    ];
    const filterRows: any[] = Array.isArray(cfg.filter?.children) ? cfg.filter.children.map((r: any) => ({ ...r })) : [];
    const filterHost = el("div", { class: "chart-filters" });
    const renderFilterRows = () => {
      filterHost.replaceChildren(...filterRows.map((rule: any, idx: number) => {
        const fSel = el("select", { class: "form-input filter-field" },
          ...optsFromDefs(defs).map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === String(rule.field) ? "selected" : null }, o.label)));
        fSel.value = rule.field || (defs[0]?.key || "");
        const opSel = el("select", { class: "form-input filter-op" },
          ...filterOps.map(([v, l]: [string, string]) => el("option", { value: v, selected: v === (rule.op || "=") ? "selected" : null }, l)));
        opSel.value = rule.op || "=";
        const vInput = el("input", { class: "form-input filter-value", type: "text", value: rule.value == null ? "" : String(rule.value), placeholder: "Value" });
        const row = el("div", { class: "chart-filter-row" }, fSel, opSel, vInput,
          el("button", { class: "small-btn", type: "button", title: "Remove filter", onmousedown: (e: any) => { e.preventDefault(); filterRows.splice(idx, 1); renderFilterRows(); } }, "×"));
        rule.__els = { fSel, opSel, vInput };
        return row;
      }));
      if (!filterRows.length) filterHost.append(el("div", { class: "form-hint", style: "margin:0 0 4px" }, "No filters — all rows are used."));
    };
    renderFilterRows();
    dbSelect.addEventListener("change", async () => {
      dbSelect.disabled = true;
      const t = dbSelect.value ? await fetchChartTable(dbSelect.value) : null;
      dbSelect.disabled = false;
      refreshColumnSelects(t?.column_defs || []);
      renderFilterRows();
    });
    const overlay = el("div", { class: "confirm-overlay chart-config-overlay" });
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const save = () => {
      const children = [];
      for (const rule of filterRows) {
        const els = rule.__els;
        if (!els) continue;
        const field = els.fSel.value;
        const op = els.opSel.value;
        const value = els.vInput.value;
        if (!field || !op) continue;
        if (!["is_empty", "is_not_empty"].includes(op) && value === "") continue;
        children.push({ field, op, value: ["is_empty", "is_not_empty"].includes(op) ? null : value });
      }
      const cfgOut = normalizeChartConfig({
        ...cfg,
        type: typeSel.__select.value,
        tableId: dbSelect.value,
        title: titleInput.value,
        x: xSel.__select.value,
        y: ySel.__select.value,
        aggregation: aggSel.__select.value,
        groupBy: groupSel.__select.value,
        value2: value2Sel.__select.value,
        size: sizeSel.__select.value,
        palette: paletteSel.__select.value,
        legend: legendCheck.checked,
        legendPosition: legendPosSel.__select.value,
        stacked: stackedCheck.checked,
        filter: children.length ? { combinator: "and", children } : null,
      });
      close();
      onSave(serializeChartConfig(cfgOut));
    };
    const dialog = el("div", { class: "confirm-dialog chart-config-dialog", role: "dialog", "aria-label": "Chart settings" },
      el("h3", { class: "confirm-title" }, "Chart settings"),
      el("div", { class: "chart-config-grid" },
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Title"), titleInput),
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Database"), dbSelect),
        typeSel, paletteSel,
        xSel, ySel,
        aggSel, groupSel,
        value2Sel, sizeSel,
        legendPosSel, legendRow,
        stackedRow,
      ),
      el("div", { class: "chart-config-section" },
        el("div", { class: "chart-section-head" },
          el("span", { class: "form-label-text" }, "Filters"),
          el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); filterRows.push({ field: defs[0]?.key || "", op: "=", value: "" }); renderFilterRows(); } }, "Add filter"),
        ),
        filterHost,
      ),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", onclick: save }, "Save chart settings"),
      ),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    dialog.addEventListener("mousedown", (e: any) => e.stopPropagation());
    document.body.append(overlay);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("scroll", hideChartTooltip, true);
    window.addEventListener("resize", hideChartTooltip);
  }
  return {
    fetchChartTable, renderChartPreview, scheduleChartRender, openChartConfigDialog,
    paintChartHost, installChartInteractivity, hideChartTooltip,
    clearChartTableCache: () => chartTableCache.clear(),
    getCachedChartTable: (tableId: string) => chartTableCache.get(tableId),
  };
}
