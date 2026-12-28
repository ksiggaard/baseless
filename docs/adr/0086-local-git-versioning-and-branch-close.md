# ADR-0086: Local-only Git versioning, 2-minute auto-versioning and branch close

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Baseless maintainers
- **Supersedes:** ADR-0078 (auto-sync default/interval and local-only behaviour)

## Context

Users want Git revision history without a remote hosting account. Existing
Git setup required a remote URL, auto-sync defaulted to off, a repository with
no origin returned errors from sync/auto-sync, and branches could be switched
or merged but there was no way to close a finished feature branch or see the
active branch outside the Workspace view's Git card.

## Decision

- **Remote URL is optional on enable/configure.** `initGitWorkspace` already
  accepts an empty remote; the setup dialog no longer requires one for enable
  (only clone requires it), and configuring an empty remote removes `origin`.
- **Default auto-versioning is 2 minutes.** `autoSyncMinutes` defaults to 2,
  clamped 1–60, and `AUTO_SYNC_INTERVALS = [1, 2, 5, 10, 30, 60]`. Explicit
  `0`/off still works.
- **Local-only mode never attempts remote sync.** `autoSyncWorkspace` with no
  origin commits dirty changes locally (`Auto-version from Baseless`) and
  skips clean repos, returning `localOnly: true`; `syncWorkspace` commits a
  local snapshot (`Version from Baseless`). Pull/push/test still report
  "no Git remote URL is configured" and the UI hides Sync/Pull/Push/Test
  connection, offering **Save version** instead. Revision history works from
  local commits.
- **Active branch visibility:** a branch badge in the sidebar footer, a
  "Branch: …" line at the top of the reload menu, and the Git card status.
- **Branch tooling:** shared prompt helpers for Switch/New/Merge branch work
  in the Git card and the Super tool menu (`Ctrl/Cmd + Shift + P`).
  `closeBranch(root, name)` commits pending changes, checks out `main`,
  merges with `--no-ff`, deletes the local branch, and refuses to close
  `main`; exposed as worker `close-branch`, IPC `git:close-branch`, preload
  `gitCloseBranch` and the **Close branch…** action.

## Consequences

- Positive: local Git works as a private version-history backend with no
  remote; branches have a complete lifecycle; active branch is discoverable.
- Negative: local-only auto-versioning creates periodic commits while editing
  (only when dirty); closing a branch deletes the local branch after merge.
- Invariants/tests: `test/git-workspace.test.ts` covers local-only commits,
  default 2 minutes, interval list, branch close and remote-action errors;
  `test/git-local-branches.test.ts` and `test/workspace-ui.test.ts` pin UI/IPC
  wiring and hidden remote actions.

## Alternatives considered

- **Keep auto-sync off by default for local repos** — rejected: local Git is
  for version history, so periodic local commits are the useful default.
- **Require a remote for Git setup** — rejected: revision history should work
  offline and without hosting.
- **Close branch by merging only when on main** — rejected: users finish work
  on the feature branch; `closeBranch` switches to main, merges and cleans up
  in one explicit action.
