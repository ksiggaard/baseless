# ADR-0025: Versioned workspace database migrations with a blocking data-loss warning

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Baseless stores user data in the workspace's source-of-truth files
(`workspace.json`, `log/*.ndjson`, `docs/*.md`, `assets/`, `attachments/`).
The local SQLite index (`local/index.sqlite`) is disposable and rebuilt from
those files (ADR-0001), so index schema changes are automatic and cannot lose
user data.

Future releases may change the on-disk workspace format. Such a change needs
a bundled migration that rewrites existing workspaces safely, and users must
be warned before it runs because a migration can potentially change or remove
data. Users may also skip releases, so the latest build must carry every
migration, not only the one added by its immediate predecessor. Conversely,
releases that do not change the format must not show a migration warning.

## Decision

- **Registry**: `core/src/migrations.rs` owns `Migration { version,
  app_version, title, description, data_loss_risk, run }`. Versions are
  strictly increasing positive integers; migrations are appended, never edited
  or removed. Every build bundles the full ordered list
  (`builtin_migrations()`), so a client that skipped releases still applies
  every migration newer than its workspace.
- **Tracking**: `workspace.json` gains `"schema_version": N` (absent = `0`).
  Each migration updates the workspace files via `run(&Path)`; only after it
  succeeds does the runner persist the new `schema_version`. A failed
  migration stops immediately and leaves the last successful version, so a
  retry resumes at the failing migration. Fresh workspaces are stamped with
  the latest version without running migrations and never warn.
- **Which changes require a migration**: any release that changes the
  structure or semantics of workspace source files (`log/` ops, frontmatter
  fields/shapes, `workspace.json` fields that need rewriting, asset paths)
  must add a `Migration` in the same release. Releases that only change the
  disposable SQLite index, UI or app code need no migration and show no
  warning. Index schema changes stay in `db::open` and are not user
  migrations.
- **Core protocol**: `workspace_migrations` (read-only) returns
  `{ schema_version, latest, newer, pending: [{version, app_version, title,
  description, data_loss_risk}] }`. `workspace_migrate` applies all pending
  migrations in order and is rejected in read-only workspaces; `fresh: true`
  stamps a newly created workspace with `latest` without running migrations;
  `dry_run: true` copies the workspace (excluding disposable `local/`) to a
  temporary directory, applies the pending migrations there and reports the
  versions that would apply without touching the original (allowed even in
  read-only workspaces). The shell uses `pending` only; when it is empty no
  warning is shown. A workspace `schema_version > latest` sets `newer: true`
  and cannot be opened by this build.
- **Shell / UI**: `openRoot` queries `workspace_migrations` before recording
  `last_client` (so cancelling leaves the workspace openable by the old app).
  If migrations are pending, the renderer shows a blocking, non-dismissible
  full-screen dialog *before* ingesting/loading the workspace: it identifies
  the workspace as stale (last used by an older app version), asks whether to
  upgrade it, lists each migration (version, introducing app version, whether
  it may affect data), and warns that "Possible data loss" may occur.
  Buttons are **Quit Baseless**, **Back up workspace** (copies the workspace
  folder next to itself as `<name>-backup-YYYYMMDD-HHMMSS` via
  `electron/workspace-backup.js`, skipping `local/`), **Dry run** (runs the
  sandboxed copy via `workspace:dry-run`) and **Upgrade workspace**
  (`workspace:migrate` runs the migrations, updates `last_client`, and the
  renderer reloads the workspace). A read-only workspace shows the warning
  without the upgrade action. Migration completion never advances
  `schema_version` past a failed step. `scripts/migrate-workspace.mjs`
  (`npm run migrate:workspace -- --root <folder>`) offers the same dry-run
  (default) and `--apply` (auto-backup) flow from the command line.
- **Bundled guide**: `docs/guide/workspace.json` carries the current
  `schema_version`; a Rust test compares it with
  `latest_version(builtin_migrations())` so a release adding a migration
  updates the guide too.

## Consequences

- Positive: upgrades preserve user data through explicit, testable,
  resumable migrations; skipped releases are handled by the bundled list;
  destructive migrations are front-and-center before any workspace use; users
  are not nagged when a release has no format change.
- Costs: migration authors must make `run` as retry-safe as practical and add
  tests plus guide updates; the Shell waits on one extra core request per
  workspace open; read-only workspaces with pending migrations cannot be
  migrated (the modal explains and blocks).
- Invariants: `validate()` rejects duplicate/out-of-order versions; applying
  runs only versions `> schema_version` in ascending order; retries skip
  already-stamped versions; no pending migrations means no warning.

## Alternatives considered

- **Warn on every app update** — rejected: noisy and wrong when no format
  change ships; warnings must correspond to actual pending migrations.
- **Store only the previous migration version (deltas)** — rejected: skipped
  releases would lose intermediate transformations; every build bundles all.
- **Use the disposable SQLite index for migrations** — rejected: it can be
  deleted/rebuilt and cannot safely transform workspace source files.
- **Run migrations silently on open** — rejected: transformations that may
  affect data must be explicitly confirmed after a backup.
