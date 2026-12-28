// Pure sidebar model: custom sections + search filtering.
// Elements are /sidebar entries ({kind,id,title,path,parent_id,favorite,section,...}).

/** Keep only valid {id,name} section entries from workspace_info.sections. */
export function normalizeSections(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s.id === "string" && s.id && typeof s.name === "string" && s.name)
    .map((s) => ({ id: s.id, name: s.name }));
}

/**
 * Search filter over sidebar elements: case-insensitive substring on title or
 * id. When a page/database matches, all its descendants are kept too (so the
 * tree is shown under the hit).
 */
export function filterSidebarElements(elements, query) {
  const list = Array.isArray(elements) ? elements : [];
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return list.slice();
  const byId = new Map(list.map((e) => [e.id, e]));
  const keep = new Set();
  const parentOf = (e) => e.parent_id || null;
  for (const e of list) {
    const hit = String(e.title || "").toLowerCase().includes(q) || String(e.id || "").toLowerCase().includes(q);
    if (!hit) continue;
    keep.add(e.id);
    // Descendants of a hit stay visible.
    let changed = true;
    while (changed) {
      changed = false;
      for (const x of list) {
        const p = parentOf(x);
        if (p && keep.has(p) && !keep.has(x.id)) { keep.add(x.id); changed = true; }
      }
    }
  }
  void byId;
  return list.filter((e) => keep.has(e.id));
}

/**
 * Partition sidebar elements into favorites, custom section groups and the
 * default Pages group. Only root-level elements (no existing parent) are
 * placed in a section/Pages; children follow their parent. Unknown section
 * ids fall back to Pages. `showPages` is false when Pages has no items.
 */
export function partitionSidebar(elements, sections, query = "") {
  const all = Array.isArray(elements) ? elements : [];
  const ids = new Set(all.map((e) => e.id));
  const filtered = filterSidebarElements(all, query);
  const sectionsOut = normalizeSections(sections).map((s) => ({ ...s, items: [], hasItems: false }));
  const byId = new Map(sectionsOut.map((s) => [s.id, s]));
  const pages = [];
  for (const e of filtered) {
    const p = e.parent_id || null;
    if (p && ids.has(p)) continue; // child: rendered under its parent
    const sec = e.section && byId.get(e.section);
    if (sec) { sec.items.push(e); sec.hasItems = true; }
    else pages.push(e);
  }
  const favorites = filtered.filter((e) => e.favorite);
  return {
    favorites,
    showFavorites: favorites.length > 0,
    sections: sectionsOut,
    pages,
    showPages: pages.length > 0,
  };
}

/** First element shown in the sidebar list: favourites first, then custom
 *  section items, then root Pages entries. Returns null for an empty
 *  workspace. Used when entering a non-empty workspace to open its first
 *  page instead of the welcome screen. */
export function firstWorkspaceElement(elements, sections = []) {
  const all = Array.isArray(elements) ? elements : [];
  if (all.length === 0) return null;
  const part = partitionSidebar(all, sections, "");
  if (part.favorites.length) return part.favorites[0];
  for (const sec of part.sections) if (sec.items.length) return sec.items[0];
  if (part.pages.length) return part.pages[0];
  return all[0];
}

/** Sidebar display modes: full tree, compact icon rail (VS Code-style), hidden. */
export const SIDEBAR_MODES = Object.freeze(["expanded", "compact", "hidden"]);

/** Validate a stored sidebar mode, falling back to the expanded sidebar. */
export function normalizeSidebarMode(raw) {
  return SIDEBAR_MODES.includes(raw) ? raw : "expanded";
}

/** Next mode when the sidebar toggle (button or Ctrl/Cmd+Shift+B) is pressed. */
export function nextSidebarMode(mode) {
  const i = SIDEBAR_MODES.indexOf(normalizeSidebarMode(mode));
  return SIDEBAR_MODES[(i + 1) % SIDEBAR_MODES.length];
}

/** Most-recently-opened page/database entries: newest first, unique by
 *  kind+id, capped at `max` (default 5). Entries are `{kind,id,title}`. */
export function pushRecentElement(list, entry, max = 5) {
  const current = Array.isArray(list) ? list : [];
  if (!entry || typeof entry !== "object" || (entry.kind !== "page" && entry.kind !== "database") || typeof entry.id !== "string" || !entry.id) {
    return current.slice();
  }
  const next = current.filter((e) => e && !(e.kind === entry.kind && e.id === entry.id));
  next.unshift({ ...entry });
  return next.slice(0, Math.max(1, max));
}

/** Ctrl/Cmd+Shift+1..5 returns the 1-based compact recent slot, else 0.
 *  Uses the physical digit code so Shift+1 (typed as "!") still works. */
export function compactRecentShortcutIndex(e) {
  if (!e || e.altKey || !e.shiftKey || !(e.ctrlKey || e.metaKey)) return 0;
  const m = /^(?:Digit|Numpad)([1-5])$/.exec(String(e.code || ""));
  return m ? Number(m[1]) : 0;
}

/** How many recent item buttons the compact rail shows for a viewport height:
 *  1–5, enough to fit between the top cluster, overlay button and workspace. */
export function compactRecentLimit(viewportHeight) {
  const h = Number(viewportHeight);
  if (!Number.isFinite(h)) return 1;
  if (h >= 560) return 5;
  if (h >= 500) return 4;
  if (h >= 440) return 3;
  if (h >= 380) return 2;
  return 1;
}

/** True for the sidebar-toggle chord: Ctrl/Cmd+Shift+B works on every layout
 *  and avoids special-character keys that are hard to type on Nordic keyboards. */
export function isSidebarToggleShortcut(e) {
  if (!e || !(e.ctrlKey || e.metaKey)) return false;
  const key = typeof e.key === "string" ? e.key.toLowerCase() : "";
  // Only Ctrl/Cmd+Shift+B; special characters like backslash are avoided
  // because they are hard to type on Nordic keyboards.
  return !!(e.shiftKey && !e.altKey && key === "b");
}

/** Move the section at `from` to index `to` (immutable; out-of-range → copy). */
export function moveSection(sections, from, to) {
  const list = Array.isArray(sections) ? sections.slice() : [];
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  return list;
}

/** Scroll delta needed to bring a sidebar row just into view. Returns 0 for
 *  any row that is at least partially visible (clicked rows must never move the
 *  sidebar), and a minimal delta only when the row is completely outside. */
export function sidebarRowScrollDelta(scrollerRect, rowRect, padding = 4) {
  if (!scrollerRect || !rowRect) return 0;
  const outside = rowRect.bottom <= scrollerRect.top || rowRect.top >= scrollerRect.bottom;
  if (!outside) return 0;
  if (rowRect.top < scrollerRect.top) return rowRect.top - (scrollerRect.top + padding);
  return rowRect.bottom - (scrollerRect.bottom - padding);
}
