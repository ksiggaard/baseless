// Pure helpers for database view tabs and their compact horizontal selector.
// Shared by the renderer and node:test.

/** Ordered view tab entries: optional "All pages" plus saved views, with
 *  active state and optional count. */
export function viewTabItems(data, activeViewId) {
  const d = data && typeof data === "object" ? data : {};
  const views = Array.isArray(d.views) ? d.views.filter((v) => v && typeof v === "object") : [];
  const showAll = !(d.hide_all_rows && views.length > 0);
  const activeId = activeViewId || null;
  const out = [];
  if (showAll) {
    out.push({
      id: null,
      key: "all",
      label: "All pages",
      count: d.all_rows_count ?? null,
      view: null,
      active: !activeId,
    });
  }
  for (const v of views) {
    const id = typeof v.id === "string" ? v.id : "";
    if (!id) continue;
    out.push({
      id,
      key: id,
      label: v.name || "Untitled view",
      count: v.count ?? null,
      view: v,
      active: id === activeId,
    });
  }
  return out;
}

/** Horizontal view tabs collapse into a compact picker when their natural
 *  single-row width exceeds the available container width. */
export function shouldCollapseViewTabs({ horizontal = false, naturalWidth = 0, availableWidth = 0 } = {}) {
  if (!horizontal) return false;
  const n = Number(naturalWidth);
  const a = Number(availableWidth);
  if (!Number.isFinite(n) || !Number.isFinite(a) || a <= 0) return false;
  return n > a + 0.5;
}
