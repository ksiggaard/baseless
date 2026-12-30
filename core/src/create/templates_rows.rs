//! Row templates, row creation, row pages and row properties.
use super::*;

// ---------------------------------------------------------------------------
// Database page templates (frontmatter-marked hidden pages under a table)
// ---------------------------------------------------------------------------

/// True when a page's frontmatter is a template for `table_id`.
pub(super) fn is_template_for(props: &Value, table_id: &str) -> bool {
    props.get("template_for").and_then(|v| v.as_str()) == Some(table_id)
}

/// List the templates of a database as `{id, name, title, default, properties}`.
/// The template page's title is its display name; `template_title` overrides
/// the title given to new rows (absent = use the template name), and
/// `template_props` holds preset column values.
pub fn list_templates(conn: &Connection, table_id: &str) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, title, properties_json FROM doc_ref WHERE active = 1")
        .map_err(|e| e.to_string())?;
    let rows: Vec<(String, Option<String>, Option<String>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut out: Vec<Value> = Vec::new();
    for (id, title, props_json) in rows {
        let props: Value = props_json.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
        if !is_template_for(&props, table_id) { continue; }
        let page_title = title.unwrap_or_default();
        let name = props.get("template_name").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string()).unwrap_or_else(|| page_title.clone());
        let preset_title = props.get("template_title").and_then(|v| v.as_str()).map(|s| s.to_string()).unwrap_or_else(|| name.clone());
        let properties = props.get("template_props").filter(|v| v.is_object()).cloned().unwrap_or_else(|| json!({}));
        let default = props.get("template_default").and_then(|v| v.as_bool()).unwrap_or(false);
        out.push(json!({
            "id": id, "name": name, "title": preset_title, "default": default, "properties": properties
        }));
    }
    out.sort_by(|a, b| {
        let ad = a.get("default").and_then(|v| v.as_bool()).unwrap_or(false);
        let bd = b.get("default").and_then(|v| v.as_bool()).unwrap_or(false);
        bd.cmp(&ad).then_with(|| {
            let an = a.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
            let bn = b.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
            an.cmp(&bn)
        })
    });
    Ok(out)
}

/// Clear `template_default` on every template of `table_id` except `keep`.
pub(super) fn clear_other_template_defaults(sync_root: &Path, conn: &mut Connection, table_id: &str, keep: &str) -> Result<(), String> {
    let list = list_templates(conn, table_id)?;
    let mut changed = false;
    for t in list {
        let id = t.get("id").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_empty() || id == keep { continue; }
        if t.get("default").and_then(|v| v.as_bool()) != Some(true) { continue; }
        let current = read_page(sync_root, id)?;
        let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
        save_page(sync_root, id, &title, &body, Some(&json!({"template_default": Value::Null})), None)?;
        changed = true;
    }
    if changed {
        crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn create_template(sync_root: &Path, conn: &mut Connection, table_id: &str, name: &str, title: Option<&str>, properties: Option<&Value>, default: bool) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let name = name.trim();
    if name.is_empty() {
        return Err("template name is required".into());
    }
    let mut custom = serde_json::Map::new();
    custom.insert("template_for".into(), json!(table_id));
    if let Some(t) = title {
        custom.insert("template_title".into(), json!(t));
    }
    if let Some(props) = properties {
        let obj = props.as_object().ok_or("template properties must be an object")?;
        if !obj.is_empty() {
            custom.insert("template_props".into(), Value::Object(obj.clone()));
        }
    }
    if default {
        custom.insert("template_default".into(), json!(true));
    }
    let created = create_page_inner(sync_root, name, &Value::Object(custom), Some(table_id), false)?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    if default {
        clear_other_template_defaults(sync_root, conn, table_id, &created.id)?;
    }
    let list = list_templates(conn, table_id)?;
    let meta = list.into_iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(created.id.as_str()))
        .ok_or_else(|| "template was not indexed".to_string())?;
    Ok(meta)
}

#[allow(clippy::too_many_arguments)]
pub fn update_template(
    sync_root: &Path,
    conn: &mut Connection,
    id: &str,
    name: Option<&str>,
    title: Option<Option<&str>>,
    properties: Option<Option<&Value>>,
    default: Option<bool>,
) -> Result<Value, String> {
    let current = read_page(sync_root, id)?;
    let props = current.get("properties").cloned().unwrap_or(Value::Null);
    let table_id = props.get("template_for").and_then(|v| v.as_str()).ok_or_else(|| format!("template {id} not found"))?.to_string();
    if !database_exists(conn, &table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, &table_id)?;
    ensure_page_unlocked(sync_root, id)?;
    let cur_title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let final_title = match name {
        Some(n) => {
            let n = n.trim();
            if n.is_empty() { return Err("template name is required".into()); }
            n.to_string()
        }
        None => cur_title.clone(),
    };
    let mut ov = serde_json::Map::new();
    match title {
        Some(Some(t)) => { ov.insert("template_title".into(), json!(t)); }
        Some(None) => { ov.insert("template_title".into(), Value::Null); }
        None => {}
    }
    if let Some(p) = properties {
        match p {
            Some(v) => {
                let obj = v.as_object().ok_or("template properties must be an object")?;
                if obj.is_empty() { ov.insert("template_props".into(), Value::Null); }
                else { ov.insert("template_props".into(), Value::Object(obj.clone())); }
            }
            None => { ov.insert("template_props".into(), Value::Null); }
        }
    }
    if let Some(d) = default {
        if d { ov.insert("template_default".into(), json!(true)); }
        else { ov.insert("template_default".into(), Value::Null); }
    }
    if !ov.is_empty() {
        save_page(sync_root, id, &final_title, &body, Some(&Value::Object(ov)), None)?;
    } else if final_title != cur_title {
        save_page(sync_root, id, &final_title, &body, None, None)?;
    }
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    if default == Some(true) {
        clear_other_template_defaults(sync_root, conn, &table_id, id)?;
    }
    let list = list_templates(conn, &table_id)?;
    list.into_iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(id))
        .ok_or_else(|| format!("template {id} not found"))
}

pub fn delete_template(sync_root: &Path, conn: &mut Connection, id: &str) -> Result<Value, String> {
    let current = read_page(sync_root, id)?;
    let table_id = current.get("properties").and_then(|p| p.get("template_for")).and_then(|v| v.as_str()).ok_or_else(|| format!("template {id} not found"))?.to_string();
    ensure_table_unlocked(conn, &table_id)?;
    delete_element(sync_root, conn, "page", id)?;
    Ok(json!({"id": id, "deleted": true}))
}

pub(super) fn now_unix_secs() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

pub(super) fn template_value_text(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Bool(b) => if *b { "true".into() } else { "false".into() },
        Value::Number(n) => n.to_string(),
        Value::Array(a) => a.iter().map(template_value_text).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(", "),
        other => other.to_string(),
    }
}

/// Resolve `@prop.<key or label>`, `@page.title` and `@date.*` template
/// references. `@@` escapes a literal `@`. Unknown `@prop.*` tokens stay
/// untouched so typos remain visible.
pub(super) fn resolve_template_text(text: &str, fields: &serde_json::Map<String, Value>, columns: &[(String, String)], title: &str, now_secs: i64) -> String {
    if !text.contains('@') { return text.to_string(); }
    let mut out = String::with_capacity(text.len());
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0usize;
    while i < chars.len() {
        if chars[i] != '@' {
            out.push(chars[i]);
            i += 1;
            continue;
        }
        if i + 1 < chars.len() && chars[i + 1] == '@' {
            out.push('@');
            i += 2;
            continue;
        }
        let rest: String = chars[i..].iter().collect();
        if rest.starts_with("@page.title") {
            out.push_str(title);
            i += "@page.title".chars().count();
            continue;
        }
        if rest.starts_with("@prop.") {
            let after = &rest["@prop.".len()..];
            // Prefer the longest matching column key or label (supports spaces).
            let mut candidates: Vec<(String, String)> = Vec::new();
            for (key, label) in columns {
                if !key.is_empty() { candidates.push((key.clone(), key.clone())); }
                if !label.is_empty() { candidates.push((label.clone(), key.clone())); }
            }
            candidates.sort_by(|a, b| b.0.chars().count().cmp(&a.0.chars().count()));
            let matched = candidates.into_iter().find(|(needle, _)| {
                let n = needle.to_lowercase();
                after.to_lowercase().starts_with(&n)
            });
            if let Some((needle, key)) = matched {
                let val = fields.get(&key).map(template_value_text).unwrap_or_default();
                out.push_str(&val);
                i += "@prop.".chars().count() + needle.chars().count();
                continue;
            }
            // Unknown token: copy the identifier verbatim.
            let ident_len = after.chars().take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '-').count().max(1);
            out.push_str(&chars[i..i + "@prop.".chars().count() + ident_len].iter().collect::<String>());
            i += "@prop.".chars().count() + ident_len;
            continue;
        }
        if rest.starts_with("@date.") {
            let after = &rest["@date.".len()..];
            let word_len = after.chars().take_while(|c| c.is_ascii_alphabetic() || *c == '_').count();
            let word: String = after.chars().take(word_len).collect();
            let word_l = word.to_lowercase();
            let (base, base_len, part_inline) = match word_l.as_str() {
                "today" => ("today", word_len, None),
                "yesterday" => ("yesterday", word_len, None),
                "tomorrow" => ("tomorrow", word_len, None),
                "now" => ("now", word_len, None),
                "day" | "month" | "year" | "hour" | "minute" | "second" | "timezone" => ("now", 0, Some(word_l.clone())),
                _ => ("", 0, None),
            };
            if !base.is_empty() {
                let mut consumed = "@date.".chars().count() + base_len;
                let mut part = part_inline.clone();
                if part.is_none() {
                    let tail: String = after.chars().skip(base_len).collect();
                    if let Some(rest2) = tail.strip_prefix('.') {
                        let plen = rest2.chars().take_while(|c| c.is_ascii_alphabetic() || *c == '_').count();
                        let p: String = rest2.chars().take(plen).collect::<String>().to_lowercase();
                        if ["day", "month", "year", "hour", "minute", "second", "timezone"].contains(&p.as_str()) {
                            part = Some(p);
                            consumed += 1 + plen;
                        }
                    }
                }
                let days = match base { "tomorrow" => 1, "yesterday" => -1, _ => 0 };
                let secs = now_secs + days * 86400;
                let (y, mo, da, h, mi, se) = crate::db::civil_from_unix_pub(secs);
                let val = match part.as_deref() {
                    None => if base == "now" {
                        format!("{y:04}-{mo:02}-{da:02} {h:02}:{mi:02}:{se:02}")
                    } else {
                        format!("{y:04}-{mo:02}-{da:02}")
                    },
                    Some("year") => format!("{y:04}"),
                    Some("month") => format!("{mo:02}"),
                    Some("day") => format!("{da:02}"),
                    Some("hour") => format!("{h:02}"),
                    Some("minute") => format!("{mi:02}"),
                    Some("second") => format!("{se:02}"),
                    Some("timezone") => "UTC".to_string(),
                    _ => String::new(),
                };
                out.push_str(&val);
                i += consumed;
                continue;
            }
        }
        out.push('@');
        i += 1;
    }
    out
}

pub fn add_row(sync_root: &Path, conn: &mut Connection, table_id: &str, fields: Option<&Value>, template_id: Option<&str>) -> Result<Value, String> {
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_context_unlocked(conn, table_id)?;
    let _ = ensure_title_column(sync_root, conn, table_id);
    let is_extension = crate::db::table_source_id(conn, table_id).is_some();
    let row_table_id = row_owner_table(conn, table_id);
    let effective = effective_columns(conn, table_id);
    let storage_by_key: std::collections::HashMap<String, String> = effective
        .iter()
        .map(|c| (c.key.clone(), c.storage_key.clone()))
        .collect();
    let id = format!("ROW-{}", rand_hex(6));
    // ADR-0010: every row references a page (hidden from the sidebar tree).
    let page_id = create_row_page(sync_root, &row_table_id, &id)?;
    let columns: Vec<(String, String)> = effective
        .iter()
        .map(|c| (c.key.clone(), c.label.clone()))
        .collect();
    let templates = list_templates(conn, &row_table_id).unwrap_or_default();
    let chosen_id: Option<String> = match template_id {
        None => templates.iter().find(|t| t.get("default").and_then(|v| v.as_bool()) == Some(true)).and_then(|t| t.get("id").and_then(|v| v.as_str()).map(|s| s.to_string())),
        Some("") => None,
        Some(tid) => Some(tid.to_string()),
    };
    let template = match &chosen_id {
        Some(tid) if !tid.is_empty() => match templates.iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(tid.as_str())) {
            Some(t) => Some(t.clone()),
            None => return Err(format!("template {tid} not found for table {table_id}")),
        },
        _ => None,
    };
    let caller_fields = fields.and_then(|v| v.as_object()).cloned().unwrap_or_default();
    for k in caller_fields.keys() {
        if is_reserved_column_key(k) {
            return Err(reserved_column_key_error(k));
        }
    }
    // Template preset properties are the base; caller-supplied fields win.
    let mut f: serde_json::Map<String, Value> = serde_json::Map::new();
    if let Some(t) = &template {
        if let Some(tp) = t.get("properties").and_then(|v| v.as_object()) {
            for (k, v) in tp { f.insert(k.clone(), v.clone()); }
        }
    }
    for (k, v) in caller_fields { f.insert(k, v); }
    f.insert("table_id".into(), json!(row_table_id));
    f.insert("page".into(), json!(page_id));
    let title_key = title_column_key(conn, table_id);
    let caller_title = title_key.as_ref().and_then(|tk| f.get(tk).and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()).map(|s| s.to_string()));
    let template_title = template.as_ref().and_then(|t| t.get("title").and_then(|v| v.as_str()).map(|s| s.to_string()));
    // Row titles are required: caller title > template title > "Untitled".
    let mut final_title = caller_title.clone().or(template_title).unwrap_or_else(|| "Untitled".to_string());
    if final_title.trim().is_empty() { final_title = "Untitled".into(); }
    if let Some(t) = &template {
        let now_secs = now_unix_secs();
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        // Resolve tokens in the title first, then in property values, then body.
        let resolved_title = resolve_template_text(&final_title, &f, &columns, &final_title, now_secs);
        final_title = if resolved_title.trim().is_empty() { "Untitled".into() } else { resolved_title };
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        let keys: Vec<String> = f.keys().cloned().collect();
        for k in keys {
            let resolved = match f.get(&k) {
                Some(Value::String(v)) => Some(Value::String(resolve_template_text(v, &f, &columns, &final_title, now_secs))),
                Some(Value::Array(a)) => Some(Value::Array(a.iter().map(|x| match x {
                    Value::String(v) => Value::String(resolve_template_text(v, &f, &columns, &final_title, now_secs)),
                    other => other.clone(),
                }).collect())),
                _ => None,
            };
            if let Some(rv) = resolved { f.insert(k, rv); }
        }
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        let _ = (template.as_ref(), t);
    } else if let Some(tkey) = &title_key {
        // Preserve the existing behavior: a non-empty title is used; else default.
        let provided = f.get(tkey).and_then(|v| v.as_str()).map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !provided {
            f.insert(tkey.clone(), json!(final_title));
        } else if let Some(t) = caller_title {
            final_title = t;
        }
    }
    // Date columns with a default (static or dynamic relative to today) fill
    // new rows unless an explicit value was provided.
    for (key, dv) in table_date_defaults(conn, table_id) {
        if !f.contains_key(&key) {
            f.insert(key, json!(dv));
        }
    }
    // ID columns are generated on row/page creation; caller/template values are ignored.
    for col in &effective {
        let Some(cfg) = col.config_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) else { continue };
        if is_id_column_config(&cfg) {
            let (prefix, suffix) = id_affixes_from_config(&cfg);
            f.insert(col.key.clone(), json!(format_id_value(&prefix, &suffix, &id)));
        }
    }
    // Route known extension-column fields to their qualified storage keys;
    // source fields stay plain canonical row fields.
    let stored_fields: serde_json::Map<String, Value> = f
        .iter()
        .map(|(k, v)| {
            if k == "table_id" || k == "page" {
                return (k.clone(), v.clone());
            }
            if is_extension {
                let storage = storage_by_key.get(k).cloned().unwrap_or_else(|| k.clone());
                (storage, v.clone())
            } else {
                (k.clone(), v.clone())
            }
        })
        .collect();
    let title_at_creation: Option<String> = final_title.clone().into();
    let title_at_creation = if title_at_creation.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) { title_at_creation } else { None };
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, &id, "row", "upsert", Value::Object(stored_fields))])?;
    // The row page's title mirrors the title column (including a title given
    // at creation time).
    if let Some(t) = title_at_creation.as_deref() {
        let _ = write_row_page_title(sync_root, conn, &page_id, t);
    }
    // Apply the template page's content (resolved dynamic references). This
    // runs after the row op so @prop/@page.title see the final values.
    if let Some(t) = &template {
        if let Some(tid) = t.get("id").and_then(|v| v.as_str()) {
            if let Ok(tp) = read_page(sync_root, tid) {
                let body = tp.get("body").and_then(|v| v.as_str()).unwrap_or("");
                let now_secs = now_unix_secs();
                let resolved_body = resolve_template_text(body, &f, &columns, &final_title, now_secs);
                let title_for_page = final_title.clone();
                let _ = save_page_inner(sync_root, &page_id, &title_for_page, &resolved_body, None, None, true);
            }
        }
    }
    // Index the new row page so it is immediately searchable/openable.
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(json!({"id": id, "table_id": row_table_id, "page": page_id}))
}

/// Create the page backing a database row (frontmatter: parent = table id,
/// row = row id). The page id is a regular DOC id; the sidebar hides pages
/// whose parent is a table.
pub fn create_row_page(sync_root: &Path, table_id: &str, row_id: &str) -> Result<String, String> {
    let title = conn_table_name(sync_root, table_id).unwrap_or_else(|| "Untitled".into());
    let _ = title;
    let created = create_page_inner(sync_root, "Untitled", &json!({"row": row_id}), Some(table_id), false)?;
    Ok(created.id)
}

pub(super) fn conn_table_name(_sync_root: &Path, _table_id: &str) -> Option<String> { None }

/// The page that backs a row, if any (row field `page`). Reads the scalar
/// directly from the read model; also recognises legacy pages whose
/// frontmatter has `parent: <table>` + `row: <row>`.
pub fn row_page_id(conn: &Connection, row_id: &str) -> Option<String> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = 'page' AND overlay = '' AND deleted = 0",
            rusqlite::params![row_id],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    raw.and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v.as_str().map(|s| s.to_string()))
}

/// Pull a database row page out of its database: remove the backing row and
/// turn the page into a normal page (`parent_id` = root sidebar when None, or
/// a child of another page). The row's database properties/values are
/// discarded with the row; the page title, body and other metadata survive.
pub fn detach_row_page(sync_root: &Path, conn: &mut Connection, page_id: &str, parent_id: Option<&str>) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, _path, fm, body)) = find_page_file(&docs_dir, page_id) else {
        return Err(format!("page {page_id} not found"));
    };
    let Some((table_id, row_id)) = page_row_link(conn, &fm) else {
        return Err(format!("page {page_id} is not a database row page"));
    };
    ensure_page_unlocked(sync_root, page_id)?;
    ensure_table_unlocked(conn, &table_id)?;
    if crate::db::table_source_id(conn, &table_id).is_none() {
        for (ext_id, _name) in live_extensions_of(conn, &table_id) {
            ensure_table_unlocked(conn, &ext_id)?;
        }
    }
    if let Some(pid) = parent_id {
        if pid == page_id {
            return Err("cannot move an element into itself".into());
        }
        if find_page_file(&docs_dir, pid).is_none() {
            return Err(format!("parent page {pid} not found"));
        }
        let mut cur = Some(pid.to_string());
        let mut guard = 0;
        while let Some(c) = cur {
            if c == page_id {
                return Err("cannot move a page into its own descendant".into());
            }
            cur = page_parent_of(sync_root, &c);
            guard += 1;
            if guard > 200 {
                return Err("parent chain too deep".into());
            }
        }
    }

    // Append the detached page at the end of the destination's siblings.
    let mut sibs: Vec<Sibling> = collect_siblings(sync_root, conn)
        .into_iter()
        .filter(|s| s.parent.as_deref() == parent_id && !(s.kind == "page" && s.id == page_id))
        .collect();
    sibs.sort_by(|a, b| sibling_sort_key(a).partial_cmp(&sibling_sort_key(b)).unwrap_or(std::cmp::Ordering::Equal));
    for (i, s) in sibs.iter().enumerate() {
        match s.kind.as_str() {
            "page" => {
                let cur = read_page(sync_root, &s.id)?;
                let title = cur.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let body = cur.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                save_page(sync_root, &s.id, &title, &body, Some(&json!({"order": i})), None)?;
            }
            "database" => {
                write_table_fields_segment(sync_root, &s.id, json!({"sort_order": i}))?;
            }
            _ => {}
        }
    }
    let at = sibs.len();
    let title = fm.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let overrides = json!({"row": Value::Null, "parent": parent_id, "order": at});
    save_page(sync_root, page_id, &title, &body, Some(&overrides), None)?;
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, &row_id, "row", "del", json!({}))])?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({
        "id": page_id,
        "page_id": page_id,
        "previous_table_id": table_id,
        "previous_row_id": row_id,
        "parent_id": parent_id,
        "index": at,
    }))
}

/// Clear the `page` link on a row (used when its page is deleted).
pub fn clear_row_page(sync_root: &Path, conn: &mut Connection, row_id: &str) -> Result<(), String> {
    let node = crate::node::node_id(sync_root)?;
    let hlc = hlc_now();
    let op = json!({
        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
        "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": ["page"],
    });
    write_and_ingest(sync_root, conn, vec![op])?;
    Ok(())
}

/// The table + row that a page belongs to: frontmatter `row` + `parent`
/// (parent must be a live table).
pub fn page_row_link(conn: &Connection, fm: &serde_json::Map<String, Value>) -> Option<(String, String)> {
    let row_id = fm.get("row").and_then(|v| v.as_str())?.to_string();
    let table_id = fm.get("parent").and_then(|v| v.as_str())?.to_string();
    let live: bool = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get::<_, String>(0))
        .map(|t| t == table_id)
        .unwrap_or(false);
    if !live { return None; }
    Some((table_id, row_id))
}

/// Typed property entries for a row page: the database's columns in order,
/// with the row's current cell values. Property names are column keys; labels
/// are the column labels. Mapping of field types to property types:
/// scalar → inferred from the value (number → number, bool → checkbox, text),
/// set/edge_ref/ordered_list → multi_select, rollup → inferred from value.
pub fn row_properties(conn: &Connection, table_id: &str, row_id: &str) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let cols: Vec<(String, String, String, String, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut out: Vec<Value> = Vec::new();
    for (col_id, key, label, ftype, cfg_json) in cols {
        let cfg_val: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        // A column's database-style property type comes from `config.prop_type`
        // when present (set by "Add column"); otherwise it is inferred.
        let mut cfg_val = cfg_val;
        if let Some(cv) = cfg_val.as_mut() {
            // Legacy `prop_type: "status"` reads as select (ADR-0018).
            if cv.get("prop_type").and_then(|v| v.as_str()) == Some("status") {
                if let Some(o) = cv.as_object_mut() { o.insert("prop_type".into(), json!("select")); }
            }
        }
        let cfg_ptype: Option<String> = cfg_val
            .as_ref()
            .and_then(|v| v.get("prop_type").and_then(|x| x.as_str()).map(|s| s.to_string()))
            .filter(|s| COLUMN_PROPERTY_TYPES.contains(&s.as_str()));
        // Column visibility (`config.show`): always | empty | hidden.
        let show: String = cfg_val
            .as_ref()
            .and_then(|v| v.get("show").and_then(|x| x.as_str()))
            .filter(|s| ["always", "empty", "hidden"].contains(s))
            .unwrap_or("always")
            .to_string();
        // Scalar value?
        let scalar: Option<(Option<String>, i64)> = conn
            .query_row(
                "SELECT value_json, deleted FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = ''",
                rusqlite::params![row_id, key],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .ok();
        let mut value: Value = Value::Null;
        let mut has_scalar = false;
        if let Some((v, deleted)) = scalar {
            if deleted == 0 {
                if let Some(t) = v {
                    value = serde_json::from_str(&t).unwrap_or(Value::Null);
                }
                has_scalar = true;
            }
        }
        if !has_scalar {
            let mut sset = conn
                .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
                .map_err(|e| e.to_string())?;
            let vals: Vec<String> = sset
                .query_map(rusqlite::params![row_id, key], |r| r.get(0))
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            if !vals.is_empty() {
                value = json!(vals);
            } else if ftype == "rollup" {
                if let Ok(Some(vj)) = conn.query_row(
                    "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get::<_, Option<String>>(0),
                ) {
                    value = serde_json::from_str(&vj).unwrap_or(Value::Null);
                }
            }
        }
        // A relation column (`edge_ref` + `prop_type: "relation"`, or an
        // `edge_ref` with a `relation` config block) is exposed as type
        // "relation" with its raw member ids in `value` and resolved display
        // titles in `titles` (raw id fallback for dangling targets).
        let is_relation = ftype == "edge_ref"
            && (cfg_ptype.as_deref() == Some("relation")
                || cfg_val.as_ref().map(|c| c.get("relation").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false));
        // A rollup column (field_type rollup or a config.rollup block on a
        // legacy scalar column) is exposed as type "rollup" with the computed
        // value from the read model.
        let is_rollup = ftype == "rollup"
            || cfg_val.as_ref().map(|c| c.get("rollup").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false);
        let is_formula = ftype == "formula"
            || cfg_ptype.as_deref() == Some("formula")
            || cfg_val.as_ref().map(|c| c.get("formula").map(|f| f.is_object()).unwrap_or(false)).unwrap_or(false);
        let ptype: &str = if is_formula {
            "formula"
        } else if is_rollup {
            "rollup"
        } else if is_relation {
            "relation"
        } else {
            match &cfg_ptype {
                Some(p) => p.as_str(),
                None => match ftype.as_str() {
                    "set" | "edge_ref" | "ordered_list" => "multi_select",
                    _ => match &value {
                        Value::Number(_) => "number",
                        Value::Bool(_) => "checkbox",
                        Value::Array(_) => "multi_select",
                        _ => "text",
                    },
                },
            }
        };
        let v = if ptype == "rollup" {
            // The computed value only lives in the read model.
            let computed: Option<String> = conn
                .query_row(
                    "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get(0),
                )
                .ok()
                .flatten();
            computed.and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
        } else if ptype == "formula" {
            let computed: Option<String> = conn
                .query_row(
                    "SELECT value_json FROM row_field_formula WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get(0),
                )
                .ok()
                .flatten();
            computed.and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
        } else if value.is_null() {
            match ptype {
                "multi_select" | "files" | "relation" => json!([]),
                "number" => Value::Null,
                "checkbox" => json!(false),
                _ => json!(""),
            }
        } else {
            value
        };
        let mut entry = json!({
            "id": col_id, "name": key, "label": label, "type": ptype, "value": v,
            "field_type": ftype, "config": cfg_val.unwrap_or(Value::Null), "show": show,
        });
        if ptype == "relation" {
            let titles: Vec<String> = entry["value"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .map(|x| {
                            let id = x.as_str().unwrap_or("");
                            crate::db::resolve_ref_title(conn, id, "").unwrap_or_else(|| id.to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            entry["titles"] = json!(titles);
        }
        out.push(entry);
    }
    Ok(out)
}

/// Typed property entries for a database template page: the database's
/// columns in order, with each preset value from `template_props` (empty
/// values for columns without a preset). Mirrors `row_properties` so template
/// pages render and edit the same property controls as row pages.
pub fn template_properties(conn: &Connection, table_id: &str, preset: &Value) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let cols: Vec<(String, String, String, String, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let preset_obj = preset.as_object();
    let mut out: Vec<Value> = Vec::new();
    for (col_id, key, label, ftype, cfg_json) in cols {
        let mut cfg_val: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        if let Some(cv) = cfg_val.as_mut() {
            if cv.get("prop_type").and_then(|v| v.as_str()) == Some("status") {
                if let Some(o) = cv.as_object_mut() { o.insert("prop_type".into(), json!("select")); }
            }
        }
        let cfg_ptype: Option<String> = cfg_val
            .as_ref()
            .and_then(|v| v.get("prop_type").and_then(|x| x.as_str()).map(|s| s.to_string()))
            .filter(|s| COLUMN_PROPERTY_TYPES.contains(&s.as_str()));
        let show: String = cfg_val
            .as_ref()
            .and_then(|v| v.get("show").and_then(|x| x.as_str()))
            .filter(|s| ["always", "empty", "hidden"].contains(s))
            .unwrap_or("always")
            .to_string();
        let raw = preset_obj.and_then(|o| o.get(&key)).cloned().unwrap_or(Value::Null);
        let is_relation = ftype == "edge_ref"
            && (cfg_ptype.as_deref() == Some("relation")
                || cfg_val.as_ref().map(|c| c.get("relation").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false));
        let is_rollup = ftype == "rollup"
            || cfg_val.as_ref().map(|c| c.get("rollup").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false);
        let is_formula = ftype == "formula"
            || cfg_ptype.as_deref() == Some("formula")
            || cfg_val.as_ref().map(|c| c.get("formula").map(|f| f.is_object()).unwrap_or(false)).unwrap_or(false);
        let ptype: &str = if is_formula {
            "formula"
        } else if is_rollup {
            "rollup"
        } else if is_relation {
            "relation"
        } else {
            match &cfg_ptype {
                Some(p) => p.as_str(),
                None => match ftype.as_str() {
                    "set" | "edge_ref" | "ordered_list" => "multi_select",
                    _ => match &raw {
                        Value::Number(_) => "number",
                        Value::Bool(_) => "checkbox",
                        Value::Array(_) => "multi_select",
                        _ => "text",
                    },
                },
            }
        };
        let v = if ptype == "rollup" || ptype == "formula" {
            Value::Null
        } else if raw.is_null() {
            match ptype {
                "multi_select" | "files" | "relation" => json!([]),
                "number" => Value::Null,
                "checkbox" => json!(false),
                _ => json!(""),
            }
        } else {
            raw
        };
        let mut entry = json!({
            "id": col_id, "name": key, "label": label, "type": ptype, "value": v,
            "field_type": ftype, "config": cfg_val.unwrap_or(Value::Null), "show": show,
        });
        if ptype == "relation" {
            let titles: Vec<String> = entry["value"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .map(|x| {
                            let id = x.as_str().unwrap_or("");
                            crate::db::resolve_ref_title(conn, id, "").unwrap_or_else(|| id.to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            entry["titles"] = json!(titles);
        }
        out.push(entry);
    }
    Ok(out)
}
