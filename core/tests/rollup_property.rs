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

// ---------------------------------------------------------------------------
// Validation, tables.columns, row_properties
// ---------------------------------------------------------------------------

fn err_of(conn: &mut rusqlite::Connection, root: &Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} should fail: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

#[test]
fn rollup_config_validation_and_legacy_compat() {
    let mut w = setup();
    // unknown aggregate
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r1", "label": "R1", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "bogus"}}
    }));
    assert_eq!(e, "unknown rollup aggregate 'bogus'", "{e}");
    // unknown display
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r2", "label": "R2", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list", "display": "weird"}}
    }));
    assert_eq!(e, "unknown rollup display 'weird'", "{e}");
    // non-count without target_field
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r3", "label": "R3", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "project", "direction": "forward", "aggregate": "sum"}}
    }));
    assert_eq!(e, "rollup target_field is required", "{e}");
    // count without target_field is fine
    ok(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r_count", "label": "R count", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "project", "direction": "forward", "aggregate": "count"}}
    }));
    // empty relation
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r4", "label": "R4", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "", "direction": "forward", "aggregate": "count"}}
    }));
    assert_eq!(e, "rollup relation is required", "{e}");
    // forward rollup naming a non-edge_ref local column
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId": w.tasks, "key": "notrel", "label": "Not relation", "field_type": "scalar"}));
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r5", "label": "R5", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "notrel", "direction": "forward", "aggregate": "count"}}
    }));
    assert_eq!(e, "rollup relation column must be a relation", "{e}");
    // legacy no-direction rollup on the scalar `total` column of Projects: re-sending it while
    // changing overflow must succeed
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId": w.projects, "key": "total", "label": "Total", "field_type": "scalar"}));
    let col = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT id FROM columns WHERE table_id = '{}' AND key = 'total'", w.projects)}))["rows"][0]["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": col, "config": {"rollup": {"relation": "project", "aggregate": "sum", "target_field": "budget"}}}));
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": col, "config": {"rollup": {"relation": "project", "aggregate": "sum", "target_field": "budget"}, "overflow": "wrap"}}));
}

#[test]
fn tables_lists_each_databases_columns() {
    let mut w = setup();
    let res = ok(&mut w.conn, &w.root, "tables", json!({}));
    let tables = res["tables"].as_array().expect("tables");
    let tasks = tables.iter().find(|t| t["id"] == w.tasks.as_str()).expect("tasks table in tables");
    let cols = tasks["columns"].as_array().expect("columns array on table");
    let project = cols.iter().find(|c| c["key"] == "project").expect("project column");
    assert_eq!(project["field_type"], "edge_ref", "{project}");
    assert_eq!(project["config"]["relation"]["target_table"], w.projects.as_str(), "{project}");
    assert!(project["label"].is_string(), "{project}");
    assert!(project["id"].as_str().unwrap().starts_with("COL-"), "{project}");
    let projects = tables.iter().find(|t| t["id"] == w.projects.as_str()).unwrap();
    assert!(projects["columns"].as_array().unwrap().iter().any(|c| c["key"] == "budget"), "{projects}");
}

#[test]
fn row_properties_expose_rollup_type_and_computed_value() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list", "display": "lines"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == w.t1.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    let pg = ok(&mut w.conn, &w.root, "page", json!({"id": pid}));
    let props = pg["row_properties"].as_array().unwrap();
    let rb = props.iter().find(|p| p["name"] == "project_budget").unwrap();
    assert_eq!(rb["type"], "rollup", "{rb}");
    assert_eq!(rb["value"], json!([5000]), "{rb}");
    assert_eq!(rb["config"]["rollup"]["display"], "lines", "{rb}");

    // a legacy scalar column carrying config.rollup also reports type "rollup"
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId": w.projects, "key": "total", "label": "Total", "field_type": "scalar"}));
    let col = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT id FROM columns WHERE table_id = '{}' AND key = 'total'", w.projects)}))["rows"][0]["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": col, "config": {"rollup": {"relation": "project", "aggregate": "count"}}}));
    let tp = table(&mut w.conn, &w.root, &w.projects);
    let ppid = tp["rows"].as_array().unwrap().iter().find(|r| r["id"] == w.p1.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    let ppg = ok(&mut w.conn, &w.root, "page", json!({"id": ppid}));
    let total = ppg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "total").unwrap();
    assert_eq!(total["type"], "rollup", "{total}");
    assert_eq!(total["value"], 1, "{total}");
}

// ---------------------------------------------------------------------------
// Final review fixes
// ---------------------------------------------------------------------------

#[test]
fn forward_rollup_stays_editable_after_its_relation_column_is_deleted() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list", "display": "inline"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    let proj_col = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "project").unwrap()["id"].as_str().unwrap().to_string();
    let rb_col = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "project_budget").unwrap()["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "delete_column", json!({"columnId": proj_col}));
    // the stored config re-sent while changing overflow still saves
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": rb_col, "config": {
        "prop_type": "rollup",
        "rollup": {"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list", "display": "inline"},
        "overflow": "wrap"
    }}));
    // and the duplicate works too
    ok(&mut w.conn, &w.root, "duplicate_column", json!({"columnId": rb_col}));
}

#[test]
fn rollup_with_deleted_relation_or_target_is_inert() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list"}));
    add_rollup(&mut w, "budget_sum", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "sum"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([5000]), "{t}");
    let tp = table(&mut w.conn, &w.root, &w.projects);
    let budget_col = tp["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "budget").unwrap()["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "delete_column", json!({"columnId": budget_col}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([]), "deleted target field → inert list: {t}");
    assert_eq!(row_by_id(&t, &w.t1)["budget_sum"], 0, "deleted target field → empty sum: {t}");

    // now delete the relation column itself
    let tp2 = table(&mut w.conn, &w.root, &w.tasks);
    let proj_col = tp2["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "project").unwrap()["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "delete_column", json!({"columnId": proj_col}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], json!([]), "deleted relation → inert: {t}");
    assert_eq!(row_by_id(&t, &w.t1)["budget_sum"], 0, "deleted relation → empty sum: {t}");
}

#[test]
fn rollup_display_and_direction_are_kept_in_column_defs_and_bad_direction_rejected() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list", "display": "lines"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    let def = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "project_budget").unwrap();
    assert_eq!(def["config"]["rollup"]["display"], "lines", "{def}");
    assert_eq!(def["config"]["rollup"]["direction"], "forward", "{def}");
    assert_eq!(def["field_type"], "rollup", "{def}");
    let e = err_of(&mut w.conn, &w.root, "add_column", json!({
        "tableId": w.tasks, "key": "r_dir", "label": "R dir", "field_type": "rollup",
        "config": {"prop_type": "rollup", "rollup": {"relation": "project", "direction": "sideways", "aggregate": "count"}}
    }));
    assert_eq!(e, "unknown rollup direction 'sideways'", "{e}");
}

#[test]
fn rollup_values_stay_out_of_the_oplog_and_fresh_replay_matches() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list"}));
    let before: Value = table(&mut w.conn, &w.root, &w.tasks);
    let live = row_by_id(&before, &w.t1)["project_budget"].clone();
    // no op mentions row_field_rollup or carries a computed rollup value
    for entry in fs::read_dir(w.root.join("log")).unwrap() {
        let text = fs::read_to_string(entry.unwrap().path()).unwrap();
        for line in text.lines().skip(1) {
            assert!(!line.contains("row_field_rollup"), "rollup table leaked: {line}");
            let op: Value = serde_json::from_str(line).unwrap();
            if op["entity_id"] == w.t1.as_str() && op["entity_type"] == "row" && op["op"] == "upsert" {
                assert!(op["fields"].get("project_budget").is_none(), "rollup value written to op: {line}");
            }
        }
    }
    // fresh replay computes the same
    let fresh = db::open(&w.root.join("local/fresh_rollup.sqlite")).unwrap();
    let mut fresh = fresh;
    ok(&mut fresh, &w.root, "ingest", json!({}));
    let t = table(&mut fresh, &w.root, &w.tasks);
    assert_eq!(row_by_id(&t, &w.t1)["project_budget"], live);
}

#[test]
fn changing_type_away_from_rollup_clears_the_shown_value() {
    let mut w = setup();
    add_rollup(&mut w, "project_budget", json!({"relation": "project", "direction": "forward", "target_field": "budget", "aggregate": "list"}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    let col = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "project_budget").unwrap()["id"].as_str().unwrap().to_string();
    // change type to text (as the renderer's Change type does)
    ok(&mut w.conn, &w.root, "update_column", json!({"columnId": col, "field_type": "scalar", "config": {"prop_type": "text"}}));
    let t = table(&mut w.conn, &w.root, &w.tasks);
    assert!(row_by_id(&t, &w.t1).get("project_budget").map(|v| v.is_null() || v == "").unwrap_or(true), "stale rollup value must not show: {t}");
    // and row_properties agrees
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == w.t1.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    let pg = ok(&mut w.conn, &w.root, "page", json!({"id": pid}));
    let entry = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "project_budget").unwrap();
    assert_ne!(entry["type"], "rollup", "{entry}");
    assert!(entry["value"].is_null() || entry["value"] == "", "stale value on row page: {entry}");
}
