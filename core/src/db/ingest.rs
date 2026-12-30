//! Log segment ingest, dependent recomputation and quarantine.
use super::*;

pub struct IngestStats {
    pub applied: usize,
    pub skipped: usize,
    pub quarantined: usize,
}

/// Ingest every `*.ndjson` segment under `<sync_root>/log`, verifying each
/// segment's checksum, skipping already-applied ones, quarantining failures.
pub fn ingest_log(conn: &mut Connection, sync_root: &Path) -> rusqlite::Result<IngestStats> {
    let log_dir = sync_root.join("log");
    let mut files: Vec<_> = match fs::read_dir(&log_dir) {
        Ok(rd) => rd
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("ndjson"))
            .collect(),
        Err(_) => Vec::new(),
    };
    files.sort();

    // Filenames remembered as already applied let repeated ingests skip reading
    // every historical segment (large logs/many rows would otherwise re-read
    // the whole log directory on every mutation).
    let applied_files: std::collections::HashSet<String> = conn
        .prepare("SELECT path FROM applied_segment_files")
        .and_then(|mut st| {
            let rows = st.query_map([], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    let mut stats = IngestStats { applied: 0, skipped: 0, quarantined: 0 };
    for path in files {
        let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
        if applied_files.contains(&fname) {
            stats.skipped += 1;
            continue;
        }
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(_) => continue,
        };
        let text = String::from_utf8_lossy(&bytes);
        let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
        if lines.is_empty() {
            quarantine(conn, &path, None, "parse_or_apply_error:empty segment")?;
            stats.quarantined += 1;
            continue;
        }
        let header: serde_json::Value = match serde_json::from_str(lines[0]) {
            Ok(v) => v,
            Err(e) => {
                quarantine(conn, &path, None, &format!("parse_or_apply_error:{e}"))?;
                stats.quarantined += 1;
                continue;
            }
        };
        let segment_id = header.get("segment_id").and_then(|v| v.as_str()).unwrap_or("<unknown>").to_string();
        let origin_node = header.get("origin_node").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let created_at = header.get("created_at").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let body = lines[1..].join("\n");
        let actual = sha256_hex(body.as_bytes());
        let expected = header.get("sha256").and_then(|v| v.as_str()).unwrap_or("");
        if actual != expected {
            quarantine(conn, &path, Some(&segment_id), "checksum_mismatch")?;
            stats.quarantined += 1;
            continue;
        }
        // Dedupe by segment_id: identical sha -> already applied (skip);
        // same segment_id with a different body/sha -> conflicting copy
        // (quarantine, do not apply).
        let existing_sha: Option<String> = conn
            .query_row("SELECT sha256 FROM applied_segments WHERE segment_id = ?1", params![segment_id], |r| r.get(0))
            .ok();
        match existing_sha {
            Some(sha) if sha == actual => {
                let _ = conn.execute(
                    "INSERT OR REPLACE INTO applied_segment_files (path, segment_id) VALUES (?1, ?2)",
                    params![fname, segment_id],
                );
                stats.skipped += 1;
                continue;
            }
            Some(_) => {
                eprintln!("baseless-core: warning: segment_id {segment_id} already applied with a different sha256; quarantining {}", path.display());
                quarantine(conn, &path, Some(&segment_id), "segment_id_conflict:different sha256")?;
                stats.quarantined += 1;
                continue;
            }
            None => {}
        }

        // Parse all ops first so a malformed op quarantines the whole segment.
        let mut ops: Vec<serde_json::Value> = Vec::new();
        let mut parse_err = None;
        for line in &lines[1..] {
            match serde_json::from_str::<serde_json::Value>(line) {
                Ok(v) => ops.push(v),
                Err(e) => {
                    parse_err = Some(e.to_string());
                    break;
                }
            }
        }
        if let Some(e) = parse_err {
            quarantine(conn, &path, Some(&segment_id), &format!("parse_or_apply_error:{e}"))?;
            stats.quarantined += 1;
            continue;
        }

        let tx = conn.transaction()?;
        for op in &ops {
            apply_op(&tx, op)?;
            apply_row_fields(&tx, op)?;
        }
        // Recompute only the rollup/formula tables whose inputs actually
        // changed (column-definition ops still trigger a full pass).
        recompute_dependents_for_ops(&tx, &ops)?;
        tx.execute(
            "INSERT OR REPLACE INTO applied_segments (segment_id, origin_node, sha256, op_count, applied_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![segment_id, origin_node, actual, ops.len() as i64, now_utc()],
        )?;
        tx.execute(
            "INSERT OR REPLACE INTO applied_segment_files (path, segment_id) VALUES (?1, ?2)",
            params![fname, segment_id],
        )?;
        let _ = created_at;
        tx.commit()?;
        stats.applied += 1;
    }
    Ok(stats)
}

pub(super) fn add_changed_name(set: &mut HashSet<String>, raw: &str) {
    let key = raw.trim().to_lowercase();
    if !key.is_empty() {
        set.insert(key);
    }
}

pub(super) fn expr_mentions_any(expr: &str, names: &HashSet<String>) -> bool {
    let e = expr.to_lowercase();
    for name in names {
        if name.len() >= 2 {
            if e.contains(name) {
                return true;
            }
        } else if e.split(|c: char| !(c.is_alphanumeric() || c == '_')).any(|t| t == name) {
            return true;
        }
    }
    false
}

pub(super) fn collect_rollup_specs(conn: &Connection) -> HashMap<String, Vec<(String, String)>> {
    let mut out: HashMap<String, Vec<(String, String)>> = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT table_id, config_json FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (tid, cfg) in rows.flatten() {
                let Some(r) = cfg.as_deref().and_then(|c| serde_json::from_str::<serde_json::Value>(c).ok()).and_then(|v| v.get("rollup").cloned()) else { continue };
                if !r.is_object() { continue; }
                let relation = r.get("relation").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let target = r.get("target_field").and_then(|v| v.as_str()).unwrap_or("").to_string();
                out.entry(tid).or_default().push((relation, target));
            }
        }
    }
    out
}

pub(super) fn collect_formula_tables(conn: &Connection) -> HashMap<String, Vec<String>> {
    let mut out: HashMap<String, Vec<String>> = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT table_id, config_json FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (tid, cfg) in rows.flatten() {
                let Some(v) = cfg.as_deref().and_then(|c| serde_json::from_str::<serde_json::Value>(c).ok()) else { continue };
                let is_formula = v.get("prop_type").and_then(|p| p.as_str()) == Some("formula") || v.get("formula").map(|f| f.is_object()).unwrap_or(false);
                if !is_formula { continue; }
                if let Some(expr) = v.pointer("/formula/expr").and_then(|e| e.as_str()) {
                    if !expr.trim().is_empty() {
                        out.entry(tid).or_default().push(expr.to_string());
                    }
                }
            }
        }
    }
    out
}

pub(super) fn recompute_dependents_for_ops(conn: &Connection, ops: &[serde_json::Value]) -> rusqlite::Result<()> {
    let mut touched_tables: HashSet<String> = HashSet::new();
    let mut forced_tables: HashSet<String> = HashSet::new();
    let mut changed_names: HashSet<String> = HashSet::new();
    let mut wildcard = false;
    let mut had_row_op = false;
    for op in ops {
        let etype = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
        if etype == "column" {
            wildcard = true;
            continue;
        }
        if etype != "row" {
            continue;
        }
        had_row_op = true;
        let kind = op.get("op").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "del" {
            wildcard = true;
            continue;
        }
        let eid = op.get("entity_id").and_then(|v| v.as_str()).unwrap_or("");
        let tid = op
            .get("fields")
            .and_then(|f| f.get("table_id"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ''", params![eid], |r| r.get(0)).ok());
        if let Some(tid) = tid {
            touched_tables.insert(tid.clone());
            if op.get("fields").and_then(|f| f.get("table_id")).is_some() {
                // New-row upsert: the new row itself needs computed values.
                forced_tables.insert(tid);
            }
        }
        let mut keys: Vec<String> = Vec::new();
        if let Some(obj) = op.get("fields").and_then(|v| v.as_object()) {
            keys.extend(obj.keys().cloned());
        }
        if let Some(arr) = op.get("fields").and_then(|v| v.as_array()) {
            for v in arr {
                if let Some(s) = v.as_str() {
                    keys.push(s.to_string());
                }
            }
        }
        if let Some(f) = op.get("field").and_then(|v| v.as_str()) {
            keys.push(f.to_string());
        }
        for k in keys {
            if k == "table_id" || k == "page" {
                continue;
            }
            add_changed_name(&mut changed_names, &k);
            if let Some(rest) = k.strip_prefix("__ext__/") {
                if let Some((_, local)) = rest.split_once('/') {
                    add_changed_name(&mut changed_names, local);
                }
            }
        }
    }
    if !had_row_op && !wildcard {
        return Ok(());
    }
    // Resolve column labels too: formulas may reference the label rather than key.
    if !changed_names.is_empty() {
        let before: HashSet<String> = changed_names.clone();
        if let Ok(mut stmt) = conn.prepare("SELECT key, label FROM columns WHERE overlay = '' AND deleted = 0") {
            if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                for (key, label) in rows.flatten() {
                    if before.contains(&key.to_lowercase()) {
                        if let Some(l) = label {
                            add_changed_name(&mut changed_names, &l);
                        }
                    }
                }
            }
        }
    }
    let rollups = collect_rollup_specs(conn);
    let formulas = collect_formula_tables(conn);
    if rollups.is_empty() && formulas.is_empty() {
        return Ok(());
    }
    let has_name = |name: &str| !name.is_empty() && changed_names.contains(&name.to_lowercase());
    let mut rollup_affected: HashSet<String> = HashSet::new();
    for (tid, specs) in &rollups {
        if wildcard {
            rollup_affected.insert(tid.clone());
            continue;
        }
        let forced_here = forced_tables.contains(tid) && touched_tables.contains(tid);
        for (relation, target) in specs {
            if has_name(relation) || has_name(target) || forced_here {
                rollup_affected.insert(tid.clone());
                break;
            }
        }
    }
    for tid in &rollup_affected {
        recompute_rollups_for_table(conn, tid)?;
    }
    let mut formula_affected: HashSet<String> = HashSet::new();
    if wildcard {
        for tid in formulas.keys() {
            formula_affected.insert(tid.clone());
        }
    } else {
        for tid in &rollup_affected {
            if formulas.contains_key(tid) {
                formula_affected.insert(tid.clone());
            }
        }
        for tid in &forced_tables {
            if formulas.contains_key(tid) {
                formula_affected.insert(tid.clone());
            }
        }
        if !changed_names.is_empty() {
            for (tid, exprs) in &formulas {
                if exprs.iter().any(|expr| expr_mentions_any(expr, &changed_names)) {
                    formula_affected.insert(tid.clone());
                }
            }
        }
    }
    if !formula_affected.is_empty() {
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);
        let mut tids: Vec<String> = formula_affected.into_iter().collect();
        tids.sort();
        for tid in tids {
            crate::formula::recompute_formulas_for_table(conn, &tid, now_ms)?;
        }
    }
    Ok(())
}

pub(super) fn quarantine(conn: &Connection, path: &Path, segment_id: Option<&str>, reason: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO quarantine (path, segment_id, reason, first_seen_at) VALUES (?1, ?2, ?3, ?4)",
        params![path.to_string_lossy().to_string(), segment_id, reason, now_utc()],
    )?;
    Ok(())
}

pub(super) fn gt(a: &str, an: &str, b: &str, bn: &str) -> bool {
    if a != b { a > b } else { an > bn }
}

pub(super) fn s(v: &serde_json::Value, key: &str) -> String {
    v.get(key).and_then(|x| x.as_str()).unwrap_or("").to_string()
}
