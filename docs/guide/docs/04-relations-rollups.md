---
id: DOC-GUIDE-RELATIONS
title: Relations & rollups
order: 4
icon: "material:hub"
---
# Relations & rollups

> In the demo databases: **Demo: Tasks** has a `Project` relation column
> pointing at rows of **Demo: Projects**; **Demo: Projects** has a
> `Total points` rollup that sums the `Points` of the tasks pointing at it.

## Refs and edges

Every page and row is registered in the `refs` table
(`entity_id, overlay, kind, table_id, title, active, deleted`). A relation
(`edge_ref`) column stores its member ids as a set of elements **and**
mirrors them into the `edges` table with a deterministic id
`EDGE-{row_id}-{field_key}-{target}`. Removals tombstone both the set member
and the edge; later re-adds win.

## Picking references

Relation cells (table and row page) show their targets as chips that are
**links**: clicking a chip opens the referenced page directly (a row target
opens its row page). Editing the relation is separate: the small pencil
button next to the chips (or clicking the empty cell / "Empty" placeholder)
opens the relation picker — there is no "+" button. The picker shows the
**current selection on top** as linked titles with an × to remove each, and
below a search box that filters both the current selection and the other
candidates. Candidates are listed by title only (no kind label). Picking a
candidate adds it: a `one` relation replaces the selection and closes the
picker, a `many` relation keeps the picker open for more picks.

## Paired relations (reverse column)

A relation column can be **paired** with a reverse column on the target
database (`config.relation.paired_column` names the partner on each side).
Both sides are ordinary `edge_ref` columns with their own members and edges,
kept in sync on every write: setting a cell emits the matching
`add_element`/`remove_element` ops on the partner rows in the same segment,
with one HLC per link change. Editing from either side updates the other.
A `one` relation rejects more than one target and replaces the previous
target on both sides. Self-relations (a column paired with another column on
the same database) work the same way. Rollups work on either side because
each side has its own edges (`relation = <column key>`). Deleting a row or
page leaves dangling members (resolved as missing), and deleting a database
leaves pair pointers that are treated as unpaired.

## Rollups

A rollup is a **computed, read-only column** whose definition lives in
`columns.config_json`:

```json
{ "prop_type": "rollup",
  "rollup": { "relation": "project", "direction": "forward",
              "target_field": "budget", "aggregate": "list", "display": "lines" } }
```

- `relation` is the key of the relation column to follow;
- `direction` is `forward` (the relation column lives on this table: the
  rollup reads the linked rows' property — e.g. a Task's Project budget) or
  `inbound` (a relation column on another table points at this row: the
  rollup aggregates those rows' property — e.g. a Project's total points,
  the original behaviour). When omitted it is inferred: forward when this
  table's relation column is unambiguous, otherwise inbound;
- `aggregate` is `list` (the default), `count`, `sum`, `min`, `max` or `avg`;
- `target_field` is the property on the other table to read (`count`
  ignores it);
- `display` (for `list`) is `inline` (comma-joined) or `lines` (one value
  per line).

In the UI, pick these in the rollup dialog (Add property → Rollup,
Change type → Rollup, or — on an existing Rollup column — the column menu's
**Configure rollup…**): the
*Relation property* dropdown lists this table's relations and relations on
other tables that point here; the *Property to get* dropdown lists the
related table's columns. Rollup cells and row page properties are
read-only.

The computed value is stored only in the read-model table
`row_field_rollup` and is never written to the operation log. Values are
recomputed on `ingest` whenever a row or column operation is applied; a
fresh replay therefore produces the same rollups. An empty list shows
nothing, a sum of no rows is `0`, and an average of no rows is empty.

## Reading rollups

`table`/`view` results include rollup columns with their computed value.
Deleted or dangling relation targets are ignored by the aggregate. `list`
results are sorted numerically for deterministic output.
