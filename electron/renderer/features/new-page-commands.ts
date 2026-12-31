// New-page menu, element creation, SQL query, reference/relation pickers,
// inline database config mutations, table requests and add-column dialog.
import { isElementLocked } from "../workspace-ui.js";
import { normalizePageLayout, insertPageLayoutProperty } from "../property-layout-model.js";
import { filterIsEmpty, applyFilter, isTitleColumnDef } from "../filter-model.js";
import { SLIDES_PAGE_TYPE, defaultSlidesBlocks } from "../slides-model.js";
import { QUIZ_PAGE_TYPE, defaultQuizBlocks } from "../quiz-model.js";
import { relationExtras } from "../relation-model.js";
import { columnSpecFor, columnKeyFor } from "../properties-model.js";
import { emptyDrawing, serializeDrawingBlock } from "../drawing-model.js";
import { parseInlineConfig, serializeInlineConfig, upsertInlineView, deleteInlineView, setInlineActiveView, reorderInlineViews, updateInlineViewOptions, inlineViewOptions } from "../inline-database.js";
import { defaultButtonConfig, normalizeButtonConfig } from "../button-model.js";
import type { ElBuilder } from "./types.js";

export interface NewPageCommandsContext {
  state: any;
  api: any;
  currentButtonContext: any;
  currentReadonly: any;
  el: ElBuilder;
  findInlineBlockInPage: any;
  findInlineKeyForViewId: any;
  isInlineKey: any;
  loadInlineTable: any;
  loadTable: any;
  openButtonEditor: any;
  openElement: any;
  openFormulaDialog: any;
  openIdSetupDialog: any;
  openRelationSetupDialog: any;
  openRollupSetupDialog: any;
  propertyTypeList: any;
  realTableId: any;
  recordPageHistory: any;
  refresh: any;
  refreshSidebarItems: any;
  reload: any;
  reloadRowPage: any;
  render: any;
  rerenderMain: any;
  savePageLayout: any;
  savePageRequest: any;
  showToast: any;
  getBodySaveTimer: () => any;
  getTypeByIdLabel: () => any;
}

export function createNewPageCommandsFeature(ctx: NewPageCommandsContext) {
  const { state, api, currentButtonContext, currentReadonly, el, findInlineBlockInPage, findInlineKeyForViewId, isInlineKey, loadInlineTable, loadTable, openButtonEditor, openElement, openFormulaDialog, openIdSetupDialog, openRelationSetupDialog, openRollupSetupDialog, propertyTypeList, realTableId, recordPageHistory, refresh, refreshSidebarItems, reload, reloadRowPage, render, rerenderMain, savePageLayout, savePageRequest, showToast, getBodySaveTimer, getTypeByIdLabel } = ctx;
  let newPageMenu: any = null; // { pop, keys: Map<key, fn>, index, items }
  function closeNewPageMenu() {
    newPageMenu?.pop?.remove();
    newPageMenu = null;
  }

  /**
   * "+ New page" popover: an empty page needs to know what it is — a page or a
   * database. (Page templates will join this menu later.)
   * `anchor` may be a button element or a rect. Opens from the button, keyboard
   * shortcut (Ctrl/Cmd+N), or the "New page" menu; keys P / D / arrows / Enter
   * also work while it is open.
   */
  function openNewPageMenu(evOrAnchor: any, opts: any = {}) {
    if (evOrAnchor?.preventDefault) evOrAnchor.preventDefault();
    closeNewPageMenu();
    const section = (opts && opts.section) || null;
    const r = evOrAnchor?.getBoundingClientRect?.() || evOrAnchor?.currentTarget?.getBoundingClientRect?.() || { left: 14, top: 90, bottom: 112 };
    const pop = el("div", { class: "sidebar-menu new-page-menu", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
    const choose = (kind: any) => { closeNewPageMenu(); createElement(kind, section ? { section } : {}); };
    const items = [
      { key: "p", label: "Page", hint: "A blank page with blocks", hintKey: "P", fn: () => choose("page") },
      { key: "d", label: "Database", hint: "A table of pages", hintKey: "D", fn: () => choose("database") },
      { key: "r", label: "Drawing", hint: "A drawing canvas", hintKey: "R", fn: () => choose("drawing") },
      { key: "s", label: "Slides", hint: "A presentation split by ---", hintKey: "S", fn: () => choose("slides") },
      { key: "q", label: "Quiz", hint: "A markdown quiz with live LAN play", hintKey: "Q", fn: () => choose("quiz") },
    ];
    const buttons = items.map((it: any) =>
      el("button", { class: "sidebar-menu-item", onmousedown: (e: any) => { e.preventDefault(); it.fn(); } },
        el("span", { class: "new-page-item-label" }, it.label, el("kbd", { class: "new-page-kbd" }, it.hintKey)),
        el("span", { class: "new-page-item-hint" }, it.hint)));
    pop.append(el("div", { class: "new-page-menu-head" }, "New page"), ...buttons);
    document.body.append(pop);
    const state = { pop, index: 0 };
    const highlight = () => buttons.forEach((b: any, i: any) => b.classList.toggle("active", i === state.index));
    highlight();
    newPageMenu = {
      pop,
      onKey: (e: any) => {
        const k = e.key.toLowerCase();
        if (k === "escape") { e.preventDefault(); closeNewPageMenu(); return; }
        if (k === "arrowdown" || k === "arrowup") {
          e.preventDefault();
          state.index = (state.index + (k === "arrowdown" ? 1 : items.length - 1)) % items.length;
          highlight();
          return;
        }
        if (k === "enter") { e.preventDefault(); items[state.index]?.fn?.(); return; }
        const it = items.find((x: any) => x.key === k);
        if (it) { e.preventDefault(); it.fn(); }
      },
    };
    const onDown = (e: any) => {
      if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
      if (e.target.closest?.(".new-page-menu, .new-page-btn, .sidebar-newpage, .sidebar-section-plus")) return;
      closeNewPageMenu();
      document.removeEventListener("mousedown", onDown, true);
    };
    setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
  }

  const DEFAULT_SLIDES_ICON = "material:slideshow";
  const DEFAULT_QUIZ_ICON = "material:users-question";

  async function createElement(kind: any, opts: any = {}) {
    const isDrawing = kind === "drawing";
    const isSlides = kind === "slides";
    const isQuiz = kind === "quiz";
    const apiKind = isDrawing || isSlides || isQuiz ? "page" : kind;
    const title = isDrawing ? "Untitled drawing" : isSlides ? "Untitled slides" : isQuiz ? "Untitled quiz" : kind === "page" ? "Untitled" : "Untitled database";
    const r = await api.request("create", { kind: apiKind, title });
    if (!r.ok) {
      state.queryError = r.error;
      render();
      return;
    }
    if (opts.section) {
      // Put the new element in the sidebar section it was created from.
      await api.request("set_element_section", { kind: apiKind, id: r.result.id, section: opts.section });
    }
    if (isDrawing) {
      const initial = serializeDrawingBlock(emptyDrawing());
      const save = await savePageRequest( { id: r.result.id, title, blocks: [{ type: "drawing", text: initial }] });
      if (!save.ok) { showToast(save.error || "Could not create drawing"); return; }
    }
    if (isSlides) {
      const save = await savePageRequest( { id: r.result.id, title, blocks: defaultSlidesBlocks(), properties: { page_type: SLIDES_PAGE_TYPE, icon: DEFAULT_SLIDES_ICON } });
      if (!save.ok) { showToast(save.error || "Could not create slides page"); return; }
    }
    if (isQuiz) {
      const save = await savePageRequest( { id: r.result.id, title, blocks: defaultQuizBlocks(), properties: { page_type: QUIZ_PAGE_TYPE, icon: DEFAULT_QUIZ_ICON } });
      if (!save.ok) { showToast(save.error || "Could not create quiz page"); return; }
    }
    await reload();
    if (isQuiz) {
      state.quizEditPageId = r.result.id;
      state.__lastQuizPageId = r.result.id;
    }
    await openElement(apiKind, r.result.id);
  }

  /** Change a page between the normal Document type and Slides. */
  async function setPageType(pageId: any, pageType: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return;
    if (currentReadonly() || isElementLocked(sel.data)) { showToast("This page is read-only"); return; }
    const d = sel.data;
    const nextType = pageType === SLIDES_PAGE_TYPE ? SLIDES_PAGE_TYPE : pageType === QUIZ_PAGE_TYPE ? QUIZ_PAGE_TYPE : null;
    const props = d.properties || {};
    const hasCustomIcon = !!(props.icon || props.icon_image);
    let iconPatch: string | null | undefined;
    if (nextType === SLIDES_PAGE_TYPE && !hasCustomIcon) iconPatch = DEFAULT_SLIDES_ICON;
    else if (nextType === QUIZ_PAGE_TYPE && !hasCustomIcon) iconPatch = DEFAULT_QUIZ_ICON;
    else if (!nextType && !props.icon_image && (props.icon === DEFAULT_SLIDES_ICON || props.icon === DEFAULT_QUIZ_ICON)) iconPatch = null;
    const res = await savePageRequest( {
      id: pageId,
      title: d.title || "",
      blocks: d.blocks || [],
      properties: { page_type: nextType, ...(iconPatch !== undefined ? { icon: iconPatch } : {}) },
    });
    if (!res || !res.ok) { showToast(`Page type failed: ${(res && res.error) || "unknown error"}`); return; }
    if (!d.properties) d.properties = {};
    if (nextType) d.properties.page_type = nextType; else delete d.properties.page_type;
    if (iconPatch === null) delete d.properties.icon;
    else if (typeof iconPatch === "string") d.properties.icon = iconPatch;
    state.quizEditPageId = nextType === QUIZ_PAGE_TYPE ? pageId : null;
    state.__lastQuizPageId = nextType === QUIZ_PAGE_TYPE ? pageId : null;
    await refresh();
    rerenderMain();
    showToast(nextType ? `Page type: ${nextType === SLIDES_PAGE_TYPE ? "Slides" : "Quiz"}` : "Page type: Document");
  }

  async function runQuery() {
    const r = await api.request("query", { sql: state.queryText });
    if (r.ok) {
      state.queryResult = r.result;
      state.queryError = "";
    } else {
      state.queryError = r.error;
      state.queryResult = null;
    }
    render();
  }

  function renderValue(val: any) {
    if (val == null) return el("td", { class: "empty" }, "—");
    if (Array.isArray(val)) {
      return el("td", {}, ...val.map((x: any) => el("span", { class: "chip" }, String(x))));
    }
    return el("td", {}, typeof val === "object" ? JSON.stringify(val) : String(val));
  }

  // ---------------------------------------------------------------------------
  // Database view editing (Phase 2): columns, rows, cells.
  // `table` returns `column_defs` (id/key/label/field_type/config) and rows with
  // their `id`. Edits call the mutation commands and reload the table.
  // ---------------------------------------------------------------------------

  /** Resolve a label (as used in `rows` keys) to its column definition. */
  function columnDefByLabel(defs: any, label: any) {
    return (defs || []).find((d: any) => d.label === label || d.key === label) || null;
  }

  /** Candidate targets for an edge_ref picker: active refs from all tables/pages,
   *  or only the rows of `tableId` when the relation targets a database. */
  async function refCandidates(tableId: any = null) {
    // Active pages + live rows are in `refs`; rows' titles are best-effort, so
    // show the title if present else the id.
    const esc = (v: any) => String(v).replaceAll("'", "''");
    const where = tableId
      ? `active = 1 AND deleted = 0 AND kind = 'row' AND table_id = '${esc(tableId)}'`
      : "active = 1 AND deleted = 0";
    const r = await api.request("query", { sql: `SELECT entity_id, kind, table_id, title FROM refs WHERE ${where} ORDER BY title COLLATE NOCASE` });
    if (!r.ok) return [];
    return r.result.rows || [];
  }

  /** Candidate items for a relation picker, optionally limited to a target
   *  database's rows with a filter tree and augmented with chosen display
   *  properties (`displayProperties`: target column keys, e.g. level, title).
   *  Returns refs-shaped items `{entity_id, kind, table_id, title, extras}`. */
  async function relationPickerCandidates(tableId: any, displayProperties: any, filter: any) {
    const props = Array.isArray(displayProperties) ? displayProperties.filter((k: any) => typeof k === "string" && k) : [];
    const hasFilter = !!(filter && !filterIsEmpty(filter));
    if (!tableId || (props.length === 0 && !hasFilter)) {
      const rows = await refCandidates(tableId);
      return rows.map((r: any) => ({ entity_id: r.entity_id, kind: r.kind, table_id: r.table_id, title: r.title, extras: [] }));
    }
    const res = await api.request("table", { tableId, raw: true });
    if (!res.ok) return [];
    const defs = res.result.column_defs || [];
    const labelOf = (key: any) => { const d = defs.find((x: any) => x.key === key); return d ? (d.label || d.key) : key; };
    const titleDef = defs.find(isTitleColumnDef) || null;
    const titleLabel = titleDef ? (titleDef.label || titleDef.key) : "title";
    let rows = res.result.rows || [];
    if (hasFilter) rows = applyFilter(rows, filter, defs);
    const extraMap = relationExtras(defs, rows, props);
    return rows.map((row: any) => {
      const title = row[titleLabel] == null ? "" : String(row[titleLabel]);
      return { entity_id: row.id, kind: "row", table_id: tableId, title: title || row.id, extras: extraMap[row.id] || [] };
    });
  }

  /** Load the target table (raw rows + column defs) for relation display. */
  async function loadRelationTarget(tableId: any) {
    if (!tableId) return null;
    const res = await api.request("table", { tableId, raw: true });
    if (!res.ok) return null;
    return { defs: res.result.column_defs || [], rows: res.result.rows || [] };
  }

  /** Relation picker popover. Shows the current selection at the top as links
   *  that can be removed (×), a search box that filters both the selection and
   *  the candidates, and the candidate list (titles only). Clicking a candidate
   *  adds it (a one-cardinality relation replaces the selection and closes;
   *  otherwise the picker stays open for more picks).
   *  opts: { tableId, selected: [{id, title}], cardinality, onAdd(id), onRemove(id) } */
  function openRefPicker(anchor: any, opts: any = {}) {
    const { tableId = null, cardinality = "many", onAdd = null, onRemove = null, displayProperties = [], filter = null } = opts;
    let selected = (opts.selected || []).map((x: any) => (typeof x === "string" ? { id: x, title: x } : { id: String(x.id), title: x.title || x.id }));
    const pop = el("div", { class: "ref-picker" });
    const selHost = el("div", { class: "ref-picker-selected" });
    const input = el("input", { class: "ref-picker-input", type: "text", placeholder: tableId ? "Search…" : "Search pages…" });
    const list = el("div", { class: "ref-picker-list" });
    let items: any[] = [];
    const close = () => {
      pop.remove();
      document.removeEventListener("mousedown", onDoc, true);
      document.removeEventListener("keydown", onKey, true);
    };
    const onDoc = (e: any) => { if (!pop.contains(e.target)) close(); };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const matches = (it: any) => !q || (it.title || it.id).toLowerCase().includes(q) || it.id.toLowerCase().includes(q);
      const selShown = selected.filter(matches);
      selHost.replaceChildren(
        ...(selected.length ? [el("div", { class: "ref-picker-sel-head" }, "Selected")] : []),
        ...selShown.map((it: any) => el("div", { class: "ref-picker-sel-item" },
          el("span", { class: "mi ref-picker-link-icon", "aria-hidden": "true" }, "link"),
          el("span", { class: "ref-picker-sel-title", title: it.title }, it.title),
          el("button", {
            class: "ref-picker-sel-x mi", type: "button", title: "Remove",
            onmousedown: async (e: any) => {
              e.preventDefault(); e.stopPropagation();
              selected = selected.filter((x: any) => x.id !== it.id);
              draw();
              if (onRemove) await onRemove(it.id);
            },
          }, "close"),
        )),
      );
      selHost.style.display = selected.length ? "" : "none";
      const selIds = new Set(selected.map((x: any) => x.id));
      const itemText = (it: any) => [(it.title || it.entity_id), ...((it.extras || []).map((x: any) => `${x.label}: ${x.text}`))].join(" ").toLowerCase();
      const filtered = items
        .filter((it: any) => !selIds.has(it.entity_id))
        .filter((it: any) => !q || itemText(it).includes(q) || it.entity_id.toLowerCase().includes(q));
      list.replaceChildren(
        ...filtered.slice(0, 50).map((it: any) => el("button", {
          class: "ref-picker-item",
          type: "button",
          title: it.title || it.entity_id,
          onmousedown: async (e: any) => {
            e.preventDefault(); e.stopPropagation();
            const picked = { id: it.entity_id, title: it.title || it.entity_id };
            selected = cardinality === "one" ? [picked] : [...selected, picked];
            draw();
            if (onAdd) await onAdd(picked.id);
            if (cardinality === "one") close();
          },
        },
          el("span", { class: "ref-picker-item-title" }, it.title || it.entity_id),
          (it.extras && it.extras.length)
            ? el("span", { class: "ref-picker-item-sub" }, ...it.extras.flatMap((x: any, i: any) => [
                ...(i ? [" · "] : []),
                el("b", {}, x.label), ": ", x.text,
              ]))
            : null)),
        ...(filtered.length ? [] : [el("div", { class: "ref-picker-empty" }, selected.length ? "No more results" : "No results")]),
      );
    };
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter") {
        const first = list.querySelector(".ref-picker-item");
        if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
      }
    });
    pop.append(selHost, input, list);
    document.body.append(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.left = `${Math.round(r.left)}px`;
    pop.style.top = `${Math.round(r.bottom + 4)}px`;
    requestAnimationFrame(() => {
      if (!pop.isConnected) return;
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
      if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
    });
    relationPickerCandidates(tableId, displayProperties, filter).then((rows: any) => { items = rows; draw(); });
    draw();
    input.focus();
    document.addEventListener("mousedown", onDoc, true);
    document.addEventListener("keydown", onKey, true);
  }

  /** Save an inline block's local view config back into its page markdown. */
  async function persistInlineConfig(key: any, config: any) {
    const scope = state.inlineTables[key];
    if (!scope) return false;
    const normalized = parseInlineConfig(serializeInlineConfig(config)) || config;
    scope.config = normalized;
    scope.tableId = normalized.table_id;
    const text = serializeInlineConfig(normalized);
    const sel = state.selection;
    if (sel.kind === "page" && sel.id === scope.pageId && sel.data) {
      const located = findInlineBlockInPage(sel.data, scope.inlineId);
      if (!located) return false;
      located.block.text = text;
      clearTimeout(getBodySaveTimer());
      const r = await savePageRequest( { id: sel.id, title: sel.data.title || "", blocks: sel.data.blocks || [] });
      if (!r.ok) { showToast(r.error || "Could not save inline database"); return false; }
      sel.data.properties = r.result.properties;
      sel.data.body = r.result.body;
      recordPageHistory(sel.id, r.result.title, sel.data.blocks, 1200);
    } else {
      const pg = await api.request("page", { id: scope.pageId });
      if (!pg.ok) { showToast(pg.error || "Could not load page"); return false; }
      const blocks = pg.result.blocks || [];
      const located = findInlineBlockInPage({ blocks }, scope.inlineId);
      if (!located) return false;
      located.block.text = text;
      const r = await savePageRequest( { id: scope.pageId, title: pg.result.title || "", blocks });
      if (!r.ok) { showToast(r.error || "Could not save inline database"); return false; }
    }
    await refresh();
    if (document.querySelector(".sidebar .items")) refreshSidebarItems();
    return true;
  }

  /** Inline database view operations (stored on the page block, not the database). */
  async function inlineViewRequest(cmd: any, args: any = {}) {
    let key = isInlineKey(args.tableId) ? args.tableId : null;
    if (!key && args.id) key = findInlineKeyForViewId(args.id);
    if (!key) return null;
    const scope = state.inlineTables[key];
    if (!scope) return null;
    let config = scope.config;
    let result = null;
    if (cmd === "upsert_view") {
      const out = upsertInlineView(config, { ...args, tableId: scope.tableId });
      if (!out.config) return null;
      config = out.config;
      result = out.view;
    } else if (cmd === "set_view") {
      const out = setInlineActiveView(config, args.viewId ?? null);
      config = out.config;
      result = { active_view_id: out.active_view_id };
    } else if (cmd === "delete_view") {
      const out = deleteInlineView(config, args.id);
      config = out.config;
      result = { deleted: args.id };
    } else if (cmd === "reorder_views") {
      const out = reorderInlineViews(config, args.ids || []);
      config = out.config;
      result = { ids: out.ids };
    } else {
      return null;
    }
    if (!(await persistInlineConfig(key, config))) return null;
    return result;
  }

  /** Inline database view options (stored on the page block, not the database). */
  async function setTableViewOptions(kind: any, id: any, patch: any) {
    if (kind === "database" && isInlineKey(id)) {
      const scope = state.inlineTables[id];
      if (!scope) return { ok: false, error: "Inline database is not loaded" };
      const next = updateInlineViewOptions(scope.config, patch);
      if (!next) return { ok: false, error: "Could not update inline database" };
      const ok = await persistInlineConfig(id, next);
      return ok ? { ok: true, result: inlineViewOptions(next) } : { ok: false, error: "Could not save inline database" };
    }
    return api.request("set_view_options", { kind, id, ...patch });
  }

  async function apiTableRequest(cmd: any, args: any) {
    let a = args;
    if (a && typeof a === "object" && isInlineKey(a.tableId)) a = { ...a, tableId: realTableId(a.tableId) };
    return api.request(cmd, a);
  }

  async function dbRequest(cmd: any, args: any) {
    const viewCmd = cmd === "upsert_view" || cmd === "set_view" || cmd === "delete_view" || cmd === "reorder_views";
    if (viewCmd && (isInlineKey(args?.tableId) || (args?.id && findInlineKeyForViewId(args.id)))) {
      return inlineViewRequest(cmd, args);
    }
    let reqArgs = args;
    if (reqArgs && typeof reqArgs === "object" && isInlineKey(reqArgs.tableId)) {
      reqArgs = { ...reqArgs, tableId: realTableId(reqArgs.tableId) };
    }
    const r = await api.request(cmd, reqArgs);
    if (!r.ok) { showToast(r.error || "request failed"); return null; }
    return r.result;
  }

  async function reloadTable(id: any) {
    if (isInlineKey(id)) {
      await loadInlineTable(id);
      const scope = state.inlineTables[id];
      if (state.selection.kind === "database" && state.selection.inlineKey === id) {
        state.selection.data = scope?.data || null;
        state.selection.error = scope?.error || "";
      }
      if (state.selection.kind === "page" || (state.selection.kind === "database" && state.selection.inlineKey === id)) rerenderMain();
      if (document.querySelector(".sidebar .items")) refreshSidebarItems();
      return;
    }
    // From a row page, a column-level change reloads that row page instead of
    // navigating away to the database table.
    const sel = state.selection;
    if (sel.kind === "page" && sel.id && sel.data && sel.data.row && sel.data.row.table_id === id) {
      await reloadRowPage(sel.id);
      return;
    }
    await loadTable(id);
    rerenderMain();
  }

  /** "+ Add column": property picker (name + type list). */
  function openAddColumnDialog(tableId: any, tableData: any, rowPageId: any = null, opts: any = {}) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const existingKeys = (tableData?.column_defs || []).map((d: any) => d.key);
    // Row-page entry: the database's columns (minus the title) are in `entries`
    // so a same-named column is rejected/renamed with a suffix instead of
    // failing server-side.
    if (rowPageId && !tableData) {
      const sel = state.selection;
      const defs = sel.kind === "page" && sel.id === rowPageId && sel.data ? (sel.data.row_properties || []) : [];
      for (const d of defs) if (d.name && !existingKeys.includes(d.name)) existingKeys.push(d.name);
    }
    const nameInput = el("input", { class: "prop-add-name", type: "text", placeholder: "Property name" });
    const pick = async (propType: any) => {
      const typed = nameInput.value.trim();
      const label = typed || getTypeByIdLabel()(propType);
      if (propType === "id") {
        close();
        await openIdSetupDialog({
          tableId, label, existingKeys,
          onDone: async () => {
            if (rowPageId) await reloadRowPage(rowPageId);
            else await reloadTable(tableId);
          },
        });
        return;
      }
      if (propType === "relation") {
        close();
        await openRelationSetupDialog({
          tableId, label, existingKeys,
          onDone: async () => {
            if (rowPageId) await reloadRowPage(rowPageId);
            else await reloadTable(tableId);
          },
        });
        return;
      }
      if (propType === "rollup") {
        close();
        await openRollupSetupDialog({
          tableId, label, existingKeys,
          onDone: async () => {
            if (rowPageId) await reloadRowPage(rowPageId);
            else await reloadTable(tableId);
          },
        });
        return;
      }
      if (propType === "formula") {
        close();
        await openFormulaDialog({
          tableId, label: label || "Formula", existingKeys, rowPageId,
          onDone: async (newDef: any) => {
            if (rowPageId) await reloadRowPage(rowPageId);
            else await reloadTable(tableId);
            void newDef;
          },
        });
        return;
      }
      if (propType === "button") {
        close();
        const key0 = columnKeyFor(label, existingKeys);
        const columnTableId = realTableId(tableId);
        await openButtonEditor({
          config: defaultButtonConfig({ label: label || "Button" }),
          title: `New button property — ${label || "Button"}`,
          context: currentButtonContext({ tableId: columnTableId, source: "editor" }),
          onSave: async (cfg: any) => {
            let key = key0;
            const payload = (k: any) => ({ tableId, key: k, label, field_type: "scalar", config: { prop_type: "button", button: normalizeButtonConfig(cfg) } });
            let r = await apiTableRequest("add_column", payload(key));
            if (!r.ok && /already exists/.test(String(r.error || ""))) {
              key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
              r = await apiTableRequest("add_column", payload(key));
            }
            if (!r.ok) { showToast(r.error || "request failed"); return false; }
            const res = r.result;
            if (!res) return false;
            if (opts.targetSectionId && opts.pageLayout && rowPageId) {
              const keys = [...(Array.isArray(opts.entries) ? opts.entries.map((e: any) => e.name) : []), key];
              let next = normalizePageLayout(opts.pageLayout, keys);
              next = insertPageLayoutProperty(next, key, opts.targetSectionId);
              await savePageLayout(tableId, next);
            }
            if (rowPageId) await reloadRowPage(rowPageId);
            else await reloadTable(tableId);
            return true;
          },
        });
        return;
      }
      // Row page: the database's existing keys are already in `existingKeys`;
      // re-derive a free key server-side too if a stale list collides (e.g.
      // "Priority" taken → "Priority 2"), so adding from a row page never fails
      // just because another column has the same name.
      let key = columnKeyFor(label, existingKeys);
      const spec = columnSpecFor(propType);
      const payload = (k: any) => ({ tableId, key: k, label, field_type: spec.field_type, ...(spec.config ? { config: spec.config } : {}) });
      // Work on the raw API so a key collision ("column 'x' already exists") can
      // be retried with a suffixed key instead of showing a toast and failing.
      let r = await apiTableRequest("add_column", payload(key));
      if (!r.ok && /already exists/.test(String(r.error || ""))) {
        key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
        r = await apiTableRequest("add_column", payload(key));
      }
      if (!r.ok) { showToast(r.error || "request failed"); return; }
      const res = r.result;
      if (!res) return;
      if (opts.targetSectionId && opts.pageLayout && rowPageId) {
        const keys = [...(Array.isArray(opts.entries) ? opts.entries.map((e: any) => e.name) : []), key];
        let next = normalizePageLayout(opts.pageLayout, keys);
        next = insertPageLayoutProperty(next, key, opts.targetSectionId);
        await savePageLayout(tableId, next);
      }
      close();
      // On a row page the new column is added to the row's database: reload the
      // row page (its property list is the database's columns) as well as the
      // sidebar so the table view picks it up too.
      if (rowPageId) await reloadRowPage(rowPageId);
      else await reloadTable(tableId);
    };
    const { search, list } = propertyTypeList(pick, null);
    const dialog = el("div", { class: "confirm-dialog prop-add-dialog" },
      el("div", { class: "prop-add-body" },
        el("div", { class: "prop-add-head" },
          el("span", { class: "prop-add-icon mi" }, "view_column"),
          el("div", { class: "prop-add-namewrap" }, nameInput),
        ),
        el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
        list,
      ),
    );
    nameInput.addEventListener("keydown", (e: any) => { if (e.key === "Escape") close(); if (e.key === "Enter") { e.preventDefault(); search.focus(); } });
    dialog.addEventListener("keydown", (e: any) => { if (e.key === "Escape") close(); });
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    nameInput.focus();
  }
  return {
    closeNewPageMenu, openNewPageMenu, createElement, setPageType, runQuery, renderValue,
    columnDefByLabel, refCandidates, relationPickerCandidates, loadRelationTarget, openRefPicker,
    persistInlineConfig, inlineViewRequest, setTableViewOptions, apiTableRequest, dbRequest,
    reloadTable, openAddColumnDialog, getNewPageMenu: () => newPageMenu,
  };
}
