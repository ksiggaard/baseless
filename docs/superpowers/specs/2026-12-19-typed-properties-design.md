# Typed Properties (Notion-style) — Design

**Date:** 2026-12-19
**Scope:** Renderer (`properties-model.js` pure helpers, `app.js` property UI,
`styles.css`), guide. No new core protocol commands (`save_page` already persists
arbitrary frontmatter properties).

## Intent

Turn the read-only key/value property list under the page title into Notion-style
typed properties:

- Each property row shows a **type icon** (≡ text, # number, ◎ select, ⋯ multi-select,
  ◉ status, 📅 date, 👤 person, 🔗 files, ☑ checkbox, 🔗 url, @ email, ☎ phone, ≡ long
  text, ⏱ created time/by, last edited time/by, etc.), the name, and an **editable
  value** rendered by type.
- Clicking a row (or its drag handle) opens the **property menu**: Rename, Edit
  property (change type), Property visibility ▸ (Always show / Hide when empty /
  Always hide), Duplicate property, Delete property, Customize layout.
- `+ Add property` opens the Notion-style picker: property-name input + searchable
  type list (type icon + label). Choosing a type creates the property with a default
  value and starts editing.
- Long text properties have a shape submenu: Paragraph / Bullets / One-liner.
- `Property visibility` hides rows per the setting (hidden rows still can be shown in
  the menu).

## How the type is stored (`docs/*.md` frontmatter)

Pages are plain Markdown + YAML frontmatter; the type must be on disk so sync and
other clients round-trip it. Options:

- **(A) Inline type tag on the key** — `status#select: draft`. Zero extra properties,
  but keys with `#` break queries/exports.
- **(B) Sidecar `types` map** — frontmatter `types: {status: select, price: number}`.
  Keys stay clean (`status: draft`), one place for the schema, travels with the page.
  Risk: a user property named `types` collides (reserved).
- **(C) Types in `workspace.json`** per-workspace schema keyed by property name. Not
  per-page (two pages can use `status` differently) and not part of the document.

**Decision: (B)** — `types` map in the page frontmatter, plus `prop_meta` for
visibility/long-text shape:

```yaml
types:
  status: select
  price: number
  notes: long_text
prop_meta:
  notes:
    long: bullets
  internal:
    show: hidden
```

`types` and `prop_meta` are reserved system properties: hidden from the property
list, in `LOCKED_PROPERTIES` + `HIDDEN_SYSTEM_PROPERTIES`, rejected as names in
`+ Add property`. Unknown/missing types infer from the value.

Value encoding per type (plain YAML values):

| Type | Frontmatter value |
|------|-------------------|
| text, url, email, phone, date, created_* / last_edited_* | string (checkbox: bool) |
| number | number |
| select, status | string |
| multi_select, person, files | list of strings |
| long_text | string (may be multiline) |

Defaults when `types[name]` is absent: `true/false` → checkbox; number → number;
array → multi_select; `https?://` → url; `a@b.c` → email; `YYYY-MM-DD` → date;
otherwise text. Unknown type names → text.

## Pure helpers (`electron/renderer/properties-model.js`, tested in `test/`)

- `PROPERTY_TYPES`: ordered `[{ id, label, icon, disabled? }]` — text, number,
  select, multi_select, status, date, person, files, checkbox, url, email, phone,
  long_text, created_time, created_by, last_edited_time, last_edited_by, button,
  place, id; plus formula/relation/rollup shown as disabled "soon".
- `TYPE_BY_ID`, `isPropertyType(id)`.
- `inferType(value)` → type id.
- `normalizeTypes(raw)` → validated `{name: type}`.
- `normalizeMeta(raw)` → validated `{name: {show?, long?}}`.
- `propertyEntries(props, types, meta, locked)` → `[{ name, type, value, icon, show }]`
  for user properties in insertion order (filters `locked`, `types`, `prop_meta`).
- `visibleEntries(entries)` → filters `show === "hidden"` and `show === "empty" &&
  isEmpty(value)`.
- `isEmptyValue(type, value)` / `TYPE_DEFAULTS[type]`.
- `coerceValue(fromType, toType, value)` → best-effort conversion on type change.
- `parsePropertyValue(type, raw)` → `{ ok, value, error }` (number/url/email/date
  validation; "" clears).
- `propertyDraft(type, value)` → editable string; `optionsFor(props, types, name,
  type)` → distinct existing option values of same-type properties.
- `statusColor(label)` → palette index 0..N (deterministic hash) for pills.
- `longShapeOf(meta, name)` → "paragraph" | "bullets" | "oneline" (default paragraph).

## Renderer UI

- Inline list under the title: rows `.prop-row` = `[type icon] [name] [value editor]`.
  Hover shows the drag handle `⋮⋮` and `⋯`; clicking the handle/row opens the
  property menu. No more boxed table look (borderless rows like Notion).
- Value editors by type:
  - text/url/email/phone: inline input, Enter/blur commits, Escape cancels (empty
    clears the property value; the property stays with an empty default).
  - number: numeric input (invalid → inline warning, no commit).
  - checkbox: clickable box.
  - date: `<input type="date">`.
  - select/status: pill (colored) + popover with options + "Add option" input + Clear.
  - multi_select: list of pills + popover with checkboxes + add option + Clear.
  - person / files: comma-separated names; files also have "Add file…" via picker.
  - long_text: value popover with Paragraph / Bullets / One-liner + textarea.
- Property menu: Rename (prompt), Edit property ▸ (type list, current checked),
  Property visibility ▸ (Always show / Hide when empty / Always hide, current
  checked), Duplicate property, Delete property, Customize layout (opens the page
  `⋯` Layout submenu).
- `+ Add property` picker: "Property name" input + search + type list; choosing a
  type creates `types[name] = type` and a default value, then opens the value editor.
- All writes go through `save_page` with `properties` overrides (null deletes):
  changing a value sends `{name: value}`, type change sends `{types: {...}}`, meta
  change `{prop_meta: {...}}`, rename sends `{old: null, new: value, types: …, prop_meta: …}`.

## Non-goals (v1)

- Formula / Relation / Rollup behavior (picker shows them disabled), Button
  actions, Place map, ID generation, AI Autofill/Translate.
- Database-level property types.
- Drag-reordering rows (Customize layout defers to the page Layout submenu).

## Core

- No protocol changes. `save_page` round-trips `types`/`prop_meta` maps as ordinary
  frontmatter (covered by a core round-trip test in `core/tests/view_options.rs` or
  new `core/tests/properties.rs`).
