import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDevWorkspace } from "../scripts/build-dev-workspace.mjs";
import { SLIDE_LAYOUT_INFO } from "../electron/renderer/slides-model.js";
import { PROPERTY_TYPES } from "../electron/renderer/properties-model.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const committed = join(repoRoot, "dev-workspace");

// Runtime state the app writes when it opens/uses the workspace is not part
// of the committed showcase: `.baseless/` (local metadata, chats), `local/`
// (disposable index) and the `last_client` version stamped into workspace.json.
const RUNTIME_DIRS = new Set([".baseless", "local"]);

function walk(dir: string, base = dir, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (p === dir ? RUNTIME_DIRS.has(name) : RUNTIME_DIRS.has(relative(base, p).split("/")[0]!)) continue;
      walk(p, base, out);
    } else out.push(relative(base, p));
  }
  return out.sort();
}

function normalized(rel: string, bytes: Buffer): Buffer {
  if (rel !== "workspace.json") return bytes;
  const meta = JSON.parse(bytes.toString("utf8"));
  delete meta.last_client;
  return Buffer.from(JSON.stringify(meta, null, 2) + "\n");
}

function readTree(root: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  for (const rel of walk(root)) out.set(rel, normalized(rel, readFileSync(join(root, rel))));
  return out;
}

test("dev-workspace matches the generator byte-for-byte (no hand edits, no drift)", () => {
  const tmp = mkdtempSync(join(tmpdir(), "baseless-dev-ws-"));
  try {
    buildDevWorkspace(tmp);
    const want = readTree(tmp);
    const have = readTree(committed);
    assert.deepEqual([...have.keys()], [...want.keys()], "file list differs — run `npm run build:dev-workspace`");
    for (const [rel, bytes] of want) {
      assert.ok(bytes.equals(have.get(rel)!), `${rel} differs from the generator — run \`npm run build:dev-workspace\``);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("dev-workspace meta is the Baseless Dev workspace", () => {
  const meta = JSON.parse(readFileSync(join(committed, "workspace.json"), "utf8"));
  assert.equal(meta.name, "Baseless Dev");
  assert.equal(meta.readonly, false);
  assert.deepEqual(meta.sections.map((s: any) => s.name), ["Start here", "Features", "Databases", "Slides & quizzes", "Drawings & media"]);
  assert.ok(meta.home?.pinned?.some((p: any) => p.id === "DOC-DEV-OVERVIEW"), "pins the overview page on Home");
});

test("the showcase covers every block type, property type, view layout, quiz type and slide layout", () => {
  const docs = walk(join(committed, "docs")).filter((f) => f.endsWith(".md"));
  const bodies = docs.map((f) => readFileSync(join(committed, "docs", f), "utf8")).join("\n");
  const seed = readFileSync(join(committed, "log", "0001-dev.ndjson"), "utf8");
  const ops = seed.trim().split("\n").slice(1).map((l) => JSON.parse(l));

  // Block types from core/src/blocks.rs that have a markdown representation.
  for (const needle of [
    "\n# ", "\n## ", "\n### ", "\n#### ", "\n- ", "\n1. ", "- [x] ", "- [ ] ", "\n> ",
    "```spoiler", "```js", "```ts linenos", "```mermaid preview", "```math", "```graph",
    "\n---\n", "\n+++\n", "![", "[audio](assets/", "[video](assets/", "[link:card]", "[link:url]",
    "[link:title]", "[link:embed]", "[[DOC-DEV-", "```table", "```chart", "```inline-database",
    "```baseless-drawing", "::: columns", "::: column",
  ]) {
    assert.ok(bodies.includes(needle), `showcase is missing a block of kind ${JSON.stringify(needle)}`);
  }

  // Property types declared by the renderer model.
  const columnConfigs = ops.filter((o) => o.entity_type === "column" && o.fields?.config?.prop_type).map((o) => o.fields.config.prop_type);
  for (const t of PROPERTY_TYPES) {
    assert.ok(columnConfigs.includes(t.id), `showcase databases lack a ${t.id} property`);
  }

  // View layouts.
  const viewLayouts = ops.filter((o) => o.entity_type === "view").map((o) => o.fields?.layout);
  for (const layout of ["table", "list", "board", "calendar", "dashboard", "timeline"]) {
    assert.ok(viewLayouts.includes(layout), `showcase has no ${layout} view`);
  }
  const hasAst = (key: string) => ops.some((o) => o.entity_type === "view" && o.fields?.query?.ast?.[key]);
  for (const key of ["filter", "sort", "group_by", "summaries", "row_formatting", "board", "calendar", "dashboard", "timeline", "list_items"]) {
    assert.ok(hasAst(key), `showcase views lack a ${key} config`);
  }

  // Quiz question types + rounds.
  for (const q of ['"type": "multiple"', '"type": "number"', '"type": "ordering"', '"type": "date"', '"type": "memory"', '"askType": "number"', '"showTime"', '"round": "Round 2', '"roundTime"', "???", "[x]"]) {
    assert.ok(bodies.includes(q), `showcase quiz lacks ${q}`);
  }
  assert.match(bodies, /page_type: quiz/);

  // Every slide layout.
  assert.match(bodies, /page_type: slides/);
  for (const l of SLIDE_LAYOUT_INFO) {
    if (l.id === "auto") continue;
    assert.ok(bodies.includes(`"layout": "${l.id}"`), `showcase slides lack layout ${l.id}`);
  }

  // Relations both ways, rollups with every aggregate, a button column and a row page.
  const rollups = ops.filter((o) => o.fields?.config?.prop_type === "rollup").map((o) => o.fields.config.rollup?.aggregate);
  for (const agg of ["count", "sum", "avg", "min", "max"]) assert.ok(rollups.includes(agg), `no ${agg} rollup`);
  const directions = ops.filter((o) => o.fields?.config?.prop_type === "rollup").map((o) => o.fields.config.rollup?.direction);
  assert.ok(directions.includes("inbound") && directions.includes("forward"), "rollups cover inbound and forward");
  assert.ok(columnConfigs.includes("button"), "a button property is showcased");
  assert.ok(ops.some((o) => o.entity_type === "row" && o.fields?.page), "a row has a row page");
  assert.match(bodies, /^row: ROW-DEV-/m);
  assert.match(bodies, /^parent: TBL-DEV-/m);
});
