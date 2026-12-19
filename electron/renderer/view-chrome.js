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
