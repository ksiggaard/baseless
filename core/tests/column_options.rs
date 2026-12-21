//! Database option lists (Notion-style multi-select/select options stored on
//! the column config): add, rename (cascades to every row), delete (cascades),
//! color, order; options persist even when no row uses them.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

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
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path) -> (String, String, Vec<String>) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    let col = ok(conn, root, "add_column", json!({"tableId": tid, "key": "tags", "label": "Tags", "field_type": "set", "config": {"prop_type": "multi_select", "options": []}}));
    let cid = col["id"].as_str().unwrap().to_string();
    let mut rids = Vec::new();
    for t in ["A", "B"] {
        let r = ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": t}}));
        rids.push(r["id"].as_str().unwrap().to_string());
    }
    (tid, cid, rids)
}

fn col_options(conn: &mut rusqlite::Connection, root: &std::path::Path, tid: &str, key: &str) -> Vec<Value> {
    let t = ok(conn, root, "table", json!({"tableId": tid}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == key).unwrap().clone();
    def["config"]["options"].as_array().cloned().unwrap_or_default()
}

fn cell(conn: &mut rusqlite::Connection, root: &std::path::Path, tid: &str, rid: &str, label: &str) -> Value {
    let t = ok(conn, root, "table", json!({"tableId": tid}));
    t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid).unwrap()[label].clone()
}

#[test]
fn options_are_stored_on_the_column_and_persist_without_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, cid, rids) = setup(&mut conn, &root);
    // add three options with colors; none used by any row
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "urgent", "color": "red"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "later", "color": "gray"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "work"}));
    let opts = col_options(&mut conn, &root, &tid, "tags");
    assert_eq!(opts.len(), 3, "{opts:?}");
    assert_eq!(opts[0]["name"], "urgent");
    assert_eq!(opts[0]["color"], "red");
    assert_eq!(opts[1]["name"], "later");
    assert_eq!(opts[1]["color"], "gray");
    assert_eq!(opts[2]["name"], "work");
    assert!(opts[2]["color"].is_string(), "default color assigned: {opts:?}");
    // duplicate name is rejected (or ignored without duplicating)
    let dup = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column_option", "args": {"columnId": cid, "name": "urgent"}}));
    assert_eq!(dup["ok"], false, "{dup}");
    // options survive a fresh replay
    let root2 = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root2.join("log")).unwrap();
    fs::create_dir_all(root2.join("docs")).unwrap();
    for e in fs::read_dir(root.join("log")).unwrap().flatten() { fs::copy(e.path(), root2.join("log").join(e.file_name())).unwrap(); }
    let mut conn2 = db::open(&root2.join("local/index.sqlite")).unwrap();
    ok(&mut conn2, &root2, "ingest", json!({}));
    let opts2 = col_options(&mut conn2, &root2, &tid, "tags");
    assert_eq!(opts2.len(), 3, "{opts2:?}");
    assert_eq!(opts2[0]["name"], "urgent");
    // the row page exposes the column config options too
    let p = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": p}));
    let rp = pg["row_properties"].as_array().unwrap().iter().find(|x| x["name"] == "tags").unwrap().clone();
    assert_eq!(rp["config"]["options"].as_array().unwrap().len(), 3, "{rp}");
    let _ = rids;
}

#[test]
fn rename_option_cascades_to_every_row() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, cid, rids) = setup(&mut conn, &root);
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "urgent", "color": "red"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rids[0], "key": "tags", "value": ["urgent", "work"]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rids[1], "key": "tags", "value": ["urgent"]}));
    let r = ok(&mut conn, &root, "rename_column_option", json!({"columnId": cid, "from": "urgent", "to": "now"}));
    assert_eq!(r["renamed"], 2, "both rows using the option were updated: {r}");
    let opts = col_options(&mut conn, &root, &tid, "tags");
    assert_eq!(opts[0]["name"], "now", "{opts:?}");
    assert_eq!(opts[0]["color"], "red", "color kept");
    assert_eq!(cell(&mut conn, &root, &tid, &rids[0], "Tags"), json!(["now", "work"]));
    assert_eq!(cell(&mut conn, &root, &tid, &rids[1], "Tags"), json!(["now"]));
    // renaming to an existing option name is rejected
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "later"}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "rename_column_option", "args": {"columnId": cid, "from": "now", "to": "later"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "rename_column_option", "args": {"columnId": cid, "from": "missing", "to": "x"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn delete_option_removes_it_from_rows_and_options() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, cid, rids) = setup(&mut conn, &root);
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "urgent"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "work"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rids[0], "key": "tags", "value": ["urgent", "work"]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rids[1], "key": "tags", "value": ["urgent"]}));
    let r = ok(&mut conn, &root, "delete_column_option", json!({"columnId": cid, "name": "urgent"}));
    assert_eq!(r["affected"], 2, "{r}");
    let opts = col_options(&mut conn, &root, &tid, "tags");
    assert_eq!(opts.len(), 1, "{opts:?}");
    assert_eq!(opts[0]["name"], "work");
    assert_eq!(cell(&mut conn, &root, &tid, &rids[0], "Tags"), json!(["work"]));
    // second row's only option is gone
    let c1 = cell(&mut conn, &root, &tid, &rids[1], "Tags");
    assert!(c1.is_null() || c1 == json!([]), "removed from row: {c1}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "delete_column_option", "args": {"columnId": cid, "name": "nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn add_option_auto_color_prefers_unused_then_least_used_and_allows_duplicates() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, cid, _rids) = setup(&mut conn, &root);
    let color_of = |conn: &mut rusqlite::Connection, name: &str| -> String {
        let opts = col_options(conn, &root, &tid, "tags");
        opts.iter().find(|o| o["name"] == name).unwrap()["color"].as_str().unwrap().to_string()
    };
    for n in ["a", "b"] { ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": n})); }
    assert_eq!(color_of(&mut conn, "a"), "gray");
    assert_eq!(color_of(&mut conn, "b"), "brown");
    // Recolor both red: red is used twice, gray/brown become unused.
    ok(&mut conn, &root, "set_column_option_color", json!({"columnId": cid, "name": "a", "color": "red"}));
    ok(&mut conn, &root, "set_column_option_color", json!({"columnId": cid, "name": "b", "color": "red"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "c"}));
    assert_eq!(color_of(&mut conn, "c"), "gray", "first unused color in palette order");
    // Explicit duplicate colors are allowed.
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "d", "color": "blue"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "e", "color": "blue"}));
    assert_eq!(color_of(&mut conn, "d"), "blue");
    assert_eq!(color_of(&mut conn, "e"), "blue");
    // Fill every remaining palette color; make gray used twice so brown is the
    // first least-used color (count 1) in palette order.
    for (n, c) in [("f", "brown"), ("g", "orange"), ("h", "yellow"), ("i", "green"), ("j", "purple"), ("k", "pink")] {
        ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": n, "color": c}));
    }
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "l", "color": "gray"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "m"}));
    assert_eq!(color_of(&mut conn, "m"), "brown", "all colors taken -> least-used first in palette order");
}

#[test]
fn option_color_and_order() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, cid, _rids) = setup(&mut conn, &root);
    for n in ["a", "b", "c"] { ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": n})); }
    ok(&mut conn, &root, "set_column_option_color", json!({"columnId": cid, "name": "b", "color": "purple"}));
    let opts = col_options(&mut conn, &root, &tid, "tags");
    assert_eq!(opts[1]["color"], "purple", "{opts:?}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_column_option_color", "args": {"columnId": cid, "name": "b", "color": "notacolor"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    // reorder: names order; unknown names ignored, missing appended
    ok(&mut conn, &root, "reorder_column_options", json!({"columnId": cid, "names": ["c", "a"]}));
    let opts = col_options(&mut conn, &root, &tid, "tags");
    let names: Vec<&str> = opts.iter().map(|o| o["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["c", "a", "b"], "{opts:?}");
    ok(&mut conn, &root, "reorder_column_options", json!({"columnId": cid, "names": ["b", "c", "a"]}));
    let opts = col_options(&mut conn, &root, &tid, "tags");
    let names: Vec<&str> = opts.iter().map(|o| o["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["b", "c", "a"]);
    // locked table rejects option edits
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column_option", "args": {"columnId": cid, "name": "z"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn scalar_select_options_rename_and_delete_cascade_too() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let cid = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "state", "label": "State", "field_type": "scalar", "config": {"prop_type": "select", "options": []}}))["id"].as_str().unwrap().to_string();
    let r1 = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "open"}));
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "done"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": r1, "key": "state", "value": "open"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": r2, "key": "state", "value": "done"}));
    ok(&mut conn, &root, "rename_column_option", json!({"columnId": cid, "from": "open", "to": "active"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let g = |rid: &str| t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid).unwrap()["State"].clone();
    assert_eq!(g(&r1), json!("active"));
    assert_eq!(g(&r2), json!("done"));
    ok(&mut conn, &root, "delete_column_option", json!({"columnId": cid, "name": "done"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let v = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == r2).unwrap()["State"].clone();
    assert!(v.is_null() || v == json!(""), "cleared: {v}");
}

#[test]
fn reorder_columns_and_column_width_persist() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Cols"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let a = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "a", "label": "A"}))["id"].as_str().unwrap().to_string();
    let b = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "b", "label": "B"}))["id"].as_str().unwrap().to_string();
    let c = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "c", "label": "C"}))["id"].as_str().unwrap().to_string();
    let keys = |conn: &mut rusqlite::Connection, root: &std::path::Path| -> Vec<String> {
        let t = ok(conn, root, "table", json!({"tableId": tid}));
        t["column_defs"].as_array().unwrap().iter().map(|d| d["key"].as_str().unwrap().to_string()).collect()
    };
    assert_eq!(keys(&mut conn, &root), vec!["title", "a", "b", "c"]);
    // move "c" first, then the rest
    ok(&mut conn, &root, "reorder_columns", json!({"tableId": tid, "ids": [c, a, b]}));
    assert_eq!(keys(&mut conn, &root), vec!["c", "a", "b", "title"], "listed ids first, unlisted keep order");
    let t_id = title_id(&mut conn, &root, &tid);
    ok(&mut conn, &root, "reorder_columns", json!({"tableId": tid, "ids": [c, a, b, t_id]}));
    assert_eq!(keys(&mut conn, &root), vec!["c", "a", "b", "title"]);
    // row page properties follow the column order
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let pg = ok(&mut conn, &root, "page", json!({"id": r["page"]}));
    let names: Vec<&str> = pg["row_properties"].as_array().unwrap().iter().map(|p| p["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["c", "a", "b", "title"], "{pg}");
    // query/table columns follow the order too
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let cols: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["C", "A", "B", "Name"], "{t}");
    // unknown ids ignored, duplicates dropped
    ok(&mut conn, &root, "reorder_columns", json!({"tableId": tid, "ids": [b, "COL-nope", b]}));
    assert_eq!(keys(&mut conn, &root), vec!["b", "c", "a", "title"]);
    // order survives a fresh replay (sort_order is in the column ops)
    let root2 = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root2.join("log")).unwrap();
    fs::create_dir_all(root2.join("docs")).unwrap();
    for e in fs::read_dir(root.join("log")).unwrap().flatten() { fs::copy(e.path(), root2.join("log").join(e.file_name())).unwrap(); }
    let mut conn2 = db::open(&root2.join("local/index.sqlite")).unwrap();
    ok(&mut conn2, &root2, "ingest", json!({}));
    let t2 = ok(&mut conn2, &root2, "table", json!({"tableId": tid}));
    let keys2: Vec<&str> = t2["column_defs"].as_array().unwrap().iter().map(|d| d["key"].as_str().unwrap()).collect();
    assert_eq!(keys2, vec!["b", "c", "a", "title"], "order replays from the op log: {t2}");
    // updating a column (e.g. label or width in config) keeps its position and config
    ok(&mut conn, &root, "update_column", json!({"columnId": a, "label": "A2", "config": {"width": 220}}));
    ok(&mut conn, &root, "update_column", json!({"columnId": b, "label": "B2"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    let ks: Vec<&str> = defs.iter().map(|d| d["key"].as_str().unwrap()).collect();
    assert_eq!(ks, vec!["b", "c", "a", "title"], "labels updates keep positions: {t}");
    let adef = defs.iter().find(|d| d["key"] == "a").unwrap();
    assert_eq!(adef["config"]["width"], 220, "width stored in config: {adef}");
    assert_eq!(adef["label"], "A2");
    // option-list writes also keep the width/order
    let cid = adef["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column_option", json!({"columnId": cid, "name": "x", "color": "red"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    let ks: Vec<&str> = defs.iter().map(|d| d["key"].as_str().unwrap()).collect();
    assert_eq!(ks, vec!["b", "c", "a", "title"], "option write keeps position: {t}");
    let adef = defs.iter().find(|d| d["key"] == "a").unwrap();
    assert_eq!(adef["config"]["width"], 220, "option write keeps width: {adef}");
    assert_eq!(adef["config"]["options"][0]["name"], "x");
    // locked table rejects reorder
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "reorder_columns", "args": {"tableId": tid, "ids": [a]}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

fn title_id(conn: &mut rusqlite::Connection, root: &std::path::Path, tid: &str) -> String {
    let t = ok(conn, root, "table", json!({"tableId": tid}));
    t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "title").unwrap()["id"].as_str().unwrap().to_string()
}
