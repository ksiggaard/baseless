//! Database column validation and add/update/delete.
use super::*;

// ---------------------------------------------------------------------------
// Database mutation commands: columns, rows, cells. Each is a short op
// segment appended to `log/` and ingested immediately.
// ---------------------------------------------------------------------------

pub(super) fn table_exists_id(conn: &Connection, table_id: &str) -> bool {
    conn.query_row("SELECT 1 FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |_| Ok(true)).unwrap_or(false)
}

pub(super) fn column_row(conn: &Connection, column_id: &str) -> Option<(String, String, String, String, Option<String>, Option<i64>)> {
    conn.query_row(
        "SELECT table_id, key, COALESCE(label, key), field_type, config_json, sort_order FROM columns WHERE id = ?1 AND deleted = 0 AND overlay = ''",
        rusqlite::params![column_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
    )
    .ok()
}

pub(super) fn field_type_of(conn: &Connection, table_id: &str, key: &str) -> Option<String> {
    conn.query_row(
        "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
        rusqlite::params![table_id, key],
        |r| r.get(0),
    )
    .ok()
}

/// Column key derived from a label, unique against `existing` keys
/// (mirrors the renderer's `columnKeyFor`): lowercase, non-alphanumerics to
/// `_`, trimmed, fallback `prop`, then `_2`, `_3`, … on collision.
pub fn column_key_for(name: &str, existing: &[String]) -> String {
    let mut base: String = String::new();
    for ch in name.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            base.push(ch);
        } else if !base.ends_with('_') {
            base.push('_');
        }
    }
    let base = base.trim_matches('_').to_string();
    let mut base = if base.is_empty() { "prop".to_string() } else { base };
    let taken = |k: &str| existing.iter().any(|e| e.eq_ignore_ascii_case(k)) || is_reserved_column_key(k);
    if !taken(&base) {
        return base;
    }
    let first = base.clone();
    let mut i = 2;
    loop {
        base = format!("{first}_{i}");
        if !taken(&base) {
            return base;
        }
        i += 1;
    }
}

/// Validate the `relation` block of a column config (if any). Legacy
/// `{prop_type: "relation"}` without a `relation` block is accepted.
/// Validate a number column's `config.number` display format:
/// `{decimals: null|0..6, thousands?: bool, style?: "plain"|"percent",
/// prefix?: string, suffix?: string}`. Absent `number` block = valid (legacy).
pub fn validate_number_config(cfg: &Value) -> Result<(), String> {
    let Some(n) = cfg.get("number") else { return Ok(()) };
    if n.is_null() { return Ok(()); }
    let Some(o) = n.as_object() else { return Err("number config must be an object".into()) };
    if let Some(d) = o.get("decimals") {
        if !d.is_null() {
            let v = d.as_f64().ok_or("number decimals must be a number or null")?;
            if !(0.0..=6.0).contains(&v) || v.fract() != 0.0 {
                return Err(format!("number decimals must be an integer between 0 and 6 (got {v})"));
            }
        }
    }
    if let Some(t) = o.get("thousands") {
        if !t.is_boolean() {
            return Err("number thousands must be a boolean".into());
        }
    }
    if let Some(s) = o.get("style") {
        let st = s.as_str().ok_or("number style must be a string")?;
        if !["plain", "percent", "bar", "donut"].contains(&st) {
            return Err(format!("invalid number style '{st}' (expected plain|percent|bar|donut)"));
        }
    }
    if let Some(mx) = o.get("max") {
        if !mx.is_null() {
            let v = mx.as_f64().ok_or("number max must be a number")?;
            if !(v > 0.0 && v.is_finite()) {
                return Err(format!("number max must be a positive number (got {v})"));
            }
        }
    }
    for k in ["prefix", "suffix"] {
        if let Some(p) = o.get(k) {
            if !p.is_string() {
                return Err(format!("number {k} must be a string"));
            }
        }
    }
    if let Some(rules) = o.get("rules") {
        if !rules.is_null() {
            let arr = rules.as_array().ok_or("number rules must be an array")?;
            for r in arr {
                let ro = r.as_object().ok_or("number rule must be an object")?;
                let op = ro.get("op").and_then(|v| v.as_str()).unwrap_or("");
                if !["<", "<=", ">", ">=", "=", "!="].contains(&op) {
                    return Err(format!("number rule invalid op '{op}'"));
                }
                if ro.get("value").and_then(|v| v.as_f64()).is_none() {
                    return Err("number rule value must be a number".into());
                }
                let color = ro.get("color").and_then(|v| v.as_str()).unwrap_or("");
                if color.trim().is_empty() {
                    return Err("number rule color is required".into());
                }
            }
        }
    }
    Ok(())
}

pub fn validate_relation_config(cfg: &Value, table_id: &str, _self_column_id: Option<&str>, conn: &Connection) -> Result<(), String> {
    let Some(rel) = cfg.get("relation") else { return Ok(()) };
    if rel.is_null() {
        return Ok(());
    }
    if !rel.is_object() {
        return Err("relation config must be an object".into());
    }
    let cardinality = rel.get("cardinality").and_then(|v| v.as_str()).unwrap_or("many");
    if cardinality != "one" && cardinality != "many" {
        return Err(format!("invalid relation cardinality '{cardinality}' (expected one|many)"));
    }
    // Picker display: which target properties to show next to each candidate
    // (`display_properties`: column keys of the target table; null/[] clears).
    if let Some(dp) = rel.get("display_properties") {
        if !dp.is_null() {
            let Some(arr) = dp.as_array() else {
                return Err("relation display_properties must be an array of column keys".into());
            };
            for x in arr {
                let Some(k) = x.as_str().filter(|s| !s.trim().is_empty()) else {
                    return Err("relation display_properties must be an array of column keys".into());
                };
                let _ = k;
            }
        }
    }
    // Picker filter: a filter tree over the target table's columns (same shape
    // as view filters) limiting which target rows can be picked. null clears.
    if let Some(f) = rel.get("filter") {
        if !f.is_null() {
            crate::filters::validate_filter(f).map_err(|e| format!("relation filter: {e}"))?;
        }
    }
    // A target table that no longer resolves (deleted database) is inert:
    // existing columns whose target was deleted stay editable (rename,
    // re-target, change type, duplicate). A *new* relation (no self column)
    // must name a live target table.
    if let Some(tt) = rel.get("target_table") {
        let Some(tt) = tt.as_str().filter(|s| !s.is_empty()) else {
            return Err("relation target_table must be a table id".into());
        };
        if !table_exists_id(conn, tt) && _self_column_id.is_none() {
            return Err(format!("relation target_table {tt} not found"));
        }
        if table_exists_id(conn, tt) && crate::db::table_source_id(conn, tt).is_some() {
            return Err(format!("relation target_table {tt} is an extension database"));
        }
    }
    if let Some(pair) = rel.get("paired_column") {
        let Some(pair) = pair.as_str().filter(|s| !s.is_empty()) else {
            return Err("relation paired_column must be a column id".into());
        };
        if rel.get("target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).is_none() {
            return Err("relation paired_column requires a target_table".into());
        }
        if _self_column_id == Some(pair) {
            return Err("a relation column cannot be paired with itself".into());
        }
        let Some((p_table, _p_key, _p_label, p_type, p_cfg, _)) = column_row(conn, pair) else {
            // A partner column that no longer exists (deleted database or
            // column) is inert: keep editing the column, the pair is gone.
            return Ok(());
        };
        let _ = p_table;
        if p_type != "edge_ref" {
            return Err(format!("relation paired column {pair} must be a relation (edge_ref) column"));
        }
        let pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or(Value::Null);
        if let Some(prev) = pcfg.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            if Some(prev) != _self_column_id {
                return Err(format!("relation column {pair} is already paired with {prev}"));
            }
        }
        if let Some(back) = pcfg.pointer("/relation/target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            if back != table_id {
                return Err(format!("relation paired column {pair} targets table {back}, not {table_id}"));
            }
        }
    }
    Ok(())
}

/// Validate a column's `rollup` config block (if any). Legacy inbound
/// configs without direction/display/prop_type are accepted.
pub fn validate_rollup_config(cfg: &Value, table_id: &str, conn: &Connection) -> Result<(), String> {
    let Some(r) = cfg.get("rollup") else { return Ok(()) };
    if r.is_null() {
        return Ok(());
    }
    if !r.is_object() {
        return Err("rollup config must be an object".into());
    }
    let relation = r.get("relation").and_then(|v| v.as_str()).unwrap_or("").trim();
    if relation.is_empty() {
        return Err("rollup relation is required".into());
    }
    let aggregate = r.get("aggregate").and_then(|v| v.as_str()).unwrap_or("list");
    if !["list", "count", "sum", "min", "max", "avg"].contains(&aggregate) {
        return Err(format!("unknown rollup aggregate '{aggregate}'"));
    }
    let display = r.get("display").and_then(|v| v.as_str()).unwrap_or("inline");
    if display != "inline" && display != "lines" {
        return Err(format!("unknown rollup display '{display}'"));
    }
    let direction = r.get("direction").and_then(|v| v.as_str()).unwrap_or("");
    if !direction.is_empty() && direction != "forward" && direction != "inbound" {
        return Err(format!("unknown rollup direction '{direction}'"));
    }
    let target_field = r.get("target_field").and_then(|v| v.as_str()).unwrap_or("").trim();
    if aggregate != "count" && target_field.is_empty() {
        return Err("rollup target_field is required".into());
    }
    // A forward rollup naming a local column that is not a relation is
    // rejected. A missing local column (deleted relation or legacy inbound
    // config) is accepted and inert — an existing column must stay editable.
    let local_type = field_type_of(conn, table_id, relation);
    if let Some(t) = local_type.as_deref() {
        let forward = direction == "forward" || direction.is_empty();
        if forward && t != "edge_ref" {
            return Err("rollup relation column must be a relation".into());
        }
    }
    Ok(())
}

/// The `relation` config block of the column `(table_id, key)`, if any.
pub(super) fn relation_block_of(conn: &Connection, table_id: &str, key: &str) -> Option<Value> {
    let cfg: Option<String> = conn
        .query_row(
            "SELECT config_json FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
            rusqlite::params![table_id, key],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    let v: Value = serde_json::from_str(&cfg?).ok()?;
    let rel = v.get("relation")?.clone();
    rel.is_object().then_some(rel)
}

/// Existing column keys of a table (live columns only).
pub(super) fn table_column_keys(conn: &Connection, table_id: &str) -> Vec<String> {
    conn.prepare("SELECT key FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Build the config for a reverse (paired) column: relation to `source_table`,
/// `cardinality`, paired to `forward_id`, `prop_type: relation`.
pub(super) fn reverse_relation_config(target_table: &str, cardinality: &str, forward_id: &str) -> Value {
    json!({
        "prop_type": "relation",
        "relation": { "target_table": target_table, "cardinality": cardinality, "paired_column": forward_id }
    })
}

pub fn add_column(sync_root: &Path, conn: &mut Connection, table_id: &str, key: &str, label: Option<&str>, field_type: Option<&str>, config: Option<&Value>, opts: &Value) -> Result<Value, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("column key is required".into());
    }
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_context_unlocked(conn, table_id)?;
    if is_reserved_column_key(key) {
        return Err(reserved_column_key_error(key));
    }
    let dup: bool = conn
        .query_row("SELECT 1 FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id, key], |_| Ok(true))
        .unwrap_or(false);
    if dup {
        return Err(format!("column '{key}' already exists in table {table_id}"));
    }
    let ftype = field_type.unwrap_or("scalar");
    let effective_label = label.map(|l| l.trim()).filter(|l| !l.is_empty()).unwrap_or(key);
    check_column_label(effective_label)?;
    if crate::db::table_source_id(conn, table_id).is_some() {
        validate_extension_column_spec(conn, ftype, config, opts)?;
    }
    check_column_namespace_conflicts(conn, table_id, key, effective_label, None)?;
    let allow_stale = opts.get("_allow_stale_relation").and_then(|v| v.as_bool()).unwrap_or(false);
    if let Some(c) = config {
        validate_prop_type(c)?;
        validate_id_config(c)?;
        validate_date_config(c)?;
        validate_number_config(c)?;
        crate::formula::validate_formula_config(c)?;
        validate_rollup_config(c, table_id, conn)?;
        if allow_stale {
            // Internal: duplicating a column whose relation target database
            // was deleted keeps the copy valid (stale target is inert).
            validate_relation_config(c, table_id, Some("__duplicate__"), conn)?;
        } else {
            validate_relation_config(c, table_id, None, conn)?;
        }
    }
    let id = format!("COL-{}", rand_hex(6));
    let create_reverse = opts.get("create_reverse_column").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut fwd_config = config.cloned();
    let mut reverse: Option<(String, String, String, String, Value)> = None; // (col_id, table_id, key, label, config)
    if create_reverse {
        let target = config
            .and_then(|c| c.pointer("/relation/target_table"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or("create_reverse_column requires config.relation.target_table")?;
        if !table_exists_id(conn, target) {
            return Err(format!("relation target_table {target} not found"));
        }
        if ftype != "edge_ref" {
            return Err("create_reverse_column requires an edge_ref column".into());
        }
        ensure_table_unlocked(conn, target)?;
        let source_name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        let rev_label = opts
            .get("reverse_label")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or(&source_name)
            .to_string();
        let rev_label = if is_reserved_column_label(&rev_label) {
            format!("{} (reverse)", rev_label.trim())
        } else {
            rev_label
        };
        let mut existing = table_column_keys(conn, target);
        // A self-relation adds the reverse column to the same table, so the
        // forward key (about to be written) must count for collision suffixing.
        if target == table_id && !existing.iter().any(|k| k == key) {
            existing.push(key.to_string());
        }
        let rev_key = opts
            .get("reverse_key")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|k| column_key_for(k, &existing))
            .unwrap_or_else(|| column_key_for(&rev_label, &existing));
        let rev_card = opts
            .get("reverse_cardinality")
            .and_then(|v| v.as_str())
            .filter(|c| *c == "one" || *c == "many")
            .unwrap_or("many")
            .to_string();
        let rev_id = format!("COL-{}", rand_hex(6));
        let rev_cfg = reverse_relation_config(table_id, &rev_card, &id);
        // Forward config now carries the pair pointer.
        let mut fc = fwd_config.take().unwrap_or_else(|| json!({}));
        if let Some(o) = fc.as_object_mut() {
            o.entry("prop_type".to_string()).or_insert(json!("relation"));
            let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
            if let Some(ro) = rel.as_object_mut() {
                ro.insert("paired_column".into(), json!(rev_id));
            }
        }
        fwd_config = Some(fc);
        reverse = Some((rev_id, target.to_string(), rev_key, rev_label, rev_cfg));
    }

    let mut ops: Vec<Value> = Vec::new();
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    if let Some(l) = label.filter(|l| !l.is_empty()) {
        fields.insert("label".into(), json!(l));
    }
    fields.insert("field_type".into(), json!(ftype));
    if let Some(c) = &fwd_config {
        fields.insert("config".into(), c.clone());
    }
    ops.push(local_op_node(sync_root, &id, "column", "upsert", Value::Object(fields)));
    let reverse_out = if let Some((rev_id, rev_table, rev_key, rev_label, rev_cfg)) = reverse {
        let mut rf = serde_json::Map::new();
        rf.insert("table_id".into(), json!(rev_table));
        rf.insert("key".into(), json!(rev_key));
        rf.insert("label".into(), json!(rev_label));
        rf.insert("field_type".into(), json!("edge_ref"));
        rf.insert("config".into(), rev_cfg);
        ops.push(local_op_node(sync_root, &rev_id, "column", "upsert", Value::Object(rf)));
        Some((rev_id, rev_table, rev_key))
    } else {
        None
    };
    let new_id_cfg = fwd_config.as_ref().filter(|c| is_id_column_config(c)).cloned();
    write_and_ingest(sync_root, conn, ops)?;
    if let Some(cfg) = new_id_cfg {
        backfill_id_column(sync_root, conn, &table_id, &key, &cfg)?;
    }
    let reverse_json = match reverse_out {
        Some((rid, rt, rk)) => json!({"id": rid, "table_id": rt, "key": rk}),
        None => Value::Null,
    };
    Ok(json!({"id": id, "table_id": table_id, "key": key, "reverse": reverse_json}))
}

pub fn update_column(sync_root: &Path, conn: &mut Connection, column_id: &str, label: Option<&str>, field_type: Option<&str>, config: Option<&Value>, opts: &Value) -> Result<Value, String> {
    let Some((table_id, key, old_label, old_type, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_context_unlocked(conn, &table_id)?;
    if is_reserved_column_key(&key) {
        return Err(reserved_column_key_error(&key));
    }
    let new_label_eff = label.unwrap_or(&old_label);
    check_column_label(new_label_eff)?;
    let proposed_type = field_type.unwrap_or(&old_type);
    if crate::db::table_source_id(conn, &table_id).is_some() {
        let proposed_cfg: Option<Value> = match config {
            Some(c) if c.is_null() => None,
            Some(c) => Some(c.clone()),
            None => old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()),
        };
        validate_extension_column_spec(conn, proposed_type, proposed_cfg.as_ref(), opts)?;
    }
    check_column_namespace_conflicts(conn, &table_id, &key, new_label_eff, Some(column_id))?;
    if title_column_key(conn, &table_id).as_deref() == Some(key.as_str()) {
        if let Some(ft) = field_type {
            if ft != "scalar" {
                return Err("the title column must stay text".into());
            }
        }
    }
    let new_type = field_type.unwrap_or(&old_type);
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    if let Some(so) = sort_order { fields.insert("sort_order".into(), json!(so)); }
    let new_label = label.map(|s| s.to_string()).unwrap_or(old_label);
    fields.insert("label".into(), json!(new_label));
    fields.insert("field_type".into(), json!(new_type));
    let mut ops: Vec<Value> = Vec::new();
    let old_cfg_val: Value = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or(Value::Null);
    let old_pair = old_cfg_val.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string());

    let mut new_cfg_val: Option<Value> = None;
    if let Some(c) = config {
        if c.is_null() {
            fields.insert("config".into(), Value::Null);
        } else {
            // Type changed away from edge_ref: the relation block is dropped
            // (and the old partner unlinked below) so no stale pair survives.
            let mut cfg = c.clone();
            if new_type != "edge_ref" {
                if let Some(o) = cfg.as_object_mut() {
                    o.remove("relation");
                    if o.get("prop_type").and_then(|v| v.as_str()) == Some("relation") {
                        o.remove("prop_type");
                    }
                }
            }
            validate_prop_type(&cfg)?;
            validate_id_config(&cfg)?;
            validate_date_config(&cfg)?;
            validate_number_config(&cfg)?;
            crate::formula::validate_formula_config(&cfg)?;
            validate_relation_config(&cfg, &table_id, Some(column_id), conn)?;
            validate_rollup_config(&cfg, &table_id, conn)?;
            fields.insert("config".into(), cfg.clone());
            new_cfg_val = Some(cfg);
        }
    } else if let Some(oc) = old_config.clone() {
        if let Ok(v) = serde_json::from_str::<Value>(&oc) {
            fields.insert("config".into(), v.clone());
            new_cfg_val = Some(v);
        }
    }

    // Changing the target table while the old pairing is still in place is
    // rejected: the partner's back-pointer would point at a stale target.
    let old_target = old_cfg_val.pointer("/relation/target_table").and_then(|v| v.as_str()).unwrap_or("");
    let new_target = new_cfg_val
        .as_ref()
        .and_then(|c| c.pointer("/relation/target_table"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let new_pair = new_cfg_val
        .as_ref()
        .and_then(|c| c.pointer("/relation/paired_column"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    if let Some(op) = &old_pair {
        // Only a live partner can be re-targeted against; when the partner
        // (or its table) was deleted the old pair is already inert.
        let partner_alive = column_row(conn, op).is_some();
        if partner_alive && new_pair.as_deref() == Some(op.as_str()) && old_target != new_target {
            return Err("unpair the relation before changing its target database".into());
        }
    }
    if let Some(op) = &old_pair {
        if new_pair.as_deref() != Some(op.as_str()) {
            if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, op) {
                ensure_table_unlocked(conn, &p_table)?;
                let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
                if let Some(o) = pcfg.as_object_mut() {
                    if let Some(rel) = o.get_mut("relation").and_then(|r| r.as_object_mut()) {
                        rel.remove("paired_column");
                    }
                }
                let mut pf = serde_json::Map::new();
                pf.insert("table_id".into(), json!(p_table));
                pf.insert("key".into(), json!(p_key));
                pf.insert("label".into(), json!(p_label));
                pf.insert("field_type".into(), json!(p_type));
                if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
                pf.insert("config".into(), pcfg);
                ops.push(local_op_node(sync_root, op, "column", "upsert", Value::Object(pf)));
            }
        }
    }

    // Pair: when the new config names a partner, that partner gets its own
    // pair pointer + target back to this column's table.
    if let Some(pair) = &new_pair {
        if old_pair.as_deref() != Some(pair.as_str()) {
            if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, pair) {
                ensure_table_unlocked(conn, &p_table)?;
                let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
                if let Some(o) = pcfg.as_object_mut() {
                    o.entry("prop_type".to_string()).or_insert(json!("relation"));
                    let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
                    if let Some(ro) = rel.as_object_mut() {
                        ro.insert("paired_column".into(), json!(column_id));
                        ro.insert("target_table".into(), json!(table_id));
                        if !ro.contains_key("cardinality") {
                            ro.insert("cardinality".into(), json!("many"));
                        }
                    }
                }
                let mut pf = serde_json::Map::new();
                pf.insert("table_id".into(), json!(p_table));
                pf.insert("key".into(), json!(p_key));
                pf.insert("label".into(), json!(p_label));
                pf.insert("field_type".into(), json!(p_type));
                if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
                pf.insert("config".into(), pcfg);
                ops.push(local_op_node(sync_root, pair, "column", "upsert", Value::Object(pf)));
            }
        }
    }

    // Create a reverse column on an existing relation column (optionally
    // picking the target table from `config.relation.target_table`).
    let create_reverse = opts.get("create_reverse_column").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut reverse_json = Value::Null;
    if create_reverse && new_pair.is_none() && new_type == "edge_ref" {
        let cfg_ref = new_cfg_val.as_ref().ok_or("create_reverse_column requires a relation config")?;
        let target = cfg_ref
            .pointer("/relation/target_table")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or("create_reverse_column requires config.relation.target_table")?;
        if !table_exists_id(conn, target) {
            return Err(format!("relation target_table {target} not found"));
        }
        ensure_table_unlocked(conn, target)?;
        let source_name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        let rev_label = opts
            .get("reverse_label")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or(&source_name)
            .to_string();
        let rev_label = if is_reserved_column_label(&rev_label) {
            format!("{} (reverse)", rev_label.trim())
        } else {
            rev_label
        };
        let mut existing = table_column_keys(conn, target);
        if target == table_id && !existing.iter().any(|k| k == &key) {
            existing.push(key.clone());
        }
        let rev_key = opts
            .get("reverse_key")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|k| column_key_for(k, &existing))
            .unwrap_or_else(|| column_key_for(&rev_label, &existing));
        let rev_card = opts
            .get("reverse_cardinality")
            .and_then(|v| v.as_str())
            .filter(|c| *c == "one" || *c == "many")
            .unwrap_or("many")
            .to_string();
        let rev_id = format!("COL-{}", rand_hex(6));
        let rev_cfg = reverse_relation_config(&table_id, &rev_card, column_id);
        // Forward config gets the pair pointer before it is written.
        let mut fc = cfg_ref.clone();
        if let Some(o) = fc.as_object_mut() {
            o.entry("prop_type".to_string()).or_insert(json!("relation"));
            let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
            if let Some(ro) = rel.as_object_mut() {
                ro.insert("paired_column".into(), json!(rev_id));
            }
        }
        fields.insert("config".into(), fc);
        let mut rf = serde_json::Map::new();
        rf.insert("table_id".into(), json!(target));
        rf.insert("key".into(), json!(rev_key));
        rf.insert("label".into(), json!(rev_label));
        rf.insert("field_type".into(), json!("edge_ref"));
        rf.insert("config".into(), rev_cfg);
        ops.push(local_op_node(sync_root, &rev_id, "column", "upsert", Value::Object(rf)));
        reverse_json = json!({"id": rev_id, "table_id": target, "key": rev_key});
    }

    // Refresh row ref titles for rows of this table in case the label changed
    // nothing about keys; rollup recompute happens on ingest.
    let this_op = local_op_node(sync_root, column_id, "column", "upsert", Value::Object(fields));
    ops.insert(0, this_op);
    let old_is_id = is_id_column_config(&old_cfg_val);
    let new_id_cfg = new_cfg_val.as_ref().filter(|c| is_id_column_config(c)).cloned();
    write_and_ingest(sync_root, conn, ops)?;
    if let Some(cfg) = new_id_cfg {
        if !old_is_id {
            backfill_id_column(sync_root, conn, &table_id, &key, &cfg)?;
        }
    }
    Ok(json!({"id": column_id, "reverse": reverse_json}))
}

pub fn delete_column(sync_root: &Path, conn: &mut Connection, column_id: &str) -> Result<Value, String> {
    let Some((table_id, key, _label, ftype, old_config, _)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    if let Some(tid) = table_of_column(conn, column_id) {
        ensure_table_context_unlocked(conn, &tid)?;
    }
    // The title column belongs to the row page title and is locked: it may be
    // renamed but never deleted (ADR-0010).
    if title_column_key(conn, &table_id).as_deref() == Some(key.as_str()) {
        return Err("the title column cannot be deleted".into());
    }
    let mut pre_ops: Vec<Value> = Vec::new();
    if let Some(source_id) = crate::db::table_source_id(conn, &table_id) {
        let storage = column_storage_key(&table_id, true, &key);
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, &ftype, &mut pre_ops)?;
    }
    let mut ops: Vec<Value> = Vec::new();
    // A paired relation column unlinks its partner in the same segment (the
    // partner keeps its target_table; only the back-pointer goes).
    let old_cfg_val: Value = old_config.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or(Value::Null);
    if let Some(pair) = old_cfg_val.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
        if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, pair) {
            ensure_table_unlocked(conn, &p_table)?;
            let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
            if let Some(o) = pcfg.as_object_mut() {
                if let Some(rel) = o.get_mut("relation").and_then(|r| r.as_object_mut()) {
                    rel.remove("paired_column");
                }
            }
            let mut pf = serde_json::Map::new();
            pf.insert("table_id".into(), json!(p_table));
            pf.insert("key".into(), json!(p_key));
            pf.insert("label".into(), json!(p_label));
            pf.insert("field_type".into(), json!(p_type));
            if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
            pf.insert("config".into(), pcfg);
            ops.push(local_op_node(sync_root, pair, "column", "upsert", Value::Object(pf)));
        }
    }
    ops.insert(0, local_op_node(sync_root, column_id, "column", "del", json!({})));
    let mut all_ops = pre_ops;
    all_ops.extend(ops);
    write_and_ingest(sync_root, conn, all_ops)?;
    Ok(json!({"id": column_id, "deleted": true}))
}
