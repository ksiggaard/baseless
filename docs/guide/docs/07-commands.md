---
id: DOC-GUIDE-COMMANDS
title: "Advanced reference: files & automation"
order: 7
icon: "material:terminal"
section: SEC-DOCS
---
# Advanced reference: files & automation

You do **not** need this page to use Baseless. Everything in the app can be
done with the mouse and keyboard. This reference is for curious users who
want to know where their data lives, how to back up or move a workspace by
hand, or how to automate Baseless from scripts.

## What is stored in a workspace folder

A workspace is an ordinary folder. These are the things inside it:

```text
workspace.json        name, icon, read-only flag, regional settings, content settings, schema version, optional S3 storage settings + file manifest (`storage`)
docs/*.md             pages (markdown files with a small settings header; drawing blocks use a ```baseless-drawing fence)
log/*.ndjson          databases: saved change files
assets/               central media library (images, video, audio, files, icons)
attachments/          legacy uploaded files (still read and listed in Media)
ai/                   optional workspace AI instructions, memory and skills (can be synced)
local/                temporary search cache (safe to delete; rebuilt automatically)
.baseless/            private settings, storage credentials and AI chats for this computer (not shared)
```

- **Pages** are readable markdown files. Each has a stable page id in its
  header, so renaming a page does not rename the file. Creation details
  travel with the page, while changing last-edited details stay on this
  computer so Git sync does not create needless conflicts; older pages are
  tidied up automatically when first opened.
- **Empty paragraphs** used for vertical spacing are stored as a standalone
  `<!-- Space -->` line in the page markdown, so they survive reopening while
  remaining an invisible HTML comment to ordinary markdown readers.
- **Block captions** under image, video, drawing, chart and Mermaid blocks are
  stored immediately after the block as an HTML comment line
  `<!-- baseless-caption: … -->`. Captions are single-line text; `&` and `-->`
  are escaped as `&amp;` and `--&gt;` inside the comment so it stays valid
  Markdown while remaining invisible to ordinary markdown readers.
- **Mermaid diagrams** are ordinary fenced `mermaid` code blocks (`lang:
  "mermaid"`) rendered locally in the app; they need no separate storage
  format.
- **Charts** are ordinary fenced `chart` code blocks (`lang: "chart"`) whose
  body is JSON chart settings (database id, properties, aggregation, filters,
  palette, legend, type). The renderer queries the referenced database and
  renders the chart as SVG; no extra database tables or files are created.
- **Formula summaries and sparklines** are ordinary fenced `summary` code
  blocks (`lang: "summary"`, also read as `formula-summary`) whose body is
  JSON settings (`kind: "metric"|"sparkline"`, `tableId`, `column`,
  `aggregation`, `title`, `prefix`, `suffix`, `decimals`, `color`). They are
  read-only and computed by the renderer from live database rows.
- **Buttons** are stored as a **Button** column with `config.prop_type:
  "button"` and `config.button = {v, label, size: "small"|"medium"|"large",
  color: "accent"|"neutral"|"green"|"blue"|"orange"|"red"|"purple", actions:
 [...]}` on a database, or as ordinary fenced `button` code blocks
  (`lang: "button"`) on a page. Action types: `open`, `dialog`, `set`, `if`,
  `create_row`, `set_props`, `query`, `batch_update`, `batch_delete`,
  `append_blocks`, `prepend_blocks`. Formulas in `expr`, `condition`,
  `valueExpr` and filter values are validated by the core; unknown extra keys
  are preserved.
- **Spoiler blocks** are ordinary fenced `spoiler` blocks (` ```spoiler `)
  whose body is kept verbatim in page markdown; the app shows varying-length
  redaction bars until the eye button is clicked.
- **Drawing blocks** (`/inline-drawing` or standalone drawing pages) live in the
  page markdown as a fenced `baseless-drawing` block. The payload is compact,
  LZString-compressed JSON of the drawing scene (shapes, text, arrows,
  freehand strokes, page/database link cards, an optional crop frame that sets
  the inline viewport, optional `ref` references for inlining an existing
  drawing from another page, optional `full_width` for the near-full-width
  inline layout (omitted = normal content width), canvas `colorMode`
  (`light`/`dark`; omitted theme follows the app), and `grid`/`snap` toggles),
  chunked on blank lines for friendlier Git diffs.
  A drawing block can be embedded in any page or be the whole content of a
  standalone drawing page; the `/existing drawing` slash command inserts a
  linked reference to an existing drawing block.
- **Databases** are saved as change files in `log/`; Baseless reads them and
  builds a temporary search cache in `local/`.
- **S3 file storage** — when configured for a workspace, `workspace.json`
  `storage` stores the non-secret S3-compatible endpoint, bucket, root prefix,
  mode (`backup` or `on_demand`), selected relative paths and `files` manifest
  (`{path: {key, size, sha256, uploadedAt, contentType}}`); credentials live
  only in `.baseless/storage-auth.json`. Selected files are uploaded to
  `<prefix>/<workspace-relative-path>` using S3 Signature Version 4. The
  renderer loads workspace assets through the `baseless-asset://workspace/…`
  protocol, which fetches missing on-demand files from S3 into the local
  workspace cache when opened. No new core protocol commands are added; the
  feature is implemented by workspace IPC handlers (`storage:*`).
- `local/` is a cache. You can delete it and reopen the workspace; Baseless
  rebuilds it from `docs/` and `log/`. Do not copy `local/` into backups if
  you want smaller backups.
- Because all real data is in `workspace.json`, `docs/`, `log/`, `assets/`
  and `attachments/`, copying the workspace folder is a complete backup.
  Restore by copying that folder back and opening it in Baseless.
- A workspace last opened by a newer Baseless version is refused by older
  apps, so keep a copy before upgrading the app if you might need to go
  back.
- Optional Git hosting stores per-machine settings (`remoteUrl`, `branch`,
  `auth`, `sshKeyPath`) in `.baseless/git.json`; `.gitignore` excludes
  `local/` and `.baseless/`. The shell manages Git sync, branches and merge
  conflict resolution (ADR-0026); local-only workspaces are unaffected.

## Backing up and database migrations

Always back up before upgrading a workspace that needs a new database
format. Copy the folder somewhere safe, or use the **Back up workspace**
button in the migration warning dialog. That button creates a sibling folder
named `<workspace>-backup-YYYYMMDD-HHMMSS` and skips the disposable
`local/` cache.

Releases that change the workspace format include versioned migrations in
the latest build. Migrations are applied in order and `workspace.json`
`schema_version` records the last completed step, so a failed migration can
be retried and skipped app releases are handled automatically. Releases
without a workspace format change show no migration warning.

From a terminal you can inspect or migrate a workspace with the bundled CLI
script (requires Node.js):

```bash
# Dry run (default): runs migrations on a temporary copy, original untouched
npm run migrate:workspace -- --root /path/to/workspace

# Back up first, then apply pending migrations in place
npm run migrate:workspace -- --root /path/to/workspace --apply

# Apply without the automatic backup
npm run migrate:workspace -- --root /path/to/workspace --apply --no-backup
```

The same operations are available through the app's core process. It speaks
one JSON request per line on standard input and returns one JSON response per
line. Workspace metadata commands and read commands keep working in a
read-only workspace; every other mutating command is rejected with
`workspace is read-only`. Commands that target a locked page or database are
rejected with `locked`.

## Workspace

| Command | Description |
| --- | --- |
| `workspace_info` | workspace root, pretty name, readonly, version, last client, normalized `content` policy (icon/image/cover switches + `allowed_file_formats`) and `home` config/toggles/pins |
| `workspace_set_name` | update the pretty name in `workspace.json` |
| `workspace_set_regional` | update regional formatting in `workspace.json` `regional`: `decimal` (`.`\|`,`), `thousands` (`,`\|`.`\|`" "`\|`"'`\|`""` none; must differ from decimal), `date_format` (`iso`\|`euro`\|`us`\|`friendly`), `week_start` (0=Sunday\|1=Monday), `time24` (bool); partial updates keep the rest; `workspace_info` returns `regional` |
| `set_author` | set the author name shown as creator of new pages and last editor on this computer (blank falls back to `BASELESS_AUTHOR` or the system username); per-install setting driven by Settings → Application |
| `set_workspace_readonly` | toggle the workspace read-only flag |
| `workspace_set_mcp` | allow or disallow MCP access for this workspace (`allow_mcp` bool, stored in `workspace.json`; default allowed, app-wide MCP switch is separate and off by default) |
| `workspace_set_mcp_writes` | allow or disallow MCP write tools for this workspace (`allow_mcp_writes` bool, stored in `workspace.json`; default false; app-wide MCP write switch and workspace `allow_mcp` must also be on) |
| `workspace_set_web` | allow or disallow LAN web sharing for this workspace (`allow_web` bool; disabling also clears `allow_web_writes`), stored in `workspace.json`; `workspace_info` returns `allow_web` and `allow_web_writes` |
| `workspace_set_web_writes` | allow or disallow edits through LAN web shares (`allow_web_writes` bool; requires `allow_web`; also requires a sharing password before creating write shares) |
| `workspace_set_content` | partial update of `workspace.json` `content`: `allow_emojis`, `allow_images`, `allow_cover_images`, `allow_icon_images`, `allow_icon_colors` (booleans, default true) and `allowed_file_formats` (array of `images`\|`audio`\|`video`\|`documents`\|`other`; default all, `[]` disables uploads); enforced on `set_icon`, `set_cover` and `store_asset`; allowed in read-only workspaces |
| `workspace_set_media` | set workspace media settings in `workspace.json` `media`: `exclude_from_git` boolean (managed in the Media view; main process updates `.gitignore` and untracks media) |
| `workspace_set_home` | partial update of `workspace.json` `home` for the dynamic Home space: booleans `enabled` (default false), `show_recent`, `show_dates`, `show_insights`, `show_pinned` (default true) and `pinned` array of `{kind: "page"\|"database"\|"row", id, table_id?}` (deduplicated; row table_id optional string); returns `{home}`; allowed in read-only workspaces |
| `workspace_check` | simple broken check: exists, parses, `last_client` not newer |
| `workspace_touch_client` | record the current app version as `last_client` |
| `workspace_migrations` | read-only migration status: `schema_version` (workspace), `latest` (this build), `newer` (workspace needs a newer app), `pending` (each `{version, app_version, title, description, data_loss_risk}`) |
| `workspace_migrate` | apply all pending workspace migrations in order and stamp `workspace.json` `schema_version`; `fresh: true` stamps a newly created workspace with the latest version without running migrations; `dry_run: true` applies migrations to a temporary copy (excluding `local/`) and returns `{dry_run: true, wouldApply, schemaVersion}` without touching the original (allowed in read-only workspaces) |
| `workspace_stats` | pages/databases/database pages/assets/log counts + sizes |
| `add_section` | add a custom sidebar section (`workspace.json` `sections`) |
| `rename_section` | rename a sidebar section |
| `delete_section` | delete a section; its pages/databases move back to Pages |
| `reorder_sections` | reorder sidebar sections (`ids` array order) |
| `set_element_section` | set/clear a page's or database's sidebar section (hidden `section` property) |
| `ping` | liveness check |
| `ingest` | apply new `log/` segments + re-index `docs/*.md` + rebuild the search index (`search_docs`) |
| `optimize_database` | tidy the local search cache (compaction + statistics); records `last_optimize_at` locally; returns `before_bytes`, `after_bytes`, `saved_bytes`, `pages_before`, `pages_after`, `page_size`, `analyzed_tables`, `elapsed_ms`, `last_optimized_at`; allowed in a read-only workspace |
| `database_health` | read-only health of the local search cache: `score` (0–100), `level` (`good` ≥ 80, `ok` ≥ 50, `messy`), `issues` strings, `last_optimized_at`, `days_since_optimize`, `size_bytes`, `page_count`, `free_pages`, `free_bytes`, `free_ratio`, `wal_bytes` |
| `rebuild_search_index` | rebuild the search cache (`search_docs`: every page body + database-page property values + database names/columns/page values); returns `{indexed, pages, databases, text_chars, elapsed_ms}`; runs automatically on `ingest` and after mutations |

## Pages & elements

| Command | Description |
| --- | --- |
| `sidebar` | root/element list (pages + databases) with metadata; database elements include `views: [{id, name, icon}]` in tab order |
| `page` | read a page: title, properties, body, blocks, locked, `view` options; a database page also returns `row` and `row_properties` (relation columns: `type: "relation"`, `value` = member ids, `titles` = resolved titles with raw-id fallback; rollup columns: `type: "rollup"` with the computed value in `value`); a template page also returns `template` (`{id, table_id, name, title, default, properties}`) and `template_properties` (the database columns with preset values) |
| `save_page` | write title/body/blocks/properties back to the `.md` file; optional `base_hash` (from `page` `content_hash`) rejects stale saves with `{conflict:true,current}` instead of overwriting, and successful saves return the new `content_hash` |
| `create` | create a `page` or `database` (optional `parent_id`) |
| `rename_element` | rename a page or database |
| `delete_element` | delete an element (and its descendants); optional `mode`: `cascade` (default) or `orphan`. Deleting an extension (`kind: "database"`) discards only its extra columns/values/views and table metadata, never source rows or siblings; deleting a source database also discards its live extensions so no orphaned extension state remains |
| `library` | flat list of every page and database with parent (Source) and `parentless` / `unreferenced` flags |
| `duplicate_element` | duplicate a page/database with descendants |
| `move_element` | set parent and sibling order |
| `detach_row_page` | pull a database row page out of its database into a normal page (`pageId`, optional `parentId` = destination page; omitted/null = root sidebar). Removes the backing row and its database property values (properties are lost) while keeping the page title and content; appends at the end of the destination siblings; rejects plain pages, missing destinations, locked pages/databases and read-only workspaces |
| `set_icon` | emoji/icon, uploaded image icon (`image_base64`, stored in `assets/`), reused media path (`image_path`), or color; `kind: "workspace"` sets the workspace icon in `workspace.json` |
| `set_cover` | cover image path + vertical position |
| `set_favorite` | toggle favorite |
| `set_locked` | toggle the lock on a page or database |
| `set_private` | mark a page/database Private (`kind`, `id`, `private` bool): hidden from AI and MCP, inherited by descendants; persisted in page frontmatter / table metadata; rejected for AI/MCP callers |
| `set_view_options` | per-view density (`compact`/`normal`/`comfy`), font (`sans`/`serif`/`mono`), TOC on/off, `max_width` px (null clears); on databases also `row_limit` (positive integer, or null = unlimited; default null), `view_tabs_position` (`left`\|`top`, default `left`), `layout` (`"table"`|`"list"`|`"board"`|`"calendar"`|`"dashboard"`|`"timeline"`, the All pages tab layout), `list_items` (the All pages List layout config, same shape), `board` (the All pages Board layout config, same shape as `upsert_view`'s `board`; null clears), `calendar` (the All pages Calendar layout config; null clears), `dashboard` (the All pages Dashboard layout config `{v?, columns?: 2|3|4, widgets?: [...]}`; validated structurally and forward-compatibly; null clears, absent keeps), `timeline` (the All pages Timeline layout config `{v?, start?, end?, zoom?, color_by?, properties?, show_property_names?}`; null clears, absent keeps), `page_layout` (database-wide page-property organization `{v?, tabs?: [{id, name}], sections?: [{id, name, tab?, columns?: 1|2, collapsed?: bool, properties?: [{key, size?: normal|large|full, mode?: default|compact|card|stat|callout|meter|records, style?: {rules?: [{id?, op: >|>=|<|<=|=|!=|contains, value, color}]}}]}]}`; validated structurally and forward-compatibly; null clears, absent keeps), `open_mode` (`"page"`\|`"modal"`\|`"panel"`, the All pages page-opening mode; null clears, absent keeps; invalid → `invalid open_mode '<x>' (expected page|modal|panel)`), `hide_all_rows` (bool, default false; hides the All pages tab when other views exist) and `show_view_counts` (bool, default true; page counts next to view tabs); `view_tabs_visibility` is accepted for compatibility but the view list is always visible |
| `store_asset` | store bytes as a content-addressed asset, rejected when the filename's file-format category is disabled by workspace content settings |
| `clean_orphaned_assets` | remove unreferenced assets under `assets/` older than a grace period (uses current page/cover/icon references) |
| `media_library` | list all media files under `assets/`/`attachments/` plus S3-only manifest entries, with size/type/local/remote, references by page/database/workspace context, orphan flags and summary totals |
| `delete_media` | delete a local media file under `assets/` or `attachments/`; refuses referenced files unless `force: true` |
| `media_library` | list all media files (including S3-only manifest entries) with size/type/local/remote state, references by page/database/workspace, orphan flags and summary totals |
| `delete_media` | delete a local media file under `assets/` or `attachments/`; refuses referenced files unless `force: true` |
| `workspace_set_media` | set workspace media settings such as `exclude_from_git` (returns the normalized media settings) |

## Databases & relations

| Command | Description |
| --- | --- |
| `tables` | list databases; each entry carries `source_table_id` when it is an extension and its live `columns` (`column_defs`: id, key, label, field_type, config, `read_only`, `inherited`) for relation/rollup pickers |
| `views` | list saved views (`id`, `name`, `layout`, `table_id`, `open_mode`, `query`, `filter`, `visible_columns`, `hidden_columns`, `sort`, `icon`, `calendar`, `dashboard`, `timeline`); optional `tableId` filters to one database |
| `table` | pages + column labels + `column_defs` + `locked` + `view` options + `views` + `templates` + `active_view_id` for one table. For an extension, `source_table_id` names the source, rows come from the shared source row set, and `column_defs` lists inherited source columns (`read_only: true`, `inherited: true`) followed by the extension's own columns (`read_only: false`). Returns `open_mode` (`"page"`\|`"modal"`\|`"panel"`\|null): the active view's explicit mode, else the database All-pages setting, else null (renderer defaults Table/List to page and Board to modal). `templates` lists `{id, name, title, default, properties}` for the database's page templates. Options: `viewId` (apply a saved view of this table; explicit `null` shows All pages for this call without changing the persisted active view), `filter` (ad-hoc filter group, overrides the view's filter for this call), `raw: true` (all pages, all columns — skips the active view), `limit`/`offset` (page size/offset applied to the displayed set after filter/sort/group; `raw: true` ignores the database `row_limit` unless `limit` is given), `ignore_row_limit: true` (ignore the database row_limit for this call; an explicit positive `limit` still applies; response `row_limit` still reports the setting), `sort` (ad-hoc sort list overriding the view's sort), `group_by` (ad-hoc grouping), `hidden_groups`/`hide_ungrouped`/`group_order` (ad-hoc group display overriding the view's). Always returns `total` (pages matching after the view's filter), `loaded` (pages in this response), `has_more`, `row_limit` (database setting), `show_view_counts`, `all_rows_count` (database page total), `layout` (the active/selected view's layout, else the database's layout for All pages), `list_items` (the active view's List layout config, else the database's), `board` (the active view's Board layout config — never the database's when a view is active — else the database's for All pages), `calendar` (the active view's Calendar config, else the database's), `dashboard` (the active view's Dashboard config — never the database's when a view is active — else the database's for All pages), `timeline` (the active view's Timeline config — never the database's when a view is active — else the database's for All pages) and per-view `count` (pages matching each view's filter) in `views`. Page metadata includes `page_cover` (the page's cover, for board cards). When the applied view (or `group_by` arg) has grouping, the response also carries `groups: [{key, label, rows, hidden, total_rows?}]` (only the page records in this response, sorted by the view's sort within each group; `hidden` reflects the group display settings; groups listed in `group_order` come first) and `group_counts: [{key, label, total_rows, hidden}]` for every group including hidden ones |
| `view` | materialize a saved view |
| `upsert_view` | create/update a saved view of a database: `{id?, tableId, name, filter?, visible_columns?, sort?, group_by?}`; `filter` is a filter group (validated: unknown op `unknown filter op '<op>'`, unknown combinator, depth limit 16), `visible_columns` are column keys in display order (stored in `visible_columns_json` and `ast.select`), `hidden_columns` are the hidden column keys in order (stored in `ast.hidden_columns`; validated: `hidden_columns must be an array of column keys`; visible wins if a key is in both; null clears, absent keeps), `sort` entries `{field, direction: "asc"\|"desc"}` (multi-column, applied before grouping), `group_by` is `{field, date?: "hour"\|"day"\|"month"\|"year"\|"decade"\|"century", number?: {mode: "distinct"\|"range", interval?: positive number}}` (validated: `group_by requires field`, `unknown group_by date bucket '<x>'`, `unknown group_by number mode '<x>'`, `group_by.number.interval must be a positive number`); group display fields `hidden_groups: ["<group key>"]`, `hide_ungrouped: bool`, `group_order: ["<group key>"]` (arrays of strings; `""` is the No value group; absent keeps, null/[] clears) `icon` (a `"material:<name>"` string or an emoji; absent keeps, null/"" clears) `layout` (`"table"` default, `"list"`, `"board"`, `"calendar"`, `"dashboard"` or `"timeline"`; unknown → `unknown view layout '<x>' (expected table|list|board|calendar|dashboard|timeline)`), `list_items` (List layout entry display config: array of `{kind:"column", key, hidden?}`, `{kind:"spacer", width}` (positive), `{kind:"flex"}` or `{kind:"separator"}`; validated — `list_items column requires key`, `list_items spacer requires a positive width`, `unknown list_items kind '<x>'`; null clears, absent keeps) `board` (Board layout config `{by?: column key, card_size?: "small"|"medium"|"large", properties?: [column keys], show_cover?: bool, colored_cards?: bool, hidden_options?: [option names], order?: [option names]}`; validated — `board.by must be a column key`, `invalid board.card_size '<x>' (expected small|medium|large)`, `board.show_cover must be a boolean`, `board.colored_cards must be a boolean`, `board.<field> must be an array of strings`; null clears, absent keeps) `calendar` (Calendar layout config `{dates?: [column keys], properties?: [column keys], show_property_names?: bool}`; null clears, absent keeps) `dashboard` (Dashboard layout config `{v?: 1, columns?: 2|3|4, widgets?: [{id?, kind, title?, span?: 1..4|'full', filter?, ...chart/metric fields}]}`; structural forward-compatible validation preserving unknown widget kinds/keys, max 64 widgets; invalid → `dashboard ...` error; null clears, absent keeps) and `open_mode` (`"page"`\|`"modal"`\|`"panel"`; absent keeps, null clears; invalid → `unknown open_mode '<x>' (expected page|modal|panel)`). Persisted as a `view` upsert op; rejects a locked database |
| `delete_view` | soft-delete a saved view (`id`); clears the table's `active_view_id` when it pointed at it; rejects a locked database |
| `set_view` | set the database's persisted active view (`tableId`, `viewId` or null = all pages); `viewId` must be a live view of that table; rejects a locked database |
| `reorder_views` | persist the tab order of a database's saved views (`tableId`, `ids` = view ids in display order; unknown ids ignored); returns `{ids}` |

**Filter tree** (`args.filter`, `upsert_view.filter`): a group
`{"combinator": "and"|"or", "children": [rule|group]}` (combinator defaults
to `and`; empty group matches every page). A rule is
`{"field": "<column key>", "op": "<op>", "value": <json>}`. Operators: `=`,
`!=`, `contains`, `not_contains`, `starts_with`, `ends_with`, `>`, `>=`, `<`,
`<=`, `is_empty`, `is_not_empty`, `in`, `not_in`. Strings are case-sensitive
for `=`/`!=` and case-insensitive for the substring/prefix/suffix ops; numbers
and numeric strings compare numerically; booleans coerce `"true"`/`"false"`;
set and relation columns match when any element matches (relations compare
resolved titles); negated ops never match empty values. Rules on missing
columns or with unknown ops are inert (dropped before evaluating a group).

**Group by** groups the filtered pages into sub-tables: `{field, date?, number?}`
with optional `date` bucket (`hour` `YYYY-MM-DD HH:00`, `day` `YYYY-MM-DD`,
`month` `YYYY-MM`, `year` `YYYY`, `decade` `YYYY0s`, `century` `YYYY00s`) and
optional `number` (`mode: "distinct"` default, or `"range"` with a positive
`interval`, groups labelled `<a>–<b>`). Missing values form a "No value" group
(sorted last); date/number buckets sort ascending, text case-insensitively.
| `add_column` | add a column (key, label, `field_type`, config); a number column's display format is `config.number = {decimals: null\|0..6, thousands?: bool, style?: "plain"\|"percent"\|"bar"\|"donut", prefix?: string, suffix?: string, max?: positive number, rules?: [{op: ">"\|">="\|"<"\|"<="\|"="\|"!=", value: number, color: string}]}` (validated: `number decimals must be an integer between 0 and 6`, `invalid number style '<x>' (expected plain|percent|bar|donut)`, `number max must be a positive number`, `number rule invalid op '<x>'`, `number rule value must be a number`, `number rule color is required`, strings for prefix/suffix); `prop_type` (when present) must be one of text|number|select|multi_select|date|files|checkbox|url|email|phone|long_text|relation|place|rollup|formula|button (`unknown prop_type '<x>'`; `status` was removed — `unknown prop_type 'status' (status was removed — use select)`, and legacy columns stored with `prop_type: "status"` read back as `select`); a button config is `{prop_type:"button", button:{v?, label?, size?: "small"|"medium"|"large", color?: "accent"|"neutral"|"green"|"blue"|"orange"|"red"|"purple", actions?: [...]}}` (validated: button config object shape, size/colour, action types, dialog field types, open targets/modes, filter operators and formula syntax in expressions/conditions/filter values; unknown extra keys are preserved; row pages expose the column as `type: "button"`); a formula config is `{prop_type:"formula", formula:{expr}}` (validated: `formula expr is required`, `invalid formula: <parser message>`; `field_type` is `"formula"`; computed values live in the `row_field_formula` read model like rollups and are exposed in `table`/`page` pages and page properties `type: "formula"`); `prop_type` accepts `formula` too; a relation config is `{prop_type:"relation", relation:{target_table, cardinality:"one"|"many", paired_column?, display_properties?, filter?}}` (`display_properties`: array of target column keys shown under picker candidates; `filter`: a filter tree over the target table's columns (same validation as view filters) limiting picker candidates); optional `create_reverse_column`, `reverse_label`, `reverse_key`, `reverse_cardinality` create the paired reverse column in the same segment (response adds `reverse: {id, table_id, key} \| null`); a rollup config is `{prop_type:"rollup", rollup:{relation, direction?:"forward"|"inbound", target_field?, aggregate?:"list"(default)|"count"|"sum"|"min"|"max"|"avg", display?:"inline"(default)|"lines"}}` (validated: unknown aggregate/display/direction, missing relation or target_field for non-count, forward relation naming a non-relation column) |
| `update_column` | change label, type or config (incl. rollup); relation options: pass the full `config` (a `paired_column` pairs the partner, omitting it unpairs, changing `target_table` while paired is rejected), optional `create_reverse_column`/`reverse_label`/`reverse_key`/`reverse_cardinality` create + pair the reverse column |
| `add_column_option` | append an option to a select/multi-select column's `config.options` |
| `rename_column_option` | rename an option and every page using it |
| `delete_column_option` | delete an option and remove it from every page |
| `set_column_option_color` | set an option's background color |
| `reorder_column_options` | reorder a column's option list (`names`) |
| `reorder_columns` | reorder a table's columns (`tableId`, `ids`), stored as `sort_order` |
| `duplicate_column` | duplicate a column (`<key>_copy`, `<label> copy`, unique label suffix on repeat); `with_data` (default `true`) copies every page's value in one batch, `with_data: false` copies the property structure only (empty cells) |
| `delete_column` | soft-delete a column; a paired relation column unlinks its partner (rejects `locked` when the partner table is locked) |
| `add_row` | add a page (optional initial fields). With an extension `tableId`, creates the canonical source row/page, routes known extension-column fields to qualified keys, initialises source cells for other fields, and reports the source `table_id` in the result. Omit `templateId` to use the database's default template (if any), pass `templateId: ""` for a blank page, or pass a template page id to use that template: content, inline database blocks, preset properties and resolved `@prop.*`/`@date.*`/`@page.title` references are copied into the new page; caller `fields` override preset properties |
| `create_template` | create a database page template (`tableId`, `name`, optional `title` for the new page title, `properties` preset map, `default` bool); creates a hidden template page and clears other defaults when `default: true`; rejects a locked database |
| `update_template` | edit a template (`id`, optional `name`, `title` string or null to clear the override, `properties` object or null, `default` bool) |
| `delete_template` | delete a template page (`id`) |
| `move_row` | move a page to an index in the database's shared custom page order (`position` field); optional `tableId` supplies extension context for lock checks |
| `delete_row` | soft-delete a page (`rowId`); optional `tableId` (extension context) and `confirm: true`. Deleting from an extension context, or deleting a source row that carries extension data across siblings, returns `{needs_confirmation: true, row_id, table_id, source_table_id, extensions}` without deleting unless `confirm: true`; confirmed deletion removes the one canonical source row once so all siblings lose it. Deleting a plain source row without extension data keeps `{id, deleted: true}` |
| `create_extension` | create a throw-away extension database bound to an existing source database (`sourceTableId`, `title`); nests under the source in the sidebar, shares source rows, rejects extension-of-extension (depth 1), and stores extra columns on the extension with values under reserved `__ext__/<extensionId>/<key>` keys. Extra columns reject formula/rollup types, reverse-column creation, and relation targets that are extensions; column keys beginning with `__ext__/` are reserved on every table |
| `merge_extension` | explicit escape hatch to fold an extension into its source (`extensionId`, optional `dryRun: true`). Dry run previews `{extension_id, source_table_id, dry_run, can_merge, conflicts, columns, rows_with_values, values, row_count}` without writing. Merge rejects column key/label collisions, requires both source and extension unlocked, moves column definitions to the source with the same ids, copies live qualified values into plain source keys, tombstones qualified values, deletes extension views and the extension table, and returns `{merged: true, ...}` |
| `set_cell` | set one cell (scalar, set, relation, ordered list); optional `tableId` with an extension id qualifies local extension-column keys and rejects inherited source columns as read-only; raw `__ext__/` keys are rejected; relation edits on a paired column mirror to the partner column, `one` cardinality rejects more than one id (`relation column '<key>' holds a single item`) |
| `set_row_property` | set a column value from a database page (`pageId`, `name`, `value`); relation values are member ids (array or single string) and mirror to the partner |

## Querying & sync

| Command | Description |
| --- | --- |
| `eval_formula` | evaluate a formula expression `{expr, tableId?, rowId?, vars?}` for a page (page context for `prop(...)`, relations, `current`); optional `vars` object supplies temporary flow variables (Number, String, Boolean, Array, or `{"$row": {"id", "table_id", "title"}}`) used by Button flows; flow variables shadow same-named properties for that call only; returns `{value, display, type}` (type: number/text/boolean/date/list/page/empty); invalid syntax/functions return an error (`invalid formula: …`) |
| `query` | run read-only SQL against the index |
| `search` | fuzzy full-text search over pages and databases (substring, all tokens must match, title hits score higher); reads the `search_docs` cache (rebuilt on ingest/mutations or lazily when empty) |
| `compact` | collapse a node's segments into one `CMP-*` segment |
| `export_snapshot` | write `manifest.json` + `snapshot.sqlite` + `blobs/` |

## Entity types & field types

Entities: `table`, `column`, `row`, `edge`, `attachment`, `view`. Field
types: `scalar`, `set`, `edge_ref`, `ordered_list`. Page properties live in
page header; database entities live in `log/*.ndjson` operations
(`upsert`, `unset`, `add_element`, `remove_element`, `del`).
