# ADR-0011: Flat Library view of all pages & databases, with parentless/unreferenced orphan detection

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper (project owner), implementation agent

## Context

A database nested inside a page that is itself a row of another database has no
natural place in the sidebar tree. Large workspaces make the root sidebar bloated.
And a page referenced from several places should not have to pick one parent.
The sidebar tree only answers "what is under what?"; there was no single place to
see every linkable thing, no concept of an orphan, and deleting an element with
children always cascaded.

## Decision

**Library.** A flat list of every live page and database in its own top-level
view/tab (`library` protocol command), showing Name, Source (parent title/kind),
Created and Last edited, with filter chips **All**, **Parentless** and
**Unreferenced**. The root sidebar is unchanged — it remains the default home
for new pages/databases, and parentless elements are reached from the Library.
Row pages (`row: ROW-…` with a live table parent) are excluded: they are
database-owned and reached from their row.

**Two orphan notions.**

1. **Parentless** — no parent: page frontmatter `parent` absent/empty, or
   `tables.parent_id` NULL/empty. Already representable; no format change.
2. **Unreferenced** — not reachable from the root sidebar seed. Reference
   edges (a → b): parent edge (`parent` / `parent_id` → child); page-body
   `[[<id>]]` link → target page/database (ids alphanumeric with `-`/`_`);
   live relation `edges` row (`deleted = 0`) → `to_id`, where an edge whose
   `from_id` is a row counts from the row's owning **database** (a page linked
   from a row relation is not an orphan) and an edge whose `from_id` is a page
   counts from that page. Only candidate endpoints participate.
   **Seed rule:** a candidate is *anchored* when it is a root sidebar element
   (no parent, or a non-empty `section`). Start `orphans = candidates that are
   not anchored`; repeatedly remove any candidate with an inbound edge whose
   source is not in `orphans`; stop when stable. `unreferenced` = still in
   `orphans`. (An `orphan`-deleted descendant becomes parentless → anchored →
   a normal root element, listed by Parentless.)

**Derived link index.** `page_links(from_id, to_id)` in the disposable SQLite
index, rebuilt by `scan_docs` (only the winner copy of each page id; no
link is scrubbed). Never written to the op-log.

**`delete_element` mode.** Optional `mode`: `"cascade"` (default, existing
behaviour) or `"orphan"`. Orphan mode deletes only the named element and
clears the parent of every surviving descendant (page: `parent` removed;
database: `parent_id` = `""`) so it stays in the Library as a parentless root
element; locked descendants are skipped (untouched); links to the deleted
element/descendants are **not** scrubbed. Deleting a database still removes its
rows and row pages (they belong to the table); other descendants are orphaned.
Response gains `orphaned_ids` (`[]` for cascade). The delete dialog offers
**Delete child elements** vs **Keep child elements in Library** when the
element has descendants.

**Protocol.** `library {}` (read-only) returns `{elements: [...]}` with
`id, kind, title, parent_id, parent_title, parent_kind, created_at, updated_at,
parentless, unreferenced, icon, icon_image, icon_color, favorite, section`,
sorted by title (lowercase) then id.

No change to `log/*.ndjson`, `docs/*.md` frontmatter or `workspace.json`.

## Consequences

- Positive: every page/database is findable in one flat list; nested/row-owned
  databases no longer need a sidebar-tree slot; orphans (parentless and
  unreferenced, transitively) are visible and repairable; deleting a parent no
  longer forces losing its children.
- Negative / costs: library computes the fixpoint on every call (fine at
  current scale); edits happen only in the Library view via existing
  `move_element`/`openElement` (no inline Source editing yet); the root sidebar
  keeps showing root elements (parentless things appear there by definition).
- Supersedes the cascade-only clause of ADR-0010 ("Deleting a row deletes its
  page … same `delete_row` op cascade"); the rest of ADR-0010 stands.
- Invariants pinned by tests: `core/tests/library.rs` (page_links refresh,
  Library shape/sort/parent flags, row pages excluded, parent-cycle orphan
  chain, anchored seed, row relation edges and tombstoned edges),
  `core/tests/delete.rs` (orphan keeps children parentless, keeps links,
  database orphan removes rows/row pages, locked child untouched, unknown mode
  rejected), `test/library.test.ts` (filter/sort/date helpers).

## Alternatives considered

- **Replace the sidebar root with the Library** — rejected: the root sidebar
  remains the default home for new pages/databases.
- **Persisted orphan flag** — rejected: derived data belongs in SQLite only;
  a stored flag would leak derived state into the op-log.
- **Scan page bodies on demand for `[[id]]` links** — rejected: a rebuilt
  derived table in `scan_docs` keeps the Library query a single SQL pass.
- **Read-only Library listing without orphan delete** — rejected as end state:
  finding orphans without being able to re-home or clean them up is half a
  feature.
