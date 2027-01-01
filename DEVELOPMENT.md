# Developing Baseless

This file holds the developer-facing details that used to live in the
README. For the product overview, see [README.md](README.md), and for
contribution guidelines, the code of conduct and security reporting see
[CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
and [SECURITY.md](SECURITY.md). The project is licensed under the
[Apache License 2.0](LICENSE) (see [NOTICE](NOTICE) and
[TRADEMARK.md](TRADEMARK.md)).

Baseless builds on the work of others — see [CREDITS.md](CREDITS.md) for the
libraries and external services it borrows and their licences.

## Layout

```
core/      Rust core: reducer, SQLite materializer, NDJSON protocol server (the load-bearing asset)
electron/  Shell: main process spawns the core, preload bridge, renderer UI
src/       TS conformance oracle (reducer) — not production code
dev-workspace/  generated showcase workspace (every feature) + generator under scripts/dev-workspace/
test/      TS conformance tests
```

## Run the app (Linux)

```bash
# 1. build the core (release binary)
cargo build --release --manifest-path core/Cargo.toml

# 2. open the dev workspace (or point BASELESS_ROOT at any folder)
BASELESS_ROOT=$(pwd)/dev-workspace npm start
```

`npm start` is a **dev launcher** (`scripts/launch.mjs`): it selects the X11
ozone backend on Linux (the flags must be on the command line, not
`app.commandLine`), and stays current while you work:

- **Renderer / preload changes** (`electron/renderer/**`, `electron/preload.cjs`) → the open window reloads.
- **Core changes** (`core/src/**`, `core/Cargo.toml`) → the release binary rebuilds and the app restarts on the new core.

Pass `--prod` to skip the watchers: `npm start -- --prod`. After editing
`electron/main.js` or `core-client.js`, restart the app manually (the main
process isn't hot-reloaded).

## Tests

For a step-by-step review of the quiz experience (host + external phone player,
stage-by-stage pauses and feedback notes), see `docs/quiz-walkthrough.md` and
run `node scripts/quiz-walkthrough.mjs`.

```bash
npm test          # builds renderer features, TS reducer oracle/tests + Rust tests
npm run typecheck # TS tests/src/features + strict checkJs allowlist
npm run build:renderer # compile electron/renderer/features/*.ts to ignored .js
```

New renderer feature slices are authored in TypeScript under
`electron/renderer/features/*.ts` (ADR-0130); `npm start`/tests/packaging build
their `.js` outputs via esbuild (dev mode watches them). Existing plain JS
model modules get JSDoc types and join `tsconfig.jscheck.json` when touched;
`electron/baseless-api.d.ts` and `electron/protocol-types.d.ts` hold the
preload/core response contracts.

## Releases

Builds are published from tags of the form `release-X.Y.Z` (semver). Each
release carries a Linux **AppImage** (x64), a macOS **dmg/zip** (arm64 only,
for Apple silicon) and a Windows **NSIS** installer (x64), plus
`SHA256SUMS.txt`.

### Why the macOS and Windows builds are unsigned

The macOS and Windows builds are **not code-signed**:

- **macOS** is ad-hoc signed (`identity: "-"`) and not notarized. Removing the
  Gatekeeper warning properly requires an Apple Developer Program membership
  and a Developer ID Application certificate.
- **Windows** has no Authenticode certificate. Removing the SmartScreen
  warning requires a code-signing certificate (usually an EV certificate from
  a commercial certificate authority).

This project has no paid developer licence or signing certificate, so every
macOS and Windows release ships unsigned. The source is public and every
release includes `SHA256SUMS.txt`, so you can inspect the code and verify the
download before running it.

### Installing unsigned builds

**macOS (Gatekeeper / “Baseless is damaged” / “cannot be opened”)**

1. Open the downloaded `.dmg` and drag `Baseless.app` to `/Applications` (or
   unzip `Baseless-<version>.zip` and move `Baseless.app` there).
2. In Finder, **right-click `Baseless.app` → Open**, then confirm **Open**.
   This adds the exception and normal double-click launching works afterwards.
   On newer macOS versions you can also use **System Settings → Privacy &
   Security → Open Anyway** after the first blocked launch.
3. Alternatively, clear the download quarantine flag in Terminal:

   ```bash
   xattr -dr com.apple.quarantine /Applications/Baseless.app
   ```

The in-app updater extracts the verified zip, clears the quarantine attribute
and replaces `/Applications/Baseless.app` automatically, so you do not need
to repeat the Terminal command for in-app updates. If automatic replacement
is not possible (for example, Baseless is running from a read-only disk image
or a folder you cannot write to), quit Baseless, unzip the downloaded build,
replace the app in Applications, and use Right-click → **Open** once.

**Windows (SmartScreen: “Windows protected your PC”)**

1. Run `Baseless.Setup.X.Y.Z.exe`.
2. In the SmartScreen dialog click **More info**, then **Run anyway**.
3. If Windows refuses to launch a downloaded file, clear the Mark-of-the-Web
   in PowerShell and run it again:

   ```powershell
   Unblock-File .\Baseless.Setup.X.Y.Z.exe
   ```

In-app updates on Windows download the verified installer to
`Downloads/baseless-update/` and **Restart & update** launches it silently
with `/S --updated --force-run`; Baseless exits and the updated app reopens
when installation finishes. The installer remains in that folder as a manual
fallback.

### Update checks

The app checks GitHub Releases once at startup (silently) and from **Settings
→ About → Check for updates**. When a newer release exists it offers to
download the build for your platform and verifies its SHA-256 against the
release's `SHA256SUMS.txt`. On Linux AppImage and macOS `.app` builds the
verified update is installed in place and **Restart & update** relaunches into
it; on Windows **Restart & update** runs the verified NSIS installer silently
and reopens the app. The release page is always one click away.

Releases can also be built locally: `cargo build --release --manifest-path
core/Cargo.toml && npm run dist:linux`.

**Cutting a release:** bump the version (`package.json`, lockfile,
`docs/guide/workspace.json`), write the notes to `docs/releases/<version>.md`,
commit, tag `release-<version>` and push — see `docs/releases/README.md`. If
no notes file is committed, the workflow falls back to notes grouped from
commit subjects.

## Contributing / how we work

- **`CONTRIBUTING.md`** — contributor guide: setup, pull request process,
  testing expectations, licensing and community links.
- **`docs/how-we-work.md`** — the working agreement: TDD is mandatory, how
  decisions are recorded, verification checklist, repo conventions.
- **`docs/adr/`** — Architecture Decision Records: the *why* behind formats,
  protocol semantics, libraries and deferred work. Index in
  [`docs/adr/README.md`](docs/adr/README.md), template in
  `docs/adr/TEMPLATE.md`. Add an ADR for every durable decision; never delete
  one, supersede it.
- `AGENTS.md` — short agent-facing pointer to the same rules.

## Workspace format & migrations

- `log/*.ndjson` — immutable, checksummed op segments (each file: a header line + op lines)
- `docs/*.md` — human-editable notes with YAML frontmatter (`id` required, `title`, `tags`, `created_at`, `created_by`; changing `updated_at`/`last_edited_by` live locally in `.baseless/page-meta.json` — see ADR-0028)
- `ai/instructions.md`, `ai/memory.md`, `ai/skills/*.md` — optional workspace AI files (syncable with Git; see ADR-0031)
- `.baseless/ai/chats.json` — local AI chat transcripts (never committed); per-install AI prefs/keys and client memory live under `<userData>/baseless/`
- `local/index.sqlite` — disposable SQLite index (never synced; rebuilt from files)

Workspaces can optionally be hosted in Git from **Workspace → Git hosting**:
HTTPS or SSH remotes (with an optional referenced RSA/ed25519/ECDSA key file),
branches defaulting to `main`, pull/push/sync, branch merging and an app-aware
conflict resolver. Git settings live locally in `.baseless/git.json`;
local-only workspaces are unchanged. See
[ADR-0026](docs/adr/0026-git-workspace-hosting-and-sync.md) and
[ADR-0027](docs/adr/0027-in-app-three-way-merge-editor.md).

> **Private repositories:** GitHub reports "Repository not found" when Git
> has no credentials for a private repository. For HTTPS, configure a
> credential helper first (with GitHub CLI: `gh auth setup-git`);
> alternatively use an SSH remote with a key registered on the hosting
> account.

> **Git hosting cautions:** a Git repository might not be private — it can be
> public or visible to an organisation or collaborators. Check its visibility
> and access permissions before syncing sensitive notes. Large images and
> attachments are a poor fit for Git repositories because every version is
> kept in history and the repository size grows quickly; keep large binaries
> out of Git or use external storage/backups.

Releases that change the workspace format ship versioned migrations bundled
in the latest build (`core/src/migrations.rs`) and tracked by
`workspace.json` `schema_version`; skipped releases apply every newer
migration in order. When migrations are pending (a stale workspace), Baseless
shows a blocking warning about possible data loss and asks whether to upgrade
the workspace; the dialog offers **Back up workspace**, a **Dry run** on a
temporary copy and **Upgrade workspace**. The same flow is available from
the CLI: `npm run migrate:workspace -- --root /path/to/workspace` (dry run by
default, `--apply` backs up first). Releases without format changes show no
migration warning. See
[ADR-0025](docs/adr/0025-workspace-database-migrations.md).

The core exposes an NDJSON request/response protocol over stdio:

```
{"id":1,"cmd":"ingest"}
{"id":2,"cmd":"view","args":{"viewId":"VIEW-1"}}
{"id":3,"cmd":"query","args":{"sql":"SELECT id, title FROM doc_ref WHERE active = 1"}}
```

Commands: `ping`, `ingest`, `query`, `view`, `tables`, `views`, `sidebar`,
`page`, `table`, `create`, `save_page`, `set_icon`, `store_asset`,
`clean_orphaned_assets`, `move_element`, `rename_element`, `delete_element`,
`duplicate_element`, `search`, `set_cover`, `set_favorite`, `add_column`,
`update_column`, `delete_column`, `add_row`, `delete_row`, `set_cell`,
`compact`, `export_snapshot`.

The sidebar lists root-level **elements** only: pages (`docs/*.md`) and
databases (`table` entities). Pages have a title plus arbitrary frontmatter
properties; `created_at` and `created_by` stay with the page while changing
`updated_at` and `last_edited_by` are supplied from local install metadata
(ADR-0028). `create` writes a new page file or a new log segment.
