//! Database-backed formula evaluation, variables and recomputation.
use super::*;

/// Evaluate a formula source string for a row in the DB context.
pub fn eval_source(src: &str, ctx: &dyn Ctx, row: Option<RowRef>) -> Result<Val, String> {
    let expr = parse(src)?;
    eval(&expr, ctx, row)
}

// ---- DB-backed context -------------------------------------------------------

impl<'a> Ctx for DbCtx<'a> {
    fn now_ms(&self) -> f64 {
        self.now
    }

    fn prop(&self, row: &Option<RowRef>, name: &str) -> Option<Val> {
        let row = row.as_ref()?;
        let cache_key = format!("{}:{}", row.id, name.to_ascii_lowercase());
        if let Some(hit) = self.cache.borrow().get(&cache_key) {
            return hit.clone();
        }
        let val = self.lookup_prop(row, name);
        self.cache.borrow_mut().insert(cache_key, val.clone());
        val
    }
}

impl<'a> DbCtx<'a> {
    fn lookup_prop(&self, row: &RowRef, name: &str) -> Option<Val> {
        // Find the column on the row's table by key, label (case-insensitive).
        let cols: Vec<(String, String, String, String, Option<String>)> = self
            .conn
            .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
            .ok()?
            .query_map(params![row.table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
            .ok()?
            .filter_map(|r| r.ok())
            .collect();
        let lower = name.to_ascii_lowercase();
        let found = cols
            .iter()
            .find(|(_, key, _, _, _)| key.eq_ignore_ascii_case(&lower))
            .or_else(|| cols.iter().find(|(_, _, label, _, _)| label.to_ascii_lowercase() == lower)
                .or_else(|| cols.iter().find(|(_, _, label, _, _)| label.eq_ignore_ascii_case(name))));
        let (col_key, ftype, cfg_json) = match found {
            Some((_, k, _, ft, cfg)) => (k.clone(), ft.clone(), cfg.clone()),
            None => {
                // `title`/`name` fallback: the row's title
                if lower == "title" || lower == "name" {
                    return Some(Val::Text(row.title.clone()));
                }
                return None;
            }
        };
        let cfg: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        let prop_type = cfg.as_ref().and_then(|c| c.get("prop_type").and_then(|p| p.as_str())).unwrap_or("");
        // Scalar value
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = '' AND field_key = ?2 AND deleted = 0",
                params![row.id, col_key],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten();
        if let Some(t) = raw {
            if let Ok(v) = serde_json::from_str::<Value>(&t) {
                if prop_type == "date" || ftype == "date" {
                    if let Some(s) = v.as_str() {
                        if let Some(ms) = parse_date(s) {
                            return Some(Val::Date(ms));
                        }
                    }
                }
                return Some(json_to_val(&v, &col_key, &row.table_id, "", self.conn));
            }
        }
        // Set members
        let mut stmt = self
            .conn
            .prepare(
                "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
                 AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
            )
            .ok()?;
        let members: Vec<String> = stmt
            .query_map(params![row.id, col_key], |r| r.get::<_, String>(0))
            .ok()?
            .filter_map(|r| r.ok())
            .collect();
        if !members.is_empty() {
            if ftype == "edge_ref" || prop_type == "relation" {
                let items: Vec<Val> = members
                    .iter()
                    .map(|m| self.row_ref(m, &col_key, &row.table_id))
                    .collect();
                return Some(Val::List(items));
            }
            return Some(Val::List(members.into_iter().map(Val::Text).collect()));
        }
        // Rollup/formula computed value
        if ftype == "rollup" || ftype == "formula" || prop_type == "formula" {
            let table = if ftype == "formula" || prop_type == "formula" { "row_field_formula" } else { "row_field_rollup" };
            let sql = format!("SELECT value_json FROM {} WHERE row_id = ?1 AND overlay = '' AND field_key = ?2", table);
            if let Ok(Some(t)) = self.conn.query_row(&sql, params![row.id, col_key], |r| r.get::<_, Option<String>>(0)) {
                if let Ok(v) = serde_json::from_str::<Value>(&t) {
                    return Some(json_to_val(&v, &col_key, &row.table_id, "", self.conn));
                }
            }
        }
        // default empties
        if prop_type == "checkbox" {
            return Some(Val::Bool(false));
        }
        Some(Val::Null)
    }

    fn row_ref(&self, id: &str, _from_col: &str, _from_table: &str) -> Val {
        // Resolve the target row's table + title.
        let info: Option<(String, String)> = self
            .conn
            .query_row(
                "SELECT table_id, COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' AND active = 1 LIMIT 1",
                params![id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .ok();
        match info {
            Some((tid, title)) => Val::Row(RowRef { id: id.to_string(), table_id: tid, title }),
            None => Val::Null,
        }
    }
}

pub(super) fn json_to_val(v: &Value, col_key: &str, table_id: &str, _title: &str, conn: &Connection) -> Val {
    match v {
        Value::Null => Val::Null,
        Value::Bool(b) => Val::Bool(*b),
        Value::Number(n) => Val::Num(n.as_f64().unwrap_or(0.0)),
        Value::String(s) => Val::Text(s.clone()),
        Value::Object(o) if o.get("$row").is_some() => {
            // Structured formula relation ref: restore the row identity so
            // formulas can traverse a formula that returned a relation.
            let r = o.get("$row").and_then(|x| x.as_object());
            let id = r.and_then(|x| x.get("id")).and_then(|x| x.as_str()).unwrap_or("").to_string();
            if id.is_empty() {
                Val::Null
            } else {
                let table_id = r.and_then(|x| x.get("table_id")).and_then(|x| x.as_str()).unwrap_or("").to_string();
                let title = r.and_then(|x| x.get("title")).and_then(|x| x.as_str()).unwrap_or(&id).to_string();
                Val::Row(RowRef { id, table_id, title })
            }
        }
        Value::Array(items) => {
            let ftype: String = conn
                .query_row(
                    "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' LIMIT 1",
                    params![table_id, col_key],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            if ftype == "edge_ref" {
                Val::List(
                    items
                        .iter()
                        .filter_map(|x| x.as_str())
                        .map(|id| {
                            let info: Option<(String, String)> = conn
                                .query_row(
                                    "SELECT table_id, COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' AND active = 1 LIMIT 1",
                                    params![id],
                                    |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
                                )
                                .ok();
                            match info {
                                Some((tid, title)) => Val::Row(RowRef { id: id.to_string(), table_id: tid, title }),
                                None => Val::Null,
                            }
                        })
                        .collect(),
                )
            } else {
                Val::List(items.iter().map(|x| json_to_val(x, col_key, table_id, "", conn)).collect())
            }
        }
        other => Val::Text(other.to_string()),
    }
}

/// Convert a JSON temporary variable value into a formula `Val`.
pub fn var_from_json(v: &Value) -> Val {
    match v {
        Value::Null => Val::Null,
        Value::Bool(b) => Val::Bool(*b),
        Value::Number(n) => Val::Num(n.as_f64().unwrap_or(0.0)),
        Value::String(s) => Val::Text(s.clone()),
        Value::Array(items) => Val::List(items.iter().map(var_from_json).collect()),
        Value::Object(o) => {
            if let Some(r) = o.get("$row").and_then(|x| x.as_object()) {
                let id = r.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let table_id = r.get("table_id").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let title = r.get("title").and_then(|x| x.as_str()).unwrap_or(&id).to_string();
                return Val::Row(RowRef { id, table_id, title });
            }
            Val::Text(v.to_string())
        }
    }
}

/// Convert a JSON object of temporary variables into formula values.
pub fn vars_from_json(raw: &Value) -> HashMap<String, Val> {
    let mut out = HashMap::new();
    if let Some(o) = raw.as_object() {
        for (k, v) in o {
            if !k.trim().is_empty() {
                out.insert(k.trim().to_string(), var_from_json(v));
            }
        }
    }
    out
}

/// Evaluate a formula source string with temporary variables in scope.
pub fn eval_source_with_vars(src: &str, ctx: &dyn Ctx, row: Option<RowRef>, vars: &HashMap<String, Val>) -> Result<Val, String> {
    let expr = parse(src)?;
    let mut env = EvalEnv { ctx, current_row: row, vars: vars.clone() };
    eval_expr(&expr, &mut env)
}

/// Evaluate a formula expression for a row in a table (DB context).
pub fn eval_for_row(conn: &Connection, table_id: &str, row_id: &str, src: &str, now_ms: f64) -> Result<Val, String> {
    eval_for_row_with_vars(conn, table_id, row_id, src, now_ms, &HashMap::new())
}

/// Evaluate a formula expression for a row with temporary variables.
pub fn eval_for_row_with_vars(conn: &Connection, table_id: &str, row_id: &str, src: &str, now_ms: f64, vars: &HashMap<String, Val>) -> Result<Val, String> {
    let title: String = conn
        .query_row(
            "SELECT COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' LIMIT 1",
            params![row_id],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| row_id.to_string());
    let ctx = DbCtx { conn, now: now_ms, cache: std::cell::RefCell::new(HashMap::new()) };
    if vars.is_empty() {
        eval_source(src, &ctx, Some(RowRef { id: row_id.to_string(), table_id: table_id.to_string(), title }))
    } else {
        eval_source_with_vars(src, &ctx, Some(RowRef { id: row_id.to_string(), table_id: table_id.to_string(), title }), vars)
    }
}

/// Recompute all formula columns for rows of every table that has one.
/// Stores JSON values in `row_field_formula` (errors store null).
pub fn recompute_all_formulas(conn: &Connection) -> rusqlite::Result<()> {
    let mut tables: Vec<String> = {
        let mut stmt = conn.prepare("SELECT DISTINCT table_id FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    tables.sort();
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as f64).unwrap_or(0.0);
    for tid in tables {
        recompute_formulas_for_table(conn, &tid, now)?;
    }
    Ok(())
}

pub fn recompute_formulas_for_table(conn: &Connection, table_id: &str, now_ms: f64) -> rusqlite::Result<()> {
    let cols: Vec<(String, String, Option<String>)> = {
        let mut stmt = conn.prepare("SELECT key, field_type, config_json FROM columns WHERE table_id = ?1 AND overlay = '' AND deleted = 0 AND config_json IS NOT NULL ORDER BY (sort_order IS NULL), sort_order, rowid")?;
        let rows = stmt.query_map(params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?)))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let formulas: Vec<(String, String)> = cols
        .into_iter()
        .filter_map(|(key, ftype, cfg)| {
            let v: Value = cfg.as_deref().and_then(|c| serde_json::from_str(c).ok())?;
            let is_formula = ftype == "formula" || v.get("prop_type").and_then(|p| p.as_str()) == Some("formula") || v.get("formula").map(|f| f.is_object()).unwrap_or(false);
            if !is_formula {
                return None;
            }
            let expr = v.pointer("/formula/expr").and_then(|e| e.as_str())?.to_string();
            if expr.trim().is_empty() {
                return None;
            }
            Some((key, expr))
        })
        .collect();
    if formulas.is_empty() {
        return Ok(());
    }
    let row_ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND overlay = '' AND deleted = 0")?;
        let rows = stmt.query_map(params![table_id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let now_str = crate::db::now_utc();
    for row_id in &row_ids {
        for (key, expr) in &formulas {
            let value = match eval_for_row(conn, table_id, row_id, expr, now_ms) {
                Ok(v) => v.to_json(),
                Err(_) => Value::Null,
            };
            conn.execute(
                "INSERT INTO row_field_formula (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                params![row_id, key, value.to_string(), now_str],
            )?;
        }
    }
    Ok(())
}

/// Validate a column's `formula` config block (if any): `{ formula: { expr } }`.
pub fn validate_formula_config(cfg: &Value) -> Result<(), String> {
    let Some(f) = cfg.get("formula") else { return Ok(()) };
    if f.is_null() {
        return Ok(());
    }
    let Some(o) = f.as_object() else {
        return Err("formula config must be an object".into());
    };
    let expr = o.get("expr").and_then(|e| e.as_str()).unwrap_or("");
    if expr.trim().is_empty() {
        return Err("formula expr is required".into());
    }
    parse(expr).map_err(|e| format!("invalid formula: {e}"))?;
    Ok(())
}
