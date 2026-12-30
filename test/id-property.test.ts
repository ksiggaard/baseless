import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PROPERTY_TYPES, columnSpecFor, normalizeIdConfig, idPreview } from "../electron/renderer/properties-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const propertyEditors = readFileSync(new URL("../electron/renderer/features/property-editors.ts", import.meta.url), "utf8");
const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
const renderer = app + propertyEditors + columnDialogs;
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0120-id-property.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("ID property config normalizes prefix/suffix and builds a column spec and preview", () => {
  assert.ok(PROPERTY_TYPES.some((t: any) => t.id === "id" && t.label === "ID"));
  assert.deepEqual(normalizeIdConfig({ id: { prefix: "PRE-", suffix: "-APP" } }), { prefix: "PRE-", suffix: "-APP" });
  assert.deepEqual(normalizeIdConfig({ prefix: 5, suffix: null }), { prefix: "", suffix: "" });
  assert.deepEqual(normalizeIdConfig(null), { prefix: "", suffix: "" });
  assert.equal(idPreview({ prefix: "PRE-", suffix: "-APP" }), "PRE-{ID}-APP");
  const spec = columnSpecFor("id");
  assert.equal(spec.field_type, "scalar");
  assert.equal((spec.config as any).prop_type, "id");
  assert.deepEqual((spec.config as any).id, { prefix: "", suffix: "" });
});

test("renderer exposes ID options, read-only cells/properties and no manual editing", () => {
  assert.match(renderer, /function openIdOptionsDialog\(/);
  assert.match(renderer, /ID options…/);
  assert.match(renderer, /"Prefix"/);
  assert.match(renderer, /"Suffix"/);
  assert.match(renderer, /PRE-\{ID\}-APP|prefix.*suffix/i);
  assert.match(renderer, /type === "id"/);
  assert.match(renderer, /ptype === "id"/);
  assert.match(renderer, /prop_readonly|prop-readonly/);
  assert.match(renderer, /Generated ID — read-only/i);
  assert.match(guide, /ID property|Unique ID|prop.*ID/i);
  assert.match(guide, /prefix/i);
  assert.match(guide, /suffix/i);
  assert.match(adr, /prefix/i);
  assert.match(adr, /immutable|cannot be (?:manually )?(?:changed|edited)/i);
  assert.match(index, /0120-id-property\.md/);
});
