// Pure helpers for the shared page/database view chrome.

/**
 * Ancestor chain for breadcrumbs: root → … → current, built from the
 * `parent_id` links in the flat sidebar element list. Cycle-safe; if an
 * ancestor is missing the chain stops there.
 * @returns {{kind: string, id: string, title: string}[]}
 */
export function breadcrumbChain(elements, kind, id) {
  const byId = new Map((elements || []).map((e) => [e.id, e]));
  const chain = [];
  const seen = new Set();
  let cur = byId.get(id);
  if (!cur) return [{ kind, id, title: "" }];
  while (cur) {
    if (seen.has(cur.id)) break;
    seen.add(cur.id);
    chain.push({ kind: cur.kind, id: cur.id, title: cur.title || "" });
    if (!cur.parent_id) break;
    const parent = byId.get(cur.parent_id);
    if (!parent) break;
    cur = parent;
  }
  return chain.reverse();
}

/**
 * True when a page is a child of a database (directly or through a chain of
 * database-child pages) — only those pages carry the editable typed property
 * list. `elements` is the flat sidebar element list ({id, kind, parent_id}).
 */
export function isDatabaseChildPage(elements, kind, id) {
  if (kind !== "page") return false;
  const byId = new Map((elements || []).map((e) => [e.id, e]));
  const seen = new Set([id]);
  let cur = byId.get(id);
  while (cur && cur.parent_id) {
    const pid = cur.parent_id;
    if (seen.has(pid)) return false;
    seen.add(pid);
    const parent = byId.get(pid);
    if (!parent) return false;
    if (parent.kind === "database") return true;
    cur = parent;
  }
  return false;
}
