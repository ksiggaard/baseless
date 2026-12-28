// Pure helpers for table-editing performance and large-database rendering.
export const TABLE_RENDER_CHUNK = 120;
export const TABLE_AUTOFIT_ROW_CAP = 80;

/** Decide whether a cell edit requires a full structural table reload (filter,
 *  sort, group, search, computed columns, conditional row formatting or a
 *  non-table layout) or can be patched in place. `defKeys` includes the column
 *  key and label so key-vs-label sort/group fields both match. */
export function cellEditNeedsReload(opts = {}) {
  const {
    layout = "table",
    defKeys = [],
    filterFields = [],
    sortFields = [],
    sessionSortKey = null,
    groupField = null,
    searchQuery = "",
    hasComputedColumn = false,
    hasRowFormatting = false,
  } = opts || {};
  if (layout !== "table") return true;
  if (String(searchQuery || "").trim()) return true;
  if (hasComputedColumn || hasRowFormatting) return true;
  const keys = new Set((defKeys || []).filter(Boolean));
  if (!keys.size) return true;
  if ((filterFields || []).some((f) => keys.has(f))) return true;
  if ((sortFields || []).some((f) => keys.has(f))) return true;
  if (sessionSortKey && keys.has(sessionSortKey)) return true;
  if (groupField && keys.has(groupField)) return true;
  return false;
}

/** End index of the next rendered row chunk. */
export function tableChunkEnd(rendered, total, chunk = TABLE_RENDER_CHUNK) {
  const totalN = Math.max(0, Math.trunc(Number(total)) || 0);
  const renderedN = Math.max(0, Math.trunc(Number(rendered)) || 0);
  const step = Math.max(1, Math.trunc(Number(chunk)) || TABLE_RENDER_CHUNK);
  return Math.min(totalN, renderedN + step);
}
