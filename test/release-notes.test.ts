import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseCommitLines, groupCommits, matchReleaseTag, releaseVersionFromTag, notesFilePath, readNotesFile, normalizeNotes } from "../scripts/release-notes.mjs";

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

test("notesFilePath points at docs/releases/<version>.md", () => {
  assert.equal(notesFilePath("0.2.1"), "docs/releases/0.2.1.md");
});

test("readNotesFile returns the committed notes for a version, trimmed, or null when missing/empty", () => {
  const root = mkdtempSync(join(tmpdir(), "rel-notes-"));
  mkdirSync(join(root, "docs/releases"), { recursive: true });
  writeFileSync(join(root, "docs/releases/0.2.1.md"), "\n# Baseless 0.2.1\n\n## Fixes\n\n- Fixed blank window\n\n");
  assert.equal(readNotesFile(root, "0.2.1"), "# Baseless 0.2.1\n\n## Fixes\n\n- Fixed blank window\n");
  assert.equal(readNotesFile(root, "9.9.9"), null);
  writeFileSync(join(root, "docs/releases/0.2.2.md"), "   \n");
  assert.equal(readNotesFile(root, "0.2.2"), null, "whitespace-only notes count as missing");
});

test("normalizeNotes trims and guarantees a single trailing newline", () => {
  assert.equal(normalizeNotes("  hello  "), "hello\n");
  assert.equal(normalizeNotes("hello\n\n"), "hello\n");
  assert.equal(normalizeNotes(""), "\n");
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
