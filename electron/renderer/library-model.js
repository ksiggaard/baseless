// Pure Library model: filtering, sorting and date formatting for the Library
// view (a flat list of every page and database, with parentless/unreferenced
// orphan filters). No DOM access.

/** The Library filter chips, in display order. */
export function libraryFilters() {
  return [
    { id: "all", label: "All" },
    { id: "parentless", label: "Parentless" },
    { id: "unreferenced", label: "Unreferenced" },
  ];
}

/**
 * Filter Library elements by filter chip and a case-insensitive title/id
 * search. `filter` is one of "all" | "parentless" | "unreferenced".
 */
export function filterLibraryElements(elements, { filter = "all", query = "" } = {}) {
  const list = Array.isArray(elements) ? elements : [];
  const q = String(query ?? "").trim().toLowerCase();
  return list.filter((e) => {
    if (!e) return false;
    if (filter === "parentless" && !e.parentless) return false;
    if (filter === "unreferenced" && !e.unreferenced) return false;
    if (!q) return true;
    const title = String(e.title ?? "").toLowerCase();
    const id = String(e.id ?? "").toLowerCase();
    return title.includes(q) || id.includes(q);
  });
}

/** Sort by title (lowercase) then id; missing/null titles sort first (as ""). */
export function sortLibraryElements(elements) {
  const list = Array.isArray(elements) ? elements.slice() : [];
  return list.sort((a, b) => {
    const ta = String(a?.title ?? "").toLowerCase();
    const tb = String(b?.title ?? "").toLowerCase();
    if (ta !== tb) return ta < tb ? -1 : 1;
    const ia = String(a?.id ?? "");
    const ib = String(b?.id ?? "");
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });
}

/** ISO timestamp → `YYYY-MM-DD`; null/invalid → "—". */
export function formatLibraryDate(iso) {
  if (typeof iso !== "string") return "—";
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso.trim());
  return m ? m[1] : "—";
}

/** Tabs inside the Library view. The AI workspace tab only exists while the
 *  AI assistant is enabled; with AI off the Library has no tab bar at all. */
export function libraryTabs(aiEnabled) {
  if (!aiEnabled) return [];
  return [
    { id: "pages", label: "Pages" },
    { id: "ai", label: "AI workspace" },
  ];
}
