// Typed property popovers/menus, layout/style dialogs and property rows.
import { formatShortcut, isElementPrivate } from "../workspace-ui.js";
import { canStoreFile } from "../content-settings.js";
import { PAGE_PROPERTY_SIZES, PAGE_PROPERTY_MODES, PAGE_STYLE_COLORS, PAGE_STYLE_OPS, normalizePageLayout, updatePageLayoutTab, removePageLayoutTab, addPageLayoutTab, addPageLayoutSection, updatePageLayoutSection, removePageLayoutSection, movePageLayoutProperty, insertPageLayoutProperty, reorderPageLayoutProperty, reorderPageLayoutSection, movePageLayoutSection, movePageLayoutTab, reorderPageLayoutTab, updatePageLayoutProperty, normalizePagePropertyStyle, pagePropertyStyleColor, mergePageLayoutFrom, pageLayoutPropertyOptions, pagePropertyMeterPercent } from "../property-layout-model.js";
import { formulaHasRowRef } from "../formula-value-model.js";
import { PROPERTY_TYPES, TYPE_DEFAULTS, normalizeTypes, normalizeMeta, visibleEntries, coerceValue, parsePropertyValue, optionsFor, longShapeOf, longShapeFromConfig, inferType, rowPropertyEntries, columnSpecFor, optionColorMap, optionNames, hiddenRowEntries, rowPropertyVisibility } from "../properties-model.js";
import type { ElBuilder } from "./types.js";

export interface PropertyPopoversContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  showToast: (message: string) => void;
  render: () => void;
  rerenderMain: () => void;
  currentReadonly: () => boolean;
  dbRequest: (cmd: string, args?: Record<string, unknown>) => Promise<any>;
  promptText: (title: string, label: string, initial?: string) => Promise<string | null>;
  propertyValueElement: (entry: any, pageId: string, props: any, ro: boolean, ctx?: any) => any;
  linkedRecordsNode: (entry: any, pageId: string, opts?: any) => any;
  pagePropertyEntries: (props: any) => any[];
  withPropMeta: (props: any, name: string, patch: any) => any;
  withTypes: (props: any, name: string, type: any) => any;
  openColumnIconPicker: (...args: any[]) => any;
  openDateOptionsDialog: (...args: any[]) => any;
  openEditOptionsDialog: (...args: any[]) => any;
  openFormulaDialog: (...args: any[]) => any;
  openIconPicker: (...args: any[]) => any;
  openIdSetupDialog: (...args: any[]) => any;
  openNumberFormatDialog: (...args: any[]) => any;
  openRelationOptionsDialog: (...args: any[]) => any;
  openRollupDialog: (...args: any[]) => any;
  openRollupSetupDialog: (...args: any[]) => any;
  openMediaLibraryPicker: (opts: any) => void;
  confirmDeleteProperty: (...args: any[]) => any;
  duplicatePropertyDialog: (...args: any[]) => any;
  duplicatePropertyFlow: (...args: any[]) => any;
  buttonConfigFromDef: (...args: any[]) => any;
  activeSlideIndexForPage: (...args: any[]) => any;
  renderSlidesPreviewPanel: (...args: any[]) => any;
  renderBlocksForEditor: (...args: any[]) => any;
  renderDrawingBlock: (...args: any[]) => any;
  renderViewCoverSlot: (...args: any[]) => any;
  renderPageStatusSlot: (...args: any[]) => any;
  compressImageForStorage: (...args: any[]) => any;
  fileToBase64NoPrefix: (...args: any[]) => any;
  blockDropIndexAtY: (...args: any[]) => any;
  editorHasFiles: (...args: any[]) => any;
  insertImageFromFile: (...args: any[]) => any;
  setTableViewOptions: (...args: any[]) => any;
  contentSettings: () => any;
  viewOptionsOf: (...args: any[]) => any;
  savePageProperties: (...args: any[]) => any;
  propertyPill: (...args: any[]) => any;
  getLockedProperties: () => string[];
  loadPage: (...args: any[]) => any;
  refresh: (...args: any[]) => any;
  currentTableData: (...args: any[]) => any;
  configureButtonColumn: (...args: any[]) => any;
  openAddColumnDialog: (...args: any[]) => any;
}

export function createPropertyPopoversFeature(ctx: PropertyPopoversContext) {
  const {
    el, state, api, platform, showToast, render, rerenderMain, currentReadonly, dbRequest, promptText,
    propertyValueElement, linkedRecordsNode, pagePropertyEntries, withPropMeta, withTypes,
    openColumnIconPicker, openDateOptionsDialog, openEditOptionsDialog, openFormulaDialog, openIconPicker,
    openIdSetupDialog, openNumberFormatDialog, openRelationOptionsDialog, openRollupDialog,
    openRollupSetupDialog, openMediaLibraryPicker, confirmDeleteProperty, duplicatePropertyDialog,
    duplicatePropertyFlow, buttonConfigFromDef, activeSlideIndexForPage, renderSlidesPreviewPanel,
    renderBlocksForEditor, renderDrawingBlock, renderViewCoverSlot, renderPageStatusSlot,
    compressImageForStorage, fileToBase64NoPrefix, blockDropIndexAtY, editorHasFiles,
    insertImageFromFile, setTableViewOptions, contentSettings, viewOptionsOf, savePageProperties,
    propertyPill, getLockedProperties, loadPage, refresh, currentTableData, configureButtonColumn,
    openAddColumnDialog,
  } = ctx;
  let propPopoverEl: any = null;
  function closePropPopover() { propPopoverEl?.remove(); propPopoverEl = null; document.removeEventListener("mousedown", onPropPopoverDown, true); }
  function onPropPopoverDown(e: any) {
    if (!propPopoverEl || !propPopoverEl.isConnected) { closePropPopover(); return; }
    if (e.target.closest?.(".prop-popover")) return;
    closePropPopover();
  }
  function showPropPopover(anchor: any, content: any, opts: any = {}) {
    closePropPopover();
    const r = anchor.getBoundingClientRect();
    const pop = el("div", { class: `prop-popover${opts.cls ? " " + opts.cls : ""}`, style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` }, content);
    document.body.append(pop);
    propPopoverEl = pop;
    requestAnimationFrame(() => {
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
      if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
    });
    setTimeout(() => document.addEventListener("mousedown", onPropPopoverDown, true), 0);
    pop.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); closePropPopover(); } });
    return pop;
  }

  function openSelectPopover(anchor: any, pageId: any, entry: any, props: any, isStatus: any, multi: any = false, ctx: any = null) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return;
    const current = multi ? (Array.isArray(entry.value) ? entry.value : []) : (entry.value == null ? "" : String(entry.value));
    const cfgOptions = entry.config && Array.isArray(entry.config.options) ? entry.config.options : null;
    const colorMap = optionColorMap(cfgOptions || []);
    let options;
    if (ctx && ctx.rowMode) {
      const set = new Set(cfgOptions ? optionNames(cfgOptions) : []);
      // Values present in the row (not yet in the column's option list) stay selectable.
      for (const v of (multi ? current : (current ? [current] : []))) set.add(String(v));
      options = [...set];
    } else {
      options = cfgOptions ? [...new Set([...optionNames(cfgOptions), ...optionsFor(props, props.types, entry.name, entry.type, multi)])] : optionsFor(props, props.types, entry.name, entry.type, multi);
    }
    const list = el("div", { class: "prop-pop-list" });
    const input = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search or create an option…" });
    const close = () => closePropPopover();
    // Creating a new option on a row page also records it on the column's
    // persisted option list (fails silently when it is already there).
    const ensureOption = async (name: any) => {
      if (ctx && ctx.rowMode && entry.columnId && !(cfgOptions && optionNames(cfgOptions).includes(name))) {
        await api.request("add_column_option", { columnId: entry.columnId, name });
      }
    };
    const commitValue = async (value: any) => { close(); await savePageProperties(pageId, { [entry.name]: value }); };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const opts = options.filter((o: any) => !q || o.toLowerCase().includes(q));
      const exact = options.some((o: any) => o.toLowerCase() === q);
      const kids = [
        ...opts.map((o: any) => {
          const on = multi ? current.includes(o) : current === o;
          return el("button", { class: `prop-pop-item${on ? " on" : ""}`, onmousedown: async (e: any) => {
            e.preventDefault(); e.stopPropagation();
            if (multi) await commitValue(on ? current.filter((x: any) => x !== o) : [...current, o]);
            else await commitValue(o);
          } }, multi ? el("span", { class: `prop-check${on ? " checked" : ""}` }, on ? "✓" : "") : null, propertyPill(o, colorMap[o]));
        }),
        q && !exact ? el("button", { class: "prop-pop-item prop-pop-create", onmousedown: async (e: any) => { e.preventDefault(); e.stopPropagation(); const v = input.value.trim(); await ensureOption(v); if (multi) await commitValue([...current, v]); else await commitValue(v); } }, `＋ Create “${input.value.trim()}”`) : null,
        !opts.length && !q ? el("div", { class: "prop-pop-empty" }, "No options yet — type to create one") : null,
        !multi && current ? el("button", { class: "prop-pop-item prop-pop-clear", onmousedown: async (e: any) => { e.preventDefault(); e.stopPropagation(); await commitValue(""); } }, "Clear") : null,
      ].filter((x: any) => x != null);
      list.replaceChildren(...kids);
    };
    input.addEventListener("input", draw);
    input.addEventListener("keydown", async (e: any) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      await ensureOption(v);
      if (multi) await commitValue([...current, v]); else await commitValue(v);
    });
    draw();
    const pop = showPropPopover(anchor, [input, list], { cls: "prop-pop-select" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    input.focus();
    void isStatus;
  }

  function openLongTextPopover(anchor: any, pageId: any, entry: any, props: any, ctx: any = {}) {
    const rowMode = !!(ctx.rowMode && entry.columnId);
    const shape = rowMode ? (entry.longShape || longShapeFromConfig(entry.config)) : longShapeOf(props.prop_meta, entry.name);
    const text = entry.value == null ? "" : String(entry.value);
    const shapes = [
      ["paragraph", "Paragraph", "Show the full text with line breaks"],
      ["bullets", "Bullets", "Show each non-empty line as a bullet"],
      ["oneline", "One-liner", "Show only the first line, truncated when long"],
    ];
    const ta = el("textarea", { class: "prop-pop-ta", rows: "6", placeholder: "Empty" }, text);
    const applyShape = async (k: any) => {
      const nextText = ta.value;
      closePropPopover();
      if (rowMode) {
        const cfg = { ...(entry.config || {}) };
        if (k === "paragraph") delete cfg.long_shape; else cfg.long_shape = k;
        const r = await api.request("update_column", { columnId: entry.columnId, config: cfg });
        if (!r.ok) { showToast(`Could not update display shape: ${r.error}`); return; }
        if (nextText !== text) await savePageProperties(pageId, { [entry.name]: nextText });
        else await reloadRowPage(pageId);
        return;
      }
      const overrides: any = { prop_meta: withPropMeta(props, entry.name, { long: k === "paragraph" ? null : k }) };
      if (nextText !== text) overrides[entry.name] = nextText;
      await savePageProperties(pageId, overrides);
    };
    const buttons = shapes.map(([k, label, title]: any) => el("button", { class: `prop-pop-shape${shape === k ? " on" : ""}`, title, onmousedown: async (e: any) => {
      e.preventDefault(); e.stopPropagation();
      await applyShape(k);
    } }, label));
    const apply = async () => { const v = ta.value; closePropPopover(); if (v !== text) await savePageProperties(pageId, { [entry.name]: v }); };
    const applyBtn = el("button", { class: "small-btn primary", onclick: apply }, "Save");
    ta.addEventListener("keydown", (e: any) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); apply(); } });
    const pop = showPropPopover(anchor, [
      el("div", { class: "prop-pop-shapes" },
        el("span", { class: "prop-pop-shapes-label" }, "Display as"),
        ...buttons,
      ),
      ta,
      el("div", { class: "form-actions" }, applyBtn),
    ], { cls: "prop-pop-long" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    ta.focus();
  }

  function openTextPopover(anchor: any, pageId: any, entry: any, props: any) {
    const shown = Array.isArray(entry.value) ? entry.value.join(", ") : (entry.value == null ? "" : String(entry.value));
    const placeholder = entry.type === "url" ? "https://…" : entry.type === "email" ? "name@example.com" : entry.type === "phone" ? "+45 30 12 34 56" : "Empty";
    const inp = el("input", { class: "form-input prop-pop-text", type: entry.type === "url" ? "url" : entry.type === "email" ? "email" : "text", placeholder, value: shown });
    const warning = el("div", { class: "form-warning", role: "alert" });
    const apply = async () => {
      const res = parsePropertyValue(entry.type, inp.value);
      if (!res.ok) { warning.textContent = res.error || ""; inp.classList.add("invalid"); return; }
      closePropPopover();
      await savePageProperties(pageId, { [entry.name]: res.value });
    };
    inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    const pop = showPropPopover(anchor, [inp, warning, el("div", { class: "form-actions" }, el("button", { class: "small-btn primary", onclick: apply }, "Save"))], { cls: "prop-pop-textwrap" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    inp.focus(); inp.select();
    void props;
  }

  /** Property type list (used by Add property and Edit property). */
  function propertyTypeList(onPick: any, currentType: any) {
    const search = el("input", { class: "prop-type-search", type: "text", placeholder: "Search types…" });
    const list = el("div", { class: "prop-type-list" });
    let selected = 0;
    const available = PROPERTY_TYPES;
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const items = available.filter((t: any) => !q || t.label.toLowerCase().includes(q) || t.id.includes(q));
      if (selected >= items.length) selected = Math.max(0, items.length - 1);
      list.replaceChildren(...items.map((t: any, i: any) => el("button", {
        class: `prop-type-item${i === selected ? " sel" : ""}${t.disabled ? " disabled" : ""}${currentType === t.id ? " cur" : ""}`,
        disabled: t.disabled ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); if (!t.disabled) onPick(t.id); },
      }, el("span", { class: "prop-type-icon mi" }, t.icon), el("span", { class: "prop-type-label" }, t.label), t.disabled ? el("span", { class: "prop-type-soon" }, "soon") : null)));
      void items;
    };
    search.addEventListener("input", draw);
    search.addEventListener("keydown", (e: any) => {
      const items = available.filter((t: any) => !t.disabled && (!search.value.trim() || t.label.toLowerCase().includes(search.value.trim().toLowerCase()) || t.id.includes(search.value.trim().toLowerCase())));
      if (e.key === "ArrowDown") { e.preventDefault(); selected = Math.min(items.length - 1, selected + 1); draw(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); selected = Math.max(0, selected - 1); draw(); }
      else if (e.key === "Enter") { e.preventDefault(); const t = items[selected]; if (t) onPick(t.id); }
    });
    draw();
    return { search, list };
  }

  /** "+ Add property": property name + type picker. */
  function openAddPropertyDialog(pageId: any, anchorEl: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return;
    const close = () => closePropPopover();
    const props = sel.data.properties || {};
    const nameInput = el("input", { class: "prop-add-name", type: "text", placeholder: "Property name" });
    const warning = el("div", { class: "form-warning", role: "alert" });
    const validate = () => {
      const key = nameInput.value.trim();
      let err = "";
      if (!key) err = "Enter a property name.";
      else if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) err = "Use letters, digits, _ or - (no spaces).";
      else if (getLockedProperties().includes(key)) err = `“${key}” is a reserved property.`;
      warning.textContent = err;
      nameInput.classList.toggle("invalid", !!err);
      return !err;
    };
    const pick = async (type: any) => {
      if (!validate()) return;
      const key = nameInput.value.trim();
      const cur = props[key];
      let value;
      if (cur === undefined) value = TYPE_DEFAULTS[type];
      else value = coerceValue(inferType(cur), type, cur);
      close();
      const ok = await savePageProperties(pageId, {
        [key]: value,
        types: withTypes(props, key, type === "text" ? null : type),
      });
      if (ok) {
        // Open the value editor for the new property if it needs one.
        requestAnimationFrame(() => {
          const row: any = document.querySelector(`.prop-row[data-prop="${CSS.escape(key)}"]`);
          const ed: any = row?.querySelector(".prop-input, .prop-select, .prop-multi, .prop-long");
          ed?.focus?.();
        });
      }
    };
    nameInput.addEventListener("input", validate);
    nameInput.addEventListener("keydown", (e: any) => { if (e.key === "Escape") close(); });
    const { search, list } = propertyTypeList(pick, null);
    const body = el("div", { class: "prop-add-body" },
      el("div", { class: "prop-add-head" },
        el("span", { class: "prop-add-icon mi" }, "text_fields"),
        el("div", { class: "prop-add-namewrap" }, nameInput, warning),
      ),
      el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
      list,
    );
    const pop = showPropPopover(anchorEl, body, { cls: "prop-pop-add" });
    pop?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    nameInput.focus();
    void close;
  }

  /** Reload the open database page after a column-level change (rename/type/visibility/duplicate/delete). */
  async function reloadRowPage(pageId: any) {
    if (state.selection.kind === "page" && state.selection.id === pageId) {
      await loadPage(pageId);
      await refresh();
      rerenderMain();
    }
  }

  /**
   * Property context menu on a row page: the page's properties are database
   * columns, so the actions edit the column (label, type, visibility, duplicate,
   * delete) and the menu is opened by clicking the property name/icon.
   */
  function openRowPropertyMenu(x: any, y: any, pageId: any, entry: any, tableId: any) {
    closePropPopover();
    const close = () => { pop.remove(); closeSub(); };
    const item = (label: any, fn: any, opts: any = {}) => el("button", {
      class: `prop-menu-item${opts.checked ? " checked" : ""}${opts.sub ? " sub-arrow" : ""}`,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (opts.sub) { opts.sub(e); return; } close(); fn(); },
    }, opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null, el("span", { class: "prop-menu-label" }, label), opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null, opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null);
    const pop = el("div", { class: "prop-menu", style: `left:${Math.round(x)}px; top:${Math.round(y)}px` });
    let sub: any = null;
    const closeSub = () => { sub?.remove(); sub = null; };
    const openSub = (items: any, anchorEl: any = null) => {
      closeSub();
      const r = pop.getBoundingClientRect();
      // Align the submenu with the item that opened it (not the menu's top).
      const ar = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
      const top = ar ? Math.min(ar.top, r.bottom - 8) : r.top;
      sub = el("div", { class: "prop-menu prop-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 210, r.right + 2))}px; top:${Math.round(Math.max(8, top))}px` }, ...items);
      document.body.append(sub);
      requestAnimationFrame(() => {
        const sr = sub.getBoundingClientRect();
        if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
      });
    };
    pop.addEventListener("mousedown", (e: any) => { if (!e.target.closest?.(".sub-arrow")) closeSub(); });
    document.body.append(pop);
    requestAnimationFrame(() => {
      const r = pop.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
    });
    const onDown = (e: any) => { if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; } if (e.target.closest?.(".prop-menu")) return; close(); closeSub(); document.removeEventListener("mousedown", onDown, true); };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
    pop.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { close(); closeSub(); } });

    const colId = entry.columnId;
    const updateCol = async (args: any) => {
      const res = await dbRequest("update_column", { columnId: colId, ...args });
      if (!res) return;
      await reloadRowPage(pageId);
    };
    const setType = async (type: any) => {
      if (type === "id") {
        await openIdSetupDialog({ tableId, columnDef: { id: colId, key: entry.name, label: entry.label || entry.name, config: entry.config || {} }, label: entry.label || entry.name, onDone: async () => { await dbRequest("ingest", {}); await reloadRowPage(pageId); } });
        return;
      }
      if (type === "rollup") {
        await openRollupSetupDialog({ tableId, columnDef: { id: colId, key: entry.name, label: entry.label || entry.name, config: entry.config || {} }, onDone: async () => { await dbRequest("ingest", {}); await reloadRowPage(pageId); } });
        return;
      }
      if (type === "button") {
        const spec = columnSpecFor("button");
        const cfg = { ...(entry.config || {}), ...(spec.config || {}), button: buttonConfigFromDef({ label: entry.label || entry.name, config: entry.config }) };
        delete cfg.rollup;
        delete cfg.formula;
        await updateCol({ field_type: spec.field_type, config: cfg });
        return;
      }
      const spec = columnSpecFor(type);
      const cfg = { ...(entry.config || {}), ...(spec.config || {}) };
      delete cfg.rollup;
      await updateCol({ field_type: spec.field_type, config: cfg });
    };
    const setShow = async (show: any) => {
      const cfg = { ...(entry.config || {}), show: show === "always" ? undefined : show };
      if (cfg.show === undefined) delete cfg.show;
      await updateCol({ config: cfg });
    };
    const duplicate = async () => {
      await duplicatePropertyFlow({ id: colId, key: entry.name, label: entry.label || entry.name }, () => reloadRowPage(pageId));
    };
    const remove = async () => {
      const ok = await confirmDeleteProperty(entry.label || entry.name);
      if (!ok) return;
      const res = await dbRequest("delete_column", { columnId: colId });
      if (!res) return;
      await reloadRowPage(pageId);
    };
    const typeLabel = (PROPERTY_TYPES.find((t: any) => t.id === entry.type) || {}).label || entry.type || "";
    // Header: clickable icon (change icon), inline-editable property name, type.
    const iconBtn = el("button", {
      class: "prop-menu-head-icon prop-type-icon mi", type: "button", title: "Change icon",
      onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        if (!colId) return;
        close();
        openColumnIconPicker(iconBtn, { id: colId, config: entry.config || {} }, tableId, entry.label || entry.name, () => reloadRowPage(pageId));
      },
    }, entry.icon);
    const nameInput = el("input", { class: "prop-menu-head-name", type: "text", value: entry.label || entry.name, title: "Rename property", placeholder: "Property name" });
    let renamed = false;
    const commitRename = async () => {
      if (renamed) return; renamed = true;
      const v = nameInput.value.trim();
      if (!v || v === (entry.label || entry.name)) { nameInput.value = entry.label || entry.name; renamed = false; return; }
      close();
      await updateCol({ label: v });
    };
    nameInput.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); }
      if (e.key === "Escape") { e.preventDefault(); nameInput.value = entry.label || entry.name; renamed = true; nameInput.blur(); setTimeout(() => { renamed = false; }, 0); }
    });
    nameInput.addEventListener("blur", () => { commitRename(); });
    nameInput.addEventListener("mousedown", (e: any) => e.stopPropagation());
    pop.append(
      el("div", { class: "prop-menu-head" }, iconBtn, nameInput, el("span", { class: "prop-menu-type" }, typeLabel)),
    );
    // "Edit property ▸": type-specific settings (same dialogs as the column menu).
    const defForDialog = { id: colId, key: entry.name, label: entry.label || entry.name, config: entry.config || {}, field_type: entry.fieldType || "scalar" };
    const editItems: any[] = [];
    if (["select", "multi_select"].includes(entry.type)) editItems.push(item("Edit options…", () => { close(); openEditOptionsDialog(defForDialog, tableId); }, { icon: "checklist" }));
    if (entry.type === "date") editItems.push(item("Date options…", () => { close(); openDateOptionsDialog(defForDialog, tableId); }, { icon: "event" }));
    if (entry.type === "id") editItems.push(item("ID options…", () => { close(); openIdSetupDialog({ tableId, columnDef: defForDialog, label: entry.label || entry.name, onDone: async () => { await dbRequest("ingest", {}); await reloadRowPage(pageId); } }); }, { icon: "label" }));
    if (entry.type === "number") editItems.push(item("Number format…", () => { close(); openNumberFormatDialog(defForDialog, tableId); }, { icon: "tag" }));
    if (entry.type === "relation") editItems.push(item("Relation options…", () => { close(); openRelationOptionsDialog(defForDialog, tableId); }, { icon: "hub" }));
    if (entry.type === "rollup") editItems.push(item("Configure rollup…", () => { close(); openRollupDialog(defForDialog, tableId); }, { icon: "functions" }));
    if (entry.type === "rollup" && entry.config && entry.config.rollup && entry.config.rollup.aggregate !== "list") editItems.push(item("Number format…", () => { close(); openNumberFormatDialog(defForDialog, tableId); }, { icon: "tag" }));
    if (entry.type === "formula") editItems.push(item("Edit formula…", () => { close(); openFormulaDialog({ tableId, def: defForDialog, label: entry.label || entry.name, onDone: async () => { await reloadRowPage(pageId); } }); }, { icon: "functions" }));
    if (entry.type === "button") editItems.push(item("Configure button…", () => { close(); configureButtonColumn({ ...defForDialog, config: entry.config || {} }, { tableId, rowPageId: pageId }); }, { icon: "buttons_alt" }));
    if (editItems.length) {
      pop.append(item("Edit property", () => {}, { icon: "tune", sub: (e: any) => { openSub(editItems, e.currentTarget); } }));
    }
    pop.append(
      item("Change type", () => {}, { icon: "swap_horiz", sub: (e: any) => {
        const { search, list } = propertyTypeList((type: any) => { close(); closeSub(); setType(type); }, entry.type);
        openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list], e.currentTarget);
        search.focus();
      } }),
      item("Property visibility", () => {}, { icon: "visibility", sub: (e: any) => {
        const cur = entry.show || "always";
        openSub([
          item("Always show", () => { close(); closeSub(); setShow("always"); }, { checked: cur === "always" }),
          item("Hide when empty", () => { close(); closeSub(); setShow("empty"); }, { checked: cur === "empty" }),
          item("Always hide", () => { close(); closeSub(); setShow("hidden"); }, { checked: cur === "hidden" }),
        ], e.currentTarget);
      } }),
      el("div", { class: "prop-menu-sep" }),
      item("Duplicate property", duplicate, { icon: "content_copy" }),
      item("Delete property", remove, { icon: "delete" }),
    );
    const firstInput = pop.querySelector(".prop-menu-head-name");
    if (firstInput) setTimeout(() => { /* leave focus on menu */ }, 0);
    void tableId;
  }

  /** Property context menu: Rename / Edit property / Visibility / Duplicate / Delete. */
  function openPropertyMenu(x: any, y: any, pageId: any, entry: any, props: any) {
    closePropPopover();
    const close = () => pop.remove();
    const item = (label: any, fn: any, opts: any = {}) => el("button", {
      class: `prop-menu-item${opts.checked ? " checked" : ""}${opts.sub ? " sub-arrow" : ""}`,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (opts.sub) { opts.sub(e); return; } close(); fn(); },
    }, opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null, el("span", { class: "prop-menu-label" }, label), opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null, opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null);
    const pop = el("div", { class: "prop-menu", style: `left:${Math.round(x)}px; top:${Math.round(y)}px` });

    // Submenus (Edit property, Property visibility) render beside the menu.
    let sub: any = null;
    const closeSub = () => { sub?.remove(); sub = null; };
    const openSub = (items: any, anchorEl: any = null) => {
      closeSub();
      const r = pop.getBoundingClientRect();
      // Align the submenu with the item that opened it (not the menu's top).
      const ar = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
      const top = ar ? Math.min(ar.top, r.bottom - 8) : r.top;
      sub = el("div", { class: "prop-menu prop-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 210, r.right + 2))}px; top:${Math.round(Math.max(8, top))}px` }, ...items);
      document.body.append(sub);
      requestAnimationFrame(() => {
        const sr = sub.getBoundingClientRect();
        if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
      });
    };
    pop.addEventListener("mousedown", (e: any) => { if (!e.target.closest?.(".sub-arrow")) closeSub(); });
    document.body.append(pop);
    requestAnimationFrame(() => {
      const r = pop.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
    });
    const onDown = (e: any) => { if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; } if (e.target.closest?.(".prop-menu")) return; close(); closeSub(); document.removeEventListener("mousedown", onDown, true); };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
    pop.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { close(); closeSub(); } });

    const rename = async () => {
      const name = await promptText("Rename property", "Name", entry.name);
      if (name === null) return;
      const key = name.trim();
      if (!key || key === entry.name) return;
      if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) || getLockedProperties().includes(key)) { showToast("Invalid or reserved property name"); return; }
      if (key in props) { showToast("A property with that name already exists"); return; }
      const types = normalizeTypes(props.types);
      const meta = normalizeMeta(props.prop_meta);
      const overrides = { [entry.name]: null, [key]: props[entry.name] ?? entry.value };
      if (types[entry.name]) { const t2 = { ...types, [key]: types[entry.name] }; delete t2[entry.name]; overrides.types = t2; }
      if (meta[entry.name]) { const m2 = { ...meta, [key]: meta[entry.name] }; delete m2[entry.name]; overrides.prop_meta = m2; }
      await savePageProperties(pageId, overrides);
    };
    const setType = async (type: any) => {
      const value = coerceValue(entry.type, type, props[entry.name] ?? entry.value);
      await savePageProperties(pageId, { [entry.name]: value, types: withTypes(props, entry.name, type === "text" ? null : type) });
    };
    const setShow = async (show: any) => {
      await savePageProperties(pageId, { prop_meta: withPropMeta(props, entry.name, { show: show === "always" ? null : show }) });
    };
    const duplicate = async () => {
      const choice = await duplicatePropertyDialog(entry.label || entry.name);
      if (!choice) return;
      let key = `${entry.name}_copy`;
      let i = 2;
      while (key in props || getLockedProperties().includes(key)) key = `${entry.name}_copy_${i++}`;
      const types = normalizeTypes(props.types);
      const meta = normalizeMeta(props.prop_meta);
      const overrides = { [key]: choice === "with_data" ? (props[entry.name] ?? entry.value) : "" };
      if (types[entry.name]) overrides.types = { ...types, [key]: types[entry.name] };
      if (meta[entry.name]) overrides.prop_meta = { ...meta, [key]: meta[entry.name] };
      await savePageProperties(pageId, overrides);
    };
    const remove = async () => {
      const ok = await confirmDeleteProperty(entry.label || entry.name, "Its value on this page will be permanently removed. This cannot be undone.");
      if (!ok) return;
      const types = normalizeTypes(props.types);
      const meta = normalizeMeta(props.prop_meta);
      const overrides: any = { [entry.name]: null };
      if (types[entry.name]) { const t2 = { ...types }; delete t2[entry.name]; overrides.types = t2; }
      if (meta[entry.name]) { const m2 = { ...meta }; delete m2[entry.name]; overrides.prop_meta = m2; }
      await savePageProperties(pageId, overrides);
    };
    pop.append(
      el("div", { class: "prop-menu-head" }, el("span", { class: "prop-type-icon mi" }, entry.icon), el("span", {}, entry.name)),
      item("Rename", rename, { icon: "edit" }),
      item("Change type", () => {}, { icon: "swap_horiz", sub: () => {
        const { search, list } = propertyTypeList((type: any) => { close(); closeSub(); setType(type); }, entry.type);
        openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list]);
        search.focus();
      } }),
      item("Property visibility", () => {}, { icon: "visibility", sub: () => {
        const cur = entry.show || "always";
        openSub([
          item("Always show", () => { close(); closeSub(); setShow("always"); }, { checked: cur === "always" }),
          item("Hide when empty", () => { close(); closeSub(); setShow("empty"); }, { checked: cur === "empty" }),
          item("Always hide", () => { close(); closeSub(); setShow("hidden"); }, { checked: cur === "hidden" }),
        ]);
      } }),
      el("div", { class: "prop-menu-sep" }),
      item("Duplicate property", duplicate, { icon: "content_copy" }),
      item("Delete property", remove, { icon: "delete" }),
    );
  }

  /** Save the database-wide row-page property layout (null resets to the
   *  default flat property list) and refresh the current page/database data. */
  async function savePageLayout(tableId: any, layout: any) {
    const payload = layout ? normalizePageLayout(layout, null) : null;
    const r = await setTableViewOptions("database", tableId, { page_layout: payload });
    if (!r.ok) { showToast(`Page layout failed: ${r.error || "request failed"}`); return null; }
    const sel = state.selection;
    if (sel.kind === "page" && sel.data && (
      (sel.data.row && sel.data.row.table_id === tableId)
      || (sel.data.properties && sel.data.properties.template_for === tableId)
    )) {
      sel.data.page_layout = r.result.page_layout ?? null;
    }
    const dbData = currentTableData(tableId);
    if (dbData) dbData.page_layout = r.result.page_layout ?? null;
    await refresh();
    rerenderMain();
    return r.result;
  }

  /** Per-property conditional styling dialog (styles page property display
   *  modes: Stat tile, Callout, Meter and Card). Rules are evaluated first-match
   *  by pagePropertyStyleColor. */
  function openPropertyStyleDialog(propKey: any, label: any, currentStyle: any, onSave: any) {
    document.querySelectorAll(".page-layout-style-overlay").forEach((n: any) => n.remove());
    const overlay = el("div", { class: "confirm-overlay page-layout-style-overlay" });
    const close = () => overlay.remove();
    const base: any = normalizePagePropertyStyle(currentStyle) || {};
    let rules = (Array.isArray(base.rules) ? base.rules : []).map((r: any) => ({ ...r }));
    const errorEl = el("div", { class: "form-warning", role: "alert" });
    const list = el("div", { class: "prop-style-rules" });
    const draw = () => {
      list.replaceChildren(
        ...(rules.length ? rules.map((rule: any, i: any) => {
          const opSel = el("select", { class: "form-input page-layout-style-op", "aria-label": "Condition" },
            ...PAGE_STYLE_OPS.map((o: any) => el("option", { value: o.id }, o.label)));
          opSel.value = rule.op;
          opSel.addEventListener("change", () => { rule.op = opSel.value; });
          const valInp = el("input", { class: "form-input page-layout-style-value", type: "text", placeholder: "Value", value: rule.value == null ? "" : String(rule.value), "aria-label": "Value" });
          valInp.addEventListener("input", () => { rule.value = valInp.value; });
          const colSel = el("select", { class: "form-input page-layout-style-color", "aria-label": "Color" },
            ...PAGE_STYLE_COLORS.map((c: any) => el("option", { value: c }, c.charAt(0).toUpperCase() + c.slice(1))));
          colSel.value = rule.color || "green";
          colSel.addEventListener("change", () => { rule.color = colSel.value; });
          return el("div", { class: "page-layout-style-rule", "data-rule-index": i },
            opSel, valInp, colSel,
            el("button", { class: "filter-remove mi", type: "button", title: "Remove rule", "aria-label": "Remove rule", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); rules.splice(i, 1); draw(); } }, "close"),
          );
        }) : [el("div", { class: "form-hint" }, "No style rules — the mode uses the theme accent colour.")]),
        el("button", { class: "small-btn page-layout-style-add", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); rules.push({ op: ">=", value: 50, color: "green" }); draw(); } }, "+ Add rule"),
      );
    };
    const save = () => {
      errorEl.textContent = "";
      if (!rules.length) { onSave(null); close(); return; }
      const style = normalizePagePropertyStyle({ ...base, rules });
      if (!style || style.rules.length !== rules.length) {
        errorEl.textContent = "Each rule needs a valid condition, value and colour (numeric comparisons need a number).";
        return;
      }
      onSave(style);
      close();
    };
    overlay.append(el("div", { class: "confirm-dialog page-layout-style-dialog", role: "dialog", "aria-label": `Style ${label}` },
      el("h3", {}, `Conditional styling — ${label}`),
      el("div", { class: "form-hint" }, "First matching rule colours this property's Stat tile, Callout or Meter (and accents a Card). Rules use value thresholds or text/status matches."),
      list,
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => { rules = []; draw(); save(); } }, "Clear styling"),
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", onclick: save }, "Save styling"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    draw();
    void propKey;
  }

  /** Layout organizer dialog for database row pages: custom sections, optional
   *  tabs, per-property size/display/style controls, section columns/collapse,
   *  drag-and-drop ordering, add-into-section, copy from database and JSON
   *  import/export. Stored on the database so every row page uses it. */
  function openPageLayoutDialog({ tableId, pageId, entries, layout }: any = {}) {
    document.querySelectorAll(".page-layout-overlay").forEach((n: any) => n.remove());
    const overlay = el("div", { class: "confirm-overlay page-layout-overlay" });
    const keys = entries.map((e: any) => e.name);
    const targetCols = entries.map((e: any) => ({ key: e.name, label: e.label || e.name }));
    const labels = new Map(entries.map((e: any) => [e.name, e.label || e.name]));
    const icons = new Map(entries.map((e: any) => [e.name, e.icon]));
    let draft = normalizePageLayout(layout, keys);
    const body = el("div", { class: "page-layout-body" });
    const errorEl = el("div", { class: "form-warning", role: "alert" });
    let dragPayload: any = null;
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = (e: any) => { if (e.key === "Escape" && !document.querySelector(".page-layout-style-overlay")) { e.preventDefault(); close(); } };

    const dragHandle = (payload: any) => el("span", {
      class: "mi page-layout-drag-handle", "aria-hidden": "true", title: "Drag to reorder", draggable: "true",
      onmousedown: (e: any) => e.stopPropagation(),
      ondragstart: (e: any) => {
        dragPayload = payload;
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          try { e.dataTransfer.setData("text/plain", `${payload.kind}:${payload.id || payload.key}`); } catch { /* ignore */ }
        }
        const row = e.currentTarget.closest(".page-layout-tab-row, .page-layout-section, .page-layout-prop-row");
        row?.classList.add("page-layout-dragging");
      },
      ondragend: (e: any) => {
        dragPayload = null;
        e.currentTarget.closest(".page-layout-tab-row, .page-layout-section, .page-layout-prop-row")?.classList.remove("page-layout-dragging");
        overlay.querySelectorAll(".page-layout-drag-over").forEach((n: any) => n.classList.remove("page-layout-drag-over"));
      },
    }, "drag_indicator");

    const wireDrop = (target: any, accepts: any, onDrop: any) => {
      target.addEventListener("dragover", (e: any) => {
        if (!dragPayload || !accepts(dragPayload)) return;
        e.preventDefault(); e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        target.classList.add("page-layout-drag-over");
      });
      target.addEventListener("dragleave", (e: any) => {
        if (!e.currentTarget.contains(e.relatedTarget)) target.classList.remove("page-layout-drag-over");
      });
      target.addEventListener("drop", (e: any) => {
        e.preventDefault(); e.stopPropagation();
        target.classList.remove("page-layout-drag-over");
        const payload = dragPayload;
        dragPayload = null;
        if (payload && accepts(payload)) onDrop(payload);
      });
    };

    const openCopyDatabaseDialog = async () => {
      const r = await api.request("tables");
      const tables = (r.ok ? r.result.tables || [] : []).filter((t: any) => t.id !== tableId);
      if (!tables.length) { errorEl.textContent = "No other databases in this workspace to copy a layout from."; return; }
      const copyOverlay = el("div", { class: "confirm-overlay page-layout-copy-overlay" });
      const closeCopy = () => copyOverlay.remove();
      const sourceSel = el("select", { class: "form-input" }, ...tables.map((t: any) => el("option", { value: t.id }, t.name || t.id)));
      const copyErr = el("div", { class: "form-warning", role: "alert" });
      const doCopy = async () => {
        copyErr.textContent = "";
        const sourceId = sourceSel.value;
        const tr = await api.request("table", { tableId: sourceId, raw: true });
        if (!tr.ok) { copyErr.textContent = tr.error || "Could not read source database"; return; }
        const srcCols = (tr.result.column_defs || []).map((d: any) => ({ key: d.key, label: d.label || d.key }));
        draft = normalizePageLayout(mergePageLayoutFrom(tr.result.page_layout, srcCols, targetCols), keys);
        closeCopy();
        draw();
      };
      copyOverlay.append(el("div", { class: "confirm-dialog page-layout-copy-dialog", role: "dialog", "aria-label": "Copy page layout" },
        el("h3", {}, "Copy page layout from…"),
        el("div", { class: "form-hint" }, "Copies tabs, sections, sizes, modes and style rules for matching columns into this draft. Save remains explicit; the source database is unchanged."),
        el("label", { class: "form-label" }, "Source database", sourceSel),
        copyErr,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", type: "button", onclick: closeCopy }, "Cancel"),
          el("button", { class: "small-btn primary", type: "button", onclick: () => void doCopy() }, "Copy layout"),
        ),
      ));
      copyOverlay.addEventListener("mousedown", (e: any) => { if (e.target === copyOverlay) closeCopy(); });
      document.body.append(copyOverlay);
      sourceSel.focus();
    };

    const openLayoutJsonDialog = (mode: any) => {
      const jsonOverlay = el("div", { class: "confirm-overlay page-layout-json-overlay" });
      const closeJson = () => jsonOverlay.remove();
      const ta = el("textarea", { class: "form-input page-layout-json", rows: "14", spellcheck: "false" });
      const jsonErr = el("div", { class: "form-warning", role: "alert" });
      let actionBtn;
      if (mode === "export") {
        ta.value = JSON.stringify(draft, null, 2);
        ta.readOnly = true;
        actionBtn = el("button", { class: "small-btn primary", type: "button", onclick: async () => {
          try { await navigator.clipboard?.writeText(ta.value); showToast("Page layout JSON copied"); }
          catch { ta.select(); showToast("Select and copy the layout JSON"); }
        } }, "Copy JSON");
      } else {
        ta.placeholder = "Paste exported page layout JSON…";
        actionBtn = el("button", { class: "small-btn primary", type: "button", onclick: () => {
          jsonErr.textContent = "";
          try {
            const parsed = JSON.parse(ta.value);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("layout must be a JSON object");
            draft = normalizePageLayout(parsed, keys);
            closeJson();
            draw();
          } catch (err: any) { jsonErr.textContent = `Invalid layout JSON: ${err?.message || err}`; }
        } }, "Import layout");
      }
      jsonOverlay.append(el("div", { class: "confirm-dialog page-layout-json-dialog", role: "dialog", "aria-label": `${mode === "export" ? "Export" : "Import"} page layout JSON` },
        el("h3", {}, mode === "export" ? "Export layout JSON" : "Import layout JSON"),
        el("div", { class: "form-hint" }, mode === "export" ? "Copy this JSON to share the page layout. Import it in another database's Organize properties dialog." : "Paste layout JSON; unknown columns are dropped and existing target columns are kept."),
        ta, jsonErr,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", type: "button", onclick: closeJson }, "Close"),
          actionBtn,
        ),
      ));
      jsonOverlay.addEventListener("mousedown", (e: any) => { if (e.target === jsonOverlay) closeJson(); });
      document.body.append(jsonOverlay);
      ta.focus();
    };

    const draw = () => {
      const tools = el("div", { class: "page-layout-tools" },
        el("button", { class: "small-btn page-layout-copy", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); void openCopyDatabaseDialog(); } }, "Copy from database…"),
        el("button", { class: "small-btn page-layout-json-export", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openLayoutJsonDialog("export"); } }, "Export JSON"),
        el("button", { class: "small-btn page-layout-json-import", type: "button", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openLayoutJsonDialog("import"); } }, "Import JSON"),
      );
      const tabsBlock = el("section", { class: "page-layout-block" },
        el("div", { class: "page-layout-block-head" },
          el("div", { class: "filter-sec-title" }, "Tabs"),
          el("button", {
            class: "small-btn page-layout-add-tab", type: "button",
            onmousedown: (e: any) => { e.preventDefault(); draft = addPageLayoutTab(draft, ""); draw(); },
          }, "+ Add tab"),
        ),
        draft.tabs.length
          ? el("div", { class: "page-layout-tab-list" }, ...draft.tabs.map((tab: any) => {
              const input = el("input", {
                class: "filter-name-input page-layout-name-input", type: "text", value: tab.name,
                placeholder: "Tab name", "aria-label": "Tab name",
              });
              input.addEventListener("change", () => {
                draft = updatePageLayoutTab(draft, tab.id, { name: input.value });
                draw();
              });
              const row = el("div", { class: "page-layout-tab-row", "data-tab-id": tab.id },
                dragHandle({ kind: "tab", id: tab.id }),
                el("span", { class: "mi page-layout-row-icon", "aria-hidden": "true" }, "layout-board"),
                input,
                el("button", {
                  class: "filter-remove mi", type: "button", title: "Remove tab", "aria-label": "Remove tab",
                  onmousedown: (e: any) => { e.preventDefault(); draft = removePageLayoutTab(draft, tab.id); draw(); },
                }, "close"),
              );
              wireDrop(row, (p: any) => p.kind === "tab" && p.id !== tab.id, (p: any) => {
                const targetIdx = draft.tabs.findIndex((t: any) => t.id === tab.id);
                draft = movePageLayoutTab(draft, p.id, targetIdx);
                draw();
              });
              return row;
            }))
          : el("div", { class: "form-hint" }, "No tabs — sections are shown one after another. Add a tab and assign sections to it."),
      );

      const sections = draft.sections.map((sec: any, secIdx: any) => {
        const nameInput = el("input", {
          class: "filter-name-input page-layout-name-input", type: "text", value: sec.name,
          placeholder: "Section name", "aria-label": "Section name",
        });
        nameInput.addEventListener("change", () => {
          draft = updatePageLayoutSection(draft, sec.id, { name: nameInput.value });
          draw();
        });
        const tabSel = el("select", { class: "filter-op page-layout-select", title: "Place section in tab", "aria-label": "Section tab" },
          el("option", { value: "" }, "No tab"),
          ...draft.tabs.map((t: any) => el("option", { value: t.id }, t.name)),
        );
        tabSel.value = sec.tab || "";
        tabSel.addEventListener("change", () => {
          draft = updatePageLayoutSection(draft, sec.id, { tab: tabSel.value || null });
          draw();
        });
        const colsSel = el("select", { class: "filter-op page-layout-columns-select", title: "Section columns", "aria-label": "Section columns" },
          el("option", { value: "1" }, "1 column"),
          el("option", { value: "2" }, "2 columns"),
        );
        colsSel.value = sec.columns === 2 ? "2" : "1";
        colsSel.addEventListener("change", () => {
          draft = updatePageLayoutSection(draft, sec.id, { columns: colsSel.value === "2" ? 2 : 1 });
          draw();
        });
        const collapseChk = el("input", { type: "checkbox", checked: sec.collapsed === true });
        collapseChk.addEventListener("change", () => {
          draft = updatePageLayoutSection(draft, sec.id, { collapsed: collapseChk.checked });
          draw();
        });
        const moveSection = (delta: any) => {
          draft = reorderPageLayoutSection(draft, sec.id, delta);
          draw();
        };
        const propRows = sec.properties.map((prop: any, propIdx: any) => {
          const label = labels.get(prop.key) || prop.key;
          const moveSel = draft.sections.length > 1
            ? el("select", { class: "filter-op page-layout-move-select", title: "Move to another section", "aria-label": `Move ${label} to section` },
                el("option", { value: "" }, "Move to…"),
                ...draft.sections.filter((s: any) => s.id !== sec.id).map((s: any) => el("option", { value: s.id }, s.name)),
              )
            : null;
          if (moveSel) {
            moveSel.addEventListener("change", () => {
              if (!moveSel.value) return;
              draft = movePageLayoutProperty(draft, prop.key, moveSel.value);
              draw();
            });
          }
          const sizeSel = el("select", { class: "filter-op page-layout-size-select", title: "Property size", "aria-label": `${label} size` },
            ...PAGE_PROPERTY_SIZES.map((o: any) => el("option", { value: o.id }, o.label)),
          );
          sizeSel.value = prop.size;
          sizeSel.addEventListener("change", () => {
            draft = updatePageLayoutProperty(draft, prop.key, { size: sizeSel.value });
            draw();
          });
          const modeSel = el("select", { class: "filter-op page-layout-mode-select", title: "Display mode", "aria-label": `${label} display mode` },
            ...PAGE_PROPERTY_MODES.map((o: any) => el("option", { value: o.id }, o.label)),
          );
          modeSel.value = prop.mode;
          modeSel.addEventListener("change", () => {
            draft = updatePageLayoutProperty(draft, prop.key, { mode: modeSel.value });
            draw();
          });
          const styleBtn = el("button", {
            class: "filter-remove mi page-layout-style-btn", type: "button",
            title: "Conditional styling", "aria-label": `Style ${label}`,
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              openPropertyStyleDialog(prop.key, label, prop.style, (style: any) => {
                draft = updatePageLayoutProperty(draft, prop.key, { style });
                draw();
              });
            },
          }, prop.style && Array.isArray(prop.style.rules) && prop.style.rules.length ? "palette" : "palette");
          const pinBtn = el("button", {
            class: `filter-remove mi page-layout-pin-btn${prop.pinned ? " active" : ""}`, type: "button",
            title: prop.pinned ? "Unpin property" : "Pin above tabs",
            "aria-label": prop.pinned ? `Unpin ${label}` : `Pin ${label} above tabs`,
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              draft = updatePageLayoutProperty(draft, prop.key, { pinned: !prop.pinned });
              draw();
            },
          }, "push_pin");
          const propRow = el("div", { class: "page-layout-prop-row", "data-key": prop.key },
            dragHandle({ kind: "property", key: prop.key, id: prop.key, sectionId: sec.id }),
            el("span", { class: "prop-type-icon mi page-layout-prop-icon", "aria-hidden": "true" }, icons.get(prop.key) || "segment"),
            el("span", { class: "page-layout-prop-label", title: prop.key }, label),
            pinBtn,
            el("button", {
              class: "filter-remove mi", type: "button", title: "Move up", "aria-label": `Move ${label} up`,
              disabled: propIdx === 0 ? "disabled" : null,
              onmousedown: (e: any) => { e.preventDefault(); draft = reorderPageLayoutProperty(draft, prop.key, -1); draw(); },
            }, "arrow_upward"),
            el("button", {
              class: "filter-remove mi", type: "button", title: "Move down", "aria-label": `Move ${label} down`,
              disabled: propIdx === sec.properties.length - 1 ? "disabled" : null,
              onmousedown: (e: any) => { e.preventDefault(); draft = reorderPageLayoutProperty(draft, prop.key, 1); draw(); },
            }, "arrow_downward"),
            moveSel, sizeSel, modeSel, styleBtn,
          );
          wireDrop(propRow, (p: any) => p.kind === "property" && p.key !== prop.key, (p: any) => {
            const targetSec = draft.sections.find((s: any) => s.id === sec.id);
            const targetIdx = targetSec ? targetSec.properties.findIndex((x: any) => x.key === prop.key) : null;
            draft = movePageLayoutProperty(draft, p.key, sec.id, targetIdx == null ? null : targetIdx);
            draw();
          });
          return propRow;
        });
        const sectionEl = el("section", { class: "page-layout-section", "data-section-id": sec.id },
          el("div", { class: "page-layout-section-head" },
            dragHandle({ kind: "section", id: sec.id }),
            el("span", { class: "mi page-layout-row-icon", "aria-hidden": "true" }, "folder"),
            nameInput,
            tabSel,
            colsSel,
            el("label", { class: "page-layout-collapse-label", title: "Collapsed by default" }, collapseChk, el("span", {}, "Collapsed")),
            el("button", {
              class: "filter-remove mi", type: "button", title: "Move section up", "aria-label": "Move section up",
              disabled: secIdx === 0 ? "disabled" : null,
              onmousedown: (e: any) => { e.preventDefault(); moveSection(-1); },
            }, "arrow_upward"),
            el("button", {
              class: "filter-remove mi", type: "button", title: "Move section down", "aria-label": "Move section down",
              disabled: secIdx === draft.sections.length - 1 ? "disabled" : null,
              onmousedown: (e: any) => { e.preventDefault(); moveSection(1); },
            }, "arrow_downward"),
            el("button", {
              class: "filter-remove mi", type: "button", title: "Remove section", "aria-label": "Remove section",
              disabled: draft.sections.length <= 1 ? "disabled" : null,
              onmousedown: (e: any) => { e.preventDefault(); draft = removePageLayoutSection(draft, sec.id); draw(); },
            }, "close"),
          ),
          el("div", { class: "page-layout-props" },
            ...(propRows.length ? propRows : [el("div", { class: "form-hint page-layout-empty" }, "No properties in this section — drag one here or use Move to….")]),
          ),
        );
        wireDrop(sectionEl, (p: any) => p.kind === "section" || p.kind === "property", (p: any) => {
          if (p.kind === "section") {
            const targetIdx = draft.sections.findIndex((s: any) => s.id === sec.id);
            draft = movePageLayoutSection(draft, p.id, targetIdx);
          } else {
            draft = movePageLayoutProperty(draft, p.key, sec.id);
          }
          draw();
        });
        return sectionEl;
      });

      body.replaceChildren(
        tools,
        tabsBlock,
        el("section", { class: "page-layout-block" },
          el("div", { class: "page-layout-block-head" },
            el("div", { class: "filter-sec-title" }, "Sections"),
            el("button", {
              class: "small-btn page-layout-add-section", type: "button",
              onmousedown: (e: any) => { e.preventDefault(); draft = addPageLayoutSection(draft, "", null); draw(); },
            }, "+ Add section"),
          ),
          ...sections,
        ),
      );
    };

    const save = async (reset = false) => {
      errorEl.textContent = "";
      const res = reset ? await savePageLayout(tableId, null) : await savePageLayout(tableId, draft);
      if (!res) { errorEl.textContent = "Could not save the page property layout."; return; }
      close();
    };
    overlay.append(el("div", { class: "confirm-dialog page-layout-dialog", role: "dialog", "aria-label": "Organize properties" },
      el("h3", {}, "Organize properties"),
      el("div", { class: "form-hint" }, "Sections, tabs, sizes, display modes, columns, collapse defaults and styling are saved on this database and apply to every page in it. Drag the handles to reorder; arrows/move selects remain available."),
      body,
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => void save(true) }, "Reset to default"),
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", onclick: () => void save(false) }, "Save"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("dragover", (e: any) => {
      if (!dragPayload) return;
      const dlg = overlay.querySelector(".page-layout-dialog");
      if (!dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientY < r.top + 48) dlg.scrollTop -= 14;
      else if (e.clientY > r.bottom - 48) dlg.scrollTop += 14;
    });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    draw();
    void pageId;
  }

  /** Inline typed property list for a page (rows + "+ Add property"). */
  function renderProperties(props: any, pageId: any, ro: any = false, opts: any = {}) {
    const rowMode = !!opts.rowMode;
    const entries = rowMode ? (opts.entries || []) : pagePropertyEntries(props);
    if (entries.length === 0) return null;
    const visibility: any = rowMode ? rowPropertyVisibility(entries) : null;
    const visible = rowMode ? visibility.visible : visibleEntries(entries);
    const layout: any = rowMode ? normalizePageLayout(opts.pageLayout, entries.map((e: any) => e.name)) : null;
    const layoutOpts = rowMode ? pageLayoutPropertyOptions(layout) : new Map();
    const scopeKey = rowMode ? (opts.tableId || pageId) : null;
    const rowFor = (entry: any) => {
      // Row pages: the type icon is the table column's field type; no property
      // menu (columns are managed from the database table), labels from the
      // column label.
      const openMenu = (e: any) => {
        if (rowMode && !entry.columnId) return;
        e.preventDefault(); e.stopPropagation();
        const r = e.currentTarget.closest(".prop-row")?.getBoundingClientRect() || e.currentTarget.getBoundingClientRect();
        if (rowMode) openRowPropertyMenu(r.left, r.bottom + 2, pageId, entry, opts.tableId || null);
        else openPropertyMenu(r.left, r.bottom + 2, pageId, entry, props);
      };
      const typeLabel = (PROPERTY_TYPES.find((t: any) => t.id === entry.type) || {}).label || entry.type || "";
      const opt = layoutOpts.get(entry.name) || { size: "normal", mode: "default", style: null };
      const styleColor = rowMode && opt.style ? pagePropertyStyleColor(entry.value, opt.style) : null;
      const nameSpan = el("span", { class: "prop-name", title: rowMode && entry.label && entry.label !== entry.name ? `${entry.label} (${entry.name})` : (entry.label || entry.name) }, entry.label || entry.name);
      const linked = rowMode && opt.mode === "records" && (entry.type === "relation" || (entry.type === "formula" && formulaHasRowRef(entry.value)))
        ? linkedRecordsNode(entry, pageId, { ro })
        : null;
      let valueNode = linked || propertyValueElement(entry, pageId, props, ro, { rowMode, templateMode: !!opts.templateMode, tableId: opts.tableId || null });
      if (rowMode && opt.mode === "meter") {
        const pct = pagePropertyMeterPercent(entry.value, entry.config);
        const pctText = pct == null ? "0%" : `${pct}%`;
        const meter = el("div", {
          class: "prop-meter", role: "meter", "aria-label": `${entry.label || entry.name} meter`,
          "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": pct == null ? "0" : String(pct),
        }, el("div", { class: "prop-meter-track" },
          el("div", { class: "prop-meter-fill", style: `width:${pct == null ? 0 : pct}%` }),
        ));
        valueNode = el("div", { class: "prop-meter-wrap" }, el("div", { class: "prop-meter-value" }, valueNode), meter,
          pct == null ? null : el("span", { class: "prop-meter-pct", title: pctText }, pctText));
      }
      // Clicking the icon + name opens the property context menu (type label
      // shown there, with Change type / Rename / visibility / duplicate / delete).
      const row = el("div", { class: `prop-row prop-size-${opt.size} prop-mode-${opt.mode}${styleColor ? ` prop-style-${styleColor}` : ""}${opt.pinned ? " prop-pinned" : ""}`, "data-prop": entry.name, oncontextmenu: (e: any) => {
        if (!rowMode || !entry.columnId) return;
        e.preventDefault(); e.stopPropagation();
        openRowPropertyMenu(e.clientX, e.clientY, pageId, entry, opts.tableId || null);
      } },
        rowMode ? null : el("span", { class: "prop-row-grip", title: "Property options", onmousedown: (e: any) => {
          if (ro) return;
          openMenu(e);
        } }, "⋮⋮"),
        el("button", {
          class: "prop-name-btn", title: rowMode ? `Property options${typeLabel ? ` · ${typeLabel}` : ""}` : "Property options",
          onmousedown: openMenu,
        },
          el("span", { class: "prop-type-icon mi", title: entry.label || entry.name }, entry.icon),
          // Show the property as defined (column label) — the storage key may be
          // lowercased / sanitised (e.g. `title` vs the label `Title`).
          nameSpan,
        ),
        el("div", { class: "prop-value" }, valueNode),
      );
      return row;
    };
    const visibleByKey = new Map(visible.map((e: any) => [e.name, e]));
    const pinnedEntries = [];
    if (rowMode) {
      const seenPinned = new Set();
      for (const sec of layout.sections) {
        for (const p of sec.properties) {
          if (!p.pinned || seenPinned.has(p.key)) continue;
          const ent = visibleByKey.get(p.key);
          if (ent) { seenPinned.add(p.key); pinnedEntries.push(ent); }
        }
      }
    }
    const pinnedNode = pinnedEntries.length
      ? el("section", { class: "prop-pinned-section", "aria-label": "Pinned properties" },
          el("div", { class: "prop-section-head" },
            el("span", { class: "mi prop-pinned-icon", "aria-hidden": "true" }, "push_pin"),
            el("div", { class: "prop-section-title" }, "Pinned"),
          ),
          el("div", { class: "prop-rows prop-pinned-grid" }, ...pinnedEntries.map(rowFor)),
        )
      : null;
    const renderSection = (section: any) => {
      const sectionEntries = section.properties.filter((p: any) => !p.pinned).map((p: any) => visibleByKey.get(p.key)).filter(Boolean);
      if (!sectionEntries.length) return null;
      const showTitle = layout.tabs.length > 0 || layout.sections.length > 1 || section.name !== "Properties" || section.columns === 2 || section.collapsed === true;
      const collapsedMap = (scopeKey && state.pageSectionCollapsed[scopeKey]) || {};
      const hasOverride = Object.prototype.hasOwnProperty.call(collapsedMap, section.id);
      const collapsed = hasOverride ? !!collapsedMap[section.id] : section.collapsed === true;
      const toggleCollapsed = (e: any) => {
        e.preventDefault(); e.stopPropagation();
        if (!scopeKey) return;
        const cur = (state.pageSectionCollapsed[scopeKey] || {});
        state.pageSectionCollapsed[scopeKey] = { ...cur, [section.id]: !collapsed };
        rerenderMain();
      };
      const addHere = rowMode && !ro && opts.tableId && showTitle
        ? el("button", {
            class: "page-layout-section-plus prop-section-add mi", type: "button",
            title: `Add property to ${section.name}`, "aria-label": `Add property to ${section.name}`,
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              openAddColumnDialog(opts.tableId, null, pageId, { targetSectionId: section.id, pageLayout: opts.pageLayout || null, entries });
            },
          }, "add")
        : null;
      const head = showTitle ? el("div", { class: "prop-section-head" },
        el("button", {
          class: "prop-section-toggle mi", type: "button",
          title: collapsed ? "Expand section" : "Collapse section",
          "aria-expanded": collapsed ? "false" : "true",
          onmousedown: toggleCollapsed,
        }, collapsed ? "chevron_right" : "expand_more"),
        el("div", { class: "prop-section-title" }, section.name),
        addHere,
      ) : null;
      return el("section", {
        class: `prop-section${section.columns === 2 ? " prop-section-columns-2" : ""}${collapsed ? " prop-section-collapsed" : ""}`,
        "data-section-id": section.id,
      },
        head,
        collapsed ? null : el("div", { class: "prop-rows" }, ...sectionEntries.map(rowFor)),
      );
    };
    let mainNode;
    if (rowMode) {
      if (layout.tabs.length) {
        const scopeKey = opts.tableId || pageId;
        const untabbed = layout.sections.filter((s: any) => !s.tab);
        const activeId = layout.tabs.some((t: any) => t.id === state.pageLayoutTab[scopeKey])
          ? state.pageLayoutTab[scopeKey] : layout.tabs[0].id;
        state.pageLayoutTab[scopeKey] = activeId;
        const tabBar = el("div", { class: "prop-page-tabs", role: "tablist", "aria-label": "Property tabs" },
          ...layout.tabs.map((tab: any) => el("button", {
            class: `prop-page-tab${tab.id === activeId ? " active" : ""}`, type: "button", role: "tab",
            "aria-selected": tab.id === activeId ? "true" : "false",
            onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); state.pageLayoutTab[scopeKey] = tab.id; rerenderMain(); },
          }, tab.name)),
        );
        const activeSections = layout.sections.filter((s: any) => s.tab === activeId);
        const nodes = [
          ...untabbed.map(renderSection).filter(Boolean),
          tabBar,
          ...activeSections.map(renderSection).filter(Boolean),
        ];
        if (!untabbed.length && !activeSections.some((s: any) => s.properties.some((p: any) => visibleByKey.has(p.key)))) {
          nodes.push(el("div", { class: "form-hint prop-tab-empty" }, "No properties in this tab."));
        }
        mainNode = el("div", { class: "prop-page-layout" }, ...(pinnedNode ? [pinnedNode] : []), ...nodes);
      } else {
        mainNode = el("div", { class: "prop-page-layout" }, ...(pinnedNode ? [pinnedNode] : []), ...layout.sections.map(renderSection).filter(Boolean));
      }
    } else {
      mainNode = el("div", { class: "prop-rows" }, ...visible.map(rowFor));
    }
    // Row pages: a "+ Add property" action adding a database column
    // (visible by the column's own visibility setting).
    const addBtn = rowMode && !ro && opts.tableId
      ? el("button", { class: "view-props-add", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openAddColumnDialog(opts.tableId, null, pageId); } }, "＋ Add property")
      : null;
    const organizeBtn = rowMode && !ro && opts.tableId
      ? el("button", {
          class: "view-props-organize-btn", type: "button",
          title: "Organize page properties into sections and tabs (stored on this database)",
          onmousedown: (e: any) => {
            e.preventDefault(); e.stopPropagation();
            openPageLayoutDialog({ tableId: opts.tableId, pageId, entries, layout });
          },
        }, el("span", { class: "mi", "aria-hidden": "true" }, "tune"), "Organize properties")
      : null;
    const hidden = rowMode ? visibility.hidden : hiddenRowEntries(entries);
    const hiddenCount = hidden.length;
    // Hidden columns (by property visibility) remain reachable through the
    // "Show N hidden properties" toggle; system properties never appear here.
    let hiddenRows: any = null;
    let toggle: any = null;
    if (hiddenCount > 0) {
      toggle = el("button", { class: "prop-show-hidden", onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        if (hiddenRows) { hiddenRows.remove(); hiddenRows = null; toggle.textContent = `Show ${hiddenCount} hidden ${hiddenCount === 1 ? "property" : "properties"}`; return; }
        hiddenRows = el("div", { class: "prop-rows prop-hidden-rows" }, ...hidden.map(rowFor));
        toggle.textContent = "Hide hidden properties";
        toggle.after(hiddenRows);
      } }, `Show ${hiddenCount} hidden ${hiddenCount === 1 ? "property" : "properties"}`);
    }
    if (rowMode) {
      const wrap = el("div", { class: "prop-rows-wrap" });
      if (organizeBtn) wrap.append(el("div", { class: "view-props-toolbar" }, organizeBtn));
      wrap.append(mainNode);
      if (toggle) wrap.append(toggle);
      if (addBtn) wrap.append(addBtn);
      return wrap;
    }
    return [mainNode, toggle, addBtn];
  }
  return {
    closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
    propertyTypeList, openAddPropertyDialog, reloadRowPage, openRowPropertyMenu, openPropertyMenu,
    savePageLayout, openPropertyStyleDialog, openPageLayoutDialog, renderProperties,
  };
}
