# ADR-0114: Super tool menu polish, media selection and workspace restore

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0112, ADR-0113

## Context

The Super tool menu covered the core actions, but a final polish pass was
needed for full parity with the page/database `⋯` menu, accessibility of the
overlay, per-item Media actions, live validation in the max-width dialog,
palette maintenance controls, and a way to restore a workspace backup.

## Decision

- **Page/database parity:** `superMenuItems` adds icon/cover actions (covers
  respect the workspace `allow_cover_images` policy), clean unused assets,
  pull-out-of-database, templates, extension create/merge, density/font
  choices, database page limit presets/custom, view-tab position, page-count
  and All-pages-tab toggles. Active choices carry `active` and honour
  read-only/locked disabled reasons.
- **Media selection:** clicking a Media card/row sets `state.media.selectedPath`
  (and clears if the file disappears); the palette receives a `mediaSelected`
  descriptor and exposes copy-path, download/remove-local/remove-S3 and
  delete-orphan actions restricted by local/remote/orphan state and read-only.
- **Accessibility:** the palette panel is `aria-modal="true"`, `#app` is marked
  `inert` while open, Tab focus is trapped among panel controls (rows use
  `tabindex="-1"`), and a polite `role="status"` live region announces the
  action count or empty state. The max-width action uses a shared
  `openElementMaxWidthDialog` with live validation rather than a plain prompt.
- **Palette maintenance and calendar:** optional actions clear recent actions
  or reset usage frequency stats; Calendar gets a Go to month… dialog.
- **Workspace restore:** `workspace-backup.js` exports
  `restoreWorkspaceBackup(backupRoot, destRoot)`, which copies a backup into an
  empty destination while skipping `local/` and refuses non-empty or identical
  destinations. Main exposes `workspace:restore-backup` with source/destination
  folder pickers, preload exposes `restoreWorkspaceBackup`, and the palette
  action opens the restored workspace.

## Consequences

- Positive: complete menu parity, safer/cleaner overlay accessibility, useful
  selected-media actions, live width validation, palette housekeeping and a
  safe backup restore path.
- Negative / costs: more action ids and a second workspace dialog flow; media
  selection is a UI-only state and not persisted.
- Invariants: restore never overwrites a non-empty folder; disabled actions
  stay disabled; palette focus never escapes to background app controls.

## Alternatives considered

- Store media selection in workspace data: rejected; selection is transient.
- Restore directly over the current workspace: rejected; restoring into an
  empty folder is safe and non-destructive.
