import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOG_RETENTION_DAYS, normalizeLogLevel, normalizeLogEntry, dayKey, logFileName, dayFromFileName,
  isExpiredLogFile, parseLogLine, filterLogEntries, formatLogLine, issueTitleFor, buildIssueBody,
  githubIssueUrl, planGithubIssue, GITHUB_REPO,
} from "../electron/log-model.js";

test("log model normalizes entries: only warn/error levels, clipped text and metadata", () => {
  assert.equal(normalizeLogLevel("WARNING"), "warn");
  assert.equal(normalizeLogLevel("warn"), "warn");
  assert.equal(normalizeLogLevel("error"), "error");
  assert.equal(normalizeLogLevel("info"), "error", "only warnings and errors are kept; unknown maps to error");
  assert.equal(normalizeLogLevel("debug"), "error");
  const e = normalizeLogEntry({ level: "warn", source: "ai", message: "bad\nthing", stack: "a\r\nb", context: { q: 1 }, ts: "2027-01-02T03:04:05.000Z" }, { appVersion: "0.2.92", platform: "linux", workspace: "/ws" });
  assert.equal(e.level, "warn");
  assert.equal(e.source, "ai");
  assert.equal(e.message, "bad thing", "newlines in messages collapse");
  assert.equal(e.stack, "a\nb");
  assert.equal(e.context, '{"q":1}');
  assert.equal(e.appVersion, "0.2.92");
  assert.equal(e.platform, "linux");
  assert.equal(e.workspace, "/ws");
  const big = normalizeLogEntry({ level: "error", message: "x".repeat(10000) });
  assert.ok(big.message.length <= 2000, "message is clipped");
  assert.ok(typeof big.ts === "string" && !Number.isNaN(Date.parse(big.ts)));
  assert.equal(normalizeLogEntry({ level: "error", message: "  " }).message, "(no message)");
});

test("log files are one per UTC day and expired after the 30-day retention", () => {
  assert.equal(dayKey("2027-01-02T23:59:59Z"), "2027-01-02");
  assert.equal(logFileName("2027-01-02T03:04:05Z"), "2027-01-02.ndjson");
  assert.equal(dayFromFileName("2027-01-02.ndjson"), Date.UTC(2027, 0, 2));
  assert.equal(dayFromFileName("other.txt"), null);
  const now = Date.UTC(2027, 2, 1); // 2027-03-01
  const day = 24 * 60 * 60 * 1000;
  assert.equal(isExpiredLogFile("2027-01-29.ndjson", { now }), true, "31 days old → expired");
  assert.equal(isExpiredLogFile("2027-01-30.ndjson", { now }), false, "30 days old → kept");
  assert.equal(isExpiredLogFile("2027-03-01.ndjson", { now }), false);
  assert.equal(isExpiredLogFile("notes.txt", { now }), false, "unknown files are never deleted");
  assert.equal(LOG_RETENTION_DAYS, 30);
  assert.equal(parseLogLine('{"a":1}').a, 1);
  assert.equal(parseLogLine("not json"), null);
  assert.equal(parseLogLine(""), null);
});

test("filtering, formatting, issue title/body and the prefilled GitHub URL", () => {
  const now = Date.UTC(2027, 1, 10);
  const entries = [
    normalizeLogEntry({ level: "error", source: "main", message: "core exited (1)", ts: "2027-02-10T10:00:00Z", stack: "Error: x\n  at main" }),
    normalizeLogEntry({ level: "warn", source: "renderer", message: "slow render", ts: "2027-02-09T10:00:00Z" }),
    normalizeLogEntry({ level: "error", source: "ai", message: "provider 401", ts: "2027-01-01T00:00:00Z" }),
  ];
  assert.equal(filterLogEntries(entries, { levels: "error", now }).length, 2);
  assert.equal(filterLogEntries(entries, { levels: ["warn"], now }).length, 1);
  assert.equal(filterLogEntries(entries, { levels: "all", days: 2, now }).length, 2, "old entry filtered out by days");
  assert.equal(filterLogEntries(entries, { query: "provider", now }).length, 1);
  assert.match(formatLogLine(entries[0]), /2027-02-10T10:00:00Z ERROR \[main\] core exited \(1\)/);
  const title = issueTitleFor(entries, { appVersion: "0.2.92" });
  assert.match(title, /^\[log\] core exited/);
  assert.match(title, /2 errors, 1 warning/);
  assert.ok(title.length <= 120);
  const body = buildIssueBody(entries, { appVersion: "0.2.92", platform: "linux", workspace: "/ws", logDir: "/logs" });
  assert.match(body, /### Summary/);
  assert.match(body, /App version: 0\.2\.92/);
  assert.match(body, /Platform: linux/);
  assert.match(body, /core exited \(1\)/);
  assert.match(body, /at main/);
  assert.match(body, /Full logs: `\/logs`/);
  assert.match(body, /kept 30 days/);
  const url = githubIssueUrl({ title: title, body: body });
  assert.ok(url.startsWith(`https://github.com/${GITHUB_REPO}/issues/new?`));
  assert.match(url, /title=/);
  assert.match(url, /body=/);
  // A huge body does not go into the URL: the title-only URL plus copyBody.
  const plan = planGithubIssue({ title: "T", body: "x".repeat(20000) });
  assert.equal(plan.copyBody, true);
  assert.equal(plan.url, `https://github.com/${GITHUB_REPO}/issues/new?title=T`);
  assert.equal(plan.body.length, 20000);
  const small = planGithubIssue({ title: "T", body: "short body" });
  assert.equal(small.copyBody, false);
  assert.match(small.url, /body=short/);
});
