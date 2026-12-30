//! Private pages/databases: hidden from AI and MCP readers.
//!
//! A page's local flag lives in frontmatter (`private: true`); a database's
//! flag lives in its table metadata (sync log op `private`). Effective
//! privacy is inherited: a child of a private page/database is private too.
//! The UI still sees private content normally; only requests marked
//! `exclude_private: true` (built-in AI tools and the MCP server) are
//! filtered/blocked.
use rusqlite::Connection;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::Path;

#[derive(Debug, Default, Clone)]
pub struct PrivacySet {
    pub pages: HashSet<String>,
    pub tables: HashSet<String>,
    pub rows: HashSet<String>,
    local_pages: HashSet<String>,
    local_tables: HashSet<String>,
}

impl PrivacySet {
    pub fn compute(conn: &Connection, sync_root: &Path) -> Self {
        let _ = sync_root;
        let mut all_pages: HashSet<String> = HashSet::new();
        let mut all_tables: HashSet<String> = HashSet::new();
        let mut local_pages: HashSet<String> = HashSet::new();
        let mut local_tables: HashSet<String> = HashSet::new();
        let mut parents: HashMap<String, String> = HashMap::new();
        let mut row_page: HashMap<String, String> = HashMap::new();

        if let Ok(mut st) = conn.prepare("SELECT id, properties_json FROM doc_ref WHERE active = 1") {
            if let Ok(rows) = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                for (id, props_json) in rows.flatten() {
                    all_pages.insert(id.clone());
                    let props: Value = props_json
                        .as_deref()
                        .and_then(|s| serde_json::from_str(s).ok())
                        .unwrap_or(Value::Null);
                    if props.get("private").and_then(|v| v.as_bool()) == Some(true) {
                        local_pages.insert(id.clone());
                    }
                    if let Some(parent) = props.get("parent").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                        parents.insert(id.clone(), parent.to_string());
                    }
                    if let Some(row_id) = props.get("row").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                        row_page.insert(row_id.to_string(), id.clone());
                    }
                }
            }
        }
        if let Ok(mut st) = conn.prepare("SELECT id, parent_id, private FROM tables WHERE deleted = 0 AND overlay = ''") {
            if let Ok(rows) = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, i64>(2)?))) {
                for (id, parent, private) in rows.flatten() {
                    all_tables.insert(id.clone());
                    if private != 0 {
                        local_tables.insert(id.clone());
                    }
                    if let Some(parent) = parent.filter(|s| !s.is_empty()) {
                        parents.insert(id.clone(), parent);
                    }
                }
            }
        }

        // Effective privacy: a private local flag makes the item private, and
        // every descendant of a private item inherits it. Fixpoint handles any
        // order and stops on cycles.
        let mut effective: HashSet<String> = HashSet::new();
        effective.extend(local_pages.iter().cloned());
        effective.extend(local_tables.iter().cloned());
        let all_ids: Vec<String> = all_pages.iter().chain(all_tables.iter()).cloned().collect();
        loop {
            let mut changed = false;
            for id in &all_ids {
                if effective.contains(id) {
                    continue;
                }
                if let Some(parent) = parents.get(id) {
                    if effective.contains(parent) {
                        effective.insert(id.clone());
                        changed = true;
                    }
                }
            }
            if !changed {
                break;
            }
        }
        let pages: HashSet<String> = all_pages.iter().filter(|id| effective.contains(*id)).cloned().collect();
        let tables: HashSet<String> = all_tables.iter().filter(|id| effective.contains(*id)).cloned().collect();

        let mut rows: HashSet<String> = HashSet::new();
        if let Ok(mut st) = conn.prepare("SELECT id, table_id FROM rows WHERE deleted = 0 AND overlay = ''") {
            if let Ok(rs) = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
                for (rid, tid) in rs.flatten() {
                    if tables.contains(&tid)
                        || row_page.get(&rid).map(|pid| pages.contains(pid)).unwrap_or(false)
                    {
                        rows.insert(rid);
                    }
                }
            }
        }

        Self { pages, tables, rows, local_pages, local_tables }
    }

    pub fn is_empty(&self) -> bool {
        self.pages.is_empty() && self.tables.is_empty() && self.rows.is_empty()
    }

    pub fn page_private(&self, id: &str) -> bool {
        self.pages.contains(id)
    }

    pub fn table_private(&self, id: &str) -> bool {
        self.tables.contains(id)
    }

    pub fn row_private(&self, id: &str) -> bool {
        self.rows.contains(id)
    }

    pub fn page_local(&self, id: &str) -> bool {
        self.local_pages.contains(id)
    }

    pub fn table_local(&self, id: &str) -> bool {
        self.local_tables.contains(id)
    }
}

/// Add `private` (effective) and `private_local` to a list of sidebar/library
/// objects, and drop private items when `filter` is true.
pub fn annotate_elements(value: &mut Value, key: &str, set: &PrivacySet, filter: bool) {
    let Some(arr) = value.get_mut(key).and_then(|v| v.as_array_mut()) else { return };
    arr.retain_mut(|item| {
        let kind = item.get("kind").and_then(|v| v.as_str()).unwrap_or(if key == "tables" { "database" } else { "page" });
        let id = item.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let is_page = kind == "page";
        let effective = if is_page { set.page_private(&id) } else { set.table_private(&id) };
        let local = if is_page { set.page_local(&id) } else { set.table_local(&id) };
        if let Some(obj) = item.as_object_mut() {
            obj.insert("private".into(), json!(effective));
            obj.insert("private_local".into(), json!(local));
        }
        // Filter inline database references whose table is private.
        if filter && is_page {
            if let Some(inline) = item.get_mut("inline_databases").and_then(|v| v.as_array_mut()) {
                inline.retain(|e| {
                    let tid = e.get("table_id").and_then(|v| v.as_str()).unwrap_or("");
                    !set.table_private(tid)
                });
            }
        }
        !(filter && effective)
    });
}

/// Remove private hits from `{"results": [...]}`. Used for search when
/// filtering after the search index query.
pub fn filter_search_results(value: &mut Value, set: &PrivacySet) {
    let Some(arr) = value.get_mut("results").and_then(|v| v.as_array_mut()) else { return };
    arr.retain(|hit| {
        let kind = hit.get("kind").and_then(|v| v.as_str()).unwrap_or("page");
        let id = hit.get("id").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "database" { !set.table_private(id) } else { !set.page_private(id) }
    });
}

pub fn filter_search_hit(kind: &str, id: &str, set: &PrivacySet) -> bool {
    if kind == "database" { !set.table_private(id) } else { !set.page_private(id) }
}

fn lookup_table_for_column(conn: &Connection, column_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM columns WHERE id = ?1 AND overlay = ''", rusqlite::params![column_id], |r| r.get(0)).ok()
}

fn lookup_table_for_view(conn: &Connection, view_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM views WHERE id = ?1 AND overlay = ''", rusqlite::params![view_id], |r| r.get(0)).ok().flatten()
}

/// Hard guard for AI/MCP requests (`exclude_private: true`): reject mutations
/// and direct lookups aimed at private items, and block raw SQL whenever the
/// workspace contains any private item (the SQL index has no row-level policy).
pub fn guard_ai_request(conn: &Connection, cmd: &str, args: &Value, set: &PrivacySet) -> Result<(), String> {
    if cmd == "set_private" {
        return Err("AI cannot change the private/AI-access setting.".into());
    }
    if cmd == "query" || cmd == "view" || cmd == "eval_formula" || cmd == "export_snapshot" {
        if !set.is_empty() {
            return Err("Unavailable while this workspace contains private items (hidden from AI and MCP).".into());
        }
        return Ok(());
    }
    if set.is_empty() {
        return Ok(());
    }
    let s = |k: &str| args.get(k).and_then(|v| v.as_str()).map(|x| x.to_string());
    if let Some(kind) = s("kind") {
        if let Some(id) = s("id") {
            if kind == "page" && set.page_private(&id) {
                return Err(format!("page {id} not found"));
            }
            if kind == "database" && set.table_private(&id) {
                return Err(format!("database {id} not found"));
            }
        }
    }
    if let Some(id) = s("id").or_else(|| s("tableId")).or_else(|| s("table_id")) {
        if set.page_private(&id) || set.table_private(&id) {
            return Err(format!("{id} not found"));
        }
    }
    if let Some(row_id) = s("rowId") {
        if set.row_private(&row_id) {
            return Err(format!("row {row_id} not found"));
        }
    }
    if let Some(col_id) = s("columnId") {
        if lookup_table_for_column(conn, &col_id).map(|t| set.table_private(&t)).unwrap_or(false) {
            return Err(format!("column {col_id} not found"));
        }
    }
    if let Some(view_id) = s("viewId") {
        if lookup_table_for_view(conn, &view_id).map(|t| set.table_private(&t)).unwrap_or(false) {
            return Err(format!("view {view_id} not found"));
        }
    }
    if matches!(cmd, "delete_view" | "set_view" | "set_view_options") {
        if let Some(id) = s("id") {
            if lookup_table_for_view(conn, &id).map(|t| set.table_private(&t)).unwrap_or(false) {
                return Err(format!("view {id} not found"));
            }
        }
    }
    if let Some(parent) = s("parentId").or_else(|| s("parent_id")) {
        if set.page_private(&parent) || set.table_private(&parent) {
            return Err(format!("parent {parent} not found"));
        }
    }
    if let Some(template_id) = s("templateId") {
        if set.page_private(&template_id) || set.table_private(&template_id) {
            return Err(format!("template {template_id} not found"));
        }
    }
    Ok(())
}

/// Scrub row-page properties for AI responses: relation members pointing at
/// private rows/pages are removed; computed rollup/formula values are hidden
/// whenever the workspace has private data (they may aggregate it).
pub fn scrub_page_row_properties(props: &mut Value, set: &PrivacySet) {
    let Some(arr) = props.as_array_mut() else { return };
    for entry in arr {
        let ptype = entry.get("type").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if ptype == "rollup" || ptype == "formula" {
            if let Some(obj) = entry.as_object_mut() {
                obj.insert("value".into(), Value::Null);
            }
        } else if ptype == "relation" {
            let Some(obj) = entry.as_object_mut() else { continue };
            let Some(vals) = obj.get("value").and_then(|v| v.as_array()).cloned() else { continue };
            let titles = obj.get("titles").and_then(|v| v.as_array()).cloned().unwrap_or_default();
            let mut kept_vals = Vec::new();
            let mut kept_titles = Vec::new();
            for (i, v) in vals.iter().enumerate() {
                let id = v.as_str().unwrap_or("");
                if set.rows.contains(id) || set.pages.contains(id) || set.tables.contains(id) {
                    continue;
                }
                kept_vals.push(v.clone());
                if let Some(t) = titles.get(i) { kept_titles.push(t.clone()); }
            }
            obj.insert("value".into(), Value::Array(kept_vals));
            if !kept_titles.is_empty() || titles.is_empty() {
                obj.insert("titles".into(), Value::Array(kept_titles));
            }
        }
    }
}

/// Scrub table row values for AI responses: filter private rows already done
/// by caller; this removes relation/rollup/formula values when private items
/// exist because they may reveal hidden titles/aggregates.
pub fn scrub_table_rows(rows: &mut [Value], defs: &Value, set: &PrivacySet) {
    if set.is_empty() { return; }
    let Some(defs_arr) = defs.as_array() else { return };
    let mut sensitive_labels: Vec<String> = Vec::new();
    for d in defs_arr {
        let key = d.get("key").and_then(|v| v.as_str()).unwrap_or("");
        let label = d.get("label").and_then(|v| v.as_str()).unwrap_or(key);
        let ftype = d.get("field_type").and_then(|v| v.as_str()).unwrap_or("");
        let ptype = d.get("config").and_then(|c| c.get("prop_type")).and_then(|v| v.as_str()).unwrap_or("");
        let has_rel = d.get("config").and_then(|c| c.get("relation")).map(|v| v.is_object()).unwrap_or(false);
        let has_roll = d.get("config").and_then(|c| c.get("rollup")).map(|v| v.is_object()).unwrap_or(false);
        let has_form = d.get("config").and_then(|c| c.get("formula")).map(|v| v.is_object()).unwrap_or(false);
        if matches!(ftype, "edge_ref" | "rollup" | "formula")
            || matches!(ptype, "relation" | "rollup" | "formula")
            || has_rel || has_roll || has_form
        {
            // Table rows are label-keyed; scrubbing the key too would clobber
            // row metadata when a column key is `id`/`page`/`private`.
            sensitive_labels.push(label.to_string());
        }
    }
    for row in rows.iter_mut() {
        if let Some(obj) = row.as_object_mut() {
            for label in &sensitive_labels {
                if obj.contains_key(label) {
                    obj.insert(label.clone(), Value::Null);
                }
            }
        }
    }
}

/// Add `private`/`private_local` fields to table rows from `rows` set (UI
/// uses the flag to mark row pages; AI filters them out). `page` field links
/// a row to its row page.
pub fn annotate_table_rows(rows: &mut [Value], pages: &HashSet<String>, rows_set: &HashSet<String>) {
    for row in rows.iter_mut() {
        if let Some(obj) = row.as_object_mut() {
            let rid = obj.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let _ = pages;
            let pr = rows_set.contains(&rid);
            obj.insert("private".into(), json!(pr));
        }
    }
}

/// Filter private rows out of an `execute_ast` result and scrub sensitive
/// computed/relation columns. Caller must already reject private tables.
pub fn filter_table_result(conn: &Connection, table_id: &str, out: &mut serde_json::Map<String, Value>, defs: &Value, set: &PrivacySet) {
    let _ = conn;
    let _ = table_id;
    let Some(rows) = out.get_mut("rows").and_then(|v| v.as_array_mut()) else { return };
    rows.retain(|row| {
        let rid = row.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let pid = row.get("page").and_then(|v| v.as_str()).unwrap_or("");
        !(set.rows.contains(rid) || set.pages.contains(pid))
    });
    scrub_table_rows(rows, defs, set);
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn private_set_empty() {
        assert!(PrivacySet::default().is_empty());
    }
}
