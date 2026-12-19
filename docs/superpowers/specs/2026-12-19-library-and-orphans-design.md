# Library (flat list of all pages & databases) and orphans — Design

**Date:** 2026-12-19
**Status:** approved (agreed in conversation; this is the written record)
**Scope:** Core (`db.rs` derived index, `create.rs` library/delete, `protocol.rs`
commands, ADR), renderer (Library view + delete dialog cascade/orphan choice),
guide (`docs/guide/docs/`), tests (Rust + TS helpers).

## Intent

- A database nested inside a page that is itself a row of another database has no
  natural place in the sidebar tree.
- Large workspaces bloat the root sidebar.
- A page referenced from several places shouldn't have to pick one parent.

Therefore a **Library**: a flat list of every page and database (in its own
top-level view/tab), the canonical home of all linkable things, where parentless
elements live and where orphans can be found. The sidebar keeps its current
behaviour; new pages/databases created from the root still get a root parent.

## Approaches considered (chosen in conversation)

- **A. Read-only Library listing + `delete_element` mode** — minimal; rejected as
  end state because finding orphans without being able to re-home them is not
  enough.
- **B. Replace the sidebar root with the Library** — rejected; the root sidebar
  remains the default home for new elements.
- **C. Chosen** — Library as a top-level flat table with a Source column,
  filters for **parentless** and **unreferenced**, re-parenting via
  `move_element`, and `delete_element` gaining an `orphan` mode beside `cascade`.

## Definitions

Two distinct orphan notions, both exposed in the Library:

1. **Parentless** — no parent: page frontmatter `parent` absent/empty, or
   database `parent_id` NULL/empty. Already representable (no format change).
   Source shows "—".
2. **Unreferenced** — no inbound reference from any element that is itself
   referenced. Something referenced only by another unreferenced element is
   unreferenced too (fixpoint).

Reference edges (a → b = a references b):

- **Parent**: page `parent` / database `parent_id` → child.
- **Page-body link**: `[[<id>]]` in a page body → target page/database
  (`id` chars alphanumeric/`-`/`_`, same rule as `remove_page_links`).
- **Relation edge**: live `edges` row (`deleted = 0`) → `to_id`. A row-sourced
  edge counts as a reference from its owning **database** (a page linked from a
  row relation is not an orphan); a page-sourced edge counts from that page.
- **Row pages** (frontmatter `row: ROW-…` with a live table parent) are
  excluded from the Library list and orphan candidates; they are database-owned,
  reachable from their row.

Fixpoint (see the seed rule below): start `orphans = candidates that are not
anchored`; repeatedly remove any candidate with an inbound edge whose source is
not in `orphans`; stop when stable.

Seed rule (addendum `docs/superpowers/specs/2026-12-21-library-seed-rule.md`):
**the root sidebar is the seed.** A candidate is *anchored* when it is a root
sidebar element: no parent (`parent` absent/empty, `parent_id` NULL/empty) or a
non-empty `section`. Anchored elements are never orphans by themselves: start
`orphans = candidates that are not anchored`, then remove any candidate with an
inbound reference edge whose source is not in `orphans`.

## Data model / derived index

- **No change** to `log/*.ndjson`, page frontmatter, or `workspace.json`.
  Parentless = `parent` omitted in frontmatter, `parent_id` NULL in `tables`.
- New **derived** SQLite table rebuilt by `scan_docs`:
  `page_links (from_id TEXT NOT NULL, to_id TEXT NOT NULL, PRIMARY KEY (from_id, to_id))`
  — disposable read-model data, never in the op-log.
- The `library` query computes parentless/unreferenced on read; nothing persisted.

## Protocol

- `library {}` (read) → `{elements: [...]}` with `id, kind, title, parent_id
  (null), parent_title, parent_kind, created_at, updated_at, parentless,
  unreferenced, icon, icon_image, icon_color, favorite`. Sorted by title
  case-insensitive then id. Row pages excluded.
- `delete_element` gains optional `mode: "cascade" | "orphan"` (default
  `cascade`, unchanged).
  - `orphan`: delete only the named element; clear every remaining descendant's
    parent (page `parent` removed; database `parent_id` cleared). Descendants
    keep their files/rows and links to them are **not** scrubbed. A deleted
    database still deletes its rows and row pages (they belong to the table);
    only non-row descendants are orphaned. Locked descendants are skipped (a
    locked element's parent is not written).
  - Response: `deleted_ids` (actually deleted), `orphaned_ids` (re-parented to
    Library). Read-only gate and lock checks unchanged.

## Renderer

- **Library** top-level view/tab: title "Library", filter chips **All**,
  **Parentless**, **Unreferenced**, search within; columns Name (kind icon,
  opens element), Source (parent title/kind or "—", clickable), Created, Last
  edited. Re-fetched on refresh/after mutations. Pure helper
  `electron/renderer/library-model.js` (filter/sort) + `test/library.test.ts`.
- **Delete dialog**: with descendants, two choices — **Delete child elements**
  (cascade, current wording) and **Keep child elements in Library** (orphan).
  Without descendants, single confirm. `deleteElement(kind, id, mode)`.
- **Sidebar** unchanged; parentless elements aren't in the sidebar tree, reached
  via the Library.

## Guide & ADR

- New ADR `docs/adr/0011-library-and-orphan-delete.md` (accepted): Library,
  both orphan definitions, fixpoint, `page_links`, `library` command,
  `delete_element.mode`. Update ADR-0010's cascade consequence to point at it
  (supersede that clause; the rest of ADR-0010 stands).
- Update `docs/guide/docs/02-pages.md`, `03-databases.md`, `07-commands.md`
  (add `library`, delete mode), `06-workspace.md`; bump guide version/package
  version.

## Testing

- `core/tests/library.rs`: list pages+databases, exclude row pages, parentless,
  unreferenced fixpoint with `[[id]]`, relation edges from rows and pages, parent
  edges, `page_links` refresh on edit.
- `core/tests/delete.rs`: orphan mode keeps descendants, clears parent, keeps
  links, deletes only the element; cascade unchanged; database orphan with rows.
- `test/library.test.ts` for the model helper.
- Verify: `cargo test`, `npm run test:ts`, `npm run typecheck`,
  `node --check`, `guide_docs` test, run app.

## Non-goals

- Sidebar root default unchanged; no sidebar tree rewrite.
- No merge/alias identity beyond parentless + links.
- No on-disk format change and no persisted orphan state.
