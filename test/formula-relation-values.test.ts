import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  formulaRowRef, formulaHasRowRef, formulaValueItems, formulaDisplayText,
} from "../electron/renderer/formula-value-model.js";
import { readRendererSource } from "./renderer-source.ts";

const ref = { $row: { id: "ROW-1", table_id: "TBL-1", title: "Ada" } };
const ref2 = { $row: { id: "ROW-2", table_id: "TBL-1", title: "Bob" } };

test("formulaRowRef recognises the structured row reference shape", () => {
  assert.deepEqual(formulaRowRef(ref), { id: "ROW-1", table_id: "TBL-1", title: "Ada" });
  assert.deepEqual(formulaRowRef({ $row: { id: "ROW-9", table_id: "TBL-9" } }), { id: "ROW-9", table_id: "TBL-9", title: "ROW-9" });
  assert.equal(formulaRowRef(null), null);
  assert.equal(formulaRowRef("Ada"), null);
  assert.equal(formulaRowRef([ref]), null);
  assert.equal(formulaRowRef({ $style: ["b"], text: "Ada" }), null);
  assert.equal(formulaRowRef({ $row: {} }), null);
});

test("formula relation helpers detect single refs, lists and mixed values", () => {
  assert.equal(formulaHasRowRef(ref), true);
  assert.equal(formulaHasRowRef([ref, ref2]), true);
  assert.equal(formulaHasRowRef([ref, "plain"]), true);
  assert.equal(formulaHasRowRef(["Ada", "Bob"]), false);
  assert.equal(formulaHasRowRef({ $style: ["b"], text: "Ada" }), false);
  assert.deepEqual(formulaValueItems([null, ref, "plain", 3]), [
    { kind: "ref", ref: { id: "ROW-1", table_id: "TBL-1", title: "Ada" } },
    { kind: "value", value: "plain" },
    { kind: "value", value: 3 },
  ]);
  assert.deepEqual(formulaValueItems(ref), [{ kind: "ref", ref: { id: "ROW-1", table_id: "TBL-1", title: "Ada" } }]);
  assert.deepEqual(formulaValueItems(null), []);
  assert.equal(formulaDisplayText(ref), "Ada");
  assert.equal(formulaDisplayText([ref, ref2]), "Ada, Bob");
  assert.equal(formulaDisplayText([ref, "plain"]), "Ada, plain");
  assert.equal(formulaDisplayText({ $style: ["b"], text: "Styled" }), "Styled");
});

test("formula relation values render as clickable chips in every formula value surface", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/04-relations-rollups.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0073-formula-relation-values.md", import.meta.url), "utf8");
  const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  for (const token of [
    "formula-value-model.js", "formulaRowRef", "formulaValueItems", "formulaHasRowRef", "formulaDisplayText",
    "formulaRelationNode", "formula-relation", "formula-ref-chip", "openRefTarget(ref.id",
  ]) {
    assert.ok(app.includes(token) || css.includes(token), `app/css includes ${token}`);
  }
  assert.match(css, /\.formula-relation\s*\{[^}]*display:\s*inline-flex/);
  assert.match(css, /\.formula-ref-chip\s*\{/);
  assert.match(guide, /formula/i);
  assert.match(guide, /relation/i);
  assert.match(guide, /chip/i);
  assert.match(adr, /\$row/);
  assert.match(adr, /chip/i);
  assert.match(adrIndex, /0073-formula-relation-values\.md/);
});
