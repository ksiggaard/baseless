# ADR-0078: Background Git auto-sync with fixed intervals

- **Status:** superseded by ADR-0086
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

The existing Git **Online check** only fetches the remote periodically to
refresh the sidebar ahead/behind indicator. Users also want Baseless to keep
their Git workspace synced automatically in the background at predictable
intervals (1, 5, 10, 30 or 60 minutes), without creating empty commits or
noising the history when nothing changed.

## Decision

- **Config:** add per-machine `autoSyncMinutes` to `.baseless/git.json`
  (default `0`/off, clamped 1–60, `AUTO_SYNC_INTERVALS = [1, 5, 10, 30, 60]`)
  and `syncOnChange` (default false), exposed in `gitStatus`, init/clone/
  configure and the Git setup dialog. The existing `autoCheckMinutes` setting
  stays independent.
- **Sync on local change:** `workspace-watch.js` watches the open workspace
  for synced file changes (ignoring `.git`, `local/`, `.baseless/`, SQLite and
  editor temp files), debounces bursts, and the main process emits
  `git:local-change` to the renderer (suppressed while Git workers run and
  briefly after). When `syncOnChange` is enabled the renderer schedules the
  same `gitAutoSync` operation after a short debounce, independently of the
  interval timer, and quietens the toast for automatic runs.
- **Worker operation:** `autoSyncWorkspace(root)` (worker op `auto-sync`,
  IPC `git:auto-sync`) checks repo/remote/merge-pause, fetches the remote,
  and skips when there are no local changes, ahead commits or behind commits
  (`{ok:true, skipped:true, reason:"unchanged"}`). Otherwise it commits dirty
  files (`Auto-sync from Baseless`), pulls/merges when behind, pushes when
  ahead and returns what happened plus fresh status. Conflicts/failures are
  returned as results instead of throwing so timers stay quiet.
- **Renderer timer:** schedules `gitAutoSync` on the configured interval per
  workspace, guards against overlapping auto-check/auto-sync/manual Git
  operations, refreshes the sidebar status, and reloads the workspace when a
  pull changed files. Manual Sync/Pull/Push remain available and unchanged.
- **UI/docs:** Git settings expose an **Auto-sync** select with Off and
  Every 1/5/10/30/60 minutes, with a hint that unchanged runs are skipped;
  the Git hosting card shows the active interval. Guide and tests updated.

## Consequences

- Positive: hands-off backup/sync at user-chosen intervals without empty
  commits; explicit opt-in default; reuses existing Git merge/conflict safety.
- Negative / costs: periodic network fetch when enabled; overlapping timers
  are skipped rather than queued; authentication/offline errors are quiet in
  the background (status remains visible in the Git card).
- Invariants/tests: `test/git-workspace.test.ts` pins config normalization
  and unchanged/local-only/remote-only auto-sync behavior;
  `test/git-auto-sync.test.ts` pins IPC/worker/UI/guide wiring.

## Alternatives considered

- **Reuse `autoCheckMinutes` to sync instead of fetch-only.** Rejected:
  online check should remain read-only; sync is a separate opt-in.
- **Always commit/push even when unchanged.** Rejected: creates empty or
  noisy history; skip when there is nothing to sync.
- **Main-process global timer.** Rejected: workspace status/settings live in
  the renderer and existing online-check uses a renderer timer; worker keeps
  Git operations off the main thread.
