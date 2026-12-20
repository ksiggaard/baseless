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

// ---------------------------------------------------------------------------
// Paired writes
// ---------------------------------------------------------------------------

fn live_members(conn: &mut rusqlite::Connection, root: &Path, row_id: &str, key: &str) -> Vec<String> {
    let q = ok(conn, root, "query", json!({"sql": format!(
        "SELECT value FROM row_field_set WHERE row_id = '{row_id}' AND field_key = '{key}' AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value"
    )}));
    let mut v: Vec<String> = q["rows"].as_array().unwrap().iter().map(|r| r["value"].as_str().unwrap().to_string()).collect();
    v.sort();
    v
}

fn live_edges(conn: &mut rusqlite::Connection, root: &Path, sql: &str) -> Vec<Value> {
    let q = ok(conn, root, "query", json!({"sql": sql}));
    q["rows"].as_array().cloned().unwrap_or_default()
}

fn project_row(conn: &mut rusqlite::Connection, root: &Path, proj: &str) -> String {
    let t = table(conn, root, proj);
    t["rows"][0]["id"].as_str().unwrap().to_string()
}

fn make_team_pair(conn: &mut rusqlite::Connection, root: &Path) -> (String, String, Vec<String>, String) {
    let (emp, proj, emp_rows) = setup_two_tables(conn, root);
    ok(conn, root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let proj_row = project_row(conn, root, &proj);
    (emp, proj, emp_rows, proj_row)
}

#[test]
fn set_cell_on_forward_relation_writes_paired_members_and_edges() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    let _ = (emp, &proj);
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0], emp_rows[1]]}));

    let mut want = vec![emp_rows[0].clone(), emp_rows[1].clone()];
    want.sort();
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), want);
    for e in &emp_rows {
        assert_eq!(live_members(&mut conn, &root, e, "projects"), vec![proj_row.clone()], "reverse member on {e}");
    }
    let fwd = live_edges(&mut conn, &root, "SELECT from_id, to_id, relation, deleted FROM edges WHERE relation = 'team' ORDER BY to_id");
    assert_eq!(fwd.len(), 2, "{fwd:?}");
    let mut fwd_to: Vec<&str> = fwd.iter().map(|e| e["to_id"].as_str().unwrap()).collect();
    fwd_to.sort();
    let mut want_to = vec![emp_rows[0].as_str(), emp_rows[1].as_str()];
    want_to.sort();
    assert_eq!(fwd_to, want_to, "{fwd:?}");
    assert!(fwd.iter().all(|e| e["from_id"] == proj_row.as_str()), "{fwd:?}");
    let rev = live_edges(&mut conn, &root, "SELECT from_id, to_id, relation, deleted FROM edges WHERE relation = 'projects' ORDER BY from_id");
    assert_eq!(rev.len(), 2, "{rev:?}");
    assert!(rev.iter().all(|e| e["to_id"] == proj_row.as_str()), "{rev:?}");

    // paired ops share one HLC per link: last segment has 2 paired pairs, each
    // forward/paired op with the same (hlc, element) relation.
    let last = log_segments(&root).last().unwrap().clone();
    let ops = segment_ops(&root, &last);
    let link_ops: Vec<&Value> = ops.iter().filter(|o| o["op"] == "add_element").collect();
    assert_eq!(link_ops.len(), 4, "2 forward + 2 paired add ops: {link_ops:?}");
    let hlcs: std::collections::HashSet<String> = link_ops.iter().map(|o| o["hlc"].as_str().unwrap().to_string()).collect();
    assert_eq!(hlcs.len(), 2, "one HLC per logical link (shared by both directions): {hlcs:?}");
}

#[test]
fn removing_and_unsetting_relation_mirrors_both_sides_and_revives_on_readd() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, _proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0], emp_rows[1]]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0]]}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), vec![emp_rows[0].clone()]);
    assert!(live_members(&mut conn, &root, &emp_rows[1], "projects").is_empty(), "removed reverse member");
    let rev_del = live_edges(&mut conn, &root, &format!("SELECT deleted FROM edges WHERE relation = 'projects' AND from_id = '{}' AND to_id = '{}'", emp_rows[1], proj_row));
    assert_eq!(rev_del[0]["deleted"], 1, "{rev_del:?}");

    // unset removes everything on both sides
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": null}));
    assert!(live_members(&mut conn, &root, &proj_row, "team").is_empty());
    assert!(live_members(&mut conn, &root, &emp_rows[0], "projects").is_empty());

    // re-add revives the edge
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[1]]}));
    assert_eq!(live_members(&mut conn, &root, &emp_rows[1], "projects"), vec![proj_row.clone()]);
    let rev = live_edges(&mut conn, &root, &format!("SELECT deleted FROM edges WHERE relation = 'projects' AND from_id = '{}' AND to_id = '{}'", emp_rows[1], proj_row));
    assert_eq!(rev[0]["deleted"], 0, "{rev:?}");
}

#[test]
fn cardinality_one_replaces_previous_target_on_both_sides_and_rejects_two_ids() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    // Clients = emp rows used as clients for simplicity; one-cardinality forward.
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "client", "label": "Client", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one"}},
        "create_reverse_column": true, "reverse_label": "Projects", "reverse_cardinality": "many"
    }));
    let proj_row = project_row(&mut conn, &root, &proj);
    let t = table(&mut conn, &root, &emp);
    let emp_rows: Vec<String> = t["rows"].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap().to_string()).collect();
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "client", "value": [emp_rows[0]]}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "client"), vec![emp_rows[0].clone()]);
    // replace
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "client", "value": [emp_rows[1]]}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "client"), vec![emp_rows[1].clone()]);
    assert!(live_members(&mut conn, &root, &emp_rows[0], "projects").is_empty(), "old target reverse removed");
    assert_eq!(live_members(&mut conn, &root, &emp_rows[1], "projects"), vec![proj_row.clone()]);
    // two ids rejected
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_cell", "args": {"rowId": proj_row, "key": "client", "value": [emp_rows[0], emp_rows[1]]}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("single item"), "{bad}");
}

#[test]
fn writing_from_the_reverse_column_mirrors_to_the_forward_column() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, _proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_cell", json!({"rowId": emp_rows[0], "key": "projects", "value": [proj_row]}));
    assert_eq!(live_members(&mut conn, &root, &emp_rows[0], "projects"), vec![proj_row.clone()]);
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), vec![emp_rows[0].clone()]);
    let fwd = live_edges(&mut conn, &root, &format!("SELECT deleted FROM edges WHERE relation = 'team' AND from_id = '{}' AND to_id = '{}'", proj_row, emp_rows[0]));
    assert_eq!(fwd[0]["deleted"], 0, "{fwd:?}");
}

#[test]
fn paired_ops_are_idempotent_on_reingest_and_match_fresh_replay() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, _proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0], emp_rows[1]]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0]]}));
    let before_fwd = live_members(&mut conn, &root, &proj_row, "team");
    let before_rev = live_members(&mut conn, &root, &emp_rows[0], "projects");
    let before_e = live_edges(&mut conn, &root, "SELECT id, deleted FROM edges ORDER BY id");
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), before_fwd);
    assert_eq!(live_members(&mut conn, &root, &emp_rows[0], "projects"), before_rev);
    assert_eq!(live_edges(&mut conn, &root, "SELECT id, deleted FROM edges ORDER BY id"), before_e);

    // fresh replay into a new index gives the same members on both sides
    let fresh = db::open(&root.join("local/fresh2.sqlite")).unwrap();
    let mut fresh = fresh;
    ok(&mut fresh, &root, "ingest", json!({}));
    assert_eq!(live_members(&mut fresh, &root, &proj_row, "team"), before_fwd);
    assert_eq!(live_members(&mut fresh, &root, &emp_rows[0], "projects"), before_rev);
}

#[test]
fn self_relation_writes_do_not_loop_or_double_apply() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let r1 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "A"}}))["id"].as_str().unwrap().to_string();
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "B"}}))["id"].as_str().unwrap().to_string();
    // related (forward) paired with related_by (reverse) on the SAME table
    ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "related", "label": "Related", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": tid, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Related by"
    }));
    let t = table(&mut conn, &root, &tid);
    let rev_key = col_def(&t, "related")["config"]["relation"]["paired_column"].as_str().unwrap();
    // find the reverse column key on the same table
    let rev_key = t["column_defs"].as_array().unwrap().iter().find(|d| d["id"] == rev_key).unwrap()["key"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": r1, "key": "related", "value": [r2]}));
    assert_eq!(live_members(&mut conn, &root, &r1, "related"), vec![r2.clone()]);
    assert_eq!(live_members(&mut conn, &root, &r2, &rev_key), vec![r1.clone()], "reverse member once");
    assert_eq!(live_members(&mut conn, &root, &r1, "related").len(), 1, "no double apply");
    assert_eq!(live_members(&mut conn, &root, &r2, &rev_key).len(), 1, "no double apply on reverse");
    // re-ingest identical
    ok(&mut conn, &root, "ingest", json!({}));
    assert_eq!(live_members(&mut conn, &root, &r1, "related"), vec![r2.clone()]);
    assert_eq!(live_members(&mut conn, &root, &r2, &rev_key), vec![r1.clone()]);
    // clearing removes both
    ok(&mut conn, &root, "set_cell", json!({"rowId": r1, "key": "related", "value": null}));
    assert!(live_members(&mut conn, &root, &r1, "related").is_empty());
    assert!(live_members(&mut conn, &root, &r2, &rev_key).is_empty());
}

// ---------------------------------------------------------------------------
// Column lifecycle
// ---------------------------------------------------------------------------

#[test]
fn update_column_pairs_unpairs_and_rejects_target_change_while_paired() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, emp_rows) = setup_two_tables(&mut conn, &root);
    let proj_row = project_row(&mut conn, &root, &proj);

    // unpaired relation column on Projects + edge_ref column on Employees
    let team = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}}
    }))["id"].as_str().unwrap().to_string();
    let projects = ok(&mut conn, &root, "add_column", json!({
        "tableId": emp, "key": "projects", "label": "Projects", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": proj, "cardinality": "many"}}
    }))["id"].as_str().unwrap().to_string();
    // link one member first so we can check members survive unpair
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0]]}));

    // pair via update_column
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many", "paired_column": projects}}
    }));
    let te = table(&mut conn, &root, &emp);
    assert_eq!(col_def(&te, "projects")["config"]["relation"]["paired_column"], team.as_str(), "{te}");
    assert_eq!(col_def(&te, "projects")["config"]["relation"]["target_table"], proj.as_str(), "{te}");

    // target change while paired is rejected
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {
        "columnId": team,
        "config": {"prop_type": "relation", "relation": {"target_table": proj, "cardinality": "many", "paired_column": projects}}
    }}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("unpair"), "{bad}");

    // unpair by omitting paired_column
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}}
    }));
    let te = table(&mut conn, &root, &emp);
    assert!(col_def(&te, "projects")["config"]["relation"].get("paired_column").is_none(), "{te}");
    assert_eq!(col_def(&te, "projects")["config"]["relation"]["target_table"], proj.as_str(), "{te}");
    // members preserved
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), vec![emp_rows[0].clone()]);
}

#[test]
fn update_column_create_reverse_column_pairs_existing_relation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    let team = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}}
    }))["id"].as_str().unwrap().to_string();
    let before = log_segments(&root).len();
    let res = ok(&mut conn, &root, "update_column", json!({
        "columnId": team,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let rev_id = res["reverse"]["id"].as_str().unwrap().to_string();
    assert!(rev_id.starts_with("COL-"), "{res}");
    let te = table(&mut conn, &root, &emp);
    assert_eq!(col_def(&te, "projects")["config"]["relation"]["paired_column"], team.as_str(), "{te}");
    let tp = table(&mut conn, &root, &proj);
    assert_eq!(col_def(&tp, "team")["config"]["relation"]["paired_column"], rev_id.as_str(), "{tp}");
    assert_eq!(log_segments(&root).len(), before + 1, "reverse creation in one segment");
}

#[test]
fn delete_column_unlinks_partner_in_same_segment_and_respects_partner_lock() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, proj, _rows, _prow) = make_team_pair(&mut conn, &root);
    let tp = table(&mut conn, &root, &proj);
    let team = col_def(&tp, "team")["id"].as_str().unwrap().to_string();
    let before = log_segments(&root).len();
    ok(&mut conn, &root, "delete_column", json!({"columnId": team}));
    let te = table(&mut conn, &root, &_emp);
    let rev = col_def(&te, "projects");
    assert!(rev["config"]["relation"].get("paired_column").is_none(), "{te}");
    assert_eq!(rev["config"]["relation"]["target_table"], proj.as_str(), "{te}");
    assert_eq!(log_segments(&root).len(), before + 1, "del + partner unlink in one segment");
    let ops = segment_ops(&root, log_segments(&root).last().unwrap());
    assert_eq!(ops.len(), 2, "one del + one partner upsert: {ops:?}");
}

#[test]
fn delete_column_unlink_respects_partner_table_lock() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _rows, _prow) = make_team_pair(&mut conn, &root);
    let tp = table(&mut conn, &root, &proj);
    let team = col_def(&tp, "team")["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": emp, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "delete_column", "args": {"columnId": team}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("locked"), "{bad}");
}

#[test]
fn duplicate_column_strips_pairing() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, proj, _rows, _prow) = make_team_pair(&mut conn, &root);
    let tp = table(&mut conn, &root, &proj);
    let team = col_def(&tp, "team")["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "duplicate_column", json!({"columnId": team}));
    let tp = table(&mut conn, &root, &proj);
    let copy = col_def(&tp, "team_copy");
    assert_eq!(copy["config"]["relation"]["target_table"], _emp.as_str(), "{copy}");
    assert!(copy["config"]["relation"].get("paired_column").is_none(), "{copy}");
}

// ---------------------------------------------------------------------------
// Read path: row properties
// ---------------------------------------------------------------------------

#[test]
fn row_properties_expose_relation_type_ids_and_titles() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0], emp_rows[1]]}));
    // a plain edge_ref column (no relation config) stays multi_select
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "loose", "label": "Loose", "field_type": "edge_ref"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "loose", "value": [emp_rows[0]]}));

    let t = table(&mut conn, &root, &proj);
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == proj_row.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let props = pg["row_properties"].as_array().unwrap();
    let team = props.iter().find(|p| p["name"] == "team").unwrap();
    assert_eq!(team["type"], "relation", "{team}");
    let mut ids: Vec<&str> = team["value"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
    ids.sort();
    let mut want_ids = vec![emp_rows[0].as_str(), emp_rows[1].as_str()];
    want_ids.sort();
    assert_eq!(ids, want_ids, "{team}");
    let mut titles: Vec<&str> = team["titles"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
    titles.sort();
    assert_eq!(titles, vec!["Ada", "Grace"], "{team}");

    let loose = props.iter().find(|p| p["name"] == "loose").unwrap();
    assert_eq!(loose["type"], "multi_select", "{loose}");
    assert!(loose.get("titles").is_none(), "{loose}");
}

#[test]
fn row_properties_relation_titles_fall_back_to_raw_id_for_dangling_targets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (_emp, proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "team", "value": [emp_rows[0]]}));
    ok(&mut conn, &root, "delete_row", json!({"rowId": emp_rows[0]}));
    let t = table(&mut conn, &root, &proj);
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == proj_row.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let team = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "team").unwrap();
    assert_eq!(team["titles"], json!([emp_rows[0]]), "dangling target keeps raw id: {team}");
}

#[test]
fn set_row_property_relation_writes_through_and_mirrors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, emp_rows) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let proj_row = project_row(&mut conn, &root, &proj);
    let t = table(&mut conn, &root, &proj);
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == proj_row.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_row_property", json!({"pageId": pid, "name": "team", "value": [emp_rows[0]]}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "team"), vec![emp_rows[0].clone()]);
    assert_eq!(live_members(&mut conn, &root, &emp_rows[0], "projects"), vec![proj_row.clone()], "mirrored");
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let team = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "team").unwrap();
    assert_eq!(team["titles"], json!(["Ada"]), "{team}");
    // single string also accepted
    ok(&mut conn, &root, "set_row_property", json!({"pageId": pid, "name": "team", "value": emp_rows[1]}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let team = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "team").unwrap();
    assert_eq!(team["titles"], json!(["Grace"]), "{team}");
}

// ---------------------------------------------------------------------------
// Final review fixes
// ---------------------------------------------------------------------------

#[test]
fn reverse_column_keeps_its_label() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let te = table(&mut conn, &root, &emp);
    assert_eq!(col_def(&te, "projects")["label"], "Projects", "{te}");
    // update_column create_reverse_column path too
    let team2 = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "client2", "label": "Client2", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}}
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team2,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Clients"
    }));
    let te = table(&mut conn, &root, &emp);
    assert_eq!(col_def(&te, "clients")["label"], "Clients", "{te}");
}

#[test]
fn set_cell_paired_write_respects_partner_table_lock() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, _proj, emp_rows, proj_row) = make_team_pair(&mut conn, &root);
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": emp, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_cell", "args": {"rowId": proj_row, "key": "team", "value": [emp_rows[0]]}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("locked"), "{bad}");
    // nothing was written on either side
    assert!(live_members(&mut conn, &root, &proj_row, "team").is_empty());
    assert!(live_members(&mut conn, &root, &emp_rows[0], "projects").is_empty());
}

#[test]
fn relation_with_deleted_target_database_stays_editable() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "team", "label": "Team", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "Projects"
    }));
    let tp = table(&mut conn, &root, &proj);
    let team = col_def(&tp, "team")["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "delete_element", json!({"kind": "database", "id": emp}));
    // the relation column's own config can still be saved (label change), duplicated, and re-targeted
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team, "label": "Team2",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "many"}}
    }));
    ok(&mut conn, &root, "duplicate_column", json!({"columnId": team}));
    // re-targeting to a live table works (the old pair target is gone)
    let emp2 = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Employees2"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team,
        "config": {"prop_type": "relation", "relation": {"target_table": emp2, "cardinality": "many"}}
    }));
    let tp = table(&mut conn, &root, &proj);
    assert_eq!(col_def(&tp, "team")["config"]["relation"]["target_table"], emp2.as_str(), "{tp}");
}

#[test]
fn self_relation_reverse_key_does_not_collide_with_forward_key() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // forward key "people" equals the default reverse key (source name slug)
    let res = ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "people", "label": "People", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": tid, "cardinality": "many"}},
        "create_reverse_column": true, "reverse_label": "People"
    }));
    assert_eq!(res["reverse"]["key"], "people_2", "{res}");
    let t = table(&mut conn, &root, &tid);
    let keys: Vec<&str> = t["column_defs"].as_array().unwrap().iter().map(|d| d["key"].as_str().unwrap()).collect();
    let count = keys.iter().filter(|k| **k == "people").count();
    assert_eq!(count, 1, "no duplicate key: {keys:?}");
}

#[test]
fn changing_type_away_from_relation_unpairs_the_partner() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _rows, _prow) = make_team_pair(&mut conn, &root);
    let tp = table(&mut conn, &root, &proj);
    let team = col_def(&tp, "team")["id"].as_str().unwrap().to_string();
    // The renderer spreads the old config when changing type, so the old
    // relation block (including paired_column) is still present in the call;
    // the core must drop it for a non-edge_ref type and unlink the partner.
    let tp = table(&mut conn, &root, &proj);
    let old_cfg = col_def(&tp, "team")["config"].clone();
    let mut cfg = old_cfg.clone();
    cfg["prop_type"] = json!("text");
    ok(&mut conn, &root, "update_column", json!({
        "columnId": team, "field_type": "scalar", "config": cfg
    }));
    let tp = table(&mut conn, &root, &proj);
    assert_eq!(col_def(&tp, "team")["field_type"], "scalar");
    assert!(col_def(&tp, "team")["config"].get("relation").is_none(), "relation block dropped: {tp}");
    let te = table(&mut conn, &root, &emp);
    assert!(col_def(&te, "projects")["config"]["relation"].get("paired_column").is_none(), "partner unpaired: {te}");
}

#[test]
fn cardinality_one_accepts_duplicate_single_id() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "client", "label": "Client", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one"}}
    }));
    let proj_row = project_row(&mut conn, &root, &proj);
    let t = table(&mut conn, &root, &emp);
    let emp_rows: Vec<String> = t["rows"].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap().to_string()).collect();
    ok(&mut conn, &root, "set_cell", json!({"rowId": proj_row, "key": "client", "value": [emp_rows[0], emp_rows[0]]}));
    assert_eq!(live_members(&mut conn, &root, &proj_row, "client"), vec![emp_rows[0].clone()]);
}

#[test]
fn relation_config_accepts_picker_display_properties_and_filter() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (emp, proj, _rows) = setup_two_tables(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({"tableId": emp, "key": "level", "label": "Level", "field_type": "scalar", "config": {"prop_type": "number"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": emp, "key": "soft_delete", "label": "Soft delete", "field_type": "scalar", "config": {"prop_type": "checkbox"}}));
    ok(&mut conn, &root, "ingest", json!({}));

    // Valid: display_properties (keys) + filter (target table filter tree).
    let created = ok(&mut conn, &root, "add_column", json!({
        "tableId": proj, "key": "owner", "label": "Owner", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {
            "target_table": emp, "cardinality": "one",
            "display_properties": ["level", "title"],
            "filter": {"combinator": "and", "children": [
                {"field": "soft_delete", "op": "=", "value": false},
                {"combinator": "or", "children": [
                    {"field": "level", "op": ">=", "value": 1},
                    {"field": "level", "op": "is_empty"}
                ]}
            ]}
        }}
    }));
    let cid = created["id"].as_str().unwrap().to_string();
    let t = table(&mut conn, &root, &proj);
    let def = col_def(&t, "owner");
    assert_eq!(def["config"]["relation"]["display_properties"], json!(["level", "title"]));
    assert_eq!(def["config"]["relation"]["filter"]["children"][0]["field"], "soft_delete");
    assert_eq!(def["config"]["relation"]["filter"]["children"][1]["combinator"], "or");

    // Updating replaces the relation block wholesale (display_properties can
    // be changed and the filter cleared).
    ok(&mut conn, &root, "update_column", json!({
        "columnId": cid,
        "config": {"prop_type": "relation", "relation": {
            "target_table": emp, "cardinality": "one", "display_properties": ["level"]
        }}
    }));
    let t = table(&mut conn, &root, &proj);
    let def = col_def(&t, "owner");
    assert_eq!(def["config"]["relation"]["display_properties"], json!(["level"]), "{def}");
    assert!(def["config"]["relation"].get("filter").is_none(), "{def}");

    // Invalid display_properties (not an array of strings) is rejected.
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {
        "columnId": cid,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one", "display_properties": [1, 2]}}
    }}));
    assert_eq!(bad["ok"], false, "{bad}");
    let err = bad["error"].as_str().unwrap_or("");
    assert!(err.contains("display_properties"), "{err}");

    // Invalid filter (unknown op) is rejected.
    let badf = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {
        "columnId": cid,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one",
            "filter": {"combinator": "and", "children": [{"field": "level", "op": "bogus", "value": 1}]}}}
    }}));
    assert_eq!(badf["ok"], false, "{badf}");
    let errf = badf["error"].as_str().unwrap_or("");
    assert!(errf.contains("unknown filter op"), "{errf}");

    // Invalid filter combinator is rejected too.
    let badc = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {
        "columnId": cid,
        "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one",
            "filter": {"combinator": "xor", "children": []}}}
    }}));
    assert_eq!(badc["ok"], false, "{badc}");
}
