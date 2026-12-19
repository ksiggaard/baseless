//! Database relations: relation column config, reverse (paired) columns,
//! paired writes with cardinality and column lifecycle.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn ok(conn: &mut rusqlite::Connection, root: &Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

fn table(conn: &mut rusqlite::Connection, root: &Path, id: &str) -> Value {
    ok(conn, root, "table", json!({"tableId": id}))
}

fn col_def<'a>(t: &'a Value, key: &str) -> &'a Value {
    t["column_defs"]
        .as_array()
        .and_then(|a| a.iter().find(|d| d["key"] == key))
        .unwrap_or_else(|| panic!("column {key} missing: {t}"))
}

/// Employees (TBL-emp, rows ROW-emp1/2) and Projects (TBL-proj).
fn setup_two_tables(conn: &mut rusqlite::Connection, root: &Path) -> (String, String, Vec<String>) {
    let emp = ok(conn, root, "create", json!({"kind": "database", "title": "Employees"}))["id"].as_str().unwrap().to_string();
    let proj = ok(conn, root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    let r1 = ok(conn, root, "add_row", json!({"tableId": emp, "fields": {"title": "Ada"}}));
    let r2 = ok(conn, root, "add_row", json!({"tableId": emp, "fields": {"title": "Grace"}}));
    let emp_rows = vec![r1["id"].as_str().unwrap().to_string(), r2["id"].as_str().unwrap().to_string()];
    ok(conn, root, "add_row", json!({"tableId": proj, "fields": {"title": "Website"}}));
    (emp, proj, emp_rows)
}

fn log_segments(root: &Path) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(root.join("log"))
        .unwrap()
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|n| n.ends_with(".ndjson"))
        .collect();
    out.sort();
    out
}

fn segment_ops(root: &Path, name: &str) -> Vec<Value> {
    let text = fs::read_to_string(root.join("log").join(name)).unwrap();
    text.lines().skip(1).map(|l| serde_json::from_str(l).unwrap()).collect()
}

#[test]
fn relation_config_validation_rejects_bad_and_accepts_valid() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);

    // unknown target table
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": "TBL-NOPE", "cardinality": "many"}}
    }}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("target_table"), "{bad}");

    // bad cardinality
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "bogus"}}
    }}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("cardinality"), "{bad}");

    // valid configured relation
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "client", "label": "Client", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one"}}
    }));
    let t = table(&mut conn, &root, &proj);
    let def = col_def(&t, "client");
    assert_eq!(def["field_type"], "edge_ref", "{def}");
    assert_eq!(def["config"]["relation"]["target_table"], emp.as_str(), "{def}");
    assert_eq!(def["config"]["relation"]["cardinality"], "one", "{def}");

    // legacy relation (no relation block) is accepted
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "legacy", "label": "Legacy", "field_type": "edge_ref",
        "config": {"prop_type": "relation"}
    }));
    let t = table(&mut conn, &root, &proj);
    assert!(col_def(&t, "legacy")["config"].get("relation").is_none(), "{t}");
}

#[test]
fn add_column_with_reverse_creates_both_columns_paired_in_one_segment() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    let before = log_segments(&root).len();

    let res = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let fwd_id = res["id"].as_str().unwrap().to_string();
    let rev_id = res["reverse"]["id"].as_str().unwrap().to_string();
    assert!(rev_id.starts_with("COL-"), "{res}");
    assert_eq!(res["reverse"]["table_id"], emp.as_str(), "{res}");
    assert_eq!(res["reverse"]["key"], "projects", "{res}");

    // forward config paired to reverse, reverse config paired back
    let tp = table(&mut conn, &root, &proj);
    let fwd = col_def(&tp, "team");
    assert_eq!(fwd["config"]["relation"]["paired_column"], rev_id.as_str(), "{fwd}");
    let te = table(&mut conn, &root, &emp);
    let rev = col_def(&te, "projects");
    assert_eq!(rev["config"]["relation"]["paired_column"], fwd_id.as_str(), "{rev}");
    assert_eq!(rev["config"]["relation"]["target_table"], proj.as_str(), "{rev}");
    assert_eq!(rev["config"]["relation"]["cardinality"], "many", "{rev}");

    // both ops landed in ONE new segment
    let after = log_segments(&root);
    assert_eq!(after.len(), before + 1, "one segment per add_column: {after:?}");
    let ops = segment_ops(&root, after.last().unwrap());
    let col_ops: Vec<&Value> = ops.iter().filter(|o| o["entity_type"] == "column").collect();
    assert_eq!(col_ops.len(), 2, "{ops:?}");
}

#[test]
fn add_column_reverse_rejects_locked_target_table() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": emp, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("locked"), "{bad}");
}

#[test]
fn add_column_reverse_key_collision_gets_suffix() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": emp, "key": "projects", "label": "Existing projects", "field_type": "scalar"
    }));
    let res = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    assert_eq!(res["reverse"]["key"], "projects_2", "{res}");
}
