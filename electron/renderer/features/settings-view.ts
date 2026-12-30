// Settings view shell: tabs, maintenance, About and composed settings panels.
import { renderRegionalSettingsCard } from "./settings-regional-card.js";
import { renderThemeSettingsPanel } from "./settings-theme-panel.js";
import { renderApplicationSettingsCard } from "./settings-application-card.js";
import { createSettingsUpdates } from "./settings-updates.js";
import { normalizeRegional, formatDateRegional } from "../number-format.js";
import { CREDITS_ENTRY } from "../credits-data.js";
import type { SettingsContext } from "./settings-types.js";

export function createSettingsFeature(ctx: SettingsContext) {
  const { el, state, api, showToast, render, brandSvg, isBundledDocs, workspaceReadonly, settingsTabs, creditsSelection, renderAiSettingsCard } = ctx;
  const updates = createSettingsUpdates(ctx);
  const { updateProgressBar, renderSettingsUpdateBanner, renderUpdateBlock } = updates;
  function renderSettingsView(): any {
  const docs = isBundledDocs();
  const ro = workspaceReadonly();
  const meta = state.meta;
  const tabs = settingsTabs(docs);
  if (!tabs.some(([id]) => id === state.settingsTab)) state.settingsTab = tabs[0]?.[0] ?? "about";
  const active = state.settingsTab;

  // ---- Maintenance: stats + optimize + search index --------------------------
  const statsHost = el("div", { class: "settings-stats" }, el("div", { class: "switch-empty" }, "Loading stats…"));
  api.workspaceStats?.().then((s: any) => {
    if (!s) return;
    const fmtBytes = (n: any) => {
      n = Number(n) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    };
    const rows = [
      ["Pages", String(s.pages)], ["Databases", String(s.databases)], ["Columns", String(s.columns)], ["Database pages", String(s.rows)],
      ["Assets", `${s.assets} (${fmtBytes(s.asset_bytes)})`], ["Attachments", `${s.attachments} (${fmtBytes(s.attachment_bytes)})`],
      ["Log segments", `${s.log_segments} (${fmtBytes(s.log_bytes)})`], ["Node id", String(s.node_id || "—")], ["Last ingest", String(s.last_ingest || "never")],
    ];
    statsHost.replaceChildren(...rows.map(([k, v]) => el("div", { class: "settings-stat-row" },
      el("span", { class: "settings-stat-k" }, k), el("span", { class: "settings-stat-v" }, v))));
  }).catch(() => { statsHost.replaceChildren(el("div", { class: "switch-empty" }, "Stats unavailable")); });

  const fmtBytes = (n: any) => {
    n = Number(n) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  };
  // Maintenance result panel: shows what ran and how much it helped.
  const maintenanceStatus = el("div", { class: "settings-maint-status" });
  const fmtDelta = (saved: number, before: number) => {
    if (!(before > 0) || !(saved > 0)) return "no change";
    const pct = Math.round((saved / before) * 1000) / 10;
    return `−${fmtBytes(saved)} (${pct}% smaller)`;
  };
  const statTile = (label: string, value: any, sub: any = null, tone = "") => el("div", { class: `maint-tile${tone ? " " + tone : ""}` },
    el("span", { class: "maint-tile-label" }, label),
    el("span", { class: "maint-tile-value" }, value),
    sub ? el("span", { class: "maint-tile-sub" }, sub) : null,
  );
  const showResult = (kind: string, res: any) => {
    let title, subtitle, tiles;
    if (kind === "optimize") {
      const saved = Number(res.saved_bytes) || 0;
      const before = Number(res.before_bytes) || 0;
      const pct = before > 0 ? Math.round((saved / before) * 1000) / 10 : 0;
      title = saved > 0 ? "Database optimized — index compacted" : "Database optimized — index already compact";
      subtitle = `Tidied the local search cache in ${res.elapsed_ms ?? 0} ms.`;
      tiles = [
        statTile("Size before", fmtBytes(before), null),
        statTile("Size after", fmtBytes(res.after_bytes), null),
        statTile("Saved", saved > 0 ? `−${fmtBytes(saved)}` : "0 B", saved > 0 ? `${pct}% smaller` : "nothing to reclaim", saved > 0 ? "good" : ""),
        statTile("Pages", `${res.pages_before ?? "—"} → ${res.pages_after ?? "—"}`, `${res.page_size ?? "—"} B/page`),
        statTile("Analyzed tables", String(res.analyzed_tables ?? 0), "query planner stats"),
        statTile("Time", `${res.elapsed_ms ?? 0} ms`, null),
      ];
    } else {
      title = "Search index rebuilt";
      subtitle = "Re-read every page and database into the search cache (search_docs).";
      tiles = [
        statTile("Entries indexed", String(res.indexed ?? 0), null, "good"),
        statTile("Pages", String(res.pages ?? 0), "incl. database pages"),
        statTile("Databases", String(res.databases ?? 0), null),
        statTile("Text indexed", res.text_chars != null ? `${Number(res.text_chars).toLocaleString()} chars` : "—", null),
        statTile("Time", `${res.elapsed_ms ?? 0} ms`, null),
      ];
    }
    maintenanceStatus.replaceChildren(el("div", { class: "maint-result" },
      el("div", { class: "maint-result-head" },
        el("span", { class: "maint-result-icon mi" }, kind === "optimize" ? "bolt" : "manage_search"),
        el("div", {},
          el("div", { class: "maint-result-title" }, title),
          el("div", { class: "maint-result-sub" }, subtitle),
        ),
      ),
      el("div", { class: "maint-tiles" }, ...tiles),
    ));
  };
  const showError = (msg: string) => maintenanceStatus.replaceChildren(el("div", { class: "maint-result maint-result-error" },
    el("span", { class: "mi" }, "error"), el("span", {}, msg)));
  const setBusy = (busy: boolean, label = "") => {
    optimizeBtn.disabled = busy;
    rebuildBtn.disabled = busy;
    if (busy) maintenanceStatus.replaceChildren(el("div", { class: "maint-progress" },
      el("span", { class: "maint-spinner" }), el("span", {}, label)));
  };
  const optimizeBtn = el("button", { class: "small-btn primary-btn settings-optimize-btn", onclick: async () => {
    if (optimizeBtn.disabled) return;
    setBusy(true, "Optimizing database (ANALYZE + VACUUM)…");
    const r = await api.request("optimize_database", {});
    setBusy(false);
    if (!r.ok) { showError(`Optimize failed: ${r.error}`); showToast(`Optimize failed: ${r.error}`); return; }
    const res = r.result || {};
    showResult("optimize", res);
    refreshHealth();
    const saved = Number(res.saved_bytes) || 0;
    showToast(saved > 0 ? `Database optimized — saved ${fmtBytes(saved)} in ${res.elapsed_ms ?? 0} ms` : `Database optimized in ${res.elapsed_ms ?? 0} ms`);
  } }, "Optimize database");
  const rebuildBtn = el("button", { class: "small-btn settings-rebuild-search-btn", onclick: async () => {
    if (rebuildBtn.disabled) return;
    setBusy(true, "Rebuilding search index…");
    const r = await api.request("rebuild_search_index", {});
    setBusy(false);
    if (!r.ok) { showError(`Rebuild failed: ${r.error}`); showToast(`Rebuild failed: ${r.error}`); return; }
    const res = r.result || {};
    showResult("search", res);
    showToast(`Search index rebuilt — ${res.indexed ?? 0} entries in ${res.elapsed_ms ?? 0} ms`);
  } }, "Rebuild search index");
  // ---- Database health indicator (score gauge + last optimized date) --------
  const healthHost = el("div", { class: "settings-health" }, el("div", { class: "switch-empty" }, "Checking database health…"));
  const refreshHealth = async () => {
    const r = await api.request("database_health", {});
    if (!r.ok) { healthHost.replaceChildren(el("div", { class: "switch-empty" }, `Health unavailable: ${r.error}`)); return; }
    const h = r.result || {};
    const score = Math.max(0, Math.min(100, Math.round(Number(h.score) || 0)));
    const level = ["good", "ok", "messy"].includes(h.level) ? h.level : "ok";
    const label = level === "good" ? "Optimized" : level === "ok" ? "Needs a tune-up" : "Messy";
    const levelText = level === "good" ? "The index is compact and fresh." : level === "ok" ? "The index works fine but could be optimized." : "The index is fragmented or stale — optimize it.";
    const region = normalizeRegional(state.meta.regional);
    const last = h.last_optimized_at
      ? formatDateRegional(h.last_optimized_at, region)
      : "Never optimized";
    const rel = h.days_since_optimize != null
      ? (h.days_since_optimize < 1 / 24 ? "just now"
        : h.days_since_optimize < 1 ? `${Math.round(h.days_since_optimize * 24)} h ago`
        : `${Math.round(h.days_since_optimize * 10) / 10} day${h.days_since_optimize >= 1.05 ? "s" : ""} ago`)
      : null;
    // Circular gauge: SVG ring, stroke-dasharray according to score.
    const r0 = 26, c = 2 * Math.PI * r0;
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 64 64");
    ring.setAttribute("class", `health-gauge-svg ${level}`);
    const mk = (tag: string, attrs: Record<string, any>) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    ring.append(
      mk("circle", { cx: 32, cy: 32, r: r0, class: "health-ring-track" }),
      mk("circle", { cx: 32, cy: 32, r: r0, class: "health-ring-fill", "stroke-dasharray": `${(score / 100) * c} ${c}`, transform: "rotate(-90 32 32)" }),
    );
    const issues = Array.isArray(h.issues) ? h.issues : [];
    healthHost.replaceChildren(
      el("div", { class: "health-head" },
        el("div", { class: "health-gauge" },
          ring,
          el("div", { class: "health-gauge-score" }, String(score)),
        ),
        el("div", { class: "health-text" },
          el("div", { class: "health-label" },
            el("span", { class: `health-level-badge ${level}` }, label),
            el("span", { class: "health-score-note" }, `score ${score}/100`),
          ),
          el("div", { class: "health-level-desc" }, levelText),
          el("div", { class: "health-last" },
            el("span", { class: "mi" }, "schedule"),
            "Last optimized: ", el("strong", {}, last), rel ? ` · ${rel}` : "",
          ),
        ),
      ),
      ...(issues.length ? [el("ul", { class: "health-issues" }, ...issues.map((t: any) => el("li", {}, String(t))))] : []),
      el("div", { class: "health-meta" },
        el("span", {}, `Index size: ${fmtBytes(h.size_bytes)}`),
        el("span", {}, `Free pages: ${h.free_pages ?? 0} (${Math.round((Number(h.free_ratio) || 0) * 100)}%)`),
        el("span", {}, `WAL: ${fmtBytes(h.wal_bytes)}`),
      ),
    );
  };
  refreshHealth();
  const maintenancePanel = docs ? [] : [
    el("section", { class: "welcome-card settings-health-card" },
      el("h2", { class: "welcome-h2" }, "Database health"),
      healthHost,
    ),
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "Maintenance"),
      el("p", { class: "welcome-p" }, "Speed up queries and search. Maintenance only touches the local derived index — your workspace files are unchanged."),
      el("div", { class: "settings-maint-actions" },
        optimizeBtn,
        rebuildBtn,
      ),
      el("div", { class: "form-hint" }, "Optimize database tidies the local search cache so searching stays fast. Rebuild search index rereads your pages and databases if search ever seems out of date; it also happens automatically when you reload the workspace."),
      maintenanceStatus,
    ),
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "Stats"),
      statsHost,
    ),
  ];

  // ---- About -----------------------------------------------------------------
  const aboutPanel = [
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "About"),
      el("p", { class: "welcome-p" }, `Baseless ${meta.appVersion || ""} — a private, local-first home for your notes and databases. Everything is saved in a folder you choose.`),
      renderUpdateBlock(),
      el("div", { class: "welcome-actions" },
        el("button", { class: "small-btn credits-entry-btn", onclick: () => { state.selection = creditsSelection(); render(); } }, CREDITS_ENTRY.label)),
    ),
  ];

  const panel =
    active === "regional" ? [renderRegionalSettingsCard(ctx)]
    : active === "themes" ? renderThemeSettingsPanel(ctx)
    : active === "application" ? renderApplicationSettingsCard(ctx)
    : active === "ai" ? [renderAiSettingsCard()]
    : active === "maintenance" ? maintenancePanel
    : aboutPanel;

  return el("main", { class: "main" },
    el("div", { class: "page-container narrow" },
      el("div", { class: "welcome" },
        el("div", { class: "welcome-head" },
          el("div", { class: "welcome-logo" }, brandSvg()),
          el("div", {},
            el("h1", { class: "welcome-title" }, "Settings"),
            el("p", { class: "welcome-sub" }, docs ? "Bundled read-only documentation workspace." : "Workspace and application preferences."),
          ),
        ),
        active !== "about" ? renderSettingsUpdateBanner() : null,
        el("div", { class: "settings-tabs", role: "tablist", "aria-label": "Settings sections" },
          ...tabs.map(([id, label]) => el("button", {
            class: `settings-tab${active === id ? " active" : ""}`, type: "button", role: "tab",
            "aria-selected": active === id ? "true" : "false",
            onclick: () => { state.settingsTab = id; render(); },
          }, label)),
        ),
        el("div", { class: "settings-panel", role: "tabpanel" }, ...panel),
      ),
    ),
  );
}
  return {
    renderSettingsView,
    checkForUpdatesNow: updates.checkForUpdatesNow,
    applyUpdateProgress: updates.applyUpdateProgress,
  };
}