# ADR-0075: Person address-book database

- **Status:** superseded by [ADR-0076](0076-remove-person-address-book.md)
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

The `person` column type only stored free-form name strings with a plain text
popover. Users want a real address book: a predefined People database with
names and contact information, sensible default options, and the ability to
extend it with more people or columns.

## Decision

- **Predefined database:** `people_database` ensures a single deterministic
  database `TBL-BASELESS-PEOPLE` exists (auto-created on first use, never
  re-seeded once present; readable in read-only workspaces when it already
  exists). The database is a regular workspace database with page-backed rows
  and deterministic table/column/seed-row ids so clients converge on one
  copy.
- **Default schema/options:** Name (title), Email, Phone, Role (Select with
  default options Designer, Developer, Project manager, Client contact,
  Vendor, Other), Company, Address (Place), Notes (long text). Six seeded
  default people populate the default options (Maya Chen, Jonas Berg, Sofia
  Lind, Elias Holm, Nora Patel, Priya Nair). Users can extend it through
  normal database operations: add rows/people, edit contact details, add
  custom columns, or add Role options.
- **Person value compatibility:** Person values keep storing unique person
  names (title text) in the same set-like row field as before, so existing
  data, filters, formulas and imports remain valid. The picker merges
  address-book rows with any current values that are not in the book as
  *Unlisted* entries.
- **Picker/UI:** `propertyValueElement` and table cells open `openPersonPicker`
  (search across name/email/phone/role/company/address/notes, multi-select
  chips, inline `New person` form using `add_row`, and an
  `Open address book` link). The property menus also expose
  `Open People address book`. Adding a Person column ensures the database
  exists. `person-model.js` owns the pure normalization/search/quick-add
  helpers.

## Consequences

- Positive: Person becomes a real contact directory with defaults and
  extension points while preserving existing workspaces and values.
- Negative / costs: values are name strings, so renaming a person in the
  address book does not rewrite existing cells (old names remain as Unlisted
  options); duplicate names collapse to the first address-book row.
- Invariants/tests: `core/tests/people_database.rs` pins default schema/rows,
  singleton behaviour, extension/replay and read-only handling;
  `test/person-address-book.test.ts` pins the model helpers and picker wiring.

## Alternatives considered

- **A separate Relation column to a manually created People database.**
  Rejected: makes every Person setup manual and does not give the Person type
  a default address book.
- **Per-column option lists for Person.** Rejected: duplicates contact data
  across databases and cannot grow into an address book.
- **Store person row ids instead of names.** Rejected for compatibility:
  existing person values/filters/formulas use names and would need a broad
  migration.
