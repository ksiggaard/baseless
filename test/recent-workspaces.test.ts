import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeRecent, addRecent, listRecents } from "../electron/renderer/workspace-ui.js";

test("normalizeRecent keeps root/name/lastOpenedAt and defaults", () => {
  const r = normalizeRecent({ root: "/a/", name: " A ", lastOpenedAt: "2026-01-01T00:00:00Z" });
  assert.deepEqual(r, { root: "/a", name: "A", lastOpenedAt: "2026-01-01T00:00:00Z", icon: null, iconColor: null, iconImage: null });
  assert.equal(normalizeRecent({ root: "" }), null);
  assert.equal(normalizeRecent(null), null);
  const n = normalizeRecent({ root: "/b" });
  assert.equal(n?.name, "b", "name defaults to folder basename");
});

test("addRecent moves an existing entry to the front, dedupes, and caps the list", () => {
  let list: ReturnType<typeof normalizeRecent>[] = [];
  list = addRecent(list as any, { root: "/a", name: "A", lastOpenedAt: "1" }) as any;
  list = addRecent(list as any, { root: "/b", name: "B", lastOpenedAt: "2" }) as any;
  list = addRecent(list as any, { root: "/a", name: "A renamed", lastOpenedAt: "3" }) as any;
  assert.deepEqual(list.map((x: any) => x.root), ["/a", "/b"]);
  assert.equal(list[0]?.name, "A renamed");
  let big: any[] = [];
  for (let i = 0; i < 20; i++) big = addRecent(big, { root: `/w${i}`, lastOpenedAt: String(i) });
  assert.equal(big.length, 10, "capped at 10");
  assert.equal(big[0].root, "/w19");
});

test("listRecents hides missing folders and flags broken ones via the check callback", () => {
  const recents = [
    { root: "/gone", name: "Gone", lastOpenedAt: "3" },
    { root: "/broken", name: "Broken", lastOpenedAt: "2" },
    { root: "/ok", name: "OK", lastOpenedAt: "1" },
  ];
  const checks: Record<string, { exists: boolean; broken: boolean; reason?: string | null }> = {
    "/gone": { exists: false, broken: true, reason: "folder does not exist" },
    "/broken": { exists: true, broken: true, reason: "workspace needs a newer app version" },
    "/ok": { exists: true, broken: false },
  };
  const out = listRecents(recents, (root: string) => checks[root]!);
  assert.deepEqual(out.map((r: any) => r.root), ["/broken", "/ok"], "missing folder omitted");
  assert.equal(out[0]?.broken, true);
  assert.equal(out[0]?.reason, "workspace needs a newer app version");
  assert.equal(out[1]?.broken, false);
  assert.equal(out[1]?.reason, null);
});
