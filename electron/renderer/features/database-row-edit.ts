// Database row marquee selection and optimistic cell editing helpers.
import { rowValue } from "../row-value.js";
import { nextMarqueeSelection } from "../selection.js";
import { filterIsEmpty, effectiveFilter, filterFields, normalizeViewLayout } from "../filter-model.js";
import { normalizeSummaries, computeColumnSummary } from "../table-summary-model.js";
import { cellEditNeedsReload } from "../database-perf-model.js";
import { rollupConfig } from "../rollup-model.js";
import { propTypeForColumn } from "../properties-model.js";
import type { ElBuilder } from "./types.js";

export interface DatabaseRowEditContext {
  currentTableData: any;
  dbRequest: any;
  effectiveGroupBy: any;
  effectiveSorts: any;
  el: ElBuilder;
  realTableId: any;
  refreshSidebarItems: any;
  reload: any;
  reloadTable: any;
  render: any;
  renderEditableCell: any;
  rerenderMain: any;
  rowDefaultsFields: any;
  rowSelectionFor: any;
  state: any;
  summaryValueNode: any;
  tableViewState: any;
}

export function createDatabaseRowEditFeature(ctx: DatabaseRowEditContext) {
  const { currentTableData, dbRequest, effectiveGroupBy, effectiveSorts, el, realTableId, refreshSidebarItems, reload, reloadTable, render, renderEditableCell, rerenderMain, rowDefaultsFields, rowSelectionFor, state, summaryValueNode, tableViewState } = ctx;
  let rowMarquee: any = null; // { tableId, startX, startY, dragging, rect, base, ids }

  /** Table rows and list rows currently rendered for one database scope. */
  function rowMarqueeNodes(tableId: any) {
    const tableRows = document.querySelectorAll(`.db-table-editor table.db-grid[data-table-id="${CSS.escape(tableId)}"] tbody tr[data-row-id]`);
    const listRows = document.querySelectorAll(`.db-table-editor .db-list[data-table-id="${CSS.escape(tableId)}"] .db-list-item[data-row-id]`);
    return [...tableRows, ...listRows];
  }

  /** Rows of one database currently intersecting a viewport rectangle. */
  function rowMarqueeHits(tableId: any, left: any, top: any, width: any, height: any) {
    const hit = new Set<string>();
    for (const row of rowMarqueeNodes(tableId)) {
      const b = row.getBoundingClientRect();
      const intersects = b.left < left + width && b.right > left && b.top < top + height && b.bottom > top;
      if (intersects) hit.add((row as HTMLElement).dataset.rowId || "");
    }
    return hit;
  }

  function paintRowSelection(tableId: any, selected: any) {
    for (const row of rowMarqueeNodes(tableId)) {
      const on = selected.has((row as HTMLElement).dataset.rowId);
      row.classList.toggle("row-selected", on);
      const chk = row.querySelector(".cell-row-check");
      if (chk) { chk.classList.toggle("checked", on); chk.textContent = on ? "✓" : ""; }
    }
  }

  function updateRowMarquee(x: any, y: any) {
    const m = rowMarquee;
    if (!m) return;
    const left = Math.min(m.startX, x);
    const top = Math.min(m.startY, y);
    const width = Math.abs(x - m.startX);
    const height = Math.abs(y - m.startY);
    m.rect.style.left = `${left}px`;
    m.rect.style.top = `${top}px`;
    m.rect.style.width = `${width}px`;
    m.rect.style.height = `${height}px`;
    const hits = rowMarqueeHits(m.tableId, left, top, width, height);
    const next = nextMarqueeSelection(m.base, hits, m.mode);
    m.ids = next;
    paintRowSelection(m.tableId, next);
  }

  function startRowMarquee(e: any, tableId: any, opts: any = {}) {
    const additive = !!(e.ctrlKey || e.metaKey);
    const invert = !!e.shiftKey;
    const mode = invert ? "invert" : additive ? "add" : "replace";
    const fromRowClick = opts.fromRowClick === true;
    const base = additive || invert ? new Set(rowSelectionFor(tableId)) : new Set();
    const rect = el("div", { class: "marquee-rect db-row-marquee" });
    rowMarquee = { tableId, startX: e.clientX, startY: e.clientY, dragging: false, rect, base, mode, ids: new Set(base) };
    let suppressClick: any = null;
    const removeSuppress = () => {
      if (!suppressClick) return;
      document.removeEventListener("click", suppressClick, true);
      suppressClick = null;
    };
    const onMove = (ev: any) => {
      if (!rowMarquee) return;
      if (!rowMarquee.dragging) {
        if (Math.hypot(ev.clientX - rowMarquee.startX, ev.clientY - rowMarquee.startY) < 4) return;
        rowMarquee.dragging = true;
        document.body.classList.add("marquee-active", "row-marquee-active");
        document.body.append(rowMarquee.rect);
        if (fromRowClick && !suppressClick) {
          suppressClick = (ce: any) => { ce.preventDefault(); ce.stopPropagation(); };
          document.addEventListener("click", suppressClick, true);
        }
      }
      ev.preventDefault();
      updateRowMarquee(ev.clientX, ev.clientY);
    };
    const onUp = (ev: any) => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("mouseup", onUp, true);
      if (rowMarquee && rowMarquee.dragging) updateRowMarquee(ev.clientX, ev.clientY);
      const m = rowMarquee;
      rowMarquee = null;
      document.body.classList.remove("marquee-active", "row-marquee-active");
      m?.rect.remove();
      if (!m) { removeSuppress(); return; }
      if (m.dragging) {
        state.rowSelection[m.tableId] = new Set(m.ids);
        rerenderMain();
        setTimeout(removeSuppress, 0);
        return;
      }
      removeSuppress();
      if (!fromRowClick && !additive && !invert) {
        const cur = rowSelectionFor(m.tableId);
        if (cur.size) {
          state.rowSelection[m.tableId] = new Set();
          rerenderMain();
        }
      }
    };
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("mouseup", onUp, true);
  }

  /** Insert a new row right below `rowId` (or above with `above`). The new row
   *  is appended by the core, then moved into place in the custom order. */
  async function addRowNear(tableId: any, rowId: any, above: any) {
    const data = currentTableData(tableId);
    const order = (data?.rows || []).map((r: any) => r.id);
    const idx = order.indexOf(rowId);
    const target = idx < 0 ? (above ? 0 : order.length) : (above ? idx : idx + 1);
    // In a grouped view, an inserted row inherits the neighbouring row's group value.
    let groupFields = {};
    const groupBy = data ? effectiveGroupBy(tableId, data) : null;
    if (groupBy && data) {
      const def = (data.column_defs || []).find((d: any) => d.key === groupBy.field);
      const row = (data.rows || []).find((r: any) => r.id === rowId);
      const ptype = def ? propTypeForColumn(def) : "";
      if (def && row && !["formula", "rollup", "created_time", "last_edited_time", "relation", "place", "files"].includes(ptype)) {
        const value = rowValue(row, def);
        if (value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0)) {
          groupFields = { [groupBy.field]: Array.isArray(value) ? value.slice() : value };
        }
      }
    }
    const fields = rowDefaultsFields(tableId, data, groupFields);
    const res = await dbRequest("add_row", { tableId, fields });
    if (!res) return;
    if (target < order.length) {
      await dbRequest("move_row", { rowId: res.id, index: target });
    }
    await reloadTable(tableId);
  }

  /** Update every local copy of a row's display value (paged grouped responses
   *  may carry separate copies in `rows` and `groups[].rows`). Returns snapshots
   *  for rollback. */
  function setLocalTableRowValue(data: any, rowId: any, label: any, value: any, rowObj: any = null) {
    const refs: any[] = [];
    const seen = new Set();
    const add = (r: any) => {
      if (!r || r.id !== rowId || seen.has(r)) return;
      seen.add(r);
      refs.push({ row: r, label, prev: r[label] });
      r[label] = value;
    };
    add(rowObj);
    for (const r of data.rows || []) add(r);
    for (const g of data.groups || []) for (const r of g.rows || []) add(r);
    return refs;
  }

  function restoreLocalTableRowValues(refs: any) {
    for (const ref of refs || []) ref.row[ref.label] = ref.prev;
  }

  /** True when an edit to `def` may change row filtering/sorting/grouping,
   *  computed columns, conditional formatting, or a non-table layout. */
  function tableCellEditNeedsReload(tableId: any, data: any, def: any) {
    const layout = normalizeViewLayout(data.layout);
    const st = tableViewState(tableId);
    const views = data.views || [];
    const f = effectiveFilter(st, views);
    const sorts = effectiveSorts(tableId, data);
    const session = state.tableSort[tableId] || null;
    const gb = effectiveGroupBy(tableId, data);
    const defs = data.column_defs || [];
    return cellEditNeedsReload({
      layout,
      defKeys: [def.key, def.label].filter(Boolean),
      filterFields: filterIsEmpty(f) ? [] : [...filterFields(f)],
      sortFields: (sorts || []).map((s: any) => s && s.field).filter(Boolean),
      sessionSortKey: session ? session.key : null,
      groupField: gb ? gb.field : null,
      searchQuery: st.tempSearch || "",
      hasComputedColumn: defs.some((d: any) => propTypeForColumn(d) === "formula" || !!rollupConfig(d)),
      hasRowFormatting: !!(data.row_formatting && Array.isArray(data.row_formatting.rules) && data.row_formatting.rules.length),
    });
  }

  /** Re-render just one cell after a local row value update. */
  function patchTableCellDom(tableId: any, rowId: any, def: any, row: any) {
    const tables = [...document.querySelectorAll("table.db-grid")].filter((t: any) => t.dataset.tableId === tableId);
    for (const table of tables) {
      for (const tr of table.querySelectorAll("tbody tr[data-row-id]")) {
        if ((tr as HTMLElement).dataset.rowId !== rowId) continue;
        const td = [...tr.children].find((c: any) => c.dataset.colKey === def.key);
        if (td) td.replaceWith(renderEditableCell(row, def, tableId));
      }
    }
  }

  /** Recompute visible summary-footer cells from the table's full row list. */
  function refreshTableSummaryCells(tableId: any, data: any) {
    if (!data) return;
    const defs = data.column_defs || [];
    const summaryConfig = normalizeSummaries(data.summaries);
    const tables = [...document.querySelectorAll("table.db-grid")].filter((t: any) => t.dataset.tableId === tableId);
    for (const table of tables) {
      const gridRows = (table as any).__dbRows || [];
      for (const td of table.querySelectorAll("tfoot .db-summary-cell[data-summary-key]")) {
        const key = (td as HTMLElement).dataset.summaryKey;
        const def = defs.find((d: any) => d.key === key);
        if (!def) continue;
        const aggId = summaryConfig[def.key] || "";
        const result = aggId ? computeColumnSummary(gridRows, def, aggId) : null;
        const btn = td.querySelector(".db-summary-btn");
        if (!btn) continue;
        btn.classList.toggle("db-summary-active", !!result);
        (btn as HTMLElement).dataset.summaryAgg = aggId;
        if (result) btn.replaceChildren(summaryValueNode(result, def));
        else btn.replaceChildren(el("span", { class: "mi db-summary-add", "aria-hidden": "true" }, "add"));
      }
    }
  }

  /** Commit one table cell edit optimistically + in place; only reload the table
   *  when the changed value affects the view structure/computed display. */
  async function commitTableCellValue(tableId: any, row: any, def: any, value: any) {
    const data = currentTableData(tableId);
    if (!data) return false;
    const label = def.label || def.key;
    const localRefs = setLocalTableRowValue(data, row.id, label, value, row);
    patchTableCellDom(tableId, row.id, def, row);
    refreshTableSummaryCells(tableId, data);
    const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, tableId: realTableId(tableId), value });
    if (!res) {
      restoreLocalTableRowValues(localRefs);
      patchTableCellDom(tableId, row.id, def, row);
      refreshTableSummaryCells(tableId, data);
      return false;
    }
    if (currentTableData(tableId) !== data) return true;
    if (tableCellEditNeedsReload(tableId, data, def)) {
      await reloadTable(tableId);
      return true;
    }
    if ((def.key === "title" || def.key === "name") && row.page) {
      const entry = state.elements.find((e: any) => e.kind === "page" && e.id === row.page);
      if (entry) {
        entry.title = value == null ? "" : String(value);
        refreshSidebarItems();
      }
      const tab = state.tabs.find((t: any) => t.kind === "page" && t.id === row.page);
      if (tab) tab.title = value == null ? "" : String(value);
    }
    return true;
  }

  let dbRenderMoreObserver: any = null;
  function observeDbRenderMore(target: any, load: any) {
    if (!target || typeof IntersectionObserver === "undefined") return;
    if (!dbRenderMoreObserver) {
      dbRenderMoreObserver = new IntersectionObserver((entries: any) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const fn = entry.target.__loadMore;
          if (fn) fn();
        }
      }, { rootMargin: "400px 0px" });
    }
    target.__loadMore = load;
    dbRenderMoreObserver.observe(target);
  }
  function resetDbRenderMoreObserver() {
    if (dbRenderMoreObserver) {
      dbRenderMoreObserver.disconnect();
      dbRenderMoreObserver = null;
    }
  }

  /** Typed cell editor for the database table (ADR-0010/typed columns). */
  return {
    rowMarqueeNodes, rowMarqueeHits, paintRowSelection, updateRowMarquee, startRowMarquee, addRowNear,
    setLocalTableRowValue, restoreLocalTableRowValues, tableCellEditNeedsReload, patchTableCellDom,
    refreshTableSummaryCells, commitTableCellValue, observeDbRenderMore, resetDbRenderMoreObserver,
    getRowMarquee: () => rowMarquee, getDbRenderMoreObserver: () => dbRenderMoreObserver,
  };
}
