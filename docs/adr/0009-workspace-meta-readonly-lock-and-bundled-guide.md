# ADR-0009: Workspace meta (`workspace.json`), read-only/lock enforcement, workspace popup, bundled guide

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper (project owner), implementation agent

## Context

The app had no workspace metadata (name), no way to make a workspace
read-only, no per-page/database locking, and no in-app documentation. The
sidebar footer showed the raw folder path and a gear button straight to
Settings. The user wants:

- a bundled, always-current **"from application"** read-only documentation
  workspace, versioned with the app build (future: GitHub update check);
- a **workspace meta file** (pretty name, read-only);
- a **workspace popup** in the sidebar footer: Settings, Switch workspace,
  New workspace, Documentation;
- **per-page and per-database lock toggles**;
- a way to **create a new workspace** inside a folder.

## Decision

### Workspace meta — `<root>/workspace.json`

```json
{ "name": "Acme", "readonly": false, "version": "0.1.0", "last_client": "0.1.1" }
```

- Written by the app when a workspace is created (explicitly or on first
  open when absent — name defaults to the folder basename).
- `name` (pretty name) is shown in the sidebar footer and the workspace
  popup; fallback is the folder basename.
- `readonly: true` makes every mutating core command fail with
  `"workspace is read-only: ..."`; read commands still work.
- `version` records which bundled guide/app version the workspace was created
  from (used for the future auto-update check).
- `icon`, `icon_color`, `icon_image` hold an optional workspace icon (emoji,
  `material:<name>` or uploaded image), set via `set_icon { kind: "workspace" }`
  and shown on the sidebar workspace button + settings view.
- `last_client` is the app version that last opened the workspace (written on
  open via `workspace_touch_client`). A `last_client` newer than the running
  app marks the workspace **broken** for this client: a simple check
  (`workspace_check`: folder exists, `workspace.json` parses, `last_client`
  not newer than this app). Not deep.
- **Recent workspaces**: `<userData>/baseless/recent-workspaces.json` (cap 10,
  reordered on open). The Switch workspace dialog lists recents — missing
  folders are hidden, existing-but-broken ones are flagged and disabled —
  plus a Choose folder… button and per-row remove.
- **Workspace settings view** (`workspace_stats` command): for normal
  workspaces rename (`workspace_set_name`), toggle `readonly`
  (`set_workspace_readonly`), path and stats (pages, databases, columns, rows,
  assets/attachments, log segments, node id, last ingest). The bundled
  Documentation hides rename/read-only editing and stats.

### Locking

- **Page:** frontmatter key `locked: true` (a regular property; shown as a
  lock badge; toggled from the page `⋯` menu via `locked` property through
  `save_page`/`update_page`).
- **Database:** `tables.locked` INTEGER column (migration in `db.rs`); a
  table `upsert` with `"locked": true/false` sets it; toggled from the
  database menu.
- Locking is **per element**, not inherited by children.
- Core enforcement (in `create.rs` helpers, checked from `protocol.rs`):
  - `save_page` refuses a locked page (title/body/properties).
  - `set_cell`, `add_row`, `delete_row`, `add_column`, `update_column`,
    `delete_column` refuse a locked table (row → table lookup).
  - `delete_element`, `rename_element`, `duplicate_element`, `set_icon`,
    `set_cover`, `set_favorite` on a locked element: refuse delete/rename;
    duplicate is allowed (creates an unlocked copy); icon/cover/favorite are
    metadata edits and are also refused for consistency.
  - A new `set_locked { kind: "page" | "database", id, locked }` command
    toggles the flag (pages via frontmatter merge, databases via a table
    upsert op). The toggle itself works even while locked (it is the one
    allowed mutation on a locked element), and is refused when the workspace
    is read-only.
- Renderer: when locked, the page/database content renders read-only (no
  contenteditable, no cell inputs, no add/delete buttons), a lock badge
  shows in the header, and the menu item reads "Unlock". Read-only workspace
  hides creation/edit controls entirely and shows a "Read-only" badge in the
  footer.

### Workspace popup & new workspace

- Sidebar footer becomes a button showing the workspace name (+ a small lock
  badge when read-only). Clicking opens `.workspace-menu`:
  - **Settings** (existing settings view),
  - **Switch workspace…** (folder open dialog),
  - **New workspace…** (choose a folder → prompt for name → create
    `workspace.json` + `docs/` + `log/` there if it doesn't already have a
    `workspace.json`; refuse non-empty folders unless `workspace.json`
    exists? — choose folder, if it already has pages/databases open it;
    otherwise initialise it and open),
  - **Documentation** (opens the bundled guide workspace, read-only).
- Main-process IPC `workspace:create { root, name }` writes `workspace.json`
  and returns the info; `workspace:info` returns `{ root, defaultRoot, name,
  readonly, version }`.

### Bundled guide

- Source of truth: **`docs/guide/`** in the repo (a normal workspace:
  `docs/*.md` pages tree, `workspace.json` with `readonly: true` and
  `version` matching `package.json`). Content: a flat workspace named
  **Documentation** — a Welcome root page plus sibling root pages (Getting
  Started, Pages & Editing, Databases, Relations & Rollups, Search, Workspace
  & Files, Commands & Protocol reference, Architecture) linked with
  `[[page-id]]` page-link blocks, plus read-only **demo databases**
  (`Demo: Projects`, `Demo: Tasks`) showing sets, relations and rollups.
- On startup (main process), the bundled guide is copied from the app bundle
  (dev: repo `docs/guide`; packaged: extraResources `guide/`) to
  `<userData>/guide` when the installed copy is missing or its
  `version` differs from the bundled version. `readonly` stays true.
- Opening Documentation opens that copied folder as the workspace.
- **Maintenance rule:** changes to protocol commands, file formats, UI
  features, or locking rules must update `docs/guide` in the same change.
  A Rust test (`core/tests/guide_docs.rs`) loads `docs/guide` through the
  core and asserts its command reference covers every command in
  `protocol.rs`, and that the guide loads with zero quarantine/conflicts.
- ADR records the policy; `docs/how-we-work.md` + `AGENTS.md` add the rule.

## Consequences

- Read-only is enforced by the core, not only hidden in the UI.
- Per-element locks are recorded in the op-log (table lock upsert) or page
  frontmatter; no derived state.
- The guide must be maintained alongside code (test guards drift).
- A packaged Electron build must include `docs/guide` as an extra resource
  (documented in the plan/README; dev reads the repo).
- Future GitHub update check compares bundled version (package.json) with
  `workspace.json.version` / a remote manifest — out of scope now.

## Alternatives considered

- UI-only read-only: rejected — protocol/SQL escape hatches could still write.
- OS file permissions: rejected — not cross-platform, no per-page locks.
- Generated docs from ADRs at build time: rejected — less suitable as a
  user-facing guide; the guide is hand-written and checked.
