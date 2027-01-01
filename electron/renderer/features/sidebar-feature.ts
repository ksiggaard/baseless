// Sidebar context menu, rename/toast, deletion/extension/pull-out dialogs,
// sidebar drag/reorder and sidebar item rendering.
import { computeSidebarDrop, sidebarDropDecoration } from "../sidebar-drag.js";
import { isElementPrivate } from "../workspace-ui.js";
import { appendPageRef, pageRefLine } from "../page-refs.js";
import { partitionSidebar } from "../sidebar-model.js";
import { isPinnedToHome } from "../home-model.js";
import { copyClipboardText } from "../clipboard.js";
import type { ElBuilder } from "./types.js";

export interface SidebarFeatureContext {
  el: ElBuilder;
  api: any;
  blockEditorData: any;
  currentReadonly: any;
  currentTableData: any;
  dbRequest: any;
  editorBlocks: any;
  homeConfig: any;
  inlineKeyFor: any;
  loadElement: any;
  loadInlineDatabaseSelection: any;
  loadPage: any;
  loadTable: any;
  newBlock: any;
  openElement: any;
  openInlineDatabase: any;
  openNewPageMenu: any;
  realTableId: any;
  refresh: any;
  refreshSidebarItems: any;
  reload: any;
  reloadTable: any;
  render: any;
  renderIconEl: any;
  rerenderMain: any;
  rowDefaultsFields: any;
  savePage: any;
  savePageRequest: any;
  selectTableView: any;
  state: any;
  syncActiveTabTitle: any;
  toggleHomePinEntry: any;
  togglePrivate: any;
  workspaceReadonly: any;
  getBodySaveTimer: () => any;
  clearBodySaveTimer: () => any;
}

export function createSidebarFeature(ctx: SidebarFeatureContext) {
  const { el, api, blockEditorData, currentReadonly, currentTableData, dbRequest, editorBlocks, homeConfig, inlineKeyFor, loadElement, loadInlineDatabaseSelection, loadPage, loadTable, newBlock, openElement, openInlineDatabase, openNewPageMenu, realTableId, refresh, refreshSidebarItems, reload, reloadTable, render, renderIconEl, rerenderMain, rowDefaultsFields, savePage, savePageRequest, selectTableView, state, syncActiveTabTitle, toggleHomePinEntry, togglePrivate, workspaceReadonly, getBodySaveTimer, clearBodySaveTimer } = ctx;
  let sidebarMenu: any = null; // { kind, id, x, y }
  let sidebarRename: any = null; // { kind, id, x, y }
  let sidebarToast = null;

  function closeSidebarMenu() {
    sidebarMenu = null;
    document.querySelector(".sidebar-menu")?.remove();
  }

  function closeSidebarRename() {
    sidebarRename = null;
    document.querySelector(".sidebar-rename")?.remove();
  }

  function showToast(text: any) {
    document.querySelector(".toast")?.remove();
    const t = el("div", { class: "toast" }, text);
    document.body.append(t);
    sidebarToast = setTimeout(() => t.remove(), 1600);
  }

  function linkFor(kind: any, id: any) {
    return `baseless://${kind}/${id}`;
  }

  /** Ids of every descendant of `id` in the sidebar tree (cycle-safe). */
  function descendantIds(id: any) {
    const out = new Set();
    const kids = (pid: any) => state.elements.filter((e: any) => e.parent_id === pid);
    const walk = (pid: any) => {
      for (const c of kids(pid)) {
        if (out.has(c.id)) continue;
        out.add(c.id);
        walk(c.id);
      }
    };
    walk(id);
    return [...out];
  }

  /** Styled confirmation dialog; resolves true on confirm. */
  function confirmDialog({ title, message, confirmLabel = "Delete", danger = true }: any) {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = (v: any) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
      const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(false); } };
      overlay.append(el("div", { class: "confirm-dialog", role: "dialog" },
        el("div", { class: "confirm-title" }, title),
        el("div", { class: "confirm-msg" }, message),
        el("div", { class: "confirm-actions" },
          el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); close(false); } }, "Cancel"),
          el("button", { class: `small-btn${danger ? " confirm-danger" : ""}`, onmousedown: (e: any) => { e.preventDefault(); close(true); } }, confirmLabel),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(false); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
    });
  }

  /** Delete-choice dialog when the element has descendants. Resolves
   *  "cascade" | "orphan" | null (cancel). Deliberately no default focus on
   *  delete: both buttons act explicitly on pointer press. */
  function confirmDeleteDialog({ title, message }: any) {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = (v: any) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
      const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
      overlay.append(el("div", { class: "confirm-dialog", role: "dialog" },
        el("div", { class: "confirm-title" }, title),
        el("div", { class: "confirm-msg" }, message),
        el("div", { class: "confirm-actions" },
          el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); close(null); } }, "Cancel"),
          el("button", { class: "small-btn", title: "Delete only this element; its children stay in the Library", onmousedown: (e: any) => { e.preventDefault(); close("orphan"); } }, "Keep child elements in Library"),
          el("button", { class: "small-btn confirm-danger", onmousedown: (e: any) => { e.preventDefault(); close("cascade"); } }, "Delete child elements"),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
    });
  }

  /** Duplicate-property choice dialog: structure only or with content (the
   *  values of every row). Resolves "structure" | "with_data" | null (cancel). */
  function duplicatePropertyDialog(label: any) {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = (v: any) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
      const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
      overlay.append(el("div", { class: "confirm-dialog duplicate-property-dialog", role: "dialog" },
        el("div", { class: "confirm-title" }, `Duplicate property “${label}”`),
        el("div", { class: "confirm-msg" }, "Copy just the property (same type and settings, empty cells), or the property with its content (copies the values of every page too)?"),
        el("div", { class: "confirm-actions duplicate-property-actions" },
          el("button", { class: "small-btn", onmousedown: (e: any) => { e.preventDefault(); close(null); } }, "Cancel"),
          el("button", { class: "small-btn", title: "Copy the property definition only — cells in the copy stay empty", onmousedown: (e: any) => { e.preventDefault(); close("structure"); } }, "Property only"),
          el("button", { class: "small-btn primary-btn", title: "Copy the property and all page values", onmousedown: (e: any) => { e.preventDefault(); close("with_data"); } }, "Property with content"),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
    });
  }

  /** Confirm deleting a property: warns that the values in every row go too. */
  function confirmDeleteProperty(label: any, extra: any = null) {
    return confirmDialog({
      title: `Delete property “${label}”?`,
      message: extra || "Its values in every page will be permanently removed. This cannot be undone.",
      confirmLabel: "Delete property",
    });
  }

  /** Ask how to duplicate, then duplicate the column (with_data or structure). */
  async function duplicatePropertyFlow(def: any, onDone: any) {
    const choice = await duplicatePropertyDialog(def.label || def.key || def.name);
    if (!choice) return null;
    const res = await dbRequest("duplicate_column", { columnId: def.id || def.columnId, with_data: choice === "with_data" });
    if (res && onDone) await onDone(res);
    return res;
  }

  async function deleteElement(kind: any, id: any, mode: any = "cascade") {
    const r = await api.request("delete_element", { kind, id, mode });
    if (!r.ok) { state.queryError = r.error; console.warn(r.error); return; }
    const gone = new Set(r.result?.deleted_ids || [id]);
    gone.add(id);
    // Drop tabs pointing at any deleted element.
    state.tabs = state.tabs.filter((t: any) => !gone.has(t.id));
    if (gone.has(state.selection.id)) {
      state.activeTab = Math.min(state.activeTab, state.tabs.length - 1);
      if (state.activeTab >= 0) { const t = state.tabs[state.activeTab]; await loadElement(t.kind, t.id); }
      else state.selection = { kind: "welcome" };
    }
    await refresh();
    render();
  }

  /** Delete a database row through the core protocol, handling the extension
   *  safety warning: deleting from an extension context or deleting a source row
   *  that carries extension data asks for confirmation first, then removes the
   *  single canonical source row. */
  async function deleteRowWithConfirmation(rowId: any, tableId: any = null, confirm: any = false) {
    const args: any = { rowId };
    if (tableId) args.tableId = realTableId(tableId);
    if (confirm) args.confirm = true;
    const r = await api.request("delete_row", args);
    if (!r || !r.ok) { showToast((r && r.error) || "Could not delete page"); return null; }
    const result = r.result || {};
    if (result.needs_confirmation && !confirm) {
      const exts = Array.isArray(result.extensions) ? result.extensions : [];
      const names = exts.map((e: any) => e.title || e.name || e.id).filter(Boolean);
      const list = names.length ? ` It currently carries extension data in: ${names.join(", ")}.` : "";
      const ok = await confirmDialog({
        title: "Delete shared page?",
        message: `This page is shared with an extension. Deleting it removes the canonical row from the source database and from every extension sibling.${list} This can't be undone.`,
        confirmLabel: "Delete page",
      });
      if (!ok) return null;
      return deleteRowWithConfirmation(rowId, tableId, true);
    }
    return result;
  }

  /** Create a throw-away extension database bound to `sourceId`. */
  function openCreateExtensionDialog(sourceId: any, sourceData: any = null) {
    document.querySelectorAll(".extension-dialog-overlay").forEach((n: any) => n.remove());
    const sourceName = sourceData?.name || state.elements.find((e: any) => e.kind === "database" && e.id === sourceId)?.title || "database";
    const overlay = el("div", { class: "confirm-overlay extension-dialog-overlay" });
    const close = () => overlay.remove();
    const input = el("input", { class: "form-input", type: "text", placeholder: "e.g. Performance Review 2025", value: `${sourceName} extension` });
    const warning = el("div", { class: "form-warning", role: "alert" });
    let busy = false;
    const submit = async () => {
      if (busy) return;
      const title = input.value.trim();
      if (!title) { warning.textContent = "Enter a name for the extension."; input.focus(); return; }
      busy = true;
      const r = await api.request("create_extension", { sourceTableId: sourceId, title });
      busy = false;
      if (!r || !r.ok) { warning.textContent = (r && r.error) || "Could not create extension"; return; }
      close();
      await api.request("ingest");
      state.expanded.add(sourceId);
      await refresh();
      if (r.result && r.result.id) await openElement("database", r.result.id);
    };
    input.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); submit(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
    input.addEventListener("input", () => { warning.textContent = ""; });
    overlay.append(el("div", { class: "confirm-dialog extension-dialog", role: "dialog", "aria-label": "Create extension" },
      el("h3", {}, `Extend “${sourceName}”`),
      el("div", { class: "form-hint" }, "An extension adds its own extra columns and values to this database's rows without changing the source schema. Source rows and edits appear here automatically; sibling extensions stay isolated. You can discard the extension later without touching the source."),
      input,
      warning,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", onclick: submit }, "Create extension"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    requestAnimationFrame(() => { input.focus(); input.select?.(); });
  }

  /** Discard an extension; only its own columns, values and views are removed. */
  async function confirmDiscardExtension(extId: any, extData: any = null) {
    const name = extData?.name || state.elements.find((e: any) => e.kind === "database" && e.id === extId)?.title || "extension";
    const ok = await confirmDialog({
      title: `Discard “${name}”?`,
      message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
      confirmLabel: "Discard extension",
    });
    if (!ok) return false;
    await deleteElement("database", extId, "cascade");
    return true;
  }

  /** Preview then apply merging an extension's columns and values into its source. */
  async function openMergeExtensionDialog(extId: any, extData: any = null) {
    const r = await api.request("merge_extension", { extensionId: extId, dryRun: true });
    if (!r || !r.ok) { showToast((r && r.error) || "Could not preview merge"); return; }
    const preview = r.result || {};
    document.querySelectorAll(".merge-dialog-overlay").forEach((n: any) => n.remove());
    const overlay = el("div", { class: "confirm-overlay merge-dialog-overlay" });
    const close = () => overlay.remove();
    const sourceName = state.elements.find((e: any) => e.kind === "database" && e.id === preview.source_table_id)?.title || preview.source_table_id || "source";
    const extName = extData?.name || state.elements.find((e: any) => e.kind === "database" && e.id === extId)?.title || "extension";
    const conflicts = Array.isArray(preview.conflicts) ? preview.conflicts : [];
    const cols = Array.isArray(preview.columns) ? preview.columns : [];
    const canMerge = preview.can_merge !== false && conflicts.length === 0;
    const ro = currentReadonly() || !!(extData?.locked);
    const rows = Number(preview.rows_with_values || 0);
    const totalRows = Number(preview.row_count || 0);
    const colList = el("div", { class: "merge-column-list" },
      ...cols.map((c: any) => el("div", { class: "merge-column-row" },
        el("span", { class: "merge-column-key" }, c.key),
        el("span", { class: "merge-column-label" }, c.label || c.key),
        el("span", { class: "merge-column-type" }, c.field_type || "scalar"),
      )),
    );
    const conflictList = conflicts.length ? el("div", { class: "merge-conflicts" },
      ...conflicts.map((c: any) => el("div", { class: "merge-conflict-row" }, `“${c.label || c.key}” conflicts with ${c.conflicts_with === "source" ? "source" : "sibling extension"} column “${c.existing_key || c.existing_label || ""}”`)),
    ) : null;
    let busy = false;
    const apply = async () => {
      if (busy || !canMerge) return;
      busy = true;
      const res = await api.request("merge_extension", { extensionId: extId });
      busy = false;
      if (!res || !res.ok) { showToast((res && res.error) || "Could not merge extension"); return; }
      close();
      await refresh();
      showToast(`Merged extension into ${sourceName}`);
      const target = res.result?.source_table_id || preview.source_table_id;
      if (target) await openElement("database", target);
    };
    overlay.append(el("div", { class: "confirm-dialog merge-dialog", role: "dialog", "aria-label": "Merge extension" },
      el("h3", {}, `Merge “${extName}” into ${sourceName}`),
      el("div", { class: "form-hint" }, "This moves the extension's columns into the source database, copies its values into normal source cells and deletes the extension. It is the explicit escape hatch from a throw-away extension to permanent source columns."),
      el("div", { class: "merge-summary" }, `${cols.length} column${cols.length === 1 ? "" : "s"} · ${rows} of ${totalRows} page${totalRows === 1 ? "" : "s"} with values`),
      colList,
      conflictList,
      !canMerge ? el("div", { class: "form-warning", role: "alert" }, "Resolve the column collisions before merging.") : null,
      ro ? el("div", { class: "form-hint" }, "The extension or workspace is locked/read-only — unlock it to merge.") : null,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", disabled: (!canMerge || ro) ? "" : null, onclick: apply }, "Merge into source"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    requestAnimationFrame(() => overlay.querySelector(".small-btn.primary")?.focus?.());
  }

  async function confirmAndDeleteElement(kind: any, id: any, element: any = null) {
    const el = element || state.elements.find((e: any) => e.kind === kind && e.id === id)
      || (state.selection.kind === kind && state.selection.id === id
        ? { kind, id, title: kind === "page" ? state.selection.data?.title : state.selection.data?.name, source_table_id: state.selection.data?.source_table_id }
        : null);
    const name = el?.title || el?.name || id;
    const isExtension = kind === "database" && !!(el?.source_table_id || (state.selection.kind === "database" && state.selection.id === id && state.selection.data?.source_table_id));
    if (isExtension) {
      const ok = await confirmDialog({
        title: `Discard “${name}”?`,
        message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
        confirmLabel: "Discard extension",
      });
      if (!ok) return;
      await deleteElement(kind, id, "cascade");
      return;
    }
    const descendants = descendantIds(id);
    if (descendants.length > 0) {
      const mode = await confirmDeleteDialog({
        title: `Delete “${name}”?`,
        message: `It has ${descendants.length} child element${descendants.length === 1 ? "" : "s"} (pages and databases inside it). Delete them too, or keep them in the Library as parentless pages/databases? This can't be undone.`,
      });
      if (!mode) return;
      await deleteElement(kind, id, mode);
      return;
    }
    const ok = await confirmDialog({
      title: `Delete “${name}”?`,
      message: kind === "database"
        ? "This database and all of its pages will be permanently removed. This can't be undone."
        : "This page and everything in it will be permanently removed. This can't be undone.",
      confirmLabel: kind === "database" ? "Delete database" : "Delete page",
    });
    if (!ok) return;
    await deleteElement(kind, id, "cascade");
  }

  /** Confirm deleting a database row page from the page menu. A row page is
   *  the page representation of a database row, so deleting it removes the row
   *  (and its calendar/board/table entry) as well as the page file. */
  async function confirmAndDeleteRowPage(row: any, pageId: any, title: any = "") {
    if (!row || !row.row_id) return false;
    const name = title || "Untitled";
    const ok = await confirmDialog({
      title: `Delete “${name}”?`,
      message: "This page and its entry in the database will be permanently removed. This can't be undone.",
      confirmLabel: "Delete page",
    });
    if (!ok) return false;
    return deleteRowPage(row, pageId);
  }

  /** Delete a row page together with its database row and return to the view
   *  the page was opened from (for example the calendar). */
  async function deleteRowPage(row: any, pageId: any = null) {
    const rowId = row && row.row_id ? String(row.row_id) : "";
    if (!rowId) return false;
    const deletedPageId = pageId || (state.selection && state.selection.kind === "page" ? state.selection.id : "");
    const gone = new Set([rowId, deletedPageId].filter(Boolean));
    // Drop any debounced save for the page that is about to be deleted.
    if (getBodySaveTimer()) { clearBodySaveTimer(); }
    let delRes = await api.request("delete_row", { rowId });
    if (!delRes || !delRes.ok) { showToast((delRes && delRes.error) || "Could not delete page"); return false; }
    if (delRes.result && delRes.result.needs_confirmation) {
      const exts = Array.isArray(delRes.result.extensions) ? delRes.result.extensions : [];
      const names = exts.map((e: any) => e.title || e.name || e.id).filter(Boolean);
      const ok = await confirmDialog({
        title: "Delete shared page?",
        message: `This page is shared with an extension. Deleting it removes the canonical page from the source database and from every extension sibling.${names.length ? ` It carries extension data in: ${names.join(", ")}.` : ""} This can't be undone.`,
        confirmLabel: "Delete page",
      });
      if (!ok) return false;
      delRes = await api.request("delete_row", { rowId, confirm: true });
      if (!delRes || !delRes.ok) { showToast((delRes && delRes.error) || "Could not delete page"); return false; }
    }
    // Modal / side-panel row page: close it without saving and reload the view
    // underneath (the calendar, board, table or originating page).
    const modal = state.cardModal;
    if (modal && gone.has(modal.pageId)) {
      const prev = modal.previous || {};
      document.querySelector(".card-modal-overlay")?.remove();
      state.cardModal = null;
      state.selection = prev.selection || { kind: "welcome" };
      await refresh();
      const sel = state.selection;
      if (sel.kind === "database") {
        const target = sel.inlineKey || sel.id;
        await loadTable(target);
        syncActiveTabTitle();
      } else if (sel.kind === "page") {
        await loadPage(sel.id);
        syncActiveTabTitle();
      }
      render();
      return true;
    }
    // Full-page row page: drop its tab/history entry and go back to the view we
    // came from (history stores the calendar/database view before the page).
    const priorHistory = state.history.slice(0, Math.max(0, state.historyIndex)).filter((h: any) => !gone.has(h.id));
    state.history = priorHistory;
    state.historyIndex = priorHistory.length - 1;
    const prevEntry = priorHistory.length ? priorHistory[priorHistory.length - 1] : null;
    state.tabs = state.tabs.filter((t: any) => !gone.has(t.id));
    if (state.activeTab >= state.tabs.length) state.activeTab = state.tabs.length - 1;
    await refresh();
    if (prevEntry) {
      const tab = { kind: prevEntry.kind, id: prevEntry.id, title: "", ...(prevEntry.inlineKey ? { inlineKey: prevEntry.inlineKey } : {}) };
      if (state.activeTab < 0 || !state.tabs[state.activeTab]) {
        state.tabs.push(tab);
        state.activeTab = state.tabs.length - 1;
      } else {
        state.tabs[state.activeTab] = tab;
      }
      if (prevEntry.kind === "database" && prevEntry.inlineKey) await loadInlineDatabaseSelection(prevEntry.inlineKey);
      else await loadElement(prevEntry.kind, prevEntry.id);
      syncActiveTabTitle();
      render();
      return true;
    }
    if (state.activeTab >= 0 && state.tabs[state.activeTab]) {
      const t = state.tabs[state.activeTab];
      if (t.kind === "database" && t.inlineKey) await loadInlineDatabaseSelection(t.inlineKey);
      else await loadElement(t.kind, t.id);
      syncActiveTabTitle();
    } else {
      state.selection = { kind: "welcome" };
    }
    await refresh();
    render();
    return true;
  }

  /** Pull a database row page out of its database into the sidebar or under a page. */
  function openPullOutOfDatabaseDialog(pageId: any, row: any, title: any = "") {
    if (!pageId || !row || !row.row_id) return;
    const tableId = row.table_id || "";
    const dbEl = state.elements.find((e: any) => e.kind === "database" && e.id === tableId);
    const dbName = dbEl?.title || dbEl?.name || "the database";
    const name = String(title || "").trim() || "Untitled";
    const blocked = new Set([pageId, ...descendantIds(pageId)]);
    const pages = state.elements.filter((e: any) => e.kind === "page" && !blocked.has(e.id));
    const overlay = el("div", { class: "confirm-overlay pull-out-overlay" });
    const errorEl = el("div", { class: "form-warning pull-out-error", role: "alert" });
    let dest = "sidebar";
    let selectedParentId: any = null;
    const sidebarRadio = el("input", { type: "radio", name: "pull-out-dest", value: "sidebar" });
    sidebarRadio.checked = true;
    const pageRadio = el("input", { type: "radio", name: "pull-out-dest", value: "page" });
    const search = el("input", { class: "form-input pull-out-search", type: "search", placeholder: "Search pages…", autocomplete: "off" });
    const list = el("div", { class: "pull-out-pages" });
    const drawPages = () => {
      const q = search.value.trim().toLowerCase();
      const shown = pages.filter((p: any) => !q || String(p.title || "").toLowerCase().includes(q));
      if (!shown.length) {
        list.replaceChildren(el("div", { class: "form-hint" }, pages.length ? "No pages match." : "No other pages available."));
        return;
      }
      list.replaceChildren(...shown.map((p: any) => {
        const selected = p.id === selectedParentId;
        const iconEl = renderIconEl(p.icon, p.icon_image, { className: "pull-out-page-icon", color: p.icon_color });
        return el("button", {
          class: `pull-out-page${selected ? " selected" : ""}`,
          type: "button",
          "aria-pressed": selected ? "true" : "false",
          onclick: () => { selectedParentId = p.id; errorEl.textContent = ""; drawPages(); },
        },
          iconEl || el("span", { class: "mi pull-out-page-icon", "aria-hidden": "true" }, "file"),
          el("span", { class: "pull-out-page-title" }, p.title || "Untitled"),
          selected ? el("span", { class: "mi pull-out-page-check", "aria-hidden": "true" }, "check") : null,
        );
      }));
    };
    const pagePicker = el("div", { class: "pull-out-page-picker" },
      search,
      list,
    );
    pagePicker.style.display = "none";
    const syncDest = () => {
      pagePicker.style.display = dest === "page" ? "" : "none";
      errorEl.textContent = "";
      if (dest === "page") search.focus();
    };
    sidebarRadio.addEventListener("change", () => { dest = "sidebar"; syncDest(); });
    pageRadio.addEventListener("change", () => { dest = "page"; syncDest(); });
    search.addEventListener("input", drawPages);
    search.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const first = list.querySelector(".pull-out-page:not(.selected)") || list.querySelector(".pull-out-page");
        if (first) first.click();
      }
    });
    const confirmBtn = el("button", { class: "small-btn primary", type: "button" }, "Pull out");
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    };
    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    };
    const submit = async () => {
      const parentId = dest === "page" ? selectedParentId : null;
      if (dest === "page" && !parentId) {
        errorEl.textContent = "Choose a destination page.";
        return;
      }
      confirmBtn.disabled = true;
      try {
        // Flush any pending page-body save so the last edits survive the move.
        if (getBodySaveTimer()) {
          clearBodySaveTimer();
          const sel = state.selection;
          if (sel.kind === "page" && sel.data) await savePage(sel.id, sel.data.title || "", sel.data.blocks || []);
        }
        const r = await api.request("detach_row_page", { pageId, parentId });
        if (!r || !r.ok) {
          errorEl.textContent = (r && r.error) || "Could not pull page out of database";
          confirmBtn.disabled = false;
          return;
        }
        close();
        showToast(`Pulled “${name}” out of ${dbName}`);
        await refresh();
        if (state.cardModal) {
          if (state.cardModal.pageId === pageId) await loadPage(pageId);
          render();
        } else if (state.selection.kind === "page" && state.selection.id === pageId) {
          await loadPage(pageId);
          syncActiveTabTitle();
          render();
        } else {
          if (state.selection.kind === "database") {
            const target = state.selection.inlineKey || state.selection.id;
            await reloadTable(target);
          }
          render();
        }
      } finally {
        if (confirmBtn.isConnected) confirmBtn.disabled = false;
      }
    };
    confirmBtn.addEventListener("click", () => { void submit(); });
    overlay.append(el("div", { class: "confirm-dialog pull-out-dialog", role: "dialog", "aria-label": "Pull page out of database" },
      el("h3", {}, "Pull out of database"),
      el("div", { class: "pull-out-warning", role: "note" },
        el("span", { class: "mi", "aria-hidden": "true" }, "warning"),
        el("span", {}, `This removes the page from ${dbName} and turns it into a normal page. Its database properties and values will be lost; the page content is kept.`),
      ),
      el("div", { class: "form-label" }, "Destination",
        el("div", { class: "pull-out-dest" },
          el("label", { class: "settings-check" }, sidebarRadio, el("span", {}, "Sidebar (top level)")),
          el("label", { class: "settings-check" }, pageRadio, el("span", {}, "Inside a page")),
        ),
      ),
      pagePicker,
      errorEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        confirmBtn,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    drawPages();
    requestAnimationFrame(() => sidebarRadio.focus());
  }

  async function sidebarAction(action: any, kind: any, id: any, element: any) {
    closeSidebarMenu();
    if (action === "private") {
      await togglePrivate(kind, id, !(element && element.private_local));
      return;
    }
    if (action === "delete") {
      const isExtension = kind === "database" && !!(element?.source_table_id || (state.selection.kind === "database" && state.selection.id === id && state.selection.data?.source_table_id));
      if (isExtension) {
        const ok = await confirmDialog({
          title: `Discard “${element?.title || id}”?`,
          message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
          confirmLabel: "Discard extension",
        });
        if (!ok) return;
        await deleteElement(kind, id, "cascade");
        return;
      }
      const descendants = descendantIds(id);
      const name = element?.title || element?.name || id;
      if (descendants.length > 0) {
        const mode = await confirmDeleteDialog({
          title: `Delete “${name}”?`,
          message: `It has ${descendants.length} child element${descendants.length === 1 ? "" : "s"} (pages and databases inside it). Delete them too, or keep them in the Library as parentless pages/databases? This can't be undone.`,
        });
        if (!mode) return;
        await deleteElement(kind, id, mode);
        return;
      }
      await deleteElement(kind, id, "cascade");
      return;
    }
    if (action === "rename") {
      return; // handled via the inline rename popover
    }
    if (action === "copy-link") {
      const link = linkFor(kind, id);
      const copied = await copyClipboardText(link);
      showToast(copied ? `Link copied: ${link}` : "Could not copy link");
      return;
    }
    if (action === "duplicate") {
      const r = await api.request("duplicate_element", { kind, id });
      if (!r.ok) { console.warn(r.error); return; }
      await refresh();
      render();
      return;
    }
    if (action === "pin-home") {
      await toggleHomePinEntry({ kind, id });
      return;
    }
    if (action === "favorite") {
      const fav = !(element && element.favorite);
      const r = await api.request("set_favorite", { kind, id, favorite: fav });
      if (!r.ok) { console.warn(r.error); return; }
      await refresh();
      render();
      return;
    }
    if (action === "new-window") {
      await api.openWindow(kind, id);
      return;
    }
    if (action === "new-tab") {
      await openElement(kind, id, { newTab: true });
      return;
    }
  }

  function openSidebarRename(kind: any, id: any, anchor: any, title: any) {
    closeSidebarMenu();
    closeSidebarRename();
    const r = anchor.getBoundingClientRect();
    const pop = el("div", { class: "sidebar-rename", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
    const input = el("input", { class: "sidebar-rename-input", type: "text", value: title || "", placeholder: "Title" });
    const commit = async () => {
      const value = input.value.trim();
      closeSidebarRename();
      if (!value || value === title) return;
      const res = await api.request("rename_element", { kind, id, title: value });
      if (!res.ok) { console.warn(res.error); return; }
      await refresh();
      const tab = state.tabs.find((t: any) => t.kind === kind && t.id === id);
      if (tab) tab.title = value;
      if (state.selection.kind === kind && state.selection.id === id && state.selection.data) {
        if (kind === "page") state.selection.data.title = value;
        else state.selection.data.name = value;
      }
      render();
    };
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Enter") { e.preventDefault(); commit(); }
      if (e.key === "Escape") { e.preventDefault(); closeSidebarRename(); }
    });
    pop.append(input);
    document.body.append(pop);
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }

  function renderSidebarMenu(): any {
    document.querySelector(".sidebar-menu")?.remove();
    if (!sidebarMenu) return;
    const { kind, id, x, y } = sidebarMenu;
    const element = state.elements.find((e: any) => e.kind === kind && e.id === id);
    const renameRef = { current: null };
    const menu = el("div", { class: "sidebar-menu", style: `left:${x}px; top:${y}px` });
    const item = (label: any, action: any, icon: any, extra: any = "", disabled: any = false) =>
      el("button", {
        class: `sidebar-menu-item${extra ? " " + extra : ""}${disabled ? " disabled" : ""}`,
        onmousedown: (e: any) => {
          e.preventDefault();
          if (disabled) return;
          if (action === "rename") {
            const kind = sidebarMenu.kind, id = sidebarMenu.id;
            const title = element?.title || "";
            closeSidebarMenu();
            openSidebarRename(kind, id, e.currentTarget, title);
            return;
          }
          sidebarAction(action, kind, id, element);
        },
      },
        el("span", { class: "mi sidebar-menu-icon", "aria-hidden": "true" }, icon),
        el("span", { class: "sidebar-menu-label" }, label),
      );
    const inheritedPrivate = isElementPrivate(element) && !element?.private_local;
    const localPrivate = element?.private_local === true;
    const pinnedToHome = isPinnedToHome(homeConfig(), { kind, id });
    const favorite = !!element?.favorite;
    menu.append(
      item("Delete", "delete", "trash", "danger"),
      item("Rename", "rename", "pencil"),
      el("div", { class: "menu-sep" }),
      item(
        inheritedPrivate
          ? "Private (inherited from parent)"
          : localPrivate ? "Allow AI & MCP access" : "Keep private from AI & MCP",
        "private",
        localPrivate ? "eye" : "eye-off",
        "",
        inheritedPrivate,
      ),
      item("Copy link", "copy-link", "link"),
      item(pinnedToHome ? "Unpin from Home" : "Pin to Home", "pin-home", "pin"),
      item("Duplicate", "duplicate", "copy"),
      item(favorite ? "Remove from favorites" : "Add to favorite", "favorite", favorite ? "star-off" : "star"),
      el("div", { class: "menu-sep" }),
      item("Open in new window", "new-window", "window"),
      item("Open in new tab", "new-tab", "tab"),
    );
    document.body.append(menu);
    requestAnimationFrame(() => {
      const r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
    });
  }

  function openSidebarMenu(kind: any, id: any, anchor: any, point: any = null) {
    if (point) {
      sidebarMenu = { kind, id, x: Math.round(point.x), y: Math.round(point.y) };
    } else {
      const r = anchor.getBoundingClientRect();
      sidebarMenu = { kind, id, x: Math.round(r.left), y: Math.round(r.bottom + 4) };
    }
    closeSidebarRename();
    renderSidebarMenu();
  }

  /** "+" on a sidebar element: add a new block inside the page (or open a database). */
  /**
   * "+" on a sidebar element:
   * - page: create a new child page inside it, append a page-reference block
   *   (`[[child-id]]`) to the parent page's body, and open the child.
   * - database: add a new (empty) row entry to the database.
   */
  async function addInsideElement(e: any) {
    if (e.kind === "database") {
      const data = currentTableData(e.id);
      const fields = data ? rowDefaultsFields(e.id, data, {}) : {};
      const r = await api.request("add_row", { tableId: e.id, fields });
      if (!r.ok) { console.warn(r.error); return; }
      if (state.selection.kind === "database" && state.selection.id === e.id) {
        await loadTable(e.id);
        rerenderMain();
      }
      return;
    }
    if (e.kind !== "page") return;
    const r = await api.request("create", { kind: "page", title: "Untitled", parent_id: e.id });
    if (!r.ok) { console.warn(r.error); return; }
    const childId = r.result.id;
    state.expanded.add(e.id);
    // Append a reference to the new child at the end of the parent page.
    await appendPageReference(e.id, childId);
    // Ingest + refresh so the new page (and the parent link) is indexed before opening.
    await api.request("ingest");
    await refresh();
    await openElement("page", childId);
    render();
  }

  /**
   * Append a `[[pageId]]` page-link block at the end of the page `parentId`.
   * Uses the live editor blocks when that page is the open one (so unsaved
   * edits are kept), otherwise reads the page from disk and saves it back.
   */
  async function appendPageReference(parentId: any, pageId: any) {
    if (!parentId || !pageId || parentId === pageId) return;
    if (currentReadonly()) { showToast("Read-only — cannot append a page link"); return; }
    const ref = pageRefLine(pageId);
    const sel = state.selection;
    if (sel.kind === "page" && sel.id === parentId && sel.data) {
      const d = blockEditorData();
      const blocks = editorBlocks();
      const nb = newBlock("pagelink", ref);
      nb.__uid = d.__uid.next++;
      blocks.push(nb);
      clearTimeout(getBodySaveTimer());
      await savePage(parentId, sel.data.title || "", blocks);
      showToast("Appended page link");
      return;
    }
    const p = await api.request("page", { id: parentId });
    if (!p.ok) return;
    const nextBody = appendPageRef(p.result.body || "", pageId);
    const saved = await savePageRequest( { id: parentId, title: p.result.title || "", body: nextBody });
    if (saved && saved.ok) showToast("Appended page link");
  }

  function toggleExpanded(id: any) {
    if (state.expanded.has(id)) state.expanded.delete(id);
    else state.expanded.add(id);
    refreshSidebarItems();
  }

  function toggleSidebarSection(key: any) {
    state.sidebarSections[key] = !state.sidebarSections[key];
    refreshSidebarItems();
  }

  function renderSidebarSection(key: any, label: any, count: any, body: any, opts: any = {}) {
    const open = state.sidebarSections[key] !== false;
    const head = el("button", {
      class: "sidebar-section-head",
      onmousedown: (e: any) => { e.preventDefault(); toggleSidebarSection(key); },
    }, el("span", { class: "sidebar-section-chevron" }, open ? "▾" : "▸"), el("span", { class: "sidebar-section-label" }, label), el("span", { class: "sidebar-section-count" }, String(count)));
    const headRow = el("div", { class: "sidebar-section-headrow" }, head);
    if (opts.plus) {
      headRow.append(el("button", {
        class: "sidebar-section-plus",
        title: opts.plusTitle || "New page in this section",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openNewPageMenu({ currentTarget: e.currentTarget, preventDefault() {} }, opts.plus); },
      }, "＋"));
    }
    return el("div", { class: `sidebar-section${open ? " open" : ""}`, "data-sidebar-section": key },
      headRow,
      open ? body : null,
    );
  }

  /** Default type icon (monochrome, mapped to Tabler): page vs database. */
  function defaultTypeIcon(kind: any, extraClass: any = "") {
    const name = kind === "database" ? "table_chart" : kind === "library" ? "library_books" : kind === "media" ? "image" : "description";
    return el("span", { class: `el-icon mi sidebar-icon sidebar-default-icon ${extraClass}`.trim() }, name);
  }

  // ---- Sidebar drag & drop: reorder and change parent level ------------------
  let sidebarDragJustHappened = false;

  function startSidebarDrag(e: any, element: any, depth: any) {
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    let drop: any = null; // tree drop (computeSidebarDrop) or { kind: "section", sectionKey }
    let ghost: any = null;
    let childTargetRow: any = null;
    let sectionTarget: any = null;

    const treeRows = (scope: any = null) => [...(scope || document).querySelectorAll('.sidebar-row[data-tree="1"]')];

    const cleanup = () => {
      ghost?.remove();
      ghost = null;
      childTargetRow?.classList.remove("sd-child-target");
      childTargetRow = null;
      sectionTarget?.classList.remove("sd-section-target");
      sectionTarget = null;
      document.body.classList.remove("dragging-sidebar-item");
      document.querySelectorAll(".sidebar-row.sd-dragging").forEach((r: any) => r.classList.remove("sd-dragging"));
    };

    const renderGhost = (d: any) => {
      if (!ghost) {
        ghost = el("div", { class: "sidebar-ghost" },
          defaultTypeIcon(element.kind, "sidebar-ghost-icon"),
          el("span", { class: "sidebar-ghost-label" }, element.title || element.id));
      }
      ghost.style.top = `${Math.round(d.y)}px`;
      ghost.style.left = `${Math.round(d.left)}px`;
      ghost.style.width = `${Math.round(d.width)}px`;
      if (!ghost.isConnected) document.body.append(ghost);
    };

    const computeDrop = (cx: any, cy: any) => {
      const under = document.elementFromPoint(cx, cy);
      if (!under) return null;
      // Dropping onto a section header or a section's empty area assigns the
      // element to that section (Pages section clears the section).
      const sectionEl = under.closest?.("[data-sidebar-section]");
      const rowEl: any = under.closest?.('.sidebar-row[data-tree="1"]');
      if (rowEl && rowEl.dataset.kind === "page") {
        const rect = rowEl.getBoundingClientRect();
        const appendDrop = sidebarDropDecoration({
          y: cy, rect, kind: rowEl.dataset.kind, id: rowEl.dataset.id,
          draggedId: element.id, depth: Number(rowEl.dataset.depth || 0),
        });
        if (appendDrop) return appendDrop;
      }
      if (sectionEl && !rowEl) {
        const secKey = sectionEl.getAttribute("data-sidebar-section");
        // Only root-level elements can be moved into sections.
        if (element.parent_id) return null;
        const currentSection = element.section ? `sec:${element.section}` : "pages";
        if (secKey === currentSection) return null;
        const rect = sectionEl.getBoundingClientRect();
        return { kind: "section", sectionKey: secKey, x: rect.left, y: Math.max(rect.top + 8, Math.min(cy, rect.bottom - 8)), left: rect.left, width: rect.width };
      }
      if (!sectionEl) return null;
      const domRows = treeRows(sectionEl);
      if (!rowEl) return null;
      const container = sectionEl.querySelector(".items") || sectionEl;
      const treeRect = container.getBoundingClientRect();
      const rows = domRows.map((r: any) => {
        const rect = r.getBoundingClientRect();
        return {
          id: r.dataset.id,
          kind: r.dataset.kind,
          depth: Number(r.dataset.depth || 0),
          parent: r.dataset.parent || "",
          top: rect.top,
          height: rect.height,
        };
      });
      const d: any = computeSidebarDrop({ x: cx, y: cy, rows, dragged: { id: element.id }, treeRect });
      if (d) { d.kind = "tree"; }
      return d;
    };

    const updateHighlight = (d: any) => {
      const next = (d && ((d.kind === "tree" && d.mode === "child") || d.kind === "append-page-link"))
        ? document.querySelector(`.sidebar-row[data-tree="1"][data-kind="page"][data-id="${CSS.escape(d.targetId)}"]`)
        : null;
      if (childTargetRow !== next) {
        childTargetRow?.classList.remove("sd-child-target");
        childTargetRow = next;
        childTargetRow?.classList.add("sd-child-target");
      }
      const nextSec = d && d.kind === "section"
        ? document.querySelector(`[data-sidebar-section="${CSS.escape(d.sectionKey)}"]`)
        : null;
      if (sectionTarget !== nextSec) {
        sectionTarget?.classList.remove("sd-section-target");
        sectionTarget = nextSec;
        sectionTarget?.classList.add("sd-section-target");
      }
    };

    const onMove = (ev: any) => {
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
      if (!dragging) {
        dragging = true;
        document.body.classList.add("dragging-sidebar-item");
        const row = treeRows().find((r: any) => r.dataset.id === element.id && r.dataset.kind === element.kind);
        row?.classList.add("sd-dragging");
      }
      ev.preventDefault();
      drop = computeDrop(ev.clientX, ev.clientY);
      updateHighlight(drop);
      if (!drop) { ghost?.remove(); return; }
      renderGhost(drop);
    };

    const onUp = async () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      cleanup();
      if (!dragging || !drop) { drop = null; return; }
      sidebarDragJustHappened = true;
      setTimeout(() => { sidebarDragJustHappened = false; }, 50);
      const d = drop;
      drop = null;
      if (d.kind === "section") {
        const section = d.sectionKey === "pages" ? null : d.sectionKey.replace(/^sec:/, "");
        const r = await api.request("set_element_section", { kind: element.kind, id: element.id, section });
        if (!r.ok) { console.warn(r.error); return; }
        await refresh();
        render();
        return;
      }
      if (d.kind === "append-page-link") {
        // Dropping onto a page row both makes the dragged item a child of that
        // page (tree reparent, like before) and appends a page link to the
        // target's document content.
        await appendPageReference(d.targetId, element.id);
        const r = await api.request("move_element", { kind: element.kind, id: element.id, parent_id: d.targetId, index: 0 });
        if (!r.ok) { console.warn(r.error); return; }
        state.expanded.add(d.targetId);
        await refresh();
        render();
        return;
      }
      const { parentId, index } = d;
      const r = await api.request("move_element", { kind: element.kind, id: element.id, parent_id: parentId, index });
      if (!r.ok) { console.warn(r.error); return; }
      if (parentId) state.expanded.add(parentId);
      await refresh();
      render();
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function renderSidebarItems() {
    const sel = state.selection;
    const all = state.elements;
    // Children of any element (in search mode, partitionSidebar keeps the
    // descendants of matching parents too).
    const childrenOf = (id: any) => all.filter((e: any) => e.parent_id === id);
    const isActive = (e: any) =>
      (sel.kind === "page" && e.kind === "page" && sel.id === e.id) ||
      (sel.kind === "database" && !sel.inlineKey && e.kind === "database" && sel.id === e.id);
    const q = "";
    const part = partitionSidebar(all, state.meta.sections || [], q);
    // Tree children lookup must respect the search filter too.
    const visibleIds = (() => {
      if (!q) return null;
      const keep = new Set();
      for (const s of part.sections) for (const e of s.items) { keep.add(e.id); const stack = [e.id]; while (stack.length) { const id = stack.pop(); for (const c of childrenOf(id)) { if (!keep.has(c.id)) { keep.add(c.id); stack.push(c.id); } } } }
      for (const e of part.pages) { keep.add(e.id); const stack = [e.id]; while (stack.length) { const id = stack.pop(); for (const c of childrenOf(id)) { if (!keep.has(c.id)) { keep.add(c.id); stack.push(c.id); } } } }
      for (const e of part.favorites) keep.add(e.id);
      return keep;
    })();

    // View rows: a database's saved views listed under the database like
    // subpages (click opens the database with that view selected). Inline
    // database views are page-local: clicking them opens the inline database
    // full view on that local view.
    const viewRowFor = (view: any, owner: any, depth: any, inlineCtx: any = null): any => {
      const inlineKey = inlineCtx ? inlineKeyFor(inlineCtx.pageId, inlineCtx.inlineId) : null;
      const st = state.tableView[inlineKey || owner.id];
      const active = inlineKey
        ? sel.kind === "database" && sel.inlineKey === inlineKey && !!(st && st.activeViewId === view.id)
        : sel.kind === "database" && !sel.inlineKey && sel.id === owner.id && !!(st && st.activeViewId === view.id);
      return el("div", {
        class: `sidebar-row sidebar-view-row${active ? " active" : ""}`,
        style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
        "data-kind": "view",
        "data-view-id": view.id,
        "data-table-id": owner.id,
        ...(inlineKey ? { "data-inline-page-id": inlineCtx.pageId, "data-inline-id": inlineCtx.inlineId } : {}),
        "data-depth": String(depth),
      },
        el("button", {
          class: "item",
          title: view.name,
          onclick: async (ev: any) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (inlineCtx) {
              await openInlineDatabase(inlineCtx.pageId, inlineCtx.inlineId, { viewId: view.id });
              return;
            }
            if (state.selection.kind === "database" && !state.selection.inlineKey && state.selection.id === owner.id) {
              await selectTableView(owner.id, view.id);
            } else {
              await openElement("database", owner.id);
              await selectTableView(owner.id, view.id);
            }
          },
        },
          el("span", { class: "sidebar-icon-wrap" },
            (() => {
              const icon = view && view.icon ? String(view.icon) : "";
              if (icon.startsWith("material:")) return el("span", { class: "el-icon mi sidebar-icon", "data-material-icon": icon.slice(9) }, icon.slice(9));
              if (icon) return el("span", { class: "sidebar-icon sidebar-view-emoji" }, icon);
              const def = view && view.layout === "list" ? "format_list_bulleted" : view && view.layout === "board" ? "view_kanban" : view && view.layout === "calendar" ? "calendar_month" : view && view.layout === "dashboard" ? "dashboard" : view && view.layout === "timeline" ? "timeline" : "table_chart";
              return el("span", { class: "el-icon mi sidebar-icon", "data-material-icon": def }, def);
            })(),
          ),
          el("span", { class: "item-label" }, view.name || view.id),
        ),
      );
    };

    // A synthetic sidebar row for an inline database that embeds an existing
    // database (not already a child of this page). It lists the page-local views.
    const inlineDatabaseRowFor = (pageEl: any, entry: any, depth: any) => {
      const sid = inlineKeyFor(pageEl.id, entry.id);
      const dbEl = all.find((x: any) => x.kind === "database" && x.id === entry.table_id);
      const views = Array.isArray(entry.views) ? entry.views : [];
      const expanded = state.expanded.has(sid);
      const active = sel.kind === "database" && sel.inlineKey === sid;
      const row = el("div", {
        class: `sidebar-row sidebar-inline-row${active ? " active" : ""}${views.length ? " has-children" : ""}${expanded ? " expanded" : ""}`,
        style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
        "data-kind": "inline-database",
        "data-inline-id": entry.id,
        "data-table-id": entry.table_id,
        "data-page-id": pageEl.id,
        "data-depth": String(depth),
      },
        el("button", {
          class: "item",
          title: dbEl?.title || entry.table_id,
          onclick: async (ev: any) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.target.closest?.(".tree-chevron")) return;
            await openInlineDatabase(pageEl.id, entry.id);
          },
        },
          el("span", { class: "sidebar-icon-wrap" },
            renderIconEl(dbEl?.icon, dbEl?.icon_image, { className: "sidebar-icon", color: dbEl?.icon_color }) || defaultTypeIcon("database"),
            views.length
              ? el("span", {
                  class: `tree-chevron${expanded ? " open" : ""}`, role: "button",
                  "aria-label": expanded ? "Collapse" : "Expand", "aria-expanded": expanded ? "true" : "false",
                  title: expanded ? "Collapse" : "Expand",
                  onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); toggleExpanded(sid); },
                })
              : null,
          ),
          el("span", { class: "item-label" }, dbEl?.title || entry.table_id),
        ),
      );
      const nodes = [row];
      if (expanded) {
        for (const v of views) nodes.push(viewRowFor(v, { id: entry.table_id }, depth + 1, { pageId: pageEl.id, inlineId: entry.id }));
      }
      return nodes;
    };

    // One sidebar row. In the tree (`treeMode`) a page/database with children
    // gets the hover chevron that replaces its icon; favourite rows are flat.
    // A database's children are its child pages plus its saved views.
    const rowFor = (e: any, depth: any, treeMode: any = true, inlineCtx: any = null): any => {
      const active = isActive(e);
      const kids = treeMode ? childrenOf(e.id).filter((k: any) => !visibleIds || visibleIds.has(k.id)) : [];
      const baseViews = treeMode && e.kind === "database" ? (e.views || []) : [];
      const localViews = inlineCtx
        ? ((inlineCtx as any).entries || []).flatMap((entry: any) => (entry.views || []).map((v: any) => ({ view: v, ctx: { pageId: inlineCtx.pageId, inlineId: entry.id } })))
        : [];
      const pageInlineCount = treeMode && e.kind === "page" ? (e.inline_databases || []).length : 0;
      const hasChildren = kids.length + baseViews.length + localViews.length + pageInlineCount > 0;
      const expanded = state.expanded.has(e.id);
      const iconEl = renderIconEl(e.icon, e.icon_image, { className: "sidebar-icon", color: e.icon_color });
      const nodes = [];
      nodes.push(
        el(
          "div",
          {
            class: `sidebar-row${active ? " active" : ""}${hasChildren ? " has-children" : ""}${expanded ? " expanded" : ""}${e.kind === "database" && e.source_table_id ? " is-extension" : ""}`,
            style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
            "data-kind": e.kind,
            "data-id": e.id,
            "data-depth": String(depth),
            "data-parent": e.parent_id || "",
            "data-source-table-id": e.kind === "database" ? (e.source_table_id || "") : null,
            "data-tree": treeMode ? "1" : null,
            oncontextmenu: (ev: any) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (sidebarMenu && sidebarMenu.kind === e.kind && sidebarMenu.id === e.id) { closeSidebarMenu(); return; }
              openSidebarMenu(e.kind, e.id, null, { x: ev.clientX, y: ev.clientY });
            },
          },
          el(
            "button",
            { class: "item", onclick: async (ev: any) => {
              if (ev.target.closest?.(".tree-chevron")) return;
              if (sidebarDragJustHappened) { sidebarDragJustHappened = false; return; }
              if (inlineCtx && inlineCtx.entries && inlineCtx.entries.length) {
                await openInlineDatabase(inlineCtx.pageId, inlineCtx.entries[0].id);
                return;
              }
              await openElement(e.kind, e.id);
            },
              onmousedown: (ev: any) => {
                if (!treeMode || ev.button !== 0) return;
                if (ev.target.closest?.(".tree-chevron") || ev.target.closest?.(".sidebar-actions")) return;
                startSidebarDrag(ev, e, depth);
              } },
            // Icon and chevron share one 16px box: on hover the chevron replaces
            // the icon (rows with/without children align at the same x).
            el("span", { class: "sidebar-icon-wrap" },
              iconEl || defaultTypeIcon(e.kind),
              hasChildren
                ? el("span", {
                    class: `tree-chevron${expanded ? " open" : ""}`, role: "button",
                    "aria-label": expanded ? "Collapse" : "Expand", "aria-expanded": expanded ? "true" : "false",
                    title: expanded ? "Collapse" : "Expand",
                    onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); toggleExpanded(e.id); },
                  })
                : null,
            ),
            el("span", { class: "item-label" }, e.title || e.id),
            e.kind === "database" && e.source_table_id ? el("span", { class: "extension-mark mi", title: "Extension of another database" }, "extension") : null,
            isElementPrivate(e) ? el("span", { class: "private-mark mi", title: "Private — hidden from AI and MCP" }, "visibility_off") : null,
          ),
          el(
            "div",
            { class: "sidebar-actions" },
            el("button", {
              class: "sidebar-ctl sidebar-plus",
              title: e.kind === "database" ? "Add a page" : "Add a child page inside",
              onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); addInsideElement(e); },
            }, "+"),
            el("button", {
              class: "sidebar-ctl sidebar-dots",
              title: "More actions",
              onmousedown: (ev: any) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (sidebarMenu && sidebarMenu.kind === e.kind && sidebarMenu.id === e.id) { closeSidebarMenu(); return; }
                closeSidebarRename();
                openSidebarMenu(e.kind, e.id, ev.currentTarget);
              },
            }, "⋮"),
          ),
        ),
      );
      if (expanded) {
        for (const v of baseViews) nodes.push(viewRowFor(v, e, depth + 1));
        for (const lv of localViews) nodes.push(viewRowFor(lv.view, e, depth + 1, lv.ctx));
        const pageInline = treeMode && e.kind === "page" ? (e.inline_databases || []) : [];
        const childDbInline = new Map();
        const orphanInline = [];
        for (const entry of pageInline) {
          const childDb = kids.find((k: any) => k.kind === "database" && k.id === entry.table_id);
          if (childDb) {
            const list = childDbInline.get(childDb.id) || [];
            list.push(entry);
            childDbInline.set(childDb.id, list);
          } else {
            orphanInline.push(entry);
          }
        }
        for (const entry of orphanInline) nodes.push(...inlineDatabaseRowFor(e, entry, depth + 1));
        for (const k of kids) {
          const entries: any = childDbInline.get(k.id) || null;
          nodes.push(...rowFor(k, depth + 1, true, entries ? { pageId: e.id, entries } : null));
        }
      }
      return nodes;
    };

    const itemsBody = (list: any, treeMode: any) => el("div", { class: "items" }, ...list.flatMap((e: any) => rowFor(e, 0, treeMode)));

    // "+ New page" as a page-like row at the top of the sidebar.
    const newPageRow = workspaceReadonly() ? null : el("div", {
      class: "sidebar-row sidebar-newpage",
    },
      el("button", {
        class: "item newpage-item",
        title: "New page or database",
        onmousedown: (e: any) => { e.preventDefault(); openNewPageMenu({ currentTarget: e.currentTarget, preventDefault() {} }); },
      },
        el("span", { class: "sidebar-icon-wrap" }, el("span", { class: "newpage-icon mi" }, "edit_square")),
        el("span", { class: "item-label" }, "New page"),
      ),
    );

    const sectionsEls = [];
    for (const sec of part.sections) {
      const key = `sec:${sec.id}`;
      sectionsEls.push(renderSidebarSection(key, sec.name, sec.items.length,
        sec.items.length ? itemsBody(sec.items, true) : el("div", { class: "sidebar-section-empty" }, "Drag pages here"),
        { plus: { section: sec.id }, plusTitle: `New page in ${sec.name}` }));
    }
    const pagesSection = part.showPages
      ? renderSidebarSection("pages", "Pages", part.pages.length, itemsBody(part.pages, true), { plus: {}, plusTitle: "New page" })
      : null;
    const favSection = part.showFavorites
      ? renderSidebarSection("favorites", "Favorites", part.favorites.length, itemsBody(part.favorites, false))
      : null;

    const emptyNote = part.favorites.length === 0 && part.sections.every((s: any) => s.items.length === 0) && !part.showPages
      ? el("div", { class: "rootline sidebar-empty-note" }, "Empty workspace — create a page or database above.")
      : null;

    return el(
      "div",
      { class: "items sidebar-sections" },
      newPageRow,
      emptyNote,
      favSection,
      ...sectionsEls,
      pagesSection,
    );
  }

  /**
   * "+ New page" popover: an empty page needs to know what it is — a page or a
   * database. (Page templates will join this menu later.)
   */
  return {
    closeSidebarMenu, closeSidebarRename, showToast, linkFor, descendantIds, confirmDialog,
    confirmDeleteDialog, duplicatePropertyDialog, confirmDeleteProperty, duplicatePropertyFlow,
    deleteElement, deleteRowWithConfirmation, openCreateExtensionDialog, confirmDiscardExtension,
    openMergeExtensionDialog, confirmAndDeleteElement, confirmAndDeleteRowPage, deleteRowPage,
    openPullOutOfDatabaseDialog, sidebarAction, openSidebarRename, renderSidebarMenu, openSidebarMenu,
    addInsideElement, appendPageReference, toggleExpanded, toggleSidebarSection, renderSidebarSection,
    defaultTypeIcon, startSidebarDrag, renderSidebarItems,
    getSidebarMenu: () => sidebarMenu, getSidebarRename: () => sidebarRename,
  };
}
