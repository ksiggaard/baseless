//! Op application, row fields/edges/refs and rollup specs.
use super::*;

/// Apply one op idempotently and commutatively against the SQLite index.
pub fn apply_op(conn: &Connection, op: &serde_json::Value) -> rusqlite::Result<()> {
    let overlay = op.get("overlay").and_then(|v| v.as_str()).unwrap_or("");
    let entity_id = s(op, "entity_id");
    let entity_type = s(op, "entity_type");
    let kind = s(op, "op");
    let hlc = s(op, "hlc");
    let node = s(op, "node_id");

    // entity_state: LWW bookkeeping (deleted flag + last write).
    let existing: Option<(i64, String, String)> = conn
        .query_row(
            "SELECT deleted, last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2",
            params![entity_id, overlay],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();
    let wins = match &existing {
        None => true,
        Some((_, h, n)) => gt(&hlc, &node, h, n),
    };
    if kind == "del" {
        if wins {
            conn.execute(
                "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node)
                 VALUES (?1, ?2, ?3, 1, ?4, ?5)
                 ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 1, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
                params![entity_id, overlay, entity_type, hlc, node],
            )?;
            match entity_type.as_str() {
                "table" => { conn.execute("UPDATE tables SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "column" => { conn.execute("UPDATE columns SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "row" => {
                    conn.execute("UPDATE rows SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?;
                    conn.execute("UPDATE refs SET deleted = 1, active = 0 WHERE entity_id = ?1 AND overlay = ?2 AND kind = 'row'", params![entity_id, overlay])?;
                }
                "edge" => { conn.execute("UPDATE edges SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "attachment" => { conn.execute("UPDATE attachments SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "view" => { conn.execute("UPDATE views SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                _ => {}
            }
        }
        return Ok(());
    }

    if wins {
        conn.execute(
            "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node)
             VALUES (?1, ?2, ?3, 0, ?4, ?5)
             ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
            params![entity_id, overlay, entity_type, hlc, node],
        )?;
    }

    // Entity shells (created on first upsert; fields applied below).
    if kind == "upsert" {
        if let Some(fields) = op.get("fields").and_then(|v| v.as_object()) {
            match entity_type.as_str() {
                "table" => {
                    let favorite: Option<i64> = fields.get("favorite").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let sort_order: Option<i64> = fields.get("sort_order").and_then(|v| v.as_i64());
                    // An explicit empty-string parent_id clears the parent (null can't be set via COALESCE).
                    let parent_field = fields.get("parent_id").and_then(|v| v.as_str());
                    let parent_value: Option<&str> = match parent_field {
                        Some("") => None,
                        Some(p) => Some(p),
                        None => None,
                    };
                    let clears_parent = parent_field == Some("");
                    // Explicit null cover (or absent field with `"cover": null`) clears it: an
                    // upsert carrying the `cover` key with null writes NULL, otherwise COALESCE keeps.
                    let cover_field = fields.get("cover");
                    let clears_cover = cover_field == Some(&serde_json::Value::Null);
                    let cover_pos_field = fields.get("cover_pos");
                    let clears_cover_pos = cover_pos_field == Some(&serde_json::Value::Null);
                    let cover_pos: Option<i64> = cover_pos_field.and_then(|v| v.as_i64());
                    let locked: Option<i64> = fields.get("locked").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let private: Option<i64> = fields.get("private").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let density: Option<&str> = fields.get("density").and_then(|v| v.as_str());
                    let font: Option<&str> = fields.get("font").and_then(|v| v.as_str());
                    let toc: Option<i64> = fields.get("toc").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    // max_width: absent = keep; null = clear; number = set.
                    let max_width_field = fields.get("max_width");
                    let clears_max_width = max_width_field == Some(&serde_json::Value::Null);
                    let max_width: Option<i64> = max_width_field.and_then(|v| v.as_i64());
                    // row_limit: absent = keep; null = clear (unlimited); number = set.
                    let row_limit_field = fields.get("row_limit");
                    let clears_row_limit = row_limit_field == Some(&serde_json::Value::Null);
                    let row_limit: Option<i64> = row_limit_field.and_then(|v| v.as_i64());
                    let view_tabs_position: Option<&str> = fields.get("view_tabs_position").and_then(|v| v.as_str());
                    let view_tabs_visibility: Option<&str> = fields.get("view_tabs_visibility").and_then(|v| v.as_str());
                    // section: absent = keep; null = clear; string = set.
                    let section_field = fields.get("section");
                    let clears_section = section_field == Some(&serde_json::Value::Null);
                    let section: Option<&str> = section_field.and_then(|v| v.as_str());
                    // active_view_id: absent = keep; null or "" = clear; string = set.
                    let active_view_field = fields.get("active_view_id");
                    let clears_active_view = active_view_field == Some(&serde_json::Value::Null)
                        || active_view_field.and_then(|v| v.as_str()) == Some("");
                    let active_view: Option<&str> = active_view_field.and_then(|v| v.as_str()).filter(|s| !s.is_empty());
                    // hide_all_rows: absent = keep; bool = set.
                    let hide_all_rows: Option<i64> = fields.get("hide_all_rows").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let show_view_counts: Option<i64> = fields.get("show_view_counts").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let layout: Option<&str> = fields.get("layout").and_then(|v| v.as_str());
                    let list_items_field = fields.get("list_items");
                    let clears_list_items = list_items_field == Some(&serde_json::Value::Null);
                    let list_items_json: Option<String> = list_items_field.filter(|v| v.is_array()).map(|v| v.to_string());
                    let board_field = fields.get("board");
                    let clears_board = board_field == Some(&serde_json::Value::Null);
                    let board_json: Option<String> = board_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let calendar_field = fields.get("calendar");
                    let clears_calendar = calendar_field == Some(&serde_json::Value::Null);
                    let calendar_json: Option<String> = calendar_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let dashboard_field = fields.get("dashboard");
                    let clears_dashboard = dashboard_field == Some(&serde_json::Value::Null);
                    let dashboard_json: Option<String> = dashboard_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let timeline_field = fields.get("timeline");
                    let clears_timeline = timeline_field == Some(&serde_json::Value::Null);
                    let timeline_json: Option<String> = timeline_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let row_formatting_field = fields.get("row_formatting");
                    let clears_row_formatting = row_formatting_field == Some(&serde_json::Value::Null);
                    let row_formatting_json: Option<String> = row_formatting_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let page_layout_field = fields.get("page_layout");
                    let clears_page_layout = page_layout_field == Some(&serde_json::Value::Null);
                    let page_layout_json: Option<String> = page_layout_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let summaries_field = fields.get("summaries");
                    let clears_summaries = summaries_field == Some(&serde_json::Value::Null);
                    let summaries_json: Option<String> = summaries_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let open_mode_field = fields.get("open_mode");
                    let clears_open_mode = open_mode_field == Some(&serde_json::Value::Null);
                    let open_mode: Option<&str> = open_mode_field.and_then(|v| v.as_str());
                    // source_table_id binds an extension to its source database.
                    let source_field = fields.get("source_table_id");
                    let clears_source = source_field == Some(&serde_json::Value::Null)
                        || source_field.and_then(|v| v.as_str()) == Some("");
                    let source_value: Option<&str> = source_field.and_then(|v| v.as_str()).filter(|s| !s.is_empty());
                    // view_order: absent = keep; null = clear; array = set (JSON text).
                    let view_order_field = fields.get("view_order");
                    let clears_view_order = view_order_field == Some(&serde_json::Value::Null);
                    let view_order_json: Option<String> = view_order_field.filter(|v| v.is_array()).map(|v| v.to_string());
                    conn.execute(
                        "INSERT INTO tables (id, overlay, name, description, icon, icon_image, icon_color, favorite, parent_id, sort_order, cover, cover_pos, locked, private, density, font, toc, max_width, row_limit, view_tabs_position, view_tabs_visibility, hide_all_rows, show_view_counts, layout, list_items_json, board_json, open_mode, view_order_json, section, active_view_id, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json, source_table_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,?9,COALESCE(?7,0),?8,?10,?12,?14,COALESCE(?16,0),COALESCE(?39,0),?17,?18,COALESCE(?19,1),?20,?26,?28,?29,COALESCE(?30,0),COALESCE(?33,1),?34,?35,?37,?40,?31,?22,?24,?42,?44,?46,?48,?50,?54,?52,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET name = COALESCE(excluded.name, tables.name), description = COALESCE(excluded.description, tables.description), icon = COALESCE(excluded.icon, tables.icon), icon_image = COALESCE(excluded.icon_image, tables.icon_image), icon_color = COALESCE(excluded.icon_color, tables.icon_color), favorite = COALESCE(?7, tables.favorite), parent_id = CASE WHEN ?11 THEN NULL ELSE COALESCE(excluded.parent_id, tables.parent_id) END, sort_order = COALESCE(?10, tables.sort_order), cover = CASE WHEN ?13 THEN NULL ELSE COALESCE(excluded.cover, tables.cover) END, cover_pos = CASE WHEN ?15 THEN NULL ELSE COALESCE(excluded.cover_pos, tables.cover_pos) END, locked = COALESCE(?16, tables.locked), private = COALESCE(?39, tables.private), density = COALESCE(?17, tables.density), font = COALESCE(?18, tables.font), toc = COALESCE(?19, tables.toc), max_width = CASE WHEN ?21 THEN NULL ELSE COALESCE(?20, tables.max_width) END, row_limit = CASE WHEN ?27 THEN NULL ELSE COALESCE(?26, tables.row_limit) END, view_tabs_position = COALESCE(?28, tables.view_tabs_position), view_tabs_visibility = COALESCE(?29, tables.view_tabs_visibility), hide_all_rows = COALESCE(?30, tables.hide_all_rows), show_view_counts = COALESCE(?33, tables.show_view_counts), layout = COALESCE(?34, tables.layout), list_items_json = CASE WHEN ?36 THEN NULL ELSE COALESCE(?35, tables.list_items_json) END, board_json = CASE WHEN ?38 THEN NULL ELSE COALESCE(?37, tables.board_json) END, open_mode = CASE WHEN ?41 THEN NULL ELSE COALESCE(?40, tables.open_mode) END, view_order_json = CASE WHEN ?32 THEN NULL ELSE COALESCE(?31, tables.view_order_json) END, section = CASE WHEN ?23 THEN NULL ELSE COALESCE(?22, tables.section) END, active_view_id = CASE WHEN ?25 THEN NULL ELSE COALESCE(?24, tables.active_view_id) END, calendar_json = CASE WHEN ?43 THEN NULL ELSE COALESCE(?42, tables.calendar_json) END, dashboard_json = CASE WHEN ?45 THEN NULL ELSE COALESCE(?44, tables.dashboard_json) END, timeline_json = CASE WHEN ?47 THEN NULL ELSE COALESCE(?46, tables.timeline_json) END, row_formatting_json = CASE WHEN ?49 THEN NULL ELSE COALESCE(?48, tables.row_formatting_json) END, page_layout_json = CASE WHEN ?51 THEN NULL ELSE COALESCE(?50, tables.page_layout_json) END, summaries_json = CASE WHEN ?55 THEN NULL ELSE COALESCE(?54, tables.summaries_json) END, source_table_id = CASE WHEN ?53 THEN NULL ELSE COALESCE(?52, tables.source_table_id) END, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("name").and_then(|v| v.as_str()),
                            fields.get("description").and_then(|v| v.as_str()),
                            fields.get("icon").and_then(|v| v.as_str()),
                            fields.get("icon_image").and_then(|v| v.as_str()),
                            favorite,
                            parent_value,
                            fields.get("icon_color").and_then(|v| v.as_str()),
                            sort_order,
                            clears_parent,
                            cover_field.and_then(|v| v.as_str()),
                            clears_cover,
                            cover_pos,
                            clears_cover_pos,
                            locked,
                            density,
                            font,
                            toc,
                            max_width,
                            clears_max_width,
                            section,
                            clears_section,
                            active_view,
                            clears_active_view,
                            row_limit,
                            clears_row_limit,
                            view_tabs_position,
                            view_tabs_visibility,
                            hide_all_rows,
                            view_order_json,
                            clears_view_order,
                            show_view_counts,
                            layout,
                            list_items_json,
                            clears_list_items,
                            board_json,
                            clears_board,
                            private,
                            open_mode,
                            clears_open_mode,
                            calendar_json,
                            clears_calendar,
                            dashboard_json,
                            clears_dashboard,
                            timeline_json,
                            clears_timeline,
                            row_formatting_json,
                            clears_row_formatting,
                            page_layout_json,
                            clears_page_layout,
                            source_value,
                            clears_source,
                            summaries_json,
                            clears_summaries],
                    )?;
                }
                "column" => {
                    // Column schema fields are LWW by (hlc,node) — only the winner writes the definition.
                    let cur: Option<(String, String)> = conn
                        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
                        .ok();
                    let is_winner = cur.map(|(h, n)| h == hlc && n == node).unwrap_or(true);
                    if is_winner {
                        conn.execute(
                            "INSERT INTO columns (id, overlay, table_id, key, label, field_type, config_json, sort_order, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,0)
                             ON CONFLICT(id, overlay) DO UPDATE SET table_id = excluded.table_id, key = excluded.key, label = excluded.label, field_type = excluded.field_type, config_json = excluded.config_json, sort_order = excluded.sort_order, deleted = 0",
                            params![
                                entity_id, overlay,
                                fields.get("table_id").and_then(|v| v.as_str()).unwrap_or(""),
                                fields.get("key").and_then(|v| v.as_str()).unwrap_or(""),
                                fields.get("label").and_then(|v| v.as_str()),
                                fields.get("field_type").and_then(|v| v.as_str()).unwrap_or("scalar"),
                                fields.get("config").map(|v| v.to_string()),
                                fields.get("sort_order").and_then(|v| v.as_i64()),
                            ],
                        )?;
                    }
                }
                "row" => {
                    conn.execute(
                        "INSERT INTO rows (id, overlay, table_id, deleted) VALUES (?1,?2,?3,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET table_id = COALESCE(NULLIF(excluded.table_id,''), rows.table_id), deleted = 0",
                        params![entity_id, overlay, fields.get("table_id").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                    upsert_row_ref(conn, &entity_id, overlay, Some(fields))?;
                }
                "edge" => {
                    conn.execute(
                        "INSERT INTO edges (id, overlay, from_id, to_id, relation, deleted) VALUES (?1,?2,?3,?4,?5,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET from_id = COALESCE(NULLIF(excluded.from_id,''), edges.from_id), to_id = COALESCE(NULLIF(excluded.to_id,''), edges.to_id), relation = COALESCE(NULLIF(excluded.relation,''), edges.relation), deleted = 0",
                        params![entity_id, overlay,
                            fields.get("from_id").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("to_id").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("relation").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                }
                "attachment" => {
                    conn.execute(
                        "INSERT INTO attachments (id, overlay, filename, relative_path, mime_type, size_bytes, sha256, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET filename = excluded.filename, relative_path = excluded.relative_path, mime_type = excluded.mime_type, size_bytes = excluded.size_bytes, sha256 = excluded.sha256, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("filename").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("relative_path").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("mime_type").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("size_bytes").and_then(|v| v.as_i64()).unwrap_or(0),
                            fields.get("sha256").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                }
                "view" => {
                    let query_json = fields.get("query").map(|v| v.to_string()).unwrap_or_else(|| "{}".into());
                    let table_id: Option<String> = fields
                        .get("table_id")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                        .or_else(|| query_table_id(&query_json));
                    // icon: absent = keep; explicit null = clear; string = set.
                    let icon_field = fields.get("icon");
                    let clears_icon = icon_field == Some(&serde_json::Value::Null);
                    let icon: Option<&str> = icon_field.and_then(|v| v.as_str());
                    conn.execute(
                        "INSERT INTO views (id, overlay, name, layout, query_json, visible_columns_json, active_overlays_json, table_id, icon, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET name = excluded.name, layout = excluded.layout, query_json = excluded.query_json, visible_columns_json = excluded.visible_columns_json, active_overlays_json = excluded.active_overlays_json, table_id = COALESCE(NULLIF(excluded.table_id,''), views.table_id), icon = CASE WHEN ?10 THEN NULL ELSE COALESCE(?9, views.icon) END, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("layout").and_then(|v| v.as_str()).unwrap_or("table"),
                            query_json,
                            fields.get("visible_columns").map(|v| v.to_string()),
                            fields.get("active_overlays").map(|v| v.to_string()),
                            table_id,
                            icon,
                            clears_icon],
                    )?;
                }
                _ => {}
            }
        }
    }
    Ok(())
}

/// Split a qualified extension field key `__ext__/<ext_id>/<local_key>`.
pub fn parse_ext_key(key: &str) -> Option<(&str, &str)> {
    let rest = key.strip_prefix("__ext__/")?;
    let (ext, local) = rest.split_once('/')?;
    if ext.is_empty() || local.is_empty() {
        None
    } else {
        Some((ext, local))
    }
}

/// The live source table id of an extension table, if `table_id` is an extension.
pub fn table_source_id(conn: &Connection, table_id: &str) -> Option<String> {
    conn.query_row(
        "SELECT source_table_id FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''",
        params![table_id],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .filter(|s| !s.is_empty())
}

/// Resolve a row-field key's column type. Qualified extension keys look up the
/// extension's own column first (live, then tombstoned so leftover values can
/// still be unset), then fall back to the source table column of the same local
/// key (used after a merge moves the column definition onto the source).
pub(super) fn resolve_row_field_type(conn: &Connection, row_table_id: &str, key: &str, overlay: &str) -> Option<String> {
    if let Some((ext_id, local_key)) = parse_ext_key(key) {
        let live: Option<String> = conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                params![ext_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
        if live.is_some() {
            return live;
        }
        let any: Option<String> = conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 ORDER BY deleted, rowid LIMIT 1",
                params![ext_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
        if any.is_some() {
            return any;
        }
        return conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                params![row_table_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
    }
    conn.query_row(
        "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
        params![row_table_id, key, overlay],
        |r| r.get(0),
    )
    .ok()
}

/// Apply row field values for an upsert (`row` entities only). Field types are
/// resolved from the row's table_id via `columns`. This is the SQL mirror of
/// the reducer's `applyOp` upsert branch.
pub fn apply_row_fields(conn: &Connection, op: &serde_json::Value) -> rusqlite::Result<()> {
    let kind = op.get("op").and_then(|v| v.as_str()).unwrap_or("");
    let entity_type = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
    if entity_type != "row" {
        return Ok(());
    }
    let overlay = op.get("overlay").and_then(|v| v.as_str()).unwrap_or("");
    let entity_id = s(op, "entity_id");
    let hlc = s(op, "hlc");
    let node = s(op, "node_id");

    let table_id: String = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| r.get(0))
        .unwrap_or_default();

    match kind {
        "upsert" => {
            let Some(fields) = op.get("fields").and_then(|v| v.as_object()) else { return Ok(()) };
            let field_hlcs = op.get("field_hlcs").and_then(|v| v.as_object());
            for (key, value) in fields {
                if key == "table_id" { continue; }
                let f_hlc = field_hlcs.and_then(|m| m.get(key)).and_then(|v| v.as_str()).unwrap_or(&hlc);
                // Field-type resolution must be order-independent: segments may
                // arrive with row ops before the column definitions. An array
                // value without a matching definition is a set. `columns` has
                // no per-row HLC, so the first (stable rowid) definition wins.
                let field_type: Option<String> = resolve_row_field_type(conn, &table_id, key, overlay);
                let field_type: String = field_type
                    .unwrap_or_else(|| if value.is_array() { "set".into() } else { "scalar".into() });
                match field_type.as_str() {
                    "set" | "edge_ref" => {
                        if let Some(items) = value.as_array() {
                            for item in items {
                                if let Some(v) = item.as_str() {
                                    apply_set_add(conn, &entity_id, overlay, key, v, f_hlc, &node)?;
                                    if field_type == "edge_ref" {
                                        apply_edge_add(conn, &entity_id, overlay, key, v, &f_hlc, &node)?;
                                    }
                                }
                            }
                        }
                    }
                    _ => {
                        apply_scalar_write(conn, &entity_id, overlay, key, value, f_hlc, &node)?;
                        if key == "title" || key == "name" {
                            if let Some(s) = value.as_str() {
                                if !s.is_empty() {
                                    conn.execute(
                                        "UPDATE refs SET title = ?1 WHERE entity_id = ?2 AND overlay = ?3 AND kind = 'row'",
                                        params![s, entity_id, overlay],
                                    )?;
                                }
                            }
                        }
                    }
                }
            }
        }
        "unset" => {
            let Some(fields) = op.get("fields").and_then(|v| v.as_array()) else { return Ok(()) };
            for f in fields {
                let Some(key) = f.as_str() else { continue };
                let field_type: String = resolve_row_field_type(conn, &table_id, key, overlay)
                    .unwrap_or_else(|| "scalar".into());
                match field_type.as_str() {
                    "set" | "edge_ref" => {
                        let mut stmt = conn.prepare(
                            "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND tomb_hlc IS NULL",
                        )?;
                        let live: Vec<String> = stmt
                            .query_map(params![entity_id, overlay, key], |r| r.get(0))?
                            .filter_map(|r| r.ok())
                            .collect();
                        for v in live {
                            apply_set_tombstone(conn, &entity_id, overlay, key, &v, &hlc, &node)?;
                            if field_type == "edge_ref" {
                                apply_edge_del(conn, &entity_id, overlay, key, &v, &hlc, &node)?;
                            }
                        }
                    }
                    _ => {
                        let cur: Option<(String, String)> = conn
                            .query_row(
                                "SELECT hlc, node_id FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3",
                                params![entity_id, overlay, key],
                                |r| Ok((r.get(0)?, r.get(1)?)),
                            )
                            .ok();
                        if cur.map(|(h, n)| gt(&hlc, &node, &h, &n)).unwrap_or(true) {
                            conn.execute(
                                "INSERT INTO row_field_scalar (row_id, overlay, field_key, value_json, hlc, node_id, deleted) VALUES (?1,?2,?3,NULL,?4,?5,1)
                                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = NULL, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 1",
                                params![entity_id, overlay, key, hlc, node],
                            )?;
                        }
                    }
                }
            }
        }
        "add_element" => {
            let key = s(op, "field");
            let element = s(op, "element");
            let field_type: String = resolve_row_field_type(conn, &table_id, &key, overlay)
                .unwrap_or_else(|| "set".into());
            if field_type == "ordered_list" {
                let pos = s(op, "pos");
                conn.execute(
                    "INSERT INTO row_field_list (row_id, overlay, field_key, item_id, pos, hlc, node_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,0)
                     ON CONFLICT(row_id, overlay, field_key, item_id) DO UPDATE SET pos = excluded.pos, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 0",
                    params![entity_id, overlay, key, element, pos, hlc, node],
                )?;
            } else {
                apply_set_add(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                if field_type == "edge_ref" {
                    apply_edge_add(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                }
            }
        }
        "remove_element" => {
            let key = s(op, "field");
            let element = s(op, "element");
            let field_type: String = resolve_row_field_type(conn, &table_id, &key, overlay)
                .unwrap_or_else(|| "set".into());
            if field_type == "ordered_list" {
                conn.execute(
                    "UPDATE row_field_list SET deleted = 1 WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND item_id = ?4 AND (hlc < ?5 OR (hlc = ?5 AND node_id < ?6))",
                    params![entity_id, overlay, key, element, hlc, node],
                )?;
            } else {
                apply_set_tombstone(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                if field_type == "edge_ref" {
                    apply_edge_del(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                }
            }
        }
        _ => {}
    }
    Ok(())
}

/// Deterministic edge id for a row field pointing at `target` (idempotent: a
/// replayed segment upserts the same edge row).
pub fn edge_id(row_id: &str, field_key: &str, target: &str) -> String {
    format!("EDGE-{row_id}-{field_key}-{target}")
}

pub(super) fn apply_edge_add(conn: &Connection, row_id: &str, overlay: &str, field: &str, target: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let id = edge_id(row_id, field, target);
    let cur: Option<(String, String, i64)> = conn
        .query_row("SELECT last_hlc, last_node, deleted FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![id, overlay], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .ok();
    let wins = cur.as_ref().map(|(h, n, _)| gt(hlc, node, h, n)).unwrap_or(true);
    if !wins { return Ok(()); }
    conn.execute(
        "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node) VALUES (?1,?2,'edge',0,?3,?4)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![id, overlay, hlc, node],
    )?;
    conn.execute(
        "INSERT INTO edges (id, overlay, from_id, to_id, relation, deleted) VALUES (?1,?2,?3,?4,?5,0)
         ON CONFLICT(id, overlay) DO UPDATE SET from_id = excluded.from_id, to_id = excluded.to_id, relation = excluded.relation, deleted = 0",
        params![id, overlay, row_id, target, field],
    )?;
    Ok(())
}

pub(super) fn apply_edge_del(conn: &Connection, row_id: &str, overlay: &str, field: &str, target: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let id = edge_id(row_id, field, target);
    let cur: Option<(String, String)> = conn
        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok();
    let wins = cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true);
    if !wins { return Ok(()); }
    conn.execute(
        "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node) VALUES (?1,?2,'edge',1,?3,?4)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 1, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![id, overlay, hlc, node],
    )?;
    conn.execute("UPDATE edges SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![id, overlay])?;
    Ok(())
}

/// Best-effort title for a row ref: the row's `title`-ish scalar field
/// (`title`, else `name`), falling back to its id. Column definitions are
/// looked up per the row's table so a set/edge_ref column is never chosen.
pub(super) fn row_ref_title(conn: &Connection, row_id: &str, overlay: &str) -> Option<String> {
    let table_id: Option<String> = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2 AND deleted = 0", params![row_id, overlay], |r| r.get(0))
        .ok();
    if let Some(table_id) = table_id {
        // A row without a `title`/`name` column displays its first scalar
        // string field instead (the same order the table view lists columns).
        let mut candidates: Vec<String> = vec!["title".into(), "name".into()];
        if let Ok(mut stmt) = conn.prepare("SELECT key FROM columns WHERE table_id = ?1 AND overlay = ?2 AND deleted = 0 ORDER BY (sort_order IS NULL), sort_order, rowid") {
            if let Ok(rows) = stmt.query_map(params![table_id, overlay], |r| r.get::<_, String>(0)) {
                for k in rows.flatten() {
                    if !candidates.contains(&k) {
                        candidates.push(k);
                    }
                }
            }
        }
        for key in candidates {
            let field_type: Option<String> = conn
                .query_row(
                    "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                    params![table_id, key, overlay],
                    |r| r.get(0),
                )
                .ok();
            if matches!(field_type.as_deref(), Some("set") | Some("edge_ref") | Some("ordered_list")) {
                continue;
            }
            let val: Option<Option<String>> = conn
                .query_row(
                    "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND deleted = 0",
                    params![row_id, overlay, key],
                    |r| r.get(0),
                )
                .ok();
            if let Some(Some(raw)) = val {
                if let Ok(serde_json::Value::String(s)) = serde_json::from_str::<serde_json::Value>(&raw) {
                    if !s.is_empty() {
                        return Some(s);
                    }
                }
            }
        }
    }
    // Fall back to the title recorded on the ref row (pages, or rows whose
    // title was set inline on the upsert).
    conn.query_row("SELECT title FROM refs WHERE entity_id = ?1 AND overlay = ?2", params![row_id, overlay], |r| r.get::<_, Option<String>>(0))
        .ok()
        .flatten()
        .filter(|t| !t.is_empty())
}

pub(super) fn upsert_row_ref(conn: &Connection, row_id: &str, overlay: &str, fields: Option<&serde_json::Map<String, serde_json::Value>>) -> rusqlite::Result<()> {
    let table_field = fields.and_then(|f| f.get("table_id")).and_then(|v| v.as_str()).unwrap_or("");
    let eff_table: String = if table_field.is_empty() {
        conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2", params![row_id, overlay], |r| r.get(0)).unwrap_or_default()
    } else {
        table_field.to_string()
    };
    // Inline title from the upsert fields (a `title`-ish scalar string), if any.
    let title = fields.and_then(|f| {
        for k in ["title", "name"] {
            if let Some(serde_json::Value::String(s)) = f.get(k) {
                if !s.is_empty() {
                    return Some(s.clone());
                }
            }
        }
        None
    });
    let (hlc, node): (String, String) = conn
        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![row_id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap_or_default();
    conn.execute(
        "INSERT INTO refs (entity_id, overlay, entity_type, kind, table_id, title, active, deleted, last_hlc, last_node) VALUES (?1,?2,'row','row',?3,?4,1,0,?5,?6)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET entity_type = excluded.entity_type, kind = 'row', table_id = excluded.table_id,
           title = COALESCE(excluded.title, refs.title), active = 1, deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![row_id, overlay, eff_table, title, hlc, node],
    )?;
    Ok(())
}

/// Resolve a ref target's display title (pages and rows). Returns `None` when
/// the target does not exist, is deleted, or has no title (never its raw id).
pub fn resolve_ref_title(conn: &Connection, entity_id: &str, overlay: &str) -> Option<String> {
    let (kind, title, active, deleted): (String, Option<String>, i64, i64) = conn
        .query_row("SELECT kind, title, active, deleted FROM refs WHERE entity_id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .ok()?;
    if deleted != 0 || active == 0 {
        return None;
    }
    if kind == "row" {
        if let Some(t) = row_ref_title(conn, entity_id, overlay) {
            return Some(t);
        }
    }
    if let Some(t) = title.filter(|t| !t.is_empty()) {
        return Some(t);
    }
    if kind == "row" {
        return Some(entity_id.to_string());
    }
    None
}

pub(super) fn apply_scalar_write(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &serde_json::Value, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT hlc, node_id FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3",
            params![row_id, overlay, key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    if cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true) {
        conn.execute(
            "INSERT INTO row_field_scalar (row_id, overlay, field_key, value_json, hlc, node_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,0)
             ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 0",
            params![row_id, overlay, key, value.to_string(), hlc, node],
        )?;
    }
    Ok(())
}

pub(super) fn apply_set_add(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT add_hlc, add_node FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND value = ?4",
            params![row_id, overlay, key, value],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    if cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true) {
        conn.execute(
            "INSERT INTO row_field_set (row_id, overlay, field_key, value, add_hlc, add_node, tomb_hlc, tomb_node) VALUES (?1,?2,?3,?4,?5,?6,NULL,NULL)
             ON CONFLICT(row_id, overlay, field_key, value) DO UPDATE SET add_hlc = excluded.add_hlc, add_node = excluded.add_node",
            params![row_id, overlay, key, value, hlc, node],
        )?;
    }
    Ok(())
}

pub(super) fn apply_set_tombstone(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT tomb_hlc, tomb_node FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND value = ?4",
            params![row_id, overlay, key, value],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    let wins = cur.map(|(h, n)| h.is_empty() || gt(hlc, node, &h, &n)).unwrap_or(true);
    if wins {
        conn.execute(
            "INSERT INTO row_field_set (row_id, overlay, field_key, value, add_hlc, add_node, tomb_hlc, tomb_node) VALUES (?1,?2,?3,?4,'','',?5,?6)
             ON CONFLICT(row_id, overlay, field_key, value) DO UPDATE SET tomb_hlc = excluded.tomb_hlc, tomb_node = excluded.tomb_node",
            params![row_id, overlay, key, value, hlc, node],
        )?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Rollups: computed read-model values (never written to the op-log).
// A rollup column is a `columns` row whose `config_json` carries
// {"rollup": {"relation": "<edge_ref column key>", "aggregate":
// "count"|"sum"|"min"|"max"|"avg"|"list", "target_field"?: "<target key>"}}.
// The relation column points at rows of another table; the aggregate runs
// over that field's values on the live target rows. Dangling/deleted targets
// are ignored.
// ---------------------------------------------------------------------------

/// Parse the rollup spec out of a column's `config_json` text (direction
/// left empty: use `parse_rollup_spec` to resolve it against a table).
pub fn rollup_spec(config_json: Option<&str>) -> Option<RollupSpec> {
    let v: serde_json::Value = serde_json::from_str(config_json?).ok()?;
    let r = v.get("rollup")?;
    let relation = r.get("relation").and_then(|x| x.as_str())?.to_string();
    let aggregate = r.get("aggregate").and_then(|x| x.as_str()).unwrap_or("list").to_string();
    let target_field = r.get("target_field").and_then(|x| x.as_str()).map(|s| s.to_string());
    let direction = r.get("direction").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let display = r.get("display").and_then(|x| x.as_str()).unwrap_or("inline").to_string();
    Some(RollupSpec { relation, direction, aggregate, target_field, display })
}

/// Resolve the rollup direction for a column on `table_id`: explicit
/// `forward`/`inbound` wins; otherwise `forward` only when this table has an
/// `edge_ref` column named `relation` and no other table has an `edge_ref`
/// column of that key (unambiguous); else `inbound` (legacy behaviour).
pub fn parse_rollup_spec(config_json: Option<&str>, table_id: &str, conn: &Connection) -> Option<RollupSpec> {
    let mut spec = rollup_spec(config_json)?;
    if spec.direction == "forward" || spec.direction == "inbound" {
        return Some(spec);
    }
    let local_edge: bool = conn
        .query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id = ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, &spec.relation],
            |_| Ok(()),
        )
        .is_ok();
    let other_edge: bool = conn
        .query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id != ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, &spec.relation],
            |_| Ok(()),
        )
        .is_ok();
    spec.direction = if local_edge && !other_edge { "forward".into() } else { "inbound".into() };
    Some(spec)
}

#[derive(Debug, Clone)]
pub struct RollupSpec {
    pub relation: String,
    /// "forward" (follow this table's relation) or "inbound" (rows pointing at
    /// this row); resolved by `parse_rollup_spec`.
    pub direction: String,
    pub aggregate: String,
    pub target_field: Option<String>,
    /// List display: "inline" or "lines".
    pub display: String,
}
