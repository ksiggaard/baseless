# ADR-0028: Keep volatile page timestamps in local metadata

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Page files (`docs/*.md`) carry YAML frontmatter. It previously included
`created_at`, `updated_at`, `created_by` and `last_edited_by`, and every
`save_page` rewrote `updated_at` (and refreshed `last_edited_by`). With Git
sync, two people editing different parts of the same page almost always
conflict on those metadata lines even when their body changes are disjoint.
The values are not duplicated in another synced store: they are in the file
frontmatter and copied into the disposable SQLite index/properties map.
Filesystem mtime exists locally but is reset by Git checkout and is not a
portable creation time.

## Decision

- **Stable creation metadata stays in frontmatter:** `id`, `title`,
  `created_at`, `created_by` (plus user properties). `created_at` is only
  written on creation and never changes on save; `created_by` is kept.
- **Volatile edit metadata moves to local install storage:**
  `updated_at` and `last_edited_by` are no longer written to `docs/*.md` on
  create/save. They live in `<workspace>/.baseless/page-meta.json` (never
  committed/synced), keyed by page id. Core merges them into `page`/index
  properties so the UI still shows `updated_at`/`last_edited_by`, and the
  author setting still drives local `last_edited_by`.
- **Fallbacks for existing/remote files:** when local meta has no entry,
  read legacy frontmatter `updated_at`/`last_edited_by` if present, else
  derive `updated_at` from file mtime. Legacy fields are removed from files
  on their next save, and migration 1 (`Move volatile timestamps out of page
  files`) records their old values in local meta before stripping them.
- **Other page writers** (`write_row_page_title`) strip volatile keys too;
  `save_page` ignores property overrides for them.

## Consequences

- Positive: concurrent edits to a page no longer conflict just because both
  machines saved a timestamp/editor line; page files stay stable and cleaner.
- Costs: `updated_at`/`last_edited_by` are per-install rather than shared
  across Git; on another device they fall back to file mtime/legacy metadata
  until that device edits the page. `created_at`/`created_by` remain synced
  creation fields.
- Migration: format migration 1 moves legacy values to local metadata and
  removes the two fields from `docs/**/*.md`; bundled guide schema_version is
  stamped 1. No data is lost (`data_loss_risk: false`).
- Invariants/tests: `core/tests/create.rs` and `save_page.rs` assert new
  saves do not write `updated_at`/`last_edited_by` while `page` still returns
  them; `core/tests/migrations.rs` covers the migration; author tests still
  pin local `last_edited_by`.

## Alternatives considered

- **Keep rewriting updated_at in frontmatter** — rejected: produces
  conflicts on nearly every concurrent page edit.
- **Custom Git merge driver for frontmatter** — rejected as the default:
  requires per-clone driver configuration and does not help non-Git sync or
  external editors; line-based frontmatter merges remain ambiguous.
- **Drop timestamps/authorship from the UI entirely** — rejected: users lose
  useful context; local metadata + fallbacks preserve the display.
- **Use filesystem creation/birth time as created_at** — rejected: not
  portable across filesystems/Git and often unavailable.
