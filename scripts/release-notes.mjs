#!/usr/bin/env node
// Release notes for GitHub Actions (and local runs).
//
// Notes are written locally and committed at `docs/releases/<version>.md`
// (the agent/human writes them from the diff/log before tagging). The workflow
// uses that file when present; otherwise it falls back to deterministic
// grouped commits so a tag never blocks on a missing notes file.
//
// Pure helpers (parseCommitLines, groupCommits, matchReleaseTag,
// releaseVersionFromTag, notesFilePath, readNotesFile, normalizeNotes,
// fallbackNotes) are exported for node:test.
//
// Usage:
//   node scripts/release-notes.mjs --verify-tag release-X.Y.Z --version X.Y.Z
//   node scripts/release-notes.mjs --version X.Y.Z [--previous-tag TAG] [--file PATH] [--out notes.md]
//     --file copies a notes file (trimmed) instead of generating; without it
//     the committed docs/releases/<version>.md is preferred, then grouped
//     commits.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Parse `git log --format=%H%x00%s%x00%b%x1e` output. */
export function parseCommitLines(raw) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split("\x1e")
    .map((rec) => rec.replace(/^\r?\n/, ""))
    .filter((rec) => rec.trim())
    .map((rec) => {
      const [hash = "", subject = "", ...rest] = rec.split("\x00");
      return { hash: hash.trim(), subject: subject.trim(), body: rest.join("\x00").trim() };
    })
    .filter((c) => c.hash && c.subject);
}

function classify(commit) {
  const subject = commit.subject;
  const body = commit.body || "";
  const breaking = /^[a-z]+(\([^)]*\))?!:/.test(subject)
    || /\bBREAKING[ -]CHANGE\b/i.test(body)
    || /\bBREAKING\b[:\s]/.test(subject)
    || /^BREAKING[:\s]/i.test(subject);
  if (breaking) return "breaking";
  const m = /^([a-z]+)(?:\([^)]*\))?!?:\s/i.exec(subject);
  const type = m ? m[1].toLowerCase() : "";
  if (type === "feat" || type === "feature") return "features";
  if (type === "fix" || type === "bugfix") return "fixes";
  return "other";
}

/** Group conventional commits into breaking / features / fixes / other. */
export function groupCommits(commits) {
  const out = { breaking: [], features: [], fixes: [], other: [] };
  for (const c of Array.isArray(commits) ? commits : []) {
    if (!c || !c.subject) continue;
    if (/^merge (branch|pull request)/i.test(c.subject)) continue;
    out[classify(c)].push(c);
  }
  return out;
}

/** True when `tag` is `release-X.Y.Z` and its version equals `version`. */
export function matchReleaseTag(tag, version) {
  return releaseVersionFromTag(tag) !== null && releaseVersionFromTag(tag) === String(version ?? "").trim();
}

/** `release-X.Y.Z[-pre]` (optional v after release-) => version, else null. */
export function releaseVersionFromTag(tag) {
  const m = /^release-v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(String(tag ?? ""));
  return m ? m[1].replace(/\+.*$/, "") : null;
}

/** Repo-relative location of the hand-written notes for a version. */
export function notesFilePath(version) {
  return `docs/releases/${version}.md`;
}

/** Trim and guarantee a single trailing newline. */
export function normalizeNotes(text) {
  return String(text ?? "").trim() + "\n";
}

/** Read `docs/releases/<version>.md` under `root`; null when missing or empty. */
export function readNotesFile(root, version) {
  try {
    const text = readFileSync(`${root}/${notesFilePath(version)}`, "utf8");
    return text.trim() ? normalizeNotes(text) : null;
  } catch {
    return null;
  }
}

/** Deterministic fallback notes built from commit subjects (no AI). */
export function fallbackNotes({ version, previousTag, commits }) {
  const g = groupCommits(commits);
  const line = (c) => `- ${c.subject}`;
  const section = (title, list) => (list.length ? `## ${title}\n\n${list.map(line).join("\n")}\n` : "");
  const parts = [`# Baseless ${version}\n`];
  if (g.breaking.length) parts.push("## Breaking Changes\n\n" + g.breaking.map(line).join("\n") + "\n");
  parts.push(section("Features", g.features), section("Fixes", g.fixes), section("Other", g.other));
  if (previousTag) parts.push(`**Full Changelog**: https://github.com/ksiggaard/baseless/compare/${previousTag}...release-${version}\n`);
  return parts.filter(Boolean).join("\n");
}

function readGitLog(previousTag) {
  const range = previousTag ? `${previousTag}..HEAD` : "HEAD";
  const format = "%H%x00%s%x00%b%x1e";
  // With no previous release tag, cap the initial release at the latest 200
  // commits so the notes stay a sane size.
  const limit = previousTag ? [] : ["-n", "200"];
  try {
    return execFileSync("git", ["log", ...limit, range, `--format=${format}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return "";
  }
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

async function main() {
  if (process.argv.includes("--verify-tag")) {
    const tag = arg("--verify-tag");
    const version = arg("--version");
    if (!matchReleaseTag(tag, version)) {
      console.error(`Tag ${tag} does not match package.json version ${version} (expected release-${version}).`);
      process.exit(1);
    }
    console.log(`Tag ${tag} matches version ${version}.`);
    return;
  }
  const version = arg("--version");
  if (!version) { console.error("usage: release-notes.mjs --version X.Y.Z [--previous-tag TAG] [--file PATH] [--out FILE]"); process.exit(2); }
  const previousTag = arg("--previous-tag");
  const out = arg("--out");
  const file = arg("--file");
  let notes = null;
  let source = "fallback";
  if (file) {
    try { notes = normalizeNotes(readFileSync(file, "utf8")); source = "file"; } catch { /* fall through */ }
  }
  if (!notes) {
    const committed = readNotesFile(process.cwd(), version);
    if (committed) { notes = committed; source = "committed"; }
  }
  if (!notes) {
    const commits = parseCommitLines(readGitLog(previousTag));
    notes = fallbackNotes({ version, previousTag, commits });
    source = `fallback (${commits.length} commits)`;
  }
  if (out) writeFileSync(out, notes);
  else process.stdout.write(notes);
  console.error(`release-notes: ${source} notes${out ? ` → ${out}` : ""}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
