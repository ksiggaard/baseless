#!/usr/bin/env node
// Release notes generator for GitHub Actions (and local dry runs).
//
// Pure helpers (parseCommitLines, groupCommits, buildNotesPrompt,
// matchReleaseTag, releaseVersionFromTag) are exported for node:test.
// When run as a script:
//   node scripts/release-notes.mjs --version 0.2.0 [--previous-tag release-0.1.54] [--out notes.md] [--dry-run]
// Reads `git log` between the previous release tag and HEAD, asks an LLM
// (OPENAI_API_KEY, model override via OPENAI_MODEL, default gpt-4o-mini) for
// categorised markdown notes, and falls back to deterministic grouped notes
// when no API key is present or the call fails (releases never block on AI).

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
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

/** Prompt for the LLM release-notes writer. */
export function buildNotesPrompt({ version, previousTag, commits }) {
  const g = groupCommits(commits);
  const line = (c) => `- ${c.subject}${c.body ? `\n  ${c.body.split("\n").slice(0, 3).join("\n  ")}` : ""}`;
  const section = (title, list) => (list.length ? `## ${title}\n${list.map(line).join("\n")}\n` : "");
  return [
    `Write concise GitHub release notes in Markdown for Baseless ${version}.`,
    `Previous release: ${previousTag || "(none)"}.`,
    "Rules: start with a one-sentence summary; then sections `## Breaking Changes`, `## Features`, `## Fixes`, `## Other` (omit empty sections);",
    "keep each bullet short and user-facing (do not just copy commit messages verbatim); call out any workspace/migration or semver relevance;",
    "end with `**Full Changelog**: <previousTag>...<version>`-style line (use the previous tag if given).",
    "",
    "Commits:",
    section("Breaking", g.breaking) + section("Features", g.features) + section("Fixes", g.fixes) + section("Other", g.other),
  ].join("\n");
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

/** Deterministic fallback notes (no AI). */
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
  // commits so the prompt stays a sane size.
  const limit = previousTag ? [] : ["-n", "200"];
  try {
    return execFileSync("git", ["log", ...limit, range, `--format=${format}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return "";
  }
}

async function aiNotes({ version, previousTag, commits }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const prompt = buildNotesPrompt({ version, previousTag, commits });
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: "You write clear, honest release notes for a desktop notes app. Never invent features not present in the commits." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text.trim() + "\n" : null;
  } catch {
    return null;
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
  if (!version) { console.error("usage: release-notes.mjs --version X.Y.Z [--previous-tag TAG] [--out FILE]"); process.exit(2); }
  const previousTag = arg("--previous-tag");
  const out = arg("--out");
  const commits = parseCommitLines(readGitLog(previousTag));
  const ai = process.argv.includes("--no-ai") ? null : await aiNotes({ version, previousTag, commits });
  const notes = ai || fallbackNotes({ version, previousTag, commits });
  if (out) writeFileSync(out, notes);
  else process.stdout.write(notes);
  console.error(`release-notes: ${commits.length} commits, ${ai ? "AI" : "fallback"} notes${out ? ` → ${out}` : ""}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
