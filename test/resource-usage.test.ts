import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const workspaceSwitch = readFileSync(new URL("../electron/renderer/features/workspace-switch.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");

test("asset protocol streams files with range and immutable caching support", () => {
  assert.match(main, /import \{[^}]*createReadStream[^}]*\} from "node:fs"/);
  assert.match(main, /createReadStream\(abs, \{ start: range\.start, end: range\.end \}\)/);
  assert.match(main, /Readable\.toWeb\(createReadStream\(abs\)\)/);
  assert.match(main, /parseRangeHeader\(request\.headers\.get\("range"\), size\)/);
  assert.match(main, /assetCacheControl\(rel\)/);
  assert.doesNotMatch(main, /const data = await readFile\(abs\);\s*return new Response\(data/, "asset handler must not buffer whole files");
});

test("workspace reload and workspace switch release workspace-scoped caches", () => {
  const reloadFn = /async function reload\(\) \{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(reloadFn, "found reload()");
  assert.match(reloadFn, /state\.drawingRefs = \{\}/);
  assert.match(reloadFn, /state\.drawingLinks = \{\}/);
  assert.match(reloadFn, /state\.inlineTables = \{\}/);
  assert.match(reloadFn, /clearButtonColumnDefsCache\(\)/);
  const resetFn = /function resetWorkspaceCaches\(\) \{[\s\S]*?\n  \}/.exec(workspaceSwitch)?.[0] ?? "";
  assert.ok(resetFn, "found resetWorkspaceCaches");
  for (const token of ["state.inlineTables = {}", "state.tableView = {}", "state.drawingRefs = {}", "clearChartTableCache();", "clearButtonColumnDefsCache();"]) {
    assert.ok(resetFn.includes(token), `workspace cache reset includes ${token}`);
  }
  const applyFn = /async function applyWorkspaceInfo\(info: any\) \{[\s\S]*?\n  \}/.exec(workspaceSwitch)?.[0] ?? "";
  assert.match(applyFn, /resetWorkspaceCaches\(\)/);
});
