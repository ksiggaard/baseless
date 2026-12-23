# ADR-0036: Private pages/databases hidden from built-in AI and MCP

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Locked pages/databases only prevent edits; the built-in AI assistant and the
MCP server could still read them, search them, read their rows and query them
via SQL. Users need a clear way to keep specific pages/databases away from AI
providers and external MCP clients while still using them normally in the app.

Because MCP is also used by the in-app assistant's tool layer, privacy must be
enforced in the shared core request path rather than only in one client.

## Decision

- **Separate “Private” flag**, distinct from Lock:
  - Pages store `private: true` in frontmatter.
  - Databases store `private` in table metadata (sync log table upsert;
    local index column `tables.private`).
  - `set_private` toggles it; allowed on locked elements like `set_locked`,
    but always human-only (AI/MCP calls cannot toggle it).
- **Inheritance**: privacy is effective, not just local. Child pages inherit
  from private pages/databases; a private database makes all its rows/row
  pages private; row pages inherit from their owning database. `PrivacySet`
  computes effective page/table/row sets from active doc metadata, table
  metadata and row links.
- **Enforcement mode**: AI and MCP callers mark requests with
  `exclude_private: true`. The core (`privacy::guard_ai_request` and response
  filters) then:
  - rejects direct reads/mutations targeting private pages, databases, rows,
    columns, views or parents as “not found” (no existence leak);
  - filters private items out of `sidebar`, `library`, `tables`, `search`,
    `table` rows/counts/views and page results;
  - redacts row-page relations/rollups/formulas that could reveal private
    data; hides relation/rollup/formula cells in table responses when private
    data exists;
  - refuses `query` (raw SQL) and `view`/`eval_formula`/`export_snapshot`
    while the workspace contains any private item, because the SQLite index
    has no row-level privacy policy;
  - filters private hits/values when rebuilding the search index so search
    snippets never embed private row data in public database docs.
- **Built-in AI client**: `aiRequest` adds `exclude_private: true` to every
  tool request (reads and mutations); `buildAiContext` removes private items
  from sidebar/tabs/library/rows and replaces a private current page/database
  with a redacted `{kind,id,private:true}` context (no title/content/
  selection). The assistant panel shows a “Private item — hidden from the
  assistant” note. The model cannot see the private flag as an editable tool.
- **UI**: Page/database `⋯` and sidebar menus offer **Keep private from AI &
  MCP** / **Allow AI & MCP access**; inherited privacy is shown disabled as
  “Private (inherited from parent)”. A **Private** badge appears by the title,
  an eye-off icon in the sidebar, and a Private tag in the Library. The
  Workspace section explains that Lock is not privacy and that Private content
  still syncs with Git.
- **MCP**: the server passes `exclude_private: true` on every core call, so
  private items are not exposed through `list_workspace`, `search_workspace`,
  `read_page`, `read_database` or `query_sql`; existing app+MCP and workspace
  `allow_mcp` gates still apply first.

## Consequences

- Positive: a clear, visible, one-click privacy control; hard blocks shared
  by built-in AI and MCP; private content remains fully usable in the app;
  inheritance avoids accidental leaks via child pages/rows; raw SQL has no
  bypass while private items exist.
- Negative / costs: `query_sql` is unavailable in a workspace containing any
  private item; relation/rollup/formula values are conservatively hidden from
  AI responses; privacy is not encryption and does not stop Git sync, backups
  or OS-level access. Users wanting absolute local-only storage still need a
  separate workspace with AI/MCP off and no Git sync.
- Invariants/tests: `core/tests/privacy.rs` pins inheritance, UI flags,
  sidebar/search/table filtering, row-page hiding, SQL blocking and mutation
  guards; `core/tests/mcp_server.rs` pins MCP filtering; `test/ai-context.test.ts`
  pins context redaction; `test/privacy-ui.test.ts` pins UI wiring and menu
  labels.
