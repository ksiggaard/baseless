# ADR-0034: Database page templates and dynamic references

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Databases need reusable page templates for new rows: each database may have
0..n templates with content (including inline databases), a title and preset
properties, one optional default, and a split New-page button so users can
pick a template (or a blank row) per creation. Templates also need values
resolved at creation time from the row's properties, page title and the
current date/time (`@prop.Status`, `@page.title`, `@date.today`,
`@date.now.hour`, …).

## Decision

- **Templates are hidden pages, not a new entity type.** A template is a
  regular `docs/DOC-….md` page with frontmatter:
  - `parent: <table_id>` (hides it from the sidebar tree like row pages)
  - `template_for: <table_id>`
  - optional `template_title` (new-row title; absent = template page title)
  - optional `template_props` (preset column values object)
  - optional `template_default: true`
  Its page title is the template's display name and its body is the content
  (all block types, including `inline-database` fences). This reuses the
  normal page editor, search exclusion and Git sync without a separate store.
- **Protocol:** `table` returns `templates: [{id, name, title, default,
  properties}]`; new commands `create_template`, `update_template` and
  `delete_template` manage metadata; `add_row` accepts `templateId`
  (omitted = default template, `""` = blank, id = explicit template).
  Caller-supplied `fields` override preset properties. Setting a default
  clears the flag on the table's other templates.
- **Row creation copies the template page body** into the new row page and
  writes the resolved title/preset values as the row's cells. Template pages
  are hidden from `sidebar`, `library` and `search`; deleting a database
  cascades to its template pages via the existing child relationship.
- **Dynamic references** are resolved in the title, preset property values
  and content when a row is created:
  - `@prop.<key or label>` (case-insensitive, supports labels with spaces)
  - `@page.title`
  - `@date.today`, `@date.yesterday`, `@date.tomorrow` (`YYYY-MM-DD`, UTC)
  - `@date.now` (`YYYY-MM-DD HH:MM:SS`, UTC) and components
    `.year/.month/.day/.hour/.minute/.second` on `today`/`now`/`yesterday`/
    `tomorrow`; `@date.now.timezone` = `UTC`
  - `@@` escapes a literal `@`; unknown `@prop.*` tokens are left intact.
- **UI:** the database footer uses a split `+ New page` button (primary =
  default/blank template, dropdown = choose template, Blank page, New/Manage
  templates). Creating a template opens its page directly (no creation popup):
  the template page mirrors a database row page, with the database's columns
  as preset-property rows, a full page block editor for content, and a banner
  for the new-row title, default flag and dynamic-reference syntax. A Templates
  manager dialog lists templates to open or delete them.

## Consequences

- Positive: templates are ordinary pages, portable and Git-synced, with full
  block editor support and inline databases; row creation is atomic in core.
- Negative / costs: template listing parses active `doc_ref` properties on
  each `table` read (small); template pages must be filtered out of sidebar,
  Library and search.
- No workspace database migration: frontmatter fields are additive and
  older readers simply ignore and hide the pages via `parent` table.
- Invariants/tests: `core/tests/page_templates.rs` pins metadata/default/
  delete, automatic default/explicit/blank row creation, preset fields,
  dynamic tokens, inline database copying and hiding from sidebar/library/
  search; `test/page-templates.test.ts` pins the renderer model and UI hooks.

## Alternatives considered

- **Store template bodies in a table JSON column** — rejected: duplicates the
  block parser/serializer and breaks inline database rendering and page
  editing.
- **Represent templates as rows** — rejected: they would appear in views,
  filters, boards and row counts; hiding them via filters is fragile.
- **Resolve dynamic references live while viewing a page** — rejected:
  stored content would drift from what was created; resolving once at row
  creation keeps the new page ordinary editable markdown.
