# Baseless

A local-first, file-driven relational + document database with an editor-friendly UI.

Baseless builds on the work of others — see [CREDITS.md](CREDITS.md) for the
libraries and external services it borrows and their licences.

## Layout

```
core/      Rust core: reducer, SQLite materializer, NDJSON protocol server (the load-bearing asset)
electron/  Shell: main process spawns the core, preload bridge, renderer UI
src/       TS conformance oracle (reducer) — not production code
samples/   acme workspace: log/ segments + docs/*.md to open in the app
test/      TS conformance tests
```

## Run the app (Linux)

```bash
# 1. build the core (release binary)
cargo build --release --manifest-path core/Cargo.toml

# 2. open the sample workspace (or point BASELESS_ROOT at any folder)
BASELESS_ROOT=$(pwd)/samples/acme npm start
```

`npm start` is a **dev launcher** (`scripts/launch.mjs`): it selects the X11 ozone backend on Linux (the flags must be on the command line, not `app.commandLine`), and stays current while you work:

- **Renderer / preload changes** (`electron/renderer/**`, `electron/preload.cjs`) → the open window reloads.
- **Core changes** (`core/src/**`, `core/Cargo.toml`) → the release binary rebuilds and the app restarts on the new core.

Pass `--prod` to skip the watchers: `npm start -- --prod`. After editing `electron/main.js` or `core-client.js`, restart the app manually (the main process isn't hot-reloaded).

## Releases

Builds are published from tags of the form `release-X.Y.Z` (semver). Each
release carries a Linux **AppImage** (x64), a macOS **dmg/zip** (x64/arm64 as
built) and a Windows **NSIS** installer (x64), plus `SHA256SUMS.txt`.

- **Linux (AppImage)**: `chmod +x Baseless-X.Y.Z.AppImage && ./Baseless-X.Y.Z.AppImage`.
  No installation needed; you can move the file anywhere.
- **macOS**: the build is **not signed/notarized**. On first launch, right-click
  the app → **Open** (or run `xattr -dr com.apple.quarantine /Applications/Baseless.app`).
  In-app updates replace `/Applications/Baseless.app` and clear the quarantine
  attribute automatically; if automatic replacement is not possible (e.g. the
  app is running from a read-only disk image), unzip the downloaded build and
  move it to Applications, then use Right-click → **Open** once.
- **Windows**: run `Baseless.Setup.X.Y.Z.exe` (unsigned; SmartScreen may warn).

The app checks GitHub Releases once at startup (silently) and from **Settings
→ About → Check for updates**. When a newer release exists it offers to
download the build for your platform and verifies its SHA-256 against the
release's `SHA256SUMS.txt`. On Linux AppImage and macOS `.app` builds the
verified update is installed in place and **Restart & update** relaunches into
it; on Windows the verified installer is saved and shown in its folder. The
release page is always one click away.

Releases can also be built locally: `cargo build --release --manifest-path
core/Cargo.toml && npm run dist:linux`.

**Cutting a release:** bump the version (`package.json`, lockfile,
`docs/guide/workspace.json`), write the notes to `docs/releases/<version>.md`,
commit, tag `release-<version>` and push — see `docs/releases/README.md`. If no
notes file is committed, the workflow falls back to notes grouped from commit
subjects.

## Tests

```bash
npm test          # TS reducer oracle + Rust conformance/db/protocol tests
npm run typecheck
```

## Contributing / how we work

- **`docs/how-we-work.md`** — the working agreement: TDD is mandatory, how
  decisions are recorded, verification checklist, repo conventions.
- **`docs/adr/`** — Architecture Decision Records: the *why* behind formats,
  protocol semantics, libraries and deferred work. Index in
  [`docs/adr/README.md`](docs/adr/README.md), template in `docs/adr/TEMPLATE.md`.
  Add an ADR for every durable decision; never delete one, supersede it.
- `AGENTS.md` — short agent-facing pointer to the same rules.

## Workspace format & migrations

- `log/*.ndjson` — immutable, checksummed op segments (each file: a header line + op lines)
- `docs/*.md` — human-editable notes with YAML frontmatter (`id` required, `title`, `tags`, `updated_at`)
- `local/index.sqlite` — disposable SQLite index (never synced; rebuilt from files)

Releases that change the workspace format ship versioned migrations bundled
in the latest build (`core/src/migrations.rs`) and tracked by
`workspace.json` `schema_version`; skipped releases apply every newer
migration in order. When migrations are pending (a stale workspace), Baseless
shows a blocking warning about possible data loss and asks whether to upgrade
the workspace; the dialog offers **Back up workspace**, a **Dry run** on a
temporary copy and **Upgrade workspace**. The same flow is available from
the CLI: `npm run migrate:workspace -- --root /path/to/workspace` (dry run by
default, `--apply` backs up first). Releases without format changes show no
migration warning. See [ADR-0025](docs/adr/0025-workspace-database-migrations.md).

The core exposes an NDJSON request/response protocol over stdio:

```
{"id":1,"cmd":"ingest"}
{"id":2,"cmd":"view","args":{"viewId":"VIEW-1"}}
{"id":3,"cmd":"query","args":{"sql":"SELECT id, title FROM doc_ref WHERE active = 1"}}
```

Commands: `ping`, `ingest`, `query`, `view`, `tables`, `views`, `sidebar`, `page`, `table`, `create`, `save_page`, `set_icon`, `store_asset`, `clean_orphaned_assets`, `move_element`, `rename_element`, `delete_element`, `duplicate_element`, `search`, `set_cover`, `set_favorite`, `add_column`, `update_column`, `delete_column`, `add_row`, `delete_row`, `set_cell`, `compact`, `export_snapshot`.

The sidebar lists root-level **elements** only: pages (`docs/*.md`) and databases (`table` entities). Pages have a title plus arbitrary frontmatter properties, with `created_at`, `updated_at`, `created_by` and `last_edited_by` by default. `create` writes a new page file or a new log segment.
# baseless
