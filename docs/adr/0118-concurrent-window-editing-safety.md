# ADR-0118: Concurrent window editing safety (optimistic saves, presence and merge)

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0010 (row pages), ADR-0027 (three-way merge editor)

## Context

Opening the same page in two windows (or editing it externally while open)
could silently lose data: `save_page` wrote the whole markdown file from one
window's in-memory blocks with no revision check, and the file watcher only
fed Git auto-sync. The last autosave won even when both windows edited
different paragraphs. Database rows already use op-log mutation semantics, so
pages were the primary loss risk.

## Decision

- **Core optimistic concurrency:** `read_page` and successful `save_page`
  return a `content_hash` (SHA-256 of the file). `save_page` accepts optional
  `base_hash`; when present and stale it returns
  `{conflict:true,error,expected_hash,current_hash,current}` without writing.
  Callers omitting `base_hash` keep legacy behavior. Core internal callers and
  MCP `update_page` pass the loaded hash when editing existing pages.
- **Renderer conflict handling:** every page save goes through
  `savePageRequest`, which injects the last known hash, stores the new hash on
  success, and on conflict pauses autosave, saves the local draft in
  localStorage, and opens a conflict dialog with **Reload from disk**, **Save
  as conflict copy**, **Overwrite with my version** and **Merge…**. Resolved
  saves clear the draft; reloading a page recovers an unresolved draft.
- **External-change notifications and auto-reload:** the main workspace watcher
  broadcasts `workspace:file-changed` to all windows in addition to its Git
  change event. For the open page, the renderer re-reads the page when its
  `docs/<path>` changes and its current hash differs: clean views reload and
  toast; dirty views enter the same conflict flow instead of overwriting.
- **Presence warnings:** windows report their open page ids via
  `window:set-pages`; the main process broadcasts `window:other-pages` per
  window (pure `electron/window-presence.js`). The page shows a presence
  banner when the page is open in another window and a conflict banner when
  unresolved.
- **Block-level three-way merge:** `electron/renderer/page-merge-model.js`
  merges base/local/remote `{title, blocks}` at block level using one-line JSON
  block records and the existing three-way line merge, then offers per-block
  choices local/remote/both and title choices in a merge dialog. Runtime
  `__uid` keys are stripped; unresolved conflicts cannot be applied.

## Consequences

- Positive: concurrent page edits no longer silently clobber; losing local
  work is preserved as a draft or conflict copy; clean views converge
  automatically; presence warnings make two-window editing visible; disjoint
  block edits merge automatically.
- Negative / costs: conflict/shift UI state adds complexity; localStorage holds
  drafts per workspace/page; watcher events can be noisy on large files but are
  debounced; block matching is content-based (moving/editing identical blocks
  can be conservative/conflicting).
- Invariants: stale `base_hash` never writes; conflict dialogs pause autosave;
  merge never saves unresolved conflicts or runtime ids; clean external
  changes reload without creating undo history; database conflict resolution is
  unchanged.

## Alternatives considered

- **Last-write-wins with Git recovery:** rejected; uncommitted edits are lost.
- **Whole-page lock per window:** too heavy for read-only viewing and breaks
  when a window crashes; presence warnings plus optimistic checks solve it.
- **Line-only merge:** rejected for page bodies; block-level matching preserves
  whole block syntax (tables, drawings, code) and avoids corrupting JSON
  envelopes.
