# ADR-0056: AI-created databases use typed properties and normalized rows; Web mode may create new databases

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0054 (Web mode write scope now includes creating a new database)

## Context

The assistant can already research content in Web mode and write pages, but a
database needs more than a list of columns: the title column is special, each
property needs the right Baseless type (`select` for brands/categories with
options, `url` for links, `number` for prices with formatting, etc.), and row
values must match those types. `create_database` previously only accepted a
title, forcing many `add_column`/`add_row` calls with raw configs, and Web mode
blocked database creation entirely. Asking for a phone database (name, brand,
url, price) exposed both gaps.

## Decision

- **One-shot typed schema:** `create_database` accepts `titleColumnLabel`,
  `columns` (`{key?, label, type, options?, number?, config?}`) and `rows`
  (objects keyed by column key, `title` for the primary column) in addition to
  title/parentId. `electron/ai-database.js::normalizeDatabasePlan` converts
  this into the required title column label, typed `add_column` configs and
  normalized row fields:
  - title column: `titleColumnLabel`, or an explicit/first name/title column
    is mapped onto the existing required title column instead of duplicating
    it;
  - type inference when `type` is omitted (brand/category → `select`, url/link
    → `url`, price/cost → `number`, date → `date`, tags → `multi_select`, etc.)
    with explicit types winning;
  - `select`/`multi_select` options collected from supplied options and row
    values, with stable palette colors;
  - `number` config respects explicit formatting and otherwise infers a
    currency prefix/suffix from row strings (`$`, `€`, …), thousands and
    decimals; row strings like `$1,099` become numeric values;
  - urls gain `https://` when a bare `www.`/domain was supplied; row keys match
    column keys or labels.
- **Existing add_column path normalized too:**
  `normalizeAddColumnArgs` derives `field_type`/`config` from `prop_type`,
  normalizes select options and number formats, so both `create_database` and
  separate `add_column` calls produce sensible properties.
- **Web mode scope:** Web mode may call `create_database` and populate it via
  its `columns`/`rows`; `add_column`/`add_row` are allowed only for database
  ids created during the current Web session (renderer gate in
  `aiWebDatabaseWriteAllowed`). Existing databases/pages remain read-only in
  Web mode. Build mode keeps the full database toolset.
- **Prompts/tools/guide:** `create_database`, `add_column` and `add_row`
  descriptions explain typed properties and value shapes; Build/Web prompts
  instruct the assistant to pick fitting types, avoid all-text schemas and
  duplicate title columns, include rows in the same call when data is ready,
  and `open_item` the new database so it is shown. The bundled AI guide
  documents database creation with typed properties and Web mode's new-database
  exception.

## Consequences

- Positive: requesting a phone database (name, brand, url, price) yields a
  ready-to-use database with a renamed title column, Brand select options,
  clickable URL cells, numeric Price formatting and normalized rows in one
  tool call; Web research can produce both pages and databases.
- Negative / costs: heuristic type inference can be imperfect when a property
  name is ambiguous; explicit `type`/`number`/`options` override it. Creating a
  large database is a sequential core write per column/row, and Web-created
  database ids are remembered only for the current process session.
- Invariants/tests: `test/ai-database.test.ts` pins typed schema/row
  normalization, title de-duplication, inference, option colors and number
  config; `test/ai-modes.test.ts`, `test/ai-tools.test.ts` and
  `test/ai-ui.test.ts` pin Web/Builder allowlists, gating, prompts and tool
  schemas.

## Alternatives considered

- **Require the model to emit many `add_column`/`add_row` calls:** rejected;
  slower, more error-prone, and likely to make everything text. The shorthand
  planner keeps schemas consistent while individual tools remain available.
- **Create a separate database-building UI/tool DSL:** rejected; extending the
  existing `create_database` tool keeps the provider contract small.
- **Let Web mode edit any database:** rejected; web pages are untrusted input,
  so Web mode only gets additive creation of a new database and edits to that
  newly created database, while existing data stays protected.
