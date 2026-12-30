// Workspace Home overview view: renders the read-only Home page from the
// home model and injected app-shell callbacks. No hidden globals.
import { buildHomeModel, normalizeHomeConfig, HOME_DATE_PAST_DAYS, HOME_DATE_FUTURE_DAYS } from "../home-model.js";
import { todayIso } from "../calendar-model.js";
import { formatDateRegional } from "../number-format.js";
import { displayWorkspaceName } from "../workspace-ui.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface HomeViewState {
  root?: string;
  meta: {
    name?: string;
    regional?: unknown;
    home?: unknown;
    [key: string]: unknown;
  };
  homeActivity?: Array<Record<string, unknown>>;
  home?: {
    library?: Array<Record<string, unknown>>;
    stats?: unknown;
    tables?: Array<Record<string, unknown>>;
    subtypes?: Record<string, unknown>;
    loading?: boolean;
    error?: string;
    loadedAt?: number;
  };
  workspaceTab?: string;
}

export interface HomeViewContext {
  el: ElBuilder;
  renderIconEl: IconRenderer;
  state: HomeViewState;
  workspaceReadonly: () => boolean;
  createElement: (kind: string, opts?: Record<string, unknown>) => Promise<unknown>;
  openFuzzyFinder: (opts?: Record<string, unknown>) => void;
  loadHome: (opts?: { silent?: boolean }) => Promise<unknown>;
  openWorkspaceView: () => void;
  toggleHomePinEntry: (entry: Record<string, unknown>) => Promise<unknown>;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
}

interface HomeItem {
  kind?: string;
  id?: string;
  table_id?: string;
  title?: string;
  typeLabel?: string;
  icon?: unknown;
  icon_image?: unknown;
  icon_color?: unknown;
  target?: { kind?: string; id?: string };
  reason?: string;
  relative?: string;
  containerTitle?: string;
  page?: string;
  sourceTableId?: string;
  tableName?: string;
  dateLabel?: string;
  time?: string;
  fieldLabel?: string;
  recurring?: boolean;
  isRange?: boolean;
  diff?: number;
  [key: string]: unknown;
}

/** Dynamic Workspace Home overview (not directly editable). */
export function renderHomeView(ctx: HomeViewContext): any {
  const { el, renderIconEl, state, workspaceReadonly, createElement, openFuzzyFinder, loadHome, openWorkspaceView, toggleHomePinEntry, openElement } = ctx;
  const homeItemIcon = (item: HomeItem, extraClass = "") => {
    return renderIconEl(item.icon, item.icon_image, { className: `home-item-icon ${extraClass}`.trim(), color: item.icon_color })
      || el("span", { class: `home-item-icon mi ${extraClass}`.trim(), "aria-hidden": "true" }, item.kind === "database" ? "table_chart" : item.typeLabel === "Slides" ? "presentation" : item.typeLabel === "Drawing" ? "brush" : "description");
  };
  const homeFormatBytes = (n: unknown) => {
    let v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / (1024 * 1024)).toFixed(1)} MB`;
  };
  const openHomeTarget = (target: { kind?: string; id?: string } | undefined) => {
    if (!target || !target.kind || !target.id) return;
    if (target.kind === "database") { void openElement("database", target.id); return; }
    void openElement("page", target.id);
  };
  const cfg = normalizeHomeConfig(state.meta && state.meta.home);
  const wsName = displayWorkspaceName(state.meta, state.root || "");
  const data = state.home || {};
  const model = buildHomeModel({
    elements: data.library || [],
    stats: data.stats || null,
    tables: data.tables || [],
    activity: state.homeActivity || [],
    pinned: cfg.pinned,
    subtypes: data.subtypes || {},
    today: todayIso(),
    now: Date.now(),
    datePastDays: HOME_DATE_PAST_DAYS,
    dateFutureDays: HOME_DATE_FUTURE_DAYS,
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const todayText = formatDateRegional(todayIso(), state.meta.regional);
  const openSettings = () => { state.workspaceTab = "current"; openWorkspaceView(); };

  const hero = el("section", { class: "home-hero" },
    el("div", { class: "home-hero-copy" },
      el("div", { class: "home-hero-date" }, todayText || "Workspace overview"),
      el("h1", { class: "home-title" }, `${greeting}`),
      el("p", { class: "home-sub" }, `Welcome to ${wsName}. A live overview of what you're working on and what's coming up.`),
    ),
    el("div", { class: "home-hero-actions" },
      el("button", { class: "small-btn primary", type: "button", disabled: workspaceReadonly() ? "" : null, onclick: () => { if (!workspaceReadonly()) void createElement("page"); } }, "＋ New page"),
      el("button", { class: "small-btn", type: "button", disabled: workspaceReadonly() ? "" : null, onclick: () => { if (!workspaceReadonly()) void createElement("database"); } }, "＋ New database"),
      el("button", { class: "small-btn", type: "button", onclick: () => openFuzzyFinder() }, "Search"),
      el("button", { class: "small-btn", type: "button", title: "Refresh Home", onclick: () => void loadHome({ silent: true }) }, "Refresh"),
      el("button", { class: "small-btn", type: "button", title: "Configure Home in Workspace settings", onclick: openSettings }, "Home settings"),
    ),
  );

  const head = (title: string, hint: string | null, icon: string) => el("div", { class: "home-section-head" },
    el("div", { class: "home-section-title-wrap" },
      el("span", { class: "mi home-section-icon", "aria-hidden": "true" }, icon),
      el("h2", { class: "home-section-title" }, title),
      hint ? el("span", { class: "home-section-hint" }, hint) : null,
    ),
  );

  const sections: any[] = [];
  if (cfg.show_pinned) {
    const pinned = (model.pinned || []) as HomeItem[];
    const pinnedCards = pinned.map((item) => el("div", { class: "home-card home-pin-card" },
      el("button", {
        class: "home-card-open", type: "button", title: item.kind === "row" ? `Open ${item.title} (${item.containerTitle || "database"})` : `Open ${item.title}`,
        onclick: () => openHomeTarget(item.target),
      },
        homeItemIcon(item),
        el("span", { class: "home-card-main" },
          el("span", { class: "home-card-title" }, item.title || "Untitled"),
          el("span", { class: "home-card-meta" }, item.kind === "row" ? `Database row · ${item.containerTitle || "Database"}` : item.typeLabel),
        ),
      ),
      el("button", {
        class: "home-card-action home-pin-unpin mi", type: "button", title: "Unpin from Home", "aria-label": `Unpin ${item.title} from Home`,
        onclick: (e: { preventDefault(): void; stopPropagation(): void }) => {
          e.preventDefault();
          e.stopPropagation();
          if (item.kind === "row") void toggleHomePinEntry({ kind: "row", id: item.id, table_id: item.table_id });
          else void toggleHomePinEntry({ kind: item.kind, id: item.id });
        },
      }, "close"),
    ));
    sections.push(el("section", { class: "home-section home-pinned" },
      head("Pinned", pinned.length ? `${pinned.length} item${pinned.length === 1 ? "" : "s"}` : null, "pin"),
      pinned.length
        ? el("div", { class: "home-card-grid" }, ...pinnedCards)
        : el("div", { class: "home-empty" }, "Right-click a page or database row and choose Pin to Home to keep it here."),
    ));
  }

  if (cfg.show_recent) {
    const recent = (model.recent || []) as HomeItem[];
    sections.push(el("section", { class: "home-section home-recent" },
      head("Recent", "Opened or edited", "history"),
      recent.length
        ? el("div", { class: "home-card-grid" }, ...recent.map((item) => el("button", {
            class: "home-card home-recent-card", type: "button", title: `Open ${item.title}`,
            onclick: () => void openElement(String(item.kind), String(item.id)),
          },
            homeItemIcon(item),
            el("span", { class: "home-card-main" },
              el("span", { class: "home-card-title" }, item.title || "Untitled"),
              el("span", { class: "home-card-meta" }, `${item.typeLabel} · ${item.reason === "edited" ? "Edited" : "Opened"} ${item.relative || ""}`.trim()),
            ),
          )))
        : el("div", { class: "home-empty" }, "Open or edit a page or database and it will show up here."),
    ));
  }

  if (cfg.show_dates) {
    const upcoming = (model.upcoming || []) as HomeItem[];
    sections.push(el("section", { class: "home-section home-upcoming" },
      head("Upcoming dates", "Today, recently and soon", "event"),
      upcoming.length
        ? el("div", { class: "home-upcoming-list" }, ...upcoming.map((item) => el("button", {
            class: `home-upcoming-item${item.diff === 0 ? " is-today" : ""}${Number(item.diff) < 0 ? " is-past" : ""}`, type: "button",
            title: item.page ? `Open ${item.title}` : `${item.title} · ${item.tableName}`,
            onclick: () => {
              if (item.page) void openElement("page", String(item.page));
              else if (item.sourceTableId) void openElement("database", String(item.sourceTableId));
            },
          },
            el("span", { class: "home-date-badge" },
              el("span", { class: "home-date-label" }, item.dateLabel),
              item.time ? el("span", { class: "home-date-time" }, item.time) : null,
            ),
            el("span", { class: "home-upcoming-main" },
              el("span", { class: "home-upcoming-title" }, item.title || "Untitled"),
              el("span", { class: "home-upcoming-meta" }, `${item.tableName} · ${item.fieldLabel || "Date"}${item.recurring ? " · Repeating" : ""}${item.isRange ? " · Range" : ""}`),
            ),
            item.recurring ? el("span", { class: "mi home-upcoming-recurring", title: "Repeating", "aria-hidden": "true" }, "repeat") : null,
          )))
        : el("div", { class: "home-empty" }, "No database dates today, recently or in the next two weeks."),
    ));
  }

  if (cfg.show_insights) {
    const ins = (model.insights || {}) as Record<string, any>;
    const tile = (label: string, value: unknown, sub = "", icon = "") => el("div", { class: "home-insight-card" },
      icon ? el("span", { class: "mi home-insight-icon", "aria-hidden": "true" }, icon) : null,
      el("span", { class: "home-insight-value" }, String(value)),
      el("span", { class: "home-insight-label" }, label),
      sub ? el("span", { class: "home-insight-sub" }, sub) : null,
    );
    sections.push(el("section", { class: "home-section home-insights" },
      head("Workspace at a glance", "Size and content", "insights"),
      el("div", { class: "home-insights-grid" },
        tile("Pages", ins.pages ?? 0, "documents & notes", "description"),
        tile("Databases", ins.databases ?? 0, `${ins.columns ?? 0} columns`, "table_chart"),
        tile("Database pages", ins.rows ?? 0, "rows across databases", "list"),
        tile("Drawings", ins.drawings ?? 0, "standalone drawings", "brush"),
        tile("Slides", ins.slides ?? 0, "presentations", "presentation"),
        tile("Stored media", homeFormatBytes(ins.mediaBytes ?? 0), `${ins.mediaFiles ?? 0} file${(ins.mediaFiles ?? 0) === 1 ? "" : "s"}`, "perm_media"),
      ),
    ));
  }

  const body = data.loading && !data.loadedAt
    ? el("div", { class: "home-state" }, el("span", { class: "git-spinner", "aria-hidden": "true" }), "Loading Home…")
    : data.error
      ? el("div", { class: "home-state home-error", role: "alert" },
          el("span", {}, data.error),
          el("button", { class: "small-btn", type: "button", onclick: () => void loadHome() }, "Try again"),
        )
      : (sections.length
          ? el("div", { class: "home-grid" }, ...sections)
          : el("div", { class: "home-empty" }, "All Home sections are turned off. Turn them on in Workspace settings → This workspace."));

  return el("main", { class: "main home-page" },
    el("div", { class: "page-container home-container" },
      hero,
      body,
    ),
  );
}
