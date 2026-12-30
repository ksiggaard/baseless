// Database column configuration dialogs: relation setup/options, type switch,
// column menu, visibility menu, icon/edit options, rollup and formula editors.
import { TABLER_ICONS } from "../tabler-icons.js";
import { highlightFormula, FORMULA_DOC_SECTIONS } from "../formula-highlight.js";
import { autocompleteFormula, indentFormula, autoIndentEnter } from "../formula-editor-model.js";
import { emptyGroup, normalizeFilter, filterIsEmpty, isTitleColumnDef, toggleVisibleColumn, columnLayout, moveColumnInLayout, setLayoutDivider } from "../filter-model.js";
import { normalizeSummaries, summaryOptionsForColumn } from "../table-summary-model.js";
import { relationConfig } from "../relation-model.js";
import { rollupConfig, rollupSources, rollupFieldOptions } from "../rollup-model.js";
import { PROPERTY_TYPES, columnSpecFor, propTypeForColumn, columnKeyFor, nextOptionColor, unlistedOptionValues, columnIcon, columnOverflow, OPTION_COLORS } from "../properties-model.js";
import { parseFormulaAssistResponse } from "../../ai-assist.js";
import type { ElBuilder } from "./types.js";

export interface ColumnDialogsContext {
  api: any;
  apiTableRequest: any;
  buildFormulaAiContext: any;
  buttonConfigFromDef: any;
  closePropPopover: any;
  configureButtonColumn: any;
  confirmDeleteProperty: any;
  createAiAssistBox: any;
  currentColumnLayout: any;
  currentReadonly: any;
  currentTableData: any;
  dbRequest: any;
  duplicatePropertyFlow: any;
  el: ElBuilder;
  loadTable: any;
  openDateOptionsDialog: any;
  openIdOptionsDialog: any;
  openIdSetupDialog: any;
  openNumberFormatDialog: any;
  propertyPill: any;
  propertyTypeList: any;
  realTableId: any;
  reloadTable: any;
  renderFilterEditor: any;
  rerenderMain: any;
  saveColumnLayout: any;
  saveColumnSummary: any;
  showToast: any;
  state: any;
  tableViewState: any;
  toggleColumnVisibility: any;
}

export function createColumnDialogsFeature(ctx: ColumnDialogsContext) {
  const { api, apiTableRequest, buildFormulaAiContext, buttonConfigFromDef, closePropPopover, configureButtonColumn, confirmDeleteProperty, createAiAssistBox, currentColumnLayout, currentReadonly, currentTableData, dbRequest, duplicatePropertyFlow, el, loadTable, openDateOptionsDialog, openIdOptionsDialog, openIdSetupDialog, openNumberFormatDialog, propertyPill, propertyTypeList, realTableId, reloadTable, renderFilterEditor, rerenderMain, saveColumnLayout, saveColumnSummary, showToast, state, tableViewState, toggleColumnVisibility } = ctx;
  async function openRelationSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null, onClose = null }: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => { overlay.remove(); if (onClose) onClose(); };
    const tablesRes = await api.request("tables");
    const tables = (tablesRes.ok ? tablesRes.result.tables || [] : []);
    const cur = columnDef ? relationConfig(columnDef) : null;
    const curTable = tables.find((t: any) => t.id === realTableId(tableId));
    const sourceName = curTable?.name || "Untitled";

    const targetSel = el("select", { class: "form-input" },
      ...tables.map((t: any) => el("option", { value: t.id, selected: cur?.target_table === t.id }, t.name || t.id)));
    const oneBox = el("input", { type: "checkbox" });
    if (cur?.cardinality === "one") oneBox.checked = true;
    const reverseBox = el("input", { type: "checkbox" });
    reverseBox.checked = true;
    if (columnDef && cur?.paired_column) reverseBox.checked = true;
    const reverseInput = el("input", { class: "form-input", type: "text", value: sourceName, placeholder: "Reverse property name" });
    const reverseOne = el("input", { type: "checkbox" });
    const reverseHint = el("div", { class: "form-hint" }, "creates a linked column on the related database");
    const alreadyPaired = !!(columnDef && cur && cur.paired_column);
    if (alreadyPaired) {
      // Already paired: the box controls whether the pair is kept or removed.
      // Unchecking removes the pair (both columns keep their values as
      // independent data); the reverse name/one controls only apply when a
      // new reverse column is created.
      reverseInput.disabled = true;
      reverseOne.disabled = true;
      reverseHint.textContent = "paired with an existing column — uncheck to remove the pair (values are kept on both sides)";
    }
    // A relation whose target database was deleted has no live target: fall
    // back to the first database (or none) instead of leaving the select blank.
    if (cur?.target_table && !tables.some((t: any) => t.id === cur.target_table)) {
      targetSel.value = tables[0]?.id || "";
    } else if (!cur?.target_table && columnDef && tables.length) {
      targetSel.value = tables[0]?.id || "";
    }
    // ---- Picker display properties + target filter ----------------------------
    // The relation can show chosen properties of the target row in the picker
    // (e.g. Level + Title of an employee) and limit which target rows can be
    // picked with a filter over the target's columns (e.g. Soft delete = No).
    const viewHost = el("div", { class: "relation-picker-config" });
    let targetDefs: any[] = [];
    let displayKeys = new Set(cur?.display_properties || []);
    let filterDraft = normalizeFilter(cur?.filter || emptyGroup());
    const loadTargetConfig = async (preserve: any) => {
      const tid = targetSel.value;
      const res = tid ? await api.request("table", { tableId: tid, raw: true }) : null;
      targetDefs = res && res.ok ? (res.result.column_defs || []) : [];
      if (!preserve) { displayKeys = new Set(); filterDraft = emptyGroup(); }
      viewHost.replaceChildren(
        el("div", { class: "relation-sec-title" }, "Show in picker"),
        el("div", { class: "form-hint" }, "Properties of the related page shown next to its title in the picker. The title is always shown."),
        el("div", { class: "relation-display-list" }, ...targetDefs.map((d: any) => {
          const isTitle = isTitleColumnDef(d);
          const box = el("input", { type: "checkbox", checked: isTitle || displayKeys.has(d.key) });
          if (isTitle) box.disabled = true;
          box.addEventListener("change", () => { if (box.checked) displayKeys.add(d.key); else displayKeys.delete(d.key); });
          return el("label", { class: "form-check-row relation-display-row" }, box,
            el("span", { class: "prop-type-icon mi" }, columnIcon(d)), el("span", {}, d.label || d.key));
        })),
        el("div", { class: "relation-sec-title" }, "Filter"),
        el("div", { class: "form-hint" }, "Only pages of the related database that match this filter can be picked."),
        targetDefs.length ? renderFilterEditor(targetDefs, filterDraft, () => {}) : el("div", { class: "form-hint" }, "No columns in the related database."),
      );
    };
    await loadTargetConfig(true);
    targetSel.addEventListener("change", () => { loadTargetConfig(false); });
    const errorEl = el("div", { class: "form-warning", role: "alert" });
    const submit = async () => {
      errorEl.textContent = "";
      const target = targetSel.value;
      if (!target) { errorEl.textContent = "Pick a related database."; return; }
      const cardinality = oneBox.checked ? "one" : "many";
      const displayProps = targetDefs.map((d: any) => d.key).filter((k: any) => {
        const d = targetDefs.find((x: any) => x.key === k);
        return d && (isTitleColumnDef(d) || displayKeys.has(k));
      });
      const targetFilter = filterIsEmpty(filterDraft) ? null : structuredClone(filterDraft);
      const relCfg: any = { target_table: target, cardinality };
      if (displayProps.length) relCfg.display_properties = displayProps;
      if (targetFilter) relCfg.filter = targetFilter;
      const cfg: any = {
        ...(columnDef?.config || {}),
        prop_type: "relation",
        relation: relCfg,
      };
      if (alreadyPaired && reverseBox.checked && cur?.paired_column) {
        // keep the existing pair pointer
        cfg.relation.paired_column = cur.paired_column;
      }
      const showOnLinked = reverseBox.checked;
      let r;
      if (!columnDef) {
        const props = { prop_type: "relation", relation: relCfg };
        const payload: any = {
          tableId, key: columnKeyFor(label, existingKeys), label, field_type: "edge_ref",
          config: props,
          ...(showOnLinked ? { create_reverse_column: true, reverse_label: reverseInput.value.trim() || sourceName } : {}),
          ...(showOnLinked && reverseOne.checked ? { reverse_cardinality: "one" } : {}),
        };
        r = await apiTableRequest("add_column", payload);
        if (!r.ok && /already exists/.test(String(r.error || ""))) {
          payload.key = columnKeyFor(label, [...existingKeys, payload.key, `${payload.key}_2`]);
          r = await apiTableRequest("add_column", payload);
        }
      } else {
        const payload: any = { columnId: columnDef.id, field_type: "edge_ref", config: cfg };
        if (showOnLinked && !alreadyPaired) {
          payload.create_reverse_column = true;
          payload.reverse_label = reverseInput.value.trim() || sourceName;
          if (reverseOne.checked) payload.reverse_cardinality = "one";
        }
        r = await api.request("update_column", payload);
      }
      if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
      close();
      if (onDone) await onDone();
    };
    overlay.append(el("div", { class: "confirm-dialog relation-setup-dialog" },
      el("h3", {}, columnDef ? `Relation — ${columnDef.label || columnDef.key}` : `Relation — ${label}`),
      el("label", { class: "form-label" }, "Related database", targetSel),
      el("label", { class: "form-check-row" }, oneBox, el("span", {}, "Limit to one item")),
      viewHost,
      el("label", { class: "form-check-row" }, reverseBox, el("span", {}, "Show on the linked item")),
      el("label", { class: "form-label" }, "Reverse property name", reverseInput),
      el("label", { class: "form-check-row" }, reverseOne, el("span", {}, "Limit the reverse relation to one item")),
      reverseHint,
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: submit }, columnDef ? "Save" : "Create relation"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
    document.body.append(overlay);
    targetSel.focus();
  }

  function openRelationOptionsDialog(def: any, tableId: any) {
    return openRelationSetupDialog({
      tableId,
      columnDef: def,
      onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); },
    });
  }

  /** "Change type": pick a property type for an existing column. */
  function openChangeColumnTypeDialog(def: any, tableId: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const current = propTypeForColumn(def);
    const pick = async (propType: any) => {
      if (propType === "id") {
        close();
        await openIdSetupDialog({ tableId, columnDef: def, label: def.label || def.key, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
        return;
      }
      if (propType === "relation") {
        close();
        await openRelationSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
        return;
      }
      if (propType === "rollup") {
        close();
        await openRollupSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
        return;
      }
      if (propType === "formula") {
        close();
        await openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } });
        return;
      }
      const spec = columnSpecFor(propType);
      const cfg: any = { ...(def.config || {}), ...(spec.config || {}) };
      delete cfg.rollup;
      const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
      if (!res) return;
      close();
      await reloadTable(tableId);
    };
    const { search, list } = propertyTypeList(pick, current);
    const dialog = el("div", { class: "confirm-dialog prop-add-dialog" },
      el("div", { class: "prop-add-body" },
        el("div", { class: "prop-add-section" }, `Type of “${def.label || def.key}”`),
        el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
        list,
      ),
    );
    dialog.addEventListener("keydown", (e: any) => { if (e.key === "Escape") close(); });
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    search.focus();
  }

  /** Column (property) menu opened by clicking the column header: inline name
   *  input, Change type ▸, Sort ▸, Edit options…, Icon…, Duplicate, Configure
   *  rollup…, Delete property. */
  function openColumnMenu(anchor: any, def: any, tableId: any, colLabel: any) {
    closePropPopover();
    document.querySelectorAll(".column-menu").forEach((n: any) => n.remove());
    const label = colLabel || def.label || def.key;
    const menu = el("div", { class: "page-menu column-menu" });
    let sub: any = null;
    const closeSub = () => { sub?.remove(); sub = null; };

    const closeMenu = () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      closeSub();
      menu.remove();
    };
    const onDown = (e: any) => {
      if (!menu.isConnected) { closeMenu(); return; }
      if (e.target.closest?.(".column-menu, .prop-popover, .confirm-overlay")) return;
      closeMenu();
    };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); closeMenu(); } };
    // Close on scrolls of the page/table, but keep the menu open when the user
    // scrolls inside the menu itself (e.g. the Change type submenu's type list).
    const onScroll = (e: any) => {
      const t = e && e.target;
      if (t && t.nodeType === 1 && t.closest?.(".column-menu")) return;
      closeMenu();
    };

    const openSub = (items: any) => {
      closeSub();
      const r = menu.getBoundingClientRect();
      sub = el("div", { class: "page-menu column-menu column-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 230, r.right + 2))}px; top:${Math.round(r.top)}px` }, ...items);
      document.body.append(sub);
      requestAnimationFrame(() => {
        if (!sub || !sub.isConnected) return;
        const sr = sub.getBoundingClientRect();
        if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
      });
    };

    const item = (text: any, fn: any, opts: any = {}) =>
      el("button", {
        class: `page-menu-item prop-menu-item${opts.danger ? " danger" : ""}${opts.sub ? " sub-arrow" : ""}${opts.checked ? " checked" : ""}`,
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          if (opts.sub) { opts.sub(e); return; }
          closeMenu(); fn();
        },
      },
        opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null,
        el("span", { class: "prop-menu-label" }, text),
        opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null,
        opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null,
      );

    const setType = async (propType: any) => {
      if (propType === "id") {
        await openIdSetupDialog({ tableId, columnDef: def, label: def.label || def.key, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
        return;
      }
      if (propType === "rollup") {
        await openRollupSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
        return;
      }
      if (propType === "formula") {
        await openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } });
        return;
      }
      if (propType === "button") {
        const spec = columnSpecFor("button");
        const cfg: any = { ...(def.config || {}), ...(spec.config || {}), button: buttonConfigFromDef(def) };
        delete cfg.rollup;
        delete cfg.formula;
        const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
        if (res) await reloadTable(tableId);
        return;
      }
      const spec = columnSpecFor(propType);
      const cfg: any = { ...(def.config || {}), ...(spec.config || {}) };
      delete cfg.rollup;
      const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
      if (res) await reloadTable(tableId);
    };
    const applySort = async (dir: any) => {
      const tableData = currentTableData(tableId);
      const st = tableViewState(tableId);
      const active = tableData && st.activeViewId ? (tableData.views || []).find((v: any) => v.id === st.activeViewId) : null;
      if (active) {
        const others = (active.sort || []).filter((x: any) => x.field !== def.key);
        const sorts = dir ? [...others, { field: def.key, direction: dir }] : others;
        const res = await dbRequest("upsert_view", { id: active.id, name: active.name, sort: sorts });
        if (res) { closeMenu(); await reloadTable(tableId); }
        return;
      }
      if (dir) state.tableSort[tableId] = { key: label, dir };
      else delete state.tableSort[tableId];
      rerenderMain();
    };
    const setOverflow = async (mode: any) => {
      const cfg: any = { ...(def.config || {}) };
      if (mode === "ellipsis") delete cfg.overflow; else cfg.overflow = mode;
      const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
      if (res) await reloadTable(tableId);
    };
    const rename = async (newLabel: any) => {
      const v = String(newLabel || "").trim();
      if (!v || v === (def.label || def.key)) return;
      const res = await dbRequest("update_column", { columnId: def.id, label: v });
      if (res) {
        // Keep an active sort attached to the renamed column.
        if (state.tableSort[tableId] && state.tableSort[tableId].key === label) state.tableSort[tableId].key = v;
        await reloadTable(tableId);
      }
    };

    // Inline property name input, with the property icon.
    const nameInput = el("input", { class: "col-menu-name", type: "text", value: label, "aria-label": "Property name" });
    nameInput.addEventListener("blur", () => { const v = nameInput.value.trim(); if (v && v !== label) rename(v); });
    nameInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); } if (e.key === "Escape") { e.preventDefault(); closeMenu(); } });
    nameInput.addEventListener("mousedown", (e: any) => e.stopPropagation());
    // Clicking the icon next to the name opens the icon picker (the menu stays
    // open underneath so the new icon shows immediately).
    const iconBtn = el("button", {
      class: "prop-type-icon mi col-menu-icon", title: "Change property icon",
      onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        openColumnIconPicker(iconBtn, def, tableId, label, async () => { closeMenu(); await reloadTable(tableId); });
      },
    }, columnIcon(def));
    menu.append(el("div", { class: "col-menu-head" }, iconBtn, nameInput));

    const sortSpec = state.tableSort[tableId] || null;
    const isSortedHere = sortSpec && sortSpec.key === label;
    const pt = propTypeForColumn(def);
    const selectLike = ["select", "multi_select"].includes(pt);

    menu.append(
      isTitleColumnDef(def) ? null : item("Change type", () => {}, { icon: "swap_horiz", sub: () => {
        const { search, list } = propertyTypeList((type: any) => { closeMenu(); setType(type); }, pt);
        openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list]);
        search.focus();
      } }),
      item("Sort", () => {}, { icon: "swap_vert", sub: () => {
        openSub([
          item("Ascending", () => { closeMenu(); applySort("asc"); }, { icon: "arrow_upward", checked: isSortedHere && sortSpec.dir === "asc" }),
          item("Descending", () => { closeMenu(); applySort("desc"); }, { icon: "arrow_downward", checked: isSortedHere && sortSpec.dir === "desc" }),
          item("Custom order", () => { closeMenu(); applySort(null); }, { icon: "close", checked: !sortSpec || !isSortedHere }),
        ]);
      } }),
      item("Long content", () => {}, { icon: "format_text_wrap", sub: () => {
        const cur = columnOverflow(def);
        openSub([
          item("Ellipsis", () => { closeMenu(); setOverflow("ellipsis"); }, { icon: "more_horiz", checked: cur === "ellipsis" }),
          item("Wrap", () => { closeMenu(); setOverflow("wrap"); }, { icon: "wrap_text", checked: cur === "wrap" }),
          item("Resize to fit", () => { closeMenu(); setOverflow("resize"); }, { icon: "open_in_full", checked: cur === "resize" }),
        ]);
      } }),
      selectLike ? item("Edit options…", () => openEditOptionsDialog(def, tableId), { icon: "checklist" }) : null,
      pt === "date" ? item("Date options…", () => openDateOptionsDialog(def, tableId), { icon: "event" }) : null,
      pt === "id" ? item("ID options…", () => openIdOptionsDialog(def, tableId), { icon: "label" }) : null,
      (pt === "number" || (pt === "rollup" && (rollupConfig(def) as any) && (rollupConfig(def) as any).aggregate !== "list")) ? item("Number format…", () => openNumberFormatDialog(def, tableId), { icon: "tag" }) : null,
      pt === "relation" ? item("Relation options…", () => openRelationOptionsDialog(def, tableId), { icon: "hub" }) : null,
      summaryOptionsForColumn(def).length ? item("Summary below table", () => {}, { icon: "calculate", sub: () => {
        const cur = normalizeSummaries(currentTableData(tableId)?.summaries)[def.key] || "";
        openSub([
          item("No summary", () => { closeMenu(); void saveColumnSummary(tableId, def.key, ""); }, { icon: "close", checked: !cur }),
          ...summaryOptionsForColumn(def).map((o: any) => item(o.label, () => { closeMenu(); void saveColumnSummary(tableId, def.key, o.id); }, { icon: "calculate", checked: cur === o.id })),
        ]);
      } }) : null,
      el("div", { class: "prop-menu-sep" }),
      isTitleColumnDef(def) ? null : item("Hide column", async () => {
        closeMenu();
        const td = currentTableData(tableId);
        if (td) await toggleColumnVisibility(tableId, td, def, true);
      }, { icon: "visibility_off" }),
      item("Duplicate property", () => { closeMenu(); duplicatePropertyFlow(def, () => reloadTable(tableId)); }, { icon: "content_copy" }),
      pt === "formula" ? item("Edit formula…", () => openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } }), { icon: "functions" }) : null,
      pt === "button" ? item("Configure button…", () => configureButtonColumn(def, { tableId }), { icon: "buttons_alt" }) : null,
      pt === "rollup" ? item("Configure rollup…", () => openRollupDialog(def, tableId), { icon: "functions" }) : null,
      isTitleColumnDef(def) ? null : item("Delete property", async () => {
        closeMenu();
        const ok = await confirmDeleteProperty(label);
        if (!ok) return;
        const res = await dbRequest("delete_column", { columnId: def.id });
        if (res) {
          if (state.tableSort[tableId] && state.tableSort[tableId].key === label) delete state.tableSort[tableId];
          await reloadTable(tableId);
        }
      }, { icon: "delete", danger: true }),
    );
    // Drop the null placeholder (non-select columns have no Edit options item).
    for (const n of [...menu.childNodes]) if (n.nodeType === 3) n.remove();

    document.body.append(menu);
    const r = anchor.getBoundingClientRect();
    menu.style.left = `${Math.round(r.left)}px`;
    menu.style.top = `${Math.round(r.bottom + 4)}px`;
    requestAnimationFrame(() => {
      const mr = menu.getBoundingClientRect();
      if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
      if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
    });
    // Defer so the opening mousedown does not immediately close it.
    setTimeout(() => {
      if (!menu.isConnected) return;
      document.addEventListener("mousedown", onDown, true);
      document.addEventListener("keydown", onKey, true);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onScroll);
    }, 0);
  }

  let columnsMenuEl: any = null;
  let columnsMenuCleanup: any = null;
  function closeColumnsVisibilityMenu() {
    columnsMenuCleanup?.();
    columnsMenuCleanup = null;
    columnsMenuEl?.remove();
    columnsMenuEl = null;
  }

  /** Show / hide & order properties menu (the ⋯ button in the table header):
   *  the database's columns in order with a divider line — everything above the
   *  line is visible in the table (in that order), everything below is hidden.
   *  Drag a property across the line to show/hide it, drag properties to
   *  reorder them, or drag the line itself. The title column is locked visible
   *  (it can still be reordered above the line). The menu stays open while
   *  editing; it closes on a click outside, Escape, or clicking ⋯ again. */
  function openColumnsVisibilityMenu(anchor: any, tableId: any, data: any) {
    closeColumnsVisibilityMenu();
    const d = data || currentTableData(tableId);
    if (!d) return;
    const pop = el("div", { class: "page-menu column-menu columns-visibility-menu" });
    pop.addEventListener("mousedown", (e: any) => e.stopPropagation());
    const roCheck = () => currentReadonly() || !!((currentTableData(tableId) || d).locked);
    const curData = () => currentTableData(tableId) || d;
    const curLayout = () => currentColumnLayout(tableId, curData());
    let drag: any = null; // { kind: "item", key } | { kind: "divider" }
    const clearDrop = () => pop.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n: any) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
    const save = async (layout: any) => {
      if (roCheck()) return;
      await saveColumnLayout(tableId, curData(), layout);
      if (columnsMenuEl === pop) draw();
    };
    const dropOnRow = (e: any, idx: any) => {
      e.preventDefault();
      clearDrop();
      if (!drag) return;
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      const defs = curData().column_defs || [];
      const layout = curLayout();
      if (drag.kind === "divider") {
        const vc = after ? idx + 1 : idx;
        drag = null;
        save(setLayoutDivider(layout, defs, vc));
        return;
      }
      const key = drag.key;
      const from = layout.keys.indexOf(key);
      if (from < 0) { drag = null; return; }
      // Final index of the dropped row: the target row's index in the list
      // without the dragged row, plus one when dropped on its lower half.
      const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
      drag = null;
      save(moveColumnInLayout(layout, defs, key, target));
    };
    // Show/hide a property by key (drop on the divider line toggles it: hidden
    // above the line shows at the end of the visible part; visible goes to the
    // top of the hidden part).
    const toggleByKey = (key: any, forceHide: any = null) => {
      const defs = curData().column_defs || [];
      const l = curLayout();
      const def = defs.find((x: any) => x.key === key);
      if (!def) return;
      const visible = l.keys.indexOf(key) < l.visibleCount;
      const hide = forceHide == null ? visible : forceHide;
      const { visible_columns, hidden_columns } = toggleVisibleColumn(defs, l.keys.slice(0, l.visibleCount), l.keys.slice(l.visibleCount), key, hide);
      save(columnLayout(defs, { visible_columns, hidden_columns }));
    };
    const draw = () => {
      const cur = curData();
      const defs = cur.column_defs || [];
      const layout = curLayout();
      const ro = roCheck();
      const rows = [];
      layout.keys.forEach((key: any, idx: any) => {
        if (idx === layout.visibleCount) rows.push(dividerRow(layout));
        const def = defs.find((x: any) => x.key === key);
        if (!def) return;
        const lockedTitle = isTitleColumnDef(def);
        const visible = idx < layout.visibleCount;
        const row = el("div", {
          class: `columns-menu-item menu-row${visible ? " visible" : " hidden"}${lockedTitle ? " locked" : ""}`,
          "data-key": key,
          draggable: ro ? null : "true",
          title: lockedTitle ? "The title column is always shown (drag to reorder)" : (visible ? "Visible — drag below the line to hide" : "Hidden — drag above the line to show"),
          ondragstart: (e: any) => { if (ro) return; drag = { kind: "item", key }; row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
          ondragend: () => { row.classList.remove("dragging"); drag = null; clearDrop(); },
          ondragover: (e: any) => {
            if (ro || !drag) return;
            if (drag.kind === "item" && drag.key === key) return;
            e.preventDefault();
            clearDrop();
            const r = row.getBoundingClientRect();
            row.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top");
          },
          ondragleave: () => row.classList.remove("drag-over-top", "drag-over-bottom"),
          ondrop: (e: any) => dropOnRow(e, idx),
        },
          el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
          el("span", { class: "prop-menu-icon mi" }, columnIcon(def)),
          el("span", { class: "prop-menu-label" }, def.label || def.key),
          lockedTitle ? el("span", { class: "prop-menu-check mi cols-lock", title: "Always shown" }, "lock") : null,
        );
        rows.push(row);
      });
      if (layout.visibleCount >= layout.keys.length) rows.push(dividerRow(layout));
      // Tail drop zone below the line: drop a property here to hide it (or drag
      // the line here to show every property).
      rows.push(el("div", {
        class: "columns-drop-tail",
        title: "Drop a property here to hide it",
        ondragover: (e: any) => { if (roCheck() || !drag) return; e.preventDefault(); e.currentTarget.classList.add("divider-drag-over"); },
        ondragleave: (e: any) => e.currentTarget.classList.remove("divider-drag-over"),
        ondrop: (e: any) => {
          e.preventDefault();
          e.currentTarget.classList.remove("divider-drag-over");
          if (!drag) return;
          const defs = curData().column_defs || [];
          const l = curLayout();
          if (drag.kind === "divider") { drag = null; save(setLayoutDivider(l, defs, l.keys.length)); return; }
          const key = drag.key;
          drag = null;
          toggleByKey(key, true); // hide it (top of the hidden part)
        },
      }, "drop here to hide"));
      if (ro) {
        // read-only: nothing to change
      } else {
        rows.push(el("div", { class: "columns-menu-foot" },
          el("button", { class: "columns-menu-showall", type: "button", title: "Show every property (keep the order)", onmousedown: (e: any) => {
            e.preventDefault(); e.stopPropagation();
            if (roCheck()) return;
            const defs = curData().column_defs || [];
            const l = curLayout();
            save(setLayoutDivider(l, defs, l.keys.length));
          } }, "Show all properties"),
        ));
      }
      pop.replaceChildren(
        el("div", { class: "columns-menu-head" }, "Show / hide properties"),
        el("div", { class: "columns-menu-hint" }, "Above the line: visible (in this order). Below: hidden. Drag to reorder."),
        el("div", { class: "columns-menu-list" }, ...rows),
      );
    };
    const dividerRow = (layout: any) => {
      const ro = roCheck();
      const nVisible = layout.visibleCount;
      return el("div", {
        class: "columns-divider",
        draggable: ro ? null : "true",
        title: "Drag the line to show / hide properties",
        ondragstart: (e: any) => { if (ro) return; drag = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
        ondragend: () => { drag = null; clearDrop(); },
        ondragover: (e: any) => {
          if (ro || !drag || drag.kind !== "item") return;
          e.preventDefault();
          clearDrop();
          // Dropping a property on the line shows it at the end of the visible part.
          e.currentTarget.classList.add("divider-drag-over");
        },
        ondragleave: (e: any) => e.currentTarget.classList.remove("divider-drag-over"),
        ondrop: (e: any) => {
          e.preventDefault();
          clearDrop();
          if (!drag || drag.kind !== "item") { drag = null; return; }
          const key = drag.key;
          drag = null;
          // Dropping on the line shows a hidden property (at the end of the
          // visible part) or hides a visible one (at the top of the hidden part).
          toggleByKey(key);
        },
      },
        el("span", { class: "columns-divider-line" }),
        el("span", { class: "columns-divider-label" }, nVisible > 0 ? `${nVisible} visible · ${layout.keys.length - nVisible} hidden` : "all hidden"),
        el("span", { class: "columns-divider-line" }),
      );
    };
    draw();
    document.body.append(pop);
    columnsMenuEl = pop;
    const r = anchor.getBoundingClientRect();
    pop.style.left = `${Math.round(r.left)}px`;
    pop.style.top = `${Math.round(r.bottom + 4)}px`;
    requestAnimationFrame(() => {
      if (!pop.isConnected) return;
      const mr = pop.getBoundingClientRect();
      if (mr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
      if (mr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
    });
    const onDown = (e: any) => {
      if (!pop.isConnected) { closeColumnsVisibilityMenu(); return; }
      if (e.target.closest?.(".columns-visibility-menu")) return;
      if (e.target.closest?.(".th-columns-btn")) { closeColumnsVisibilityMenu(); e.stopPropagation(); e.preventDefault(); return; }
      closeColumnsVisibilityMenu();
    };
    document.addEventListener("mousedown", onDown, true);
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); closeColumnsVisibilityMenu(); } };
    document.addEventListener("keydown", onKey, true);
    columnsMenuCleanup = () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }

  /** Searchable Tabler icon picker for a database property's icon (stored
   *  as `config.icon` on the column; default is the property type's icon). */
  function openColumnIconPicker(anchor: any, def: any, tableId: any, label: any, after: any = null) {
    document.querySelectorAll(".col-icon-picker").forEach((n: any) => n.remove());
    const r = anchor.getBoundingClientRect();
    const pop = el("div", { class: "prop-popover col-icon-picker", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
    const search = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search icons…" });
    const grid = el("div", { class: "col-icon-grid" });
    const current = def.config && def.config.icon;
    const closeColIconPicker = () => { pop.remove(); document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey, true); };
    const setColumnIcon = async (icon: any) => {
      const cfg: any = { ...(def.config || {}) };
      if (icon) cfg.icon = icon; else delete cfg.icon;
      closeColIconPicker();
      const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
      if (res) { if (after) await after(); else await reloadTable(tableId); }
    };
    const onDown = (e: any) => { if (!pop.isConnected) { closeColIconPicker(); return; } if (e.target.closest?.(".col-icon-picker, .column-menu")) return; closeColIconPicker(); };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); closeColIconPicker(); } };
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const list = (q ? TABLER_ICONS.filter((n: any) => n.includes(q)) : TABLER_ICONS).slice(0, 240);
      grid.replaceChildren(...list.map((n: any) => el("button", {
        class: `col-icon-item mi${n === current ? " on" : ""}`, title: n,
        onmousedown: async (e: any) => { e.preventDefault(); e.stopPropagation(); await setColumnIcon(n); },
      }, n)));
    };
    search.addEventListener("input", draw);
    const resetBtn = el("button", { class: "small-btn", title: "Use the default icon for the property type", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); setColumnIcon(null); } }, "Default icon");
    pop.append(
      el("div", { class: "col-icon-head" }, el("span", { class: "col-icon-title" }, `Icon — ${label}`), resetBtn),
      search,
      grid,
    );
    draw();
    document.body.append(pop);
    requestAnimationFrame(() => {
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
      if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
    });
    setTimeout(() => { document.addEventListener("mousedown", onDown, true); document.addEventListener("keydown", onKey, true); }, 0);
    pop.addEventListener("mousedown", (e: any) => e.stopPropagation());
    search.focus();
  }

  /** "Edit options…": manage a select / multi-select column's option list —
   *  ordered options with color swatches, inline rename (cascades to every row),
   *  delete, reorder (drag or ↑/↓) and add. Stored on the column config. */
  function openEditOptionsDialog(def: any, tableId: any) {
    const overlay = el("div", { class: "confirm-overlay edit-options-overlay" });
    const close = () => overlay.remove();
    let cur = def;
    let palette: any = null;
    const closePalette = () => { palette?.remove(); palette = null; };
    const listEl = el("div", { class: "opt-list" });
    const addInput = el("input", { class: "form-input", type: "text", placeholder: "New option name" });
    let addColor: any = null; // explicit color for the next added option; null = automatic
    let dragFrom = -1;

    const refreshDef = async () => {
      // `table` is a read command: ingest first so the just-written option ops are indexed.
      await dbRequest("ingest", {});
      await loadTable(tableId);
      rerenderMain();
      const fresh = currentTableData(tableId);
      const nd = (fresh?.column_defs || []).find((d: any) => d.id === cur.id);
      if (nd) { cur = nd; titleEl.textContent = `Options — ${cur.label || cur.key}`; }
    };
    const opts = () => (cur.config && Array.isArray(cur.config.options) ? cur.config.options : []);
    // The whole `table` payload is re-read after each write anyway; the config
    // options are also returned by add/rename/reorder commands (`{options}`),
    // so adopt them immediately for the redraw.
    const adoptOptions = (res: any) => {
      const o = res && res.options;
      if (Array.isArray(o)) cur = { ...cur, config: { ...(cur.config || {}), options: o } };
    };

    const openColorPalette = (anchor: any, name: any, color: any) => {
      closePalette();
      const r = anchor.getBoundingClientRect();
      const pop = el("div", { class: "opt-color-pop", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` },
        ...OPTION_COLORS.map((c: any) => el("button", {
          class: `opt-color-swatch pill-color-${c}${c === color ? " on" : ""}`, title: c,
          onmousedown: async (e: any) => {
            e.preventDefault(); e.stopPropagation();
            closePalette();
            const res = await dbRequest("set_column_option_color", { columnId: cur.id, name, color: c });
            if (res) { adoptOptions(res); await refreshDef(); draw(); }
          },
        })));
      document.body.append(pop);
      palette = pop;
      setTimeout(() => {
        const onDown = (e: any) => {
          if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
          if (e.target.closest?.(".opt-color-pop, .opt-swatch-btn")) return;
          closePalette(); document.removeEventListener("mousedown", onDown, true);
        };
        document.addEventListener("mousedown", onDown, true);
      }, 0);
    };

    const draw = () => {
      listEl.replaceChildren();
      const list = opts();
      if (list.length === 0) listEl.append(el("div", { class: "form-hint" }, "No options yet — add one below."));
      list.forEach((o: any, idx: any) => {
        const row = el("div", {
          class: "opt-row",
          draggable: "true",
          ondragstart: (e: any) => { dragFrom = idx; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", o.name); } catch {} row.classList.add("dragging"); },
          ondragend: () => { dragFrom = -1; row.classList.remove("dragging"); listEl.querySelectorAll(".drag-over").forEach((x: any) => x.classList.remove("drag-over")); },
          ondragover: (e: any) => { if (dragFrom >= 0) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; row.classList.add("drag-over"); } },
          ondragleave: () => row.classList.remove("drag-over"),
          ondrop: async (e: any) => {
            e.preventDefault(); row.classList.remove("drag-over");
            const from = dragFrom; dragFrom = -1;
            if (from < 0 || from === idx) return;
            const names = opts().map((x: any) => x.name);
            const [moved] = names.splice(from, 1);
            names.splice(idx, 0, moved);
            const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
            if (res) { adoptOptions(res); await refreshDef(); draw(); }
          },
        },
          el("span", { class: "opt-drag", title: "Drag to reorder" }, "⋮⋮"),
          el("button", {
            class: `opt-swatch-btn pill-color-${o.color || "gray"}`, title: "Background color",
            onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openColorPalette(e.currentTarget, o.name, o.color); },
          }),
          (() => {
            const inp = el("input", { class: "opt-name-input", type: "text", value: o.name, "aria-label": "Option name" });
            const commit = async () => {
              const to = inp.value.trim();
              if (!to || to === o.name) { inp.value = o.name; return; }
              const res = await api.request("rename_column_option", { columnId: cur.id, from: o.name, to });
              if (!res.ok) { showToast(res.error || "Rename failed"); inp.value = o.name; return; }
              adoptOptions(res.result);
              await refreshDef(); draw();
            };
            inp.addEventListener("blur", commit);
            inp.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.preventDefault(); inp.value = o.name; inp.blur(); } });
            return inp;
          })(),
          el("button", { class: "small-btn icon-btn", title: "Move up", disabled: idx === 0 ? "" : null, onclick: async () => {
            const names = opts().map((x: any) => x.name); [names[idx - 1], names[idx]] = [names[idx], names[idx - 1]];
            const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
            if (res) { adoptOptions(res); await refreshDef(); draw(); }
          } }, "↑"),
          el("button", { class: "small-btn icon-btn", title: "Move down", disabled: idx === list.length - 1 ? "" : null, onclick: async () => {
            const names = opts().map((x: any) => x.name); [names[idx + 1], names[idx]] = [names[idx], names[idx + 1]];
            const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
            if (res) { adoptOptions(res); await refreshDef(); draw(); }
          } }, "↓"),
          el("button", { class: "small-btn icon-btn danger-btn", title: "Delete option (removed from every page)", onclick: async () => {
            const res = await api.request("delete_column_option", { columnId: cur.id, name: o.name });
            if (!res.ok) { showToast(res.error || "Delete failed"); return; }
            adoptOptions(res.result);
            await refreshDef(); draw();
          } }, "✕"),
        );
        listEl.append(row);
      });
      // Legacy values used by rows that are not in the stored option list yet.
      const label = cur.label || cur.key;
      const rows = currentTableData(tableId)?.rows || [];
      const unlisted = unlistedOptionValues(rows, label, list);
      if (unlisted.length > 0) {
        listEl.append(el("div", { class: "opt-unlisted-head" }, "Used in pages but not in the list"));
        for (const name of unlisted) {
          listEl.append(el("div", { class: "opt-row" },
            el("span", { class: "opt-drag", style: "visibility:hidden" }, "⋮⋮"),
            propertyPill(name),
            el("span", { class: "opt-name-input", style: "flex:1" }, name),
            el("button", { class: "small-btn", title: "Add to the option list", onclick: async () => {
              const res = await api.request("add_column_option", { columnId: cur.id, name });
              if (!res.ok) { showToast(res.error || "Add failed"); return; }
              adoptOptions(res.result); await refreshDef(); draw();
            } }, "Add"),
          ));
        }
      }
      syncAddSwatch();
    };
    const addSwatch = el("button", {
      type: "button", class: "opt-swatch-btn", title: "Color for the new option",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openAddColorPalette(e.currentTarget); },
    });
    const syncAddSwatch = () => {
      const auto = nextOptionColor(opts());
      const shown = addColor || auto;
      addSwatch.className = `opt-swatch-btn pill-color-${shown}`;
      addSwatch.title = addColor
        ? `New option color: ${addColor} (click to change)`
        : `Automatic color: ${auto} (first unused or least-used — click to pick)`;
    };
    const openAddColorPalette = (anchor: any) => {
      closePalette();
      const r = anchor.getBoundingClientRect();
      const choose = (c: any) => { addColor = c; closePalette(); syncAddSwatch(); };
      const pop = el("div", { class: "opt-color-pop opt-color-pop-add", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` },
        el("button", {
          class: `opt-color-swatch opt-auto-swatch${addColor == null ? " on" : ""}`,
          title: "Automatic (first unused color, else least-used)",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); choose(null); },
        }, "A"),
        ...OPTION_COLORS.map((c: any) => el("button", {
          class: `opt-color-swatch pill-color-${c}${addColor === c ? " on" : ""}`, title: c,
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); choose(c); },
        })),
      );
      document.body.append(pop);
      palette = pop;
      setTimeout(() => {
        const onDown = (e: any) => {
          if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
          if (e.target.closest?.(".opt-color-pop, .opt-swatch-btn")) return;
          closePalette(); document.removeEventListener("mousedown", onDown, true);
        };
        document.addEventListener("mousedown", onDown, true);
      }, 0);
    };
    const add = async () => {
      const name = addInput.value.trim();
      if (!name) return;
      const args: any = { columnId: cur.id, name };
      if (addColor) args.color = addColor;
      const res = await api.request("add_column_option", args);
      if (!res.ok) { showToast(res.error || "Add failed"); return; }
      addInput.value = "";
      addColor = null;
      adoptOptions(res.result);
      await refreshDef(); draw();
      addInput.focus();
    };
    addInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") close(); });
    const titleEl = el("h3", {}, `Options — ${cur.label || cur.key}`);
    const dialog = el("div", { class: "confirm-dialog edit-options-dialog" },
      titleEl,
      el("p", { class: "form-hint" }, "Rename an option to rename it on every page. Click a color square to pick any color (colors can repeat); new options get the first unused color, or the least-used one when all are taken. Drag or use ↑/↓ to reorder. Deleting removes it from every page."),
      listEl,
      el("div", { class: "customize-add-row" }, addInput, addSwatch, el("button", { class: "small-btn primary", onclick: add }, "Add option")),
      el("div", { class: "form-actions" }, el("button", { class: "small-btn", onclick: close }, "Done")),
    );
    draw();
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) { closePalette(); close(); } });
    document.body.append(overlay);
    addInput.focus();
  }

  /** Rollup setup dialog: pick the relation property to source from, the
   *  property to get on the related table, the aggregate (List default) and the
   *  list display (Inline / Multiple lines). Used for a new column (`columnDef`
   *  absent → add_column) or an existing one (update_column). */
  async function openRollupSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null, onClose = null }: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => { overlay.remove(); if (onClose) onClose(); };
    const tablesRes = await api.request("tables");
    const tables = (tablesRes.ok ? tablesRes.result.tables || [] : []);
    const sourceTableId = realTableId(tableId);
    const sources = rollupSources(sourceTableId, tables);
    if (sources.length === 0) {
      showToast("Add a relation column first");
      close();
      return;
    }
    const cur = columnDef ? rollupConfig(columnDef) : null;
    const curTable = tables.find((t: any) => t.id === sourceTableId);
    const sourceName = curTable?.name || "Untitled";
    const sourceSel = el("select", { class: "form-input" });
    const fieldSel = el("select", { class: "form-input" });
    const aggSel = el("select", { class: "form-input" },
      ...["list", "count", "sum", "min", "max", "avg"].map((a: any) => el("option", { value: a, selected: (cur?.aggregate || "list") === a }, a === "list" ? "List (default)" : a[0].toUpperCase() + a.slice(1))));
    const displaySel = el("select", { class: "form-input" },
      ...[["inline", "Inline"], ["lines", "Multiple lines"]].map(([v, l]: any) => el("option", { value: v, selected: (cur?.display || "inline") === v }, l)));
    const displayHost = el("label", { class: "form-label" }, "List display", displaySel);
    const fieldHost = el("label", { class: "form-label" }, "Property to get", fieldSel);
    const errorEl = el("div", { class: "form-warning", role: "alert" });

    // Prefill from the column's existing rollup config when it names a source.
    const sourceIndex = () => {
      const want = cur ? sources.findIndex((s: any) => s.key === cur.relation && (!cur.direction || s.direction === cur.direction)) : -1;
      return want >= 0 ? want : 0;
    };
    const drawSources = () => {
      sourceSel.replaceChildren(...sources.map((s: any, i: any) => el("option", { value: String(i), selected: i === sourceIndex() },
        `${s.label} (${s.tableName || s.tableId}${s.direction === "forward" ? "" : " → this table"})`)));
    };
    const currentSource = (): any => sources[Number(sourceSel.value)] || sources[0];
    const drawFields = () => {
      const src = currentSource();
      const fields = rollupFieldOptions(src, tables);
      const want = cur && cur.target_field;
      const idx = want ? fields.findIndex((f: any) => f.key === want) : -1;
      fieldSel.replaceChildren(...fields.map((f: any, i: any) => el("option", { value: f.key, selected: i === (idx >= 0 ? idx : 0) }, f.label || f.key)));
    };
    const drawControlVisibility = () => {
      const isCount = aggSel.value === "count";
      fieldHost.style.display = isCount ? "none" : "";
      displayHost.style.display = aggSel.value === "list" ? "" : "none";
    };
    drawSources();
    drawFields();
    drawControlVisibility();
    sourceSel.addEventListener("change", drawFields);
    aggSel.addEventListener("change", drawControlVisibility);

    const submit = async () => {
      errorEl.textContent = "";
      const src = currentSource();
      const aggregate = aggSel.value;
      const rollup: any = { relation: src.key, direction: src.direction, aggregate, display: displaySel.value };
      if (aggregate !== "count") {
        const field = fieldSel.value;
        if (!field) { errorEl.textContent = "Pick a property to get."; return; }
        rollup.target_field = field;
      }
      if (!columnDef) {
        const key = columnKeyFor(label, existingKeys);
        const payload: any = { tableId, key, label, field_type: "rollup", config: { prop_type: "rollup", rollup } };
        let r = await apiTableRequest("add_column", payload);
        if (!r.ok && /already exists/.test(String(r.error || ""))) {
          payload.key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
          r = await apiTableRequest("add_column", payload);
        }
        if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
      } else {
        const cfg: any = { ...(columnDef.config || {}), prop_type: "rollup", rollup };
        const r = await api.request("update_column", { columnId: columnDef.id, field_type: "rollup", config: cfg });
        if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
      }
      close();
      if (onDone) await onDone();
    };

    overlay.append(el("div", { class: "confirm-dialog rollup-setup-dialog" },
      el("h3", {}, columnDef ? `Rollup — ${columnDef.label || columnDef.key}` : `Rollup — ${label}`),
      el("label", { class: "form-label" }, "Relation property", sourceSel),
      fieldHost,
      el("label", { class: "form-label" }, "Aggregate", aggSel),
      displayHost,
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: submit }, columnDef ? "Save" : "Create rollup"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
    document.body.append(overlay);
    sourceSel.focus();
    void sourceName;
  }

  /** Formula editor dialog (new Formula column or editing an existing one):
   *  a code-style highlighted multi-line expression editor with line numbers,
   *  indentation keys and context-aware autocomplete, plus a live preview, a
   *  list of the database's properties to insert (`prop("Label")`) and, on
   *  wide screens, a documentation column. */
  async function openFormulaDialog({ tableId, def = null, label = "Formula", existingKeys = [], rowPageId = null, onDone = null }: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const acList = el("div", { class: "formula-autocomplete", role: "listbox", hidden: "" });
    let acState: any = null;
    let exprInput: any = null;
    function closeFormulaAutocomplete() {
      acState = null;
      acList.hidden = true;
      acList.replaceChildren();
    }
    function onAcDocDown(e: any) {
      if (!acList.isConnected) return;
      if (e.target === exprInput || e.target.closest?.(".formula-autocomplete")) return;
      closeFormulaAutocomplete();
    }
    const close = () => {
      closeFormulaAutocomplete();
      acList.remove();
      overlay.remove();
      document.removeEventListener("mousedown", onAcDocDown, true);
    };
    const cur = def && def.config && def.config.formula && typeof def.config.formula === "object" ? def.config.formula : {};
    exprInput = el("textarea", {
      class: "formula-input", rows: "12", spellcheck: "false", wrap: "off",
      autocomplete: "off", autocapitalize: "off",
      placeholder: 'e.g. upper(Stage) + ": " + format(Amount * 2)',
    });
    exprInput.value = cur.expr || "";
    const exprGutter = el("pre", { class: "formula-gutter", "aria-hidden": "true" });
    const exprHighlight = el("pre", { class: "formula-hl", "aria-hidden": "true" });
    const formulaCode = el("div", { class: "formula-code" },
      exprGutter,
      el("div", { class: "formula-code-main" }, exprHighlight, exprInput),
    );
    const errorEl = el("div", { class: "formula-error", role: "alert" });
    const previewEl = el("div", { class: "formula-preview" });
    // Sample row for the preview: the row page's row, or the first loaded row.
    let sampleTable = realTableId(tableId), sampleRow = null;
    const sel = state.selection;
    const openTableData = currentTableData(tableId);
    if (sel.kind === "page" && sel.data && sel.data.row) {
      sampleTable = sel.data.row.table_id || realTableId(tableId);
      sampleRow = sel.data.row.row_id || null;
    } else if (openTableData && Array.isArray(openTableData.rows) && openTableData.rows.length) {
      sampleRow = openTableData.rows[0].id || null;
    }
    // The table's properties (for insertion, highlighting and autocomplete):
    // prefer the open table data; fall back to loading the table.
    let defs = openTableData ? openTableData.column_defs || [] : [];
    if (sel.kind === "page" && sel.data && sel.data.row) defs = sel.data.row_properties || [];
    if (!defs.length && sampleTable) {
      const r = await api.request("table", { tableId: sampleTable, raw: true });
      if (r.ok) defs = r.result.column_defs || [];
    }
    function updateFormulaGutter() {
      const count = Math.max(1, exprInput.value.split("\n").length);
      const lines = [];
      for (let i = 1; i <= count; i++) lines.push(String(i));
      exprGutter.textContent = lines.join("\n");
      exprGutter.scrollTop = exprInput.scrollTop;
    }
    const refreshFormulaHighlight = () => {
      exprHighlight.innerHTML = highlightFormula(exprInput.value, defs);
      updateFormulaGutter();
      exprHighlight.scrollTop = exprInput.scrollTop;
      exprHighlight.scrollLeft = exprInput.scrollLeft;
    };
    const syncFormulaScroll = () => {
      exprHighlight.scrollTop = exprInput.scrollTop;
      exprHighlight.scrollLeft = exprInput.scrollLeft;
      exprGutter.scrollTop = exprInput.scrollTop;
      if (acState) positionFormulaAutocomplete();
    };
    exprInput.addEventListener("scroll", syncFormulaScroll);
    const insertAtCursor = (text: any) => {
      const start = exprInput.selectionStart ?? exprInput.value.length;
      const end = exprInput.selectionEnd ?? exprInput.value.length;
      exprInput.value = exprInput.value.slice(0, start) + text + exprInput.value.slice(end);
      const pos = start + text.length;
      exprInput.focus();
      exprInput.setSelectionRange(pos, pos);
      closeFormulaAutocomplete();
      refreshFormulaHighlight();
      schedulePreview();
    };
    let previewSeq = 0;
    let previewTimer = 0;
    const runPreview = async () => {
      const expr = exprInput.value.trim();
      if (!expr) { previewEl.textContent = ""; errorEl.textContent = ""; return; }
      const seq = ++previewSeq;
      const r = await api.request("eval_formula", { tableId: sampleTable || "", rowId: sampleRow || "", expr });
      if (seq !== previewSeq) return;
      if (!r.ok) { errorEl.textContent = r.error || "invalid formula"; previewEl.textContent = ""; return; }
      errorEl.textContent = "";
      previewEl.replaceChildren(el("span", { class: "formula-preview-label" }, "Preview: "), el("span", { class: "formula-preview-value" }, r.result.display === "" ? "—" : String(r.result.display)), el("span", { class: "formula-preview-type" }, ` (${r.result.type})`));
    };
    const schedulePreview = () => { clearTimeout(previewTimer); previewTimer = setTimeout(runPreview, 160) as any; };

    function positionFormulaAutocomplete() {
      if (!exprInput || acList.hidden) return;
      const rect = exprInput.getBoundingClientRect();
      const cs = getComputedStyle(exprInput);
      const lineHeight = parseFloat(cs.lineHeight) || 20;
      const padLeft = parseFloat(cs.paddingLeft) || 12;
      const padTop = parseFloat(cs.paddingTop) || 10;
      let charW = (parseFloat(cs.fontSize) || 13) * 0.6;
      try {
        const pfa: any = positionFormulaAutocomplete;
        const canvas = pfa._canvas || (pfa._canvas = document.createElement("canvas"));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const measured = ctx.measureText("M").width;
          if (measured > 0) charW = measured;
        }
      } catch { /* use the approximation */ }
      const caret = exprInput.selectionStart ?? exprInput.value.length;
      const before = exprInput.value.slice(0, caret);
      const lines = before.split("\n");
      const row = lines.length - 1;
      const col = lines[lines.length - 1].length;
      const left = Math.max(8, Math.min(window.innerWidth - 8, rect.left + padLeft + col * charW - exprInput.scrollLeft));
      const top = rect.top + padTop + (row + 1) * lineHeight - exprInput.scrollTop;
      acList.style.left = `${Math.round(left)}px`;
      acList.style.top = `${Math.round(top)}px`;
      const self = acList;
      requestAnimationFrame(() => {
        if (self.hidden) return;
        const r = self.getBoundingClientRect();
        if (r.right > window.innerWidth - 8) self.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
        if (r.bottom > window.innerHeight - 8) {
          const above = rect.top + padTop + row * lineHeight - exprInput.scrollTop - r.height - 4;
          self.style.top = `${Math.max(8, above)}px`;
        }
      });
    }
    function drawFormulaAutocomplete() {
      if (!acState || !acState.items.length) { closeFormulaAutocomplete(); return; }
      acList.replaceChildren(...acState.items.map((item: any, idx: any) => el("button", {
        class: `formula-ac-item${idx === acState.index ? " active" : ""}`,
        type: "button", role: "option",
        "aria-selected": idx === acState.index ? "true" : "false",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); applyFormulaCompletion(item); },
      },
        el("span", { class: "formula-ac-kind" }, item.kind === "method" ? "method" : item.kind === "property" ? "prop" : item.kind === "function" ? "fn" : "kw"),
        el("span", { class: "formula-ac-label" }, item.label),
        el("span", { class: "formula-ac-detail" }, item.detail || ""),
      )));
      acList.hidden = false;
      positionFormulaAutocomplete();
      acList.querySelector(".formula-ac-item.active")?.scrollIntoView?.({ block: "nearest" });
    }
    function applyFormulaCompletion(item: any) {
      if (!item || !acState) return;
      const { from, to } = acState;
      const insert = item.insertText ?? item.label;
      const offset = Number.isFinite(item.cursorOffset) ? item.cursorOffset : insert.length;
      exprInput.value = exprInput.value.slice(0, from) + insert + exprInput.value.slice(to);
      const pos = from + offset;
      exprInput.focus();
      exprInput.setSelectionRange(pos, pos);
      closeFormulaAutocomplete();
      refreshFormulaHighlight();
      schedulePreview();
    }
    function updateFormulaAutocomplete(explicit: any = false) {
      const pos = exprInput.selectionStart ?? exprInput.value.length;
      const res = autocompleteFormula(exprInput.value, pos, defs, { explicit });
      if (!res || !res.items.length) { closeFormulaAutocomplete(); return; }
      acState = { items: res.items, index: 0, from: res.from, to: res.to, context: res.context };
      drawFormulaAutocomplete();
    }
    function moveFormulaAutocomplete(delta: any) {
      if (!acState || !acState.items.length) return;
      const n = acState.items.length;
      acState.index = ((acState.index + delta) % n + n) % n;
      drawFormulaAutocomplete();
    }

    exprInput.addEventListener("input", () => {
      refreshFormulaHighlight();
      updateFormulaAutocomplete(false);
      schedulePreview();
    });
    exprInput.addEventListener("keydown", (e: any) => {
      if (acState) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          moveFormulaAutocomplete(e.key === "ArrowDown" ? 1 : -1);
          return;
        }
        if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
          const item = acState.items[acState.index];
          if (item) {
            e.preventDefault();
            applyFormulaCompletion(item);
            return;
          }
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeFormulaAutocomplete();
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
        e.preventDefault();
        updateFormulaAutocomplete(true);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const next = indentFormula(exprInput.value, exprInput.selectionStart ?? 0, exprInput.selectionEnd ?? 0, e.shiftKey, "  ");
        exprInput.value = next.value;
        exprInput.setSelectionRange(next.start, next.end);
        refreshFormulaHighlight();
        schedulePreview();
        return;
      }
      if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const next = autoIndentEnter(exprInput.value, exprInput.selectionStart ?? 0, exprInput.selectionEnd ?? 0, "  ");
        exprInput.value = next.value;
        exprInput.setSelectionRange(next.start, next.end);
        refreshFormulaHighlight();
        schedulePreview();
        return;
      }
      if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    const propTypeLabel = (d: any) => {
      const pt = propTypeForColumn(d);
      return (PROPERTY_TYPES.find((t: any) => t.id === pt)?.label) || pt;
    };
    const propBtns = defs.map((d: any) => {
      const name = d.label || d.key;
      const typeLabel = propTypeLabel(d);
      const title = `${name} · ${typeLabel} — insert prop("${name}")`;
      return el("button", {
        class: "formula-prop-btn", type: "button", title,
        "data-type": typeLabel, "aria-label": title,
        onmousedown: (e: any) => { e.preventDefault(); insertAtCursor(`prop("${name.replace(/"/g, '\\"')}")`); },
      }, name);
    });
    const save = async () => {
      errorEl.textContent = "";
      const expr = exprInput.value.trim();
      if (!expr) { errorEl.textContent = "Enter a formula expression."; exprInput.focus(); return; }
      const cfg: any = { ...(def && def.config ? def.config : {}), prop_type: "formula", formula: { expr } };
      delete cfg.rollup;
      let r;
      if (def) {
        r = await api.request("update_column", { columnId: def.id, field_type: "formula", config: cfg });
      } else {
        const key = columnKeyFor(label, existingKeys);
        r = await apiTableRequest("add_column", { tableId, key, label, field_type: "formula", config: cfg });
      }
      if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
      close();
      if (onDone) await onDone(r.result);
    };
    const formulaAiBox = createAiAssistBox({
      kind: "formula",
      hint: "Describe the calculation in plain language; AI writes the expression for you to review before saving.",
      placeholder: "e.g. Remaining budget as a percentage rounded to one decimal, or days until the due date",
      buttonLabel: "Write with AI",
      context: () => buildFormulaAiContext({ tableId, def, defs, sel, openTableData, sampleTable, sampleRow }),
      getCurrent: () => exprInput.value.trim(),
      onApply: (content: any) => {
        const parsed = parseFormulaAssistResponse(content);
        if (!parsed.ok) throw new Error(parsed.error || "Could not parse the AI formula.");
        exprInput.value = parsed.formula;
        refreshFormulaHighlight();
        updateFormulaAutocomplete(false);
        schedulePreview();
        exprInput.focus();
        const end = exprInput.value.length;
        exprInput.setSelectionRange(end, end);
      },
    });
    const formulaDocs = el("div", { class: "formula-docs" },
      el("div", { class: "formula-sec-title" }, "Documentation"),
      el("div", { class: "formula-doc-list" },
        ...FORMULA_DOC_SECTIONS.map((sec: any) => el("section", { class: "formula-doc-section" },
          el("div", { class: "formula-doc-title" }, sec.title),
          ...sec.items.map((item: any) => el("div", { class: "formula-doc-item" },
            el("code", { class: "formula-doc-syntax" }, item.syntax),
            el("div", { class: "formula-doc-text" }, item.text),
          )),
        )),
      ),
    );
    overlay.append(el("div", { class: "confirm-dialog formula-dialog" },
      el("h3", {}, `Formula — ${label}`),
      el("div", { class: "formula-layout" },
        el("div", { class: "formula-props" },
          el("div", { class: "formula-sec-title" }, "Properties"),
          propBtns.length ? el("div", { class: "formula-prop-list" }, ...propBtns) : el("div", { class: "form-hint" }, "No properties yet."),
        ),
        el("div", { class: "formula-main" },
          el("div", { class: "formula-sec-title" }, "Expression"),
          formulaAiBox,
          formulaCode,
          errorEl,
          previewEl,
        ),
        formulaDocs,
      ),
      el("div", { class: "form-hint formula-hint" },
        "Operators: + - * / % ^, == != > >= < <=, and/or/not, ternary ? : . Properties: prop(\"Name\") or the property name. Relations: prop(\"Rel\").first().Prop, map(Rel, current.title). Functions: if, ifs, empty, length, upper, lower, trim, substring, contains, test, match, replace, replaceAll, repeat, format, toNumber, add/subtract/multiply/divide/mod/pow, min, max, sum, mean, median, abs, round, ceil, floor, sqrt, now, today, parseDate, dateAdd, dateSubtract, dateBetween, year/month/date/day/hour/minute, formatDate, first, last, at, slice, concat, sort, reverse, join, split, unique, includes, find, findIndex, filter, some, every, map, flat, let, lets."),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: save }, def ? "Save" : "Create formula"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    document.body.append(acList);
    document.addEventListener("mousedown", onAcDocDown, true);
    refreshFormulaHighlight();
    exprInput.focus();
    requestAnimationFrame(syncFormulaScroll);
    if (exprInput.value.trim()) schedulePreview();
  }

  /** Configure the rollup on an existing column (column menu). */
  function openRollupDialog(def: any, tableId: any) {
    return openRollupSetupDialog({
      tableId,
      columnDef: def,
      onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); },
    });
  }

  /** Row hover controls: shown at the left edge of the hovered row (like block
   *  controls); the ⋮⋮ handle opens the row menu popover. */
  return {
    openRelationSetupDialog, openRelationOptionsDialog, openChangeColumnTypeDialog, openColumnMenu,
    closeColumnsVisibilityMenu, openColumnsVisibilityMenu, openColumnIconPicker, openEditOptionsDialog,
    openRollupSetupDialog, openFormulaDialog, openRollupDialog,
  };
}
