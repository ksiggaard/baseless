// Typed property editing: value renderers, date/number/id dialogs, place and
// relation pickers, linked record chips and row property values.
import { formulaHasRowRef, formulaValueItems } from "../formula-value-model.js";
import { templatePresetPatch } from "../template-model.js";
import { normalizeRegional, normalizeNumberFormat, formatNumber, NUMBER_STYLES, NUMBER_RULE_OPS, NUMBER_RULE_COLORS } from "../number-format.js";
import { parsePlace, formatPlace, parseCoords, formatCoords, clampLat, clampLng, worldPixel, latLngFromWorldPixel, tileView, tileUrl } from "../place.js";
import { relationConfig, relationSetValue, relationExtras } from "../relation-model.js";
import { rollupConfig, formatRollupValue } from "../rollup-model.js";
import { normalizeTypes, normalizeMeta, propertyEntries, parsePropertyValue, statusColor, longShapeOf, columnKeyFor, OPTION_COLORS, optionColorMap, DATE_FORMATS, DATE_DYNAMICS, DATE_DISPLAYS, DEFAULT_DATE_PATTERN, RECURRENCE_UNITS, recurrenceSummary, normalizeDateConfig, dateConfigForColumn, formatDateValue, dateValueForInput, dateInputFollowsPattern, dateInputPattern, parseDateWithPattern, propertyLinkHref, normalizeIdConfig, idPreview } from "../properties-model.js";
import { defaultButtonConfig, normalizeButtonConfig } from "../button-model.js";
import type { ElBuilder } from "./types.js";

export interface PropertyEditorsContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  currentReadonly: () => boolean;
  rerenderMain: () => void;
  showToast: (message: string) => void;
  dbRequest: (cmd: string, args?: Record<string, unknown>) => Promise<any>;
  apiTableRequest: (...args: any[]) => any;
  closePropPopover: () => void;
  showPropPopover: (...args: any[]) => any;
  openSelectPopover: (...args: any[]) => any;
  openLongTextPopover: (...args: any[]) => any;
  openTextPopover: (...args: any[]) => any;
  openPropertyMenu: (...args: any[]) => any;
  refresh: () => Promise<any>;
  reloadTable: (...args: any[]) => any;
  savePageRequest: (...args: any[]) => any;
  saveTemplateMeta: (...args: any[]) => any;
  loadRelationTarget: (...args: any[]) => any;
  openRefPicker: (...args: any[]) => any;
  openRefTarget: (...args: any[]) => any;
  numberDisplayNode: (...args: any[]) => any;
  rollupNumericDisplayNode: (...args: any[]) => any;
  formulaValueNode: (...args: any[]) => any;
  currentButtonContext: (...args: any[]) => any;
  renderButtonControl: (...args: any[]) => any;
  getLockedProperties: () => string[];
  liveSetMembers: (...args: any[]) => Promise<any>;
}

export function createPropertyEditorsFeature(ctx: PropertyEditorsContext) {
  const {
    el, state, api, currentReadonly, rerenderMain, showToast, dbRequest, apiTableRequest,
    closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
    openPropertyMenu, refresh, reloadTable, savePageRequest, saveTemplateMeta, loadRelationTarget,
    openRefPicker, openRefTarget, numberDisplayNode, rollupNumericDisplayNode, formulaValueNode,
    currentButtonContext, renderButtonControl, getLockedProperties, liveSetMembers,
  } = ctx;
  // Model helpers live in properties-model.js; types are stored in frontmatter
  // `types: {name: type}` and visibility/shape in `prop_meta: {name: {...}}`.

  /**
   * Persist property overrides on the current page (null deletes a key).
   * ADR-0010: a row page's properties are the database columns — writes go
   * through `set_row_property` (i.e. the row's cells), single key at a time.
   */
  async function savePageProperties(pageId: any, overrides: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return false;
    const templateFor = sel.data.properties && typeof sel.data.properties.template_for === "string" ? sel.data.properties.template_for : "";
    if (templateFor) {
      const cur = (sel.data.template && sel.data.template.properties) || sel.data.properties.template_props || {};
      const next = templatePresetPatch(cur, overrides);
      return saveTemplateMeta(pageId, { properties: Object.keys(next).length ? next : null });
    }
    if (sel.data.row) {
      const keys = Object.keys(overrides || {});
      if (keys.length === 0) return false;
      for (const name of keys) {
        const value = overrides[name];
        const r = await api.request("set_row_property", { pageId, name, value: value === undefined ? null : value });
        if (!r.ok) { showToast(r.error); return false; }
      }
      const pg = await api.request("page", { id: pageId });
      if (pg.ok && sel.data && state.selection.id === pageId) sel.data.row_properties = pg.result.row_properties || [];
      await refresh();
      rerenderMain();
      return true;
    }
    const r = await savePageRequest( {
      id: pageId, title: sel.data.title || "", blocks: sel.data.blocks || [],
      properties: overrides,
    });
    if (!r.ok) { showToast(r.error); return false; }
    if (sel.data) sel.data.properties = r.result.properties;
    await refresh();
    rerenderMain();
    return true;
  }

  /** All property rows for a page (including hidden ones, marked). */
  function pagePropertyEntries(props: any) {
    const p = props || {};
    return propertyEntries(p, p.types, p.prop_meta, getLockedProperties());
  }

  /** Apply a meta patch for one property: merge with existing, remove empty. */
  function withPropMeta(props: any, name: any, patch: any) {
    const meta = normalizeMeta((props || {}).prop_meta);
    const cur = { ...(meta[name] || {}), ...patch };
    for (const k of Object.keys(cur)) if (cur[k] == null || cur[k] === "") delete cur[k];
    const next = { ...meta };
    if (Object.keys(cur).length) next[name] = cur; else delete next[name];
    return Object.keys(next).length ? next : null;
  }

  function withTypes(props: any, name: any, type: any /* null removes */) {
    const types = normalizeTypes((props || {}).types);
    const next = { ...types };
    if (type) next[name] = type; else delete next[name];
    return Object.keys(next).length ? next : null;
  }

  /** A colored pill for a select option value. */
  function propertyPill(label: any, color: any) {
    if (typeof color === "string" && OPTION_COLORS.includes(color)) {
      return el("span", { class: `prop-pill pill-color-${color}` }, String(label));
    }
    const c = statusColor(label);
    return el("span", { class: `prop-pill prop-pill-${c}` }, String(label));
  }

  /** Date property editor shared by the row page property panel and table cells.
   *  `format`: "date" | "datetime" | "range". Calls `onCommit(value|null)`. */
  function dateEditorControl(value: any, dcfgOrFormat: any, ro: any, onCommit: any) {
    const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: dcfgOrFormat }) : normalizeDateConfig(dcfgOrFormat);
    const format = dcfg.format;
    const cur = value == null ? "" : String(value);
    const shown = formatDateValue(cur, dcfg);
    if (ro) return el("span", { class: "prop-readonly date-readonly" }, shown || "—");
    if (format === "range") {
      const [s0, e0] = cur.split("/");
      return el("button", { class: "prop-select date-range-btn", title: "Edit date range", onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        openDateRangePopover(e.currentTarget, s0 || "", e0 || "", dcfg, (v: any) => { if (v !== cur) onCommit(v === "" ? null : v); });
      } }, shown ? el("span", { class: "date-range-text" }, shown) : el("span", { class: "prop-placeholder" }, "Empty"));
    }
    // Date / Date & time: show the value in the configured display style; click
    // opens a small popover with the native date / datetime-local input — or,
    // when a custom pattern is set, a text input in that same pattern order.
    return el("button", { class: "prop-select date-btn", title: "Edit date", onmousedown: (e: any) => {
      e.preventDefault(); e.stopPropagation();
      openDateSinglePopover(e.currentTarget, cur, dcfg, (v: any) => { if (v !== cur) onCommit(v === "" ? null : v); });
    } }, shown ? el("span", { class: "date-text" }, shown) : el("span", { class: "prop-placeholder" }, "Empty"));
  }

  /** Text input for a date value typed in the column's custom pattern order
   * (e.g. "19-12-2026" for pattern "DD-MM-YYYY"). Returns the input + an inline
   * validation message element; `read()` gives "" or the stored value, and the
   * message shows when the text is not a valid date. */
  function patternDateInput(cur: any, dcfg: any) {
    const pat = dateInputPattern(dcfg);
    const fmt = dcfg.format === "datetime" ? "datetime" : "date";
    const inp = el("input", {
      class: "form-input pattern-date-input", type: "text", spellcheck: "false", autocomplete: "off",
      placeholder: pat, value: cur ? formatDateValue(cur, { format: fmt, display: "pattern", pattern: pat }) : "",
    });
    const msg = el("div", { class: "date-pattern-error" }, "");
    const check = () => {
      const raw = inp.value.trim();
      if (!raw) { msg.textContent = ""; return; }
      const v = parseDateWithPattern(raw, dcfg);
      msg.textContent = v ? "" : `Enter a date as ${pat}`;
    };
    inp.addEventListener("input", check);
    return { inp, msg, pat, read: () => { const raw = inp.value.trim(); return raw ? parseDateWithPattern(raw, dcfg) : ""; } };
  }

  /** Popover with a native date / datetime-local input for one date value. */
  function openDateSinglePopover(anchor: any, cur: any, dcfgOrFormat: any, onCommit: any) {
    const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: dcfgOrFormat }) : normalizeDateConfig(dcfgOrFormat);
    const format = dcfg.format;
    const usePattern = dateInputFollowsPattern(dcfg) && format !== "range";
    let inp, extra = null, vmsg = null;
    const patIn = usePattern ? patternDateInput(cur, dcfg) : null;
    if (patIn) {
      inp = patIn.inp; vmsg = patIn.msg;
      const hint2 = el("div", { class: "form-hint" }, format === "datetime" ? "Type the date and time in this order: " : "Type the date in this order: ", el("code", {}, patIn.pat));
      extra = hint2;
    } else {
      inp = el("input", {
        class: "form-input", type: format === "datetime" ? "datetime-local" : "date",
        value: dateValueForInput(cur, format),
      });
    }
    const apply = () => {
      if (patIn) {
        const raw = patIn.inp.value.trim();
        if (!raw) { closePropPopover(); onCommit(""); return; }
        const v = parseDateWithPattern(raw, dcfg);
        if (!v) { patIn.msg.textContent = `Enter a date as ${patIn.pat}`; patIn.inp.focus(); return; }
        closePropPopover();
        onCommit(v);
        return;
      }
      const raw = inp.value || "";
      const v = format === "datetime" ? (raw ? raw.slice(0, 16) : "") : raw;
      closePropPopover();
      onCommit(v);
    };
    const pop = showPropPopover(anchor, [
      el("label", { class: "form-label" }, format === "datetime" ? "Date & time" : "Date", inp),
      ...(extra ? [extra] : []),
      ...(vmsg ? [vmsg] : []),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); closePropPopover(); onCommit(""); } }, "Clear"),
        el("button", { class: "small-btn primary", onclick: apply }, "Done"),
      ),
    ], { cls: "date-range-pop" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    inp.focus();
    inp.select?.();
  }

  /** Popover to edit a date range: start + end date inputs. */
  function openDateRangePopover(anchor: any, start: any, end: any, dcfgOrFormat: any, onCommit: any) {
    const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: "range" }) : normalizeDateConfig({ ...dcfgOrFormat, format: "range" });
    const usePattern = dateInputFollowsPattern(dcfg);
    const dcfgDate = { ...dcfg, format: "date" };
    const sPat = usePattern ? patternDateInput(start || "", dcfgDate) : null;
    const ePat = usePattern ? patternDateInput(end || "", dcfgDate) : null;
    const sIn = sPat ? sPat.inp : el("input", { class: "form-input", type: "date", value: dateValueForInput(start || "", "date") });
    const eIn = ePat ? ePat.inp : el("input", { class: "form-input", type: "date", value: dateValueForInput(end || "", "date") });
    const readOne = (pat: any, inp: any) => {
      if (pat) return pat.read();
      return inp.value || "";
    };
    const apply = () => {
      const a = readOne(sPat, sIn), b = readOne(ePat, eIn);
      const errEl = sPat?.msg || ePat?.msg;
      const rawA = sIn.value.trim(), rawB = eIn.value.trim();
      if ((rawA && !a) || (rawB && !b)) {
        if (sPat) sPat.msg.textContent = rawA && !a ? `Enter a date as ${sPat.pat}` : "";
        if (ePat) ePat.msg.textContent = rawB && !b ? `Enter a date as ${ePat.pat}` : "";
        return;
      }
      if (errEl) errEl.textContent = "";
      closePropPopover();
      onCommit(a || b ? `${a}/${b}` : "");
    };
    const hint = usePattern && sPat ? el("div", { class: "form-hint" }, "Type dates in this order: ", el("code", {}, sPat.pat)) : null;
    const pop = showPropPopover(anchor, [
      el("label", { class: "form-label" }, "Start", sIn),
      ...(sPat ? [sPat.msg] : []),
      el("label", { class: "form-label" }, "End", eIn),
      ...(ePat ? [ePat.msg] : []),
      ...(hint ? [hint] : []),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); closePropPopover(); onCommit(""); } }, "Clear"),
        el("button", { class: "small-btn primary", onclick: apply }, "Done"),
      ),
    ], { cls: "date-range-pop" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    for (const input of [sIn, eIn]) input.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    sIn.focus();
    sIn.select?.();
  }

  /** "Date options…" — display format and default value (static or dynamic). */
  /** "Number format…": decimals (auto / 0–6), thousands separator, percent
   *  style, custom prefix and suffix, with a live preview using the workspace
   *  regional settings. Saved on the column as `config.number`. */
  function openNumberFormatDialog(def: any, tableId: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const cur = normalizeNumberFormat(def.config && def.config.number);
    const region = normalizeRegional(state.meta.regional);
    const preview = el("div", { class: "number-format-preview" });
    const decimalsSel = el("select", { class: "form-input" },
      el("option", { value: "" }, "Auto"),
      ...[0, 1, 2, 3, 4, 5, 6].map((n: any) => el("option", { value: String(n) }, String(n))),
    );
    decimalsSel.value = cur.decimals == null ? "" : String(cur.decimals);
    const styleSel = el("select", { class: "form-input" }, ...NUMBER_STYLES.map((s: any) => el("option", { value: s.id }, s.label)));
    styleSel.value = cur.style;
    const thousandsChk = el("input", { type: "checkbox", checked: cur.thousands });
    const prefixInput = el("input", { class: "form-input", type: "text", placeholder: "e.g. $", value: cur.prefix });
    const suffixInput = el("input", { class: "form-input", type: "text", placeholder: "e.g. DKK", value: cur.suffix });
    const maxInput = el("input", { class: "form-input", type: "number", min: "0", step: "any", placeholder: "e.g. 10", value: cur.max != null ? String(cur.max) : "" });
    const maxRow = el("label", { class: "form-label number-max-row" }, el("span", {}, "Max (full bar / donut)"), maxInput,
      el("span", { class: "form-hint" }, "The value that fills the bar/donut (e.g. max 10 → 5 is half). Default 1."));
    // Conditional formatting rules.
    let rules = cur.rules.map((r: any) => ({ ...r }));
    const rulesHost = el("div", { class: "number-rules" });
    const drawRules = () => {
      rulesHost.replaceChildren(
        ...rules.map((r: any, i: any) => {
          const opSel = el("select", { class: "form-input rule-op" }, ...NUMBER_RULE_OPS.map((o: any) => el("option", { value: o.id }, o.label)));
          opSel.value = r.op;
          opSel.addEventListener("change", () => { r.op = opSel.value; updatePreview(); });
          const valInp = el("input", { class: "form-input rule-value", type: "number", step: "any", value: String(r.value) });
          valInp.addEventListener("input", () => { const n = Number(valInp.value); if (Number.isFinite(n) && valInp.value.trim() !== "") r.value = n; updatePreview(); });
          const colSel = el("select", { class: "form-input rule-color" },
            ...NUMBER_RULE_COLORS.map((c: any) => el("option", { value: c }, c.charAt(0).toUpperCase() + c.slice(1))),
            ...(NUMBER_RULE_COLORS.includes(r.color) ? [] : [el("option", { value: r.color }, r.color)]),
          );
          colSel.value = r.color;
          colSel.addEventListener("change", () => { r.color = colSel.value; updatePreview(); });
          const swatch = el("span", { class: `rule-swatch rule-color-${r.color}`, title: "Color" });
          return el("div", { class: "number-rule-row" }, opSel, valInp, colSel, swatch,
            el("button", { class: "list-layout-remove mi", type: "button", title: "Remove rule", onclick: () => { rules.splice(i, 1); drawRules(); updatePreview(); } }, "close"));
        }),
        el("button", { class: "small-btn", type: "button", onclick: () => { rules.push({ op: ">=", value: 0, color: "red" }); drawRules(); updatePreview(); } }, "+ Add rule"),
      );
    };
    const rulesRow = el("div", { class: "form-label" }, el("span", {}, "Conditional formatting — color the number when…"), rulesHost);
    const readForm = () => {
      const maxText = maxInput.value.trim();
      const mx = maxText === "" ? null : Number(maxText);
      return {
        decimals: decimalsSel.value === "" ? null : Number(decimalsSel.value),
        thousands: thousandsChk.checked,
        style: ["plain", "percent", "bar", "donut"].includes(styleSel.value) ? styleSel.value : "plain",
        prefix: prefixInput.value,
        suffix: suffixInput.value,
        max: mx != null && Number.isFinite(mx) && mx > 0 ? mx : null,
        rules: rules.map((r: any) => ({ op: r.op, value: r.value, color: r.color })),
      };
    };
    const previewHost = el("div", { class: "number-format-preview-live" });
    const updatePreview = () => {
      const f = readForm();
      const isVisual = f.style === "bar" || f.style === "donut";
      const sample = isVisual ? (f.max != null ? Math.min(f.max, f.max * 0.5) : 0.5) : (f.style === "percent" ? 0.4267 : 1234.567);
      previewHost.replaceChildren(
        el("span", { class: "number-format-preview-label" }, "Preview: "),
        numberDisplayNode(sample, f),
        el("span", { class: "number-format-preview-alt" }, "  ·  " + formatNumber(sample, f, { ...region, decimal: region.decimal === "." ? "," : ".", thousands: region.decimal === "." ? "." : "," })),
      );
      maxRow.style.display = isVisual ? "" : "none";
    };
    for (const inp of [decimalsSel, styleSel, thousandsChk, prefixInput, suffixInput, maxInput]) inp.addEventListener("input", updatePreview);
    const save = async (reset = false) => {
      const cfg = { ...(def.config || {}) };
      if (reset) delete cfg.number;
      else cfg.number = readForm();
      close();
      const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
      if (res) await reloadTable(tableId);
    };
    drawRules();
    overlay.append(el("div", { class: "confirm-dialog number-format-dialog" },
      el("h3", {}, `Number format — ${def.label || def.key}`),
      el("label", { class: "form-label" }, el("span", {}, "Decimals"), decimalsSel),
      el("label", { class: "form-label" }, el("span", {}, "Display style"), styleSel),
      maxRow,
      el("label", { class: "settings-check" }, thousandsChk, el("span", {}, "Thousands separator")),
      el("label", { class: "form-label" }, el("span", {}, "Prefix"), prefixInput),
      el("label", { class: "form-label" }, el("span", {}, "Suffix"), suffixInput),
      rulesRow,
      previewHost,
      el("div", { class: "form-hint" }, "Formatting only affects how numbers are displayed (table cells when not editing, list entries, database pages); the stored values are unchanged. Separators follow the regional settings in Settings."),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: () => save(true) }, "Reset"),
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", onclick: () => save(false) }, "Save"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
    document.body.append(overlay);
    updatePreview();
    decimalsSel.focus();
  }

  /** ID property setup/options dialog: prefix/suffix affixes around the
   *  generated row ID (`PRE-{ID}-APP`). Used for new and existing columns. */
  function openIdSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null }: any = {}) {
    const cur = normalizeIdConfig(columnDef ? columnDef.config : null);
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const prefixInput = el("input", { class: "form-input id-prefix-input", type: "text", value: cur.prefix, placeholder: "e.g. PRE-" });
    const suffixInput = el("input", { class: "form-input id-suffix-input", type: "text", value: cur.suffix, placeholder: "e.g. -APP" });
    const previewEl = el("div", { class: "form-hint id-preview" });
    const errorEl = el("div", { class: "form-warning", role: "alert" });
    const drawPreview = () => {
      previewEl.textContent = `Preview: ${idPreview({ prefix: prefixInput.value, suffix: suffixInput.value })}`;
    };
    prefixInput.addEventListener("input", drawPreview);
    suffixInput.addEventListener("input", drawPreview);
    const submit = async () => {
      errorEl.textContent = "";
      const cfg = { ...(columnDef?.config || {}), prop_type: "id", id: { prefix: prefixInput.value, suffix: suffixInput.value } };
      let r;
      if (!columnDef) {
        const key0 = columnKeyFor(label || "ID", existingKeys);
        const payload = (k: any) => ({ tableId, key: k, label: label || "ID", field_type: "scalar", config: cfg });
        r = await apiTableRequest("add_column", payload(key0));
        if (!r.ok && /already exists/.test(String(r.error || ""))) {
          r = await apiTableRequest("add_column", payload(columnKeyFor(label || "ID", [...existingKeys, key0, `${key0}_2`])));
        }
      } else {
        r = await api.request("update_column", { columnId: columnDef.id, field_type: "scalar", config: cfg });
      }
      if (!r || !r.ok) { errorEl.textContent = (r && r.error) || "request failed"; return; }
      close();
      if (onDone) await onDone(r.result);
    };
    overlay.append(el("div", { class: "confirm-dialog id-options-dialog" },
      el("h3", {}, columnDef ? `ID options — ${columnDef.label || columnDef.key}` : `ID — ${label || "ID"}`),
      el("p", { class: "form-hint" }, "IDs are generated automatically when a page is created in this database and cannot be edited manually. Add a prefix and/or suffix around the generated ID."),
      el("label", { class: "form-label" }, el("span", {}, "Prefix"), prefixInput),
      el("label", { class: "form-label" }, el("span", {}, "Suffix"), suffixInput),
      previewEl,
      el("div", { class: "form-hint" }, "Example: prefix PRE- and suffix -APP produces PRE-{ID}-APP."),
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", onclick: () => void submit() }, columnDef ? "Save" : "Create ID property"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
    document.body.append(overlay);
    drawPreview();
    prefixInput.focus();
  }

  function openIdOptionsDialog(def: any, tableId: any) {
    return openIdSetupDialog({
      tableId,
      columnDef: def,
      label: def.label || def.key,
      onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); },
    });
  }

  function openDateOptionsDialog(def: any, tableId: any) {
    const cur = dateConfigForColumn(def);
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const formatSel = el("select", { class: "form-input" }, ...DATE_FORMATS.map((f: any) => el("option", { value: f.id, selected: cur.format === f.id }, f.label)));
    const defaultSel = el("select", { class: "form-input" }, ...[["none", "None"], ["static", "Static date"], ["dynamic", "Dynamic (relative to today)"]].map(([v, l]: any) => el("option", { value: v, selected: cur.default === v }, l)));
    // parse the stored static value for the format's inputs
    const st: any = (() => {
      const v = cur.value || "";
      if (cur.format === "range") { const [a, b] = v.split("/"); return { a: a || "", b: b || "" }; }
      if (cur.format === "datetime") return { a: dateValueForInput(v, "datetime") };
      return { a: dateValueForInput(v, "date") };
    })();
    const staticHost = el("div", { class: "date-static-host" });
    const dynSel = el("select", { class: "form-input" }, ...DATE_DYNAMICS.map((d: any) => el("option", { value: d.id, selected: cur.dynamic === d.id }, d.label)));
    // Display style: human readable / ISO / custom pattern (+ live preview).
    const displaySel = el("select", { class: "form-input" }, ...DATE_DISPLAYS.map((d: any) => el("option", { value: d.id, selected: cur.display === d.id }, d.label)));
    const patternInput = el("input", { class: "form-input", type: "text", spellcheck: "false", placeholder: DEFAULT_DATE_PATTERN, value: cur.pattern || DEFAULT_DATE_PATTERN });
    // Static default inputs follow the custom pattern too, so the default is
    // typed in the same order as the values are displayed.
    const staticInputs: any[] = [];
    let staticPat = "";
    const drawStatic = () => {
      staticHost.replaceChildren();
      staticInputs.length = 0;
      const fmt = formatSel.value;
      const patCfg = { format: fmt === "range" ? "date" : fmt, display: displaySel.value, pattern: patternInput.value.trim() };
      const usePattern = dateInputFollowsPattern(patCfg);
      staticPat = usePattern ? dateInputPattern(patCfg) : "";
      const makeInput = (key: any) => {
        if (usePattern) {
          const p = patternDateInput(st[key] || "", patCfg);
          // Keep the raw (possibly partial) text when the pattern changes, so
          // re-rendering the inputs does not wipe what the user is typing;
          // it is only parsed when saving.
          p.inp.value = st[key] || "";
          p.inp.addEventListener("input", () => { st[key] = p.inp.value; });
          staticInputs.push({ key, pat: p });
          return p.inp;
        }
        const inp = el("input", { class: "form-input", type: fmt === "datetime" ? "datetime-local" : "date", value: st[key] || "" });
        staticInputs.push({ key, inp });
        return inp;
      };
      const label = (key: any, text: any) => el("label", { class: "form-label" }, text, makeInput(key));
      if (fmt === "range") {
        staticHost.append(label("a", "Start"), label("b", "End"));
      } else {
        staticHost.append(label("a", fmt === "datetime" ? "Date & time" : "Date"));
      }
      if (usePattern) {
        const hint = el("div", { class: "form-hint" }, "Type the default in this order: ", el("code", {}, staticPat));
        staticHost.append(hint);
      }
      for (const item of staticInputs) if (item.pat) staticHost.append(item.pat.msg);
    };
    const dynHost = el("label", { class: "form-label" }, "Relative to today", dynSel);
    const displayHost = el("label", { class: "form-label" }, "Date display", displaySel);
    const patternHost = el("label", { class: "form-label date-pattern-host" }, "Pattern", patternInput,
      el("div", { class: "form-hint" }, "Tokens: YYYY YY MMMM MMM MM M DD D HH mm ss — e.g. YYYY-MM-DD HH:mm:ss or DD/MM/YYYY"));
    const recurrenceEnabled = el("input", { class: "date-recurrence-enabled", type: "checkbox", checked: cur.recurrence ? "checked" : null });
    const recurrenceEvery = el("input", {
      class: "form-input date-recurrence-every", type: "number", min: "1", max: "9999", step: "1",
      value: String(cur.recurrence ? cur.recurrence.every : 1), "aria-label": "Repeat interval",
    });
    const recurrenceUnit = el("select", { class: "form-input date-recurrence-unit", "aria-label": "Repeat unit" },
      ...RECURRENCE_UNITS.map((u: any) => el("option", { value: u.id, selected: (cur.recurrence ? cur.recurrence.unit : "year") === u.id }, u.label.charAt(0).toUpperCase() + u.label.slice(1))));
    const recurrenceSummaryEl = el("span", { class: "date-recurrence-summary" });
    const recurrenceRow = el("span", { class: "date-recurrence-row" },
      el("span", { class: "date-recurrence-every-label" }, "Every"), recurrenceEvery, recurrenceUnit, recurrenceSummaryEl);
    const recurrenceHost = el("div", { class: "form-label date-recurrence-host" },
      el("label", { class: "settings-check date-recurrence-toggle" }, recurrenceEnabled, el("span", {}, "Recurring")),
      recurrenceRow,
      el("div", { class: "form-hint" }, "Repeats in the calendar view from the stored date onward — handy for birthdays or regular events. Stored dates and other views stay unchanged."),
    );
    const previewEl = el("div", { class: "date-display-preview" });
    const sample = (fmt: any) => fmt === "range" ? "2026-12-19/2026-12-23" : fmt === "datetime" ? "2026-12-19T14:30" : "2026-12-19";
    const drawPreview = () => {
      const fmt = formatSel.value;
      previewEl.textContent = `Preview: ${formatValuePreview(sample(fmt), { format: fmt, display: displaySel.value, pattern: patternInput.value })}`;
    };
    const formatValuePreview = (v: any, c: any) => formatDateValue(v, c);
    const drawDisplay = () => {
      patternHost.style.display = displaySel.value === "pattern" ? "" : "none";
      drawRecurrence();
      drawPreview();
    };
    const drawRecurrence = () => {
      const on = recurrenceEnabled.checked;
      recurrenceHost.classList.toggle("off", !on);
      recurrenceEvery.disabled = !on;
      recurrenceUnit.disabled = !on;
      const n = Math.max(1, Math.min(9999, Math.trunc(Number(recurrenceEvery.value)) || 1));
      const summary = recurrenceSummary({ every: n, unit: recurrenceUnit.value });
      recurrenceSummaryEl.textContent = on ? `(${summary})` : "";
    };
    const drawDefault = () => {
      const d = defaultSel.value;
      drawStatic();
      staticHost.style.display = d === "static" ? "" : "none";
      dynHost.style.display = d === "dynamic" ? "" : "none";
      drawDisplay();
    };
    formatSel.addEventListener("change", () => { st.a = ""; st.b = ""; drawDefault(); });
    defaultSel.addEventListener("change", drawDefault);
    displaySel.addEventListener("change", () => { drawDisplay(); drawStatic(); });
    patternInput.addEventListener("input", () => { drawPreview(); drawStatic(); });
    recurrenceEnabled.addEventListener("change", drawRecurrence);
    recurrenceEvery.addEventListener("input", drawRecurrence);
    recurrenceUnit.addEventListener("change", drawRecurrence);
    // Re-read the static inputs into st before saving (parsing pattern text).
    // Returns false when typed pattern text is not a valid date.
    const readStatic = () => {
      const fmt = formatSel.value;
      const out: any = {};
      let ok = true;
      for (const item of staticInputs) {
        if (item.pat) {
          const raw = item.pat.inp.value.trim();
          const parsed = raw ? parseDateWithPattern(raw, { format: fmt === "range" ? "date" : fmt, display: "pattern", pattern: patternInput.value.trim() }) : "";
          if (raw && !parsed) { item.pat.msg.textContent = `Enter a date as ${item.pat.pat}`; ok = false; }
          out[item.key] = parsed;
        } else out[item.key] = item.inp.value || "";
      }
      if (fmt === "range") { st.a = out.a || ""; st.b = out.b || ""; } else { st.a = out.a || ""; st.b = ""; }
      return ok;
    };
    drawDefault();
    const submit = async () => {
      for (const item of staticInputs) if (item.pat) item.pat.msg.textContent = "";
      if (defaultSel.value === "static" && !readStatic()) return;
      readStatic();
      const fmt = formatSel.value, d = defaultSel.value;
      const dateCfg: any = { format: fmt, default: d, display: displaySel.value };
      if (recurrenceEnabled.checked) {
        const every = Math.trunc(Number(recurrenceEvery.value));
        if (!(Number.isFinite(every) && every >= 1 && every <= 9999)) { showToast("Repeat interval must be between 1 and 9999"); return; }
        dateCfg.recurrence = { every, unit: recurrenceUnit.value };
      }
      if (displaySel.value === "pattern") {
        const pat = patternInput.value.trim();
        if (!pat) { showToast("Enter a date pattern"); return; }
        dateCfg.pattern = pat;
      }
      if (d === "static") {
        dateCfg.value = fmt === "range" ? `${st.a}/${st.b}` : st.a;
        if (!(fmt === "range" ? (st.a && st.b) : st.a)) {
          showToast(displaySel.value === "pattern" ? "Enter a valid static date in the pattern order" : "Pick a static date first");
          return;
        }
      } else if (d === "dynamic") dateCfg.dynamic = dynSel.value;
      const cfg = { ...(def.config || {}), date: dateCfg };
      const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
      if (!res) return;
      close();
      await reloadTable(tableId);
    };
    overlay.append(el("div", { class: "confirm-dialog date-options-dialog" },
      el("h3", {}, `Date options — ${def.label || def.key}`),
      el("label", { class: "form-label" }, "Format", formatSel),
      displayHost, patternHost, previewEl, recurrenceHost,
      el("label", { class: "form-label" }, "Default value", defaultSel),
      staticHost, dynHost,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: submit }, "Save"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
  }

  /** Compact display of a stored place value: pin + label (or coordinates). */
  function placeChip(value: any) {
    const p = parsePlace(value);
    const text = p ? (p.label || formatCoords(p)) : "";
    return el("span", { class: "place-chip" },
      el("span", { class: "mi place-pin", "aria-hidden": "true" }, "location_on"),
      el("span", { class: "place-text" }, text),
    );
  }

  /**
   * Keyless map picker overlay (OpenStreetMap raster tiles + Nominatim search,
   * no API key): pan/zoom a slippy map, click to drop a pin, search an address
   * or POI, or type coordinates (decimal / directional / DMS). Calls
   * `onPick(storedString | null)`.
   */
  function openPlacePicker(initialValue: any, onPick: any) {
    document.querySelector(".place-overlay")?.remove();
    const start = parsePlace(initialValue);
    const overlay = el("div", { class: "confirm-overlay place-overlay" });
    const close = () => { window.removeEventListener("resize", onResize); overlay.remove(); };
    let center = start ? { lat: start.lat, lng: start.lng } : { lat: 55.6761, lng: 12.5683 };
    let zoom = start ? 15 : 12;
    let marker = start ? { ...start } : null;
    let searchSeq = 0;

    const map = el("div", { class: "place-map" });
    const tilesEl = el("div", { class: "place-tiles" });
    const markerEl = el("div", { class: "place-marker mi", title: "Selected place" }, "location_on");
    map.append(tilesEl, markerEl);

    const searchInput = el("input", { class: "form-input place-search-input", type: "text", placeholder: "Search an address or place…", spellcheck: "false" });
    const resultsEl = el("div", { class: "place-results" });
    const coordsInput = el("input", { class: "form-input place-coords-input", type: "text", placeholder: "Coordinates, e.g. 55.6761, 12.5683", spellcheck: "false" });
    const labelInput = el("input", { class: "form-input place-label-input", type: "text", placeholder: "Label (optional)", value: start?.label || "" });
    const warn = el("div", { class: "form-warning", role: "alert" });

    const mapSize = () => ({ w: map.clientWidth || 720, h: map.clientHeight || 380 });

    const draw = () => {
      const { w, h } = mapSize();
      const view = tileView(center.lat, center.lng, zoom, w, h);
      tilesEl.replaceChildren(...view.tiles.map((t: any) => el("img", {
        class: "place-tile", src: tileUrl(t.x, t.y, t.z), alt: "", draggable: "false",
        style: `left:${Math.round(t.left)}px; top:${Math.round(t.top)}px`,
        onerror: () => { t.__el?.classList.add("broken"); },
      })));
      if (marker) {
        const mp = worldPixel(marker.lat, marker.lng, zoom);
        const cp = worldPixel(center.lat, center.lng, zoom);
        const x = w / 2 + (mp.x - cp.x), y = h / 2 + (mp.y - cp.y);
        markerEl.style.display = "";
        markerEl.style.left = `${Math.round(x)}px`;
        markerEl.style.top = `${Math.round(y)}px`;
      } else {
        markerEl.style.display = "none";
      }
      if (marker) coordsInput.value = formatCoords(marker);
      syncWarn();
    };
    const syncWarn = () => {
      if (!marker) { warn.textContent = "Click the map, search, or enter coordinates to pick a place."; return; }
      warn.textContent = "";
    };

    // --- Pan / zoom / click-to-pick on the map ---
    let drag: any = null;
    map.addEventListener("mousedown", (e: any) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, cx: worldPixel(center.lat, center.lng, zoom).x, cy: worldPixel(center.lat, center.lng, zoom).y, moved: false };
      e.preventDefault();
    });
    const onMove = (e: any) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      map.classList.add("dragging");
      const p = latLngFromWorldPixel(drag.cx - dx, drag.cy - dy, zoom);
      center = { lat: clampLat(p.lat), lng: clampLng(p.lng) };
      draw();
    };
    const onUp = (e: any) => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (!drag) return;
      const wasDrag = drag.moved;
      drag = null;
      map.classList.remove("dragging");
      if (wasDrag) return;
      // Click: drop the pin at the clicked point.
      const r = map.getBoundingClientRect();
      const { w, h } = mapSize();
      const cp = worldPixel(center.lat, center.lng, zoom);
      const p = latLngFromWorldPixel(cp.x + (e.clientX - r.left - w / 2), cp.y + (e.clientY - r.top - h / 2), zoom);
      setMarker({ lat: clampLat(p.lat), lng: clampLng(p.lng), label: "" }, true);
    };
    map.addEventListener("mousedown", () => {
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    map.addEventListener("wheel", (e: any) => {
      e.preventDefault();
      const nz = Math.max(2, Math.min(19, zoom + (e.deltaY < 0 ? 1 : -1)));
      if (nz === zoom) return;
      zoom = nz;
      draw();
    }, { passive: false });

    const setMarker = (p: any, reverse = false) => {
      marker = p;
      if (p) { center = { lat: p.lat, lng: p.lng }; labelInput.value = p.label || ""; }
      draw();
      if (reverse && p && !p.label && typeof api.placeReverse === "function") {
        const seq = ++searchSeq;
        api.placeReverse(p.lat, p.lng).then((r: any) => {
          if (seq !== searchSeq || !marker) return;
          if (r && r.ok && r.name) { const m: any = { ...(marker as any), label: r.name }; marker = m; labelInput.value = r.name; draw(); }
          else if (r && r.ok && r.display) { const m: any = { ...(marker as any), label: String(r.display).split(",")[0]?.trim() || "" }; marker = m; labelInput.value = m.label; draw(); }
        }).catch(() => {});
      }
    };

    // Zoom buttons
    const zoomBtn = (glyph: any, delta: any, title: any) => el("button", { class: "place-zoom-btn mi", title, onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); zoom = Math.max(2, Math.min(19, zoom + delta)); draw(); } }, glyph);
    map.append(el("div", { class: "place-zoom" }, zoomBtn("add", 1, "Zoom in"), zoomBtn("remove", -1, "Zoom out")));
    map.append(el("div", { class: "place-attrib" }, "© OpenStreetMap contributors"));

    // --- Search (Nominatim via main process) ---
    const doSearch = async () => {
      const q = searchInput.value.trim();
      if (!q) { resultsEl.replaceChildren(); return; }
      if (typeof api.placeSearch !== "function") { showToast("Place search unavailable"); return; }
      resultsEl.replaceChildren(el("div", { class: "place-result muted" }, "Searching…"));
      const r = await api.placeSearch(q);
      resultsEl.replaceChildren();
      if (!r || !r.ok) { resultsEl.append(el("div", { class: "place-result muted" }, `Search failed: ${r?.error || "network error"}`)); return; }
      if (!r.results.length) { resultsEl.append(el("div", { class: "place-result muted" }, "No results")); return; }
      for (const it of r.results) {
        resultsEl.append(el("button", {
          class: "place-result",
          onmousedown: (e: any) => {
            e.preventDefault(); e.stopPropagation();
            resultsEl.replaceChildren();
            zoom = Math.max(zoom, 15);
            setMarker({ lat: it.lat, lng: it.lng, label: it.short || it.name });
          },
        }, el("span", { class: "mi" }, "location_on"), el("span", {}, it.name)));
      }
    };
    searchInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); doSearch(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
    searchInput.addEventListener("input", () => {
      clearTimeout(searchInput.__t);
      searchInput.__t = setTimeout(doSearch, 450);
    });

    // --- Coordinates input ---
    coordsInput.addEventListener("change", () => {
      const p = parseCoords(coordsInput.value);
      if (!p) { coordsInput.classList.add("invalid"); warn.textContent = "Enter coordinates as lat, lng (e.g. 55.6761, 12.5683)."; return; }
      coordsInput.classList.remove("invalid");
      setMarker({ lat: p.lat, lng: p.lng, label: labelInput.value.trim() });
    });
    coordsInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); coordsInput.dispatchEvent(new Event("change")); } });

    const apply = () => {
      if (!marker) { warn.textContent = "Click the map, search, or enter coordinates first."; return; }
      const p = parsePlace(coordsInput.value) || marker;
      const val = formatPlace({ lat: marker.lat, lng: marker.lng, label: labelInput.value.trim() || marker.label || "" });
      close();
      onPick(val || "");
    };
    const dialog = el("div", { class: "confirm-dialog place-dialog" },
      el("h3", {}, "Place"),
      el("div", { class: "place-search-row" }, searchInput, el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); doSearch(); } }, "Search")),
      resultsEl,
      map,
      el("div", { class: "place-fields" },
        el("label", { class: "place-field" }, el("span", { class: "form-label" }, "Coordinates"), coordsInput),
        el("label", { class: "place-field" }, el("span", { class: "form-label" }, "Label"), labelInput),
      ),
      warn,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); close(); onPick(""); } }, "Clear"),
        el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); close(); } }, "Cancel"),
        el("button", { class: "small-btn primary", onmousedown: (e: any) => { e.preventDefault(); apply(); } }, "Use this place"),
      ),
    );
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    requestAnimationFrame(() => { draw(); searchInput.focus(); });
  }

  /** Open the relation picker for a row-page relation property. */
  function openRowRelationPicker(anchor: any, pageId: any, entry: any) {
    const name = entry.name;
    const ids = Array.isArray(entry.value) ? entry.value.map(String) : (entry.value == null || entry.value === "" ? [] : [String(entry.value)]);
    const titles = Array.isArray(entry.titles) ? entry.titles.map(String) : ids.slice();
    const rel = relationConfig({ field_type: "edge_ref", config: entry.config || {} }) || { target_table: null, cardinality: "many", paired_column: null };
    const knownTables = state.elements.filter((e: any) => e.kind === "database").map((e: any) => e.id);
    const targetTable = rel.target_table && knownTables.includes(rel.target_table) ? rel.target_table : null;
    const cardinality = targetTable ? rel.cardinality : "many";
    const setIds = async (next: any) => {
      const v = relationSetValue(ids, next, cardinality);
      await savePageProperties(pageId, { [name]: v.length ? v : null });
    };
    const liveIds = async () => {
      const rid = state.selection.data && state.selection.data.row ? state.selection.data.row.row_id : null;
      if (!rid) return ids.slice();
      return (await liveSetMembers(rid, name)).map(String);
    };
    openRefPicker(anchor, {
      tableId: targetTable,
      cardinality,
      displayProperties: rel.display_properties || [],
      filter: rel.filter || null,
      selected: ids.map((id: any, i: any) => ({ id, title: titles[i] ?? id })),
      onAdd: async (targetId: any) => {
        const now = await liveIds();
        const next = cardinality === "one" ? [targetId] : [...new Set([...now, targetId])];
        await setIds(next);
      },
      onRemove: async (targetId: any) => {
        const now = await liveIds();
        await setIds(now.filter((id: any) => id !== targetId));
      },
    });
  }

  /** Linked-record cards page property mode for relations and formula $row refs. */
  function linkedRecordsNode(entry: any, pageId: any, opts: any = {}) {
    const ro = !!opts.ro;
    let items = [];
    let rel = null;
    let targetTable = null;
    if (entry.type === "relation") {
      const ids = Array.isArray(entry.value) ? entry.value.map(String) : (entry.value == null || entry.value === "" ? [] : [String(entry.value)]);
      const titles = Array.isArray(entry.titles) ? entry.titles.map(String) : ids.slice();
      rel = relationConfig({ field_type: "edge_ref", config: entry.config || {} }) || { target_table: null, cardinality: "many", paired_column: null };
      const knownTables = state.elements.filter((e: any) => e.kind === "database").map((e: any) => e.id);
      targetTable = rel.target_table && knownTables.includes(rel.target_table) ? rel.target_table : null;
      const cardinality = targetTable ? rel.cardinality : "many";
      const shownIds = cardinality === "one" ? ids.slice(0, 1) : ids;
      items = shownIds.map((id: any, i: any) => {
        const title = titles[i] ?? id;
        const missing = /^ROW-|^DOC-/.test(id) && title === id;
        return { id, title: missing ? "Missing record" : title, missing, open: () => { void openRefTarget(id); } };
      });
    } else if (entry.type === "formula") {
      const rawItems = formulaValueItems(entry.value);
      const refs = rawItems.filter((it: any) => it.kind === "ref").map((it: any) => it.ref);
      if (!refs.length && !formulaHasRowRef(entry.value)) return null;
      items = refs.map((ref: any) => {
        const title = ref.title || ref.id;
        const missing = /^ROW-|^DOC-/.test(ref.id) && title === ref.id;
        const tableName = state.elements.find((e: any) => e.id === ref.table_id && e.kind === "database")?.title || "";
        return {
          id: ref.id, title: missing ? "Missing record" : title, missing,
          kindLabel: tableName || null,
          open: () => { void openRefTarget(ref.id, { kind: "row" }); },
        };
      });
    } else {
      return null;
    }
    const host = el("div", { class: "prop-linked-records" });
    const drawCards = (list: any) => {
      if (!list.length) {
        host.replaceChildren(el("span", { class: "prop-placeholder prop-linked-empty" }, "No linked records"));
        return;
      }
      host.replaceChildren(...list.map((item: any) => el("button", {
        class: `prop-linked-card${item.missing ? " missing" : ""}`,
        type: "button",
        title: item.missing ? "Missing linked record" : `Open ${item.title}`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); item.open?.(); },
      },
        el("span", { class: "prop-linked-card-icon mi", "aria-hidden": "true" }, item.missing ? "link_off" : "description"),
        el("span", { class: "prop-linked-card-body" },
          el("span", { class: "prop-linked-card-title" }, item.title || "Untitled"),
          item.subtitle ? el("span", { class: "prop-linked-card-sub" }, item.subtitle) : null,
          item.kindLabel ? el("span", { class: "prop-linked-kind" }, item.kindLabel) : null,
        ),
      )));
    };
    drawCards(items);
    if (entry.type === "relation" && targetTable && items.length) {
      const displayProps = rel && Array.isArray(rel.display_properties) ? rel.display_properties : [];
      if (displayProps.length) {
        loadRelationTarget(targetTable).then((target: any) => {
          if (!target || !host.isConnected) return;
          const map = relationExtras(target.defs, target.rows, displayProps, items.map((i: any) => i.id));
          drawCards(items.map((item: any) => {
            const ex = map[item.id] || [];
            const subtitle = ex.slice(0, 3).map((x: any) => `${x.label}: ${x.text}`).join(" · ");
            return { ...item, subtitle: subtitle || null };
          }));
        }).catch(() => {});
      }
    }
    if (entry.type === "relation" && !ro && targetTable) {
      const wrap = el("div", { class: "prop-linked-records-wrap" }, host,
        el("button", {
          class: "prop-linked-edit mi", type: "button", title: "Edit references", "aria-label": "Edit references",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openRowRelationPicker(e.currentTarget, pageId, entry); },
        }, "edit"));
      return wrap;
    }
    return host;
  }

  function propertyValueElement(entry: any, pageId: any, props: any, ro: any, ctx: any = {}) {
    const { name, type, value } = entry;
    const colorMap = optionColorMap(entry.config && Array.isArray(entry.config.options) ? entry.config.options : []);
    const commit = async (next: any) => {
      if (ro) return;
      await savePageProperties(pageId, { [name]: next });
    };
    const openSelect = (anchor: any, isStatus: any, multi: any) => openSelectPopover(anchor, pageId, entry, props, isStatus, multi, ctx);
    const commitName = name;
    if (type === "button") {
      const bcfg = normalizeButtonConfig((entry.config && typeof entry.config === "object" ? entry.config.button : null) || defaultButtonConfig({ label: entry.label || entry.name || "Button" }));
      const bctx = currentButtonContext({
        pageId, tableId: (ctx && ctx.tableId) || null, ro: !!ro || currentReadonly(),
        source: "property", entryName: entry.name, templateMode: !!(ctx && ctx.templateMode),
        _button: { label: bcfg.label, property: entry.name },
      });
      return renderButtonControl(bcfg, bctx, { ro: !!ro || currentReadonly(), source: "property", title: `Run ${entry.label || entry.name}` });
    }
    if (type === "checkbox") {
      const box = el("button", {
        class: `prop-check${value === true ? " checked" : ""}`, title: value ? "Checked" : "Unchecked",
        disabled: ro ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!ro) commit(ctx.templateMode ? (value === true ? null : true) : value !== true); },
      }, value === true ? "✓" : "");
      return box;
    }
    if (type === "select") {
      const shown = value == null || value === "" ? null : String(value);
      return el("button", {
        class: "prop-select", disabled: ro ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (ro) return; openSelect(e.currentTarget, false, false); },
      }, shown ? propertyPill(shown, colorMap[shown]) : el("span", { class: "prop-placeholder" }, "Empty"));
    }
    if (type === "multi_select") {
      const vals = Array.isArray(value) ? value : (value ? [String(value)] : []);
      return el("div", { class: "prop-multi", onmousedown: (e: any) => { if (ro) return; if (e.target.closest?.(".prop-pill-x")) return; e.preventDefault(); e.stopPropagation(); openSelect(e.currentTarget, false, true); } },
        ...vals.map((v: any) => propertyPill(v, colorMap[v])),
        vals.length ? null : el("span", { class: "prop-placeholder" }, "Empty"),
      );
    }
    if (type === "formula") {
      return el("span", { class: "formula-text", title: (entry.config && entry.config.formula && entry.config.formula.expr) || "" }, formulaValueNode(value, { config: entry.config || {} }));
    }
    if (type === "rollup") {
      // Computed read-only value (list inline or one line per value).
      const rcfg = rollupConfig({ field_type: "rollup", config: entry.config || {} }) || { display: "inline", aggregate: "list" };
      const f = formatRollupValue(value, rcfg);
      if (f.lines.length === 0) return el("span", { class: "prop-placeholder prop-rollup" }, "Empty");
      if (rcfg.display === "lines" && rcfg.aggregate === "list") {
        return el("div", { class: "rollup-lines prop-rollup" }, ...f.lines.map((line: any) => el("div", { class: "rollup-line" }, line)));
      }
      const numNode = rollupNumericDisplayNode(value, { field_type: "rollup", config: entry.config || {} });
      return numNode ? el("span", { class: "rollup-text prop-rollup num-rollup" }, numNode) : el("span", { class: "rollup-text prop-rollup" }, f.text);
    }
    if (type === "relation") {
      // Relation property on a row page: chips show resolved titles (titles
      // from the core, raw id fallback); the picker is limited to the relation's
      // target database; edits write the id array through set_row_property.
      const ids = Array.isArray(value) ? value.map(String) : (value == null || value === "" ? [] : [String(value)]);
      const titles = Array.isArray(entry.titles) ? entry.titles.map(String) : ids.slice();
      const rel = relationConfig({ field_type: "edge_ref", config: entry.config || {} }) || { target_table: null, cardinality: "many", paired_column: null };
      const knownTables = state.elements.filter((e: any) => e.kind === "database").map((e: any) => e.id);
      const targetTable = rel.target_table && knownTables.includes(rel.target_table) ? rel.target_table : null;
      const cardinality = targetTable ? rel.cardinality : "many";
      const shownCount = cardinality === "one" ? 1 : ids.length;
      const setIds = async (next: any) => {
        const v = relationSetValue(ids, next, cardinality);
        await savePageProperties(pageId, { [name]: v.length ? v : null });
      };
      const openPicker = () => {
        // Row-mode values come from the row's cell (entry.value / entry.titles),
        // not the page frontmatter; re-read the live ids after each add/remove.
        const rowIdOf = () => (state.selection.data && state.selection.data.row ? state.selection.data.row.row_id : null);
        const liveIds = async () => {
          const rid = rowIdOf();
          if (!rid) return ids.slice();
          return (await liveSetMembers(rid, name)).map(String);
        };
        openRefPicker(chipsHost, {
          tableId: targetTable,
          cardinality,
          displayProperties: rel.display_properties || [],
          filter: rel.filter || null,
          selected: ids.map((id: any, i: any) => ({ id, title: titles[i] ?? id })),
          onAdd: async (targetId: any) => {
            const now = await liveIds();
            const next = cardinality === "one" ? [targetId] : [...new Set([...now, targetId])];
            await setIds(next);
          },
          onRemove: async (targetId: any) => {
            const now = await liveIds();
            await setIds(now.filter((id: any) => id !== targetId));
          },
        });
      };
      const chipsHost = el("div", { class: "prop-multi prop-relation" });
      const extrasHost = el("div", { class: "prop-relation-extras" });
      const drawChips = () => {
        const nodes = ids.slice(0, shownCount).map((id: any, i: any) => el("span", {
          class: `chip chip-link${/^ROW-|^DOC-/.test(id) && titles[i] === id ? " missing" : ""}`,
          title: "Open reference",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openRefTarget(id); },
        }, titles[i] ?? id));
        nodes.push(...(ids.length ? [] : [el("span", { class: "prop-placeholder prop-relation-empty", title: "Edit references", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!ro) openPicker(); } }, "Empty")]));
        chipsHost.replaceChildren(...nodes);
      };
      drawChips();
      // The relation's "Show in picker" properties also show here, under the
      // chips: one muted line per linked row with its extra values.
      const displayProps = rel.display_properties || [];
      if (displayProps.length && targetTable && ids.length) {
        const shownIds = ids.slice(0, shownCount);
        loadRelationTarget(targetTable).then((target: any) => {
          if (!target || !extrasHost.isConnected) return;
          const map = relationExtras(target.defs, target.rows, displayProps, shownIds);
          extrasHost.replaceChildren(...shownIds.flatMap((id: any, i: any) => {
            const ex = map[id] || [];
            if (!ex.length) return [];
            return [el("div", { class: "prop-relation-extra" },
              shownCount > 1 ? el("span", { class: "prop-relation-extra-title" }, titles[i] ?? id) : null,
              ...ex.flatMap((x: any, j: any) => [shownCount > 1 ? " · " : (j ? " · " : ""), el("b", {}, x.label), ": ", x.text]),
            )];
          }));
        }).catch(() => {});
      }
      // Chips are links to the referenced page/row page; the pencil button edits
      // the relation (picker with the current selection on top + remove).
      const head = el("div", { class: "prop-relation-head" }, chipsHost,
        ro ? null : el("button", { class: "prop-relation-edit mi", type: "button", title: "Edit references", "aria-label": "Edit references", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openPicker(); } }, "edit"));
      return el("div", { class: "prop-relation-wrap" }, head, extrasHost);
    }
    if (type === "date") {
      if (ctx.templateMode) {
        const shown = value == null ? "" : String(value);
        const inp = el("input", { class: "prop-input", type: "text", placeholder: "e.g. @date.today or 2026-12-31", value: shown, disabled: ro ? "" : null });
        const submit = async () => {
          if (ro) return;
          const v = inp.value.trim();
          if (v === shown) return;
          await commit(v || null);
        };
        inp.addEventListener("blur", submit);
        inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.preventDefault(); inp.value = shown; inp.blur(); } });
        return inp;
      }
      const dcfg = normalizeDateConfig(entry.config && entry.config.date);
      return dateEditorControl(value, dcfg, ro, (v: any) => { if (!ro) commit(v); });
    }
    if (type === "number") {
      // Display formatted value (prefix/suffix, %, bar, donut, conditional color);
      // click to edit the raw number.
      const host = el("span", { class: "prop-number-host" });
      const fmt = entry.config && entry.config.number;
      const showView = () => {
        host.replaceChildren(el("button", {
          class: "prop-number-view", type: "button", disabled: ro ? "" : null, title: ro ? "" : "Edit number",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!ro) showEditor(); },
        }, value == null ? el("span", { class: "prop-placeholder" }, "Empty") : numberDisplayNode(value, fmt)));
      };
      const showEditor = () => {
        const inp = el("input", { class: "prop-input prop-number", type: "text", inputmode: "decimal", placeholder: "Empty", value: value == null ? "" : String(value) });
        const submit = async () => {
          const res = parsePropertyValue("number", inp.value);
          if (!res.ok) { inp.classList.add("invalid"); inp.title = res.error || ""; return; }
          inp.classList.remove("invalid");
          const cur = props[name];
          if ((cur ?? null) === res.value) { showView(); return; }
          await commit(res.value);
        };
        inp.addEventListener("blur", submit);
        inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.preventDefault(); inp.value = value == null ? "" : String(value); showView(); } });
        host.replaceChildren(inp);
        inp.focus(); inp.select?.();
      };
      showView();
      return host;
    }
    if (type === "long_text") {
      const shape = ctx.rowMode && entry.longShape ? entry.longShape : longShapeOf(props.prop_meta, name);
      const text = value == null ? "" : String(value);
      const preview = shape === "oneline" ? text.split("\n")[0] : text;
      return el("button", {
        class: `prop-long prop-long-${shape}`, disabled: ro ? "" : null,
        title: `Long text — displayed as ${shape === "oneline" ? "one-liner" : shape}. Click to edit.`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (ro) return; openLongTextPopover(e.currentTarget, pageId, entry, props, ctx); },
      }, shape === "bullets" ? (text.split(/\r?\n/).filter(Boolean).map((l: any) => el("div", { class: "prop-long-bullet" }, "• ", l))) : (preview || el("span", { class: "prop-placeholder" }, "Empty")));
    }
    if (type === "place") {
      const shown = value == null ? "" : String(value);
      if (ro) return shown ? placeChip(shown) : el("span", { class: "prop-placeholder" }, "Empty");
      return el("button", { class: "place-btn", title: "Pick a place on the map", onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        openPlacePicker(shown, (v: any) => { if (v !== shown) commit(v === "" ? null : v); });
      } }, shown ? placeChip(shown) : el("span", { class: "prop-placeholder" }, "Empty"));
    }
    if (type === "url" || type === "email" || type === "phone") {
      const { href, text } = propertyLinkHref(type, value);
      const open = (e: any) => {
        e.preventDefault(); e.stopPropagation();
        if (href && typeof api.openExternal === "function") api.openExternal(href);
      };
      const menu = (e: any) => { e.preventDefault(); e.stopPropagation(); openPropertyMenu(e.clientX, e.clientY, pageId, entry, props); };
      const label = el(href ? "a" : "span", {
        class: `prop-link prop-link-${type}`, href: href || null,
        title: href ? (type === "url" ? `Open ${text}` : type === "email" ? `Email ${text}` : `Call ${text}`) : null,
        onmousedown: open, oncontextmenu: menu,
      }, text);
      // Editable via a small popover (keeps the link clickable in the row).
      return el("div", { class: "prop-link-wrap" },
        href ? label : el("span", { class: "prop-placeholder" }, "Empty"),
        ro ? null : el("button", { class: "prop-edit-btn", title: "Edit", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openTextPopover(e.currentTarget, pageId, entry, props); } }, "✎"),
      );
    }
    // files/created_*/last_edited_*/button/id/text/anything else: inline text
    if (type === "created_time" || type === "created_by" || type === "last_edited_time" || type === "last_edited_by" || type === "id") {
      return el("span", { class: `prop-readonly${type === "id" ? " prop-id" : ""}`, title: type === "id" ? "Generated ID — read-only" : null }, value ? String(value) : "—");
    }
    const shown = value == null ? "" : Array.isArray(value) ? value.join(", ") : String(value);
    const inp = el("input", { class: "prop-input", type: "text", placeholder: "Empty", value: shown, disabled: ro ? "" : null });
    const submit = async () => {
      const res = parsePropertyValue(type, inp.value);
      if (!res.ok) { inp.classList.add("invalid"); inp.title = res.error || ""; return; }
      inp.classList.remove("invalid");
      if (JSON.stringify(res.value) === JSON.stringify(props[name] ?? "")) return;
      await commit(res.value);
    };
    inp.addEventListener("blur", submit);
    inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { inp.value = shown; inp.blur(); } });
    return inp;
  }
  return {
    savePageProperties, pagePropertyEntries, withPropMeta, withTypes, propertyPill, dateEditorControl, patternDateInput,
    openDateSinglePopover, openDateRangePopover, openNumberFormatDialog, openIdSetupDialog,
    openIdOptionsDialog, openDateOptionsDialog, placeChip, openPlacePicker, openRowRelationPicker,
    linkedRecordsNode, propertyValueElement,
  };
}
