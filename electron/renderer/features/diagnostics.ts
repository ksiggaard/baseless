// Diagnostics: capture renderer warnings/errors into the app log, and the
// hidden logs viewer (Settings → Application → Diagnostics & logs).
// Logs are warnings and errors only, kept 30 days, as NDJSON in the app's
// data folder; the viewer can copy them or draft a GitHub issue from them.
import {
  LOG_RETENTION_DAYS, GITHUB_REPO,
  normalizeLogLevel, formatLogLine, filterLogEntries, buildIssueBody, issueTitleFor, planGithubIssue,
} from "../../log-model.js";

export interface DiagnosticsContext {
  el: any;
  api: any;
  showToast: any;
  formatShortcut?: (name: string) => string;
}

interface LogsState {
  open: boolean;
  loading: boolean;
  entries: any[];
  total: number;
  dir: string;
  levels: "all" | "warn" | "error";
  query: string;
  error: string;
  issue: any; // { title, body, url, copyBody } | null
}

export function createDiagnosticsFeature(ctx: DiagnosticsContext) {
  const { el, api, showToast } = ctx;
  const logs: LogsState = { open: false, loading: false, entries: [], total: 0, dir: "", levels: "all", query: "", error: "", issue: null };
  // Re-render only the open logs overlay; the app shell calls renderOverlay()
  // on every render cycle and openLogs/closeLogs call it directly otherwise.
  const render = () => { try { renderOverlay(); } catch { /* ignore */ } };
  let installed = false;
  let forwarding = false;
  let overlay: any = null;
  // Rate limit forwarded renderer logs (a repeating error should not spam).
  const recent = new Map<string, number>();

  function send(level: string, source: string, message: string, extra: any = {}) {
    if (forwarding) return;
    if (!api.logsWrite) return;
    const text = String(message || "").trim();
    if (!text) return;
    const key = `${level}|${source}|${text.slice(0, 200)}`;
    const now = Date.now();
    const last = recent.get(key) || 0;
    if (now - last < 2000) return;
    if (recent.size > 200) recent.clear();
    recent.set(key, now);
    forwarding = true;
    try {
      const payload: any = { level: normalizeLogLevel(level), source, message: text };
      if (extra && extra.stack) payload.stack = String(extra.stack);
      if (extra && extra.context !== undefined) payload.context = extra.context;
      Promise.resolve(api.logsWrite(payload)).catch(() => {}).finally(() => { forwarding = false; });
    } catch { forwarding = false; }
  }

  function describeError(err: any): { message: string; stack: string } {
    if (err instanceof Error) return { message: err.message || String(err), stack: err.stack || "" };
    if (err && typeof err === "object" && (err.message || err.error)) {
      return { message: String(err.message || err.error), stack: err.stack ? String(err.stack) : "" };
    }
    return { message: String(err ?? "Unknown error"), stack: "" };
  }

  /** Install global renderer error capture (once). Warnings and errors only. */
  function install() {
    if (installed || typeof window === "undefined") return;
    installed = true;
    window.addEventListener("error", (ev: any) => {
      if (!ev || !ev.message) return;
      const where = ev.filename ? ` (${String(ev.filename).split("/").pop()}:${ev.lineno || 0})` : "";
      send("error", "renderer", `${ev.message}${where}`, { stack: ev.error && ev.error.stack ? String(ev.error.stack) : "" });
    });
    window.addEventListener("unhandledrejection", (ev: any) => {
      const d = describeError(ev && ev.reason);
      send("error", "renderer", `Unhandled rejection: ${d.message}`, { stack: d.stack });
    });
    try {
      const origError = console.error.bind(console);
      const origWarn = console.warn.bind(console);
      console.error = (...args: any[]) => {
        try {
          const first = args[0];
          if (first instanceof Error) send("error", "renderer", first.message, { stack: first.stack || "" });
          else send("error", "renderer", args.map((a) => (typeof a === "string" ? a : describeError(a).message)).join(" "));
        } catch { /* never break logging */ }
        origError(...args);
      };
      console.warn = (...args: any[]) => {
        try {
          const first = args[0];
          if (first instanceof Error) send("warn", "renderer", first.message, { stack: first.stack || "" });
          else send("warn", "renderer", args.map((a) => (typeof a === "string" ? a : describeError(a).message)).join(" "));
        } catch { /* ignore */ }
        origWarn(...args);
      };
    } catch { /* console not patchable */ }
  }

  async function refresh() {
    if (!api.logsRead) return;
    logs.loading = true;
    let r: any = null;
    try {
      r = await api.logsRead({ levels: logs.levels, query: logs.query, days: LOG_RETENTION_DAYS, limit: 300 });
    } catch (e: any) {
      r = { ok: false, error: String((e && e.message) || e) };
    }
    logs.loading = false;
    if (r && r.ok) {
      logs.entries = Array.isArray(r.entries) ? r.entries : [];
      logs.total = Number(r.total) || logs.entries.length;
      logs.dir = String(r.dir || "");
      logs.error = "";
    } else {
      logs.error = (r && r.error) || "Could not read logs";
    }
  }

  async function openLogs() {
    install();
    logs.open = true;
    logs.levels = "all";
    logs.query = "";
    logs.issue = null;
    logs.entries = [];
    logs.total = 0;
    render();
    await refresh();
    render();
  }

  function closeLogs() {
    logs.open = false;
    logs.issue = null;
    render();
  }

  function visibleEntries(): any[] {
    return filterLogEntries(logs.entries, { levels: logs.levels, query: logs.query, days: LOG_RETENTION_DAYS });
  }

  function copyText(text: string, okMessage: string) {
    Promise.resolve(api.copyText?.(text)).then((r: any) => {
      if (r && r.ok === false) showToast(`Copy failed: ${r.error || "unavailable"}`);
      else if (text) showToast(okMessage);
    }).catch(() => showToast("Could not copy"));
  }

  function issueDraft() {
    const entries = visibleEntries();
    const meta: any = (typeof window !== "undefined" && (window as any).__baselessMeta) || {};
    const title = issueTitleFor(entries, { appVersion: meta.appVersion || "" });
    const body = buildIssueBody(entries, {
      appVersion: meta.appVersion || "",
      platform: String(meta.platform || ""),
      workspace: String(meta.root || ""),
      logDir: logs.dir,
    });
    return planGithubIssue({ title, body });
  }

  function openIssueDialog() {
    logs.issue = issueDraft();
    render();
  }

  async function openGitHubIssue() {
    const draft = logs.issue || issueDraft();
    const title = String(draft.title || "").trim();
    if (!title) { showToast("Nothing to report"); return; }
    let r: any = null;
    try { r = await api.logsOpenIssue?.({ title, body: draft.body }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Could not open GitHub: ${(r && r.error) || "unavailable"}`); return; }
    if (r.copyBody) showToast("Log details copied — paste them into the issue body");
    else showToast("Opened GitHub new issue");
  }

  function renderIssueDialog() {
    const issue = logs.issue;
    if (!issue) return null;
    const titleInput = el("input", { class: "log-issue-title", type: "text", value: issue.title, "aria-label": "Issue title" });
    const bodyArea = el("textarea", { class: "log-issue-body", rows: "10", "aria-label": "Issue body" });
    bodyArea.value = issue.body;
    const current = () => {
      const entries = visibleEntries();
      const t = titleInput.value.trim();
      const b = bodyArea.value;
      return planGithubIssue({ title: t, body: b });
    };
    return el("div", { class: "log-issue-dialog", role: "dialog", "aria-label": "Create GitHub issue" },
      el("h3", { class: "log-issue-heading" }, `Create GitHub issue on ${GITHUB_REPO}`),
      el("div", { class: "form-hint" }, "Checked over the details first — entries can include local workspace paths. Nothing is sent until you open GitHub."),
      el("label", { class: "form-label" }, "Title", titleInput),
      el("label", { class: "form-label" }, "Body", bodyArea),
      el("div", { class: "log-issue-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => { logs.issue = null; render(); } }, "Back"),
        el("button", { class: "small-btn", type: "button", onclick: () => copyText(bodyArea.value, "Issue body copied") }, "Copy body"),
        el("button", {
          class: "small-btn primary", type: "button",
          onclick: () => { logs.issue = current(); void openGitHubIssue(); },
        }, "Open GitHub issue"),
      ),
    );
  }

  function renderLogRow(e: any) {
    const level = normalizeLogLevel(e.level);
    const details: any[] = [];
    if (e.stack) details.push(el("pre", { class: "log-entry-stack" }, String(e.stack)));
    if (e.context) details.push(el("pre", { class: "log-entry-context" }, String(e.context)));
    const row = el("div", { class: `log-entry log-entry-${level}` },
      el("div", { class: "log-entry-head" },
        el("span", { class: `log-level log-level-${level}` }, level === "warn" ? "WARN" : "ERROR"),
        el("span", { class: "log-source" }, String(e.source || "app")),
        el("span", { class: "log-time" }, String(e.ts || "").replace("T", " ").replace(/\.\d+Z$/, "Z")),
      ),
      el("div", { class: "log-message" }, String(e.message || "")),
      details.length ? el("details", { class: "log-details" }, el("summary", {}, "Details"), ...details) : null,
    );
    return row;
  }

  function renderLogsModal() {
    const entries = visibleEntries();
    const errors = entries.filter((e) => normalizeLogLevel(e.level) === "error").length;
    const warns = entries.length - errors;
    const filterBtn = (id: "all" | "error" | "warn", label: string) => el("button", {
      class: `small-btn log-filter-btn${logs.levels === id ? " active" : ""}`, type: "button",
      onclick: () => { logs.levels = id; void refresh().then(() => render()); },
    }, label);
    const searchInput = el("input", {
      class: "log-search", type: "search", placeholder: "Filter text…", value: logs.query, "aria-label": "Filter logs",
    });
    searchInput.addEventListener("input", () => { logs.query = searchInput.value; renderList(); });
    const listHost = el("div", { class: "log-list" });
    function renderList() {
      const rows = visibleEntries();
      if (logs.loading && !rows.length) listHost.replaceChildren(el("div", { class: "form-hint log-empty" }, "Loading…"));
      else if (!rows.length) listHost.replaceChildren(el("div", { class: "form-hint log-empty" }, "No warnings or errors recorded."));
      else listHost.replaceChildren(...rows.map(renderLogRow));
    }
    renderList();
    const issue = logs.issue ? renderIssueDialog() : null;
    const content = issue || [
      el("div", { class: "log-toolbar" },
        el("div", { class: "log-filters" }, filterBtn("all", "All"), filterBtn("error", "Errors"), filterBtn("warn", "Warnings"), searchInput),
        el("div", { class: "log-stat" }, `${errors} error${errors === 1 ? "" : "s"} · ${warns} warning${warns === 1 ? "" : "s"}${logs.total > logs.entries.length ? ` · showing ${logs.entries.length} of ${logs.total}` : ""}`),
      ),
      el("div", { class: "form-hint log-retention" }, `Only warnings and errors are logged; entries older than ${LOG_RETENTION_DAYS} days are removed automatically.`),
      logs.error ? el("div", { class: "maint-result maint-result-error" }, logs.error) : null,
      listHost,
      el("div", { class: "log-dir-row" },
        el("span", { class: "form-hint log-dir", title: logs.dir }, `Log folder: ${logs.dir || "unavailable"}`),
        el("button", { class: "small-btn", type: "button", onclick: () => { void Promise.resolve(api.logsReveal?.()).then(() => render()); } }, "Reveal folder"),
      ),
      el("div", { class: "log-actions" },
        el("button", { class: "small-btn", type: "button", disabled: entries.length ? null : "", onclick: () => { void refresh().then(() => render()); } }, "Refresh"),
        el("button", { class: "small-btn", type: "button", disabled: entries.length ? null : "", onclick: () => copyText(entries.map(formatLogLine).join("\n"), "Logs copied") }, "Copy logs"),
        el("button", { class: "small-btn", type: "button", disabled: entries.length ? null : "", onclick: openIssueDialog }, "Create GitHub issue…"),
        el("button", { class: "small-btn", type: "button", disabled: logs.entries.length ? null : "", title: "Delete all logs", onclick: async () => {
          let r: any = null;
          try { r = await api.logsClear?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
          if (!r || !r.ok) { showToast(`Could not clear logs: ${(r && r.error) || "unavailable"}`); return; }
          showToast("Logs cleared");
          await refresh();
          render();
        } }, "Clear logs"),
      ),
    ];
    return el("div", { class: "card-modal-overlay logs-overlay", onmousedown: (ev: any) => { if (ev.target === ev.currentTarget) closeLogs(); } },
      el("div", { class: "logs-panel", role: "dialog", "aria-label": "Diagnostics logs" },
        el("div", { class: "logs-head" },
          el("div", { class: "logs-title-row" },
            el("span", { class: "mi", "aria-hidden": "true" }, "bug_report"),
            el("h2", { class: "logs-title" }, "Diagnostics logs"),
          ),
          el("button", { class: "small-btn logs-close", type: "button", "aria-label": "Close logs", onclick: closeLogs }, "Close"),
        ),
        el("div", { class: "logs-body" }, ...(Array.isArray(content) ? content : [content])),
      ),
    );
  }

  function renderOverlay() {
    if (typeof document === "undefined") return;
    if (!logs.open) {
      if (overlay) { overlay.remove(); overlay = null; }
      return;
    }
    const fresh = renderLogsModal();
    if (!overlay) {
      overlay = document.createElement("div");
      document.body.append(overlay);
    }
    overlay.replaceChildren(fresh);
  }

  return {
    install, logs, openLogs, closeLogs, refresh, issueDraft, openGitHubIssue,
    /** Re-render the open logs view (called from the render cycle). */
    renderOverlay,
  };
}
