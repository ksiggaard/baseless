# Sidebar: page-like new-page row, search, custom collapsible sections — Design

**Date:** 2026-12-19
**Scope:** Core (`workspace.rs` sections, element `section` property, commands),
renderer sidebar (`app.js`, `sidebar-model.js` pure helpers, `styles.css`), guide.

## Intent

Make the sidebar feel like an app sidebar:
- **"+ New page" is not a button** — it looks like another page row (same row look
  as sidebar pages: icon + label, hover highlight) and opens the page/database menu.
- **Search** box at the top filters the sidebar live; Enter opens the fuzzy finder.
- **Custom collapsible sections** ("Customize sidebar"): user-defined named sections
  the root-level pages/databases can be dragged into.

## Decisions (agreed in conversation)

- Root-level pages get a **hidden `section` property** (frontmatter `section: SEC-…`;
  databases: `tables.section` column) holding the section id they belong to.
- **Deleting a section moves its pages back into the Pages category** (clears `section`).
- The **Pages** category only exists while it has content (root elements without a
  section, after search filtering).
- Each section headline (Pages and each custom section) has a **"+"** button that
  creates a new page/database directly in that section.
- Drag & drop: dragging a root element onto a section (header/empty area) assigns
  it to that section; dragging from a section onto the Pages header clears the
  assignment. Existing tree DnD (reparent/reorder) still works for rows.

## Data model

- `workspace.json` gains `"sections": [{"id":"SEC-xxxxxxxxxxxx","name":"Work"}]`.
  Ids are `SEC-` + 12 random hex chars; order = array order.
- Page membership: frontmatter `section` (hidden system property).
- Database membership: `tables.section TEXT` (migration; table upsert field
  `section`, `null` clears).
- Sidebar elements expose `section` (id or null). `workspace_info` exposes
  `sections`.

## Core commands

- `add_section { name }` → `{id, name}` (name required, trimmed).
- `rename_section { id, name }` → `{id, name}`.
- `delete_section { id }` → removes the section and clears `section` on every page
  (skips locked pages) and database (skips locked databases) that referenced it.
- `set_element_section { kind: "page"|"database", id, section: id|null }` → sets/clears
  the hidden property; read-only workspace and locked elements are rejected by the
  existing gates.
- All are workspace/layout commands: allowed in a read-only workspace only when
  they don't write content (sections themselves live in `workspace.json`); the
  element-membership write respects the read-only gate like other mutations.

## Sidebar layout

```
[brand]
[Search or ask…            Ctrl+P]
[＋ New page]                ← page-like row
Favorites (if any)
Section A  [+]
  page rows...
Section B  [+]
  page rows...
Pages  [+]                   ← only when it has root elements without a section
  page rows...
[Customize sidebar]
[workspace footer]
```

## Search

- Live filter: case-insensitive substring match on element title (and id);
  children of a matching page are shown when the parent matches.
- Enter opens the fuzzy finder with the current query; Escape clears.

## Pure helpers (`sidebar-model.js`, node:test)

- `partitionSidebar(elements, sections, query)` → `{ favorites, groups: [{ section,
  items }], pagesItems }` with section membership (unknown section → Pages),
  search filtering, Pages hidden when empty.
- `normalizeSections(raw)` — validates the workspace_info sections array.

## Left to the builder

- Exact spacing/typography of the search box and the new-page row; section header
  "+" visibility (hover or always); section menu styling (reuse page-menu).
- Drag ghost reuse; drop highlight on section headers.
- Section collapse state in `state.sidebarSections` (`sec:<id>` keys, default open).
