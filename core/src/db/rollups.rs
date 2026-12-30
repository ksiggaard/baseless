//! Search-dirty flags, formula/rollup invalidation and rollup aggregation.
use super::*;

/// Mark the materialized search index stale; the next search rebuilds lazily.
pub fn mark_search_dirty(conn: &Connection) {
    let _ = conn.execute(
        "INSERT INTO local_meta (key, value) VALUES ('search_dirty', '1') ON CONFLICT(key) DO UPDATE SET value = '1'",
        [],
    );
}

pub fn clear_search_dirty(conn: &Connection) {
    let _ = conn.execute("DELETE FROM local_meta WHERE key = 'search_dirty'", []);
}

pub fn search_is_dirty(conn: &Connection) -> bool {
    conn.query_row("SELECT value FROM local_meta WHERE key = 'search_dirty'", [], |r| r.get::<_, String>(0))
        .map(|v| v == "1")
        .unwrap_or(false)
}

/// Queue one search document (kind = "page" or "database") for incremental
/// reindexing before the next search.
pub fn mark_search_doc_dirty(conn: &Connection, kind: &str, entity_id: &str) {
    let _ = conn.execute(
        "INSERT OR IGNORE INTO search_dirty_docs (kind, entity_id) VALUES (?1, ?2)",
        params![kind, entity_id],
    );
}

/// Mark the search documents affected by a batch of log ops: page docs for
/// page entities, database docs for table/column/row entities, and row-page
/// docs nested under an affected database (their parent title/property text
/// may change too).
pub fn mark_search_docs_for_ops(conn: &Connection, ops: &[serde_json::Value]) {
    let mut pages: HashSet<String> = HashSet::new();
    let mut tables: HashSet<String> = HashSet::new();
    for op in ops {
        let et = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
        let id = op.get("entity_id").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_empty() { continue; }
        match et {
            "page" => { pages.insert(id.to_string()); }
            "table" => { tables.insert(id.to_string()); }
            "column" => {
                let tid = op.pointer("/fields/table_id").and_then(|v| v.as_str()).map(str::to_string)
                    .or_else(|| conn.query_row("SELECT table_id FROM columns WHERE id = ?1", params![id], |r| r.get::<_, String>(0)).ok());
                if let Some(t) = tid { tables.insert(t); }
            }
            "row" => {
                let tid = op.pointer("/fields/table_id").and_then(|v| v.as_str()).map(str::to_string)
                    .or_else(|| conn.query_row("SELECT table_id FROM rows WHERE id = ?1", params![id], |r| r.get::<_, String>(0)).ok());
                if let Some(t) = tid { tables.insert(t); }
            }
            _ => {}
        }
    }
    for t in tables {
        mark_search_doc_dirty(conn, "database", &t);
        let row_pages: Vec<String> = conn
            .prepare("SELECT entity_id FROM search_docs WHERE kind = 'page' AND parent_id = ?1")
            .and_then(|mut st| {
                let rows = st.query_map(params![t], |r| r.get::<_, String>(0))?;
                Ok(rows.filter_map(|r| r.ok()).collect())
            })
            .unwrap_or_default();
        for p in row_pages {
            mark_search_doc_dirty(conn, "page", &p);
        }
    }
    for p in pages {
        mark_search_doc_dirty(conn, "page", &p);
    }
}

pub fn has_formula_columns(conn: &Connection) -> rusqlite::Result<bool> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')",
        [],
        |r| r.get(0),
    )?;
    Ok(n > 0)
}

pub fn has_rollup_columns(conn: &Connection) -> rusqlite::Result<bool> {
    let c: i64 = conn.query_row("SELECT COUNT(*) FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'", [], |r| r.get(0))?;
    Ok(c > 0)
}

/// Recompute rollups for every table that defines at least one rollup column.
pub fn recompute_all_rollups(conn: &Connection) -> rusqlite::Result<()> {
    let mut tables: Vec<String> = {
        let mut stmt = conn.prepare("SELECT DISTINCT table_id FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    tables.sort();
    for tid in tables {
        recompute_rollups_for_table(conn, &tid)?;
    }
    Ok(())
}

/// Recompute every rollup column of `table_id` for the default overlay.
pub fn recompute_rollups_for_table(conn: &Connection, table_id: &str) -> rusqlite::Result<()> {
    // Rollup column definitions on this table.
    let cols: Vec<(String, Option<String>)> = {
        let mut stmt = conn.prepare("SELECT key, config_json FROM columns WHERE table_id = ?1 AND overlay = '' AND deleted = 0 AND config_json IS NOT NULL ORDER BY (sort_order IS NULL), sort_order, rowid")?;
        let rows = stmt.query_map(params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let rollups: Vec<(String, RollupSpec)> = cols
        .into_iter()
        .filter_map(|(key, cfg)| parse_rollup_spec(cfg.as_deref(), table_id, conn).map(|spec| (key, spec)))
        .collect();
    if rollups.is_empty() {
        return Ok(());
    }
    let row_ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND overlay = '' AND deleted = 0")?;
        let rows = stmt.query_map(params![table_id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let now = now_utc();
    // A forward rollup is inert when its relation column is no longer a live
    // edge_ref column on this table (the column was deleted or changed type).
    let live_relation = |relation: &str| -> bool {
        conn.query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id = ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, relation],
            |_| Ok(()),
        )
        .is_ok()
    };
    // A target field is live when the related table has a live column with
    // that key (scalar, set, edge_ref or rollup). `None` = no table scoping
    // known (legacy inbound) → read whatever exists.
    let target_field_live = |spec: &RollupSpec| -> bool {
        let Some(field) = spec.target_field.as_deref() else { return true };
        if field.is_empty() { return true; }
        conn.query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.key = ?1 AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0 LIMIT 1",
            params![field],
            |_| Ok(()),
        )
        .is_ok()
    };
    for row_id in &row_ids {
        // A rollup column on this row aggregates values of rows that point AT
        // this row through the relation field: live row_field_set members
        // whose `value` is this row id and whose `field_key` is the relation
        // key (any source table), mirrored by live edges (to_id = row_id,
        // relation = relation key). Both are derived from the same ops, so
        // either works; the set is consulted first, edges as the fallback.
        for (rollup_key, spec) in &rollups {
            if spec.direction == "forward" && !live_relation(&spec.relation) {
                let value = aggregate_rows(conn, &[], &RollupSpec { target_field: None, ..spec.clone() })?;
                conn.execute(
                    "INSERT INTO row_field_rollup (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                     ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                    params![row_id, rollup_key, value.map(|v| v.to_string()), now],
                )?;
                continue;
            }
            // forward: this row's own link members (row_field_set on the row,
            // edges fallback). inbound: rows pointing AT this row.
            let (member_sql, member_params): (&str, Vec<String>) = if spec.direction == "forward" {
                (
                    "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
                     AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
                    vec![row_id.clone(), spec.relation.clone()],
                )
            } else {
                (
                    "SELECT row_id FROM row_field_set WHERE overlay = '' AND field_key = ?2 AND value = ?1
                     AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY row_id",
                    vec![row_id.clone(), spec.relation.clone()],
                )
            };
            let mut members: Vec<String> = {
                let mut stmt = conn.prepare(member_sql)?;
                let rows = stmt.query_map(params![member_params[0], member_params[1]], |r| r.get::<_, String>(0))?;
                rows.filter_map(|r| r.ok()).collect()
            };
            if members.is_empty() {
                let (edge_sql, a, b) = if spec.direction == "forward" {
                    ("SELECT to_id FROM edges WHERE from_id = ?1 AND overlay = '' AND relation = ?2 AND deleted = 0 ORDER BY to_id", row_id.clone(), spec.relation.clone())
                } else {
                    ("SELECT from_id FROM edges WHERE to_id = ?1 AND overlay = '' AND relation = ?2 AND deleted = 0 ORDER BY from_id", row_id.clone(), spec.relation.clone())
                };
                let mut stmt = conn.prepare(edge_sql)?;
                let rows = stmt.query_map(params![a, b], |r| r.get::<_, String>(0))?;
                members = rows.filter_map(|r| r.ok()).collect();
            }
            // Resolve source rows (deleted rows are ignored).
            let target_ids: Vec<String> = members
                .into_iter()
                .filter(|id| {
                    conn.query_row("SELECT 1 FROM rows WHERE id = ?1 AND overlay = '' AND deleted = 0", params![id], |_| Ok(())).is_ok()
                })
                .collect();
            let value = if target_field_live(spec) {
                aggregate_rows(conn, &target_ids, &spec)?
            } else {
                aggregate_rows(conn, &[], &RollupSpec { target_field: None, ..spec.clone() })?
            };
            conn.execute(
                "INSERT INTO row_field_rollup (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                params![row_id, rollup_key, value.map(|v| v.to_string()), now],
            )?;
        }
    }
    Ok(())
}

pub(super) fn target_scalar(conn: &Connection, row_id: &str, key: &str) -> Option<serde_json::Value> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = '' AND field_key = ?2 AND deleted = 0",
            params![row_id, key],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    if let Some(t) = raw {
        return serde_json::from_str(&t).ok();
    }
    // Set-valued target fields contribute each live member (flattened).
    let mut stmt = conn
        .prepare(
            "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
             AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
        )
        .ok()?;
    let vals: Vec<serde_json::Value> = stmt
        .query_map(params![row_id, key], |r| r.get::<_, String>(0))
        .ok()?
        .filter_map(|r| r.ok())
        .map(serde_json::Value::String)
        .collect();
    if vals.is_empty() {
        // A rollup target field reads the computed rollup value.
        let raw: Option<String> = conn
            .query_row(
                "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                params![row_id, key],
                |r| r.get(0),
            )
            .ok()
            .flatten();
        raw.and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
    } else {
        Some(serde_json::Value::Array(vals))
    }
}

pub(super) fn num_json(f: f64) -> serde_json::Value {
    if f.fract() == 0.0 && f.is_finite() {
        serde_json::json!(f as i64)
    } else {
        serde_json::json!(f)
    }
}

pub(super) fn aggregate_rows(conn: &Connection, target_ids: &[String], spec: &RollupSpec) -> rusqlite::Result<Option<serde_json::Value>> {
    if spec.aggregate == "count" {
        return Ok(Some(serde_json::json!(target_ids.len())));
    }
    let key = spec.target_field.as_deref().unwrap_or("");
    let mut values: Vec<serde_json::Value> = Vec::new();
    for id in target_ids {
        if let Some(v) = target_scalar(conn, id, key) {
            match v {
                serde_json::Value::Array(items) => {
                    for item in items {
                        if !item.is_null() {
                            values.push(item);
                        }
                    }
                }
                serde_json::Value::Null => {}
                other => values.push(other),
            }
        }
    }
    let nums: Vec<f64> = values.iter().filter_map(|v| v.as_f64()).collect();
    let out: Option<serde_json::Value> = match spec.aggregate.as_str() {
        "sum" => {
            let s: f64 = nums.iter().sum();
            if nums.is_empty() {
                Some(serde_json::json!(0))
            } else if s.fract() == 0.0 && nums.iter().all(|n| n.fract() == 0.0) {
                Some(serde_json::json!(s as i64))
            } else {
                Some(serde_json::json!(s))
            }
        }
        "min" => {
            if !nums.is_empty() {
                let m = nums.iter().cloned().fold(f64::INFINITY, f64::min);
                Some(num_json(m))
            } else {
                values.iter().min_by(|a, b| a.to_string().cmp(&b.to_string())).cloned()
            }
        }
        "max" => {
            if !nums.is_empty() {
                let m = nums.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
                Some(num_json(m))
            } else {
                values.iter().max_by(|a, b| a.to_string().cmp(&b.to_string())).cloned()
            }
        }
        "avg" => {
            if nums.is_empty() {
                None
            } else {
                Some(num_json(nums.iter().sum::<f64>() / nums.len() as f64))
            }
        }
        "list" => {
            // Deterministic order independent of member-id hash order.
            values.sort_by(|a, b| {
                let ka = a.as_f64().unwrap_or(f64::INFINITY);
                let kb = b.as_f64().unwrap_or(f64::INFINITY);
                ka.partial_cmp(&kb).unwrap_or(std::cmp::Ordering::Equal).then_with(|| a.to_string().cmp(&b.to_string()))
            });
            Some(serde_json::Value::Array(values))
        }
        _ => None,
    };
    Ok(out)
}
