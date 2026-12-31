// Baseless LAN share client: joins a share link, then shows the accessible
// sidebar tree (for workspace shares) and rich page/database views.
import { renderPageContent, wirePageRefs, renderInlineHtml } from "/page-render.js";

(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let csrf = "";
  let state = null;
  let token = "";
  let events = null;
  let tree = [];
  let treeByParent = new Map();
  let currentId = "";
  let currentKind = "";
  let currentData = null;
  let currentPageLoaded = false;
  let inlineTables = new Map();
  let editingPage = false;
  let editingTitle = "";
  let editingBody = "";
  let draftDirty = false;

  const api = async (path, opts = {}) => {
    const headers = { "content-type": "application/json", ...(opts.headers || {}) };
    if (csrf && opts.method === "POST") headers["x-csrf-token"] = csrf;
    const r = await fetch(path, { ...opts, headers, credentials: "same-origin", body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await r.json().catch(() => ({ ok: false, error: "invalid response" }));
    data.status = r.status;
    return data;
  };

  function banner(text, cls = "") {
    const el = $("banner");
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.className = `banner ${cls}`; el.textContent = text;
  }

  function status(text, cls = "") { $("status").textContent = text; $("status").className = `status ${cls}`; }

  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  function iconFor(item) {
    const cls = "tree-icon";
    if (!item) return el("span", cls, "•");
    if (item.icon_image && String(item.icon_image).startsWith("assets/")) {
      const img = el("img", `${cls} tree-icon-img`); img.src = `/api/media?path=${encodeURIComponent(item.icon_image)}`; img.alt = "";
      return img;
    }
    if (item.icon && String(item.icon).startsWith("material:")) return el("span", `${cls} tree-icon-material`, "▸");
    if (item.icon) return el("span", cls, String(item.icon));
    if (item.kind === "database") return el("span", `${cls} tree-icon-default`, "▦");
    return el("span", `${cls} tree-icon-default`, "▤");
  }

  function rebuildTree() {
    treeByParent = new Map();
    for (const item of tree || []) {
      const parent = item.parent_id || "";
      if (!treeByParent.has(parent)) treeByParent.set(parent, []);
      treeByParent.get(parent).push(item);
    }
  }

  function renderSidebar() {
    const host = $("sidebar-tree");
    host.replaceChildren();
    const childrenOf = (id) => treeByParent.get(id) || [];
    const seen = new Set();
    const rowFor = (item, depth) => {
      const kids = childrenOf(item.id);
      const expanded = state.collapsed ? !state.collapsed.has(item.id) : true;
      const row = el("div", `tree-row${item.id === currentId ? " active" : ""}`);
      row.style.paddingLeft = `${8 + depth * 14}px`;
      const btn = el("button", "tree-item", iconFor(item), el("span", "tree-label", item.title || "Untitled"));
      btn.type = "button";
      btn.title = item.permission === "write" ? `${item.title} — can edit` : item.title;
      btn.addEventListener("click", () => { void openItem(item.id, item.kind); });
      if (item.permission === "write") row.append(el("span", "tree-edit-dot", "✎"));
      row.prepend(btn);
      const frag = [row];
      if (kids.length) {
        if (!state.collapsed) state.collapsed = new Set();
        if (state.collapsed.has(item.id) === false && depth >= 2) { /* default expanded */ }
        row.classList.toggle("has-kids", true);
        for (const k of kids) frag.push(...rowFor(k, depth + 1));
      }
      return frag;
    };
    const roots = childrenOf("");
    if (!roots.length) {
      host.append(el("div", "sidebar-empty", state.kind === "workspace" ? "No pages are shared with you yet." : "No pages."));
    }
    for (const r of roots) host.append(...rowFor(r, 0));
  }

  async function loadTree() {
    const r = await api("/api/tree");
    if (!r.ok) { tree = []; }
    else { tree = r.tree || []; state.workspace = !!r.workspace; state.workspacePermission = r.workspacePermission || "read"; }
    rebuildTree();
    renderSidebar();
  }

  async function openItem(id, kind) {
    currentId = id;
    if (kind) currentKind = kind;
    currentPageLoaded = false;
    editingPage = false;
    draftDirty = false;
    const item = (tree || []).find((t) => t.id === id);
    if (item) currentKind = item.kind;
    if (currentKind === "database") await openDatabase(id);
    else await openPage(id);
  }

  async function openPage(id, opts = {}) {
    status("Loading…");
    const r = await api(`/api/page/${encodeURIComponent(id)}`);
    if (!r.ok) { status(r.error || "Page not available"); banner(r.error || "Page not available", "readonly"); return; }
    currentKind = "page"; currentId = id; currentData = r; currentPageLoaded = true;
    editingPage = false;
    renderPage();
    renderSidebar();
    status("Connected", "ok");
    $("content").scrollTop = 0;
  }

  async function openDatabase(id) {
    status("Loading…");
    const r = await api(`/api/table/${encodeURIComponent(id)}`);
    if (!r.ok) { status(r.error || "Database not available"); banner(r.error || "Database not available", "readonly"); return; }
    currentKind = "database"; currentId = id; currentData = r; currentPageLoaded = true;
    renderDatabase();
    renderSidebar();
    status("Connected", "ok");
  }

  function findElement(id) {
    return (tree || []).find((t) => t.id === id) || null;
  }

  function openPageRef(id, kind) {
    void openItem(id, kind);
  }

  function renderPageEditor() {
    const host = $("content");
    host.replaceChildren();
    const data = currentData;
    const page = data.page;
    const titleInput = el("input", "editor-title"); titleInput.value = editingTitle; titleInput.setAttribute("aria-label", "Page title");
    const bodyInput = el("textarea", "editor-body"); bodyInput.value = editingBody; bodyInput.setAttribute("aria-label", "Page body");
    titleInput.addEventListener("input", () => { editingTitle = titleInput.value; draftDirty = true; });
    bodyInput.addEventListener("input", () => { editingBody = bodyInput.value; draftDirty = true; });
    const saveBtn = el("button", "bd-save", "Save"); saveBtn.type = "button";
    const cancelBtn = el("button", "bd-cancel", "Cancel"); cancelBtn.type = "button";
    const bar = el("div", "bd-toolbar", saveBtn, cancelBtn, el("span", "bd-toolbar-hint", "Editing is enabled — raw Markdown"));
    saveBtn.addEventListener("click", () => void savePage(page, titleInput.value, bodyInput.value));
    cancelBtn.addEventListener("click", () => { editingPage = false; draftDirty = false; renderPage(); });
    host.append(el("h2", "page-title", page.title || "Untitled"), bar, titleInput, bodyInput);
  }

  async function savePage(page, title, body) {
    const r = await api("/api/page/save", { method: "POST", body: { id: page.id, title, body, base_hash: page.content_hash } });
    if (r.ok) {
      page.title = title; page.body = body; page.content_hash = r.result?.content_hash || page.content_hash;
      draftDirty = false; editingPage = false;
      await openPage(page.id);
      status("Saved", "ok");
    } else if (r.status === 409 || r.conflict) {
      banner("The page changed in the desktop app. Reload before saving so your edits are not lost.", "readonly");
      status("Conflict — reload to continue");
    } else {
      status(r.error || "Save failed", "error");
    }
  }

  function renderPage() {
    const host = $("content");
    const data = currentData;
    const page = data.page;
    const editable = data.permission === "write" && !page.locked;
    banner(editable ? "You can edit this page (raw Markdown view)." : (page.locked ? "This page is locked — read-only." : "You have read-only access."), editable ? "" : "readonly");
    const ctx = {
      pageId: page.id,
      canEdit: editable,
      findElement,
      onOpenPage: openPageRef,
      inlineTables,
      loadInlineTable: async (key, cfg) => {
        if (!cfg || !cfg.table_id) return;
        inlineTables.set(key, { column_defs: [], rows: [], loading: true });
        const r = await api(`/api/table/${encodeURIComponent(cfg.table_id)}`);
        if (r.ok) { inlineTables.set(key, r.table); }
        else inlineTables.set(key, { column_defs: [], rows: [], error: r.error });
        if (currentKind === "page" && currentId === page.id) renderPage();
      },
    };
    const wrap = el("div", "page-view");
    host.replaceChildren(wrap);
    renderPageContent(wrap, page, ctx);
    if (editable) {
      const editBtn = el("button", "bd-edit-btn", "Edit page"); editBtn.type = "button";
      editBtn.addEventListener("click", () => { editingPage = true; editingTitle = page.title || ""; editingBody = page.body || ""; renderPageEditor(); });
      wrap.prepend(editBtn);
    }
  }

  function renderDatabase() {
    const host = $("content");
    host.replaceChildren();
    const data = currentData;
    const table = data.table;
    const editable = data.permission === "write" && !table.locked;
    banner(editable ? "Cell editing is enabled. Changes sync through the running Baseless core." : (table.locked ? "This database is locked — read-only." : "You have read-only access."), editable ? "" : "readonly");
    const cols = table.column_defs || [];
    const wrapper = el("div", "table-wrap");
    const tableEl = el("table", "bd-db-table");
    const thead = el("thead"); const hr = el("tr");
    for (const c of cols) hr.append(el("th", null, c.label || c.key));
    thead.append(hr); tableEl.append(thead);
    const tbody = el("tbody");
    for (const row of table.rows || []) {
      const tr = el("tr");
      if (row.page) tr.classList.add("has-page");
      for (const c of cols) {
        const td = el("td");
        const key = c.label || c.key;
        const raw = row[key];
        const value = Array.isArray(raw) ? raw.join(", ") : raw == null ? "" : String(raw);
        if (editable && c.key !== "title" && c.read_only !== true && (c.field_type === "scalar" || c.field_type === "set")) {
          const inp = el("input", "cell-input");
          inp.value = value;
          inp.addEventListener("change", async () => {
            const next = c.field_type === "set" ? inp.value.split(",").map((s) => s.trim()).filter(Boolean) : inp.value;
            status("Saving…");
            const r = await api("/api/table/cell", { method: "POST", body: { tableId: table.id, rowId: row.id, key, value: next } });
            status(r.ok ? "Saved" : (r.error || "Save failed"), r.ok ? "ok" : "error");
            if (r.ok) row[key] = next;
          });
          td.append(inp);
        } else if (c.key === "title" || c.key === "name") {
          if (row.page) {
            const link = el("button", "row-page-link", value || "Untitled"); link.type = "button";
            link.addEventListener("click", () => void openPageRef(row.page, "page"));
            td.append(link);
          } else td.textContent = value;
        } else td.textContent = value;
        tr.append(td);
      }
      tbody.append(tr);
    }
    tableEl.append(tbody);
    wrapper.append(tableEl);
    host.append(el("h2", "page-title", table.name || "Database"), wrapper);
  }

  function render() {
    if (!state) return;
    const kindLabel = state.kind === "workspace" ? (state.workspace ? "Shared workspace" : "Shared pages") : state.kind === "page" ? "Shared page" : "Shared database";
    $("share-kind").textContent = kindLabel;
    const whole = state.workspace;
    $("share-permission").textContent = state.kind === "workspace"
      ? (whole ? (state.workspacePermission === "write" ? "Whole workspace · Can edit" : "Whole workspace · Read only") : "Selected pages")
      : (state.permission === "write" ? "Can edit" : "Read only");
    const workspaceMode = state.kind === "workspace";
    $("sidebar").hidden = !workspaceMode;
    if (workspaceMode) {
      $("sidebar-title").textContent = state.workspace ? "Workspace" : "Shared pages";
      if (!currentId) {
        const first = tree?.[0];
        if (first) { void openItem(first.id, first.kind); return; }
        $("content").replaceChildren(el("div", "empty-note", "Nothing is shared with you yet. Ask the host to enable pages in Share on LAN."));
      }
    } else if (state.kind === "page") { currentData = state; renderPage(); }
    else { currentData = state; renderDatabase(); }
  }

  async function refresh() {
    const r = await api("/api/session");
    if (!r.ok) { showJoin(r.error || "Sign in to continue"); return; }
    csrf = r.csrf || csrf;
    state = r;
    $("join-view").hidden = true;
    $("share-view").hidden = false;
    if (state.kind === "workspace") {
      await loadTree();
      render();
    } else {
      render();
    }
    if (!events) {
      events = new EventSource("/api/events");
      events.addEventListener("changed", () => {
        if (document.activeElement && document.activeElement.closest(".editor-title, .editor-body, .cell-input")) return;
        void onServerChanged();
      });
      events.addEventListener("server-stopping", () => { banner("Sharing has stopped. This page is no longer connected.", "readonly"); status("Disconnected"); });
      events.onerror = () => status("Reconnecting…");
    }
    status("Connected", "ok");
  }

  async function onServerChanged() {
    if (!state) return;
    if (state.kind === "workspace") {
      await loadTree();
      if (currentKind === "page") await openPage(currentId);
      else if (currentKind === "database") await openDatabase(currentId);
    } else {
      const r = await api("/api/share");
      if (r.ok) { state = { ...state, ...r }; currentData = state; render(); }
    }
  }

  function showJoin(error = "") {
    $("join-view").hidden = false;
    $("share-view").hidden = true;
    $("join-error").textContent = error;
  }

  async function join(ev) {
    ev.preventDefault();
    const name = $("join-name").value.trim();
    const password = $("join-password").value;
    const r = await api("/api/join", { method: "POST", body: { token, name, password } });
    if (!r.ok) { $("join-error").textContent = r.error || "Could not join"; return; }
    csrf = r.csrf; state = r;
    await refresh();
  }

  async function logout() {
    await api("/api/logout", { method: "POST", body: {} });
    csrf = ""; state = null; currentId = ""; currentData = null; tree = [];
    if (events) { events.close(); events = null; }
    showJoin("You left the shared session.");
  }

  $("sidebar-toggle").addEventListener("click", () => {
    document.body.classList.toggle("sidebar-hidden");
  });

  const m = /^\/s\/([A-Za-z0-9_-]+)$/.exec(location.pathname);
  token = m ? m[1] : "";
  $("join-form").addEventListener("submit", join);
  $("logout-btn").addEventListener("click", logout);
  if (!token) showJoin("This link is missing its share token.");
  else {
    const session = await api("/api/session");
    if (session.ok) { csrf = session.csrf; state = session; await refresh(); }
    else { $("password-row").hidden = false; showJoin(""); }
  }
})();
