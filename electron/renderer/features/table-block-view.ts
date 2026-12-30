// Interactive table block editor: grid rendering, selection, cell editing,
// context/line menus, column type/sort submenus, row/col resizing and chooser.
import { moveBlock } from "../block-nav.js";
import { createTable, parseTable, serializeTable, cellText, setCellText, insertRow, deleteRow, insertCol, deleteCol, setColWidth, setRowHeight, toggleHeaderRow, toggleHeaderCol, mergeCells, splitCell, cellCoverage, isMerged, clampTableSize, duplicateCol, duplicateRow, clearCol, clearRow, moveCell, nearAddButton, setColumnType, setColumnSort, parseColumnOptions, TABLE_COLUMN_TYPES } from "../table-block.js";
import type { ElBuilder } from "./types.js";

export interface TableBlockViewContext {
  el: ElBuilder;
  state: any;
  applyBlockNav: (blocks: any[], result: any) => any;
  blockEditorData: () => any;
  blocksCommit: () => void;
  caretClientRect: (...args: any[]) => any;
  clearBlockSelection: (opts?: any) => void;
  currentReadonly: () => boolean;
  domToMarkdown: (root: any) => string;
  editorBlocks: () => any[];
  focusTitleEnd: () => void;
  newBlock: (type?: string, text?: string, checked?: boolean, depth?: number) => any;
  openElement: (kind: string, id: string, opts?: any) => Promise<any>;
  render: () => void;
  rerenderMain: () => void;
  selectBlockForKeyboard: (uid: any) => void;
  setActiveBlock: (uid: any) => void;
  setEditableInlineHtml: (editable: any, text: string) => void;
  syncEditableInlineRendering: (editable: any, markdown: string) => void;
}

export function createTableBlockViewFeature(ctx: TableBlockViewContext) {
  const {
    el, state, applyBlockNav, blockEditorData, blocksCommit, caretClientRect, clearBlockSelection,
    currentReadonly, domToMarkdown, editorBlocks, focusTitleEnd, newBlock, openElement, render,
    rerenderMain, selectBlockForKeyboard, setActiveBlock, setEditableInlineHtml,
    syncEditableInlineRendering,
  } = ctx;
  // Model helpers live in table-block.js; the block text is JSON (see
  // docs/superpowers/specs/2026-12-19-table-block-design.md). Selection state is
  // per table block (grid coords) kept module-level so re-renders keep it.
  let tableSel: any = null; // { uid, r0, c0, r1, c1 }
  let tableDrag: any = null; // { uid, r, c, moved }
  let tableResize: any = null; // { kind: "col"|"row", uid, index, start, size }
  let tableCtxMenuEl: any = null;

  function closeTableCtxMenu() {
    tableCtxMenuEl?.remove();
    tableCtxMenuEl = null;
  }

  function closeTableCtxMenuIfOutside(target: any): void {
    if (tableCtxMenuEl && !tableCtxMenuEl.contains(target)) closeTableCtxMenu();
  }

  // Hover highlight (row/column) + the column/row "line" menu (searchable, like
  // a block menu: Header toggle, Insert left/right or above/below, Duplicate,
  // Clear contents, Delete).
  let tableHover: any = null; // { uid, r, c }
  let tableHoverTimer: any = null;
  let tableHoverOnHandle = false;

  /** Hide the row/column hover after a short delay so the pointer can travel
   *  from the cell to its handle (which sits outside the cell). */
  function queueTableHoverClear(uid: any) {
    clearTimeout(tableHoverTimer);
    tableHoverTimer = setTimeout(() => {
      if (tableHoverOnHandle) return;
      if (tableHover && tableHover.uid === uid) applyTableHover(uid, null, null);
    }, 180);
  }

  function cancelTableHoverClear() {
    clearTimeout(tableHoverTimer);
    tableHoverTimer = null;
  }

  function applyTableHover(uid: any, r: any, c: any) {
    cancelTableHoverClear();
    tableHover = r == null || c == null ? null : { uid, r, c };
    for (const cell of [...document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)] as any[]) {
      const td: any = cell.closest(".table-td");
      if (!td) continue;
      const rr = Number(cell.dataset.r), cc = Number(cell.dataset.c);
      td.classList.toggle("row-hover", !!tableHover && rr === r);
      td.classList.toggle("col-hover", !!tableHover && cc === c);
      const colHandle = td.querySelector(":scope > .table-col-handle");
      if (colHandle) colHandle.classList.toggle("visible", !!tableHover && cc === c);
      const rowHandle = td.querySelector(":scope > .table-row-handle");
      if (rowHandle) rowHandle.classList.toggle("visible", !!tableHover && rr === r);
    }
  }

  const TBL_ICON = {
    header: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 6h12M6.5 6v7.5"/></svg>',
    left: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8h-9M7 4.5 3.5 8 7 11.5"/></svg>',
    right: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9M9 4.5 12.5 8 9 11.5"/></svg>',
    up: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V4M4.5 7.5 8 4l3.5 3.5"/></svg>',
    down: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v9M4.5 8.5 8 12l3.5-3.5"/></svg>',
    duplicate: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>',
    clear: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/></svg>',
    sort: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v10M2.5 5.5 5 3l2.5 2.5M11 13V3M8.5 10.5 11 13l2.5-2.5"/></svg>',
    trash: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v4M9.2 7v4"/></svg>',
  };

  const TBL_COLUMN_TYPE_LABELS: Record<string, string> = { text: "Text", select: "Select", multi_select: "Multi-select", date: "Date", number: "Number", url: "URL", email: "Email" };
  const TBL_COLUMN_TYPE_ICONS: Record<string, string> = { text: "segment", select: "arrow_drop_down_circle", multi_select: "format_list_bulleted", date: "event", number: "numbers", url: "link", email: "alternate_email" };

  function openTableColumnTypeConfig({ title, label, placeholder = "", value, inputType = "text", min = null, max = null, onSave }: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const input = el("input", { class: "form-input", type: inputType, placeholder: placeholder || "", value: value ?? "", min: min ?? null, max: max ?? null });
    const submit = () => { const v = input.value; close(); onSave(v); };
    const dialog = el("div", { class: "confirm-dialog" },
      el("h3", { class: "confirm-title" }, title),
      el("label", { class: "form-label" }, label, input),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", type: "button", onclick: submit }, "Save"),
      ),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "Enter") { e.preventDefault(); submit(); }
    });
    document.body.append(overlay);
    input.focus();
    try { input.select(); } catch { /* ignore */ }
  }

  function closeTableSubmenu(parent: any) {
    parent?.querySelector(":scope > .table-submenu")?.remove();
  }

  function openTableSubmenu(parent: any, anchorEl: any, items: any) {
    closeTableSubmenu(parent);
    const sub = el("div", { class: "page-menu table-submenu" }, ...items);
    parent.append(sub);
    const r = anchorEl.getBoundingClientRect();
    const mr = parent.getBoundingClientRect();
    sub.style.left = `${Math.round(mr.right + 2)}px`;
    sub.style.top = `${Math.round(r.top)}px`;
    requestAnimationFrame(() => {
      if (!sub.isConnected) return;
      const sr = sub.getBoundingClientRect();
      if (sr.right > window.innerWidth - 8) sub.style.left = `${Math.max(8, mr.left - sr.width - 2)}px`;
      if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
    });
    return sub;
  }

  /** Submenu listing the table column types with a check mark on the current
   *  type. Mirrors the database property "Change type" picker. */
  function tableTypeSubmenu(parent: any, anchorEl: any, block: any, uid: any, colIndex: any, model: any) {
    const current = parseTable(block.text).columns[colIndex] || model.columns[colIndex] || { key: "" };
    const currentType = current.type || "text";
    const items = TABLE_COLUMN_TYPES.map((type: any) => {
      const label = TBL_COLUMN_TYPE_LABELS[type] || type;
      return el("button", {
        class: "table-line-item", type: "button",
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          const cur: any = parseTable(block.text).columns[colIndex] || {};
          if (type === "select" || type === "multi_select") {
            closeTableCtxMenu();
            openTableColumnTypeConfig({
              title: `${label} options`,
              label: "Options (semicolon-separated)",
              placeholder: "Open; Done",
              value: (cur.options || []).join("; "),
              onSave: (v: any) => {
                const m = parseTable(block.text);
                tableCommit(block, setColumnType(m, colIndex, type, { options: parseColumnOptions(v) }));
                tableRerender(block);
              },
            });
            return;
          }
          if (type === "number") {
            closeTableCtxMenu();
            openTableColumnTypeConfig({
              title: "Number decimals",
              label: "Decimals allowed",
              inputType: "number",
              min: "0", max: "10",
              value: String(cur.decimals ?? 2),
              onSave: (v: any) => {
                const d = Number(v);
                const m = parseTable(block.text);
                tableCommit(block, setColumnType(m, colIndex, "number", { decimals: Number.isFinite(d) ? d : 2 }));
                tableRerender(block);
              },
            });
            return;
          }
          closeTableCtxMenu();
          const m = parseTable(block.text);
          tableCommit(block, setColumnType(m, colIndex, type));
          tableRerender(block);
        },
      },
        el("span", { class: "table-line-icon mi", "aria-hidden": "true" }, TBL_COLUMN_TYPE_ICONS[type] || "segment"),
        el("span", { class: "table-line-label" }, label),
        type === currentType ? el("span", { class: "table-line-check" }, "✓") : null,
      );
    });
    return openTableSubmenu(parent, anchorEl, items);
  }

  /** Submenu for the mutually-exclusive column sort direction. */
  function tableSortSubmenu(parent: any, anchorEl: any, block: any, colIndex: any, model: any) {
    const currentSort = parseTable(block.text).columns[colIndex]?.sort || null;
    const base = parseTable(block.text).columns[colIndex] || model.columns[colIndex] || {};
    const choices = [
      ["custom", "Custom order", null, "reorder"],
      ["asc", "Ascending", "asc", "arrow_upward"],
      ["desc", "Descending", "desc", "arrow_downward"],
    ];
    void base;
    const items = choices.map(([id, label, dir, icon]: any) => el("button", {
      class: "table-line-item", type: "button",
      onmousedown: (e: any) => {
        e.preventDefault(); e.stopPropagation();
        closeTableCtxMenu();
        const m = parseTable(block.text);
        tableCommit(block, setColumnSort(m, colIndex, dir));
        tableRerender(block);
      },
    },
      el("span", { class: "table-line-icon mi", "aria-hidden": "true" }, icon),
      el("span", { class: "table-line-label" }, label),
      currentSort === dir ? el("span", { class: "table-line-check" }, "✓") : null,
    ));
    return openTableSubmenu(parent, anchorEl, items);
  }

  /**
   * Column / row line menu (the handle at the top-left of a column or left of a
   * row). Searchable action list like the block menu: header toggle, insert
   * left/right (column) or above/below (row), duplicate, clear contents, delete.
   */
  function openTableLineMenu(kind: any, index: any, anchorEl: any, block: any, uid: any) {
    closeTableCtxMenu();
    const model = parseTable(block.text);
    const isCol = kind === "col";
    const count = isCol ? model.columns.length : model.rows.length;
    if (index < 0 || index >= count) return;
    const menu = el("div", { class: "page-menu table-line-menu" });
    const search = el("input", { class: "table-line-search", type: "text", placeholder: "Search actions…" });
    const list = el("div", { class: "table-line-list" });
    const headerOn = isCol ? model.headerCol : model.headerRow;
    const colModel = isCol ? model.columns[index] : null;
    const sortLabel = colModel?.sort === "asc" ? "Ascending" : colModel?.sort === "desc" ? "Descending" : "Custom order";
    const actions: any[] = [
      ...(index === 0 ? [{ id: "header", label: isCol ? "Header column" : "Header row", icon: TBL_ICON.header, toggle: headerOn,
        run: () => tableCommit(block, isCol ? toggleHeaderCol(model) : toggleHeaderRow(model)) }] : []),
      ...(isCol ? [
        { id: "type", label: `Column type: ${TBL_COLUMN_TYPE_LABELS[colModel?.type || "text"] || "Text"}`, icon: TBL_ICON.header, submenu: "type" },
        { id: "sort", label: `Sort: ${sortLabel}`, icon: TBL_ICON.sort, submenu: "sort" },
      ] : []),
      { id: "insert-before", label: isCol ? "Insert left" : "Insert above", icon: isCol ? TBL_ICON.left : TBL_ICON.up,
        run: () => tableCommit(block, isCol ? insertCol(model, index) : insertRow(model, index)) },
      { id: "insert-after", label: isCol ? "Insert right" : "Insert below", icon: isCol ? TBL_ICON.right : TBL_ICON.down,
        run: () => tableCommit(block, isCol ? insertCol(model, index + 1) : insertRow(model, index + 1)) },
      { id: "duplicate", label: "Duplicate", icon: TBL_ICON.duplicate,
        run: () => tableCommit(block, isCol ? duplicateCol(model, index) : duplicateRow(model, index)) },
      { id: "clear", label: "Clear contents", icon: TBL_ICON.clear,
        run: () => tableCommit(block, isCol ? clearCol(model, index) : clearRow(model, index)) },
      { id: "delete", label: "Delete", icon: TBL_ICON.trash, danger: true,
        run: () => { tableSel = null; tableCommit(block, isCol ? deleteCol(model, index) : deleteRow(model, index)); } },
    ];
    const renderList = () => {
      const q = search.value.trim().toLowerCase();
      closeTableSubmenu(menu);
      list.replaceChildren();
      for (const a of actions) {
        if (q && !a.label.toLowerCase().includes(q)) continue;
        const row = el("button", { class: `table-line-item${a.danger ? " danger" : ""}`, onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          if (a.submenu) {
            if (a.submenu === "type") tableTypeSubmenu(menu, row, block, uid, index, parseTable(block.text));
            else tableSortSubmenu(menu, row, block, index, parseTable(block.text));
            return;
          }
          closeTableCtxMenu();
          a.run();
          if (!a.noRerender) tableRerender(block);
        } },
          el("span", { class: "table-line-icon", html: a.icon }),
          el("span", { class: "table-line-label" }, a.label),
        );
        row.querySelector(".table-line-icon").innerHTML = a.icon;
        if (a.submenu) {
          row.addEventListener("mouseenter", () => {
            if (!menu.isConnected) return;
            if (a.submenu === "type") tableTypeSubmenu(menu, row, block, uid, index, parseTable(block.text));
            else tableSortSubmenu(menu, row, block, index, parseTable(block.text));
          });
          row.append(el("span", { class: "table-line-arrow" }, "›"));
        } else if (a.toggle !== undefined) {
          row.append(el("span", { class: `table-line-switch${a.toggle ? " on" : ""}` }, el("span", { class: "table-line-knob" })));
        }
        list.append(row);
      }
    };
    search.addEventListener("input", renderList);
    search.addEventListener("keydown", (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); closeTableCtxMenu(); }
      if (e.key === "Enter") { e.preventDefault(); const first = list.querySelector(".table-line-item"); if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); }
    });
    renderList();
    menu.append(search, list);
    document.body.append(menu);
    tableCtxMenuEl = menu;
    const r = anchorEl.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    let left = isCol ? r.left : r.left - mr.width - 6;
    let top = isCol ? r.bottom + 4 : r.top;
    if (left + mr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mr.width - 8);
    if (left < 8) left = 8;
    if (top + mr.height > window.innerHeight - 8) top = Math.round(Math.max(8, window.innerHeight - mr.height - 8));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    search.focus();
  }

  function tableSelFor(uid: any) {
    return tableSel && tableSel.uid === uid ? tableSel : null;
  }

  function tableSelNorm(sel: any) {
    return { r0: Math.min(sel.r0, sel.r1), r1: Math.max(sel.r0, sel.r1), c0: Math.min(sel.c0, sel.c1), c1: Math.max(sel.c0, sel.c1) };
  }

  function tableCommit(block: any, model: any) {
    block.text = serializeTable(model);
    blocksCommit();
  }

  function tableRerender(block: any) {
    blocksCommit();
    rerenderMain();
  }

  /** Find the cell element under a viewport point. */
  function tableCellAtPoint(x: any, y: any) {
    const elAt = document.elementFromPoint(x, y);
    return elAt?.closest?.(".table-cell[data-r]") || null;
  }

  /** Focus a table cell editable and put the caret at its start/end. */
  function focusTableCell(cellEl: any, where: any = "end") {
    if (!cellEl) return;
    const editable = cellEl.matches?.(".table-cell-editable") ? cellEl : cellEl.querySelector(".table-cell-editable, .table-cell-control, input, select, textarea, button");
    if (!editable) return;
    setActiveBlock(cellEl.dataset.blockUid);
    try {
      editable.focus();
      const range = document.createRange();
      if (where === "start") range.setStart(editable, 0);
      else range.selectNodeContents(editable);
      range.collapse(!(where === "end"));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    } catch { /* ignore */ }
  }

  /** Move to the next/previous cell in row-major order (skipping covered cells). */
  function tableMoveCell(uid: any, r: any, c: any, dr: any, dc: any) {
    const cells = [...document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)] as any[];
    const at = cells.findIndex((x: any) => Number(x.dataset.r) === r && Number(x.dataset.c) === c);
    if (at < 0) return false;
    const prev = cells[at - 1], next = cells[at + 1];
    const target = (dr > 0 || dc > 0) ? next : prev;
    if (!target) return false;
    focusTableCell(target, (dr > 0 || dc > 0) ? "start" : "end");
    return true;
  }

  function openTableChooser(slashUid: any) {
    // Table-style size picker: hover the grid to choose rows x columns.
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const VISIBLE = 8;
    const sizeLabel = el("div", { class: "table-chooser-size" }, "3 × 3");
    let hoverR = 3, hoverC = 3;
    const grid = el("div", { class: "table-chooser-grid" });
    const cells: any[] = [];
    const paint = () => {
      for (const cellEl of cells) {
        const r = Number(cellEl.dataset.r), c = Number(cellEl.dataset.c);
        cellEl.classList.toggle("on", r <= hoverR && c <= hoverC);
      }
      sizeLabel.textContent = `${hoverR} × ${hoverC}`;
    };
    const insert = (rows: any, cols: any) => {
      const { rows: r, cols: c } = clampTableSize(rows, cols);
      close();
      const blocks = editorBlocks();
      const cur = blocks.find((x: any) => x.__uid === slashUid) || null;
      const tb = newBlock("table", serializeTable(createTable(r, c)));
      let targetUid;
      if (cur) {
        const stripped = String(cur.text || "").replace(/\s*\/[^\s]*$/, "").trim();
        if (stripped === "") {
          cur.type = "table"; cur.text = tb.text; targetUid = cur.__uid;
        } else {
          cur.text = stripped;
          tb.__uid = blockEditorData().__uid.next++;
          blocks.splice(blocks.indexOf(cur) + 1, 0, tb);
          targetUid = tb.__uid;
        }
      } else {
        tb.__uid = blockEditorData().__uid.next++;
        blocks.push(tb);
        targetUid = tb.__uid;
      }
      blocksCommit();
      rerenderMain();
      requestAnimationFrame(() => {
        const first = document.querySelector(`.table-cell[data-block-uid="${targetUid}"][data-r="0"][data-c="0"]`);
        if (first) focusTableCell(first, "end");
      });
    };
    for (let r = 1; r <= VISIBLE; r++) {
      for (let c = 1; c <= VISIBLE; c++) {
        const cellEl = el("button", {
          class: "table-chooser-cell",
          "data-r": String(r), "data-c": String(c),
          title: `${r} × ${c}`,
          onmouseenter: () => { hoverR = r; hoverC = c; paint(); },
          onmousedown: (e: any) => { e.preventDefault(); insert(r, c); },
        });
        cells.push(cellEl);
        grid.append(cellEl);
      }
    }
    const dialog = el("div", { class: "confirm-dialog table-chooser" },
      el("h3", {}, "Insert table"),
      grid,
      sizeLabel,
    );
    grid.addEventListener("mouseleave", () => { hoverR = 3; hoverC = 3; paint(); });
    paint();
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
  }

  /** Context menu for a table cell / selected cell range. */
  function openTableCtxMenu(anchorEl: any, block: any, uid: any, model: any) {
    closeTableCtxMenu();
    const sel = tableSelFor(uid);
    const rect = anchorEl.getBoundingClientRect();
    const menu = el("div", { class: "page-menu table-ctx" });
    const item = (label: any, fn: any) => el("button", { class: "page-menu-item", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeTableCtxMenu(); fn(); } }, label);
    const submenuItem = (label: any, openFn: any) => {
      const row = el("button", {
        class: "page-menu-item", type: "button",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openFn(row); },
      }, el("span", { class: "page-menu-label" }, label), el("span", { class: "table-line-arrow" }, "›"));
      row.addEventListener("mouseenter", () => { if (menu.isConnected) openFn(row); });
      return row;
    };
    const n = sel ? tableSelNorm(sel) : null;
    const r = Number(anchorEl.dataset.r), c = Number(anchorEl.dataset.c);
    const multiple = n && (n.r1 > n.r0 || n.c1 > n.c0);
    const atRow = n ? n.r0 : r, atCol = n ? n.c0 : c;
    const colModel = model.columns[c] || { key: "" };
    const typeLabel = TBL_COLUMN_TYPE_LABELS[colModel.type || "text"] || "Text";
    const sortLabel = colModel.sort === "asc" ? "Ascending" : colModel.sort === "desc" ? "Descending" : "Custom order";
    const items = [
      item("Insert row above", () => { const next = insertRow(model, atRow); tableCommit(block, next); tableRerender(block); }),
      item("Insert row below", () => { const next = insertRow(model, (n ? n.r1 : r) + 1); tableCommit(block, next); tableRerender(block); }),
      item("Insert column left", () => { const next = insertCol(model, atCol); tableCommit(block, next); tableRerender(block); }),
      item("Insert column right", () => { const next = insertCol(model, (n ? n.c1 : c) + 1); tableCommit(block, next); tableRerender(block); }),
      el("div", { class: "menu-sep" }),
      submenuItem(`Column type: ${typeLabel}`, (row: any) => tableTypeSubmenu(menu, row, block, uid, c, parseTable(block.text))),
      submenuItem(`Sort: ${sortLabel}`, (row: any) => tableSortSubmenu(menu, row, block, c, parseTable(block.text))),
      el("div", { class: "menu-sep" }),
      item("Delete row", () => { const next = deleteRow(model, r); tableSel = null; tableCommit(block, next); tableRerender(block); }),
      item("Delete column", () => { const next = deleteCol(model, c); tableSel = null; tableCommit(block, next); tableRerender(block); }),
    ];
    if (multiple && n) {
      items.push(el("div", { class: "menu-sep" }));
      items.push(item("Merge cells", () => { const next = mergeCells(model, n.r0, n.c0, n.r1, n.c1); tableSel = null; tableCommit(block, next); tableRerender(block); }));
    }
    if (isMerged(model, r, c) && !multiple) {
      let top = null;
      for (const m of model.merges) if (r >= m.row && r < m.row + m.rowspan && c >= m.col && c < m.col + m.colspan) top = m;
      if (top) items.push(el("div", { class: "menu-sep" }), item("Split cell", () => { const next = splitCell(model, top.row, top.col); tableCommit(block, next); tableRerender(block); }));
    }
    const headerItems = [];
    if (r === 0) headerItems.push(item(`${model.headerRow ? "✓ " : ""}Header row`, () => { tableCommit(block, toggleHeaderRow(model)); tableRerender(block); }));
    if (c === 0) headerItems.push(item(`${model.headerCol ? "✓ " : ""}Header column`, () => { tableCommit(block, toggleHeaderCol(model)); tableRerender(block); }));
    if (headerItems.length) items.push(el("div", { class: "menu-sep" }), ...headerItems);
    menu.append(...items);
    document.body.append(menu);
    tableCtxMenuEl = menu;
    const mr = menu.getBoundingClientRect();
    let left = rect.left, top = rect.bottom + 4;
    if (left + mr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mr.width - 8);
    if (top + mr.height > window.innerHeight - 8) top = Math.max(8, rect.top - mr.height - 4);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  /**
   * Render the table block: a real <table> with contenteditable cells (inline
   * markdown formatting + page refs), header styles, merges, resizable columns
   * and rows, hover add handles, cell range selection and a context menu.
   */
  function renderTableBlock(block: any, uid: any, blocks: any) {
    const model = parseTable(block.text);
    const ro = currentReadonly();
    const cov = cellCoverage(model);
    const sel = tableSelFor(uid);
    const norm = sel ? tableSelNorm(sel) : null;
    const table = el("table", { class: "table-grid", "data-block-uid": uid });
    const colgroup = el("colgroup", {});
    model.columns.forEach((c: any, i: any) => {
      colgroup.append(el("col", { "data-col": String(i), style: c.width ? `width:${c.width}px` : "" }));
    });
    table.append(colgroup);
    const tbody = el("tbody", {});

    const rowHeader = model.rows[0], colHeader = model.columns[0];
    model.rows.forEach((row: any, r: any) => {
      const tr = el("tr", { "data-row": String(r), style: row.height ? `height:${row.height}px` : "" });
      model.columns.forEach((col: any, c: any) => {
        const pos = `${r}|${c}`;
        if (cov.covered.has(pos)) return; // covered by a merge
        const td = el("td", { class: "table-td" });
        const top = cov.byTop.get(pos);
        if (top) { td.rowSpan = top.rowspan; td.colSpan = top.colspan; td.classList.add("table-merged"); }
        const header = (r === 0 && model.headerRow) || (c === 0 && model.headerCol);
        if (header) td.classList.add("table-header");
        if (sel && norm && r >= norm.r0 && r <= norm.r1 && c >= norm.c0 && c <= norm.c1) td.classList.add("cell-selected");
        const colSpan = top ? top.colspan : 1, rowSpan = top ? top.rowspan : 1;
        if (c + colSpan - 1 === model.columns.length - 1) td.classList.add("td-last-col");
        if (r + rowSpan - 1 === model.rows.length - 1) td.classList.add("td-last-row");

        const text = cellText(model, row.id, col.key);
        const colType = header ? "text" : (col.type || "text");
        const commitCell = (value: any) => {
          const next = setCellText(model, row.id, col.key, value);
          block.text = serializeTable(next);
          Object.assign(model, next);
          blocksCommit();
        };
        const typedCell = (control: any, extraClass = "") => el("div", {
          class: `table-cell table-cell-typed${extraClass ? " " + extraClass : ""}`,
          "data-block-uid": String(uid), "data-r": String(r), "data-c": String(c),
          onfocusin: () => setActiveBlock(uid),
        }, control);
        let editable: any;
        if (colType === "text") {
          editable = el("div", {
            class: "table-cell table-cell-editable",
            contenteditable: ro ? "false" : "true",
            "data-block-uid": String(uid),
            "data-r": String(r), "data-c": String(c),
            oninput: (e: any) => {
              const target = e.target;
              const md = target.children.length === 0 ? target.textContent : domToMarkdown(target);
              const next = setCellText(model, row.id, col.key, md);
              block.text = serializeTable(next);
              // Keep the model reference used by later edits in this closure current.
              Object.assign(model, next);
              syncEditableInlineRendering(target, md);
              blocksCommit();
            },
            onkeydown: (e: any) => {
              // The cell owns its keys: don't let Enter/Tab/arrows bubble to the
              // block-level keydown handler (which would split the block).
              e.stopPropagation();
              if (e.key === "Tab") {
                e.preventDefault();
                if (e.shiftKey) { if (!tableMoveCell(uid, r, c, 0, -1)) focusTitleEnd(); }
                else if (!tableMoveCell(uid, r, c, 0, 1)) {
                  // At the last cell: add a row and move into it.
                  const next = insertRow(parseTable(block.text), model.rows.length);
                  tableCommit(block, next);
                  tableRerender(block);
                  requestAnimationFrame(() => {
                    const firstNew = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${model.rows.length}"][data-c="0"]`);
                    if (firstNew) focusTableCell(firstNew, "start");
                  });
                }
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                const next = tableMoveCell(uid, r, c, 1, 0);
                if (!next) {
                  const m2 = insertRow(parseTable(block.text), model.rows.length);
                  tableCommit(block, m2);
                  tableRerender(block);
                  requestAnimationFrame(() => {
                    const firstNew = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${model.rows.length}"][data-c="${c}"]`);
                    if (firstNew) focusTableCell(firstNew, "start");
                  });
                }
                return;
              }
              if (e.key === "Escape") { e.preventDefault(); e.target.blur(); return; }
              // Arrow keys: follow the direction through the grid — Down/Up move
              // to the cell below/above in the same column (and to the next/prev
              // page block at the table's vertical edges); Left/Right stay in the
              // row. Within multi-line cell text arrows move the caret normally.
              if ((e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                const s2 = window.getSelection();
                if (!s2 || !s2.rangeCount || !s2.isCollapsed) return;
                const range = s2.getRangeAt(0);
                const pre = document.createRange(); pre.selectNodeContents(e.target); pre.setEnd(range.startContainer, range.startOffset);
                const post = document.createRange(); post.selectNodeContents(e.target); post.setStart(range.endContainer, range.endOffset);
                const atTextStart = pre.toString() === "", atTextEnd = post.toString() === "";
                const dir = e.key === "ArrowUp" ? "up" : e.key === "ArrowDown" ? "down" : e.key === "ArrowLeft" ? "left" : "right";
                let atBoundary = false;
                if (dir === "left") atBoundary = atTextStart;
                else if (dir === "right") atBoundary = atTextEnd;
                else {
                  // First / last visual line of the cell's text.
                  const caret = caretClientRect(e.target, range);
                  const box = e.target.getBoundingClientRect();
                  const lh = parseFloat(getComputedStyle(e.target).lineHeight) || 20;
                  const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
                  const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lh;
                  const onFirstLine = caretTop - box.top < lh / 2;
                  const onLastLine = box.bottom - caretBottom < lh / 2;
                  atBoundary = dir === "up" ? onFirstLine : onLastLine;
                }
                if (!atBoundary) return;
                e.preventDefault();
                const target = moveCell(parseTable(block.text), r, c, dir);
                if (target && typeof target === "object") {
                  const cellEl = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${target.r}"][data-c="${target.c}"]`);
                  if (cellEl) focusTableCell(cellEl, dir === "down" || dir === "right" ? "start" : "end");
                  return;
                }
                if (target === "next-block" || target === "prev-block") {
                  const all = editorBlocks();
                  const idx = all.indexOf(block);
                  if (idx < 0) return;
                  const res = moveBlock(all, idx, target === "next-block" ? "down" : "up");
                  applyBlockNav(all, res);
                  return;
                }
                // Horizontal edge: put the caret at the text edge in THIS cell
                // (the native default would be prevented otherwise).
                if (dir === "left") focusTableCell(editable, "start");
                else focusTableCell(editable, "end");
              }
            },
            onmousedown: (e: any) => {
              const ref = e.target.closest?.("[data-page-ref]");
              if (ref) {
                const targetId = ref.getAttribute("data-page-ref");
                if (state.elements.some((x: any) => x.id === targetId)) { e.preventDefault(); e.stopPropagation(); openElement("page", targetId); }
                return;
              }
              if (state.selectedBlocks.size) clearBlockSelection();
            },
            onclick: (e: any) => {
              const ref = e.target.closest?.("[data-page-ref]");
              if (ref) return;
            },
          });
          setEditableInlineHtml(editable, text);
        } else if (colType === "select") {
          const opts = Array.isArray(col.options) ? col.options : [];
          const sel = el("select", { class: "table-cell-control table-cell-select", "aria-label": "Cell value", disabled: ro ? "disabled" : null, onchange: (e: any) => commitCell(e.target.value) });
          sel.append(el("option", { value: "" }, "—"));
          for (const o of opts) sel.append(el("option", { value: o }, o));
          if (text && !opts.includes(text)) sel.append(el("option", { value: text }, text));
          sel.value = text || "";
          editable = typedCell(sel);
        } else if (colType === "multi_select") {
          const opts = Array.isArray(col.options) ? col.options : [];
          const selected = new Set(String(text || "").split(",").map((s: any) => s.trim()).filter(Boolean));
          const wrap = el("div", { class: "table-cell-multi" });
          if (!opts.length) wrap.append(el("span", { class: "table-cell-empty" }, "No options"));
          for (const o of opts) {
            const cb = el("input", { type: "checkbox" });
            cb.checked = selected.has(o);
            cb.disabled = !!ro;
            cb.addEventListener("change", () => {
              if (cb.checked) selected.add(o); else selected.delete(o);
              commitCell(opts.filter((x: any) => selected.has(x)).join(", "));
            });
            wrap.append(el("label", { class: "table-cell-check" }, cb, el("span", {}, o)));
          }
          editable = typedCell(wrap, "table-cell-multi-cell");
        } else if (colType === "date") {
          const val = /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
          const inp = el("input", { class: "table-cell-control table-cell-date", type: "date", value: val, disabled: ro ? "disabled" : null, onchange: (e: any) => commitCell(e.target.value) });
          editable = typedCell(inp);
        } else if (colType === "number") {
          const decimals = Number.isFinite(Number(col.decimals)) ? Math.max(0, Math.min(10, Math.round(Number(col.decimals)))) : 2;
          const step = decimals > 0 ? (1 / (10 ** decimals)).toFixed(decimals) : "1";
          const inp = el("input", {
            class: "table-cell-control table-cell-number", type: "number", step, value: text, disabled: ro ? "disabled" : null,
            oninput: (e: any) => commitCell(e.target.value),
            onblur: (e: any) => {
              const raw = e.target.value.trim();
              if (raw === "") { if (text) commitCell(""); return; }
              const n = Number(raw);
              if (Number.isFinite(n)) {
                const fixed = n.toFixed(decimals);
                if (fixed !== e.target.value) { e.target.value = fixed; commitCell(fixed); }
              }
            },
          });
          editable = typedCell(inp);
        } else if (colType === "url") {
          const invalid = (v: any) => !!v.trim() && !/^https?:\/\//i.test(v.trim());
          const inp = el("input", {
            class: "table-cell-control table-cell-url", type: "url", placeholder: "https://…", spellcheck: "false",
            value: text, disabled: ro ? "disabled" : null,
            oninput: (e: any) => { e.target.classList.toggle("invalid", invalid(e.target.value)); commitCell(e.target.value); },
          });
          if (invalid(text)) inp.classList.add("invalid");
          editable = typedCell(inp);
        } else if (colType === "email") {
          const invalid = (v: any) => !!v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
          const inp = el("input", {
            class: "table-cell-control table-cell-email", type: "email", placeholder: "name@example.com", spellcheck: "false",
            value: text, disabled: ro ? "disabled" : null,
            oninput: (e: any) => { e.target.classList.toggle("invalid", invalid(e.target.value)); commitCell(e.target.value); },
          });
          if (invalid(text)) inp.classList.add("invalid");
          editable = typedCell(inp);
        }
        td.append(editable);

        // Selection drag across cells: mousedown starts a potential drag.
        td.addEventListener("mousedown", (e: any) => {
          if (ro || e.button !== 0 || e.detail > 1) return;
          if (e.target.closest?.(".table-cell-control, .table-cell-multi, input, select, textarea, button")) return;
          tableDrag = { uid, r, c, moved: false };
          const onMove = (ev: any) => {
            if (!tableDrag || tableDrag.uid !== uid) return;
            const cell: any = tableCellAtPoint(ev.clientX, ev.clientY);
            if (!cell || cell.dataset.blockUid !== String(uid)) return;
            const rr = Number(cell.dataset.r), cc = Number(cell.dataset.c);
            if (!tableDrag.moved && rr === tableDrag.r && cc === tableDrag.c) return;
            tableDrag.moved = true;
            ev.preventDefault();
            window.getSelection()?.removeAllRanges?.();
            (document.activeElement as any)?.blur?.();
            tableSel = { uid, r0: tableDrag.r, c0: tableDrag.c, r1: rr, c1: cc };
            paintTableSelection(uid);
          };
          const onUp = () => {
            window.removeEventListener("mousemove", onMove, true);
            window.removeEventListener("mouseup", onUp, true);
            const moved = tableDrag?.moved;
            tableDrag = null;
            if (moved) {
              // Keep the selection; prevent a click from collapsing it.
              const swallow = (ce: any) => { ce.stopPropagation(); ce.preventDefault(); };
              window.addEventListener("click", swallow, { capture: true, once: true });
              setTimeout(() => window.removeEventListener("click", swallow, true), 0);
            } else {
              // Plain click: clear multi-cell selection.
              if (tableSel && tableSel.uid === uid) { tableSel = null; paintTableSelection(uid); }
            }
          };
          window.addEventListener("mousemove", onMove, true);
          window.addEventListener("mouseup", onUp, true);
        });
        td.addEventListener("contextmenu", (e: any) => {
          if (ro) return;
          if (e.target.closest?.(".table-cell-control, .table-cell-multi, input, select, textarea")) return;
          e.preventDefault();
          e.stopPropagation();
          if (!tableSel || tableSel.uid !== uid || !inTableSel(tableSel, r, c)) {
            tableSel = { uid, r0: r, c0: c, r1: r, c1: c };
            paintTableSelection(uid);
          }
          openTableCtxMenu(editable, block, uid, model);
        });

        // Row/column hover highlight + line handles + resizers.
        td.addEventListener("mouseenter", () => applyTableHover(uid, r, c));
        td.addEventListener("mouseleave", () => { if (tableHover && tableHover.uid === uid) queueTableHoverClear(uid); });
        if (!ro) {
          // Hovering a handle keeps the row/column highlight alive and lets the
          // pointer arrive from the cell (the handle sits outside the cell).
          const handleHover = (kind: any) => ({
            onmouseenter: () => { tableHoverOnHandle = true; cancelTableHoverClear(); applyTableHover(uid, r, c); },
            onmouseleave: () => { tableHoverOnHandle = false; queueTableHoverClear(uid); },
          });
          // Column handle: shown at the top-left of the first-row cell of the column.
          if (r === 0) {
            const ch = el("button", {
              class: "table-col-handle",
              title: "Column actions",
              ...handleHover("col"),
              onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openTableLineMenu("col", c, e.currentTarget, block, uid); },
            }, el("span", { class: "grip-pill" }, el("span", { class: "grip-dots" })));
            td.append(ch);
          }
          // Row handle: shown at the left edge of the first-column cell of the row.
          if (c === 0) {
            const rh = el("button", {
              class: "table-row-handle",
              title: "Row actions",
              ...handleHover("row"),
              onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openTableLineMenu("row", r, e.currentTarget, block, uid); },
            }, el("span", { class: "grip-pill" }, el("span", { class: "grip-dots" })));
            td.append(rh);
          }
        }
        // Column resize handle (header row cells, at the right edge) — shown on hover.
        if (r === 0 && !ro) {
          const handle = el("div", {
            class: "col-resize-handle",
            title: "Drag to resize column",
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              startColResize(e, uid, c, block);
            },
          });
          td.append(handle);
        }
        // Row resize handle (left edge of the first cell of the row) — shown on hover.
        if (c === 0 && !ro) {
          const handle = el("div", {
            class: "row-resize-handle",
            title: "Drag to resize row",
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              startRowResize(e, r, block);
            },
          });
          td.append(handle);
        }
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(tbody);

    const inner = el("div", { class: "table-inner" }, table);
    const wrap = el("div", {
      class: "table-block", tabindex: "-1",
      onmousedown: (e: any) => {
        if (e.target.closest?.(".table-td, .table-cell-control, button, input, select, textarea, [contenteditable='true']")) return;
        e.preventDefault();
        selectBlockForKeyboard(uid);
      },
      onkeydown: (e: any) => {
        if (e.key === "Escape" && e.target.closest?.(".table-td")) {
          e.preventDefault();
          e.stopPropagation();
          selectBlockForKeyboard(uid);
        }
      },
    }, inner);
    if (!ro) {
      const addCol = el("button", {
        class: "table-add-col",
        title: "Add column",
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          const next = insertCol(parseTable(block.text), model.columns.length);
          tableCommit(block, next); tableRerender(block);
        },
      }, "+");
      inner.append(addCol);
      const addRow = el("button", {
        class: "table-add-row",
        title: "Add row",
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          const next = insertRow(parseTable(block.text), model.rows.length);
          tableCommit(block, next); tableRerender(block);
        },
      }, "+");
      wrap.append(addRow);
      // Show a "+" button only when the pointer is near THAT button; never both.
      const updateAddNear = (e: any) => {
        const near = nearAddButton({ x: e.clientX, y: e.clientY }, addRow.getBoundingClientRect(), addCol.getBoundingClientRect(), 26);
        addRow.classList.toggle("near", near === "row");
        addCol.classList.toggle("near", near === "col");
      };
      wrap.addEventListener("mousemove", updateAddNear);
      wrap.addEventListener("mouseleave", () => { addRow.classList.remove("near"); addCol.classList.remove("near"); });
    }
    return wrap;
  }

  function inTableSel(sel: any, r: any, c: any) {
    const n = tableSelNorm(sel);
    return r >= n.r0 && r <= n.r1 && c >= n.c0 && c <= n.c1;
  }

  /** Paint the selected cell range classes (no re-render). */
  function paintTableSelection(uid: any) {
    const sel = tableSelFor(uid);
    const n = sel ? tableSelNorm(sel) : null;
    for (const cell of [...document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)] as any[]) {
      const td: any = cell.closest(".table-td");
      if (!td) continue;
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      td.classList.toggle("cell-selected", !!(n && r >= n.r0 && r <= n.r1 && c >= n.c0 && c <= n.c1));
    }
  }

  function startColResize(e: any, uid: any, colIndex: any, block: any) {
    const table = e.currentTarget.closest("table");
    if (!table) return;
    const colEl = table.querySelector(`col[data-col="${colIndex}"]`);
    const td = e.currentTarget.closest("td");
    const startX = e.clientX;
    const startW = colEl?.getBoundingClientRect().width || td?.getBoundingClientRect().width || 160;
    const move = (ev: any) => {
      const w = Math.max(40, Math.round(startW + (ev.clientX - startX)));
      if (colEl) colEl.style.width = `${w}px`;
      block.__resizeCol = { index: colIndex, width: w };
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      const res = block.__resizeCol;
      delete block.__resizeCol;
      if (res) {
        const next = setColWidth(parseTable(block.text), res.index, res.width);
        tableCommit(block, next);
      }
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function startRowResize(e: any, rowIndex: any, block: any) {
    const tr = e.currentTarget.closest("tr");
    if (!tr) return;
    const startY = e.clientY;
    const startH = tr.getBoundingClientRect().height || 36;
    const move = (ev: any) => {
      const h = Math.max(24, Math.round(startH + (ev.clientY - startY)));
      tr.style.height = `${h}px`;
      block.__resizeRow = { index: rowIndex, height: h };
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      const res = block.__resizeRow;
      delete block.__resizeRow;
      if (res) {
        const next = setRowHeight(parseTable(block.text), res.index, res.height);
        tableCommit(block, next);
      }
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }
  return {
    closeTableCtxMenu, closeTableCtxMenuIfOutside, applyTableHover, openTableChooser, openTableCtxMenu, tableCommit,
    tableRerender, focusTableCell, tableMoveCell, renderTableBlock, paintTableSelection,
  };
}
