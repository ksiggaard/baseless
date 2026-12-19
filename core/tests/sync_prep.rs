//! Phase 4 Track A: per-install node identity, segment chaining
//! (`prev_segment_ids` + heads.json), segment_id-keyed applied_segments, and
//! explicit compaction.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{r}");
    r["result"].clone()
}

fn segments(root: &std::path::Path) -> Vec<Value> {
    let mut files: Vec<_> = fs::read_dir(root.join("log")).unwrap().filter_map(|e| e.ok()).map(|e| e.path()).collect();
    files.sort();
    files
        .iter()
        .filter_map(|p| {
            let text = fs::read_to_string(p).ok()?;
            let line = text.lines().find(|l| !l.trim().is_empty())?;
            serde_json::from_str::<Value>(line).ok()
        })
        .collect()
}

fn segment_file_names(root: &std::path::Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(root.join("log")).unwrap().filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().to_string()).collect();
    names.sort();
    names
}

#[test]
fn first_call_creates_node_json_and_reuses_the_node_id() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "create", json!({"kind": "database", "title": "One"}));
    let p = root.join(".baseless/node.json");
    assert!(p.exists(), "node.json must be created on first write");
    let node: Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
    let node_id = node["node_id"].as_str().unwrap();
    assert_eq!(node_id.len(), 32, "16 random bytes hex: {node_id}");
    assert!(node_id.chars().all(|c| c.is_ascii_hexdigit()), "{node_id}");
    assert!(node["created_at"].as_str().unwrap().ends_with('Z'), "{node}");

    ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Two"}));
    let node2: Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
    assert_eq!(node2["node_id"], node_id, "node_id must be stable across calls");
}

#[test]
fn segments_never_use_local_as_origin_node_node_id_or_filename() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "create", json!({"kind": "database", "title": "One"}));
    ok(&mut conn, &root, "ingest", json!({}));
    let node: Value = serde_json::from_str(&fs::read_to_string(root.join(".baseless/node.json")).unwrap()).unwrap();
    let node_id = node["node_id"].as_str().unwrap();

    let segs = segments(&root);
    assert_eq!(segs.len(), 1);
    assert_eq!(segs[0]["origin_node"], node_id);
    for name in segment_file_names(&root) {
        assert!(!name.contains("-local-"), "filename must not contain 'local': {name}");
        assert!(name.contains(node_id), "filename carries node_id: {name}");
    }
    // Ops inside the segment use the node id too.
    let files: Vec<_> = fs::read_dir(root.join("log")).unwrap().filter_map(|e| e.ok()).map(|e| e.path()).collect();
    for f in files {
        let text = fs::read_to_string(&f).unwrap();
        for line in text.lines().skip(1) {
            let op: Value = serde_json::from_str(line).unwrap();
            assert_eq!(op["node_id"], node_id, "{line}");
        }
    }
    // Mutation commands (set_cell etc.) also stamp the node id.
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Two"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "title"}));
    let rid = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "X"}));
    let files: Vec<_> = fs::read_dir(root.join("log")).unwrap().filter_map(|e| e.ok()).map(|e| e.path()).collect();
    for f in files {
        let text = fs::read_to_string(&f).unwrap();
        for line in text.lines().skip(1) {
            let op: Value = serde_json::from_str(line).unwrap();
            assert_eq!(op["node_id"], node_id, "{line}");
        }
    }
}

#[test]
fn consecutive_writes_chain_prev_segment_ids_and_heads_json() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let t1 = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "One"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let seg1 = segments(&root)[0].clone();
    let id1 = seg1["segment_id"].as_str().unwrap().to_string();
    assert_eq!(seg1["prev_segment_ids"], json!([]), "first segment has no predecessor");

    ok(&mut conn, &root, "add_column", json!({"tableId": t1, "key": "title"}));
    let segs = segments(&root);
    assert_eq!(segs.len(), 2);
    // Newest segment is the one with a predecessor.
    let seg2 = segs.iter().find(|s| s["segment_id"] != id1.as_str()).unwrap();
    let id2 = seg2["segment_id"].as_str().unwrap();
    assert_eq!(seg2["prev_segment_ids"], json!([id1]), "{seg2}");

    let heads: Value = serde_json::from_str(&fs::read_to_string(root.join(".baseless/heads.json")).unwrap()).unwrap();
    let node: Value = serde_json::from_str(&fs::read_to_string(root.join(".baseless/node.json")).unwrap()).unwrap();
    let node_id = node["node_id"].as_str().unwrap();
    assert_eq!(heads[node_id], id2, "{heads}");

    // A third write chains to the second.
    ok(&mut conn, &root, "add_row", json!({"tableId": t1}));
    let segs = segments(&root);
    let seg3 = segs.iter().find(|s| s["segment_id"] != id1.as_str() && s["segment_id"] != id2).unwrap();
    assert_eq!(seg3["prev_segment_ids"], json!([id2]), "{seg3}");
}

#[test]
fn ingest_skips_identical_segment_id_and_sha() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    write_segment(&root, "seg-1", "nodeA", &[op("o1", 1, "TBL-1", "table", "upsert", json!({"fields": {"name": "A"}}))]);
    let a = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(a["applied"], 1, "{a}");
    // Same file ingested again (fresh index) skips.
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    let b = ok(&mut fresh, &root, "ingest", json!({}));
    assert_eq!(b["applied"], 1);
    // Re-ingest on the original connection: already applied → skipped.
    let c = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(c["applied"], 0);
    assert_eq!(c["skipped"], 1, "{c}");
    assert_eq!(c["quarantined"], 0, "{c}");
}

#[test]
fn ingest_quarantines_same_segment_id_with_different_sha() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    write_segment(&root, "seg-1", "nodeA", &[op("o1", 1, "TBL-1", "table", "upsert", json!({"fields": {"name": "A"}}))]);
    let a = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(a["applied"], 1, "{a}");

    // A different file reusing segment_id `seg-1` with a different body.
    write_segment_named(&root, "seg-1-dup", "seg-1", "nodeA", &[op("o2", 2, "TBL-2", "table", "upsert", json!({"fields": {"name": "B"}}))]);
    let b = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(b["applied"], 0, "{b}");
    assert_eq!(b["quarantined"], 1, "{b}");
    let q = ok(&mut conn, &root, "query", json!({"sql": "SELECT segment_id, reason FROM quarantine"}));
    assert_eq!(q["rows"].as_array().unwrap().len(), 1, "{q}");
    assert_eq!(q["rows"][0]["segment_id"], "seg-1");
    assert!(q["rows"][0]["reason"].as_str().unwrap().contains("segment_id"), "{q}");
    // The conflicting segment was not applied.
    let t = ok(&mut conn, &root, "query", json!({"sql": "SELECT COUNT(*) AS c FROM tables WHERE id = 'TBL-2'"}));
    assert_eq!(t["rows"][0]["c"], 0, "{t}");
}

#[test]
fn applied_segments_is_keyed_by_segment_id() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let cols: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('applied_segments')").unwrap();
        let it = stmt.query_map([], |r| r.get::<_, String>(0)).unwrap();
        it.filter_map(|r| r.ok()).collect()
    };
    assert!(cols.contains(&"segment_id".to_string()), "{cols:?}");
    assert!(cols.contains(&"sha256".to_string()), "{cols:?}");
    assert!(cols.contains(&"origin_node".to_string()), "{cols:?}");
    assert!(cols.contains(&"op_count".to_string()), "{cols:?}");
    assert!(cols.contains(&"applied_at".to_string()), "{cols:?}");
    // segment_id is the primary key.
    let pk: Vec<String> = {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('applied_segments') WHERE pk = 1").unwrap();
        let it = stmt.query_map([], |r| r.get::<_, String>(0)).unwrap();
        it.filter_map(|r| r.ok()).collect()
    };
    assert_eq!(pk, vec!["segment_id".to_string()], "{pk:?}");
    // A fresh index ingests and records op_count.
    write_segment(&root, "seg-x", "n", &[
        op("o1", 1, "TBL-1", "table", "upsert", json!({"fields": {"name": "A"}})),
        op("o2", 2, "TBL-1", "table", "upsert", json!({"fields": {"name": "A2"}})),
    ]);
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "query", json!({"sql": "SELECT segment_id, origin_node, op_count FROM applied_segments WHERE segment_id = 'seg-x'"}));
    assert_eq!(r["rows"][0]["origin_node"], "n");
    assert_eq!(r["rows"][0]["op_count"], 2, "{r}");
}

// ---- compaction ----

fn op(id: &str, n: u32, entity: &str, etype: &str, kind: &str, rest: Value) -> Value {
    let mut m = rest.as_object().cloned().unwrap_or_default();
    m.insert("op_id".into(), id.into());
    m.insert("hlc".into(), format!("2026-12-17T20:00:{:03}.000Z-0001-nodeA", n).into());
    m.insert("node_id".into(), "nodeA".into());
    m.insert("entity_id".into(), entity.into());
    m.insert("entity_type".into(), etype.into());
    m.insert("op".into(), kind.into());
    Value::Object(m)
}

fn write_segment_named(root: &std::path::Path, file_stem: &str, segment_id: &str, node: &str, ops: &[Value]) {
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({
        "segment_id": segment_id, "origin_node": node, "created_at": "2026-12-17T20:00:00Z",
        "prev_segment_ids": [], "sha256": sha256_hex(&body),
    });
    fs::write(root.join("log").join(format!("{file_stem}.ndjson")), format!("{}\n{}", header, body)).unwrap();
}

fn write_segment(root: &std::path::Path, segment_id: &str, node: &str, ops: &[Value]) {
    write_segment_named(root, segment_id, segment_id, node, ops);
}

fn snapshot_state(conn: &rusqlite::Connection) -> Value {
    let mut out = serde_json::Map::new();
    for table in ["tables", "columns", "rows", "edges", "refs", "row_field_rollup"] {
        let mut stmt = conn.prepare(&format!("SELECT * FROM {table} ORDER BY 1, 2, 3")).unwrap();
        let cols: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
        let rows: Vec<Value> = stmt
            .query_map([], |r| {
                let mut o = serde_json::Map::new();
                for (i, c) in cols.iter().enumerate() {
                    let v: rusqlite::types::Value = r.get(i)?;
                    o.insert(c.clone(), match v {
                        rusqlite::types::Value::Null => Value::Null,
                        rusqlite::types::Value::Integer(n) => json!(n),
                        rusqlite::types::Value::Real(f) => json!(f),
                        rusqlite::types::Value::Text(t) => json!(t),
                        rusqlite::types::Value::Blob(_) => json!("<blob>"),
                    });
                }
                Ok(Value::Object(o))
            })
            .unwrap()
            .filter_map(|r| r.ok())
            .collect();
        out.insert(table.to_string(), Value::Array(rows));
    }
    Value::Object(out)
}

fn with_node(v: Value, node: &str) -> Value {
    Value::String(v.as_str().unwrap().replace("nodeA", node))
}

fn seed_many_segments(root: &std::path::Path, node: &str, count: u32) {
    // A schema segment written with an HLC before all row segments (compaction
    // re-sorts ops by HLC, so replay order matches).
    let schema = [
        Value::Object({
            let mut m = op("s1", 1, "TBL-Z", "table", "upsert", json!({"fields": {"name": "Projects"}})).as_object().unwrap().clone();
            m.insert("hlc".into(), with_node(json!("2026-12-17T19:59:01.000Z-0001-nodeA"), node));
            m
        }),
        Value::Object({
            let mut m = op("s2", 2, "COL-Z1", "column", "upsert", json!({"fields": {"table_id": "TBL-Z", "key": "title", "label": "Title", "field_type": "scalar"}})).as_object().unwrap().clone();
            m.insert("hlc".into(), with_node(json!("2026-12-17T19:59:02.000Z-0001-nodeA"), node));
            m
        }),
        Value::Object({
            let mut m = op("s3", 3, "COL-Z2", "column", "upsert", json!({"fields": {"table_id": "TBL-Z", "key": "points", "label": "Points", "field_type": "scalar"}})).as_object().unwrap().clone();
            m.insert("hlc".into(), with_node(json!("2026-12-17T19:59:03.000Z-0001-nodeA"), node));
            m
        }),
        Value::Object({
            let mut m = op("s4", 4, "COL-Z3", "column", "upsert", json!({"fields": {"table_id": "TBL-Z", "key": "total", "label": "Total", "field_type": "scalar", "config": {"rollup": {"relation": "project", "aggregate": "sum", "target_field": "points"}}}})).as_object().unwrap().clone();
            m.insert("hlc".into(), with_node(json!("2026-12-17T19:59:04.000Z-0001-nodeA"), node));
            m
        }),
        Value::Object({
            let mut m = op("s5", 5, "COL-Z4", "column", "upsert", json!({"fields": {"table_id": "TBL-Z", "key": "project", "label": "Project", "field_type": "edge_ref"}})).as_object().unwrap().clone();
            m.insert("hlc".into(), with_node(json!("2026-12-17T19:59:05.000Z-0001-nodeA"), node));
            m
        }),
    ];
    write_segment_named(root, "00-schema", &format!("schema-{node}"), node, &schema);
    for i in 0..count {
        let row = format!("ROW-P{i}");
        let hid = format!("ROW-{}", (i / 2) + 1);
        let mk = |id: &str, n: u32, entity: &str, etype: &str, kind: &str, rest: Value| -> Value {
            let mut m = op(id, n, entity, etype, kind, rest).as_object().unwrap().clone();
            m.insert("node_id".into(), json!(node));
            Value::Object(m)
        };
        write_segment(root, &format!("{node}-seg-{i:03}"), node, &[
            mk(&format!("a-{i}"), 100 + i * 3, &hid, "row", "upsert", json!({"fields": {"table_id": "TBL-Z", "title": format!("H{i}"), "points": 10}})),
            mk(&format!("b-{i}"), 101 + i * 3, &row, "row", "upsert", json!({"fields": {"table_id": "TBL-Z", "title": format!("T{i}"), "points": (i % 7) + 1}})),
            mk(&format!("c-{i}"), 102 + i * 3, &row, "row", "add_element", json!({"field": "project", "element": hid})),
        ]);
    }
}

#[test]
fn compact_reduces_segments_per_node_and_preserves_replay() {
    let root = tmp_root();
    // A quarantine file that must survive compaction untouched.
    fs::write(root.join("log/broken.ndjson"), "{\"segment_id\":\"broken\"\n{not json").unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));

    seed_many_segments(&root, "nodeA", 12);
    // Another node with only 2 segments (below the threshold).
    write_segment(&root, "b-1", "nodeB", &[op("b1", 1, "TBL-B", "table", "upsert", json!({"fields": {"name": "B"}}))]);
    write_segment(&root, "b-2", "nodeB", &[op("b2", 2, "TBL-B", "table", "upsert", json!({"fields": {"name": "B2"}}))]);
    ok(&mut conn, &root, "ingest", json!({}));

    let before = snapshot_state(&conn);
    assert!(before["row_field_rollup"].as_array().unwrap().len() > 0, "seed produces rollup values");

    let seg_count_before = segment_file_names(&root).len();
    let r = ok(&mut conn, &root, "compact", json!({"min_segments": 5}));
    let compacted: Vec<&str> = r["compacted_nodes"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
    assert_eq!(compacted, vec!["nodeA"], "{r}");
    assert!(r["removed_files"].as_u64().unwrap() >= 12, "{r}");
    assert!(r["created_files"].as_u64().unwrap() >= 1, "{r}");

    // nodeA's segments collapsed; nodeB's two were untouched.
    let names = segment_file_names(&root);
    assert!(names.len() < seg_count_before, "{names:?}");
    let segs = segments(&root);
    let node_a_segs: Vec<&Value> = segs.iter().filter(|s| s["origin_node"] == "nodeA").collect();
    assert_eq!(node_a_segs.len(), 1, "{node_a_segs:?}");
    let cmp = node_a_segs[0];
    assert!(cmp["segment_id"].as_str().unwrap().starts_with("CMP-"), "{cmp}");
    let node_b_segs: Vec<&Value> = segs.iter().filter(|s| s["origin_node"] == "nodeB").collect();
    assert_eq!(node_b_segs.len(), 2, "nodeB below threshold untouched");
    // Quarantined file untouched, broken segment still quarantined on next ingest.
    assert_eq!(fs::read_to_string(root.join("log/broken.ndjson")).unwrap(), "{\"segment_id\":\"broken\"\n{not json");
    let again = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(again["quarantined"], 1, "{again}");
    assert_eq!(again["applied"], 0, "compacted op log is fully represented in applied_segments: {again}");

    // State is unchanged on the live index.
    assert_eq!(snapshot_state(&conn), before);

    // Fresh replay of the compacted log yields identical state.
    let fresh_path = root.join("local/fresh.sqlite");
    let mut fresh = db::open(&fresh_path).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    assert_eq!(snapshot_state(&fresh), before);
}

#[test]
fn compact_deduplicates_ops_by_op_id_and_sorts_by_hlc_node_opid() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // Duplicate op ids across segments + out-of-order HLCs within a node.
    write_segment(&root, "n1-1", "n1", &[
        op("dup", 5, "TBL-D", "table", "upsert", json!({"fields": {"name": "First"}})),
        op("z-op", 2, "TBL-D", "table", "upsert", json!({"fields": {"name": "Z"}})),
    ]);
    write_segment(&root, "n1-2", "n1", &[
        op("dup", 5, "TBL-D", "table", "upsert", json!({"fields": {"name": "First"}})),
        op("a-op", 9, "TBL-D", "table", "upsert", json!({"fields": {"name": "A"}})),
    ]);
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "compact", json!({"min_segments": 2}));
    assert_eq!(r["compacted_nodes"], json!(["n1"]), "{r}");
    let names = segment_file_names(&root);
    assert_eq!(names.len(), 1, "{names:?}");
    let text = fs::read_to_string(root.join("log").join(&names[0])).unwrap();
    let ops: Vec<Value> = text.lines().skip(1).map(|l| serde_json::from_str(l).unwrap()).collect();
    assert_eq!(ops.len(), 3, "duplicate op_id removed: {ops:?}");
    let ids: Vec<&str> = ops.iter().map(|o| o["op_id"].as_str().unwrap()).collect();
    assert_eq!(ids, vec!["z-op", "dup", "a-op"], "sorted by (hlc, node_id, op_id): {ids:?}");
    // The compacted segment is recorded in applied_segments with its new sha/id.
    let q = ok(&mut conn, &root, "query", json!({"sql": "SELECT COUNT(*) AS c FROM applied_segments WHERE segment_id LIKE 'CMP-%' AND op_count = 3"}));
    assert_eq!(q["rows"][0]["c"], 1, "{q}");
}

#[test]
fn compact_below_threshold_is_a_no_op() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed_many_segments(&root, "nodeA", 3);
    ok(&mut conn, &root, "ingest", json!({}));
    let before = segment_file_names(&root);
    let r = ok(&mut conn, &root, "compact", json!({}));
    assert_eq!(r["compacted_nodes"], json!([]), "{r}");
    assert_eq!(r["removed_files"], 0, "{r}");
    assert_eq!(r["created_files"], 0, "{r}");
    assert_eq!(segment_file_names(&root), before);
}

#[test]
fn compact_ingests_before_removing_sources_so_fresh_index_is_never_empty() {
    let root = tmp_root();
    seed_many_segments(&root, "nodeX", 6);
    // Fresh DB, never ingested: compact must still leave the index populated.
    let mut conn = db::open(&root.join("local/never.sqlite")).unwrap();
    let r = ok(&mut conn, &root, "compact", json!({"min_segments": 5}));
    assert_eq!(r["compacted_nodes"], json!(["nodeX"]), "{r}");
    let c = ok(&mut conn, &root, "query", json!({"sql": "SELECT COUNT(*) AS c FROM rows"}));
    assert_eq!(c["rows"][0]["c"], 9, "{c}");
    // Re-ingesting the compacted log on the same DB skips (id/sha already applied).
    let ing = ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(ing["applied"], 0, "{ing}");
}
