import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { renderCreditsView } from "../electron/renderer/features/credits-view.js";
import { CREDITS_SECTIONS, CREDITS_ENTRY } from "../electron/renderer/credits-data.js";

type FakeNode = { tag?: string; attrs: Record<string, any>; children: any[]; text?: string };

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

test("credits view renders catalog sections, opens links and goes back", () => {
  const opened: string[] = [];
  let backs = 0;
  const root = renderCreditsView({
    el: fakeEl as any,
    brandSvg: () => ({ tag: "span", attrs: { class: "brand-mark" }, children: [] }),
    openExternal: (url: string) => opened.push(url),
    onBack: () => { backs += 1; },
  });
  assert.equal(root.tag, "main");
  assert.equal(root.attrs.class, "main");
  const nodes = allNodes(root);
  const title = nodes.find((n) => n.attrs?.class === "welcome-title");
  assert.deepEqual(title?.children, [CREDITS_ENTRY.label]);
  assert.equal(nodes.filter((n) => n.attrs?.class === "welcome-card").length, CREDITS_SECTIONS.length);
  assert.equal(nodes.filter((n) => n.attrs?.class === "credits-item").length, CREDITS_SECTIONS.reduce((n, s) => n + s.items.length, 0));

  const firstUrl = CREDITS_SECTIONS[0]!.items[0]!.url;
  const link = nodes.find((n) => n.attrs?.class === "credits-item-link");
  assert.ok(link, "first credit link exists");
  assert.equal(link.attrs.title, firstUrl);
  link.attrs.onmousedown({ preventDefault() {}, stopPropagation() {} });
  assert.deepEqual(opened, [firstUrl]);

  const back = nodes.find((n) => n.attrs?.class === "welcome-btn");
  assert.ok(back, "back button exists");
  back.attrs.onclick();
  assert.equal(backs, 1);
});

test("app.js delegates the credits view to the extracted feature module", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
  assert.match(app, /from "\.\/features\/credits-view\.js"/);
  assert.doesNotMatch(app, /function renderCreditsView\(/);
  assert.match(pageEditor, /renderCreditsView\(\{\s*el,\s*brandSvg,/);
});
