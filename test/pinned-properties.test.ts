import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  normalizePageLayout, updatePageLayoutProperty, pageLayoutPropertyOptions,
} from "../electron/renderer/property-layout-model.js";
import { readRendererSource } from "./renderer-source.ts";

const keys = ["status", "notes", "priority"];

test("pinned layout property normalizes and toggles without changing default entries", () => {
  const n = normalizePageLayout({ sections: [{ id: "S1", name: "Main", properties: [
    { key: "status", pinned: true, mode: "stat" },
    { key: "notes", pinned: false },
    { key: "priority", pinned: "yes" },
  ] }] }, keys);
  assert.equal(n.sections[0].properties[0].pinned, true);
  assert.equal("pinned" in n.sections[0].properties[1], false);
  assert.equal("pinned" in n.sections[0].properties[2], false);
  assert.equal(pageLayoutPropertyOptions(n).get("status")?.pinned, true);
  assert.equal(pageLayoutPropertyOptions(n).get("notes")?.pinned, false);
  let l = normalizePageLayout(null, keys);
  l = updatePageLayoutProperty(l, "notes", { pinned: true });
  assert.equal(l.sections[0].properties.find((p: any) => p.key === "notes").pinned, true);
  assert.equal(pageLayoutPropertyOptions(l).get("notes")?.pinned, true);
  l = updatePageLayoutProperty(l, "notes", { pinned: false });
  assert.equal("pinned" in l.sections[0].properties.find((p: any) => p.key === "notes"), false);
  assert.equal(pageLayoutPropertyOptions(l).get("notes")?.pinned, false);
  // default entries stay byte-for-byte unchanged (no pinned key)
  assert.deepEqual(normalizePageLayout(null, keys).sections[0].properties[0], { key: "status", size: "normal", mode: "default" });
});

test("pinned properties are rendered above tabs and wired into the organizer", () => {
  const app = readRendererSource();
  const propertyPopovers = readFileSync(new URL("../electron/renderer/features/property-popovers.ts", import.meta.url), "utf8");
  const renderer = app + propertyPopovers;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0079-pinned-properties.md", import.meta.url), "utf8");
  for (const token of ["prop-pinned-section", "prop-pinned-grid", "page-layout-pin-btn", "pinned", "Pin above tabs", "Unpin property"]) {
    assert.ok(renderer.includes(token) || css.includes(token), `renderer/css includes ${token}`);
  }
  assert.match(css, /\.prop-pinned-section\s*\{/);
  assert.match(css, /\.page-layout-pin-btn\.active\s*\{|\.prop-row\.prop-pinned\s*\{/);
  assert.match(guide, /pin.*above tabs/i);
  assert.match(adr, /pinned/);
  assert.match(readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8"), /0079-pinned-properties\.md/);
});
