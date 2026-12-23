import assert from "node:assert/strict";
import { test } from "node:test";
import { CREDITS_SECTIONS, creditItems, CREDITS_ENTRY, creditsSelection, creditsBackSelection } from "../electron/renderer/credits-data.js";

test("credits catalog has libraries and services sections, each item linked and licensed", () => {
  const ids = CREDITS_SECTIONS.map((s) => s.id);
  assert.deepEqual(ids, ["libraries", "services"]);
  for (const sec of CREDITS_SECTIONS) {
    assert.ok(sec.title.length > 0);
    assert.ok(sec.items.length > 0);
    for (const item of sec.items) {
      assert.ok(item.name.length > 0, "name");
      assert.ok(item.license.length > 0, `${item.name} license`);
      assert.match(item.url, /^https:\/\//, `${item.name} url`);
    }
  }
});

test("credits catalog attributes the licence-sensitive libraries and external services", () => {
  const byName = new Map(creditItems().map((i) => [i.name, i]));
  assert.equal(byName.get("highlight.js")?.license, "BSD-3-Clause");
  assert.equal(byName.get("material-symbols")?.license, "Apache-2.0");
  assert.equal(byName.get("emojilib")?.license, "MIT");
  assert.equal(byName.get("mermaid")?.license, "MIT");
  assert.equal(byName.get("lz-string")?.license, "WTFPL-2.0");
  assert.equal(byName.get("Architects Daughter")?.license, "SIL OFL 1.1");
  assert.ok(byName.get("rusqlite"), "rusqlite");
  assert.ok([...byName.keys()].some((n) => /openstreetmap/i.test(n)), "OpenStreetMap tile service");
  assert.ok([...byName.keys()].some((n) => /nominatim/i.test(n)), "Nominatim geocoding");
  assert.ok([...byName.keys()].some((n) => /youtube/i.test(n)), "YouTube embed");
});

test("creditItems flattens every section in order", () => {
  const flat = creditItems();
  assert.equal(flat.length, CREDITS_SECTIONS.reduce((n, s) => n + s.items.length, 0));
  assert.deepEqual(flat.slice(0, CREDITS_SECTIONS[0]!.items.length), CREDITS_SECTIONS[0]!.items);
});

test("settings entry for credits is a quiet About-card button opening the credits view", () => {
  assert.equal(CREDITS_ENTRY.label, "Credits");
  assert.deepEqual(creditsSelection(), { kind: "credits" });
  assert.deepEqual(creditsBackSelection(), { kind: "settings" });
});
