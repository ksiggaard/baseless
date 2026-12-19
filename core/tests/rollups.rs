//! Rollups: definitions live in columns.config_json; computed values live in
//! the disposable read model (`row_field_rollup`) and never in the op-log.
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

fn table(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> Value {
    ok(conn, root, "table", json!({"tableId": id}))
}

fn row_by_id<'a>(t: &'a Value, id: &str) -> &'a Value {
    t["rows"].as_array().unwrap().iter().find(|r| r["id"] == id).unwrap()
}

/// Projects (totals: sum of tasks.points) and Tasks (project: edge_ref -> Projects, points: scalar).
struct Ws {
    root: std::path::PathBuf,
    conn: rusqlite::Connection,
    projects: String,
    tasks: String,
    p1: String,
    p2: String,
    t1: String,
    t2: String,
    t3: String,
    points_col: String,
}

fn setup() -> Ws {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let projects = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Projects"}))["id"].as_str().unwrap().to_string();
    let tasks = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId":projects,"key":"title","label":"Title"}));
    ok(&mut conn, &root, "add_column", json!({"tableId":projects,"key":"total","label":"Total","field_type":"scalar"}));
    ok(&mut conn, &root, "add_column", json!({"tableId":tasks,"key":"title","label":"Title"}));
    ok(&mut conn, &root, "add_column", json!({"tableId":tasks,"key":"project","label":"Project","field_type":"edge_ref"}));
    let points_col = ok(&mut conn, &root, "add_column", json!({"tableId":tasks,"key":"points","label":"Points"}))["id"].as_str().unwrap().to_string();
    let p1 = ok(&mut conn, &root, "add_row", json!({"tableId":projects}))["id"].as_str().unwrap().to_string();
    let p2 = ok(&mut conn, &root, "add_row", json!({"tableId":projects}))["id"].as_str().unwrap().to_string();
    for (id, name) in [(&p1, "Alpha"), (&p2, "Beta")] {
        ok(&mut conn, &root, "set_cell", json!({"rowId":id,"key":"title","value":name}));
    }
    // Configure the rollup definition: Projects.total = sum(Tasks.points) over project relation.
    let total_col = ok(&mut conn, &root, "query", json!({"sql":"SELECT id FROM columns WHERE table_id = '".to_string() + &projects + "' AND key = 'total'"}))["rows"][0]["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "update_column", json!({"columnId": total_col, "config": {"rollup": {"relation":"project","aggregate":"sum","target_field":"points"}}}));
    let t1 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    let t2 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    let t3 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    for (id, name, pts) in [(&t1, "T1", 5), (&t2, "T2", 3), (&t3, "T3", 100)] {
        ok(&mut conn, &root, "set_cell", json!({"rowId":id,"key":"title","value":name}));
        ok(&mut conn, &root, "set_cell", json!({"rowId":id,"key":"points","value":pts}));
    }
    ok(&mut conn, &root, "set_cell", json!({"rowId":t1,"key":"project","value":[p1]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":t2,"key":"project","value":[p1]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":t3,"key":"project","value":[p2]}));
    Ws { root, conn, projects, tasks, p1, p2, t1, t2, t3, points_col }
}

#[test]
fn sum_rollup_computes_and_follows_edits() {
    let mut w = setup();
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 8, "{t}");
    assert_eq!(row_by_id(&t, &w.p2)["Total"], 100, "{t}");

    // Change a target value: projected by `table` without a separate recompute.
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"points","value":10}));
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 13, "{t}");

    // Move a task to another project: both totals update.
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"project","value":[w.p2]}));
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 3, "{t}");
    assert_eq!(row_by_id(&t, &w.p2)["Total"], 110, "{t}");

    // Deleting the target row drops its contribution (dangling target ignored).
    ok(&mut w.conn, &w.root, "delete_row", json!({"rowId": w.t3}));
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p2)["Total"], 10, "{t}");
}

#[test]
fn count_avg_min_max_list_rollups() {
    let mut w = setup();
    let total_col = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT id FROM columns WHERE table_id = '{}' AND key = 'total'", w.projects)}))["rows"][0]["id"].as_str().unwrap().to_string();
    for (agg, field, expected_p1, expected_p2) in [
        ("count", None, json!(2), json!(1)),
        ("sum", Some("points"), json!(8), json!(100)),
        ("min", Some("points"), json!(3), json!(100)),
        ("max", Some("points"), json!(5), json!(100)),
        ("avg", Some("points"), json!(4), json!(100)),
        ("list", Some("points"), json!([3, 5]), json!([100])),
    ] {
        let mut rollup = json!({"relation":"project","aggregate":agg});
        if let Some(f) = field {
            rollup["target_field"] = json!(f);
        }
        ok(&mut w.conn, &w.root, "update_column", json!({"columnId": total_col, "config": {"rollup": rollup}}));
        let t = table(&mut w.conn, &w.root, &w.projects);
        assert_eq!(row_by_id(&t, &w.p1)["Total"], expected_p1, "agg={agg} {t}");
        assert_eq!(row_by_id(&t, &w.p2)["Total"], expected_p2, "agg={agg} {t}");
    }
}

#[test]
fn rollups_are_not_written_to_the_oplog_and_replay_identically() {
    let mut w = setup();
    // No op in any segment may carry a computed rollup value.
    let mut files: Vec<_> = fs::read_dir(w.root.join("log")).unwrap().filter_map(|e| e.ok()).map(|e| e.path()).collect();
    files.sort();
    for f in &files {
        let text = fs::read_to_string(f).unwrap();
        for line in text.lines().skip(1) {
            let op: Value = serde_json::from_str(line).unwrap();
            assert!(!line.contains("row_field_rollup"), "{line}");
            let fields = op.get("fields").cloned().unwrap_or(Value::Null);
            assert!(fields.get("total").is_none() || op["entity_type"] != "row", "rollup value leaked into op: {line}");
        }
    }
    // Fresh index replaying the same log computes the same rollups.
    let fresh_path = w.root.join("local/fresh.sqlite");
    let mut fresh = db::open(&fresh_path).unwrap();
    ok(&mut fresh, &w.root, "ingest", json!({}));
    let t = table(&mut fresh, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 8, "{t}");
    assert_eq!(row_by_id(&t, &w.p2)["Total"], 100, "{t}");
    // The rollup column still shows null raw scalar (no computed value in row_field_scalar).
    let q = call(&mut fresh, &w.root, json!({"id":1,"cmd":"query","args":{"sql":"SELECT COUNT(*) AS c FROM row_field_scalar WHERE field_key = 'total' AND deleted = 0"}}));
    assert_eq!(q["result"]["rows"][0]["c"], 0, "{q}");
}
