// Database row/board-card context menus, row selection actions and bulk edit dialog.
import { rowValue } from "../row-value.js";
import { bulkEditableColumns, bulkParseValue } from "../bulk-edit-model.js";
import { propTypeForColumn, columnIcon, dateConfigForColumn, optionNames } from "../properties-model.js";
import { isPinnedToHome } from "../home-model.js";
import { copyClipboardText } from "../clipboard.js";
import type { ElBuilder } from "./types.js";

export interface DatabaseRowMenusContext {
  addRowNear: any;
  api: any;
  closeIconPicker: any;
  confirmDialog: any;
  currentReadonly: any;
  currentTableData: any;
  dbRequest: any;
  deleteRowWithConfirmation: any;
  el: ElBuilder;
  getIconPicker: () => any;
  homeConfig: any;
  linkFor: any;
  openBulkIconPicker: any;
  openDatabaseRow: any;
  openElement: any;
  openPullOutOfDatabaseDialog: any;
  realTableId: any;
  reloadTable: any;
  rememberIcon: any;
  renderIconEl: any;
  rerenderMain: any;
  showToast: any;
  state: any;
  toggleHomePinEntry: any;
}

export function createDatabaseRowMenusFeature(ctx: DatabaseRowMenusContext) {
  const { addRowNear, api, closeIconPicker, confirmDialog, currentReadonly, currentTableData, dbRequest, deleteRowWithConfirmation, el, getIconPicker, homeConfig, linkFor, openBulkIconPicker, openDatabaseRow, openElement, openPullOutOfDatabaseDialog, realTableId, reloadTable, rememberIcon, renderIconEl, rerenderMain, showToast, state, toggleHomePinEntry } = ctx;
  let dbRowMenu: any = null;
  let dbRowMenuCleanup: any = null;
  function closeDbRowMenu() {
    dbRowMenuCleanup?.();
    dbRowMenuCleanup = null;
    dbRowMenu?.remove();
    dbRowMenu = null;
  }

  /** Right-click menu on a board card: open the card page, move it to another
   *  board column (side submenu), or delete the row (and its row page). Closes
   *  on outside click, Escape, scroll, resize. */
  function openBoardCardMenu(ev: any, row: any, tableId: any, locked: any = false, move: any = null) {
    ev.preventDefault();
    ev.stopPropagation();
    closeDbRowMenu();
    let sub: any = null;
    const closeSub = () => { sub?.remove(); sub = null; };
    const item = (label: any, icon: any, fn: any, extra: any = "") => el("button", {
      class: `prop-menu-item${extra ? " " + extra : ""}`,
      onmousedown: async (e: any) => {
        e.preventDefault(); e.stopPropagation();
        closeDbRowMenu();
        fn();
      },
    }, el("span", { class: "prop-menu-icon mi" }, icon), el("span", { class: "prop-menu-label" }, label));
    const menu = el("div", { class: "page-menu prop-menu row-menu board-card-menu" });
    const cardPin = { kind: "row", id: row.id, table_id: realTableId(tableId) };
    if (row.page) {
      menu.append(
        item("Open page", "open_in_new", () => openDatabaseRow(row.page, currentTableData(tableId))),
        item("Open in new tab", "tab", () => openElement("page", row.page, { newTab: true })),
        item("Pull out of database…", "logout", () => openPullOutOfDatabaseDialog(row.page, { table_id: realTableId(tableId), row_id: row.id }, row.Name || row.title || "")),
        item(isPinnedToHome(homeConfig(), cardPin) ? "Unpin from Home" : "Pin to Home", "home", () => void toggleHomePinEntry(cardPin)),
      );
    }
    const moveColumns = move && Array.isArray(move.columns) ? move.columns : null;
    if (!locked && move && move.key && moveColumns && moveColumns.length) {
      const openSub = () => {
        if (sub || !menu.isConnected) return;
        sub = el("div", { class: "page-menu prop-menu row-menu board-card-menu board-card-submenu" });
        for (const col of moveColumns) {
          const label = col === "" ? "No value" : String(col);
          const isCurrent = String(move.current ?? "") === String(col);
          sub.append(el("button", {
            class: `prop-menu-item${isCurrent ? " current" : ""}`,
            onmousedown: async (e: any) => {
              e.preventDefault(); e.stopPropagation();
              closeDbRowMenu();
              if (isCurrent) return;
              const res = await dbRequest("set_cell", { rowId: row.id, key: move.key, tableId: realTableId(tableId), value: col === "" ? null : col });
              if (res) await reloadTable(tableId);
            },
          }, el("span", { class: "prop-menu-icon mi" }, isCurrent ? "check" : "view_column"), el("span", { class: "prop-menu-label" }, label)));
        }
        document.body.append(sub);
        const mr = menu.getBoundingClientRect();
        sub.style.left = `${Math.round(mr.right + 4)}px`;
        sub.style.top = `${Math.round(mr.top)}px`;
        requestAnimationFrame(() => {
          if (!sub) return;
          const sr = sub.getBoundingClientRect();
          if (sr.right > window.innerWidth - 8) sub.style.left = `${Math.max(8, mr.left - sr.width - 4)}px`;
          if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
        });
      };
      const moveItem = el("button", {
        class: "prop-menu-item has-submenu",
        onmouseenter: () => openSub(),
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openSub(); },
      },
        el("span", { class: "prop-menu-icon mi" }, "swap_horiz"),
        el("span", { class: "prop-menu-label" }, "Move card to column"),
        el("span", { class: "prop-menu-arrow" }, "›"),
      );
      if (menu.children.length) menu.append(el("div", { class: "menu-sep" }));
      menu.append(moveItem);
    }
    if (!locked) {
      if (menu.children.length) menu.append(el("div", { class: "menu-sep" }));
      menu.append(item("Delete card", "delete", async () => {
        const ctxId = realTableId(tableId);
        let res = await dbRequest("delete_row", { rowId: row.id, tableId: ctxId });
        if (res && res.needs_confirmation) {
          const exts = Array.isArray(res.extensions) ? res.extensions : [];
          const names = exts.map((e: any) => e.title || e.name || e.id).filter(Boolean);
          const ok = await confirmDialog({
            title: "Delete shared page?",
            message: `This page is shared with an extension. Deleting it removes the canonical page from the source database and from every extension sibling.${names.length ? ` It carries extension data in: ${names.join(", ")}.` : ""} This can't be undone.`,
            confirmLabel: "Delete page",
          });
          if (!ok) return;
          res = await dbRequest("delete_row", { rowId: row.id, tableId: ctxId, confirm: true });
        }
        if (res) await reloadTable(tableId);
      }, "danger"));
    }
    menu.style.left = `${Math.round(ev.clientX)}px`;
    menu.style.top = `${Math.round(ev.clientY)}px`;
    document.body.append(menu);
    requestAnimationFrame(() => {
      const mr = menu.getBoundingClientRect();
      if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
      if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - mr.height - 8)}px`;
    });
    dbRowMenu = menu;
    const onDown = (e: any) => {
      if (!menu.isConnected) { closeDbRowMenu(); return; }
      if (e.target.closest?.(".row-menu")) return;
      closeDbRowMenu();
    };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); closeDbRowMenu(); } };
    const onScroll = () => closeDbRowMenu();
    const onResize = () => closeDbRowMenu();
    setTimeout(() => {
      document.addEventListener("mousedown", onDown, true);
      document.addEventListener("keydown", onKey, true);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onResize);
    }, 0);
    dbRowMenuCleanup = () => {
      closeSub();
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }

  /** Right-click a database table page or list item: open the page actions at the cursor. */
  function openRowContextMenu(ev: any, rowId: any, tableId: any) {
    const target = ev.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    ev.preventDefault();
    ev.stopPropagation();
    openRowMenu(null, rowId, tableId, { x: ev.clientX, y: ev.clientY });
  }

  /** Row menu (opened from the in-cell drag handle or right-clicking a table/list
   *  row): open page, open in new tab, pull out of database, insert above/below,
   *  select, copy link and delete. Closes on outside click, Escape, scroll,
   *  resize or after an action. */
  function openRowMenu(anchor: any, rowId: any, tableId: any, point: any = null) {
    closeDbRowMenu();
    const data = currentTableData(tableId);
    const row = (data?.rows || []).find((r: any) => r.id === rowId) || null;
    const selected = !!(state.rowSelection[tableId] && state.rowSelection[tableId].has(rowId));
    const item = (label: any, icon: any, fn: any, extra: any = "") => el("button", {
      class: `prop-menu-item${extra ? " " + extra : ""}`,
      onmousedown: async (e: any) => {
        e.preventDefault(); e.stopPropagation();
        closeDbRowMenu();
        fn();
      },
    }, el("span", { class: "prop-menu-icon mi" }, icon), el("span", { class: "prop-menu-label" }, label));
    const pinEntry = { kind: "row", id: rowId, table_id: realTableId(tableId) };
    const menu = el("div", { class: "page-menu prop-menu row-menu" },
      row && row.page ? item("Open page", "open_in_new", () => openDatabaseRow(row.page, data)) : null,
      row && row.page ? item("Open in new tab", "tab", () => openElement("page", row.page, { newTab: true })) : null,
      row && row.page ? item("Pull out of database…", "logout", () => openPullOutOfDatabaseDialog(row.page, { table_id: realTableId(tableId), row_id: rowId }, row.Name || row.title || "")) : null,
      item(isPinnedToHome(homeConfig(), pinEntry) ? "Unpin from Home" : "Pin to Home", "home", () => void toggleHomePinEntry(pinEntry)),
      item("Insert page above", "arrow_upward", () => addRowNear(tableId, rowId, true)),
      item("Insert page below", "arrow_downward", () => addRowNear(tableId, rowId, false)),
      el("div", { class: "menu-sep" }),
      item(selected ? "Deselect page" : "Select page", "check_box", () => toggleRowSelection(tableId, rowId)),
      row && row.page ? item("Copy link", "link", async () => {
        const link = linkFor("page", row.page);
        const copied = await copyClipboardText(link);
        showToast(copied ? `Link copied: ${link}` : "Could not copy link");
      }) : null,
      item("Delete page", "delete", async () => {
        const res = await deleteRowWithConfirmation(rowId, tableId);
        if (res) await reloadTable(tableId);
      }, "danger"),
    );

    document.body.append(menu);
    const r = point
      ? { left: point.x, top: point.y, bottom: point.y }
      : anchor.getBoundingClientRect();
    menu.style.left = `${Math.round(r.left)}px`;
    menu.style.top = `${Math.round(point ? r.top : r.bottom + 4)}px`;
    requestAnimationFrame(() => {
      const mr = menu.getBoundingClientRect();
      if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
      if (mr.bottom > window.innerHeight - 8) {
        menu.style.top = `${Math.max(8, point ? r.top - mr.height : r.top - mr.height - 4)}px`;
      }
    });
    dbRowMenu = menu;
    const onDown = (e: any) => {
      if (!menu.isConnected) { closeDbRowMenu(); return; }
      if (e.target.closest?.(".row-menu")) return;
      closeDbRowMenu();
    };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); closeDbRowMenu(); } };
    const onScroll = () => closeDbRowMenu();
    const onResize = () => closeDbRowMenu();
    // Defer so the opening mousedown does not immediately close it.
    setTimeout(() => {
      document.addEventListener("mousedown", onDown, true);
      document.addEventListener("keydown", onKey, true);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onResize);
    }, 0);
    dbRowMenuCleanup = () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }

  /** Selected row ids for a table (session state). */
  function rowSelectionFor(tableId: any) {
    if (!state.rowSelection[tableId]) state.rowSelection[tableId] = new Set();
    return state.rowSelection[tableId];
  }

  function toggleRowSelection(tableId: any, rowId: any) {
    const sel = rowSelectionFor(tableId);
    if (sel.has(rowId)) sel.delete(rowId); else sel.add(rowId);
    const tr = document.querySelector(`.db-table-editor tr[data-row-id="${CSS.escape(rowId)}"]`);
    tr?.classList.toggle("row-selected", sel.has(rowId));
    const chk = tr?.querySelector(".cell-row-check");
    if (chk) { chk.classList.toggle("checked", sel.has(rowId)); chk.textContent = sel.has(rowId) ? "✓" : ""; }
    rerenderMain();
  }

  async function deleteSelectedRows(tableId: any) {
    const sel = rowSelectionFor(tableId);
    const ids = [...sel];
    for (const id of ids) {
      const res = await deleteRowWithConfirmation(id, tableId);
      if (res) sel.delete(id);
      else break;
    }
    rerenderMain();
    await reloadTable(tableId);
  }

  /** Bulk-edit properties (and page icons) for the selected rows. */
  function openBulkPropertiesDialog(tableId: any, data: any) {
    document.querySelectorAll(".db-bulk-overlay").forEach((n: any) => n.remove());
    const ro = currentReadonly();
    if (ro || data?.locked) { showToast("Locked — unlock to edit selected pages"); return; }
    const selectedIds = new Set(rowSelectionFor(tableId));
    const tableData = currentTableData(tableId) || data;
    const selectedRows = (tableData?.rows || []).filter((r: any) => selectedIds.has(r.id));
    if (!selectedRows.length) { showToast("Select pages first"); return; }
    const defs = bulkEditableColumns(tableData?.column_defs || []);
    const overlay = el("div", { class: "confirm-overlay db-bulk-overlay" });
    let iconChange: any = null;
    const iconPreview = el("span", { class: "db-bulk-icon-preview" }, "No change to page icons");
    const setIconChange = (payload: any) => {
      iconChange = payload;
      if (payload == null) {
        iconPreview.replaceChildren("No change to page icons");
        return;
      }
      if (payload.icon == null) {
        iconPreview.replaceChildren(el("span", { class: "db-bulk-icon-empty" }, "Clear icon"), el("span", { class: "form-hint" }, "Icons will be cleared on all selected pages"));
        return;
      }
      const iconNode = renderIconEl(payload.icon, null, { color: payload.icon_color || null });
      iconPreview.replaceChildren(
        iconNode || el("span", { class: "db-bulk-icon-empty" }, "Icon"),
        el("span", { class: "form-hint" }, "Icon will be set on all selected pages"),
      );
    };
    const chooseBtn = el("button", {
      class: "small-btn db-bulk-icon-btn icon-picker-anchor", type: "button",
      onclick: (e: any) => {
        e.preventDefault();
        openBulkIconPicker(chooseBtn, (payload: any) => {
          if (payload?.icon && typeof payload.icon === "string") rememberIcon(payload.icon);
          setIconChange(payload);
        });
      },
    }, "Choose icon…");
    const clearBtn = el("button", {
      class: "small-btn db-bulk-icon-clear", type: "button",
      onclick: (e: any) => { e.preventDefault(); closeIconPicker(); setIconChange({ icon: null }); },
    }, "Clear icon");

    const placeholderFor = (def: any, ptype: any) => {
      if (ptype === "date") {
        const fmt = (dateConfigForColumn(def) || {}).format || "date";
        return fmt === "range" ? "YYYY-MM-DD/YYYY-MM-DD" : fmt === "datetime" ? "YYYY-MM-DDTHH:MM" : "YYYY-MM-DD";
      }
      if (ptype === "multi_select") return "Comma-separated values";
      if (ptype === "number") return "Number";
      if (ptype === "select") return "Choose option";
      return "Value";
    };
    const selectValuesFor = (def: any) => {
      const names = [...optionNames(def.config && Array.isArray(def.config.options) ? def.config.options : [])];
      for (const row of tableData?.rows || []) {
        const v = rowValue(row, def);
        const vals = Array.isArray(v) ? v : (v == null || v === "" ? [] : [v]);
        for (const x of vals) { const s = String(x); if (s && !names.includes(s)) names.push(s); }
      }
      return names;
    };
    const propRows = defs.map((def: any) => {
      const ptype = propTypeForColumn(def);
      const cb = el("input", { type: "checkbox", class: "db-bulk-prop-check", "aria-label": `Set ${def.label || def.key}` });
      let control;
      if (ptype === "checkbox") {
        control = el("select", { class: "form-input db-bulk-property-value" },
          el("option", { value: "true" }, "Checked"), el("option", { value: "false" }, "Unchecked"));
        control.value = "true";
      } else if (ptype === "select") {
        control = el("select", { class: "form-input db-bulk-property-value" },
          el("option", { value: "" }, "Clear value…"),
          ...selectValuesFor(def).map((name: any) => el("option", { value: name }, name)));
        control.value = "";
      } else {
        control = el("input", {
          class: "form-input db-bulk-property-value", type: "text",
          placeholder: placeholderFor(def, ptype),
        });
      }
      const mark = () => { cb.checked = true; };
      control.addEventListener("input", mark);
      control.addEventListener("change", mark);
      const row = el("div", { class: "db-bulk-row" },
        el("label", { class: "db-bulk-row-head" },
          cb,
          el("span", { class: "prop-type-icon mi", "aria-hidden": "true" }, columnIcon(def)),
          el("span", { class: "db-bulk-prop-name" }, def.label || def.key),
        ),
        control,
      );
      row.__bulk = { def, cb, control, ptype };
      return row;
    });
    const error = el("div", { class: "form-warning db-bulk-error", role: "alert" });
    const applyBtn = el("button", { class: "small-btn primary-btn db-bulk-apply", type: "button" }, `Apply to ${selectedRows.length} page${selectedRows.length === 1 ? "" : "s"}`);
    const close = () => {
      closeIconPicker();
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    };
    const onKey = (e: any) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); e.stopPropagation();
      if (getIconPicker()) { closeIconPicker(); return; }
      close();
    };
    const apply = async () => {
      error.textContent = "";
      const changes = [];
      for (const row of propRows) {
        const { def, cb, control } = row.__bulk;
        if (!cb.checked) continue;
        const parsed = bulkParseValue(def, control.value);
        if (!parsed.ok) {
          error.textContent = `${def.label || def.key}: ${parsed.error}`;
          control.focus();
          return;
        }
        changes.push({ key: def.key, value: parsed.value });
      }
      if (!changes.length && !iconChange) {
        error.textContent = "Choose at least one property or page icon to change.";
        return;
      }
      applyBtn.disabled = true;
      applyBtn.textContent = "Applying…";
      const failures = [];
      let updated = 0;
      for (const row of selectedRows) {
        let changed = false;
        if (iconChange) {
          if (row.page) {
            const r = await api.request("set_icon", { kind: "page", id: row.page, ...iconChange });
            if (r && r.ok) changed = true;
            else failures.push(r?.error || `Could not set icon for ${row.id}`);
          } else {
            failures.push(`No page for ${row.id}`);
          }
        }
        for (const change of changes) {
          const r = await api.request("set_cell", { rowId: row.id, key: change.key, tableId: realTableId(tableId), value: change.value });
          if (r && r.ok) changed = true;
          else failures.push(r?.error || `Could not update ${row.id}`);
        }
        if (changed) updated += 1;
      }
      close();
      await reloadTable(tableId);
      if (failures.length) showToast(`Updated ${updated} pages; ${failures.length} change${failures.length === 1 ? "" : "s"} failed: ${failures[0]}`);
      else showToast(`Updated ${updated} page${updated === 1 ? "" : "s"}`);
    };
    applyBtn.addEventListener("click", () => void apply());
    overlay.append(el("div", { class: "confirm-dialog db-bulk-dialog", role: "dialog", "aria-label": "Set properties" },
      el("h3", {}, "Set properties"),
      el("div", { class: "form-hint" }, `Apply values to ${selectedRows.length} selected page${selectedRows.length === 1 ? "" : "s"}. Only ticked fields and a chosen page icon are changed; empty text clears a value.`),
      el("div", { class: "db-bulk-icon-row" },
        el("div", { class: "db-bulk-icon-label" },
          el("span", { class: "form-label-text" }, "Page icon"),
          el("span", { class: "form-hint" }, "Set or clear the icon for every selected page"),
        ),
        iconPreview,
        el("div", { class: "db-bulk-icon-actions" }, chooseBtn, clearBtn),
      ),
      el("div", { class: "db-bulk-props-head" }, "Properties"),
      defs.length
        ? el("div", { class: "db-bulk-props" }, ...propRows)
        : el("div", { class: "form-hint" }, "No bulk-editable properties in this database."),
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        applyBtn,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    overlay.querySelector(".confirm-dialog")?.addEventListener("mousedown", (e: any) => e.stopPropagation());
    document.body.append(overlay);
  }

  // ---- Database row marquee selection (drag across rows) ---------------------
  return {
    closeDbRowMenu, openBoardCardMenu, openRowContextMenu, openRowMenu, rowSelectionFor,
    toggleRowSelection, deleteSelectedRows, openBulkPropertiesDialog,
    getDbRowMenu: () => dbRowMenu,
  };
}
