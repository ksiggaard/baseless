import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const doc = (name: string) => readFileSync(new URL(`../docs/guide/docs/${name}`, import.meta.url), "utf8");

test("bundled guide documents advanced database views, automation and extensions", () => {
  const welcome = doc("00-welcome.md");
  const pages = doc("02-pages.md");
  const databases = doc("03-databases.md");
  const relations = doc("04-relations-rollups.md");

  for (const token of ["Calendar", "Dashboard", "Timeline", "extensions", "buttons", "formula summary"]) {
    assert.ok(welcome.toLowerCase().includes(token.toLowerCase()), `welcome mentions ${token}`);
  }
  for (const token of ["Formula summary / sparkline", "Button", "Inline database"]) {
    assert.ok(pages.includes(token), `pages guide mentions ${token}`);
  }
  for (const token of [
    "Database capabilities at a glance",
    "Extended databases (throw-away extra columns)",
    "Merge into source…",
    "the same six view layouts",
    "Locking, privacy and read-only databases",
    "Templates", "Conditional formatting", "Dashboard view", "Timeline view",
    "Button properties and blocks", "Formula summary blocks and sparklines",
  ]) {
    assert.ok(databases.includes(token), `databases guide mentions ${token}`);
  }
  for (const token of [
    "Advanced relation options",
    "Forward and inbound rollups",
    "Formula language reference",
    "Values and property access",
    "Operators",
    "Logic and bindings",
    "Text functions",
    "Math functions",
    "List functions and callbacks",
    "styled text",
    "current", "index",
    "dateAdd", "dateBetween", "formatDate",
    "style(value", "unstyle(value",
    "ifs(", "lets(", "prop(\"Name\")", "Rel.first().Prop",
  ]) {
    assert.ok(relations.includes(token), `relations guide mentions ${token}`);
  }
});
