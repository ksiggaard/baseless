# Local-network web sharing & live-session foundation — Design

**Date:** 2026-12-29
**Size:** large (core safety hardening + Electron-main HTTP server, auth/session/policy layer, narrow browser client, SSE foundation, settings/UI, guide, ADRs)
**Deciders:** Kasper (project owner), implementation agent
**Status:** proposed

## Intent

Let the running Baseless desktop app optionally serve a small, explicitly
scoped web experience on the local network so another device's browser can
open a shared link, enter a name (and password when set), and view/edit only
the pages or databases the host shared. The machine running Baseless is the
server; nothing is exposed to the internet.

Two constraints shape the design:

1. **It will be used rarely, so it is opt-in, session-scoped and off by
   default.** No listener exists unless the user starts a sharing session in
   the open app. Links, sessions and shares die when the session stops.
2. **It must be safe and extensible, not a generic remote-control proxy.**
   File integrity has to be at least as strong as the desktop app's own, and
   the architecture must leave clean seams for a later quiz module where
   Baseless acts as the TV/host screen and server for many simultaneous live
   client connections (phones joining, answering, reconnecting). The quiz
   itself is not part of this work; the session/transport/live-event foundation
   it needs is.

The stated future goal is a quiz module with Baseless as host and server for
multiple live connections; this spec prepares that path without building quiz
domain logic now. If that is not wanted, the live-session slices (§9 slice 6)
can be omitted without changing the sharing safety model.

## What exists today

- **Single-writer core.** Electron main owns one `baseless-core` child process
  per workspace (`electron/core-client.js`); requests are NDJSON lines over
  stdio and the core handles them sequentially. Multiple desktop windows share
  this one process. MCP (`--mcp`) can be a second process with opt-in write
  tools (ADR-0035/0117), which is the only current multi-process write case.
- **Safe source-of-truth format.** Append-only checksummed op-log segments,
  idempotent/quarantining ingest, disposable SQLite index (ADR-0001/0006).
  Pages are markdown files; recent edits added optimistic concurrency with
  content hashes and `save_page { base_hash }` (ADR-0118), and moved volatile
  edit metadata to `.baseless/page-meta.json` (ADR-0028).
- **Boundaries already in the core.** Read-only workspaces, locked
  pages/databases, private items (inherited), overlay gate and the protocol
  command allowlist live in `protocol.rs`/`create.rs`/`privacy.rs`. The core
  enforces them for every caller.
- **Existing weaknesses relevant to a second writer.** `save_page`,
  `create_page` and other doc writes use direct `fs::write` (not atomic
  replace); there is no cross-process workspace write lock; `db::open` sets
  WAL but no `busy_timeout`. Attribution is process-global (`set_author`) plus
  local `last_edited_by` metadata; op-log ops have only install `node_id`.
- **Desktop change plumbing.** The workspace watcher debounces synced file
  changes and broadcasts `workspace:file-changed` / `git:local-change` to all
  windows (`electron/workspace-watch.js`); renderers already auto-reload clean
  views and enter the conflict flow when dirty (ADR-0118).
- **No accounts, roles, TLS or HTTP API.** MCP deliberately uses stdio and no
  listening port (ADR-0035); there is no user/identity store in the workspace
  or in the app.

## Goals

- Start/stop an explicitly configured LAN HTTP server from the open app;
  never auto-start, never listen while closed, never bind a wildcard address
  in v1.
- Share specific pages (read/write) and databases (read/write, cell/row
  editing only) with per-session unguessable links.
- Join screen asks for name and, when configured, a shared password; sessions
  are memory-only, expiring, CSRF/Origin/Host protected and rate-limited.
- Every web edit goes through the one running core and its existing guards;
  page edits require `base_hash`; no web action can write files directly or
  call arbitrary core commands.
- Record who made which web edit in server-local audit metadata without
  changing synced op-log format or clobbering desktop attribution.
- Make page writes atomic and serialize mutations across processes so a second
  core (e.g. MCP writes) cannot interleave with the app/web core and corrupt
  source files or chain bookkeeping.
- Provide a tested generic session/share/event foundation (SSE change
  notifications, connection caps, backpressure) that a later quiz host/room
  feature can build on, without shipping any quiz UI or domain model now.
- Keep local-only workspaces and users who never enable this completely
  unchanged.

## Non-goals

- Internet exposure, port forwarding, public tunnels, third-party hosting or
  cloud relay.
- TLS/certificates in v1 (plain HTTP on the LAN with an explicit warning; a
  reverse proxy or future TLS option can be added later).
- User accounts, persistent profiles, per-user ACLs, admin roles, or sharing
  with users who are not currently on the LAN.
- Serving the full Electron renderer in a browser, or editing workspace
  structure/settings/Git/AI/MCP/S3 from the web.
- File/asset uploads, asset management, page/row/column deletion, schema
  mutation, raw SQL (`query`) or snapshot/export from the web.
- A headless/standalone server; the desktop app and its core must be running
  and open on the workspace.
- Implementing quizzes, questions, scoring, rooms or player accounts (seams
  only).
- Persisting share links across server sessions.

## Threat model and safety boundaries

Assume the LAN has untrusted devices and users, browsers may be hostile or
compromised, and any web input can be maliciously crafted.

| Risk | Boundary |
| --- | --- |
| File/op-log corruption from concurrent writers | One core process serializes all app+web commands; cross-process core mutations take an OS advisory workspace lock; page writes are atomic temp+rename; SQLite gets `busy_timeout`. Web server never opens workspace files/SQLite itself. |
| Silent clobber of a desktop edit | Web page saves must send `base_hash`; stale hash returns a conflict and writes nothing. Database cell edits keep existing LWW op semantics. |
| Broad remote control | No generic protocol proxy and no raw SQL. Fixed route → fixed core-command capability table; only explicitly shared page/database ids; no delete/schema/settings/workspace/asset/MCP/AI commands. |
| Privilege escalation via private/locked/read-only | Share creation refuses private items; every core call carries `exclude_private: true` and responses/requests re-check visibility; core enforces locks/read-only independently. |
| Credential theft / guessing | Per-install salted `scrypt` password hash (never syncs, never sent to renderer/web); 256-bit opaque session cookie (`HttpOnly; SameSite=Strict`), memory-only; join rate limiting and temporary per-IP backoff; constant-time compare. |
| Cross-site requests / DNS rebinding | Same-origin only, no CORS, `Origin` + session CSRF token required on mutations, strict `Host` allowlist (`<configured-ip>:<port>` only), `Referrer-Policy: no-referrer`, conservative CSP, no external resources. |
| Stored XSS from shared content | Browser client renders markdown with raw HTML disabled and an allowlisted link/media scheme; strict CSP (`script-src 'self'`); no inline scripts; asset responses only for referenced safe media with `nosniff` and no active types. |
| Network snooping on LAN | Explicit warning that HTTP/password/link/cookie are unencrypted on the LAN; single-interface bind; write permission requires a password; log redaction of tokens/passwords; no internet binding. |
| Resource exhaustion / many connections | JSON body and response caps, pagination/row limits, per-session and per-IP request rate limits, bounded sessions and SSE connections, heartbeat and slow-consumer disconnect, idle server auto-stop. |
| Stale/leaked share links | Shares and tokens are in-memory per server run; stop/restart, workspace switch/close or app quit invalidates every link and session. |
| Secrets/audit leaking via Git | Config, password hash, sessions, shares, audit and any future quiz runtime data live only under `<userData>/baseless/` or workspace `.baseless/` (already ignored/never synced); `workspace.json` holds only non-secret policy booleans. |

## Decisions

### 1. Single-writer ownership and server lifecycle

- **Server lives in Electron main**, as a new module under
  `electron/web-server/`, using Node's built-in `node:http` (no new runtime
  dependency). It routes every workspace read/write through the existing
  `core.request(...)` on the one running `CoreClient`. It never imports `fs`
  for workspace content (except reading the server's own config), never opens
  SQLite, never spawns a core, and never touches `docs/`, `log/`, `assets/`,
  `attachments/` directly.
- **Default-off gates (mirrors MCP):**
  - app-wide `webServerEnabled` in per-install `ui-prefs.json`, default
    `false`;
  - per-workspace `allow_web` in `workspace.json`, default `false`, toggled by
    a new workspace command and synced with Git;
  - per-workspace `allow_web_writes` in `workspace.json`, default `false`
    (also requires `allow_web`), synced with Git;
  - even with gates on, the listener starts only from an explicit **Start
    sharing** action in the workspace **Share on LAN** dialog — no auto-start
    and no resume on app launch.
- **Lifecycle:** starting requires an open, non-broken workspace and all three
  gates; stopping is explicit, and the server also stops (and invalidates all
  sessions/shares) on workspace switch/close, `allow_web` becoming false, app
  quit, or an idle timeout (configurable, default 15 min with no HTTP request;
  an active authenticated SSE client counts as activity for its lifetime).
  A persistent in-app indicator shows while listening; the dialog lists active
  shares/connections and has **Stop sharing**.
- **Interface binding:** enumerate non-loopback LAN interface addresses; the
  host picks one explicitly (IPv4 or IPv6). `0.0.0.0` / `::` are not offered
  and are rejected. Default port `47860` (configurable); if the port/address
  is unavailable, startup fails clearly (no silent fallback). The URL shown is
  `http://<address>:<port>/s/<share-token>`.
- **No TLS in v1:** plain HTTP; the start dialog and guide state clearly that
  traffic (including the password and links) is visible to the local network
  and that this must only be used on a trusted LAN. Cookies use `HttpOnly;
  SameSite=Strict` (no `Secure` because HTTP) plus CSRF tokens and Origin/Host
  checks.

### 2. Auth, sessions and names

- **Server config** in `<userData>/baseless/web-server.json` (directory/file
  permissions restricted where supported; never inside the workspace):
  ```json
  {
    "v": 1,
    "port": 47860,
    "bindAddress": null,
    "idleStopMinutes": 15,
    "maxSessions": 32,
    "maxEventStreams": 64,
    "passwordAlgo": "scrypt",
    "passwordSalt": null,
    "passwordHash": null
  }
  ```
  `bindAddress` is remembered as a hint but must still be explicitly chosen at
  start. The plaintext password is never stored or returned; changing or
  clearing it invalidates all sessions. Uses Node `crypto.scrypt` +
  `crypto.timingSafeEqual` + `crypto.randomBytes` (built-ins only).
- **Password is optional for read-only sharing; required for any write
  share.** If no password is set, the join page warns “open on your local
  network” and all shares are forced read-only. To allow editing, the host
  sets a server password (shared by all web users in v1). The name field is
  required, trimmed, length-limited (1–64 visible chars); it is a session
  display identity, not authentication. Duplicate names are allowed and
  distinguished by session id.
- **Join flow:** `GET /s/<token>` renders the join page (name + password if
  set). `POST /api/join` verifies rate limit → password hash → creates an
  in-memory session bound to this server run (id, actor name, created/last-seen,
  expiry default 12 h, CSRF token) and sets the opaque session cookie
  (`Path=/`, `HttpOnly`, `SameSite=Strict`). Logout deletes the session.
- **Request middleware** on every route: strict `Host` equals
  `<bindAddress>:<port>` (blocks DNS rebinding), no CORS headers, same-origin
  `Origin` check on mutations, session lookup/expiry, CSRF header/token check
  on all mutating requests, basic security headers (`CSP`, `X-Content-Type-
  Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  `frame-ancestors 'none'`). Failed joins rate-limit per IP with temporary
  backoff; global join and request caps bound abuse.
- **Layered for later accounts:** auth is a small interface
  (`AuthProvider` → `join`, `verify`, `logout`) with only the shared-password
  provider in v1. A later quiz/account provider can own server-local users and
  roles without changing shares, policy or transport.

### 3. Shares, capabilities and the narrow API

- **A share is created in the app** by picking one page or database and a
  permission (`read` / `write`). Creation rejects private items (and anything
  under a private ancestor), locked items may be shared read-only (core still
  rejects edits), and write shares require the workspace write gate and a
  server password. Each share gets an in-memory random 128-bit token
  (`/s/<token>`), `kind: "page" | "database"`, `targetId`, `permission`,
  `createdAt`. Nothing persists; stopping the server invalidates all tokens.
- **No generic core proxy.** Routes map to a fixed capability table in
  `electron/web-server/policy.js`; unknown commands/routes are rejected before
  reaching the core. Only these core commands are reachable in v1:

  | Web capability | Core command | Restrictions |
  | --- | --- | --- |
  | page read | `page` | id must equal the share's page id; response sanitized to content fields |
  | page write (`write` + gate + password) | `save_page` | id fixed to share; `base_hash` required; only `title`, `body`/`blocks` accepted; no arbitrary property overrides, no create/delete |
  | database read | `table` | tableId fixed to share; bounded `limit`/pagination; no `raw` SQL view access beyond the sanitized table projection |
  | database cell write (`write` + gate + password) | `set_cell` | row must belong to the shared table; only scalar/select/set/relation edits on existing columns; no delete/schema/column-config |
  | row add (`write` + gate + password) | `add_row` | optional in v1 if kept, limited to the shared table; actor recorded |

  Every call carries `exclude_private: true`, and the policy layer checks the
  returned item's effective private/locked state before responding or writing.
  `query`, `workspace_*`, `set_*`, `delete_*`, `create_page`, `add_column`,
  `update_column`, assets/uploads, `export_snapshot`, `ingest`, compaction,
  Git, S3, AI and MCP commands are never exposed.
- **Response shaping:** return only display fields needed by the browser client
  (id/title/body/blocks/content_hash/lock flags for pages; safe column defs
  and rows for tables). Never return workspace root paths, node ids, `query`
  results, local metadata internals, stack traces or raw core errors;
  diagnostics go to main-process logs.
- **Assets:** phase 1 serves only referenced image/media files from
  `assets/`/`attachments/` via a share-scoped endpoint that resolves paths
  through existing safe path helpers, checks the path is referenced by shared
  content, rejects active types (HTML/SVG/JS) and inconsistent types, sets
  `nosniff`, and never lists directories. Missing S3 on-demand files may use
  the existing `ensureLocalFile` path in main if added later; uploads are out
  of scope.
- **Request limits:** JSON bodies capped (256 KB), page/table payloads and row
  counts bounded, request timeouts, per-session/per-IP rate limits. Malformed
  input returns a generic 4xx.

### 4. Write safety, concurrency and attribution

The existing core behaviour is preserved; these hardening changes are
prerequisites:

- **Core serialization:** all app and web mutations queue through the one core
  process, so no two app/web requests interleave inside `save_page`,
  `write_and_ingest`, or ingest.
- **Cross-process workspace write lock:** add an OS advisory exclusive lock
  (`flock`/`LockFileEx` via a small cross-platform crate or direct `libc`
  binding) on `<root>/.baseless/write.lock`, held for the full duration of
  every mutating protocol dispatch, and around `db::open` schema/migration
  work. This closes the existing MCP-writes-vs-app window and keeps
  `heads.json`/segment chains consistent. Also set SQLite `busy_timeout` (5 s)
  on open. Readers stay unlocked; the index remains disposable.
- **Atomic page/doc writes:** route `save_page`, `create_page`,
  `write_row_page_title` and other `docs/**` writes through one helper that
  writes a unique temp file in the same directory, fsyncs, and renames into
  place. Temp names stay out of `docs/*.md` ingestion and the watcher.
- **Page conflict contract:** web saves always send `base_hash`; missing or
  stale hashes return HTTP 409 with current hash and content (or a conflict
  payload) and write nothing. The browser keeps its draft locally and offers
  Reload/retry after reviewing; no silent overwrite. Desktop windows receive
  the normal `workspace:file-changed` reload/conflict flow; the web client
  refreshes via SSE change notifications (§5).
- **Attribution without synced format changes:**
  - Add an optional `actor` string argument to the small allowlisted mutating
    commands (`save_page`, `set_cell`, `add_row`). When present, the core uses
    it for that call instead of the process-global `set_author`/`current_user`
    (notably local `last_edited_by` in `.baseless/page-meta.json` and a new
    row page's `created_by` if reachable); absent behaviour is unchanged, and
    the web server always supplies it. No op-log field or workspace format
    change (existing op `node_id` stays the install identity).
  - Append-only server-local audit
    `<workspace>/.baseless/web-audit.ndjson` records join/logout/rate-limit,
    share add/remove, stop, and every web mutation with timestamp, actor,
    session id, share kind/target, command, content hash where applicable and
    ok/error — never passwords, tokens or page bodies. Bounded size/rotation;
    local only, never synced.
- **Read-only/locked/private remain core-enforced.** Even if the policy layer
  had a bug, the core rejects writes to read-only workspaces and locked
  items; private items are filtered/refused at the web boundary and never
  shared.

### 5. Live-session foundation (for the later quiz host/TV mode)

- Build the generic pieces now, with no quiz domain:
  - **Session registry + EventHub** in `electron/web-server/`: authenticated
    SSE endpoint `GET /api/events` sends small change notifications only
    (`{type:"changed", kind, id}` for shared resources, `server-stopping`),
    with heartbeat comments, per-session subscription filters (only events for
    that session's shares), bounded total streams, and slow-consumer
    disconnect/backpressure handling.
  - **Share-kind/capability registry** so `page` and `database` are entries,
    not hard-coded branches; adding a `room` kind later does not change auth,
    middleware, static serving or lifecycle.
  - **Server-local store seam:** runtime/ephemeral data belongs under
    `<workspace>/.baseless/web/` (already ignored/never synced), never in
    `log/` or `workspace.json`. No quiz schema is created now.
- **Reserved future room design (not implemented):** a room share kind with
  host/player capabilities; host view opened by the app (Electron window/TV,
  authorized by an app-generated host token, never printed in player links),
  players join via `/join/<code>` with name (optional room password), answers
  via authenticated POST, authoritative server-side state/timers/idempotent
  submissions, SSE broadcasts to many connections within configured caps,
  reconnect/resume via `Last-Event-ID`, results in `.baseless/web/` with an
  explicit later export. Quiz content itself is authored as normal workspace
  pages/slides/databases and read through the same policy/core path.

### 6. Browser client and UI

- **Browser client** lives in `electron/web-client/` (vanilla JS/HTML/CSS,
  bundled static files, no CDN and no Electron API/preload): join page,
  share-scoped page reader/editor (safe markdown rendering with raw HTML
  disabled; textarea/block editing acceptable in v1), database table read with
  inline cell editing when permitted, conflict banner for 409s, connection/
  stopped state, clear read-only indicators. Pure state/rendering helpers are
  unit-tested; server tests pin CSP/headers and sanitization.
- **Desktop UI:** Settings → Application gains a **Web sharing (LAN)** toggle
  (`webServerEnabled`, off by default) with the HTTP warning and a link to the
  bundled guide. Workspace view gains a **Share on LAN** section/card with
  `allow_web`/`allow_web_writes` toggles and a **Manage sharing…** dialog:
  choose interface address + port, set/change/clear password (required for
  write shares), Start/Stop, add/remove page/database shares with permission,
  copy link, see active session count, idle timeout, and a visible listening
  indicator. IPC handlers in main expose only these operations to the
  renderer; no web request can reach IPC or settings.

### 7. Workspace metadata, migrations and docs

- `workspace.json` gains optional `allow_web` and `allow_web_writes` (both
  default `false` when absent) with workspace commands
  `workspace_set_web` / `workspace_set_web_writes`, allowed in read-only
  workspaces like other workspace meta (preserving unknown fields). No
  workspace migration is required: missing fields default safely and existing
  workspaces are unchanged.
- Guide updates in the implementation change: new page(s) covering LAN web
  sharing (start/stop, gates, password/name, links, what is shareable,
  HTTP/no-internet warning, audit/attribution, live-event limits), workspace
  settings page (`allow_web` toggles), Settings page (app gate/port), and
  `07-commands.md` for `workspace_set_web`/`workspace_set_web_writes`, the
  optional `actor` argument, and any new commands; bump guide/app version per
  ADR-0009.
- ADRs to record when implementing: one for the opt-in single-writer LAN web
  server + share-scoped API/gates/lifecycle; one for atomic page writes +
  cross-process workspace write lock; one for per-request optional `actor`
  attribution and server-local audit (supersedes/extends the process-global
  author note in ADR-0028). A later quiz room feature gets its own ADR.

## Approaches

- **Electron-main HTTP server calling the existing core** (chosen): single
  writer, reuses all core guards, desktop sync/conflict flows just work, dies
  with the app/workspace. Alternative **separate core/server process** —
  rejected: duplicate writers, index/heads/SQLite races, and a longer-lived
  listener than intended.
- **Explicit share links + narrow route→capability policy** (chosen): least
  privilege and testable allowlist. Alternatives **generic protocol proxy**
  (rejected: exposes `query`, settings, deletes, paths) and **rendering the
  existing Electron renderer over IPC** (rejected: preload/Node surface and
  large refactor).
- **Shared password + name sessions in memory** (chosen for rare use): minimal
  credential store and no accounts to manage. Alternatives **no auth** (write
  requires password; read-only can run open with warning), **per-user accounts**
  (deferred; layered behind `AuthProvider`), **stored passwords in
  `workspace.json`** (rejected: syncs secrets).
- **SSE change notifications + POST mutations** (chosen foundation): built-in
  Node, same-origin, simple backpressure, enough for many quiz players; a
  later room feature can add finer event payloads without WebSocket dependency.
  WebSocket support deferred if truly needed later.
- **Atomic writes + OS advisory write lock + single core** (chosen): makes
  concurrent desktop/web/MCP writes safe without changing the op-log format or
  making SQLite authoritative.
- **Ephemeral shares/links per server run** (chosen): no stale credentials on
  disk; re-sharing after restart is a deliberate act. Alternative **persisted
  links** rejected for safety.
- **Plain HTTP on explicit LAN address with warning** (chosen v1): avoids
  certificate UX and new deps for rare trusted-LAN use. Alternatives **TLS
  self-signed/reverse proxy** deferred; **internet exposure** rejected.

## Left to the builder

- Exact default port and config field names (keep the shape and defaults
  above), and which small cross-platform lock crate/binding to use (prefer
  existing transitive `libc` or a tiny direct dependency; record in ADR).
- Browser editor fidelity: plain markdown textarea vs block editor; minimum
  is title/body editing with safe rendering and conflict handling.
- Whether optional `add_row` ships in the first release or is deferred until
  after page/cell editing.
- Exact rate-limit numbers, idle default, body/row caps and SSE heartbeat
  intervals (bounded, configurable where useful).
- Visual design of Share dialog/status indicator and browser client within
  theme tokens (browser client uses a calm standalone light/dark style, not
  Electron theme IPC).

## Implementation slices

1. **Core safety:** atomic doc writes helper; OS advisory workspace write lock
   around mutations/open; SQLite `busy_timeout`; optional per-request `actor`
   on `save_page`/`set_cell`/`add_row`; Rust tests for atomicity, lock
   contention (two processes/connections), attribution, unchanged op-log and
   existing suites green.
2. **Pure web modules + tests:** config/password hashing, session store,
   CSRF/Origin/Host checks, rate limiter, share registry/token hashing,
   policy capability matrix, response sanitizers, audit writer/redaction,
   EventHub caps/backpressure, workspace gate normalization — all node:test
   without Electron.
3. **HTTP server + lifecycle in Electron main:** server start/stop, interface
   enumeration/validation, routes, static client, SSE endpoint, gates/workspace
   switch/quit/idle teardown, config persistence; integration tests over real
   loopback HTTP (server accepts an explicit test bind host) with a stub core
   and policy-denial matrix; verify real-core run on `samples/acme`.
4. **Browser client:** join/password/name, shared page view/edit with conflict
   handling, shared database table/cell edit, read-only states, CSP/sanitization.
5. **Desktop UI + IPC:** app gate, workspace toggles/command, Share dialog
   (start/stop, password, shares, links, status), preload/typecheck, guide.
6. **Live foundation:** change-notification SSE wired to shared resource
   changes with multi-client/backpressure/limit tests (no quiz domain).
7. **Docs + verification:** guide pages/command reference, ADR(s) + index,
   bundled guide version bump, `npm run test:ts`, `npm run typecheck`,
   `cargo test --manifest-path core/Cargo.toml`, `node --check electron/main.js`
   / renderer, and manual app run on `samples/acme`.

## Alternatives considered

- **MCP/HTTP generic bridge:** exposing the NDJSON protocol over HTTP with a
  token would be quick but gives far too much power (`query`, schema,
  workspace settings, files) and defeats the rare-use safety goal. Rejected.
- **Static snapshot/export hosting:** `export_snapshot` (ADR-0008) is
  read-only and cannot support editing or live quiz connections; useful as a
  separate feature, not this one.
- **Second core process with its own index:** rejected for concurrency and
  chain/heads safety; if a headless server is ever wanted, it needs an explicit
  single-owner lock and coordination ADR.
- **Storing users/passwords/shares in the workspace (`workspace.json` or
  `log/`):** rejected because workspace data syncs through Git; secrets,
  sessions and quiz attempts must stay server-local.
- **Auto-starting the server when the app opens:** rejected; a listener must
  be a visible, deliberate, short-lived session.
- **Binding `0.0.0.0` to “just work”:** rejected; one explicitly chosen
  interface is predictable and reduces exposure (VPN/other interfaces stay
  unreachable).
- **Attribution in op-log ops (`author` field):** rejected for v1; it changes
  synced data and compaction/replay contracts for a rare-use feature. Local
  page metadata + server-local audit cover “who edited what” without touching
  the source-of-truth format.
