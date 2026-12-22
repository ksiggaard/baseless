# ADR-0027: In-app three-way merge editor and paused-merge safety

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

The first Git conflict resolver (ADR-0026) offered whole-file **Use local**,
**Use remote**, **Keep both** and a raw manual textarea starting from the
local side. That made it hard to see and combine non-overlapping changes.
Two failure modes also appeared in use:

- Triggering another Git operation (e.g. Pull) while a merge was paused ran
  `commitPending()` → `git add -A` → `git commit`, committing the
  working-tree file **with conflict markers** into the merge commit. For a
  page, markers inside YAML frontmatter make `scan_docs` skip the page, so
  it appears lost.
- Manual resolutions were written without app-level validation; bad
  frontmatter, invalid `workspace.json`, or a log segment with a stale
  body checksum could silently hide/quarantine content on reload.

Database edits are immutable per-node `log/*.ndjson` segments and normally
merge cleanly; a Git conflict on a log segment needs segment-level choices
rather than line-level merging.

## Decision

- **Text conflicts get an in-app three-way merge editor** (`Merge editor…`
  for pages, `workspace.json` and other text; not binary files, log segments
  or delete/modify conflicts). `listConflicts` now returns the base text as
  well as local/remote.
- **Pure merge model.** `electron/renderer/merge-model.js` splits lines
  preserving newlines, runs a Myers line diff against the base for each side,
  auto-merges non-overlapping edits (including identical edits), and groups
  overlapping edits into independent conflict sections with Base/Local/Remote
  text. Per-section choices are `local`, `remote` or `both`; `both` joins
  local then remote without gluing lines. Unchosen sections render as
  Git-style markers only inside the dialog; the merged result textarea is
  editable and choices rebuild it from the model.
- **Never commit markers.** While a merge is paused, `commitPending`,
  `pullWorkspace`, `pushWorkspace`, `syncWorkspace`, `mergeBranch`,
  `createBranch` and `checkoutBranch` return the paused conflict state
  (re-opening the resolver) instead of staging/committing. Manual save
  rejects content containing `<<<<<<<` / `>>>>>>>` markers.
- **App-level validation on save.** Pages must keep `---` YAML frontmatter
  with an `id` and no duplicate top-level keys; `workspace.json` must parse
  as a JSON object; log segments must have a JSON header with `segment_id`,
  valid JSON ops, and a `sha256` header matching the body (otherwise ingest
  would quarantine the file). Log and binary conflicts keep segment/file-level
  **Use local** / **Use remote** / **Keep both** choices; log **Keep both**
  assigns the copy a fresh `segment_id` so both replay.

## Consequences

- Positive: users can combine non-conflicting changes and resolve only the
  overlapping sections, with automatic merges visible and editable; conflict
  markers cannot leak into commits; invalid page/workspace/log resolutions
  fail with an explicit error instead of disappearing or quarantining.
- Costs: merge editor is line-based text, not a rendered markdown semantic
  merge; YAML frontmatter is resolved as lines (duplicate-field validation
  catches the common "Use both on a field" mistake). Log conflicts still
  require segment-level choices or a checksum-valid manual edit.
- Invariants/tests: `test/merge-model.test.ts` covers diff3 auto-merge,
  conflicts, insert/insert, delete/modify, add/add, per-section choices,
  marker detection and eligibility; `test/git-workspace.test.ts` covers
  paused-merge blocking (including `commitPending`), base text exposure,
  page/workspace/log manual validation and keep-both log resolution.

## Alternatives considered

- **Git conflict markers written into workspace files** — rejected: markers
  in YAML frontmatter break page discovery and inline markers in markdown
  are not app-aware.
- **Whole-file conflict choices only** — rejected: loses non-overlapping
  concurrent edits and forces manual copying.
- **External Git mergetool only** — kept possible later as an option, but
  not required for the default desktop flow and adds external dependencies.
- **Line-level merge for database log segments** — rejected: segments are
  checksummed immutable frames; merging frames at line level can invalidate
  the checksum or duplicate `segment_id`. Segment-level **Keep both** with a
  fresh id preserves both sets of ops.
