# ADR-0035: Read-only local MCP server with app and workspace access gates

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

People want to use Baseless as a second brain from their AI client of choice.
MCP (Model Context Protocol) is the standard interface for AI clients (Claude
Desktop/Code, Cursor, local agents) to discover and call tools. A user-facing
CLI/TUI is not desired; the desktop app remains the primary product.

Because MCP exposes workspace content to external processes, access must be
off by default at the app level, deniable per workspace, and read-only in the
first iteration.

## Decision

- **Bundled stdio MCP server:** `baseless-core --mcp` speaks JSON-RPC 2.0 /
  MCP over stdio (newline-delimited messages). No network port is opened. It
  uses the existing core index/commands and refreshes from workspace files/log
  (`ingest`) before reads.
- **Two-level gate:**
  - App-wide `mcpEnabled` in per-install `ui-prefs.json`, **off by default**,
    toggled under **Settings → Application → MCP**.
  - Per-workspace `allow_mcp` in `workspace.json` (default `true`; explicit
    `false` disallows), toggled in the **Workspace** section and synced with
    Git via `workspace_set_mcp`.
  - Effective access = app enabled AND workspace allowed. The server checks
    both on every tool call; disabled/disallowed workspaces error clearly and
    expose no data.
- **Read-only tools in this iteration:** `list_workspace`,
  `search_workspace`, `read_page`, `read_database`, `query_sql`
  (SELECT/WITH/EXPLAIN only, with a mutation-keyword guard). Write tools are
  future opt-in work.
- **Active workspace fallback:** with no `--root`, the server starts in the
  desktop app's last active workspace (`active-workspace.json` in app data).
- **Recent workspaces:** `list_workspaces` lists recent workspaces that allow
  MCP (disallowed/missing ones are hidden); `switch_workspace` switches only
  the MCP session's active workspace by root path from that list. It does not
  change the desktop app's open/active workspace, and arbitrary paths are
  rejected.
- **Settings placement:** universal MCP switch lives in Settings; workspace
  policy lives in the Workspace section. Universal vs workspace settings stay
  separated by scope. Settings → Application → MCP also shows a copyable MCP
  client configuration generated at runtime from the resolved core binary
  path on this device, so paths differ correctly by OS/install location
  instead of a hard-coded docs example.

## Consequences

- Positive: MCP clients can read workspaces without the desktop app open;
  default-off and per-workspace deny give clear privacy boundaries; stdio
  transport avoids listening ports; read-only mode prevents external writes.
- Negative / costs: initial MCP is read-only; the server needs the bundled
  core binary path in client configuration; listing recent workspaces exposes
  their names/paths to an enabled client; per-call ingest can cost time on
  large workspaces.
- Invariants/tests: `core/tests/mcp_server.rs` pins default-off, workspace
  disallow, recent filtering/session-only switching and read-only SQL guard;
  `core/tests/workspace_meta.rs` pins `allow_mcp` policy; renderer tests cover
  the global and workspace toggles.

## Alternatives considered

- **User-facing CLI/TUI:** rejected; target users want their AI client, not a
  terminal workflow. A CLI remains only an internal/automation possibility.
- **Local HTTP server:** rejected for the first iteration; stdio has no port,
  no auth surface and is the common MCP client configuration. Live app UI
  navigation can be added later via an explicit local IPC bridge.
- **Writes in the first version:** rejected until confirmation/coordination
  with a running desktop app is designed.
- **Workspace-scoped only or app-scoped only:** rejected; privacy needs an
  install-wide off switch plus a workspace-level deny that can travel in Git.
