# ADR-0016: Release notes are written locally (`docs/releases/<version>.md`), not by an LLM in CI

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner)

## Context

ADR-0015 had the release workflow call an external LLM (`OPENAI_API_KEY`
secret) to write release notes, with a grouped-commit fallback. The project
owner has no extra LLM API keys and prefers the coding agent (which has the
full repo context when preparing a release) to write the notes locally. A
workflow-side LLM also only sees commit subjects, not the diff/ADR/test
context.

## Decision

- Release notes are a committed file, `docs/releases/<version>.md`, written
  locally before tagging (see `docs/releases/README.md` for the checklist).
- `scripts/release-notes.mjs` drops the LLM path entirely (no `OPENAI_*`
  secrets/env, no `buildNotesPrompt`). It prefers the committed notes file (or
  an explicit `--file`), and otherwise falls back to the deterministic
  grouped-commit notes. `--verify-tag` still enforces
  `release-X.Y.Z` == `package.json` version.
- The `prepare` job in `.github/workflows/release.yml` runs the script as
  before; when `docs/releases/<version>.md` exists it becomes the release body
  verbatim.
- `docs/releases/0.2.1.md` is included as the first example (written after the
  fact; the 0.2.1 release body on GitHub predates this convention).

## Consequences

- Positive: no API key/secrets, notes are reviewed before publishing and
  written with full diff/ADR context, no LLM cost or hallucination.
- Negative: a release tag without a committed notes file falls back to plain
  grouped commit subjects (still publishes, but less polished); writing the
  notes is a manual step in the release checklist.
- Invariants: `test/release-notes.test.ts` pins `notesFilePath`,
  `readNotesFile` (trim, missing/whitespace → null), `normalizeNotes`,
  tag matching and grouped fallback.

## Alternatives considered

- **Keep CI LLM with a different provider (e.g. DeepSeek)** — requires an API
  key the owner does not want to add.
- **Workflow auto-commits notes** — would need a bot commit on a tag (tag
  points at the commit without notes); unnecessary complexity.
- **Only grouped-commit notes** — simple, but low quality; committed notes
  give the agent/human control.
