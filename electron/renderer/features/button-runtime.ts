// Button property and block runtime (ADR-0081): config lookup, action flow
// engine, dialogs/queries, column cache, rendering, refresh and visual editor.
import { rowValue } from "../row-value.js";
import { templatePresetPatch } from "../template-model.js";
import { rowPropertyEntries } from "../properties-model.js";
import { BUTTON_SIZES, BUTTON_COLORS, BUTTON_ACTION_TYPES, BUTTON_DIALOG_FIELD_TYPES, BUTTON_OPEN_TARGETS, BUTTON_OPEN_MODES, BUTTON_FILTER_OPS, BUTTON_BLOCK_TYPES, defaultButtonConfig, normalizeButtonConfig, parseButtonConfig, serializeButtonConfig, createButtonAction, removeButtonAction, insertButtonAction, moveButtonAction } from "../button-model.js";
import { parseButtonAssistResponse } from "../../ai-assist.js";
import type { ElBuilder } from "./types.js";

export interface ButtonRuntimeContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  blocksCommit: () => void;
  buildButtonAiContext: (ctxSnapshot?: any) => any;
  confirmDialog: (opts: any) => Promise<boolean>;
  createAiAssistBox: (opts: any) => any;
  currentReadonly: () => boolean;
  dbRequest: (cmd: string, args?: Record<string, unknown>) => Promise<any>;
  editorBlocks: () => any[];
  loadPage: (id: string) => Promise<any>;
  loadTable: (id: string) => Promise<any>;
  openBoardCard: (pageId: string, data?: any) => Promise<any>;
  openElement: (kind: string, id: string, opts?: any) => Promise<any>;
  pagePropertyEntries: (props: any) => any[];
  realTableId: (tableId: string) => string;
  refresh: () => Promise<any>;
  refreshSidebarItems: () => void;
  refreshTopChrome: () => void;
  reloadRowPage: (pageId: string) => Promise<any>;
  reloadTable: (id: string) => Promise<any>;
  renderCardModal: () => void;
  rerenderMain: () => void;
  savePage: (id: string, title: string, blocks: any[]) => Promise<any>;
  savePageRequest: (args: any) => Promise<any>;
  showToast: (message: string) => void;
  clearChartTableCache: () => void;
  getBodySaveTimer: () => any;
  clearBodySaveTimer: () => void;
}

export function createButtonRuntimeFeature(ctx: ButtonRuntimeContext) {
  const {
    el, state, api, blocksCommit, buildButtonAiContext, confirmDialog, createAiAssistBox,
    currentReadonly, dbRequest, editorBlocks, loadPage, loadTable, openBoardCard, openElement,
    pagePropertyEntries, realTableId, refresh, refreshSidebarItems, refreshTopChrome, reloadRowPage,
    reloadTable, renderCardModal, rerenderMain, savePage, savePageRequest, showToast,
    clearChartTableCache, getBodySaveTimer, clearBodySaveTimer,
  } = ctx;
  const buttonColumnDefsCache = new Map();

  function isButtonBlockLang(lang: any) {
    return String(lang || "").trim().toLowerCase() === "button";
  }

  function buttonConfigFromDef(def: any) {
    const raw = def && def.config && typeof def.config === "object" ? def.config.button : null;
    return normalizeButtonConfig(raw || defaultButtonConfig({ label: (def && (def.label || def.key)) || "Button" }));
  }

  async function buttonTableDefs(tableId: any) {
    if (!tableId) return [];
    if (buttonColumnDefsCache.has(tableId)) return buttonColumnDefsCache.get(tableId);
    const r = await api.request("table", { tableId, raw: true });
    const defs = r && r.ok && r.result ? (r.result.column_defs || []) : [];
    buttonColumnDefsCache.set(tableId, defs);
    return defs;
  }

  async function fetchButtonTable(tableId: any) {
    if (!tableId) return null;
    const r = await api.request("table", { tableId, raw: true });
    if (!r || !r.ok || !r.result) return null;
    return {
      id: tableId,
      name: r.result.name || tableId,
      column_defs: r.result.column_defs || [],
      rows: r.result.rows || [],
    };
  }

  function buttonTableName(tableId: any) {
    const hit = state.elements.find((e: any) => e.kind === "database" && e.id === tableId);
    return hit?.title || tableId || "Database";
  }

  function buttonRowValue(row: any, defs: any, key: any) {
    if (!row || typeof row !== "object") return null;
    const def = (defs || []).find((d: any) => d && d.key === key) || (defs || []).find((d: any) => d && (d.label || d.key) === key);
    return rowValue(row, def || key);
  }

  function buttonIsEmpty(value: any) {
    return value == null || value === "" || (Array.isArray(value) && value.length === 0);
  }

  function buttonNumber(value: any) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (value == null || value === "" || typeof value === "boolean") return null;
    const s = String(value).trim().replace(/,/g, ".");
    if (!s) return null;
    const m = /^-?\d+(?:\.\d+)?/.exec(s);
    const n = m ? Number(m[0]) : NaN;
    return Number.isFinite(n) ? n : null;
  }

  function buttonCompare(actual: any, expected: any, op: any) {
    if (op === "is_empty") return buttonIsEmpty(actual);
    if (op === "is_not_empty") return !buttonIsEmpty(actual);
    if (op === "contains" || op === "not_contains") {
      const hay = Array.isArray(actual) ? actual.map(String).join(", ") : (actual == null ? "" : String(actual));
      const needle = expected == null ? "" : String(expected);
      const hit = hay.toLowerCase().includes(needle.toLowerCase());
      return op === "contains" ? hit : !hit;
    }
    const an = buttonNumber(actual), en = buttonNumber(expected);
    if (op === "=" || op === "!=") {
      let eq;
      if (typeof actual === "boolean" || typeof expected === "boolean") {
        eq = String(actual) === String(expected);
      } else if (an != null && en != null) {
        eq = an === en;
      } else {
        eq = String(actual == null ? "" : actual) === String(expected == null ? "" : expected);
      }
      return op === "=" ? eq : !eq;
    }
    if (an == null || en == null) return false;
    if (op === ">") return an > en;
    if (op === ">=") return an >= en;
    if (op === "<") return an < en;
    if (op === "<=") return an <= en;
    return false;
  }

  function buttonTruthy(value: any) {
    if (Array.isArray(value)) return value.length > 0;
    return !!value;
  }

  function buttonStringValue(value: any): string {
    if (value == null) return "";
    if (Array.isArray(value)) return value.map(buttonStringValue).join(", ");
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value === "object") {
      try { return JSON.stringify(value); } catch { return String(value); }
    }
    return String(value);
  }

  /** Build the live execution context for the page currently in view (or for
   *  an explicit page/table/row passed by a property/table cell). */
  function currentButtonContext(extra: any = {}) {
    const sel = state.selection;
    const data = sel.kind === "page" && sel.data ? sel.data : null;
    const row = data && data.row ? data.row : null;
    const templateFor = data && data.properties && typeof data.properties.template_for === "string" ? data.properties.template_for : "";
    const tableId = extra.tableId || (row && row.table_id) || (data && data.template && data.template.table_id) || "";
    const rowId = extra.rowId != null && extra.rowId !== "" ? String(extra.rowId) : ((row && row.row_id) || "");
    let props = (data && data.properties) || {};
    if (templateFor && data && data.template && data.template.properties && typeof data.template.properties === "object") {
      props = { ...props, ...data.template.properties };
    }
    let rowProps = data && Array.isArray(data.row_properties) ? data.row_properties : [];
    if (!row && data && Array.isArray(data.template_properties)) rowProps = data.template_properties;
    return {
      ...extra,
      pageId: extra.pageId || (sel.kind === "page" ? sel.id : ""),
      tableId,
      rowId,
      rowPageId: extra.rowPageId || ((row && data && data.id) || ""),
      props,
      rowProps,
      templateMode: extra.templateMode != null ? !!extra.templateMode : !!templateFor,
      title: (data && data.title) || extra.title || "",
      ro: extra.ro != null ? !!extra.ro : currentReadonly(),
      source: extra.source || "block",
      _button: extra._button || null,
    };
  }

  function initialButtonVars(ctx: any) {
    const vars: any = {};
    if (!ctx || !ctx.rowId) {
      try {
        const entries = ctx && ctx.templateMode
          ? rowPropertyEntries(ctx.rowProps || [])
          : pagePropertyEntries(ctx.props || {});
        for (const e of entries) {
          if (!e || !e.name || e.type === "button") continue;
          let v = e.value;
          if (v === undefined) v = "";
          vars[e.name] = v;
        }
      } catch { /* best effort */ }
    }
    if (ctx && ctx.title && vars.page_title === undefined) vars.page_title = ctx.title;
    return vars;
  }

  function buttonVarsPayload(vars: any) {
    const out: any = {};
    for (const [k, v] of Object.entries(vars || {})) {
      if (v === undefined) continue;
      out[k] = v;
    }
    return out;
  }

  async function evalButtonExpr(expr: any, vars: any, ctx: any) {
    const src = String(expr ?? "").trim();
    if (!src) return "";
    const payload: any = { expr: src, vars: buttonVarsPayload(vars) };
    if (ctx && ctx.tableId) payload.tableId = ctx.tableId;
    if (ctx && ctx.rowId) payload.rowId = ctx.rowId;
    const r = await api.request("eval_formula", payload);
    if (!r || !r.ok) throw new Error((r && r.error) || "Formula error");
    return r.result.value;
  }

  async function renderButtonTemplate(text: any, vars: any, ctx: any) {
    const raw = String(text ?? "");
    if (raw.trim().startsWith("=")) {
      const val = await evalButtonExpr(raw.trim().slice(1), vars, ctx);
      return buttonStringValue(val);
    }
    let out = "";
    let last = 0;
    const re = /\{\{([\s\S]+?)\}\}/g;
    let m;
    while ((m = re.exec(raw))) {
      out += raw.slice(last, m.index);
      const val = await evalButtonExpr(m[1], vars, ctx);
      out += buttonStringValue(val);
      last = re.lastIndex;
    }
    out += raw.slice(last);
    return out;
  }

  async function flushButtonPageSave() {
    if (!getBodySaveTimer()) return;
    clearBodySaveTimer();
    const sel = state.selection;
    if (sel.kind === "page" && sel.data) {
      await savePage(sel.id, sel.data.title || "", sel.data.blocks || []);
    }
  }

  async function refreshButtonUi(ctx: any, tableIds: any = []) {
    clearChartTableCache();
    buttonColumnDefsCache.clear();
    await refresh();
    refreshSidebarItems();
    const sel = state.selection;
    if (sel.kind === "page" && ctx && ctx.pageId && sel.id === ctx.pageId) {
      if (state.cardModal) {
        const pg = await api.request("page", { id: ctx.pageId });
        if (pg.ok && state.cardModal && state.selection.id === ctx.pageId) {
          state.selection = { kind: "page", id: ctx.pageId, data: pg.result, error: "" };
          renderCardModal();
        }
      } else {
        await loadPage(ctx.pageId);
        if (state.selection.kind === "page" && state.selection.id === ctx.pageId) rerenderMain();
      }
      refreshTopChrome();
      return;
    }
    if (sel.kind === "database" && (tableIds.includes(sel.id) || (sel.data && tableIds.includes(sel.data.id)))) {
      await reloadTable(sel.inlineKey || sel.id);
      rerenderMain();
      return;
    }
    if (sel.kind === "page" && sel.data && sel.data.row && tableIds.includes(sel.data.row.table_id)) {
      if (state.cardModal) {
        const pg = await api.request("page", { id: sel.id });
        if (pg.ok && state.cardModal && state.selection.id === sel.id) {
          state.selection = { kind: "page", id: sel.id, data: pg.result, error: "" };
          renderCardModal();
        }
      } else {
        await loadPage(sel.id);
        if (state.selection.kind === "page" && state.selection.id === sel.id) rerenderMain();
      }
    }
  }

  async function buttonFilterMatches(row: any, filters: any, defs: any, vars: any, ctx: any) {
    for (const f of filters || []) {
      if (!f || !f.field) continue;
      const actual = buttonRowValue(row, defs, f.field);
      let expected = "";
      if (!["is_empty", "is_not_empty"].includes(f.op)) {
        const ve = String(f.valueExpr ?? "").trim();
        if (ve) expected = await evalButtonExpr(ve, vars, ctx);
      }
      if (!buttonCompare(actual, expected, f.op || "=")) return false;
    }
    return true;
  }

  async function buttonFilterRows(rows: any, filters: any, defs: any, vars: any, ctx: any) {
    if (!Array.isArray(filters) || !filters.length) return rows.slice();
    const out: any[] = [];
    for (const row of rows) {
      if (await buttonFilterMatches(row, filters, defs, vars, ctx)) out.push(row);
    }
    return out;
  }

  function buttonMappingSources(ctx: any) {
    const list: any[] = [];
    if (!ctx) return list;
    if (ctx.rowId) {
      for (const e of rowPropertyEntries(ctx.rowProps || [])) {
        if (e && e.name && e.type !== "button") list.push({ id: e.name, label: e.label || e.name });
      }
    } else if (ctx.templateMode) {
      for (const e of rowPropertyEntries(ctx.rowProps || [])) {
        if (e && e.name && e.type !== "button") list.push({ id: e.name, label: e.label || e.name });
      }
    } else {
      for (const e of pagePropertyEntries(ctx.props || {})) {
        if (e && e.name && e.type !== "button") list.push({ id: e.name, label: e.label || e.name });
      }
    }
    return list;
  }

  async function openButtonOverlayElement(kind: any, id: any, mode: any) {
    const presentation = mode === "side" ? "panel" : "modal";
    if (kind === "page") {
      await openBoardCard(id, presentation);
      return;
    }
    const tableId = realTableId(id);
    const prevSelection = state.cardModal ? state.cardModal.previous.selection : state.selection;
    const prevScroll = state.cardModal ? state.cardModal.previous.scroll : (document.querySelector("main.main")?.scrollTop || 0);
    state.cardModal = {
      pageId: null, elementKind: "database", elementId: tableId, mode: presentation,
      previous: { selection: prevSelection, scroll: prevScroll },
    };
    await loadTable(tableId);
    renderCardModal();
  }

  async function runButtonOpenAction(action: any, ctx: any) {
    let kind = "page";
    let id = "";
    if (action.target === "current_page" || action.openCurrentPage) {
      kind = "page";
      id = ctx.pageId || "";
    } else if (action.target === "database") {
      kind = "database";
      id = action.targetId || "";
    } else {
      kind = "page";
      id = action.targetId || "";
    }
    if (!id) throw new Error("Open action needs a target page or database");
    const mode = action.mode || "navigate";
    if (mode === "new_tab") {
      await openElement(kind, id, { newTab: true });
    } else if (mode === "modal" || mode === "side") {
      await openButtonOverlayElement(kind, id, mode);
    } else {
      await openElement(kind, id);
    }
  }

  function openQueryResultsModal(title: any, defs: any, rows: any, displayColumns: any) {
    document.querySelectorAll(".button-results-overlay").forEach((n: any) => n.remove());
    const overlay = el("div", { class: "confirm-overlay button-results-overlay" });
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const allDefs = Array.isArray(defs) ? defs : [];
    const wanted = (Array.isArray(displayColumns) ? displayColumns : []).filter(Boolean);
    let cols = [];
    if (wanted.length) {
      for (const key of wanted) {
        const d = allDefs.find((x: any) => x && (x.key === key || (x.label || x.key) === key));
        if (d) cols.push({ key: d.key, label: d.label || d.key });
        else if (allDefs.some((x: any) => x && (x.label || x.key) === key)) cols.push({ key, label: key });
      }
    }
    if (!cols.length) {
      cols = allDefs.map((d: any) => ({ key: d.key, label: d.label || d.key }));
    }
    if (!cols.length && rows.length) {
      cols = Object.keys(rows[0]).filter((k: any) => !["id", "page"].includes(k) && !k.startsWith("page_")).map((k: any) => ({ key: k, label: k }));
    }
    const body = el("div", { class: "button-flow-results-body" });
    if (!rows.length) {
      body.append(el("div", { class: "placeholder" }, "No rows matched the filters."));
    } else {
      const thead = el("thead", {}, el("tr", {}, ...cols.map((c: any) => el("th", {}, c.label))));
      const tbody = el("tbody", {}, ...rows.slice(0, 500).map((row: any) => el("tr", {}, ...cols.map((c: any) => {
        const v = buttonRowValue(row, allDefs, c.key);
        const text = Array.isArray(v) ? v.join(", ") : (v && typeof v === "object" ? JSON.stringify(v) : (v == null || v === "" ? "—" : String(v)));
        return el("td", {}, text);
      }))));
      body.append(el("div", { class: "button-flow-results-scroll" }, el("table", { class: "button-flow-results-table" }, thead, tbody)));
      if (rows.length > 500) body.append(el("div", { class: "form-hint" }, `Showing the first 500 of ${rows.length} rows.`));
    }
    overlay.append(el("div", { class: "confirm-dialog button-flow-results-dialog", role: "dialog", "aria-label": title || "Query results" },
      el("h3", { class: "confirm-title" }, title || "Query results"),
      el("div", { class: "form-hint" }, `${rows.length} row${rows.length === 1 ? "" : "s"} matched · read-only`),
      body,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn primary-btn", type: "button", onclick: close }, "Close"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  }

  async function openButtonFlowDialog(action: any, ctx: any, vars: any) {
    document.querySelectorAll(".button-flow-dialog-overlay").forEach((n: any) => n.remove());
    let title = action.title || "Dialog";
    let description = action.description || "";
    try { title = await renderButtonTemplate(title, vars, ctx); } catch { /* keep literal */ }
    try { description = await renderButtonTemplate(description, vars, ctx); } catch { /* keep literal */ }
    const fields = Array.isArray(action.fields) ? action.fields : [];
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay button-flow-dialog-overlay" });
      const controls: any[] = [];
      const fieldRows = fields.map((f: any) => {
        const label = f.label || f.key || "Field";
        let input: any;
        let read: any;
        const def = f.defaultValue == null ? "" : String(f.defaultValue);
        if (f.type === "long_text") {
          input = el("textarea", { class: "form-input button-flow-input", rows: "3", placeholder: f.description || "" });
          input.value = def;
          read = () => input.value;
        } else if (f.type === "checkbox") {
          input = el("input", { type: "checkbox", class: "button-flow-check", checked: def === "true" || def === "1" ? "checked" : null });
          read = () => !!input.checked;
        } else if (f.type === "select") {
          input = el("select", { class: "form-input button-flow-input" });
          const opts = Array.isArray(f.options) && f.options.length ? f.options : (def ? [def] : [""]);
          input.append(...opts.map((o: any) => el("option", { value: String(o) }, String(o))));
          if (def && opts.includes(def)) input.value = def;
          read = () => input.value;
        } else if (f.type === "number") {
          input = el("input", { class: "form-input button-flow-input", type: "text", inputmode: "decimal", placeholder: f.description || "" });
          input.value = def;
          read = () => {
            const raw = input.value.trim();
            if (!raw) return null;
            const n = Number(raw.replace(",", "."));
            return Number.isFinite(n) ? n : NaN;
          };
        } else {
          const t = f.type === "date" ? "date" : f.type === "url" ? "url" : f.type === "email" ? "email" : "text";
          input = el("input", { class: "form-input button-flow-input", type: t, placeholder: f.description || "" });
          input.value = def;
          read = () => input.value;
        }
        const errorEl = el("div", { class: "form-warning button-flow-field-error", role: "alert" });
        const row = el("label", { class: `form-label button-flow-field button-flow-field-${f.type || "text"}` },
          el("span", { class: "form-label-text" }, label, f.required ? el("span", { class: "button-required" }, " *") : null),
          input,
          f.description && f.type !== "long_text" ? el("span", { class: "form-hint" }, f.description) : null,
          errorEl,
        );
        controls.push({ f, input, read, errorEl, label });
        return row;
      });
      const errorEl = el("div", { class: "form-warning button-flow-dialog-error", role: "alert" });
      const close = (val: any) => {
        overlay.remove();
        document.removeEventListener("keydown", onKey, true);
        resolve(val);
      };
      const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
      const submit = () => {
        const values: any = {};
        let firstBad = null;
        for (const c of controls) {
          c.errorEl.textContent = "";
          c.input.classList?.remove("invalid");
          let v = c.read();
          const empty = c.f.type === "checkbox" ? false : (v == null || (typeof v === "string" && !v.trim()));
          if (c.f.required && empty) {
            c.errorEl.textContent = `${c.label} is required.`;
            c.input.classList?.add("invalid");
            firstBad = firstBad || c.input;
            continue;
          }
          if (c.f.type === "number" && v != null && Number.isNaN(v)) {
            c.errorEl.textContent = `${c.label} must be a number.`;
            c.input.classList?.add("invalid");
            firstBad = firstBad || c.input;
            continue;
          }
          if (typeof v === "string" && c.f.type !== "long_text") v = v.trim();
          values[c.f.key] = v;
        }
        if (firstBad) { firstBad.focus?.(); return; }
        errorEl.textContent = "";
        close(values);
      };
      const cancelBtn = el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(null); } }, "Cancel");
      const runBtn = el("button", { class: "small-btn primary-btn button-flow-submit", type: "button", onmousedown: (e: any) => { e.preventDefault(); submit(); } }, action.submitLabel || "Continue");
      const dialog = el("div", { class: "confirm-dialog button-flow-dialog", role: "dialog", "aria-label": title },
        el("h3", { class: "confirm-title" }, title),
        description ? el("div", { class: "button-flow-description" }, description) : null,
        fieldRows.length ? el("div", { class: "button-flow-fields" }, ...fieldRows) : null,
        errorEl,
        el("div", { class: "form-actions" }, cancelBtn, runBtn),
      );
      dialog.addEventListener("keydown", (e: any) => {
        if (e.key === "Enter" && e.target && e.target.tagName !== "TEXTAREA" && e.target.tagName !== "BUTTON") { e.preventDefault(); submit(); }
      });
      overlay.append(dialog);
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
      const first = controls[0]?.input;
      if (first) setTimeout(() => first.focus?.(), 0);
    });
  }

  async function runButtonAction(action: any, vars: any, ctx: any, depth: any) {
    if (!action || !action.type) return true;
    if (depth > 20) throw new Error("Button flow is nested too deeply");
    switch (action.type) {
      case "set": {
        const name = String(action.name || "").trim();
        if (!name) return true;
        const value = await evalButtonExpr(action.expr, vars, ctx);
        vars[name] = value;
        return true;
      }
      case "dialog": {
        const values = await openButtonFlowDialog(action, ctx, vars);
        if (!values) return false;
        for (const [k, v] of Object.entries(values)) vars[k] = v;
        return true;
      }
      case "if": {
        const cond = await evalButtonExpr(action.condition, vars, ctx);
        const branch = buttonTruthy(cond) ? (action.then || []) : (action.else || []);
        return runButtonActions(branch, vars, ctx, depth + 1);
      }
      case "open": {
        await runButtonOpenAction(action, ctx);
        return true;
      }
      case "create_row": {
        const tableId = action.tableId || ctx.tableId;
        if (!tableId) throw new Error("Create entry needs a target database");
        const fields: any = {};
        for (const map of action.fields || []) {
          const key = String(map.key || "").trim();
          if (!key) continue;
          fields[key] = await evalButtonExpr(map.expr, vars, ctx);
        }
        const r = await api.request("add_row", { tableId, fields });
        if (!r || !r.ok) throw new Error((r && r.error) || "Could not create database entry");
        if (r.result && r.result.id) vars.created_row_id = r.result.id;
        if (r.result && r.result.page) vars.created_page_id = r.result.page;
        await refreshButtonUi(ctx, [tableId]);
        return true;
      }
      case "set_props": {
        if (!ctx.pageId) throw new Error("Set properties needs a current page");
        const overrides: any = {};
        for (const map of action.values || []) {
          const key = String(map.key || "").trim();
          if (!key) continue;
          overrides[key] = await evalButtonExpr(map.expr, vars, ctx);
        }
        if (!Object.keys(overrides).length) return true;
        if (ctx.templateMode) {
          const sel = state.selection;
          const data = sel.kind === "page" && sel.id === ctx.pageId ? sel.data : null;
          const cur = (data && data.template && data.template.properties) || (data && data.properties && data.properties.template_props) || {};
          const next = templatePresetPatch(cur, overrides);
          const r = await api.request("update_template", { id: ctx.pageId, properties: Object.keys(next).length ? next : null });
          if (!r || !r.ok) throw new Error((r && r.error) || "Could not update template properties");
          await refreshButtonUi(ctx, []);
          return true;
        }
        if (ctx.rowId) {
          for (const [name, value] of Object.entries(overrides)) {
            const r = await api.request("set_row_property", { pageId: ctx.pageId, name, value });
            if (!r || !r.ok) throw new Error((r && r.error) || "Could not set property");
          }
          await refreshButtonUi(ctx, [ctx.tableId]);
          return true;
        }
        const sel = state.selection;
        const data = sel.kind === "page" && sel.id === ctx.pageId ? sel.data : null;
        let pg = data;
        if (!pg) {
          const r = await api.request("page", { id: ctx.pageId });
          if (!r || !r.ok) throw new Error((r && r.error) || "Page not found");
          pg = r.result;
        }
        const r = await savePageRequest( { id: ctx.pageId, title: pg.title || ctx.title || "", blocks: pg.blocks || [], properties: overrides });
        if (!r || !r.ok) throw new Error((r && r.error) || "Could not set page properties");
        await refreshButtonUi(ctx, []);
        return true;
      }
      case "query": {
        const tableId = action.tableId || ctx.tableId;
        if (!tableId) throw new Error("Query rows needs a target database");
        const table = await fetchButtonTable(tableId);
        if (!table) throw new Error("Database not found");
        const matched = await buttonFilterRows(table.rows, action.filters, table.column_defs, vars, ctx);
        const varName = String(action.varName || "rows").trim() || "rows";
        vars[varName] = matched;
        if (action.display) {
          openQueryResultsModal(action.title || `${table.name} rows`, table.column_defs, matched, action.displayColumns);
        }
        return true;
      }
      case "batch_update": {
        const tableId = action.tableId || ctx.tableId;
        if (!tableId) throw new Error("Batch update needs a target database");
        const table = await fetchButtonTable(tableId);
        if (!table) throw new Error("Database not found");
        const matched = await buttonFilterRows(table.rows, action.filters, table.column_defs, vars, ctx);
        if (!matched.length) { showToast("No matching rows to update"); return true; }
        for (const row of matched) {
          for (const map of action.values || []) {
            const key = String(map.key || "").trim();
            if (!key) continue;
            const value = await evalButtonExpr(map.expr, vars, { ...ctx, tableId, rowId: row.id });
            const r = await api.request("set_cell", { rowId: row.id, key, value });
            if (!r || !r.ok) throw new Error((r && r.error) || "Could not update row");
          }
        }
        showToast(`Updated ${matched.length} row${matched.length === 1 ? "" : "s"}`);
        await refreshButtonUi(ctx, [tableId]);
        return true;
      }
      case "batch_delete": {
        const tableId = action.tableId || ctx.tableId;
        if (!tableId) throw new Error("Batch delete needs a target database");
        const table = await fetchButtonTable(tableId);
        if (!table) throw new Error("Database not found");
        const matched = await buttonFilterRows(table.rows, action.filters, table.column_defs, vars, ctx);
        if (!matched.length) { showToast("No matching rows to delete"); return true; }
        const ok = await confirmDialog({
          title: `Delete ${matched.length} row${matched.length === 1 ? "" : "s"}?`,
          message: `This permanently deletes ${matched.length} matching row${matched.length === 1 ? "" : "s"} from “${table.name}”. This cannot be undone.`,
          confirmLabel: matched.length === 1 ? "Delete row" : "Delete rows",
          danger: true,
        });
        if (!ok) return false;
        for (const row of matched) {
          const r = await api.request("delete_row", { rowId: row.id });
          if (!r || !r.ok) throw new Error((r && r.error) || "Could not delete row");
        }
        showToast(`Deleted ${matched.length} row${matched.length === 1 ? "" : "s"}`);
        await refreshButtonUi(ctx, [tableId]);
        return true;
      }
      case "append_blocks":
      case "prepend_blocks": {
        const targetPageId = action.target === "page" ? action.pageId : ctx.pageId;
        if (!targetPageId) throw new Error("Block action needs a target page");
        const pgRes = await api.request("page", { id: targetPageId });
        if (!pgRes || !pgRes.ok || !pgRes.result) throw new Error((pgRes && pgRes.error) || "Page not found");
        const freshBlocks = [];
        for (const b of action.blocks || []) {
          const ty = b.type || "paragraph";
          const text = ty === "divider" ? "" : await renderButtonTemplate(b.text || "", vars, ctx);
          const blk: any = { type: ty, text };
          if (ty === "todo") blk.checked = false;
          freshBlocks.push(blk);
        }
        if (!freshBlocks.length) return true;
        const existing = Array.isArray(pgRes.result.blocks) ? pgRes.result.blocks : [];
        const blocks = action.type === "prepend_blocks" ? [...freshBlocks, ...existing] : [...existing, ...freshBlocks];
        const saved = await savePageRequest( { id: targetPageId, title: pgRes.result.title || "", blocks });
        if (!saved || !saved.ok) throw new Error((saved && saved.error) || "Could not update page blocks");
        if (targetPageId === ctx.pageId) await refreshButtonUi(ctx, []);
        else { await refresh(); refreshSidebarItems(); }
        return true;
      }
      default:
        throw new Error(`Unknown button action '${action.type}'`);
    }
  }

  async function runButtonActions(actions: any, vars: any, ctx: any, depth: any = 0) {
    for (const action of actions || []) {
      const keepGoing = await runButtonAction(action, vars, ctx, depth);
      if (keepGoing === false) return false;
    }
    return true;
  }

  /** Execute a Button's action flow with fresh flow-scoped temporary variables. */
  async function runButtonFlow(configInput: any, context: any = {}) {
    const cfg = normalizeButtonConfig(configInput);
    const ctx = currentButtonContext({
      ...context,
      ro: context.ro != null ? !!context.ro : currentReadonly(),
      _button: context._button || { label: cfg.label, source: context.source || "button" },
    });
    if (ctx.ro || currentReadonly()) {
      showToast("This page is read-only");
      return false;
    }
    await flushButtonPageSave();
    const vars = initialButtonVars(ctx);
    try {
      await runButtonActions(cfg.actions, vars, ctx, 0);
      return true;
    } catch (err: any) {
      console.warn("Button flow failed", err);
      showToast((err && err.message) || "Button flow failed");
      return false;
    }
  }

  function renderButtonControl(configInput: any, context: any = {}, opts: any = {}) {
    const cfg = normalizeButtonConfig(configInput);
    const ro = !!(opts.ro || context.ro || currentReadonly());
    const labelEl = el("span", { class: "button-control-label" }, cfg.label);
    const btn = el("button", {
      class: `button-control button-size-${cfg.size} button-color-${cfg.color}${ro ? " is-disabled" : ""}`,
      type: "button",
      title: ro ? "Read-only" : (opts.title || cfg.label),
      disabled: ro ? "" : null,
      "aria-label": opts.title || cfg.label,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
    }, labelEl);
    btn.addEventListener("click", async (e: any) => {
      e.preventDefault();
      e.stopPropagation();
      if (ro || currentReadonly() || btn.disabled || btn.classList.contains("is-loading")) return;
      const oldLabel = labelEl.textContent;
      btn.classList.add("is-loading", "is-disabled");
      btn.disabled = true;
      btn.setAttribute("aria-busy", "true");
      labelEl.textContent = "Running…";
      try {
        await runButtonFlow(cfg, {
          ...context,
          ro,
          source: context.source || opts.source || "button",
          _button: { label: cfg.label, source: context.source || opts.source || "button" },
        });
      } catch (err: any) {
        console.warn("Button failed", err);
        showToast((err && err.message) || "Button failed");
      } finally {
        if (btn.isConnected) {
          btn.classList.remove("is-loading", "is-disabled");
          btn.disabled = ro || currentReadonly();
          btn.removeAttribute("aria-busy");
          labelEl.textContent = oldLabel;
        }
      }
    });
    return btn;
  }

  function renderButtonBlock(block: any, uid: any, blocks: any) {
    const wrap = el("div", { class: "button-block" });
    const host = el("div", { class: "button-block-control" });
    const parsed = parseButtonConfig(block.text || "");
    if (!parsed.ok) {
      host.append(el("div", { class: "summary-empty summary-error", role: "status" }, parsed.error));
    } else {
      const ro = currentReadonly();
      const ctx = currentButtonContext({ source: "block", blockUid: uid, ro });
      host.append(renderButtonControl(parsed.config, { ...ctx, source: "block", blockUid: uid }, { ro, source: "block", title: "Run button" }));
    }
    const settingsBtn = el("button", {
      class: "small-btn button-block-settings mi", type: "button",
      title: "Configure button", "aria-label": "Configure button",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
      onclick: async (e: any) => {
        e.preventDefault();
        e.stopPropagation();
        const p = parseButtonConfig(block.text || "");
        await openButtonEditor({
          config: p.ok ? p.config : defaultButtonConfig(),
          title: "Configure button block",
          context: currentButtonContext({ source: "editor" }),
          onSave: async (cfg: any) => {
            let cur = editorBlocks().find((x: any) => String(x.__uid) === String(uid));
            if (!cur) cur = block;
            cur.text = serializeButtonConfig(cfg);
            blocksCommit();
            rerenderMain();
            return true;
          },
        });
      },
    }, "tune");
    wrap.append(host, settingsBtn);
    return wrap;
  }

  async function configureButtonColumn(def: any, { tableId, rowPageId = null, onDone = null }: any = {}) {
    const cfg = buttonConfigFromDef(def);
    await openButtonEditor({
      config: cfg,
      title: `Configure ${def.label || def.key || "button"} button`,
      context: currentButtonContext({ tableId: realTableId(tableId), source: "editor" }),
      onSave: async (nextCfg: any) => {
        const newConfig = { ...(def.config || {}), prop_type: "button", button: normalizeButtonConfig(nextCfg) };
        const res = await dbRequest("update_column", { columnId: def.id, config: newConfig });
        if (!res) return false;
        if (rowPageId) await reloadRowPage(rowPageId);
        else {
          await refresh();
          await reloadTable(tableId);
        }
        if (onDone) await onDone();
        return true;
      },
    });
  }

  function collectButtonSampleVars(actions: any) {
    const sample: any = {};
    const addFields = (fields: any) => {
      for (const f of fields || []) {
        if (!f || !f.key) continue;
        sample[f.key] = f.type === "checkbox" ? false : f.type === "number" ? 0 : "";
      }
    };
    const walk = (list: any) => {
      for (const a of list || []) {
        if (!a) continue;
        if (a.type === "set" && a.name) sample[a.name] = 0;
        else if (a.type === "dialog") addFields(a.fields);
        else if (a.type === "query" && a.varName) sample[a.varName] = [];
        else if (a.type === "if") { walk(a.then); walk(a.else); }
      }
    };
    walk(actions);
    return sample;
  }

  async function previewButtonExpression(expr: any, ctx: any) {
    const src = String(expr ?? "").trim();
    if (!src) return "";
    const payload: any = { expr: src, vars: buttonVarsPayload((ctx && ctx.__sampleVars) || {}) };
    if (ctx && ctx.tableId) payload.tableId = ctx.tableId;
    if (ctx && ctx.rowId) payload.rowId = ctx.rowId;
    const r = await api.request("eval_formula", payload);
    if (!r || !r.ok) throw new Error((r && r.error) || "Formula error");
    return r.result.value;
  }

  async function openButtonEditor({ config = null, title = "Configure button", onSave = async () => {}, context = null }: any = {}) {
    document.querySelectorAll(".button-editor-overlay").forEach((n: any) => n.remove());
    const draft = normalizeButtonConfig(config || defaultButtonConfig());
    const ctxSnapshot = context || currentButtonContext({ source: "editor" });
    const neededTables = new Set();
    if (ctxSnapshot.tableId) neededTables.add(ctxSnapshot.tableId);
    const collectTables = (list: any) => {
      for (const a of list || []) {
        if (!a) continue;
        if (["create_row", "query", "batch_update", "batch_delete"].includes(a.type) && a.tableId) neededTables.add(a.tableId);
        if (a.type === "query" && !a.tableId && ctxSnapshot.tableId) neededTables.add(ctxSnapshot.tableId);
        if (a.type === "if") { collectTables(a.then); collectTables(a.else); }
      }
    };
    collectTables(draft.actions);
    await Promise.all([...neededTables].map((id: any) => buttonTableDefs(id).catch(() => [])));

    const uid = `be-${Math.random().toString(36).slice(2, 8)}`;
    const varsDatalistId = `${uid}-vars`;
    const colsDatalistId = `${uid}-cols`;
    let dragState: any = null;

    const overlay = el("div", { class: "confirm-overlay button-editor-overlay" });
    const errorEl = el("div", { class: "form-warning button-editor-error", role: "alert" });
    const actionsHost = el("div", { class: "button-editor-actions" });
    const varsDatalist = el("datalist", { id: varsDatalistId });
    const colsDatalist = el("datalist", { id: colsDatalistId });
    const pages = () => state.elements.filter((e: any) => e.kind === "page").map((e: any) => ({ id: e.id, label: e.title || e.id }));
    const databases = () => state.elements.filter((e: any) => e.kind === "database").map((e: any) => ({ id: e.id, label: e.title || e.id }));
    const defsFor = (tableId: any) => buttonColumnDefsCache.get(tableId) || [];
    const defLabel = (defs: any, key: any) => {
      const d = (defs || []).find((x: any) => x && x.key === key);
      return d ? (d.label || d.key) : key;
    };

    let dialog = null;
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    };
    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    };

    function makeSelect(options: any, value: any, attrs: any = {}) {
      const sel = el("select", { class: "form-input", ...attrs },
        ...options.map((o: any) => el("option", { value: String(o.id) }, o.label)));
      sel.value = String(value ?? "");
      if (!options.some((o: any) => String(o.id) === String(value ?? "")) && options[0]) sel.value = String(options[0].id);
      return sel;
    }
    function rawInput(value: any, onInput: any, placeholder: any = "", attrs: any = {}) {
      const inp = el("input", { class: "form-input", type: "text", placeholder, ...attrs });
      inp.value = value == null ? "" : String(value);
      inp.addEventListener("input", () => onInput(inp.value, inp));
      return inp;
    }
    function rawTextarea(value: any, onInput: any, placeholder: any = "", _attrs: any = null) {
      const ta = el("textarea", { class: "form-input", rows: "2", placeholder });
      ta.value = value == null ? "" : String(value);
      ta.addEventListener("input", () => onInput(ta.value));
      return ta;
    }
    function field(labelText: any, control: any, cls: any = "") {
      return el("label", { class: `form-label button-field${cls ? ` ${cls}` : ""}` },
        el("span", { class: "form-label-text" }, labelText), control);
    }
    function checkRow(labelText: any, checked: any, onChange: any) {
      const box = el("input", { type: "checkbox", checked: checked ? "checked" : null });
      box.addEventListener("change", () => onChange(!!box.checked));
      return el("label", { class: "form-check-row button-check-row" }, box, el("span", {}, labelText));
    }
    function formulaField(labelText: any, value: any, onInput: any, placeholder = "Formula (e.g. amount * 2)") {
      const inp = el("input", { class: "form-input button-formula-input", type: "text", list: varsDatalistId, placeholder, spellcheck: "false", autocomplete: "off" });
      inp.value = value == null ? "" : String(value);
      const out = el("span", { class: "button-formula-preview" });
      const prevBtn = el("button", {
        class: "small-btn button-preview-btn", type: "button", title: "Preview formula with sample variables",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: async (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          out.textContent = "…";
          out.className = "button-formula-preview";
          try {
            const v = await previewButtonExpression(inp.value, {
              tableId: ctxSnapshot.tableId, rowId: ctxSnapshot.rowId,
              __sampleVars: collectButtonSampleVars(draft.actions),
            });
            out.textContent = v == null || v === "" ? "(empty)" : buttonStringValue(v);
          } catch (err: any) {
            out.textContent = (err && err.message) || "Error";
            out.classList.add("is-error");
          }
        },
      }, "Preview");
      inp.addEventListener("input", () => {
        onInput(inp.value);
        out.textContent = "";
        out.classList.remove("is-error");
        refreshDatalists();
      });
      return el("label", { class: "form-label button-field button-field-formula" },
        el("span", { class: "form-label-text" }, labelText),
        el("div", { class: "button-formula-row" }, inp, prevBtn),
        out,
      );
    }

    function refreshDatalists() {
      const names = new Set();
      const collect = (list: any) => {
        for (const a of list || []) {
          if (!a) continue;
          if (a.type === "set" && a.name) names.add(a.name);
          if (a.type === "dialog") for (const f of a.fields || []) if (f && f.key) names.add(f.key);
          if (a.type === "query" && a.varName) names.add(a.varName);
          if (a.type === "if") { collect(a.then); collect(a.else); }
        }
      };
      collect(draft.actions);
      varsDatalist.replaceChildren(...[...names].map((n: any) => el("option", { value: n })));
      const colValues = new Set();
      for (const defs of buttonColumnDefsCache.values()) {
        for (const d of defs || []) if (d && (d.label || d.key)) colValues.add(d.label || d.key);
      }
      for (const src of buttonMappingSources(ctxSnapshot)) if (src && src.id) colValues.add(src.id);
      colsDatalist.replaceChildren(...[...colValues].map((n: any) => el("option", { value: n })));
    }

    function addActionControl(parentInfo: any) {
      const sel = makeSelect(BUTTON_ACTION_TYPES, BUTTON_ACTION_TYPES[0]?.id || "set", { "aria-label": "Action type" });
      const btn = el("button", {
        class: "small-btn button-add-action", type: "button",
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          const action = createButtonAction(sel.value);
          draft.actions = insertButtonAction(draft.actions, { ...parentInfo, index: null }, action);
          drawActions();
        },
      }, "＋ Add action");
      return el("div", { class: "button-add-row" }, sel, btn);
    }

    function bindDropList(list: any, targetInfo: any) {
      list.addEventListener("dragover", (e: any) => {
        if (!dragState) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.dataTransfer.dropEffect = "move"; } catch { /* ignore */ }
        list.classList.add("button-drop-target");
      });
      list.addEventListener("dragleave", (e: any) => {
        if (e.relatedTarget && list.contains(e.relatedTarget)) return;
        list.classList.remove("button-drop-target");
      });
      list.addEventListener("drop", (e: any) => {
        if (!dragState) return;
        e.preventDefault();
        e.stopPropagation();
        list.classList.remove("button-drop-target");
        const cards = [...list.children].filter((n: any) => n.classList && n.classList.contains("button-action-card"));
        let index = cards.length;
        for (let i = 0; i < cards.length; i++) {
          const r = cards[i].getBoundingClientRect();
          if (e.clientY < r.top + r.height / 2) { index = i; break; }
        }
        const dragged = dragState.id;
        dragState = null;
        draft.actions = moveButtonAction(draft.actions, dragged, { ...targetInfo, index });
        drawActions();
      });
    }

    function renderActionList(actions: any, parentInfo: any = {}, depth: any = 0) {
      const list = el("div", { class: `button-action-list${depth > 0 ? " button-action-sublist" : ""}` });
      list.dataset.parentId = parentInfo.parentId || "";
      list.dataset.branch = parentInfo.branch || "";
      bindDropList(list, parentInfo);
      const arr = actions || [];
      if (!arr.length) {
        list.append(el("div", { class: "form-hint button-action-empty" }, parentInfo.parentId ? "No actions in this branch." : "No actions yet. Add one below."));
      }
      arr.forEach((a: any, idx: any) => list.append(renderActionCard(a, idx, arr.length, parentInfo, depth)));
      return list;
    }

    function drawActions() {
      const list = renderActionList(draft.actions, {}, 0);
      actionsHost.replaceChildren(
        list,
        addActionControl({}),
      );
      refreshDatalists();
    }

    function renderMappings(a: any, listKey: any, { table = "", usePageSources = false } = {}) {
      const wrap = el("div", { class: "button-mapping-list" });
      if (!Array.isArray(a[listKey])) a[listKey] = [];
      const list = a[listKey];
      const draw = () => {
        const defs = table ? defsFor(table) : [];
        const keyOptions = usePageSources
          ? buttonMappingSources(ctxSnapshot)
          : defs.map((d: any) => ({ id: d.key, label: d.label || d.key }));
        if (!list.length) wrap.replaceChildren(el("div", { class: "form-hint button-mapping-empty" }, "No mappings yet."));
        else {
          wrap.replaceChildren(...list.map((m: any, idx: any) => {
            let keyCtl;
            if (keyOptions.length) {
              const sel = el("select", { class: "form-input button-map-key", "aria-label": "Property" },
                el("option", { value: "" }, "Choose property…"),
                ...keyOptions.map((o: any) => el("option", { value: String(o.id) }, o.label)));
              sel.value = m.key || "";
              sel.addEventListener("change", () => { m.key = sel.value; });
              keyCtl = sel;
            } else {
              keyCtl = rawInput(m.key || "", (v: any) => { m.key = v; }, "Property key", { list: colsDatalistId, class: "form-input button-map-key" });
            }
            const expr = formulaField("Value formula", m.expr || "", (v: any) => { m.expr = v; }, "Formula (e.g. title or total * 2)");
            expr.classList.add("button-map-value");
            const del = el("button", {
              class: "small-btn button-remove-row mi", type: "button", title: "Remove mapping", "aria-label": "Remove mapping",
              onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); list.splice(idx, 1); draw(); refreshDatalists(); },
            }, "close");
            return el("div", { class: "button-mapping-row" }, keyCtl, expr, del);
          }));
        }
        const addBtn = el("button", {
          class: "small-btn button-add-row", type: "button",
          onclick: (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            const used = new Set(list.map((m: any) => m.key));
            const nextKey = keyOptions.find((o: any) => !used.has(o.id))?.id || `field_${list.length + 1}`;
            list.push({ key: nextKey, expr: "" });
            draw();
          },
        }, "＋ Add mapping");
        return addBtn;
      };
      const outer = el("div", { class: "button-mappings" }, wrap);
      const initialBtn = draw();
      outer.append(initialBtn);
      return outer;
    }

    function renderFilters(a: any) {
      const wrap = el("div", { class: "button-filter-list" });
      if (!Array.isArray(a.filters)) a.filters = [];
      const list = a.filters;
      const draw = () => {
        const tableId = a.tableId || ctxSnapshot.tableId || "";
        const defs = tableId ? defsFor(tableId) : [];
        if (!list.length) wrap.replaceChildren(el("div", { class: "form-hint button-filter-empty" }, "No filters — every row matches."));
        else {
          wrap.replaceChildren(...list.map((f: any, idx: any) => {
            let fieldCtl;
            if (defs.length) {
              const sel = el("select", { class: "form-input button-filter-field", "aria-label": "Filter property" },
                el("option", { value: "" }, "Choose property…"),
                ...defs.map((d: any) => el("option", { value: String(d.key) }, d.label || d.key)));
              sel.value = f.field || "";
              sel.addEventListener("change", () => { f.field = sel.value; });
              fieldCtl = sel;
            } else {
              fieldCtl = rawInput(f.field || "", (v: any) => { f.field = v; }, "Property key", { list: colsDatalistId, class: "form-input button-filter-field" });
            }
            const opSel = makeSelect(BUTTON_FILTER_OPS, f.op || "=", { class: "form-input button-filter-op", "aria-label": "Filter operator" });
            opSel.addEventListener("change", () => { f.op = opSel.value; draw(); });
            const needsValue = !["is_empty", "is_not_empty"].includes(f.op || "=");
            const valueCtl = needsValue
              ? formulaField("Value formula", f.valueExpr || "", (v: any) => { f.valueExpr = v; }, 'Formula or text (e.g. "Open" or status)')
              : el("div", { class: "form-hint button-filter-no-value" }, "No value needed");
            const del = el("button", {
              class: "small-btn button-remove-row mi", type: "button", title: "Remove filter", "aria-label": "Remove filter",
              onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); list.splice(idx, 1); draw(); refreshDatalists(); },
            }, "close");
            return el("div", { class: "button-filter-row" }, fieldCtl, opSel, valueCtl, del);
          }));
        }
      };
      const addBtn = el("button", {
        class: "small-btn button-add-row button-add-filter", type: "button",
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          const tableId = a.tableId || ctxSnapshot.tableId || "";
          const defs = tableId ? defsFor(tableId) : [];
          list.push({ field: defs[0]?.key || "", op: "=", valueExpr: "" });
          draw();
        },
      }, "＋ Add filter");
      const outer = el("div", { class: "button-filters" }, wrap, addBtn);
      draw();
      return outer;
    }

    function renderDialogFields(a: any) {
      const host = el("div", { class: "button-dialog-fields-editor" });
      if (!Array.isArray(a.fields)) a.fields = [];
      const list = a.fields;
      const draw = () => {
        const rows = list.map((f: any, idx: any) => {
          const keyInp = rawInput(f.key || "", (v: any) => { f.key = v; refreshDatalists(); }, "Key", { class: "form-input button-dialog-field-key", "aria-label": "Field key" });
          const labelInp = rawInput(f.label || "", (v: any) => { f.label = v; }, "Label", { class: "form-input button-dialog-field-label", "aria-label": "Field label" });
          const typeSel = makeSelect(BUTTON_DIALOG_FIELD_TYPES, f.type || "text", { class: "form-input button-dialog-field-type", "aria-label": "Field type" });
          typeSel.addEventListener("change", () => {
            f.type = typeSel.value;
            if (f.type === "select" && !Array.isArray(f.options)) f.options = [];
            draw();
          });
          const req = checkRow("Required", !!f.required, (v: any) => { f.required = v; });
          const optionsCtl = f.type === "select"
            ? rawInput(Array.isArray(f.options) ? f.options.join(", ") : "", (v: any) => { f.options = v.split(",").map((x: any) => x.trim()).filter(Boolean); }, "Options (comma separated)", { class: "form-input button-dialog-field-options", "aria-label": "Select options" })
            : null;
          const defInp = rawInput(f.defaultValue || "", (v: any) => { f.defaultValue = v; }, "Default value", { class: "form-input button-dialog-field-default", "aria-label": "Default value" });
          const del = el("button", {
            class: "small-btn button-remove-row mi", type: "button", title: "Remove field", "aria-label": "Remove field",
            onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); list.splice(idx, 1); draw(); refreshDatalists(); },
          }, "close");
          return el("div", { class: "button-dialog-field-row" },
            el("div", { class: "button-dialog-field-main" }, keyInp, labelInp, typeSel, del),
            el("div", { class: "button-dialog-field-extra" }, req, defInp, optionsCtl),
          );
        });
        const addBtn = el("button", {
          class: "small-btn button-add-row", type: "button",
          onclick: (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            let n = list.length + 1;
            const used = new Set(list.map((f: any) => f.key));
            let key = `field_${n}`;
            while (used.has(key)) key = `field_${++n}`;
            list.push({ key, label: key, type: "text", defaultValue: "", required: false, options: [] });
            draw();
            refreshDatalists();
          },
        }, "＋ Add field");
        host.replaceChildren(...(rows.length ? rows : [el("div", { class: "form-hint button-dialog-fields-empty" }, "No inputs — the dialog just shows its message.")]), addBtn);
      };
      draw();
      return host;
    }

    function renderBlockEditorList(a: any) {
      const host = el("div", { class: "button-block-list" });
      if (!Array.isArray(a.blocks)) a.blocks = [];
      const list = a.blocks;
      const draw = () => {
        const rows = list.map((b: any, idx: any) => {
          const typeSel = makeSelect(BUTTON_BLOCK_TYPES, b.type || "paragraph", { class: "form-input button-block-type", "aria-label": "Block type" });
          typeSel.addEventListener("change", () => { b.type = typeSel.value; draw(); });
          const textInp = rawTextarea(b.text || "", (v: any) => { b.text = v; }, "Text ({{formula}} works)", "form-input button-block-text");
          if (b.type === "divider") textInp.disabled = true;
          const del = el("button", {
            class: "small-btn button-remove-row mi", type: "button", title: "Remove block", "aria-label": "Remove block",
            onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); list.splice(idx, 1); draw(); },
          }, "close");
          return el("div", { class: "button-block-row" }, typeSel, textInp, del);
        });
        const addBtn = el("button", {
          class: "small-btn button-add-row", type: "button",
          onclick: (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            list.push({ type: "paragraph", text: "" });
            draw();
          },
        }, "＋ Add block");
        host.replaceChildren(...(rows.length ? rows : [el("div", { class: "form-hint button-blocks-empty" }, "No blocks yet.")]), addBtn);
      };
      draw();
      return host;
    }

    function renderActionCard(a: any, index: any, listLen: any, listInfo: any, depth: any) {
      const typeInfo = BUTTON_ACTION_TYPES.find((t: any) => t.id === a.type);
      const card = el("div", { class: `button-action-card button-action-${a.type}`, "data-action-id": a.id });
      const handle = el("span", {
        class: "button-action-drag mi", draggable: "true",
        title: "Drag to reorder or move into a branch", "aria-label": "Drag action",
      }, "drag_indicator");
      handle.addEventListener("dragstart", (e: any) => {
        dragState = { id: a.id };
        try {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", a.id);
        } catch { /* ignore */ }
        card.classList.add("button-action-dragging");
        e.stopPropagation();
      });
      handle.addEventListener("dragend", () => {
        dragState = null;
        card.classList.remove("button-action-dragging");
        document.querySelectorAll(".button-drop-target").forEach((n: any) => n.classList.remove("button-drop-target"));
      });
      const moveBy = (delta: any) => {
        const targetIdx = index + delta;
        if (targetIdx < 0 || targetIdx >= listLen) return;
        draft.actions = moveButtonAction(draft.actions, a.id, { ...listInfo, index: targetIdx });
        drawActions();
      };
      const upBtn = el("button", {
        class: "button-action-icon-btn mi", type: "button", title: "Move up", "aria-label": "Move action up",
        disabled: index === 0 ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); moveBy(-1); },
      }, "arrow_upward");
      const downBtn = el("button", {
        class: "button-action-icon-btn mi", type: "button", title: "Move down", "aria-label": "Move action down",
        disabled: index >= listLen - 1 ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); moveBy(1); },
      }, "arrow_downward");
      const delBtn = el("button", {
        class: "button-action-icon-btn mi button-action-remove danger", type: "button",
        title: "Remove action", "aria-label": "Remove action",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          draft.actions = removeButtonAction(draft.actions, a.id).actions;
          drawActions();
        },
      }, "delete");
      const head = el("div", { class: "button-action-card-head" },
        handle,
        el("span", { class: `button-action-badge button-action-badge-${a.type}` }, el("span", { class: "mi", "aria-hidden": "true" }, "bolt")),
        el("span", { class: "button-action-type" }, typeInfo ? typeInfo.label : a.type),
        el("span", { class: "button-action-spacer" }),
        upBtn, downBtn, delBtn,
      );
      const fields = el("div", { class: "button-action-fields" });

      if (a.type === "open") {
        const targetSel = makeSelect(BUTTON_OPEN_TARGETS, a.target || "page", { class: "form-input button-open-target", "aria-label": "Open target" });
        targetSel.addEventListener("change", () => { a.target = targetSel.value; drawActions(); });
        const modeSel = makeSelect(BUTTON_OPEN_MODES, a.mode || "navigate", { class: "form-input button-open-mode", "aria-label": "Open mode" });
        modeSel.addEventListener("change", () => { a.mode = modeSel.value; });
        fields.append(field("Open", targetSel), field("Open mode", modeSel));
        if (a.target === "database") {
          fields.append(checkRow("Open current page instead of the database", !!a.openCurrentPage, (v: any) => { a.openCurrentPage = v; drawActions(); }));
        }
        if (a.target !== "current_page" && !(a.target === "database" && a.openCurrentPage)) {
          const opts = a.target === "database" ? databases() : pages();
          const targetSelId = el("select", { class: "form-input button-open-target-id", "aria-label": "Target" },
            el("option", { value: "" }, a.target === "database" ? "Choose database…" : "Choose page…"),
            ...opts.map((o: any) => el("option", { value: String(o.id) }, o.label)));
          targetSelId.value = a.targetId || "";
          targetSelId.addEventListener("change", () => { a.targetId = targetSelId.value; });
          fields.append(field(a.target === "database" ? "Database" : "Page", targetSelId, "button-field-wide"));
        } else if (a.openCurrentPage || a.target === "current_page") {
          fields.append(el("div", { class: "form-hint button-field-wide" }, "Uses the page where this button lives."));
        }
      } else if (a.type === "dialog") {
        fields.append(
          field("Title", rawInput(a.title || "", (v: any) => { a.title = v; }, "Dialog title"), "button-field-wide"),
          field("Description", rawTextarea(a.description || "", (v: any) => { a.description = v; }, "Optional message"), "button-field-wide"),
          el("div", { class: "button-field-wide button-subhead" }, "Inputs (saved to temporary variables)"),
          (() => { const n = renderDialogFields(a); n.classList.add("button-field-wide"); return n; })(),
        );
      } else if (a.type === "set") {
        const nameInp = rawInput(a.name || "", (v: any) => { a.name = v; refreshDatalists(); }, "Variable name (no spaces)", { list: varsDatalistId, class: "form-input button-set-name" });
        fields.append(field("Variable name", nameInp), formulaField("Value formula", a.expr || "", (v: any) => { a.expr = v; }, "Formula (e.g. price * quantity)"));
      } else if (a.type === "if") {
        fields.append(formulaField("Condition", a.condition || "", (v: any) => { a.condition = v; }, "Formula that is true or false"), el("div", { class: "form-hint button-field-wide" }, "Branches can contain any actions, including nested if / else."));
        const branch = (branchId: any, branchLabel: any) => {
          const arr = a[branchId] || (a[branchId] = []);
          const info = { parentId: a.id, branch: branchId };
          const list = renderActionList(arr, info, depth + 1);
          return el("div", { class: `button-branch button-branch-${branchId} button-field-wide` },
            el("div", { class: "button-branch-head" }, branchLabel),
            list,
            addActionControl(info),
          );
        };
        fields.append(branch("then", "Then"), branch("else", "Else"));
      } else if (a.type === "create_row") {
        const dbSel = el("select", { class: "form-input button-table-select", "aria-label": "Database" },
          el("option", { value: "" }, "Current database"),
          ...databases().map((d: any) => el("option", { value: String(d.id) }, d.label)));
        dbSel.value = a.tableId || "";
        dbSel.addEventListener("change", async () => {
          a.tableId = dbSel.value;
          if (a.tableId) await buttonTableDefs(a.tableId).catch(() => []);
          drawActions();
        });
        const maps = renderMappings(a, "fields", { table: a.tableId || ctxSnapshot.tableId || "" });
        fields.append(field("Database", dbSel), el("div", { class: "button-field-wide button-subhead" }, "Fields to set (formulas run in the flow scope)"), (() => { maps.classList.add("button-field-wide"); return maps; })());
      } else if (a.type === "set_props") {
        const maps = renderMappings(a, "values", { usePageSources: true });
        fields.append(el("div", { class: "button-field-wide form-hint" }, "Sets properties on the current page (or row). Formulas can read the flow variables and current properties."), (() => { maps.classList.add("button-field-wide"); return maps; })());
      } else if (a.type === "query") {
        const dbSel = el("select", { class: "form-input button-table-select", "aria-label": "Database" },
          el("option", { value: "" }, "Current database"),
          ...databases().map((d: any) => el("option", { value: String(d.id) }, d.label)));
        dbSel.value = a.tableId || "";
        dbSel.addEventListener("change", async () => {
          a.tableId = dbSel.value;
          if (a.tableId) await buttonTableDefs(a.tableId).catch(() => []);
          drawActions();
        });
        fields.append(
          field("Database", dbSel),
          field("Results title", rawInput(a.title || "", (v: any) => { a.title = v; }, "Optional modal title")),
          field("Store rows in variable", rawInput(a.varName || "rows", (v: any) => { a.varName = v; refreshDatalists(); }, "rows")),
          field("Display columns", rawInput(Array.isArray(a.displayColumns) ? a.displayColumns.join(", ") : "", (v: any) => { a.displayColumns = v.split(",").map((x: any) => x.trim()).filter(Boolean); }, "Column keys (blank = all)")),
          checkRow("Show query results in a read-only modal", a.display !== false, (v: any) => { a.display = v; }),
          el("div", { class: "button-field-wide button-subhead" }, "Filters (all must match)"),
          (() => { const n = renderFilters(a); n.classList.add("button-field-wide"); return n; })(),
        );
      } else if (a.type === "batch_update") {
        const dbSel = el("select", { class: "form-input button-table-select", "aria-label": "Database" },
          el("option", { value: "" }, "Current database"),
          ...databases().map((d: any) => el("option", { value: String(d.id) }, d.label)));
        dbSel.value = a.tableId || "";
        dbSel.addEventListener("change", async () => {
          a.tableId = dbSel.value;
          if (a.tableId) await buttonTableDefs(a.tableId).catch(() => []);
          drawActions();
        });
        const maps = renderMappings(a, "values", { table: a.tableId || ctxSnapshot.tableId || "" });
        fields.append(
          field("Database", dbSel),
          el("div", { class: "button-field-wide button-subhead" }, "Filters (which rows to update)"),
          (() => { const n = renderFilters(a); n.classList.add("button-field-wide"); return n; })(),
          el("div", { class: "button-field-wide button-subhead" }, "Set properties (formulas can use row fields and flow variables)"),
          (() => { maps.classList.add("button-field-wide"); return maps; })(),
        );
      } else if (a.type === "batch_delete") {
        const dbSel = el("select", { class: "form-input button-table-select", "aria-label": "Database" },
          el("option", { value: "" }, "Current database"),
          ...databases().map((d: any) => el("option", { value: String(d.id) }, d.label)));
        dbSel.value = a.tableId || "";
        dbSel.addEventListener("change", async () => {
          a.tableId = dbSel.value;
          if (a.tableId) await buttonTableDefs(a.tableId).catch(() => []);
          drawActions();
        });
        fields.append(
          field("Database", dbSel),
          el("div", { class: "button-field-wide form-hint button-danger-hint" }, "Asks for confirmation before deleting every matched row."),
          el("div", { class: "button-field-wide button-subhead" }, "Filters (which rows to delete)"),
          (() => { const n = renderFilters(a); n.classList.add("button-field-wide"); return n; })(),
        );
      } else if (a.type === "append_blocks" || a.type === "prepend_blocks") {
        const targetSel = makeSelect([
          { id: "current", label: "Current page" },
          { id: "page", label: "Another page" },
        ], a.target || "current", { class: "form-input button-block-target", "aria-label": "Target page" });
        targetSel.addEventListener("change", () => { a.target = targetSel.value; drawActions(); });
        fields.append(field("Target", targetSel));
        if (a.target === "page") {
          const pageSel = el("select", { class: "form-input button-block-page", "aria-label": "Page" },
            el("option", { value: "" }, "Choose page…"),
            ...pages().map((o: any) => el("option", { value: String(o.id) }, o.label)));
          pageSel.value = a.pageId || "";
          pageSel.addEventListener("change", () => { a.pageId = pageSel.value; });
          fields.append(field("Page", pageSel));
        }
        const blockList = renderBlockEditorList(a);
        fields.append(
          el("div", { class: "button-field-wide form-hint" }, "Block text supports {{formula}} placeholders or =formula."),
          (() => { blockList.classList.add("button-field-wide"); return blockList; })(),
        );
      }
      card.append(head, fields);
      return card;
    }

    const labelInput = el("input", { class: "form-input button-label-input", type: "text", placeholder: "Button label", "aria-label": "Button label" });
    labelInput.value = draft.label || "Button";
    labelInput.addEventListener("input", () => { draft.label = labelInput.value; });
    const sizeSel = makeSelect(BUTTON_SIZES, draft.size, { class: "form-input button-size-select", "aria-label": "Button size" });
    sizeSel.addEventListener("change", () => { draft.size = sizeSel.value; });
    const colorSel = makeSelect(BUTTON_COLORS, draft.color, { class: "form-input button-color-select", "aria-label": "Button color" });
    colorSel.addEventListener("change", () => { draft.color = colorSel.value; });

    const preview = el("div", { class: "button-editor-preview" });
    const drawPreview = () => {
      const cfg = normalizeButtonConfig({ ...draft, label: labelInput.value || "Button", size: sizeSel.value, color: colorSel.value });
      preview.replaceChildren(renderButtonControl(cfg, { ...ctxSnapshot, ro: true, source: "preview" }, { ro: true, title: "Preview" }));
    };
    labelInput.addEventListener("input", drawPreview);
    sizeSel.addEventListener("change", drawPreview);
    colorSel.addEventListener("change", drawPreview);

    const buttonAiBox = createAiAssistBox({
      kind: "button",
      hint: "Describe the flow in plain language; AI fills the label, style and actions for you to review before saving.",
      placeholder: "e.g. Ask for a progress % and a note, then update Status/Progress, append a block, or create a new entry",
      buttonLabel: "Configure with AI",
      context: () => buildButtonAiContext(ctxSnapshot),
      getCurrent: () => normalizeButtonConfig({ ...draft, label: labelInput.value || draft.label || "Button", size: sizeSel.value, color: colorSel.value }),
      onApply: (content: any, meta: any) => {
        const cur = normalizeButtonConfig({ ...draft, label: labelInput.value || draft.label || "Button", size: sizeSel.value, color: colorSel.value });
        const parsed = parseButtonAssistResponse(content, { current: cur, context: meta && meta.context ? meta.context : null });
        if (!parsed.ok) throw new Error(parsed.error || "Could not parse the AI button config.");
        const cfg = parsed.config;
        Object.assign(draft, cfg);
        labelInput.value = cfg.label;
        sizeSel.value = cfg.size;
        colorSel.value = cfg.color;
        labelInput.classList.remove("invalid");
        errorEl.textContent = "";
        drawActions();
        drawPreview();
        refreshDatalists();
      },
    });

    const saveBtn = el("button", { class: "small-btn primary-btn button-editor-save", type: "button" }, "Save button");
    const cancelBtn = el("button", { class: "small-btn button-editor-cancel", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); } }, "Cancel");
    let saving = false;
    saveBtn.addEventListener("click", async (e: any) => {
      e.preventDefault();
      if (saving) return;
      errorEl.textContent = "";
      const label = String(labelInput.value || "").trim();
      if (!label) {
        errorEl.textContent = "Button label is required.";
        labelInput.classList.add("invalid");
        labelInput.focus();
        return;
      }
      labelInput.classList.remove("invalid");
      const finalCfg = normalizeButtonConfig({
        ...draft,
        label,
        size: sizeSel.value,
        color: colorSel.value,
      });
      saving = true;
      saveBtn.disabled = true;
      try {
        const result = await onSave(finalCfg);
        if (result === false) { saving = false; saveBtn.disabled = false; return; }
        close();
      } catch (err: any) {
        errorEl.textContent = (err && err.message) || "Could not save button.";
        saving = false;
        saveBtn.disabled = false;
      }
    });

    dialog = el("div", { class: "confirm-dialog button-editor-dialog", role: "dialog", "aria-label": title },
      el("div", { class: "button-editor-head" },
        el("h3", { class: "confirm-title" }, title),
        el("div", { class: "button-editor-appearance" },
          field("Label", labelInput, "button-editor-label-field"),
          field("Size", sizeSel),
          field("Color", colorSel),
          el("div", { class: "button-editor-preview-wrap" }, el("span", { class: "form-label-text" }, "Preview"), preview),
        ),
      ),
      el("div", { class: "button-editor-scroll" },
        buttonAiBox,
        el("div", { class: "button-editor-help form-hint" }, "Actions run top to bottom. Dialog inputs and Set variable write temporary flow variables that formulas can read; If / else branches run actions conditionally. Drag the handle on an action into a branch or to reorder it."),
        actionsHost,
      ),
      errorEl,
      varsDatalist,
      colsDatalist,
      el("div", { class: "form-actions button-editor-footer" }, cancelBtn, saveBtn),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    drawActions();
    drawPreview();
    labelInput.focus();
    labelInput.select?.();
  }
  return {
    isButtonBlockLang, buttonConfigFromDef, buttonTableDefs, fetchButtonTable, buttonTableName,
    buttonRowValue, evalButtonExpr, currentButtonContext, refreshButtonUi, runButtonFlow,
    runButtonActions, runButtonAction, renderButtonControl, renderButtonBlock,
    configureButtonColumn, openButtonEditor, previewButtonExpression, buttonMappingSources,
    clearButtonColumnDefsCache: () => buttonColumnDefsCache.clear(),
    getButtonColumnDefs: (tableId: string) => buttonColumnDefsCache.get(tableId) || [],
  };
}
