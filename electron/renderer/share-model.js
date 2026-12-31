// LAN sharing permissions: a workspace share has a whole-workspace flag and
// per-item rules (none | read | write). Items inherit their nearest ancestor's
// rule through the sidebar tree; database child pages and extensions inherit
// from their database (ADR-0143).

export const SHARE_PERMISSIONS = ["none", "read", "write"];

export function normalizePermission(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return v === "read" || v === "write" ? v : "none";
}

export function normalizeWorkspaceShare(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const items = {};
  const src = r.items && typeof r.items === "object" && !Array.isArray(r.items) ? r.items : {};
  for (const [id, perm] of Object.entries(src)) {
    const p = normalizePermission(perm);
    if (id && p !== "none") items[String(id)] = p;
  }
  const wp = String(r.workspacePermission ?? "").trim().toLowerCase();
  return { version: 1, workspace: r.workspace === true, workspacePermission: wp === "write" ? "write" : "read", items };
}

/** Build a parent lookup from sidebar elements. Database child pages follow
 * their parent chain; extension databases inherit their source database. */
function parentMap(elements) {
  const byId = new Map();
  const parents = new Map();
  for (const e of Array.isArray(elements) ? elements : []) {
    if (!e || !e.id) continue;
    byId.set(String(e.id), e);
  }
  for (const e of byId.values()) {
    const id = String(e.id);
    const parent = e.parent_id ? String(e.parent_id) : "";
    if (e.kind === "database" && e.source_table_id) parents.set(id, String(e.source_table_id));
    else if (parent && byId.has(parent)) parents.set(id, parent);
    else parents.set(id, "");
  }
  return { byId, parents };
}

/** Nearest explicit rule for `id` walking up the tree, or null. */
function inheritedRule(id, byId, parents, rules) {
  const seen = new Set();
  let cur = String(id || "");
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const own = rules && Object.prototype.hasOwnProperty.call(rules, cur) ? String(rules[cur]) : "";
    if (own === "read" || own === "write") return own;
    cur = parents.get(cur) || "";
    if (cur && !byId.has(cur)) {
      // A parent id not present in the sidebar tree may still carry a rule.
      const external = rules && Object.prototype.hasOwnProperty.call(rules, cur) ? String(rules[cur]) : "";
      if (external === "read" || external === "write") return external;
      return null;
    }
  }
  return null;
}

/** Effective permission for an element: own rule, nearest ancestor rule,
 * otherwise "none" (a whole-workspace share grants "read" unless overridden). */
export function effectivePermission(id, elements, rules, opts = {}) {
  const { byId, parents } = parentMap(elements);
  const own = rules && Object.prototype.hasOwnProperty.call(rules, String(id)) ? String(rules[String(id)]) : "";
  if (own === "read" || own === "write" || own === "none") {
    // "none" in the rules map only appears when explicitly set through setSharePermission.
    if (own !== "none") return own;
  }
  const viaParent = inheritedRule(id, byId, parents, rules);
  if (viaParent) return viaParent;
  return opts.workspace === true ? (opts.defaultPermission || "read") : "none";
}

/** Flatten sidebar elements into the visible tree with effective permissions.
 * Excluded subtrees (rule "none") stay hidden; children of included items are
 * included with inherited permissions. */
export function visibleTree(elements, rules, opts = {}) {
  const list = Array.isArray(elements) ? elements : [];
  const { byId } = parentMap(list);
  const childrenOf = new Map();
  for (const e of list) {
    if (!e || !e.id) continue;
    const parent = e.parent_id && byId.has(String(e.parent_id)) ? String(e.parent_id) : "";
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(e);
  }
  const allowed = (e) => {
    const rule = rules && rules[String(e.id)];
    if (rule === "none") return false;
    return effectivePermission(e.id, list, rules, opts) !== "none";
  };
  const out = [];
  // Start from visible roots and recurse; an allowed child under a hidden
  // parent is surfaced only when it has its own rule.
  const visit = (e, depth) => {
    if (!e) return;
    const explicit = rules && Object.prototype.hasOwnProperty.call(rules, String(e.id)) && rules[String(e.id)] !== "none";
    const permission = effectivePermission(e.id, list, rules, opts);
    if (permission === "none") return;
    out.push({
      id: String(e.id), kind: e.kind === "database" ? "database" : "page",
      title: e.title || e.name || "Untitled", parent_id: e.parent_id || null, depth,
      permission, icon: e.icon ?? null, icon_color: e.icon_color ?? null, icon_image: e.icon_image ?? null,
      source_table_id: e.source_table_id || null, page_type: e.page_type || null,
      ...(explicit ? { explicit: true } : {}),
    });
    for (const child of childrenOf.get(String(e.id)) || []) visit(child, depth + 1);
  };
  for (const e of childrenOf.get("") || []) visit(e, 0);
  // An allowed element whose parent chain is hidden or missing.
  for (const e of list) {
    if (!e || !e.id || out.some((t) => t.id === String(e.id))) continue;
    visit(e, 0);
  }
  return out;
}

/** Update one rule in a workspace-share rules map. `inherit` (or "none" when
 * the parent is shared) clears the explicit rule; returns a new object. */
export function setSharePermission(rules, id, permission) {
  const next = { ...(rules || {}) };
  const key = String(id || "");
  if (!key) return next;
  const p = String(permission ?? "").trim().toLowerCase();
  if (p === "read" || p === "write") next[key] = p;
  else delete next[key];
  return next;
}

/** Resolve whether an item is explicitly shared, inherited or hidden, for the
 * desktop Share on LAN sidebar UI. */
export function describeItemShare(id, elements, rules, opts = {}) {
  const own = rules && typeof rules === "object" ? String(rules[String(id)] ?? "") : "";
  const permission = effectivePermission(id, elements, rules, opts);
  if (own === "none") return { permission: "none", source: "explicit-none", explicit: "none" };
  if (own === "read" || own === "write") return { permission: own, source: "explicit", explicit: own };
  if (permission !== "none") return { permission, source: "inherited" };
  return { permission: "none", source: "default", explicit: "" };
}
