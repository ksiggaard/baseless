import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  normalizeHomeConfig, homePinKey, isPinnedToHome, toggleHomePin,
  buildHomeModel, homePageSubtype, homeRelativeTime,
} from "../electron/renderer/home-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const homeView = readFileSync(new URL("../electron/renderer/features/home-view.ts", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0121-workspace-home.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("home config normalizes, pins/unpins entries and formats relative time", () => {
  const def = normalizeHomeConfig(null);
  assert.deepEqual(def, { enabled: false, show_recent: true, show_dates: true, show_insights: true, show_pinned: true, pinned: [] });
  let cfg = normalizeHomeConfig({ enabled: true, show_dates: false, pinned: [{ kind: "page", id: "P1" }, { kind: "row", id: "R1", table_id: "T1" }, { kind: "bad", id: "X" }, { kind: "page", id: "P1" }] });
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.show_dates, false);
  assert.equal(cfg.pinned.length, 2);
  assert.equal(homePinKey({ kind: "row", id: "R1", table_id: "T1" }), "row:T1:R1");
  assert.equal(isPinnedToHome(cfg, { kind: "page", id: "P1" }), true);
  assert.equal(isPinnedToHome(cfg, { kind: "page", id: "P2" }), false);
  cfg = toggleHomePin(cfg, { kind: "page", id: "P2" });
  assert.equal(isPinnedToHome(cfg, { kind: "page", id: "P2" }), true);
  cfg = toggleHomePin(cfg, { kind: "page", id: "P1" });
  assert.equal(isPinnedToHome(cfg, { kind: "page", id: "P1" }), false);
  const now = Date.UTC(2026, 11, 29, 12, 0, 0);
  assert.equal(homeRelativeTime(now - 10_000, now), "just now");
  assert.equal(homeRelativeTime(now - 5 * 60_000, now), "5 min ago");
  assert.equal(homeRelativeTime(now - 2 * 3600_000, now), "2 h ago");
  assert.equal(homeRelativeTime(now - 3 * 86400_000, now), "3 d ago");
  assert.equal(homePageSubtype({ properties: { page_type: "slides" }, blocks: [] }), "slides");
  assert.equal(homePageSubtype({ properties: {}, blocks: [{ type: "drawing", text: "x" }] }), "drawing");
  assert.equal(homePageSubtype({ properties: {}, blocks: [{ type: "paragraph", text: "hi" }] }), "page");
});

test("home model builds recent items, upcoming dates, pinned rows and insights", () => {
  const nowMs = Date.UTC(2026, 11, 29, 12, 0, 0);
  const elements = [
    { kind: "page", id: "P1", title: "Roadmap", icon: "material:description", updated_at: "2026-12-29T11:58:00Z" },
    { kind: "page", id: "P2", title: "Deck", updated_at: "2026-12-20T10:00:00Z" },
    { kind: "page", id: "P3", title: "Sketch", updated_at: "2026-12-28T10:00:00Z" },
    { kind: "database", id: "T1", title: "Tasks", updated_at: null },
    { kind: "database", id: "T2", title: "Empty", updated_at: null },
  ];
  const defs = [
    { id: "c1", key: "title", label: "Name", field_type: "scalar" },
    { id: "c2", key: "due", label: "Due", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
    { id: "c3", key: "window", label: "Window", field_type: "scalar", config: { prop_type: "date", date: { format: "range" } } },
  ];
  const tables = [{ id: "T1", name: "Tasks", defs, rows: [
    { id: "R1", page: "P10", Name: "Today task", Due: "2026-12-29" },
    { id: "R2", page: "P11", Name: "Soon task", Due: "2027-01-02" },
    { id: "R3", page: "P12", Name: "Far task", Due: "2027-02-10" },
    { id: "R4", page: "P13", Name: "Old task", Due: "2026-12-01", Window: "2026-12-28/2026-12-31" },
  ] }];
  const activity = [
    { kind: "database", id: "T1", ts: nowMs - 10 * 60_000 },
    { kind: "page", id: "P2", ts: nowMs - 2 * 86400_000 },
  ];
  const subtypes = { P1: "page", P2: "slides", P3: "drawing" };
  const model = buildHomeModel({
    elements, tables, stats: { pages: 3, databases: 2, rows: 4, columns: 3, assets: 2, asset_bytes: 1000, attachments: 1, attachment_bytes: 500, log_bytes: 50 },
    activity, subtypes,
    pinned: [{ kind: "page", id: "P1" }, { kind: "row", id: "R2", table_id: "T1" }, { kind: "page", id: "MISSING" }],
    today: "2026-12-29", now: nowMs,
  });
  // Recent includes opened/edited items sorted by latest time, with subtypes/reasons.
  assert.equal(model.recent[0].id, "P1");
  assert.equal(model.recent[0].reason, "edited");
  assert.equal(model.recent[0].typeLabel, "Page");
  const recentIds = model.recent.map((x: any) => x.id);
  assert.ok(recentIds.includes("T1") && recentIds.includes("P2") && recentIds.includes("P3"));
  assert.ok(!recentIds.includes("T2"), "database with no timestamp/activity is omitted");
  assert.equal(model.recent.find((x: any) => x.id === "P2").typeLabel, "Slides");
  assert.equal(model.recent.find((x: any) => x.id === "P3").typeLabel, "Drawing");
  // Pinned resolves pages and database rows with live titles.
  assert.equal(model.pinned.length, 2);
  assert.equal(model.pinned[0].title, "Roadmap");
  assert.equal(model.pinned[1].title, "Soon task");
  assert.equal(model.pinned[1].kind, "row");
  assert.equal(model.pinned[1].containerTitle, "Tasks");
  assert.deepEqual(model.pinned[1].target, { kind: "page", id: "P11" });
  // Dates: today, soon, and an ongoing range clipped to today; far/old excluded.
  const dateTitles = model.upcoming.map((x: any) => x.title);
  assert.ok(dateTitles.includes("Today task"), `${dateTitles}`);
  assert.ok(dateTitles.includes("Soon task"), `${dateTitles}`);
  assert.ok(dateTitles.includes("Old task"), "range covering today is included");
  assert.ok(!dateTitles.includes("Far task"), "far future excluded");
  assert.ok(model.upcoming.some((x: any) => x.title === "Today task" && x.dateLabel === "Today"));
  assert.ok(model.upcoming.some((x: any) => x.title === "Soon task" && /In \d+ days/.test(x.dateLabel)));
  // Insights cover workspace size and media.
  assert.deepEqual(model.insights, {
    pages: 3, databases: 2, rows: 4, columns: 3,
    drawings: 1, slides: 1, mediaFiles: 3, mediaBytes: 1500,
  });
});

test("Workspace Home UI, sidebar, pin actions, context menus, guide and ADR are wired", () => {
  assert.match(app, /from "\.\/home-model\.js"/);
  assert.match(app, /from "\.\/features\/home-view\.js"/);
  assert.match(app, /function openHome\(/);
  assert.match(app, /function loadHome\(/);
  assert.match(homeView, /export function renderHomeView\(/);
  assert.match(app, /workspace_set_home/);
  assert.match(app, /function updateHomeConfig\(/);
  assert.match(app, /function recordHomeActivity\(/);
  assert.match(app, /function homeConfig\(/);
  assert.match(app, /function toggleHomePinEntry\(/);
  assert.match(app + databaseRowMenus, /"Pin to Home"|Pin to Home/);
  assert.match(app + databaseRowMenus, /"Unpin from Home"|Unpin from Home/);
  assert.match(app, /home-btn|openHome\(/);
  assert.match(app, /"Home"/);
  assert.match(app, /home-sidebar-row|sidebar-home|openHome/);
  assert.match(app + pageEditor, /renderHomeView\(\{/);
  assert.match(homeView, /home-recent/);
  assert.match(homeView, /home-upcoming/);
  assert.match(homeView, /home-insights/);
  assert.match(homeView, /home-pinned/);
  assert.match(homeView, /Good (?:morning|afternoon|evening)|Welcome/);
  assert.match(css, /\.home-(?:hero|grid|card|recent|upcoming|insights|pinned)/);
  assert.match(guide, /Home/i);
  assert.match(guide, /pin/i);
  assert.match(guide, /upcoming|dates/i);
  assert.match(adr, /workspace\.json/);
  assert.match(adr, /pin/i);
  assert.match(index, /0121-workspace-home\.md/);
});
