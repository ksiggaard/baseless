//! Page/database view options and config validation.
use super::*;

/// Valid layout option values.
pub const DENSITIES: [&str; 3] = ["compact", "normal", "comfy"];
pub const FONTS: [&str; 3] = ["sans", "serif", "mono"];

/// View options of a page from its frontmatter map (defaults normal/sans/toc on).
pub fn page_view(fm: &serde_json::Map<String, Value>) -> Value {
    let density = fm.get("density").and_then(|v| v.as_str()).filter(|s| DENSITIES.contains(s)).unwrap_or("normal");
    let font = fm.get("font").and_then(|v| v.as_str()).filter(|s| FONTS.contains(s)).unwrap_or("sans");
    let toc = fm.get("toc").and_then(|v| v.as_bool()).unwrap_or(true);
    let max_width = fm.get("max_width").and_then(|v| v.as_i64()).filter(|w| *w >= MIN_MAX_WIDTH);
    json!({"density": density, "font": font, "toc": toc, "max_width": max_width})
}

/// View options of a database from its `tables` row (defaults normal/sans/toc on).
pub const VIEW_TABS_POSITIONS: [&str; 2] = ["left", "top"];
pub const VIEW_TABS_VISIBILITIES: [&str; 3] = ["visible", "auto", "hidden"];
pub const VIEW_OPEN_MODES: [&str; 3] = ["page", "modal", "panel"];

pub fn table_view(conn: &Connection, table_id: &str) -> Value {
    let row: Option<(Option<String>, Option<String>, i64, Option<i64>, Option<i64>, Option<String>, Option<String>, i64, i64, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>)> = conn
        .query_row("SELECT density, font, toc, max_width, row_limit, view_tabs_position, view_tabs_visibility, hide_all_rows, show_view_counts, layout, list_items_json, board_json, open_mode, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?, r.get(9)?, r.get(10)?, r.get(11)?, r.get(12)?, r.get(13)?, r.get(14)?, r.get(15)?, r.get(16)?, r.get(17)?, r.get(18)?)))
        .ok();
    let (density, font, toc, max_width, row_limit, vt_pos, vt_vis, hide_all, show_counts, layout, list_items_json, board_json, open_mode, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json) = row.unwrap_or((None, None, 1, None, None, None, None, 0, 1, None, None, None, None, None, None, None, None, None, None));
    let layout = layout.as_deref().filter(|l| VIEW_LAYOUTS.contains(l)).unwrap_or("table");
    let list_items: Value = list_items_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_array())
        .unwrap_or(Value::Null);
    let board: Value = board_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let calendar: Value = calendar_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let dashboard: Value = dashboard_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let timeline: Value = timeline_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let row_formatting: Value = row_formatting_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let page_layout: Value = page_layout_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let summaries: Value = summaries_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let density = density.as_deref().filter(|s| DENSITIES.contains(s)).unwrap_or("normal");
    let font = font.as_deref().filter(|s| FONTS.contains(s)).unwrap_or("sans");
    let max_width = max_width.filter(|w| *w >= MIN_MAX_WIDTH);
    let row_limit = row_limit.filter(|n| *n > 0);
    let view_tabs_position = vt_pos.as_deref().filter(|s| VIEW_TABS_POSITIONS.contains(s)).unwrap_or("left");
    let view_tabs_visibility = vt_vis.as_deref().filter(|s| VIEW_TABS_VISIBILITIES.contains(s)).unwrap_or("visible");
    let open_mode = open_mode.as_deref().filter(|m| VIEW_OPEN_MODES.contains(m));
    json!({
        "density": density, "font": font, "toc": toc != 0, "max_width": max_width, "row_limit": row_limit,
        "view_tabs_position": view_tabs_position, "view_tabs_visibility": view_tabs_visibility,
        "hide_all_rows": hide_all != 0,
        "show_view_counts": show_counts != 0,
        "layout": layout,
        "list_items": list_items,
        "board": board,
        "calendar": calendar,
        "dashboard": dashboard,
        "timeline": timeline,
        "row_formatting": row_formatting,
        "page_layout": page_layout,
        "summaries": summaries,
        "open_mode": open_mode,
    })
}

/// Saved view ids of a database in the persisted tab order (`view_order`),
/// filtered to live views of that table.
pub fn table_view_order(conn: &Connection, table_id: &str) -> Vec<String> {
    let raw: Option<String> = conn
        .query_row("SELECT view_order_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten();
    let parsed: Vec<String> = raw
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .map(|v| v.as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default())
        .unwrap_or_default();
    let mut out = Vec::new();
    for id in parsed {
        let ok: bool = conn
            .query_row("SELECT 1 FROM views WHERE id = ?1 AND table_id = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![id, table_id], |_| Ok(()))
            .is_ok();
        if ok && !out.contains(&id) {
            out.push(id);
        }
    }
    out
}

/// Effective row limit of a database (positive integer) or None (unlimited).
pub fn table_row_limit(conn: &Connection, table_id: &str) -> Option<i64> {
    conn.query_row("SELECT row_limit FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get::<_, Option<i64>>(0))
        .ok()
        .flatten()
        .filter(|n| *n > 0)
}

/// Persisted active view id of a database (a `tables` row field), or null.
/// A stale id whose view was deleted or belongs to another table reads as null.
/// Stored sentinel for an explicit "All rows" choice (distinct from "unset",
/// which means the first tab is the default).
pub const ACTIVE_VIEW_ALL: &str = "__all__";

pub(super) fn view_is_live(conn: &Connection, table_id: &str, id: &str) -> bool {
    conn.query_row("SELECT 1 FROM views WHERE id = ?1 AND table_id = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![id, table_id], |_| Ok(()))
        .is_ok()
}

/// The default tab: the first view tab when "All rows" is hidden and views
/// exist, else None (the "All rows" tab is first). `ordered` are the table's
/// live views in tab order.
pub(super) fn default_tab_view(conn: &Connection, table_id: &str, ordered: &[String]) -> Option<String> {
    let hide_all: i64 = conn
        .query_row("SELECT hide_all_rows FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .unwrap_or(0);
    if hide_all != 0 && !ordered.is_empty() {
        Some(ordered[0].clone())
    } else {
        None
    }
}

/// Resolve the active view of a database: stored `"__all__"`/unset-with-All-
/// rows-explicit → None; a live stored view id → Some; unset (NULL) → the
/// default first tab.
pub fn active_view_id(conn: &Connection, table_id: &str) -> Option<String> {
    let stored: Option<String> = conn
        .query_row("SELECT active_view_id FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten()
        .filter(|s: &String| !s.is_empty());
    let ordered = ordered_view_ids(conn, table_id);
    match stored.as_deref() {
        None => default_tab_view(conn, table_id, &ordered),
        Some(ACTIVE_VIEW_ALL) => None,
        Some(id) => {
            if view_is_live(conn, table_id, id) {
                Some(id.to_string())
            } else {
                default_tab_view(conn, table_id, &ordered)
            }
        }
    }
}

/// Live view ids of a table in tab order: `view_order` first, remaining by
/// name (the same order `list_views` returns).
pub(super) fn ordered_view_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    let order = table_view_order(conn, table_id);
    let mut by_name: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE deleted = 0 AND overlay = '' AND table_id = ?1 ORDER BY name, id")
        .and_then(|mut st| st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0)).map(|it| it.filter_map(|r| r.ok()).collect()))
        .unwrap_or_default();
    let mut out: Vec<String> = order;
    by_name.retain(|id| !out.contains(id));
    out.extend(by_name);
    out
}

/// Validate a view's sort spec: entries `{field: non-empty string, direction:
/// "asc"|"desc"}`.
pub(super) fn validate_view_sort(sort: &Value) -> Result<(), String> {
    let Some(arr) = sort.as_array() else {
        return Err("sort must be an array".into());
    };
    for s in arr {
        let field = s.get("field").and_then(|f| f.as_str()).unwrap_or("");
        if field.trim().is_empty() {
            return Err("sort entry requires field".into());
        }
        let dir = s.get("direction").and_then(|d| d.as_str()).unwrap_or("asc");
        if dir != "asc" && dir != "desc" {
            return Err(format!("invalid sort direction '{dir}' (expected asc|desc)"));
        }
    }
    Ok(())
}

/// Validate a list layout `list_items` array (the List layout's per-row
/// display config): items are `{kind:"column", key, hidden?}`,
/// `{kind:"spacer", width}` (positive number), `{kind:"flex"}` or
/// `{kind:"separator"}`.
pub fn validate_list_items(v: &Value) -> Result<(), String> {
    let Some(arr) = v.as_array() else {
        return Err("list_items must be an array".into());
    };
    for it in arr {
        let Some(o) = it.as_object() else {
            return Err("list_items entries must be objects".into());
        };
        let kind = o.get("kind").and_then(|k| k.as_str()).unwrap_or("");
        match kind {
            "column" => {
                let key = o.get("key").and_then(|k| k.as_str()).unwrap_or("");
                if key.trim().is_empty() {
                    return Err("list_items column requires key".into());
                }
            }
            "spacer" => {
                let w = o.get("width").and_then(|w| w.as_f64()).unwrap_or(0.0);
                if !(w > 0.0 && w.is_finite()) {
                    return Err("list_items spacer requires a positive width".into());
                }
            }
            "flex" | "separator" => {}
            other => return Err(format!("unknown list_items kind '{other}'")),
        }
    }
    Ok(())
}

/// Validate a timeline layout config (ADR-0069): `{ v?, start?, end?,
/// zoom?, color_by?, properties?, show_property_names? }`. Structural and
/// forward-compatible: unknown keys are accepted/preserved, optional fields
/// may be null, zoom is restricted to the known zoom ids.
pub fn validate_timeline_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("timeline config must be an object".into());
    };
    for key in ["start", "end", "color_by"] {
        if let Some(val) = o.get(key) {
            if !val.is_null() {
                match val.as_str() {
                    Some(s) if !s.trim().is_empty() => {}
                    _ => return Err(format!("timeline.{key} must be a non-empty column key")),
                }
            }
        }
    }
    if let Some(z) = o.get("zoom") {
        if !z.is_null() {
            let Some(s) = z.as_str() else {
                return Err("timeline.zoom must be day|week|month|quarter|year".into());
            };
            if !["day", "week", "month", "quarter", "year"].contains(&s) {
                return Err(format!("unknown timeline.zoom '{s}' (expected day|week|month|quarter|year)"));
            }
        }
    }
    if let Some(props) = o.get("properties") {
        if !props.is_null() {
            let Some(arr) = props.as_array() else {
                return Err("timeline.properties must be an array of column keys".into());
            };
            if arr.len() > 64 {
                return Err("timeline.properties supports at most 64 keys".into());
            }
            for x in arr {
                match x.as_str() {
                    Some(s) if !s.trim().is_empty() => {}
                    _ => return Err("timeline.properties must be an array of column keys".into()),
                }
            }
        }
    }
    if let Some(show) = o.get("show_property_names") {
        if !show.is_null() && !show.is_boolean() {
            return Err("timeline.show_property_names must be a boolean".into());
        }
    }
    Ok(())
}

/// Palette colours allowed for row conditional formatting backgrounds.
pub const ROW_FORMAT_COLORS: [&str; 10] = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "cyan", "gray", "brown"];

/// Validate a row conditional formatting config:
/// `{ v?, rules: [{ id?, color, enabled?, filter }] }`. Rules are ordered
/// (first match wins); filters reuse the filter tree validation. Structural
/// and forward-compatible: unknown keys are accepted/preserved.
pub fn validate_row_formatting_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("row_formatting config must be an object".into());
    };
    let rules = match o.get("rules") {
        None | Some(Value::Null) => return Ok(()),
        Some(Value::Array(arr)) => arr,
        Some(_) => return Err("row_formatting.rules must be an array".into()),
    };
    if rules.len() > 100 {
        return Err("row_formatting supports at most 100 rules".into());
    }
    let mut ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    for rule in rules {
        let Some(ro) = rule.as_object() else {
            return Err("row_formatting rules must be objects".into());
        };
        match ro.get("id") {
            None | Some(Value::Null) => {}
            Some(Value::String(s)) if !s.trim().is_empty() => {
                if !ids.insert(s.clone()) {
                    return Err(format!("row_formatting rule id '{s}' is duplicated"));
                }
            }
            Some(_) => return Err("row_formatting rule id must be a non-empty string".into()),
        }
        match ro.get("color").and_then(|c| c.as_str()) {
            Some(c) if ROW_FORMAT_COLORS.contains(&c) => {}
            Some(c) => return Err(format!("invalid row_formatting color '{c}' (expected {})", ROW_FORMAT_COLORS.join("|"))),
            None => return Err("row_formatting rule requires a color".into()),
        }
        if let Some(en) = ro.get("enabled") {
            if !en.is_null() && !en.is_boolean() {
                return Err("row_formatting rule enabled must be a boolean".into());
            }
        }
        let Some(filter) = ro.get("filter") else {
            return Err("row_formatting rule requires a filter".into());
        };
        if !filter.is_object() {
            return Err("row_formatting rule filter must be an object".into());
        }
        crate::filters::validate_filter(filter).map_err(|e| format!("row_formatting filter: {e}"))?;
    }
    Ok(())
}

/// Valid table footer column summary aggregation ids (ADR-0092).
pub const TABLE_SUMMARY_AGGREGATIONS: [&str; 16] = [
    "filled", "empty", "unique", "sum", "avg", "median", "min", "max",
    "most_common", "checked", "unchecked", "percent_checked", "earliest",
    "latest", "total_items", "unique_items",
];

/// Validate a table footer summaries config: `{ <columnKey>: <aggregationId> }`.
pub fn validate_summaries_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("summaries config must be an object".into());
    };
    if o.len() > 128 {
        return Err("summaries supports at most 128 columns".into());
    }
    for (key, val) in o {
        if key.trim().is_empty() {
            return Err("summaries keys must be non-empty column keys".into());
        }
        let Some(agg) = val.as_str() else {
            return Err(format!("summaries.{key} must be an aggregation id"));
        };
        if !TABLE_SUMMARY_AGGREGATIONS.contains(&agg) {
            return Err(format!(
                "invalid summaries aggregation '{agg}' for column '{key}' (expected {})",
                TABLE_SUMMARY_AGGREGATIONS.join("|")
            ));
        }
    }
    Ok(())
}

/// Palette sizes/modes allowed for database row-page properties (ADR-0074).
pub const PAGE_PROPERTY_SIZES: [&str; 3] = ["normal", "large", "full"];
pub const PAGE_PROPERTY_MODES: [&str; 7] = ["default", "compact", "card", "stat", "callout", "meter", "records"];
pub const PAGE_STYLE_OPS: [&str; 7] = [">", ">=", "<", "<=", "=", "!=", "contains"];

/// Validate a database-wide row-page property layout config:
/// `{ v?, tabs?: [{ id?, name?, ... }], sections?: [{ id?, name?, tab?, properties?: [{ key, size?, mode?, ... }] }] }`.
pub fn validate_page_layout_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("page_layout config must be an object".into());
    };
    let mut tab_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    if let Some(tabs) = o.get("tabs") {
        let Some(arr) = tabs.as_array() else {
            return Err("page_layout.tabs must be an array".into());
        };
        if arr.len() > 20 {
            return Err("page_layout supports at most 20 tabs".into());
        }
        for tab in arr {
            let Some(to) = tab.as_object() else {
                return Err("page_layout tabs must be objects".into());
            };
            if let Some(id) = to.get("id") {
                match id.as_str() {
                    Some(s) if !s.trim().is_empty() => {
                        if !tab_ids.insert(s.to_string()) {
                            return Err(format!("page_layout tab id '{s}' is duplicated"));
                        }
                    }
                    _ => return Err("page_layout tab id must be a non-empty string".into()),
                }
            }
            if let Some(name) = to.get("name") {
                if !name.is_null() && !name.is_string() {
                    return Err("page_layout tab name must be a string".into());
                }
            }
        }
    }
    let mut section_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut property_keys: std::collections::HashSet<String> = std::collections::HashSet::new();
    if let Some(sections) = o.get("sections") {
        let Some(arr) = sections.as_array() else {
            return Err("page_layout.sections must be an array".into());
        };
        if arr.len() > 100 {
            return Err("page_layout supports at most 100 sections".into());
        }
        let mut prop_count = 0usize;
        for sec in arr {
            let Some(so) = sec.as_object() else {
                return Err("page_layout sections must be objects".into());
            };
            if let Some(id) = so.get("id") {
                match id.as_str() {
                    Some(s) if !s.trim().is_empty() => {
                        if !section_ids.insert(s.to_string()) {
                            return Err(format!("page_layout section id '{s}' is duplicated"));
                        }
                    }
                    _ => return Err("page_layout section id must be a non-empty string".into()),
                }
            }
            if let Some(name) = so.get("name") {
                if !name.is_null() && !name.is_string() {
                    return Err("page_layout section name must be a string".into());
                }
            }
            if let Some(tab) = so.get("tab") {
                if !tab.is_null() {
                    match tab.as_str() {
                        Some(s) if !s.trim().is_empty() => {}
                        _ => return Err("page_layout section tab must be a tab id or null".into()),
                    }
                }
            }
            if let Some(cols) = so.get("columns") {
                if !cols.is_null() && !matches!(cols.as_i64(), Some(1) | Some(2)) {
                    return Err("page_layout section columns must be 1 or 2".into());
                }
            }
            if let Some(collapsed) = so.get("collapsed") {
                if !collapsed.is_null() && !collapsed.is_boolean() {
                    return Err("page_layout section collapsed must be a boolean".into());
                }
            }
            if let Some(props) = so.get("properties") {
                let Some(parr) = props.as_array() else {
                    return Err("page_layout section properties must be an array".into());
                };
                prop_count += parr.len();
                if prop_count > 500 {
                    return Err("page_layout supports at most 500 properties".into());
                }
                for prop in parr {
                    let Some(po) = prop.as_object() else {
                        return Err("page_layout properties must be objects".into());
                    };
                    let Some(key) = po.get("key").and_then(|k| k.as_str()).map(|s| s.trim()).filter(|s| !s.is_empty()) else {
                        return Err("page_layout property key is required".into());
                    };
                    if !property_keys.insert(key.to_string()) {
                        return Err(format!("page_layout property '{key}' is duplicated"));
                    }
                    if let Some(size) = po.get("size") {
                        if !size.is_null() {
                            match size.as_str() {
                                Some(s) if PAGE_PROPERTY_SIZES.contains(&s) => {}
                                _ => return Err(format!("invalid page_layout property size '{}'", size.as_str().unwrap_or("?"))),
                            }
                        }
                    }
                    if let Some(mode) = po.get("mode") {
                        if !mode.is_null() {
                            match mode.as_str() {
                                Some(m) if PAGE_PROPERTY_MODES.contains(&m) => {}
                                _ => return Err(format!("invalid page_layout property mode '{}'", mode.as_str().unwrap_or("?"))),
                            }
                        }
                    }
                    if let Some(pinned) = po.get("pinned") {
                        if !pinned.is_null() && !pinned.is_boolean() {
                            return Err("page_layout property pinned must be a boolean".into());
                        }
                    }
                    if let Some(style) = po.get("style") {
                        if !style.is_null() {
                            let Some(style_obj) = style.as_object() else {
                                return Err("page_layout property style must be an object".into());
                            };
                            if let Some(rules) = style_obj.get("rules") {
                                if !rules.is_null() {
                                    let Some(rarr) = rules.as_array() else {
                                        return Err("page_layout property style rules must be an array".into());
                                    };
                                    if rarr.len() > 50 {
                                        return Err("page_layout property style supports at most 50 rules".into());
                                    }
                                    let mut rule_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
                                    for rule in rarr {
                                        let Some(ro) = rule.as_object() else {
                                            return Err("page_layout property style rules must be objects".into());
                                        };
                                        if let Some(id) = ro.get("id") {
                                            if !id.is_null() {
                                                match id.as_str() {
                                                    Some(s) if !s.trim().is_empty() => {
                                                        if !rule_ids.insert(s.to_string()) {
                                                            return Err(format!("page_layout style rule id '{s}' is duplicated"));
                                                        }
                                                    }
                                                    _ => return Err("page_layout style rule id must be a non-empty string".into()),
                                                }
                                            }
                                        }
                                        let Some(op) = ro.get("op").and_then(|v| v.as_str()) else {
                                            return Err("page_layout style rule op is required".into());
                                        };
                                        if !PAGE_STYLE_OPS.contains(&op) {
                                            return Err(format!("invalid page_layout style op '{op}'"));
                                        }
                                        let Some(color) = ro.get("color").and_then(|v| v.as_str()) else {
                                            return Err("page_layout style rule color is required".into());
                                        };
                                        if !ROW_FORMAT_COLORS.contains(&color) {
                                            return Err(format!("invalid page_layout style color '{color}'"));
                                        }
                                        let Some(value) = ro.get("value") else {
                                            return Err("page_layout style rule value is required".into());
                                        };
                                        if matches!(op, ">" | ">=" | "<" | "<=") {
                                            if value.as_f64().is_none() {
                                                return Err("page_layout numeric style rule value must be a number".into());
                                            }
                                        } else if op == "contains" {
                                            if value.as_str().map(|s| s.trim().is_empty()).unwrap_or(true) {
                                                return Err("page_layout contains style rule value must be a non-empty string".into());
                                            }
                                        } else {
                                            let ok = value.is_number() || value.is_boolean() || value.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false);
                                            if !ok {
                                                return Err("page_layout style rule value must be a number, string or boolean".into());
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

/// Read the database-wide page property layout (or null).
pub fn table_page_layout(conn: &Connection, table_id: &str) -> Value {
    let raw: Option<String> = conn
        .query_row("SELECT page_layout_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten();
    raw.as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null)
}

/// Create or update a saved view of a database (ADR-0017). The view's filter
/// tree, visible columns and sort live in `views.query_json.ast` (plus
/// `visible_columns_json`, which `view` projects). Persisted as a `view`
/// upsert op through the op-log; respects locks/readonly.
pub const VIEW_LAYOUTS: [&str; 6] = ["table", "list", "board", "calendar", "dashboard", "timeline"];

/// Validate a board layout config (ADR-0018): `{ by?: column key,
/// card_size?: "small"|"medium"|"large", properties?: [column keys],
/// show_cover?: bool, hidden_options?: [option names], order?: [option names] }`.
/// null / absent fields are allowed (they mean defaults / cleared).
pub fn validate_board_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("board config must be an object".into());
    };
    if let Some(by) = o.get("by") {
        if !by.is_null() {
            match by.as_str() {
                Some(s) if !s.trim().is_empty() => {}
                _ => return Err("board.by must be a column key".into()),
            }
        }
    }
    if let Some(cs) = o.get("card_size") {
        if !cs.is_null() {
            let Some(s) = cs.as_str() else { return Err("board.card_size must be small|medium|large".into()); };
            if !["small", "medium", "large"].contains(&s) {
                return Err(format!("invalid board.card_size '{s}' (expected small|medium|large)"));
            }
        }
    }
    if let Some(sc) = o.get("show_cover") {
        if !sc.is_null() && !sc.is_boolean() {
            return Err("board.show_cover must be a boolean".into());
        }
    }
    if let Some(cc) = o.get("colored_cards") {
        if !cc.is_null() && !cc.is_boolean() {
            return Err("board.colored_cards must be a boolean".into());
        }
    }
    let key_list = |k: &str| -> Result<(), String> {
        match o.get(k) {
            None | Some(Value::Null) => Ok(()),
            Some(Value::Array(arr)) => {
                for x in arr {
                    if !x.is_string() {
                        return Err(format!("board.{k} must be an array of strings"));
                    }
                }
                Ok(())
            }
            Some(_) => Err(format!("board.{k} must be an array of strings")),
        }
    };
    key_list("properties")?;
    key_list("hidden_options")?;
    key_list("order")?;
    Ok(())
}

/// Validate a calendar layout config (ADR-0060, ADR-0061):
/// `{ dates?: [column keys], properties?: [column keys],
/// show_property_names?: bool }`. `dates` absent/null means all date fields;
/// an explicit array selects them. `properties` are the columns shown on date
/// cards and `show_property_names` controls whether their names (and the date
/// field name) are shown alongside values.
pub fn validate_calendar_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("calendar config must be an object".into());
    };
    for key in ["dates", "properties"] {
        if let Some(list) = o.get(key) {
            if !list.is_null() {
                let Some(arr) = list.as_array() else {
                    return Err(format!("calendar.{key} must be an array of column keys"));
                };
                for x in arr {
                    match x.as_str() {
                        Some(s) if !s.trim().is_empty() => {}
                        _ => return Err(format!("calendar.{key} must be an array of column keys")),
                    }
                }
            }
        }
    }
    if let Some(show) = o.get("show_property_names") {
        if !show.is_null() && !show.is_boolean() {
            return Err("calendar.show_property_names must be a boolean".into());
        }
    }
    Ok(())
}

/// Validate a dashboard layout config (ADR-0068): `{ v?, columns?,
/// widgets?: [ { id?, kind, title?, span?, filter?, ...chart/metric fields } ] }`.
/// Structural and forward-compatible: unknown widget kinds and unknown keys
/// are accepted and preserved, chart enums are not checked here (the renderer
/// normalizes them like chart blocks), and incomplete widgets are allowed so
/// partial drafts survive. `null` clears an optional value.
pub fn validate_dashboard_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("dashboard config must be an object".into());
    };
    if let Some(cols) = o.get("columns") {
        if !cols.is_null() {
            let Some(n) = cols.as_i64() else {
                return Err("dashboard.columns must be 2, 3 or 4".into());
            };
            if !(2..=4).contains(&n) {
                return Err("dashboard.columns must be 2, 3 or 4".into());
            }
        }
    }
    let widgets = match o.get("widgets") {
        None | Some(Value::Null) => None,
        Some(Value::Array(arr)) => Some(arr),
        Some(_) => return Err("dashboard.widgets must be an array".into()),
    };
    let Some(widgets) = widgets else { return Ok(()); };
    if widgets.len() > 64 {
        return Err("dashboard.widgets supports at most 64 widgets".into());
    }
    let mut ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    for w in widgets {
        let Some(wo) = w.as_object() else {
            return Err("dashboard.widgets entries must be objects".into());
        };
        let kind = match wo.get("kind").and_then(|k| k.as_str()) {
            Some(k) if !k.trim().is_empty() => k,
            _ => return Err("dashboard widgets require a non-empty kind".into()),
        };
        match wo.get("id") {
            None | Some(Value::Null) => {}
            Some(Value::String(s)) if !s.trim().is_empty() => {
                if !ids.insert(s.clone()) {
                    return Err(format!("dashboard widget id '{s}' is duplicated"));
                }
            }
            Some(_) => return Err("dashboard widget id must be a non-empty string".into()),
        }
        if let Some(t) = wo.get("title") {
            if !t.is_null() && !t.is_string() {
                return Err("dashboard widget title must be a string".into());
            }
        }
        if let Some(sp) = wo.get("span") {
            if !sp.is_null() {
                let valid = match sp {
                    Value::String(s) if s == "full" => true,
                    Value::Number(n) => n.as_i64().map(|x| (1..=4).contains(&x)).unwrap_or(false),
                    _ => false,
                };
                if !valid {
                    return Err("dashboard widget span must be 1-4 or \"full\"".into());
                }
            }
        }
        if let Some(f) = wo.get("filter") {
            if !f.is_null() {
                crate::filters::validate_filter(f).map_err(|e| format!("dashboard widget filter: {e}"))?;
            }
        }
        match kind {
            "chart" => {
                for key in ["type", "x", "y", "value2", "size", "groupBy", "aggregation", "palette", "legendPosition"] {
                    if let Some(val) = wo.get(key) {
                        if !val.is_null() && !val.is_string() {
                            return Err(format!("dashboard chart.{key} must be a string"));
                        }
                    }
                }
                for key in ["legend", "stacked"] {
                    if let Some(val) = wo.get(key) {
                        if !val.is_null() && !val.is_boolean() {
                            return Err(format!("dashboard chart.{key} must be a boolean"));
                        }
                    }
                }
            }
            "metric" => {
                if let Some(val) = wo.get("aggregation") {
                    if !val.is_null() && !val.is_string() {
                        return Err("dashboard metric.aggregation must be a string".into());
                    }
                }
                if let Some(val) = wo.get("field") {
                    if !val.is_null() && !val.is_string() {
                        return Err("dashboard metric.field must be a string".into());
                    }
                }
            }
            _ => {}
        }
    }
    Ok(())
}
