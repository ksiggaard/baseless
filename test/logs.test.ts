import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogWriter } from "../electron/logs.js";

function tempDir() { return mkdtempSync(join(tmpdir(), "baseless-logs-")); }

test("log writer appends NDJSON entries per UTC day, only warn/error, and flushes", () => {
  const dir = tempDir();
  try {
    let clock = Date.UTC(2027, 0, 5, 10, 0, 0);
    const w = createLogWriter(join(dir, "logs"), { now: () => clock, appVersion: "0.2.92", platform: "linux", workspace: () => "/ws" });
    const e1 = w.write("error", "main", "boom", { stack: "Error: boom\n  at x" });
    assert.ok(e1 && e1.level === "error");
    const e2 = w.write("warn", "renderer", "slow render");
    assert.ok(e2 && e2.level === "warn");
    w.flushNow();
    const file = join(dir, "logs", "2027-01-05.ndjson");
    assert.ok(existsSync(file), "day file created");
    const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 2);
    assert.equal(lines[0].message, "boom");
    assert.equal(lines[0].appVersion, "0.2.92");
    assert.equal(lines[0].workspace, "/ws");
    assert.match(lines[0].stack, /at x/);
    assert.equal(lines[1].level, "warn");
    assert.equal(lines[1].source, "renderer");
    // Next day goes into its own file.
    clock = Date.UTC(2027, 0, 6, 8, 0, 0);
    w.write("error", "main", "second day");
    w.flushNow();
    assert.deepEqual(readdirSync(join(dir, "logs")).sort(), ["2027-01-05.ndjson", "2027-01-06.ndjson"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("identical warnings/errors within a minute are de-duplicated", () => {
  const dir = tempDir();
  try {
    let clock = Date.UTC(2027, 0, 5, 10, 0, 0);
    const w = createLogWriter(join(dir, "logs"), { now: () => clock });
    assert.ok(w.write("error", "main", "repeat me"));
    clock += 1000;
    assert.equal(w.write("error", "main", "repeat me"), null, "duplicate folded");
    w.flushNow();
    assert.equal(w.read({}).entries.length, 1);
    clock += 61000;
    assert.ok(w.write("error", "main", "repeat me"), "after a minute it is logged again");
    w.flushNow();
    assert.equal(w.read({}).entries.length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("logs older than 30 days are pruned on write and on read", () => {
  const dir = tempDir();
  try {
    const logs = join(dir, "logs");
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, "2027-01-01.ndjson"), JSON.stringify({ ts: "2027-01-01T00:00:00Z", level: "error", source: "main", message: "old" }) + "\n");
    writeFileSync(join(logs, "2027-02-05.ndjson"), JSON.stringify({ ts: "2027-02-05T00:00:00Z", level: "error", source: "main", message: "fresh" }) + "\n");
    writeFileSync(join(logs, "notes.txt"), "keep me");
    const now = Date.UTC(2027, 1, 10); // 2027-02-10 → 2027-01-01 is 40 days old
    const w = createLogWriter(logs, { now: () => now });
    const r = w.read({});
    assert.equal(r.entries.length, 1);
    assert.equal(r.entries[0].message, "fresh");
    assert.equal(existsSync(join(logs, "2027-01-01.ndjson")), false, "expired file removed");
    assert.ok(existsSync(join(logs, "2027-02-05.ndjson")));
    assert.ok(existsSync(join(logs, "notes.txt")), "unrecognised files are left alone");
    w.write("warn", "renderer", "new warning");
    w.flushNow();
    assert.deepEqual(readdirSync(logs).sort(), ["2027-02-05.ndjson", "2027-02-10.ndjson", "notes.txt"]);
    assert.equal(w.dirInfo().files, 2);
    assert.equal(w.dirInfo().retentionDays, 30);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("reading filters by level, days and text; newest first; clear removes day files", () => {
  const dir = tempDir();
  try {
    const logs = join(dir, "logs");
    mkdirSync(logs, { recursive: true });
    const mk = (ts: string, level: string, source: string, message: string) => writeFileSync(join(logs, `${ts.slice(0, 10)}.ndjson`), JSON.stringify({ ts, level, source, message }) + "\n", { flag: "a" });
    mk("2027-02-08T10:00:00Z", "warn", "renderer", "slow render");
    mk("2027-02-09T10:00:00Z", "error", "main", "core exited");
    mk("2027-02-10T10:00:00Z", "error", "ai", "provider 401");
    const w = createLogWriter(logs, { now: () => Date.UTC(2027, 1, 10, 12) });
    const all = w.read({});
    assert.deepEqual(all.entries.map((e: any) => e.message), ["provider 401", "core exited", "slow render"], "newest first");
    assert.equal(w.read({ levels: "error" }).entries.length, 2);
    assert.equal(w.read({ levels: "warn" }).entries.length, 1);
    assert.equal(w.read({ query: "core" }).entries.length, 1);
    assert.equal(w.read({ days: 1 }).entries.length, 1);
    assert.equal(w.read({ limit: 2 }).entries.length, 2);
    assert.equal(w.read({ limit: 2 }).total, 3);
    let changed = 0;
    const off = w.onChange(() => { changed += 1; });
    w.write("warn", "main", "x"); w.flushNow();
    assert.equal(changed, 1);
    off();
    w.clear();
    assert.equal(readdirSync(logs).length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
