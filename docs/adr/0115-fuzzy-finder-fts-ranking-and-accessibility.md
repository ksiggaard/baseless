# ADR-0115: Fuzzy finder FTS5 search, incremental indexing and accessibility

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0108 (drawing previews), ADR-0112 (palette accessibility)

## Context

The Ctrl/Cmd+P fuzzy finder scanned every row of `search_docs` on each query,
lowercased every title/body per request, and a single mutation forced a full
workspace reindex on the next search. Ranking only scored whole-query title
substrings, snippets had no match highlighting, previews were re-fetched on
every arrow press, and the overlay lacked the accessibility work already done
for the Super tool menu.

## Decision

- **FTS5 + incremental index:** SQLite FTS5 (`search_fts`, external content on
  `search_docs`, trigram tokenizer) is kept in sync by triggers and used to
  retrieve candidate docs for tokens of 3+ characters; all-token substring
  validation/scoring remains in Rust so short tokens (1–2 chars) and existing
  result semantics are preserved. `search_dirty_docs` queues affected docs:
  `write_and_ingest` marks page/table/column/row-related docs (including nested
  row pages), while `scan_docs` stores a `content_hash` on `doc_ref` and queues
  only pages whose file content/active state changed. Searches refresh the
  queued docs (or rebuild fully when the index is empty/global dirty).
- **Ranking:** `fuzzyScore` adds exact/prefix/word-start and consecutive-run
  scoring; `rankResults` scores multi-token titles out of order and accepts
  `recentIds`/`favoriteIds` boosts. Empty queries order recents, then
  favorites, then the rest via `orderEmptyHits`.
- **Snippets/caching:** `highlightMatchSegments` highlights query tokens in
  snippets; title results render immediately from local metadata while the
  backend search runs, query results are cached per open, and previews are
  cached (plus adjacent prefetch) while the finder is open. Selection updates
  in place instead of rebuilding all rows.
- **Accessibility and fallback:** the overlay is an `aria-modal` dialog with
  combobox/listbox semantics, `aria-activedescendant`, trapped Tab focus,
  inert `#app`, polite result-count status and focus restoration. No results
  offers **Create page “query”** (also on Enter when non-empty).

## Consequences

- Positive: substring search stays fast on large workspaces, edits only
  reindex touched docs, ranking/preview feel immediate, and the finder matches
  the Super tool menu's accessibility baseline.
- Negative / costs: FTS5 trigram triggers and a `search_dirty_docs` queue add
  schema/state to the disposable local index; short queries fall back to a
  scan; previews are cached only for the current finder session.
- Invariants: all query tokens still must match (case-insensitive substring);
  private/AI filters still apply after retrieval; snippets never expose IDs or
  raw drawing payloads; dirty docs refresh before query evaluation.

## Alternatives considered

- unicode61 prefix-only tokenization: faster but drops infix substring matches.
- Rebuild-on-dirty boolean (previous behavior): simple but costly after every
  edit; dirty-doc queue preserves lazy behavior at document granularity.
