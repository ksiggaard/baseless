# ADR-0026: Opt-in Git workspace hosting, HTTPS/SSH auth, branches and merge conflict resolution

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Workspaces are already folders of plain files designed for sync (ADR-0001):
`docs/*.md`, `log/*.ndjson`, `assets/`, `attachments/` and `workspace.json`.
`local/` is a disposable SQLite index and `.baseless/` is per-install node
identity/heads (ADR-0006). Users want to host a workspace in Git and sync
over HTTPS or SSH, including referencing an RSA private key, with branch
support (default `main`), branch merging and conflict handling. Local-only
workspaces must remain a first-class default.

## Decision

- **Opt-in Git hosting.** Workspaces are local folders unless the user enables
  Git hosting or clones a Git repository from the Workspace view. All Git state
  lives in the shell (Electron main); local-only workspaces are unchanged.
- **Per-machine config.** `<workspace>/.baseless/git.json` stores
  `{ remoteUrl, branch, auth, sshKeyPath, autoPull }`; default branch is
  `main`. It is never committed (`.baseless/` is already gitignored), and key
  contents/passphrases are never stored. On open, Git workspaces generate a
  managed `.gitignore` (`local/`, `.baseless/`, `*.sqlite*`, OS junk) and
  `.gitattributes` (LF text, binary media). Git workspaces skip writing the
  volatile `workspace.json` `last_client` field so opening a workspace does
  not dirty the tree or create cross-device conflicts.
- **System Git, no shell interpolation.** `electron/git-workspace.js` runs the
  system `git` via `spawnSync` with argument arrays (`BASELESS_GIT` override
  for tests), `GIT_TERMINAL_PROMPT=0`, and no embedded Git library. HTTPS
  delegates credentials to the system Git credential helper. SSH accepts an
  optional private-key path (RSA, ed25519 or ECDSA OpenSSH key), expands `~`,
  and passes a quoted `GIT_SSH_COMMAND` with `-i <key> -o IdentitiesOnly=yes
  -o BatchMode=yes -o StrictHostKeyChecking=accept-new`; passphrase-protected
  keys use ssh-agent. Remote and auth can be tested with `git ls-remote`.
- **Enable/clone flows.** Enable initialises `main`, writes ignore/attribute
  files, commits current workspace files and configures/pushes the remote.
  Clone requires an empty/new destination, clones `main` (or chosen branch)
  and opens it. Sync commits pending workspace changes, fetches and merges
  `origin/<branch>` (no rebase), then pushes with upstream tracking. Branch
  UI lists local/remote branches, creates and switches branches (committing
  pending changes first) and merges branches with a merge commit
  (`--no-ff --no-edit`). No force-push UI.
- **Conflicts are app-aware.** On pull/sync/merge, conflicts are detected and
  the workspace load is paused until resolved in a modal:
  - `docs/*.md`: choose local, remote, keep both (remote becomes a new
    `DOC-CONFLICT-*` page with a unique id/title) or edit manually; the file
    is validated by the normal ingest after resolution.
  - `log/*.ndjson`: immutable per-node segments normally merge cleanly; for
    a real conflict "keep both" preserves both files, assigning the copy a
    fresh `segment_id` so no segment-id conflict is quarantined.
  - `workspace.json`: choose local, remote or manual edit.
  - binary assets/attachments: choose local/remote or keep both as a conflict
    copy. After all paths are staged, the merge commit is created and the
    renderer re-ingests/reloads the workspace. Abort restores the pre-merge
    state (`git merge --abort`).
- **IPC/UI.** Main exposes `git:status`, `git:configure`, `git:test`,
  `git:init`, `git:pick-folder`, `git:pick-ssh-key`, `git:clone`, `git:pull`,
  `git:push`, `git:sync`, `git:branches`, `git:create-branch`,
  `git:checkout-branch`, `git:merge-branch`, `git:conflicts`,
  `git:resolve-conflict` and `git:abort-merge`; preload exposes matching
  `api.git*` calls. Workspace view shows a **Git hosting** card (local-only
  enable/clone, or remote/branch/auth/sync/branch/merge controls) and the
  conflict resolver modal.

## Consequences

- Positive: local-only stays simple; Git sync reuses the convergent op-log
  design; HTTPS/SSH/RSA key references work without storing secrets; skipped
  or concurrent changes are merged safely with explicit conflict choices.
- Costs: users need `git` and `ssh` installed for SSH; conflicts require
  manual choices; passphrase keys need ssh-agent; Git history can contain
  merge commits from the app.
- Invariants/tests: `test/git-workspace.test.ts` exercises auth/key command
  construction, config defaults, init/ignore rules, clone, branches, merge,
  local/remote/both/manual resolutions and abort against temporary local bare
  repositories; no test requires network.

## Alternatives considered

- **Embedded Git library (libgit2/isomorphic-git)** — rejected: harder native
  packaging, weaker SSH/credential-helper integration.
- **Store remote/key config in synced `workspace.json`** — rejected: key paths
  are machine-local and branch/remote are checkout-local; syncing them creates
  conflicts and leaks paths.
- **Auto-rebase or auto-force-push** — rejected: rewrites shared history and
  risks losing concurrent work.
- **Silent line-level conflict markers in markdown** — rejected: break YAML
  frontmatter and are not usable for non-technical users; an app-aware
  resolver is safer.
