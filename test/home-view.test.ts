import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { renderHomeView } from "../electron/renderer/features/home-view.js";

type FakeNode = { tag?: string; attrs: Record<string, any>; children: any[] };
function fakeEl(tag: string, attrs: Record<string, any> = {}, ...children: any[]): FakeNode {
  return { tag, attrs: attrs || {}, children: children.flat(Infinity).filter((c) => c != null) };
}
function allNodes(root: FakeNode): FakeNode[] {
  const out: FakeNode[] = [root];
  for (const child of root.children || []) {
    if (child && typeof child === "object" && "attrs" in child) out.push(...allNodes(child as FakeNode));
  }
  return out;
}

test("home view renders the overview with injected callbacks", () => {
  const created: string[] = [];
  const state = {
    root: "/workspace",
    meta: { name: "Test ws", home: { show_pinned: false, show_recent: true, show_dates: false, show_insights: false } },
    homeActivity: [{ kind: "page", id: "DOC-1", ts: Date.now(), action: "opened" }],
    home: {
      library: [{ kind: "page", id: "DOC-1", title: "Hello page", icon: "📄", updated_at: new Date().toISOString() }],
      tables: [], stats: null, subtypes: {}, loadedAt: 1, loading: false, error: "",
    },
    workspaceTab: "workspaces",
  };
  const root = renderHomeView({
    el: fakeEl as any,
    renderIconEl: () => null,
    state,
    workspaceReadonly: () => false,
    createElement: async (kind: string) => { created.push(kind); },
    openFuzzyFinder: () => {},
    loadHome: async () => {},
    openWorkspaceView: () => {},
    toggleHomePinEntry: async () => {},
    openElement: async () => {},
  } as any);
  assert.equal(root.tag, "main");
  assert.match(root.attrs.class, /home-page/);
  const nodes = allNodes(root);
  const hasClass = (name: string) => nodes.some((n) => String(n.attrs?.class || "").split(/\s+/).includes(name));
  assert.ok(hasClass("home-hero"), "hero rendered");
  assert.ok(hasClass("home-recent"), "recent section rendered");
  assert.ok(hasClass("home-recent-card"), "recent project card rendered");
  assert.ok(nodes.some((n) => n.children.includes("Hello page")), "recent item title rendered");
  const newPage = nodes.find((n) => n.tag === "button" && n.children.includes("＋ New page"));
  assert.ok(newPage, "new page action exists");
  newPage.attrs.onclick();
  assert.deepEqual(created, ["page"]);
});

test("app.js delegates the home overview to the extracted feature module", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  assert.match(app, /from "\.\/features\/home-view\.js"/);
  assert.doesNotMatch(app, /function renderHomeView\(/);
});
