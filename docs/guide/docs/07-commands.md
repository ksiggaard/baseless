---
id: DOC-GUIDE-COMMANDS
title: Commands & protocol
order: 7
icon: "material:terminal"
---
# Commands & protocol

The Electron shell spawns `baseless-core` and talks to it with one JSON
request per line on stdin and one JSON response per line on stdout:

```json
{"id":1,"cmd":"ingest"}
{"id":1,"ok":true,"result":{"applied":3}}
```

Workspace meta commands and read commands keep working in a read-only
workspace; every other command is rejected with `workspace is read-only`.
Commands that target a locked page/database are rejected with `locked`.

## Workspace

| Command | Description |
| --- | --- |
| `workspace_info` | workspace root, pretty name, readonly, version, last client |
| `workspace_set_name` | update the pretty name in `workspace.json` |
| `set_workspace_readonly` | toggle the workspace read-only flag |
| `workspace_check` | simple broken check: exists, parses, `last_client` not newer |
| `workspace_touch_client` | record the current app version as `last_client` |
| `workspace_stats` | pages/databases/rows/assets/log counts + sizes |
| `add_section` | add a custom sidebar section (`workspace.json` `sections`) |
| `rename_section` | rename a sidebar section |
| `delete_section` | delete a section; its pages/databases move back to Pages |
| `reorder_sections` | reorder sidebar sections (`ids` array order) |
| `set_element_section` | set/clear a page's or database's sidebar section (hidden `section` property) |
| `ping` | liveness check |
| `ingest` | apply new `log/` segments + re-index `docs/*.md` |

## Pages & elements

| Command | Description |
| --- | --- |
| `sidebar` | root/element list (pages + databases) with metadata |
| `page` | read a page: title, properties, body, blocks, locked, `view` options |
| `save_page` | write title/body/blocks/properties back to the `.md` file |
| `create` | create a `page` or `database` (optional `parent_id`) |
| `rename_element` | rename a page or database |
| `delete_element` | delete an element (and its descendants); optional `mode`: `cascade` (default) or `orphan` |
| `library` | flat list of every page and database with parent (Source) and `parentless` / `unreferenced` flags |
| `duplicate_element` | duplicate a page/database with descendants |
| `move_element` | set parent and sibling order |
| `set_icon` | emoji/material icon, uploaded image icon, or color; `kind: "workspace"` sets the workspace icon in `workspace.json` |
| `set_cover` | cover image path + vertical position |
| `set_favorite` | toggle favorite |
| `set_locked` | toggle the lock on a page or database |
| `set_view_options` | per-view density (`compact`/`normal`/`comfy`), font (`sans`/`serif`/`mono`), TOC on/off, `max_width` px (null clears) |
| `store_asset` | store bytes as a content-addressed asset |
| `clean_orphaned_assets` | remove unreferenced assets older than a grace period |

## Databases & relations

| Command | Description |
| --- | --- |
| `tables` | list databases |
| `views` | list saved views |
| `table` | rows + column labels + `column_defs` + `locked` + `view` options for one table |
| `view` | materialize a saved view |
| `add_column` | add a column (key, label, `field_type`, config) |
| `update_column` | change label, type or config (incl. rollup) |
| `add_column_option` | append an option to a select/multi-select column's `config.options` |
| `rename_column_option` | rename an option and every row using it |
| `delete_column_option` | delete an option and remove it from every row |
| `set_column_option_color` | set an option's background color |
| `reorder_column_options` | reorder a column's option list (`names`) |
| `reorder_columns` | reorder a table's columns (`tableId`, `ids`), stored as `sort_order` |
| `duplicate_column` | duplicate a column (`<key>_copy`, `<label> copy`, copies values) |
| `delete_column` | soft-delete a column |
| `add_row` | add a row (optional initial fields) |
| `move_row` | move a row to an index in the table's custom row order (`position` row field) |
| `delete_row` | soft-delete a row |
| `set_cell` | set one cell (scalar, set, relation, ordered list) |
| `set_row_property` | set a column value from a row page (`pageId`, `name`, `value`) |

## Querying & sync

| Command | Description |
| --- | --- |
| `query` | run read-only SQL against the index |
| `search` | fuzzy full-text search over pages and databases |
| `compact` | collapse a node's segments into one `CMP-*` segment |
| `export_snapshot` | write `manifest.json` + `snapshot.sqlite` + `blobs/` |

## Entity types & field types

Entities: `table`, `column`, `row`, `edge`, `attachment`, `view`. Field
types: `scalar`, `set`, `edge_ref`, `ordered_list`. Page properties live in
frontmatter; database entities live in `log/*.ndjson` operations
(`upsert`, `unset`, `add_element`, `remove_element`, `del`).
