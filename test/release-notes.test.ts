import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCommitLines, groupCommits, buildNotesPrompt, matchReleaseTag, releaseVersionFromTag } from "../scripts/release-notes.mjs";

test("parseCommitLines parses git log %H%x00%s%x00%b records separated by \\x1e and skips merges/noise", () => {
  const raw = [
    "abc123\u0000feat(table): add column drag\u0000longer body\nsecond line",
    "def456\u0000fix(sidebar): refresh after favorite\u0000",
    "789abc\u0000Merge branch 'main' into feature\u0000",
  ].join("\u001e");
  const list = parseCommitLines(raw);
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], { hash: "abc123", subject: "feat(table): add column drag", body: "longer body\nsecond line" });
  assert.equal(list[1]!.body, "");
  assert.deepEqual(parseCommitLines(""), []);
  assert.deepEqual(parseCommitLines(null as any), []);
});

test("groupCommits groups by conventional-commit type into Breaking / Features / Fixes / Other", () => {
  const commits = parseCommitLines([
    "a\u0000feat(rollup): read-only rollup rendering\u0000",
    "b\u0000feat(app): BREAKING: change log format\u0000",
    "c\u0000fix(table): border-box sizing\u0000",
    "d\u0000docs(guide): update workspace page\u0000",
    "e\u0000chore: tidy\u0000",
    "f\u0000feat!: drop legacy segments\u0000MIGRATION: rebuild index\u0000",
  ].join("\u001e"));
  const g = groupCommits(commits);
  assert.equal(g.breaking.length, 2);
  assert.equal(g.features.length, 1);
  assert.equal(g.fixes.length, 1);
  assert.equal(g.other.length, 2); // docs + chore
  assert.deepEqual(g.features.map((c) => c.subject), ["feat(rollup): read-only rollup rendering"]);
});

test("buildNotesPrompt includes previous tag, version, categories and commit list", () => {
  const p = buildNotesPrompt({
    version: "0.2.0",
    previousTag: "release-0.1.54",
    commits: [
      { hash: "a", subject: "feat(update): thing", body: "" },
      { hash: "b", subject: "fix(packaging): bug", body: "" },
    ],
  });
  assert.match(p, /0\.2\.0/);
  assert.match(p, /release-0\.1\.54/);
  assert.match(p, /feat\(update\): thing/);
  assert.match(p, /fix\(packaging\): bug/);
  assert.match(p, /Breaking Changes/);
  assert.match(p, /Full Changelog|full changelog/i);
});

test("matchReleaseTag / releaseVersionFromTag enforce release-X.Y.Z and match package.json", () => {
  assert.equal(matchReleaseTag("release-0.2.0", "0.2.0"), true);
  assert.equal(matchReleaseTag("release-0.2.0", "0.1.54"), false);
  assert.equal(matchReleaseTag("release-foo", "0.2.0"), false);
  assert.equal(matchReleaseTag("v0.2.0", "0.2.0"), false);
  assert.equal(releaseVersionFromTag("release-0.2.0"), "0.2.0");
  assert.equal(releaseVersionFromTag("release-v1.0.0-rc.1"), "1.0.0-rc.1");
  assert.equal(releaseVersionFromTag("nope"), null);
});
