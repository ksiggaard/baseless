# ADR-0134: Atomic page writes and SQLite busy timeout

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent

## Context

Web sharing and concurrent desktop/MCP access increase the chance of a crash or
second writer racing page file writes and SQLite index access. Direct
`fs::write` can leave a truncated page on crash; SQLite default busy handling
can immediately fail when another process holds a write lock.

## Decision

- Route page document writes (`create_page`, `save_page`,
  `write_row_page_title`) through `create::pages::write_atomic`: write a unique
  temp file in the same directory, fsync it, then rename into place (temp files
  stay out of `docs/*.md` ingestion).
- Set a 5-second SQLite `busy_timeout` when opening the disposable index in
  `db::open`.
- Desktop and web requests share the one running core process for serialized
  mutation dispatch; server-local audit records web actors without changing the
  synced op-log format.

## Consequences

- Positive: no partial page files on crash/rename; SQLite waits briefly instead
  of failing on short lock contention; no workspace migration needed.
- Negative / costs: a cross-process OS advisory lock around all mutating
  protocol dispatches (for MCP writes vs desktop/web) is still a follow-up and
  should be added before exposing MCP writes broadly; per-request core actor
  attribution remains process-global for now (web audit records actor).
- Invariants: atomic writes keep page format unchanged; temp files are never
  indexed or synced as docs.
