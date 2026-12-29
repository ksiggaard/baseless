import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PROPERTY_TYPES, columnSpecFor, normalizeIdConfig, idPreview } from "../electron/renderer/properties-model.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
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
  assert.match(app, /function openIdOptionsDialog\(/);
  assert.match(app, /ID options…/);
  assert.match(app, /"Prefix"/);
  assert.match(app, /"Suffix"/);
  assert.match(app, /PRE-\{ID\}-APP|prefix.*suffix/i);
  assert.match(app, /type === "id"/);
  assert.match(app, /ptype === "id"/);
  assert.match(app, /prop_readonly|prop-readonly/);
  assert.match(app, /Generated ID — read-only/i);
  assert.match(guide, /ID property|Unique ID|prop.*ID/i);
  assert.match(guide, /prefix/i);
  assert.match(guide, /suffix/i);
  assert.match(adr, /prefix/i);
  assert.match(adr, /immutable|cannot be (?:manually )?(?:changed|edited)/i);
  assert.match(index, /0120-id-property\.md/);
});
