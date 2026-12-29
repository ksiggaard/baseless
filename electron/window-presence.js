// Pure helpers for per-window page presence tracking in the main process.
// A map of windowId -> sorted unique page ids, used to warn open windows when
// the same page is open in another window.

function normalizePages(pages) {
  const out = new Set();
  for (const id of Array.isArray(pages) ? pages : []) {
    const s = typeof id === "string" ? id.trim() : "";
    if (s) out.add(s);
  }
  return [...out].sort();
}

/** Return a new Map with `windowId`'s open page list replaced. */
export function updateWindowPresence(map, windowId, pages) {
  const next = new Map(map instanceof Map ? map : []);
  next.set(windowId, normalizePages(pages));
  return next;
}

/** Return a new Map without `windowId`. */
export function removeWindowPresence(map, windowId) {
  const next = new Map(map instanceof Map ? map : []);
  next.delete(windowId);
  return next;
}

/** Sorted page ids open in any window other than `windowId`. */
export function otherWindowPages(map, windowId) {
  const out = new Set();
  for (const [id, pages] of map instanceof Map ? map : []) {
    if (id === windowId) continue;
    for (const page of pages || []) out.add(page);
  }
  return [...out].sort();
}
