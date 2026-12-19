//! Rollup property: forward/inbound direction, list default, display field.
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

fn row_by_id<'a>(t: &'a Value, id: &str) -> &'a Value {
    t["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["id"] == id)
        .unwrap_or_else(|| panic!("row {id} not in {t}"))
}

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
}

/// Projects (budget 5000/3000) and Tasks with relation `project` → Projects.
fn setup() -> Ws {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let projects = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Projects"}))["id"].as_str().unwrap().to_string();
    let tasks = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId":projects,"key":"budget","label":"Budget","field_type":"scalar"}));
    ok(&mut conn, &root, "add_column", json!({"tableId":tasks,"key":"project","label":"Project","field_type":"edge_ref","config":{"prop_type":"relation","relation":{"target_table":projects,"cardinality":"many"}}}));
    let p1 = ok(&mut conn, &root, "add_row", json!({"tableId":projects}))["id"].as_str().unwrap().to_string();
    let p2 = ok(&mut conn, &root, "add_row", json!({"tableId":projects}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId":p1,"key":"title","value":"Alpha"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":p2,"key":"title","value":"Beta"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":p1,"key":"budget","value":5000}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":p2,"key":"budget","value":3000}));
    let t1 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    let t2 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    let t3 = ok(&mut conn, &root, "add_row", json!({"tableId":tasks}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId":t1,"key":"project","value":[p1]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId":t2,"key":"project","value":[p2]}));
    Ws { root, conn, projects, tasks, p1, p2, t1, t2, t3 }
}

fn add_rollup(w: &mut Ws, key: &str, rollup: Value) {
    ok(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": key, "label": key, "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": rollup}
    }));
}

#[test]
fn forward_rollup_reads_the_linked_rows_property() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation":"project","direction":"forward","target_field":"budget","aggregate":"list","display":"inline"}));
    add_rollup(&mut w, "budget_sum", json!({"relation":"project","direction":"forward","target_field":"budget","aggregate":"sum"}));
    add_rollup(&mut w, "budget_avg", json!({"relation":"project","direction":"forward","target_field":"budget","aggregate":"avg"}));

    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([5000]), "{t}");
    assert_eq!(row_by_id(&t, &w.t2)["project_budget"], json!([3000]), "{t}");
    assert_eq!(row_by_id(&t, &w.t3)["project_budget"], json!([]), "{t}");
    // empty sum is 0, empty avg is null
    assert_eq!(row_by_id(&t, &w.t3)["budget_sum"], 0, "{t}");
    assert_eq!(row_by_id(&t, &w.t3)["budget_avg"], Value::Null, "{t}");

    // change the target value
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.p1,"key":"budget","value":7000}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([7000]), "{t}");
    // change the link
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"project","value":[w.p2]}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([3000]), "{t}");
    assert_eq!(row_by_id(&t, &w.t1)["budget_sum"], 3000, "{t}");
}

#[test]
fn forward_rollup_many_returns_list_in_core_sort_order() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation":"project","direction":"forward","target_field":"budget","aggregate":"list"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"project","value":[w.p1, w.p2]}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([3000, 5000]), "{t}");
}

#[test]
fn inbound_rollup_legacy_config_still_works() {
    let mut w = setup();
    // Tasks have `points`; Projects.total sums the points of tasks pointing at it.
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":w.tasks,"key":"points","label":"Points","field_type":"scalar"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"points","value":5}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t2,"key":"points","value":3}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":w.projects,"key":"total","label":"Total","field_type":"scalar"}));
    let col = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT id FROM columns WHERE table_id = '{}' AND key = 'total'", w.projects)}))["rows"][0]["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": col, "config": {"rollup": {"relation":"project","aggregate":"sum","target_field":"points"}}}));
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 5, "{t}");
    assert_eq!(row_by_id(&t, &w.p2)["Total"], 3, "{t}");
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"points","value":10}));
    let t = table(&mut w.conn, &w.root, &w.projects);
    assert_eq!(row_by_id(&t, &w.p1)["Total"], 10, "{t}");
}

#[test]
fn forward_rollup_count_sum_avg_min_max() {
    let mut w = setup();
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"project","value":[w.p1, w.p2]}));
    for (key, agg) in [("c","count"),("s","sum"),("a","avg"),("mn","min"),("mx","max")] {
        add_rollup(&mut w, key, json!({"relation":"project","direction":"forward","target_field":"budget","aggregate":agg}));
    }
    let t = table(&mut w.conn, &w.root, &w.tasks);
    let r = row_by_id(&t, &w.t1);
    assert_eq!(r["c"], 2, "{r}");
    assert_eq!(r["s"], 8000, "{r}");
    assert_eq!(r["a"], 4000, "{r}");
    assert_eq!(r["mn"], 3000, "{r}");
    assert_eq!(r["mx"], 5000, "{r}");
}

#[test]
fn rollup_over_a_set_target_field_flattens_members_and_dangling_targets_are_ignored() {
    let mut w = setup();
    // set column on Projects: tags
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":w.projects,"key":"tags","label":"Tags","field_type":"set"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.p1,"key":"tags","value":["a","b"]}));
    add_rollup(&mut w, "tag_list", json!({"relation":"project","direction":"forward","target_field":"tags","aggregate":"list"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["tag_list"], json!(["a", "b"]), "{t}");

    // dangling target (deleted project) is ignored
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.t1,"key":"project","value":[w.p1, w.p2]}));
    ok(&mut w.conn, &w.root, "delete_row", json!({"rowId": w.p2}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["tag_list"], json!(["a", "b"]), "{t}");
}

#[test]
fn forward_rollup_inferred_when_direction_absent_and_unambiguous() {
    let mut w = setup();
    // no direction: Tasks has edge_ref `project`, no other table does → forward
    add_rollup(&mut w, "inferred_fwd", json!({"relation":"project","target_field":"budget","aggregate":"list"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["inferred_fwd"], json!([5000]), "{t}");

    // another table with an edge_ref `project` makes the inference ambiguous → inbound
    let other = ok(&mut w.conn, &w.root, "create", json!({"kind":"database","title":"Other"}))["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "ingest", json!({}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":other,"key":"project","label":"Project","field_type":"edge_ref"}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":other,"key":"budget","label":"Budget","field_type":"scalar"}));
    let o1 = ok(&mut w.conn, &w.root, "add_row", json!({"tableId":other}))["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":o1,"key":"project","value":[w.t1]}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":o1,"key":"budget","value":42}));
    // rollup on Tasks with relation `project` and no direction now infers inbound:
    // aggregates `budget` of the Other rows pointing at this Task.
    add_rollup(&mut w, "ambiguous", json!({"relation":"project","target_field":"budget","aggregate":"list"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["ambiguous"], json!([42]), "{t}");
}
