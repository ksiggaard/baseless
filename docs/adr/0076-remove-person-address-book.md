# ADR-0076: Remove Person property type and People address book

- **Status:** accepted (supersedes [ADR-0075](0075-person-address-book.md))
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

ADR-0075 introduced a dedicated `person` property type backed by a predefined
People address-book database. After trying it, we decided not to carry a
separate Person primitive or a built-in address-book database. People can be
modelled with ordinary databases and relation/rollup columns when needed.

## Decision

- **Property type removed:** `person` is removed from the UI property type
  list, the core `COLUMN_PROPERTY_TYPES` validator, type defaults, coercion,
  parsing, spreadsheet import/export, bulk editor, filter/row defaults and
  formula receiver hints. New columns declaring `prop_type: "person"` are
  rejected (`unknown prop_type 'person'`).
- **Predefined database removed:** the `people_database` protocol command and
  the `TBL-BASELESS-PEOPLE` creation/default-seed code are deleted. The
  `person-model.js` helpers, Person picker/table-cell UI, Person CSS and the
  People address-book database are removed.
- **Existing values:** legacy rows that stored a list of names remain normal
  set values and read as multi-select when their old `prop_type` is no longer
  recognised; no destructive migration is performed. The demo workspace's
  People database and Person columns are deleted.
- **Docs/ADRs:** the bundled guide and command reference no longer list the
  Person type or `people_database`. ADR-0075 is retained as superseded.

## Consequences

- Positive: one fewer special-case property type and no hidden/built-in
  database; teams can still model contacts using a normal database plus a
  relation column and rollups.
- Negative / costs: removes the address-book defaults and Person picker added
  in ADR-0075; workspaces that want contacts must create their own database.
- Invariants/tests: `core/tests/person_removed.rs` pins rejection of the
  removed type/command; `test/person-removal.test.ts` pins removal from the
  renderer/docs/ADRs.

## Alternatives considered

- **Keep the type but hide the address book.** Rejected: the requested change
  is to remove the Person attribute and the People address-book database.
- **Keep a compatibility Person type with no UI.** Rejected: an unmaintained
  special type adds dead code and ambiguous coercion; normal multi-select /
  relation columns cover the need.
