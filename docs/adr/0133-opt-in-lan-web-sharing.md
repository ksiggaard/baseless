# ADR-0133: Opt-in session-scoped LAN web sharing and live-event foundation

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent

## Context

Workspaces are local folders served by one Electron app + core process. Users
want to share explicit pages/databases with devices on the same LAN without
cloud hosting or exposing the full protocol, and want a foundation for a
future quiz host. Raw protocol proxying would expose SQL/settings/deletes;
plain HTTP has LAN snooping risk; long-lived listeners or persisted links add
exposure.

## Decision

- Add `electron/web-server/` (`core.js` pure helpers + `server.js` HTTP server)
  that runs in Electron main, uses Node's built-in `node:http`, and routes every
  workspace read/write through the existing `core.request` (no direct workspace
  file/SQLite access).
- Three default-off gates: per-install `webServerEnabled` (ui-prefs), workspace
  `allow_web`, and `allow_web_writes` (workspace commands
  `workspace_set_web` / `workspace_set_web_writes`). The listener still starts
  only from an explicit Manage sharing action on one chosen LAN interface
  (wildcard binds rejected). Stop/switch/disable/quit/idle stop invalidates
  all in-memory shares and sessions.
- Shares are explicit page/database read/write links with unguessable tokens;
  no generic proxy and no raw SQL/schema/delete/settings/Git/AI/MCP routes.
  Private items are refused/unshared; locked/read-only remain core-enforced.
- Auth uses a server-local scrypt password hash (write shares require a
  password), in-memory name sessions with HttpOnly SameSite=Strict cookie,
  CSRF token, Origin/Host checks, join rate limiting, body limits and strict
  security headers/CSP. Page writes require `base_hash` and return 409 on
  stale hashes; table cell edits are restricted to existing rows/columns.
- Add an SSE `/api/events` EventHub with per-share subscriptions, stream caps,
  heartbeats and stop events, plus server-local audit `.baseless/web-audit.ndjson`
  with no passwords/tokens/bodies.
- Desktop UI: Settings → Application switch and Workspace → Share on LAN card
  with Manage sharing dialog; browser client in `electron/web-client/` uses
  same-origin static JS/CSS with no CDN or Electron API.

## Consequences

- Positive: safe, explicit LAN sharing without server dependencies or cloud;
  desktop remains the single core owner; reusable session/event foundation.
- Negative / costs: plain HTTP on LAN and shared password in v1; native OS
  file pickers/uploads and cross-process workspace locks are follow-ups;
  browser editor is intentionally minimal (page title/body + table cells).
- Invariants: no listener when gates off/app closed; stop invalidates links;
  private content never shared; no raw protocol proxy.

## Alternatives considered

- Generic HTTP proxy over NDJSON protocol (rejected: too much power).
- Separate server process/database owner (rejected: duplicate writers).
- Persistent share links or accounts (rejected for rare-use v1).
- WebSocket/third-party server framework (deferred; Node built-ins/SSE suffice).
