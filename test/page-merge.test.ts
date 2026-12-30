import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { mergePageModels, resolvePageMerge } from "../electron/renderer/page-merge-model.js";
import { readRendererSource } from "./renderer-source.ts";

const b = (type: string, text: string, extra: Record<string, any> = {}) => ({ type, text, ...extra });

test("page merge combines disjoint block edits and inserts at block level", () => {
  const base = { title: "Doc", blocks: [b("paragraph", "one"), b("paragraph", "two"), b("paragraph", "three")] };
  const local = { title: "Doc", blocks: [b("paragraph", "one"), b("paragraph", "TWO local"), b("paragraph", "three")] };
  const remote = { title: "Doc", blocks: [b("paragraph", "one"), b("paragraph", "two"), b("paragraph", "three"), b("paragraph", "four remote")] };
  const merged = mergePageModels({ base, local, remote });
  assert.equal(merged.clean, true, JSON.stringify(merged));
  assert.equal(merged.titleConflict, null);
  const resolved = resolvePageMerge(merged);
  assert.deepEqual(resolved!.blocks.map((x: any) => x.text), ["one", "TWO local", "three", "four remote"]);
  assert.equal(resolved!.title, "Doc");

  const inserted = { ...base, blocks: [b("h2", "Inserted"), ...base.blocks] };
  const m2 = mergePageModels({ base, local: inserted, remote: { ...base, blocks: [...base.blocks, b("paragraph", "tail")] } });
  assert.equal(m2.clean, true, JSON.stringify(m2));
  assert.deepEqual(resolvePageMerge(m2)!.blocks.map((x: any) => x.text), ["Inserted", "one", "two", "three", "tail"]);
});

test("page merge reports conflicting block edits and resolves local, remote or both", () => {
  const base = { title: "Doc", blocks: [b("paragraph", "shared")] };
  const local = { title: "Doc", blocks: [b("paragraph", "local edit")] };
  const remote = { title: "Doc", blocks: [b("paragraph", "remote edit")] };
  const merged = mergePageModels({ base, local, remote });
  assert.equal(merged.clean, false);
  assert.equal(merged.conflicts.length, 1);
  const c = merged.conflicts[0]!;
  assert.deepEqual(c.localBlocks.map((x: any) => x.text), ["local edit"]);
  assert.deepEqual(c.remoteBlocks.map((x: any) => x.text), ["remote edit"]);
  assert.equal(resolvePageMerge(merged), null, "unresolved conflicts cannot be applied");
  assert.deepEqual(resolvePageMerge(merged, { choices: { [c.id]: "local" } })!.blocks.map((x: any) => x.text), ["local edit"]);
  assert.deepEqual(resolvePageMerge(merged, { choices: { [c.id]: "remote" } })!.blocks.map((x: any) => x.text), ["remote edit"]);
  assert.deepEqual(resolvePageMerge(merged, { choices: { [c.id]: "both" } })!.blocks.map((x: any) => x.text), ["local edit", "remote edit"]);
});

test("page merge merges titles and reports conflicting titles", () => {
  const base = { title: "Title", blocks: [b("paragraph", "x")] };
  const localTitle = { title: "Local title", blocks: [b("paragraph", "x")] };
  const remote = { title: "Title", blocks: [b("paragraph", "x edited")] };
  const m1 = mergePageModels({ base, local: localTitle, remote });
  assert.equal(m1.titleConflict, null);
  assert.equal(resolvePageMerge(m1)!.title, "Local title");

  const remoteTitle = { title: "Remote title", blocks: [b("paragraph", "x")] };
  const m2 = mergePageModels({ base, local: localTitle, remote: remoteTitle });
  assert.ok(m2.titleConflict);
  assert.equal(resolvePageMerge(m2), null);
  assert.equal(resolvePageMerge(m2, { titleChoice: "local" })!.title, "Local title");
  assert.equal(resolvePageMerge(m2, { titleChoice: "remote" })!.title, "Remote title");
});

test("page merge strips runtime __uid keys before comparing/saving blocks", () => {
  const base = { title: "Doc", blocks: [{ type: "paragraph", text: "a", __uid: 1 }] };
  const local = { title: "Doc", blocks: [{ type: "paragraph", text: "a local", __uid: 1 }] };
  const remote = { title: "Doc", blocks: [{ type: "paragraph", text: "a", __uid: 1 }] };
  const res = resolvePageMerge(mergePageModels({ base, local, remote }))!;
  assert.deepEqual(res.blocks, [{ type: "paragraph", text: "a local" }]);
});

test("conflict and merge UI is wired in renderer, guide and ADR", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0118-concurrent-window-editing-safety.md", import.meta.url), "utf8");
  const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  assert.match(app, /base_hash/);
  assert.match(app, /function handlePageConflict\(/);
  assert.match(app, /function openPageConflictDialog\(/);
  assert.match(app, /Reload from disk/);
  assert.match(app, /Save as conflict copy/);
  assert.match(app, /Overwrite with my version/);
  assert.match(app, /function openPageMergeDialog\(/);
  assert.match(app, /page-conflict-overlay/);
  assert.match(app, /page-merge-dialog/);
  assert.match(css, /\.page-conflict-overlay/);
  assert.match(css, /\.page-merge-dialog/);
  assert.match(guide, /conflict copy/i);
  assert.match(adr, /base_hash/);
  assert.match(adr, /merge/i);
  assert.match(index, /0118-concurrent-window-editing-safety\.md/);
});
