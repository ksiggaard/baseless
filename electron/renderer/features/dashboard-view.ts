// Dashboard database view: live chart/metric widget cards, edit toolbar,
// widget settings dialog, large chart modal and config persistence.
import { normalizeDashboardConfig, createChartWidget, createMetricWidget, updateDashboardWidget, removeDashboardWidget, moveDashboardWidget, duplicateDashboardWidget, resolveDashboardWidgets, suggestDashboardWidgets, resolveWidgetSpan } from "../dashboard-model.js";
import { CHART_TYPES, CHART_AGGREGATIONS, CHART_LEGEND_POSITIONS, CHART_PALETTES, chartPaletteColors } from "../chart-model.js";
import { propTypeForColumn } from "../properties-model.js";
import { generalScheme, highlightPaletteFor, themeForSlot } from "../themes.js";
import type { ElBuilder } from "./types.js";

interface DashboardState {
  theme: any;
  dashboardEdit?: Record<string, boolean>;
}

export interface DashboardContext {
  el: ElBuilder;
  state: DashboardState;
  showToast: (message: string) => void;
  rerenderMain: () => void;
  currentReadonly: () => boolean;
  tableViewState: (tableId: string) => any;
  dbRequest: (cmd: string, args?: Record<string, unknown>) => Promise<any>;
  reloadTable: (id: string) => Promise<any>;
  setTableViewOptions: (kind: string, id: string, patch: Record<string, unknown>) => Promise<any>;
  realTableId: (tableId: string) => string;
  paintChartHost: (host: any) => void;
  installChartInteractivity: (host: any) => void;
  hideChartTooltip: () => void;
}

export function createDashboardFeature(ctx: DashboardContext) {
  const {
    el, state, showToast, rerenderMain, currentReadonly, tableViewState, dbRequest, reloadTable,
    setTableViewOptions, realTableId, paintChartHost, installChartInteractivity, hideChartTooltip,
  } = ctx;
  function dashboardEditScope(tableId: string, data: any): string {
    const st = tableViewState(tableId);
    return `${tableId}:${st.activeViewId || "all"}`;
  }

  /** Save a dashboard config on the active view or, on All pages, on the
   *  database (inline databases use their page-local config paths). */
  async function saveDashboardConfig(tableId: string, data: any, dashboard: any, layout: any = null): Promise<boolean> {
    const st = tableViewState(tableId);
    const active = st.activeViewId ? (data.views || []).find((v: any) => v.id === st.activeViewId) : null;
    if (active) {
      const payload: Record<string, any> = { id: active.id, name: active.name, dashboard };
      if (layout) payload.layout = layout;
      const res = await dbRequest("upsert_view", payload);
      if (!res) return false;
      await reloadTable(tableId);
      return true;
    }
    const r = await setTableViewOptions("database", tableId, { ...(layout ? { layout } : {}), dashboard });
    if (!r.ok) { showToast(`Dashboard setting failed: ${r.error}`); return false; }
    await reloadTable(tableId);
    return true;
  }

  function dashboardChartRenderOpts(palette: any): any {
    const graphTheme = themeForSlot(state.theme, "graph");
    const scheme = generalScheme(graphTheme.general);
    const themeColors = highlightPaletteFor({ ...graphTheme, highlightPalette: "theme" }).map((c) => c.hex);
    return {
      colors: chartPaletteColors(palette, themeColors),
      text: scheme.text, muted: scheme.muted, grid: scheme.line, axis: scheme.lineStrong, panel: scheme.panel,
    };
  }

  /** Mount a resolved chart into a host with the shared chart tooltip/zoom
   *  interactivity (used by dashboard cards and the larger chart modal). */
  function mountDashboardChartHost(host: any, chart: any): any {
    host.__chartState = {
      model: chart.model,
      config: chart.config,
      opts: dashboardChartRenderOpts(chart.config.palette),
    };
    host.__chartZoom = null;
    host.replaceChildren(el("div", { class: "chart-diagram" }), el("div", { class: "chart-zoom-controls", hidden: "" }));
    paintChartHost(host);
    installChartInteractivity(host);
    return host;
  }

  /** Peek at a dashboard chart in a large modal view. Read-only friendly: the
   *  chart keeps hover tooltips, series highlighting and drag-to-zoom. */
  function openDashboardChartModal(resolved: any): void {
    document.querySelectorAll(".dashboard-chart-modal-overlay").forEach((n) => n.remove());
    hideChartTooltip();
    const overlay = el("div", { class: "confirm-overlay dashboard-chart-modal-overlay" });
    const close = () => {
      hideChartTooltip();
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    };
    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    };
    const title = resolved?.widget?.title || "Chart";
    const host = el("div", { class: "dashboard-chart-host chart-preview dashboard-chart-modal-host" });
    mountDashboardChartHost(host, resolved.chart);
    const panel = el("div", {
      class: "dashboard-chart-modal-panel", role: "dialog", "aria-modal": "true",
      "aria-label": `${title} — larger chart view`,
    },
      el("div", { class: "dashboard-chart-modal-head" },
        el("div", { class: "dashboard-chart-modal-title" }, title),
        el("button", {
          class: "small-btn dashboard-chart-modal-close mi", type: "button",
          title: "Close (Esc)", "aria-label": "Close larger chart",
          onclick: (e: any) => { e.preventDefault(); close(); },
        }, "close"),
      ),
      host,
      el("div", { class: "form-hint dashboard-chart-modal-hint" }, "Hover for details · drag across the plot to zoom"),
    );
    overlay.append(panel);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    panel.addEventListener("mousedown", (e: any) => e.stopPropagation());
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  }

  /** One resolved dashboard widget card. Reuses the chart host paint/interactivity
   *  helpers so chart widgets get tooltips, series highlighting and drag-to-zoom. */
  function renderDashboardWidget(resolved: any, opts: any): any {
    const widget = resolved.widget;
    const columns = opts.columns || 3;
    const span = resolveWidgetSpan(widget, columns);
    const fullClass = widget.span === "full" || span >= columns ? " dashboard-span-full" : "";
    const card = el("div", {
      class: `dashboard-widget dashboard-widget-${widget.kind} dashboard-span-${span}${fullClass}${opts.editing ? " dashboard-widget-editing" : ""}`,
      "data-widget-id": widget.id,
      "data-widget-kind": widget.kind,
    });
    const defaultTitle = widget.kind === "metric" ? "Metric" : widget.kind === "chart" ? "Chart" : "Widget";
    const expandBtn = widget.kind === "chart" && resolved.chart && typeof opts.onExpand === "function"
      ? el("button", {
          class: "dashboard-widget-action mi dashboard-widget-expand", type: "button",
          title: "View larger", "aria-label": "View chart larger",
          onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onExpand(widget); },
        }, "open_in_full")
      : null;
    const editButtons = opts.editable && opts.editing ? [
      el("button", {
        class: "dashboard-widget-action mi dashboard-widget-configure", type: "button", title: "Configure", "aria-label": "Configure widget",
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onConfigure(widget); },
      }, "tune"),
      el("button", {
        class: "dashboard-widget-action mi dashboard-widget-earlier", type: "button", title: "Move earlier", "aria-label": "Move earlier",
        disabled: opts.index === 0 ? "disabled" : null,
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onMove(widget.id, -1); },
      }, "chevron_left"),
      el("button", {
        class: "dashboard-widget-action mi dashboard-widget-later", type: "button", title: "Move later", "aria-label": "Move later",
        disabled: opts.index >= opts.total - 1 ? "disabled" : null,
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onMove(widget.id, 1); },
      }, "chevron_right"),
      el("button", {
        class: "dashboard-widget-action mi dashboard-widget-duplicate", type: "button", title: "Duplicate", "aria-label": "Duplicate widget",
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onDuplicate(widget.id); },
      }, "content_copy"),
      el("button", {
        class: "dashboard-widget-action mi dashboard-widget-remove", type: "button", title: "Remove", "aria-label": "Remove widget",
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onRemove(widget.id); },
      }, "close"),
    ] : [];
    const actions = expandBtn || editButtons.length
      ? el("div", { class: "dashboard-widget-actions" }, expandBtn, ...editButtons)
      : null;
    const head = el("div", { class: "dashboard-widget-head" },
      el("div", { class: "dashboard-widget-title" }, widget.title || defaultTitle),
      actions,
    );
    card.append(head);

    const warning = (heading: string, message?: any) => el("div", { class: "dashboard-widget-warning" },
      el("div", { class: "dashboard-widget-warning-title" }, heading),
      message ? el("div", { class: "dashboard-widget-warning-msg" }, message) : null,
      opts.editable ? el("button", {
        class: "small-btn dashboard-widget-configure dashboard-widget-fix", type: "button",
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onConfigure(widget); },
      }, "Configure") : null,
    );

    if (resolved.status === "unsupported") {
      card.append(el("div", { class: "dashboard-widget-unsupported" },
        el("div", { class: "dashboard-widget-unsupported-title" }, "Unsupported widget"),
        el("div", { class: "form-hint" }, resolved.message || `Widget type “${widget.kind}” is not supported by this version.`),
      ));
      return card;
    }
    if (resolved.status === "needs-attention" || resolved.status === "needs-setup") {
      const heading = resolved.status === "needs-attention" ? "Needs attention" : "Needs setup";
      card.append(warning(heading, resolved.message || ""));
      return card;
    }
    if (resolved.metric) {
      card.append(el("div", { class: "dashboard-metric" },
        el("div", { class: "dashboard-metric-value" }, resolved.metric.display),
        el("div", { class: "dashboard-metric-subtitle" }, resolved.metric.subtitle),
        resolved.metric.hint ? el("div", { class: "dashboard-metric-hint" }, resolved.metric.hint) : null,
        resolved.status === "empty" && opts.editable ? el("button", {
          class: "small-btn dashboard-widget-configure dashboard-widget-fix", type: "button",
          onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); opts.onConfigure(widget); },
        }, "Configure") : null,
      ));
      return card;
    }
    if (resolved.chart) {
      const host = mountDashboardChartHost(el("div", { class: "dashboard-chart-host chart-preview" }), resolved.chart);
      card.append(host);
      return card;
    }
    if (resolved.status === "empty" && widget.kind === "chart") {
      card.append(warning("No data", resolved.message || "No rows match this view"));
      return card;
    }
    card.append(el("div", { class: "chart-empty chart-error dashboard-widget-warning", role: "status" }, resolved.message || "No data."));
    return card;
  }

  function renderDashboard(tableId: string, data: any, viewRows: any): any {
    const ro = currentReadonly();
    const editable = !ro && !data.locked;
    const defs = data.column_defs || [];
    const config = normalizeDashboardConfig(data.dashboard);
    const columns = config.columns || 3;
    const scope = dashboardEditScope(tableId, data);
    if (!state.dashboardEdit || typeof state.dashboardEdit !== "object") state.dashboardEdit = {};
    const dashboardEdit = state.dashboardEdit as Record<string, boolean>;
    const editing = editable && dashboardEdit[scope] === true;
    const table = {
      id: realTableId(tableId),
      table_id: realTableId(tableId),
      column_defs: defs,
      rows: Array.isArray(viewRows) ? viewRows : [],
    };
    const resolved = resolveDashboardWidgets(config, table);
    const persist = async (nextConfig: any) => {
      const ok = await saveDashboardConfig(tableId, data, normalizeDashboardConfig(nextConfig));
      if (ok) rerenderMain();
      return ok;
    };
    const openNewWidget = (kind: string) => {
      const widget = kind === "metric" ? createMetricWidget() : createChartWidget();
      openDashboardWidgetDialog(tableId, data, {
        widget, isNew: true,
        onSave: async (nextWidget: any) => {
          const cur = normalizeDashboardConfig(data.dashboard);
          const next = normalizeDashboardConfig({ ...cur, widgets: [...cur.widgets, nextWidget] });
          await persist(next);
        },
      });
    };
    const addSuggested = () => {
      const suggestions = suggestDashboardWidgets({ column_defs: defs, rows: table.rows });
      if (!suggestions.length) { showToast("No widgets to suggest for this database yet"); return; }
      const next = normalizeDashboardConfig({ ...config, widgets: [...config.widgets, ...suggestions] });
      void persist(next);
    };
    const configureWidget = (widget: any) => {
      openDashboardWidgetDialog(tableId, data, {
        widget, isNew: false,
        onSave: async (nextWidget: any) => {
          const next = updateDashboardWidget(normalizeDashboardConfig(data.dashboard), widget.id, nextWidget);
          await persist(next);
        },
      });
    };
    const addButtons = (extraClass = "") => el("div", { class: `dashboard-add-actions${extraClass ? ` ${extraClass}` : ""}` },
      el("button", { class: "small-btn dashboard-add-chart", type: "button", onclick: (e: any) => { e.preventDefault(); openNewWidget("chart"); } }, "Add chart"),
      el("button", { class: "small-btn dashboard-add-metric", type: "button", onclick: (e: any) => { e.preventDefault(); openNewWidget("metric"); } }, "Add metric"),
      el("button", { class: "small-btn dashboard-add-suggested", type: "button", onclick: (e: any) => { e.preventDefault(); addSuggested(); } }, "Add suggested widgets"),
    );

    const wrap = el("div", { class: "db-dashboard-wrap" });
    if (config.widgets.length === 0) {
      wrap.append(el("div", { class: "dashboard-empty" },
        el("div", { class: "dashboard-empty-title" }, editable ? "Build a live dashboard" : "No dashboard widgets yet"),
        el("div", { class: "form-hint" }, editable
          ? "Widgets compute from this database's live rows and columns. Add a chart or metric to get started."
          : "This dashboard has no widgets configured."),
        editable ? addButtons("dashboard-empty-actions") : null,
      ));
      return wrap;
    }

    const toolbar = el("div", { class: "dashboard-edit-bar" },
      el("div", { class: "dashboard-edit-info" },
        el("span", { class: "dashboard-edit-count" }, `${config.widgets.length} widget${config.widgets.length === 1 ? "" : "s"}`),
        el("span", { class: "form-hint" }, editing ? "Edit widgets, reorder or remove them — changes save immediately." : "Live from this view's rows"),
      ),
      el("div", { class: "dashboard-edit-tools" },
        editing && editable ? el("label", { class: "dashboard-columns-field" },
          el("span", { class: "form-hint" }, "Columns"),
          (() => {
            const sel = el("select", { class: "form-input dashboard-columns-select", "aria-label": "Dashboard columns" },
              ...[2, 3, 4].map((n) => el("option", { value: String(n), selected: n === columns ? "selected" : null }, String(n))));
            sel.value = String(columns);
            sel.addEventListener("change", () => { void persist({ ...config, columns: Number(sel.value) }); });
            return sel;
          })(),
        ) : null,
        editable ? el("button", {
          class: `small-btn dashboard-edit-toggle${editing ? " primary-btn" : ""}`, type: "button",
          "aria-pressed": editing ? "true" : "false",
          onmousedown: (e: any) => {
            e.preventDefault();
            dashboardEdit[scope] = !editing;
            rerenderMain();
          },
        }, editing ? "Done" : "Edit dashboard") : el("span", { class: "form-hint" }, "Read-only"),
      ),
    );
    wrap.append(toolbar);

    const grid = el("div", {
      class: "db-dashboard",
      style: `--dashboard-cols:${columns}`,
      "data-dashboard-columns": String(columns),
    });
    const widgetOpts = {
      columns, editable, editing,
      total: resolved.length,
      onConfigure: configureWidget,
      onRemove: (id: string) => { void persist(removeDashboardWidget(normalizeDashboardConfig(data.dashboard), id)); },
      onMove: (id: string, delta: number) => { void persist(moveDashboardWidget(normalizeDashboardConfig(data.dashboard), id, delta)); },
      onDuplicate: (id: string) => { void persist(duplicateDashboardWidget(normalizeDashboardConfig(data.dashboard), id)); },
      onExpand: (widget: any) => {
        const hit = resolved.find((r: any) => r.widget && r.widget.id === widget.id);
        if (hit && hit.chart) openDashboardChartModal(hit);
      },
    };
    resolved.forEach((res, index) => {
      grid.append(renderDashboardWidget(res, { ...widgetOpts, index }));
    });
    if (editing && editable) {
      grid.append(el("div", { class: "dashboard-widget dashboard-add-widget" },
        el("div", { class: "dashboard-add-widget-title" }, "Add widget"),
        addButtons("dashboard-add-widget-actions"),
      ));
    }
    wrap.append(grid);
    return wrap;
  }

  /** Widget settings dialog for dashboard chart and metric widgets. The database
   *  is fixed to the dashboard's database; pickers list live column_defs and
   *  surface currently-missing bindings for repair. */
  function openDashboardWidgetDialog(tableId: string, data: any, opts: any = {}): void {
    document.querySelectorAll(".dashboard-widget-overlay").forEach((n) => n.remove());
    const widget = opts.widget || createChartWidget();
    const isNew = opts.isNew === true;
    const kind = widget.kind === "metric" ? "metric" : "chart";
    const defs: any[] = Array.isArray(data?.column_defs) ? data.column_defs : [];
    const optsFromDefs = (cols: any[], currentKey = "") => {
      const list: any[] = cols.map((d: any) => ({ id: d.key, label: d.label || d.key }));
      if (currentKey && !list.some((o: any) => o.id === currentKey)) list.push({ id: currentKey, label: `Missing (${currentKey})` });
      return list;
    };
    const fieldSelect = (label: string, options: any[], value: any = "", placeholder: string | null = null): any => {
      const list: any[] = options.slice();
      if (value && !list.some((o: any) => String(o.id) === String(value))) list.push({ id: value, label: `Missing (${value})` });
      const sel = el("select", { class: "form-input" },
        ...(placeholder != null ? [el("option", { value: "" }, placeholder)] : []),
        ...list.map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === String(value) ? "selected" : null }, o.label)),
      );
      sel.value = String(value ?? "");
      const f = el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, label), sel);
      f.__select = sel;
      return f;
    };
    const titleInput = el("input", {
      class: "form-input", type: "text", value: widget.title || "",
      placeholder: kind === "metric" ? "Optional metric title" : "Optional chart title", "aria-label": "Widget title",
    });
    const rawSpan = widget.span === "full" ? "full" : String(Number.isInteger(widget.span) ? widget.span : (kind === "chart" ? 2 : 1));
    const spanSel = fieldSelect("Span (columns)", [
      { id: "1", label: "1 column" }, { id: "2", label: "2 columns" },
      { id: "3", label: "3 columns" }, { id: "4", label: "4 columns" },
      { id: "full", label: "Full width" },
    ], rawSpan);

    const filterOps: Array<[string, string]> = [
      ["=", "="], ["!=", "≠"], ["contains", "contains"], ["not_contains", "not contains"],
      [">", ">"], [">=", "≥"], ["<", "<"], ["<=", "≤"], ["is_empty", "is empty"], ["is_not_empty", "is not empty"],
    ];
    const filterRows: any[] = Array.isArray(widget.filter?.children) ? widget.filter.children.filter((r: any) => r && !Array.isArray(r.children)).map((r: any) => ({ ...r })) : [];
    const renderFilterRows = (host: any) => {
      host.replaceChildren(...filterRows.map((rule: any, idx: number) => {
        const fSel = el("select", { class: "form-input filter-field" },
          ...optsFromDefs(defs, rule.field).map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === String(rule.field) ? "selected" : null }, o.label)));
        fSel.value = rule.field || (defs[0]?.key || "");
        const opSel = el("select", { class: "form-input filter-op" },
          ...filterOps.map(([v, l]: [string, string]) => el("option", { value: v, selected: v === (rule.op || "=") ? "selected" : null }, l)));
        opSel.value = rule.op || "=";
        const vInput = el("input", { class: "form-input filter-value", type: "text", value: rule.value == null ? "" : String(rule.value), placeholder: "Value" });
        const row = el("div", { class: "chart-filter-row" }, fSel, opSel, vInput,
          el("button", { class: "small-btn", type: "button", title: "Remove filter", onmousedown: (e: any) => { e.preventDefault(); filterRows.splice(idx, 1); renderFilterRows(host); } }, "×"));
        rule.__els = { fSel, opSel, vInput };
        return row;
      }));
      if (!filterRows.length) host.append(el("div", { class: "form-hint", style: "margin:0 0 4px" }, "No filters — all rows in this view are used."));
    };
    const filterHost = el("div", { class: "chart-filters" });
    renderFilterRows(filterHost);
    const filterSection = el("div", { class: "chart-config-section" },
      el("div", { class: "chart-section-head" },
        el("span", { class: "form-label-text" }, "Filters"),
        el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); filterRows.push({ field: defs[0]?.key || "", op: "=", value: "" }); renderFilterRows(filterHost); } }, "Add filter"),
      ),
      filterHost,
    );

    const overlay = el("div", { class: "confirm-overlay chart-config-overlay dashboard-widget-overlay" });
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    let gridFields: any[] = [];
    let readChart: any = null;
    let readMetric: any = null;

    if (kind === "chart") {
      const titleDef = defs.find((d: any) => d.key === "title" || d.key === "name") || defs[0] || null;
      const numericDef = defs.find((d: any) => d !== titleDef && ["number", "formula", "rollup"].includes(propTypeForColumn(d))) || defs.find((d: any) => d !== titleDef) || null;
      const initX = widget.x || (isNew ? (titleDef?.key || "") : "");
      const initY = widget.y || (isNew ? (numericDef?.key || "") : "");
      const typeSel = fieldSelect("Chart type", CHART_TYPES, widget.type || "bar");
      const xSel = fieldSelect("Category / X property", optsFromDefs(defs, initX), initX, "Choose property…");
      const ySel = fieldSelect("Value / Y property", optsFromDefs(defs, initY), initY, "Choose property…");
      const aggSel = fieldSelect("Aggregation", CHART_AGGREGATIONS, widget.aggregation || "sum");
      const groupSel = fieldSelect("Group by (series)", optsFromDefs(defs, widget.groupBy), widget.groupBy || "", "None");
      const value2Sel = fieldSelect("Compare value (mixed)", optsFromDefs(defs, widget.value2), widget.value2 || "", "None");
      const sizeSel = fieldSelect("Size property (bubble)", optsFromDefs(defs, widget.size), widget.size || "", "None");
      const paletteSel = fieldSelect("Palette", Object.entries(CHART_PALETTES).map(([id, p]: [string, any]) => ({ id, label: p.name })), widget.palette || "theme");
      const legendPosSel = fieldSelect("Legend position", CHART_LEGEND_POSITIONS.map((p: any) => ({ id: p, label: p[0].toUpperCase() + p.slice(1) })), widget.legendPosition || "bottom");
      const legendCheck = el("input", { type: "checkbox", checked: widget.legend !== false ? "checked" : null });
      const stackedCheck = el("input", { type: "checkbox", checked: widget.stacked ? "checked" : null });
      gridFields = [
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Title"), titleInput),
        typeSel, spanSel,
        xSel, ySel,
        aggSel, groupSel,
        value2Sel, sizeSel,
        paletteSel, legendPosSel,
        el("label", { class: "chart-check-row" }, legendCheck, "Show legend"),
        el("label", { class: "chart-check-row" }, stackedCheck, "Stack bars"),
      ];
      readChart = () => ({
        type: typeSel.__select.value,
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
      });
    } else {
      const numericDef = defs.find((d: any) => ["number", "formula", "rollup"].includes(propTypeForColumn(d))) || null;
      const aggSel = fieldSelect("Aggregation", CHART_AGGREGATIONS, widget.aggregation || "count");
      const fieldSel = fieldSelect("Value property", optsFromDefs(defs, widget.field), widget.field || "", "None (count only)");
      aggSel.__select.addEventListener("change", () => {
        if (aggSel.__select.value !== "count" && !fieldSel.__select.value && numericDef) fieldSel.__select.value = numericDef.key;
      });
      gridFields = [
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Title"), titleInput),
        aggSel, spanSel,
        fieldSel,
      ];
      readMetric = () => ({
        aggregation: aggSel.__select.value,
        field: fieldSel.__select.value,
      });
    }

    const collectFilter = () => {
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
      return children.length ? { combinator: "and", children } : null;
    };

    const save = () => {
      const spanValue = spanSel.__select.value === "full" ? "full" : Number(spanSel.__select.value);
      const patch = {
        title: titleInput.value.trim(),
        span: spanValue,
        filter: collectFilter(),
        ...(kind === "metric" ? readMetric!() : readChart!()),
      };
      const normalized = normalizeDashboardConfig({ widgets: [{ ...widget, ...patch, id: widget.id || undefined }] });
      const nextWidget = normalized.widgets[0];
      close();
      if (nextWidget && typeof opts.onSave === "function") opts.onSave(nextWidget);
    };

    const dialog = el("div", { class: "confirm-dialog chart-config-dialog dashboard-widget-dialog", role: "dialog", "aria-label": kind === "metric" ? "Metric widget settings" : "Chart widget settings" },
      el("h3", { class: "confirm-title" }, kind === "metric" ? "Metric widget" : "Chart widget"),
      el("div", { class: "form-hint" }, `Shows live rows from ${data?.name || "this database"}. Missing properties are flagged on the widget.`),
      el("div", { class: "chart-config-grid" }, ...gridFields),
      filterSection,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", onclick: save }, "Save widget"),
      ),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    dialog.addEventListener("mousedown", (e: any) => e.stopPropagation());
    document.body.append(overlay);
  }
  return {
    dashboardEditScope, saveDashboardConfig, renderDashboard, openDashboardWidgetDialog,
    renderDashboardWidget, mountDashboardChartHost, openDashboardChartModal,
  };
}
