// Formula summary / sparkline blocks: preview rendering and config dialog.
import {
  SUMMARY_AGGREGATIONS, defaultSummaryConfig, normalizeSummaryConfig,
  parseSummaryConfig, serializeSummaryConfig, buildSummaryData,
} from "../summary-block-model.js";
import { propTypeForColumn } from "../properties-model.js";
import type { ElBuilder } from "./types.js";

export interface SummaryBlockContext {
  el: ElBuilder;
  state: any;
  blocksCommit: (...args: any[]) => any;
  fetchChartTable: (...args: any[]) => any;
  getCachedChartTable: (...args: any[]) => any;
  rerenderMain: (...args: any[]) => any;
}

export function createSummaryBlockFeature(ctx: SummaryBlockContext) {
  const { el, state, blocksCommit, fetchChartTable, getCachedChartTable, rerenderMain } = ctx;
  function summarySparklineSvg(series: any, color: any = "accent") {
    const nums = Array.isArray(series) ? series.filter((n: any) => Number.isFinite(n)) : [];
    const w = 180, h = 46, pad = 4;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", `summary-sparkline summary-color-${color}`);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Sparkline");
    if (!nums.length) return svg;
    const min = Math.min(...nums), max = Math.max(...nums);
    const span = max - min || 1;
    const pts = nums.map((v: any, i: any) => {
      const x = nums.length === 1 ? w / 2 : pad + (i / (nums.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return [x, y];
    });
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pts.map((p: any, i: any) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" "));
    path.setAttribute("class", "summary-sparkline-line");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    if (pts.length === 1) {
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      const first = pts[0]!;
      dot.setAttribute("cx", String(first[0]));
      dot.setAttribute("cy", String(first[1]));
      dot.setAttribute("r", "2.5");
      dot.setAttribute("class", "summary-sparkline-dot");
      svg.append(dot);
    }
    return svg;
  }

  async function loadSummaryTable(tableId: any) {
    if (!tableId) return null;
    // Reuse the chart table cache, but allow summaries to read fresh data after reload.
    const cached = getCachedChartTable(tableId);
    if (cached && cached.__summaryOnly !== true) return cached;
    return fetchChartTable(tableId);
  }

  async function renderSummaryPreview(host: any, text: any) {
    if (!host) return;
    const parsed = parseSummaryConfig(text);
    if (!parsed.ok) {
      host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, parsed.error));
      return;
    }
    const cfg = parsed.config;
    if (!cfg.tableId || !cfg.column) {
      host.replaceChildren(el("div", { class: "summary-empty" }, "Choose a database and numeric/formula property in Formula summary settings."));
      return;
    }
    host.replaceChildren(el("div", { class: "summary-empty" }, "Loading summary…"));
    const table = await loadSummaryTable(cfg.tableId);
    if (!host.isConnected) return;
    if (!table) {
      host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, "Could not load that database."));
      return;
    }
    const data = buildSummaryData(cfg, table);
    if (!data.ok) {
      host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, data.error || "No summary data."));
      return;
    }
    const agg = SUMMARY_AGGREGATIONS.find((a: any) => a.id === cfg.aggregation);
    const title = cfg.title || data.columnLabel || "Summary";
    const subtitle = `${data.columnLabel || cfg.column} · ${agg?.label || cfg.aggregation} · ${data.tableName}`;
    const card = el("div", { class: `summary-card summary-kind-${cfg.kind} summary-color-${cfg.color}` },
      el("div", { class: "summary-card-head" },
        el("div", { class: "summary-card-title" }, title),
        el("div", { class: "summary-card-sub" }, subtitle),
      ),
      cfg.kind === "sparkline"
        ? el("div", { class: "summary-sparkline-row" },
            summarySparklineSvg(data.series, cfg.color),
            el("div", { class: "summary-sparkline-value" }, data.display),
          )
        : el("div", { class: "summary-metric" }, data.display),
    );
    host.replaceChildren(card);
  }

  function renderSummaryBlock(block: any, uid: any) {
    const host = el("div", { class: "summary-block-host", "data-summary-preview": "" });
    const wrap = el("div", { class: "summary-block" },
      host,
      el("button", {
        class: "small-btn summary-block-settings", type: "button",
        title: "Formula summary settings", "aria-label": "Formula summary settings",
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          openSummaryConfigDialog(block.text || "", (newText: any) => {
            block.text = newText;
            blocksCommit();
            rerenderMain();
          });
        },
      }, el("span", { class: "mi", "aria-hidden": "true" }, "tune"), "Settings"),
    );
    void renderSummaryPreview(host, block.text || "");
    return wrap;
  }

  async function openSummaryConfigDialog(sourceText: any, onSave: any) {
    document.querySelectorAll(".summary-config-overlay").forEach((n: any) => n.remove());
    const parsed = parseSummaryConfig(sourceText);
    const cfg = parsed.ok ? parsed.config : defaultSummaryConfig();
    let defs: any[] = [];
    const numericTypes = new Set(["number", "formula", "rollup"]);
    const colsFor = (all: any) => {
      const numeric = all.filter((d: any) => numericTypes.has(propTypeForColumn(d)));
      return (numeric.length ? numeric : all).map((d: any) => ({ id: d.key, label: d.label || d.key }));
    };
    let defsOpts: any[] = [];
    if (cfg.tableId) {
      const t = await fetchChartTable(cfg.tableId);
      defs = t?.column_defs || [];
      defsOpts = colsFor(defs);
    }
    const titleInput = el("input", { class: "form-input", type: "text", value: cfg.title, placeholder: "Optional summary title", "aria-label": "Summary title" });
    const dbSelect = el("select", { class: "form-input", "aria-label": "Database" },
      el("option", { value: "" }, "Choose database…"),
      ...state.elements.filter((e: any) => e.kind === "database").map((e: any) => el("option", { value: e.id, selected: e.id === cfg.tableId ? "selected" : null }, e.title || e.id)),
    );
    dbSelect.value = cfg.tableId || "";
    const kindSel = el("select", { class: "form-input", "aria-label": "Summary kind" },
      el("option", { value: "metric", selected: cfg.kind === "metric" ? "selected" : null }, "Metric"),
      el("option", { value: "sparkline", selected: cfg.kind === "sparkline" ? "selected" : null }, "Sparkline"),
    );
    const colSel = el("select", { class: "form-input", "aria-label": "Value property" },
      el("option", { value: "" }, "Choose property…"),
      ...defsOpts.map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === cfg.column ? "selected" : null }, o.label)),
    );
    colSel.value = cfg.column || "";
    const aggSel = el("select", { class: "form-input", "aria-label": "Aggregation" },
      ...SUMMARY_AGGREGATIONS.map((a: any) => el("option", { value: a.id, selected: a.id === cfg.aggregation ? "selected" : null }, a.label)),
    );
    aggSel.value = cfg.aggregation;
    const prefixInput = el("input", { class: "form-input", type: "text", value: cfg.prefix, placeholder: "e.g. $" });
    const suffixInput = el("input", { class: "form-input", type: "text", value: cfg.suffix, placeholder: "e.g. pts" });
    const decimalsSel = el("select", { class: "form-input" },
      el("option", { value: "" }, "Auto"),
      ...[0, 1, 2, 3, 4, 5, 6].map((n: any) => el("option", { value: String(n), selected: cfg.decimals === n ? "selected" : null }, String(n))),
    );
    decimalsSel.value = cfg.decimals == null ? "" : String(cfg.decimals);
    const colorSel = el("select", { class: "form-input" },
      ...["accent", "green", "blue", "orange", "red", "purple", "gray"].map((c: any) => el("option", { value: c, selected: c === cfg.color ? "selected" : null }, c.charAt(0).toUpperCase() + c.slice(1))),
    );
    colorSel.value = cfg.color || "accent";
    const refreshCols = () => {
      colSel.replaceChildren(el("option", { value: "" }, "Choose property…"),
        ...defsOpts.map((o: any) => el("option", { value: String(o.id), selected: String(o.id) === colSel.value ? "selected" : null }, o.label)));
    };
    dbSelect.addEventListener("change", async () => {
      dbSelect.disabled = true;
      const t = dbSelect.value ? await fetchChartTable(dbSelect.value) : null;
      dbSelect.disabled = false;
      defs = t?.column_defs || [];
      defsOpts = colsFor(defs);
      refreshCols();
    });
    const overlay = el("div", { class: "confirm-overlay summary-config-overlay" });
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const save = () => {
      const cfgOut = normalizeSummaryConfig({
        ...cfg,
        title: titleInput.value,
        tableId: dbSelect.value,
        kind: kindSel.value,
        column: colSel.value,
        aggregation: aggSel.value,
        prefix: prefixInput.value,
        suffix: suffixInput.value,
        decimals: decimalsSel.value === "" ? null : Number(decimalsSel.value),
        color: colorSel.value,
      });
      close();
      onSave(serializeSummaryConfig(cfgOut));
    };
    overlay.append(el("div", { class: "confirm-dialog summary-config-dialog", role: "dialog", "aria-label": "Formula summary settings" },
      el("h3", { class: "confirm-title" }, "Formula summary / sparkline"),
      el("div", { class: "chart-config-grid" },
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Title"), titleInput),
        el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Database"), dbSelect),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Display"), kindSel),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Value property (number / formula / rollup)"), colSel),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Aggregation"), aggSel),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Decimals"), decimalsSel),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Prefix"), prefixInput),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Suffix"), suffixInput),
        el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Color"), colorSel),
      ),
      el("div", { class: "form-hint" }, "Metric shows one aggregate; Sparkline plots the numeric/formula values in row order. Stored read-only on the page; input data is unchanged."),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", onclick: save }, "Save summary settings"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  }
  return {
    summarySparklineSvg, loadSummaryTable, renderSummaryPreview, renderSummaryBlock,
    openSummaryConfigDialog,
  };
}
