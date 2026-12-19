# Workspace meta, locks, popup & bundled guide — Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans (inline) or subagent-driven-development. Steps use checkbox syntax. TDD is mandatory (see `docs/how-we-work.md`).

**Goal:** Workspace `workspace.json` (pretty name, readonly, version), per-page/per-database lock, core-enforced read-only, workspace popup (Settings / Switch / New workspace / Documentation), bundled read-only guide workspace that stays current with the app.

**Architecture:** Core gains `workspace::meta(sync_root)` reading `<root>/workspace.json`, and `lock` checks in `create.rs`; `protocol.rs` gates mutations on readonly + locked elements; a `set_locked` command. Renderer: footer popup, read-only/locked rendering, workspace creation dialog. Guide source in `docs/guide/`, copied to `<userData>/guide` by the Electron main process on version change. Rust test `guide_docs.rs` asserts the guide's command reference covers every protocol command.

**Spec / ADR:** `docs/adr/0009-workspace-meta-readonly-lock-and-bundled-guide.md`

**Tech Stack:** Rust (`rusqlite`, `serde_json`), vanilla Electron JS, node:test.

## Global Constraints

- Core commands reject mutations when workspace readonly: error contains `read-only`.
- Locked element: mutations rejected with error containing `locked`; `set_locked` toggle allowed; duplicate allowed (copy unlocked).
- Page lock: frontmatter `locked: true`. Database lock: `tables.locked INTEGER NOT NULL DEFAULT 0`.
- `workspace.json` keys: `name`, `readonly`, `version`.
- Guide source at `docs/guide/`, `readonly: true`, version mirrors `package.json` `version`.
- Guide command reference covers every `protocol.rs` command (test).

---

### Task 1: Workspace meta module (core)

**Files:** Create `core/src/workspace.rs`; Modify `core/src/lib.rs`; Test `core/tests/workspace_meta.rs`.

- [ ] Test: `meta_of_missing_workspace_json_defaults_name_to_folder_basename` (create tmp dir `my-notes/`, expect name `my-notes`, readonly false, version null); `meta_reads_workspace_json_fields`; `ensure_workspace_json_writes_name_and_keeps_false_readonly`.
- [ ] Implement `pub struct WorkspaceMeta { pub name: String, pub readonly: bool, pub version: Option<String>, pub exists: bool }`; `pub fn meta(sync_root: &Path) -> WorkspaceMeta`; `pub fn is_readonly(sync_root: &Path) -> bool`; `pub fn ensure_meta(sync_root: &Path, name: Option<&str>) -> Result<WorkspaceMeta, String>` (creates `workspace.json` if absent).
- [ ] Run `cargo test --manifest-path core/Cargo.toml --test workspace_meta`.

### Task 2: Read-only gate in protocol

**Files:** Modify `core/src/protocol.rs`; Test `core/tests/workspace_meta.rs`.

- [ ] Test: workspace with `{"readonly": true}` → `create`, `save_page`, `set_cell`, `add_row`, `set_locked` all fail with `read-only`; `ingest`/`query`/`sidebar` still succeed.
- [ ] In `dispatch`: if command is a mutation (`!is_read_only(cmd)` excluding `export_snapshot` which is read-only-ish → add to read_only list) and `workspace::is_readonly(sync_root)` → `Err("workspace is read-only: ...")`.
- [ ] `ingest`/`query`/`export_snapshot` allowed.

### Task 3: Lock model (core)

**Files:** Modify `core/src/db.rs` (tables `locked` column + migration + `upsert` handling `locked` bool), `core/src/create.rs` (checks + `set_locked`), `core/src/protocol.rs` (`set_locked`), `core/src/create.rs` `read_page`/`sidebar` expose `locked`, `core/src/protocol.rs` `table` response exposes `locked`.
**Tests:** `core/tests/locks.rs`.

- [ ] Failing tests: page with `locked: true` → `save_page` errors containing `locked`, `rename_element`/`delete_element` error, `duplicate_element` works and copy is unlocked, `set_locked{kind:"page",locked:false}` works then save succeeds. Database locked via `set_locked{kind:"database",locked:true}` → `set_cell`/`add_row`/`delete_row`/`add_column` errors containing `locked`; `table` result has `"locked": true`; `sidebar` database element has `"locked": true`; `set_locked false` unlocks.
- [ ] Implement: `db.rs` schema `locked INTEGER NOT NULL DEFAULT 0` on `tables` + migration `ALTER TABLE tables ADD COLUMN locked INTEGER NOT NULL DEFAULT 0`; table upsert handles `locked` bool with COALESCE; `row_field_scalar` etc unaffected.
- [ ] `create.rs` helpers `page_locked(sync_root, id)`, `table_locked(conn, id)`, `element_locked(...)`; checks in `save_page`, `rename_element`, `delete_element`, `set_icon`, `set_cover_with_pos`, `set_favorite`, `add_column`, `update_column`, `delete_column`, `add_row`, `delete_row`, `set_cell`; `duplicate_element` bypasses lock check and strips `locked` from copies.
- [ ] `set_locked(sync_root, conn, kind, id, locked)` → page: read/save page with overrides `{"locked": locked}` bypassing lock check (internal save fn with `bypass_lock`); database: `write_table_fields_segment` upsert `{"locked": locked}` + ingest.
- [ ] `read_page` returns `"locked": bool`; `sidebar` page elements `locked` from props, db elements from column; `table` command result has `locked`.
- [ ] Run tests.

### Task 4: Renderer — locked/read-only UI + footer popup + new workspace (JS)

**Files:** Modify `electron/renderer/app.js`, `electron/renderer/styles.css`, `electron/main.js`, `electron/preload.cjs`; Test: pure helpers in a new `electron/renderer/workspace-ui.js` exported + `test/workspace-ui.test.ts` (node:test): `workspaceMenuItems(...)`, `displayWorkspaceName(meta, root)`, `isLockedPage(props)`, `isElementLocked(...)`.

- [ ] Failing TS tests for helpers (`workspaceMenuItems` returns Settings/Switch/New/Documentation; `displayWorkspaceName` fallback basename).
- [ ] Implement helpers module; app.js uses them.
- [ ] `main.js`: `workspace:info` returns `{root, defaultRoot, name, readonly, version}`; `workspace:create` IPC (`dialog` choose folder + name; creates `workspace.json`, `docs/`, `log/`), `workspace:choose` unchanged shape (+meta); `workspace:documentation` opens/copies bundled guide; `workspace:open` returns meta. Guide copy helper `ensureGuide()` in main (pure helper `syncGuide(sourceDir, destDir, version)` in a testable JS module `electron/guide-sync.js` + test).
- [ ] `preload.cjs`: expose `workspaceCreate`, `workspaceDocumentation`.
- [ ] `app.js`: footer workspace button + `.workspace-menu`; Settings/Switch/New/Documentation actions; read-only badge; locked content rendering (page editor read-only mode: `contenteditable:false`, hide insert/add/menus; database table: no inputs, no add/delete buttons); lock toggle in page menu and database menu calling `set_locked`; refresh meta after switch/create.
- [ ] `node --check`, `npm run test:ts`, `npm run typecheck`.

### Task 5: Bundled guide workspace (`docs/guide/`)

**Files:** Create `docs/guide/workspace.json`, `docs/guide/docs/*.md` (root + children page tree); Modify `docs/how-we-work.md`, `AGENTS.md`; Test `core/tests/guide_docs.rs`.

- [ ] Failing test `core/tests/guide_docs.rs`:
  - `guide_loads_cleanly`: ingest on `docs/guide` (copied to temp) → applied >= 1, quarantined == 0, doc_conflicts == 0; workspace.json readonly true.
  - `guide_documents_every_protocol_command`: parse `core/src/protocol.rs` dispatch arms `"cmd" =>` and assert each command name appears in the guide markdown text.
  - `guide_has_welcome_and_basics_and_reference`.
- [ ] Write guide pages: `00-welcome.md` (id `DOC-GUIDE-WELCOME`, title "Welcome to the Guide", root parent none, order 0), `01-getting-started.md`, `02-pages-editing.md`, `03-databases.md`, `04-relations-rollups.md`, `05-search.md`, `06-workspace-files.md` (workspace.json, .baseless, log/docs/assets/attachments, read-only & lock), `07-commands-protocol.md` (table of all commands with one-line descriptions), `08-architecture.md`. Root page = Welcome (or a "Baseless Guide" index page).
- [ ] Update `docs/how-we-work.md` §: "Guide docs" maintenance rule + `AGENTS.md` mention + ADR already. Update `docs/adr/README.md` if needed.
- [ ] Run `cargo test`, `npm run test:ts`, `npm run typecheck`, `node --check`.

### Task 6: Verify app run

- [ ] `cargo build --release --manifest-path core/Cargo.toml`; `BASELESS_ROOT=$(pwd)/samples/acme npm start -- --prod` smoke (launch, check log).

## Review Focus

- Read-only workspace: any mutating command still slipping through (`create`, `add_column`, `set_icon`, `store_asset`, `clean_orphaned_assets`, `duplicate_element`, `move_element`, `save_page`) → core rejects.
- Locking: locked page with child pages — children remain editable; locked database: `table` read still works; `set_locked` toggling allowed while locked.
- Guide source copied on version change: `version` mismatch replaces the copy; dest readonly stays true; opening Documentation switches workspace and reloads.
- Guide drift: a new protocol command added without a guide mention fails `guide_docs.rs`.
- Workspace creation in a folder that already has content: does not destroy; either opens existing or initialises `workspace.json` only.
