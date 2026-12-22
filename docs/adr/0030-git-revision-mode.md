# ADR-0030: Git revision mode for pages and databases

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Git-hosted workspaces already have full file history, but the app offered no
way to inspect it. Users want to see who changed a page and when, view what
changed in a commit, and restore an older version of a page from inside
Baseless. Databases are different: their state is an append-only op-log of
immutable checksummed `log/*.ndjson` segments, so checking out an old commit
or removing segments would rewrite shared CRDT history and could affect
unrelated data.

## Decision

- **Revision mode entry:** in a Git workspace, the page/database **⋯** menu
  has a **Revision history** item (and **Exit revision history** while active).
  It switches the main view into revision mode for that element; **Back**
  returns to the normal view. Local-only workspaces do not show the item.
- **Page history (full):**
  - `listFileHistory(root, path)` runs `git log` for the page file
    (`docs/...`), returning newest-first `{ hash, author, email, date,
    subject }`.
  - `fileCommitDiff(root, path, hash)` returns the unified `git show` patch
    for that commit restricted to the file; the renderer colours additions,
    deletions, hunk headers and metadata.
  - `fileAtCommit(root, path, hash)` returns the full text of the file at that
    commit and `previousFileAtCommit(root, path, hash)` returns the parent
    commit's text for change highlighting. In revision mode **Changes** (the
    diff) is the default tab; **Document** renders the whole page read-only
    using the same markdown block/inline renderer, highlights blocks changed
    in that commit against the parent, and hides Git conflict-marker lines
    from historical snapshots (via `electron/renderer/revision-doc.js`).
  - **Row pages include database properties:** a row page (`row`/`parent`
    frontmatter) history combines page-file commits and log commits touching
    that row (`listRowHistory`). `rowAtCommit` replays the append-only
    `log/*.ndjson` at the commit and its parent to return row property values;
    **Changes** shows friendly old → new property values (plus page edits and
    collapsed raw log details) and **Document** shows those properties in the
    rendered page. Restoring a row page only restores the page note/header,
    not database cells; restore is hidden for commit entries that only have
    database property changes.
  - `restoreFileVersion(root, path, hash)` validates the path is inside the
    workspace and under `docs/`, validates/resolves the commit hash, refuses
    while a merge is paused, writes `git show <commit>:<path>` into the
    working tree and does **not** create a commit. The UI confirms first
    (warning that uncommitted page edits will be replaced), then reloads the
    page; the user reviews and Syncs to keep the restored version in Git.
- **Database history (read-only):**
  - `listDatabaseHistory(root, tableId)` inspects commits touching `log/`
    and keeps commits whose change-file patches contain ops for that table.
    Table ownership is resolved from an append-only entity map built from
    current `log/*.ndjson` creation ops (so deleted rows still map to their
    table).
  - `databaseCommitDiff(root, tableId, hash)` returns only the log-file
    patch sections that touch that table.
  - **No database restore:** a whole database cannot be safely restored from
    a commit because segments are an append-only CRDT history; the UI clearly
    states this and points row-note restoration to the row page's history.
- **IPC:** main exposes `git:file-history`, `git:file-diff`,
  `git:file-at-commit`, `git:restore-file`, `git:database-history`,
  `git:database-diff`, `git:row-history`, `git:row-at-commit` and
  `git:row-diff`; preload exposes matching `api.git*` calls. Paths and
  commit hashes are validated before spawning `git` with argument arrays.
- **No core protocol or on-disk format changes:** revision history is a
  read/restore shell feature over the Git working tree.

## Consequences

- Positive: Git-hosted users can audit page changes by author/date, inspect
  diffs, and restore older page versions without leaving the app; database
  history explains changes without risking CRDT log corruption.
- Costs: restore leaves working-tree changes (intentional; user reviews then
  Syncs); database history scans Git commits touching `log/` (bounded to 40
  commits) and may be slower on very large histories; restoring very old
  pre-migration pages may bring legacy headers until next save.
- Invariants/tests: `test/git-workspace.test.ts` covers page history authors,
  diffs, full-file snapshots at commits, working-tree restore with no commit,
  invalid paths/commits, and database commit filtering/diff scoping;
  `test/git-revision-ui.test.ts` guards UI/IPC/guide wiring.

## Alternatives considered

- **Restore database by checking out old log/ files or deleting newer
  segments** — rejected: destroys later changes, can affect other tables in
  the same segment, and fights the append-only CRDT design.
- **Implement revision history in the Rust core over SQLite** — rejected:
  the disposable index has no Git history; Git is the source of history for
  hosted workspaces.
- **Auto-commit restores** — rejected for now: restoring should be reviewable
  and should not silently create a commit/push; Sync already commits.
- **Show raw JSON database diffs unfiltered** — rejected: too noisy; filter
  to files/ops touching the opened database (still raw-ish JSON because that
  is the source of truth).
