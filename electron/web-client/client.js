(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let csrf = "";
  let state = null;
  let token = "";
  let events = null;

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

  function renderPage(data) {
    const page = data.page;
    const editable = data.permission === "write" && !page.locked;
    const host = $("content");
    host.replaceChildren();
    const title = document.createElement("h2");
    title.className = "page-title";
    title.textContent = page.title || "Untitled";
    host.append(title);
    if (!editable) {
      const body = document.createElement("div");
      body.className = "page-body";
      body.textContent = page.body || "";
      host.append(body);
      banner(page.locked ? "This page is locked — read-only." : "You have read-only access.", "readonly");
      return;
    }
    banner("Editing is enabled. Saves use the page content hash to prevent overwriting desktop edits.");
    const wrap = document.createElement("div");
    wrap.className = "editor";
    const titleInput = document.createElement("input");
    titleInput.value = page.title || "";
    titleInput.setAttribute("aria-label", "Page title");
    const bodyInput = document.createElement("textarea");
    bodyInput.value = page.body || "";
    bodyInput.setAttribute("aria-label", "Page body");
    const save = document.createElement("button");
    save.type = "button"; save.textContent = "Save";
    const bar = document.createElement("div");
    bar.className = "toolbar";
    bar.append(save);
    save.addEventListener("click", async () => {
      save.disabled = true;
      status("Saving…");
      const r = await api("/api/page/save", { method: "POST", body: { title: titleInput.value, body: bodyInput.value, base_hash: page.content_hash } });
      save.disabled = false;
      if (r.ok) {
        page.content_hash = r.result.content_hash;
        page.title = titleInput.value; page.body = bodyInput.value;
        status("Saved", "ok");
      } else if (r.status === 409 || r.conflict) {
        banner("The page changed in the desktop app. Reload before saving so your edits are not lost.", "readonly");
        status("Conflict — reload to continue");
      } else {
        status(r.error || "Save failed", "error");
      }
    });
    wrap.append(titleInput, bodyInput, bar);
    host.append(wrap);
  }

  function renderDatabase(data) {
    const table = data.table;
    const editable = data.permission === "write" && !table.locked;
    const host = $("content");
    host.replaceChildren();
    const title = document.createElement("h2");
    title.className = "page-title";
    title.textContent = table.name || "Database";
    host.append(title);
    banner(editable ? "Cell editing is enabled. Changes sync through the running Baseless core." : (table.locked ? "This database is locked — read-only." : "You have read-only access."), editable ? "" : "readonly");
    const cols = table.column_defs || [];
    const tableEl = document.createElement("table");
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    for (const c of cols) { const th = document.createElement("th"); th.textContent = c.label || c.key; hr.append(th); }
    thead.append(hr); tableEl.append(thead);
    const tbody = document.createElement("tbody");
    for (const row of table.rows || []) {
      const tr = document.createElement("tr");
      for (const c of cols) {
        const td = document.createElement("td");
        const key = c.label || c.key;
        const raw = row[key];
        const value = Array.isArray(raw) ? raw.join(", ") : raw == null ? "" : String(raw);
        if (editable && c.key !== "title" && c.read_only !== true) {
          const inp = document.createElement("input");
          inp.value = value;
          inp.addEventListener("change", async () => {
            const next = c.field_type === "set" ? inp.value.split(",").map((s) => s.trim()).filter(Boolean) : inp.value;
            status("Saving…");
            const r = await api("/api/table/cell", { method: "POST", body: { rowId: row.id, key, value: next } });
            status(r.ok ? "Saved" : (r.error || "Save failed"), r.ok ? "ok" : "error");
            if (r.ok) row[key] = next;
          });
          td.append(inp);
        } else {
          td.textContent = value;
        }
        tr.append(td);
      }
      tbody.append(tr);
    }
    tableEl.append(tbody); host.append(tableEl);
  }

  function render() {
    if (!state) return;
    $("share-kind").textContent = state.kind === "page" ? "Shared page" : "Shared database";
    $("share-permission").textContent = state.permission === "write" ? "Can edit" : "Read only";
    if (state.kind === "page") renderPage(state); else renderDatabase(state);
  }

  async function refresh() {
    const r = await api("/api/session");
    if (!r.ok) { showJoin(r.error || "Sign in to continue"); return; }
    csrf = r.csrf || csrf;
    state = r;
    $("join-view").hidden = true;
    $("share-view").hidden = false;
    render();
    if (!events) {
      events = new EventSource("/api/events");
      events.addEventListener("changed", () => { if (!document.querySelector(".editor input:focus, .editor textarea:focus, td input:focus")) void refresh(); });
      events.addEventListener("server-stopping", () => { banner("Sharing has stopped. This page is no longer connected.", "readonly"); status("Disconnected"); });
      events.onerror = () => status("Reconnecting…");
    }
    status("Connected", "ok");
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
    csrf = ""; state = null;
    if (events) { events.close(); events = null; }
    showJoin("You left the shared session.");
  }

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
