# ADR-0117: MCP read expansion and opt-in write tools with two-level gates

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0035 (read-only local MCP server)

## Context

The original MCP server exposed only five read tools and one active workspace,
with a read-only guarantee gated by app-wide `mcpEnabled` and per-workspace
`allow_mcp`. The app has since gained Library, media library, saved views,
workspace stats/health/migrations and many editing capabilities. MCP clients
also needed the same capabilities without weakening the default-off privacy
and access boundaries.

## Decision

- **Read tools:** add `list_library`, `media_library`, `list_views`,
  `read_view`, `workspace_stats`, `database_health` and `workspace_migrations`
  alongside existing read tools, all using the core protocol with
  `exclude_private: true`. `list_workspaces` reports whether a workspace is
  writable for the session.
- **Write opt-in gates:** write tools are exposed in `tools/list` only when
  the app-wide `mcpWritesEnabled` preference is true (stored in
  `ui-prefs.json`, default false, separate from `mcpEnabled`). Every write
  call additionally requires per-workspace `allow_mcp_writes: true` in
  `workspace.json` (default false, toggled by `workspace_set_mcp_writes` and
  synced via Git) and rejects read-only workspaces. `mcpEnabled` and
  `allow_mcp` still gate all access first.
- **Curated write toolset:** pages (`create_page`, `update_page`), databases
  (`create_database`, `add_column`, `update_column`, column-option tools,
  `add_row`, `set_cell`, `delete_row`, `delete_column`), views (`upsert_view`,
  `set_view`, `delete_view`, `set_view_options`), elements (`rename_element`,
  `move_element`, `duplicate_element`, `set_favorite`, `set_locked`,
  `delete_element`) and sidebar/assets (`add_section`, `rename_section`,
  `delete_section`, `set_element_section`, `clean_orphaned_assets`). All calls
  go through `core_call` with `exclude_private: true`, so private items cannot
  be read or modified and `set_private` is never exposed. Tool definitions
  include MCP annotations (`readOnlyHint`, `destructiveHint`).
- **Destructive confirmation:** destructive tools require an explicit
  `confirm: true` argument in addition to MCP client annotations, preventing
  accidental deletes from bare tool calls.
- **Refresh performance:** MCP refreshes via `db::ingest_log` + `db::scan_docs`
  instead of the core `ingest` protocol command, avoiding a forced full search
  reindex on every MCP call; the search index refreshes dirty docs lazily.
- **UI and docs:** Settings → Application shows the global write switch
  (disabled until MCP is on); Workspace view shows the per-workspace write
  switch with gate hints; guide and command reference document the new tools,
  gates and command.

## Consequences

- Positive: MCP clients can inspect Library/media/views/health and (explicitly
  opted in) edit workspaces safely through the same privacy/lock/read-only
  guards as the app, without weakening default-off boundaries.
- Negative / costs: more tool surface and two more switches to keep in sync;
  write tools are still a single-process file/log write with no desktop app
  confirmation UI (clients rely on annotations + `confirm: true`).
- Invariants: `mcpWritesEnabled` defaults false, `allow_mcp_writes` defaults
  false, `set_private` is never callable via MCP, private data remains hidden
  from all read/write tool calls, destructive tools require `confirm: true`.
