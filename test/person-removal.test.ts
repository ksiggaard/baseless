import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { PROPERTY_TYPES, TYPE_BY_ID, isPropertyType, columnSpecFor } from "../electron/renderer/properties-model.js";
import { readRendererSource } from "./renderer-source.ts";

test("person is no longer a property type", () => {
  assert.equal(PROPERTY_TYPES.some((t: any) => t.id === "person"), false);
  assert.equal(TYPE_BY_ID.person, undefined);
  assert.equal(isPropertyType("person"), false);
});

test("People address-book feature and UI are removed", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
  const adr75 = readFileSync(new URL("../docs/adr/0075-person-address-book.md", import.meta.url), "utf8");
  const adr76 = readFileSync(new URL("../docs/adr/0076-remove-person-address-book.md", import.meta.url), "utf8");
  const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  for (const token of ["people_database", "openPersonPicker", "person-model.js", "prop-pop-person", "prop-person-chip", "Open People address book"]) {
    assert.ok(!app.includes(token), `app should not include ${token}`);
  }
  for (const token of [".prop-pop-person", ".prop-person-chip", ".prop-person-option", ".prop-person-add", ".cell-person-cell"]) {
    assert.ok(!css.includes(token), `css should not include ${token}`);
  }
  assert.equal(existsSync(new URL("../electron/renderer/person-model.js", import.meta.url)), false);
  assert.equal(existsSync(new URL("../test/person-address-book.test.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../core/tests/people_database.rs", import.meta.url)), false);
  assert.doesNotMatch(guide, /\| \*\*Person\*\* \|/);
  assert.doesNotMatch(guide, /People picker|address-book|address book/i);
  assert.doesNotMatch(commands, /\| `people_database` \|/);
  assert.doesNotMatch(commands, /prop_type.*\|person\|/);
  assert.match(adr75, /superseded/i);
  assert.match(adr76, /Person/);
  assert.match(adr76, /People/);
  assert.match(adrIndex, /0076-remove-person-address-book\.md/);
});
