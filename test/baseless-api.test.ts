import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

function preloadKeys(): string[] {
  const src = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  return [...src.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map((m) => m[1] ?? "");
}

function apiDeclKeys(): string[] {
  const src = readFileSync(new URL("../electron/baseless-api.d.ts", import.meta.url), "utf8");
  const block = src.match(/export interface BaselessApi \{([\s\S]*?)\n\}/)?.[1] || "";
  return [...block.matchAll(/^\s{2}(?:readonly\s+)?([A-Za-z0-9_]+)[(:<]/gm)].map((m) => m[1] ?? "");
}

test("BaselessApi declaration matches every preload bridge key", () => {
  const preload = preloadKeys().sort();
  const api = apiDeclKeys().sort();
  assert.ok(preload.length > 100, `expected preload keys, got ${preload.length}`);
  assert.deepEqual(api, preload, "electron/baseless-api.d.ts must stay aligned with electron/preload.cjs");
});
