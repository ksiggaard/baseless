# ADR-0018: Board view layout and removal of the status property primitive

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** owner (product) + implementer

## Context

Views had two layouts (`table`, `list`). A kanban-style board is wanted: one
column per option of a single-select property, cards for rows, drag a card
to another column to change the property. The board needs per-view settings:
which property to base columns on, card size, which properties show on
cards, whether the row page's cover image is shown on top of cards, hidden
columns and column order.

Separately, the `status` property type was a prepopulated select duplicated
in the renderer (`PROPERTY_TYPES`), core (`COLUMN_PROPERTY_TYPES`) and
various `type === "select" || type === "status"` branches. It adds nothing
over `select` with options.

## Decision

**Board layout.** `VIEW_LAYOUTS = ["table", "list", "board"]` (error
`unknown view layout '<x>' (expected table|list|board)`; `set_view_options`
uses `unknown layout ...`). A view (or the database for "All rows") carries
an optional `board` config object, validated by `validate_board_config`:

    board = {
      by?: column key of a single-select property to base columns on,
      card_size?: "small" | "medium" | "large" (default medium),
      properties?: [column keys shown on cards],
      show_cover?: bool (row page cover image on top of the card),
      colored_cards?: bool (tint cards by the base Select option color),
      hidden_options?: [option names; "" = the No value column],
      order?: [option names; "" = No value]  (column order; unlisted follow)
    }

Saved on views in `query_json.ast.board` (returned by `upsert_view`,
`views`, and `table.views`), and on the database row in
`tables.board_json` via `set_view_options` for All rows. `table` returns
`board`: the selected view's own config when a view is active (never the
database's), else the database's for All rows. Row metadata gains
`page_cover` (the row page frontmatter cover) for card covers.

Renderer: View popover → Layout → **Board** uses the single-select property
to base the boards on (Select columns only — multi-select excluded);
**Cards…** opens one overlay (`openBoardCardsDialog`) that edits the base
property, card size, cover image, colored cards and visible card properties
(divider drag list); **Columns…** opens `openBoardColumnsDialog` for hidden
and ordered board columns (divider drag list). Columns are the property's options in
`config.options` order, reordered by `order`, plus options used in rows but
missing from the list, plus a trailing "No value" column. Cards show title
(opens row page), the page cover when enabled and the chosen properties;
dragging a card up/down inside its column reorders cards via `move_row`
(insertion indicator between cards; sorted views warn that custom order needs
the sort cleared); dragging a card to another column writes the base property
with `set_cell` (e.g. `null` for No value) and inserts at the drop slot;
`+` per column adds a card set to that option.
Board layout honors the view's `group_by`: each group renders its own board
(the base select property's options as columns) stacked under the group
headline, so grouped boards appear as multiple boards one under another;
without grouping there is one board. The sidebar Groups index and hide-group
controls apply as in table/list layouts. The sidebar/view-tab default icon for board is `view_kanban`.

**Status removed.** `status` is gone from renderer `PROPERTY_TYPES`,
`TYPE_DEFAULTS`, `coerceValue`, `parsePropertyValue`, `withOptions`,
filter ops, and the `app.js` select branches; and from core
`COLUMN_PROPERTY_TYPES` (now 15 entries). `config.prop_type` is validated
on `add_column`/`update_column` (`unknown prop_type '<x>'`; `status` →
`unknown prop_type 'status' (status was removed — use select)`). Legacy
columns already stored with `prop_type: "status"` read back as `select`
(core `table_column_defs` and `row_properties` normalise it; renderer
`propTypeForColumn` returns `"select"` for it), keeping their options and
values.

## Consequences

- Positive: boards are a first-class saved view (filters/sorts/row limit
  and per-view options still apply); status columns simply become selects.
- Negative / costs: `board` adds a column to `tables` (`board_json`, added
  by migration) and a field to view AST; two dialogs instead of one for
  board settings. `list_items` fallback on `table` still falls back to the
  database's list_items when a view has none (unchanged).
- Invariants: `core/tests/board_views.rs` (board view round trip, validation
  errors, All-rows board via set_view_options, status removal + legacy
  normalisation), existing `view_layout_table_list_and_all_rows_layout`.

## Alternatives considered

- **Reuse `group_by` as the board base property** — rejected: grouping is
  also a table/list layout feature; a board can have its own base
  independent of grouping, and board options (card size, properties,
  cover, hidden/order) are board-specific.
- **A board presets list on the database instead of per view** — rejected:
  board settings belong to the view like `list_items`/`layout`.
- **Keep `status` as an alias** — rejected: the owner explicitly wants the
  primitive gone; legacy data is normalised to `select` instead.
