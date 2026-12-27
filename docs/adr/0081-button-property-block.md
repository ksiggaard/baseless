# ADR-0081: Button property and block with action flows

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Databases and pages need lightweight, non-code automation: a button that
prompts for input, derives values with formulas, branches on conditions and
performs database/page actions. Users asked for button definitions local to
the database (a property) or the page (a block), with a visual draggable
action editor and formulas as the advanced escape hatch.

## Decision

- **Definition storage**
  - A Button property is a database column with `config.prop_type: "button"`
    and `config.button = {v, label, size, color, actions}`. The core accepts
    `button` in `COLUMN_PROPERTY_TYPES` and validates the config shape, sizes
    (`small|medium|large`), colours, action types, dialog field types, open
    targets/modes, filter operators and formula syntax in `expr`,
    `condition` and `valueExpr`; unknown extra keys are preserved. Row pages
    expose it as a `button` entry with an empty value.
  - A Button block is a fenced ```button code block (`lang: "button"`) whose
    body is the same JSON config, stored in the page markdown; this requires
    no new core schema or protocol commands.
- **Pure model** (`button-model.js`, typed with `.d.ts`): normalizes configs
  and action trees, parses/serializes JSON, and provides immutable helpers to
  create, update, insert, move and remove actions (including paths into
  `if` then/else branches; moving an action into its own descendant is
  ignored).
- **Flow runtime** (renderer): each press starts a fresh flow-scoped variable
  map. Actions run in order with async dialog/modal prompts and disabled,
  loading button feedback while running. Implemented actions:
  - **Dialog / modal**: typed inputs (text, long text, number, checkbox,
    date, select, URL, email) with required validation and defaults; values
    become temporary variables.
  - **Set variable**: evaluates a formula into a temporary variable.
  - **If / else branch**: evaluates a formula condition and recursively runs
    nested actions.
  - **Open page / database**: page, database or current-page target in
    Navigate to, New tab, Modal or Side panel mode (database targets can also
    open the current page).
  - **Create database entry**: evaluates mapped field formulas and calls
    `add_row`.
  - **Set page properties**: evaluates mapped formulas and writes via
    `set_row_property` (row pages), `save_page` (plain pages) or
    `update_template` (template pages), so property buttons can read/write
    other properties on the current page/row.
  - **Query rows**: filters current or another database, stores matched rows
    in a flow variable and optionally shows a read-only results modal.
  - **Batch update / Batch delete**: filters matching rows, evaluates
    per-row formulas for updates (`set_cell`) or asks for destructive
    confirmation before deleting (`delete_row`).
  - **Append / prepend blocks**: evaluates `{{formula}}`/`=formula` block
    text and saves the page with new blocks at the end or start.
- **Formula evaluation**: `eval_formula` gains optional `vars`, converted to
  formula values (`var_from_json`) and evaluated in a variable scope that
  takes precedence over same-named row properties. Flow formulas use the
  existing formula language, so syntax and functions stay consistent with
  Formula columns.
- **Editor**: `openButtonEditor` is a modal dialog with label/size/colour,
  live preview, formula fields with variable autocomplete and Preview,
  draggable action cards with branch drop targets, keyboard up/down/remove
  controls, and per-action field editors. Property buttons are configured
  from the column menu/property menu; block buttons have a gear button.
- **Read-only/locking**: property/table/block buttons render disabled in
  read-only pages/workspaces and the core rejects mutations on locked
  databases/pages (existing checks).
- **Summary blocks/sparklines** were implemented separately in ADR-0080;
  **pinned properties** in ADR-0079.

## Consequences

- Positive: powerful local automation with no global registry and no new
  protocol commands beyond `eval_formula.vars`; definitions stay in the
  database/page so copies and templates travel naturally; formulas and
  validation are shared with the rest of Baseless.
- Negative / costs: flows run in the renderer and are sequential; no
  background/scheduled execution; button configs are JSON inside markdown for
  blocks (hidden behind the editor); query result variables hold row objects
  whose formula conversion is text-oriented, so cross-row formulas should
  mostly use query display/ids or per-row batch actions.
- Invariants/tests: `test/button-model.test.ts` covers normalization, action
  tree mutations and UI/docs wiring; `core/tests/buttons.rs` covers column
  round-trip, row-page exposure and validation rejection; `core/tests/formulas.rs`
  covers `eval_formula` with temporary variables; `test/guide-docs` keeps the
  command reference complete.

## Alternatives considered

- **Global button registry.** Rejected: definitions belong to the database
  property or the page block; no shared registry or extra entity type.
- **Persisted variables.** Rejected: variables are flow-scoped and temporary;
  durable values belong in page/database properties.
- **Execute flows in the core.** Rejected: dialogs, modal results, overlays
  and page navigation are UI concerns; core validation and formula
  evaluation provide the trusted pieces without adding a scripting engine.
- **Free-text scripts only.** Rejected: a draggable action-block editor makes
  flows accessible to non-coders while formula fields remain the advanced
  escape hatch.
