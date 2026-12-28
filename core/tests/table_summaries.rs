//! Table column summaries config: saved views and the database "All rows"
//! carry a column-key -> aggregation map.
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
fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value { handle_request(conn, root, &req) }
fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}
fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} unexpectedly succeeded: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "points", "label": "Points", "field_type": "scalar", "config": {"prop_type": "number"}}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "status", "label": "Status", "field_type": "scalar", "config": {"prop_type": "select", "options": []}}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "done", "label": "Done", "field_type": "scalar", "config": {"prop_type": "checkbox"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "A", "points": 10, "status": "Open", "done": true}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "B", "points": 20, "status": "Done", "done": false}}));
    tid
}

#[test]
fn summaries_round_trip_on_views_and_all_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let cfg = json!({"points": "sum", "status": "unique", "done": "percent_checked"});

    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Table", "layout": "table", "summaries": cfg
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["summaries"], cfg, "upsert_view returns summaries: {v}");

    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["summaries"], cfg, "views lists summaries: {found}");

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["summaries"], cfg, "table returns active view summaries: {t}");
    let tv = t["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap();
    assert_eq!(tv["summaries"], cfg);

    // Renaming and switching layout keep the summary config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Tasks Table"}));
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "list"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "list");
    assert_eq!(t["summaries"], cfg, "layout switch keeps summaries: {t}");

    // null clears.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": null}));
    assert!(cleared["summaries"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["summaries"].is_null());

    // All pages config via set_view_options; fresh replay keeps both.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": cfg}));
    let dbview = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "summaries": cfg
    }));
    assert_eq!(dbview["summaries"], cfg, "{dbview}");
    let t_all = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": null}));
    assert_eq!(t_all["summaries"], cfg);
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t2["summaries"], cfg, "fresh replay keeps view summaries: {t2}");
    let dbv2 = ok(&mut fresh, &root, "set_view_options", json!({"kind": "database", "id": tid}));
    assert_eq!(dbv2["summaries"], cfg, "fresh replay keeps All pages summaries: {dbv2}");
}

#[test]
fn summary_config_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Table", "layout": "table"}))["id"].as_str().unwrap().to_string();

    for bad in [
        json!([]),
        json!("sum"),
        json!({"points": "sum"}).as_object().map(|_| json!({"points": "nope"})).unwrap(),
        json!({"": "sum"}),
        json!({"  ": "unique"}),
        json!({"points": 1}),
        json!({"points": ""}),
    ] {
        let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": bad}));
        assert!(e.contains("summaries"), "{bad} -> {e}");
    }
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "summaries": {"points": "bogus"}}));
    assert!(e.contains("summaries"), "{e}");

    // Empty object is valid (no active summaries); it serializes as {}.
    let empty = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": {}}));
    assert_eq!(empty["summaries"], json!({}));
}

#[test]
fn view_summaries_win_over_all_rows_and_plain_views_do_not_inherit() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "summaries": {"points": "avg"}
    }));
    let view_cfg = json!({"status": "filled"});
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Summary view", "layout": "table", "summaries": view_cfg
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["summaries"], view_cfg, "active view summaries win: {t}");

    let plain = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Plain", "layout": "table"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": plain}));
    let t2 = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(t2["summaries"].is_null(), "plain view never inherits database summaries: {t2}");
}

#[test]
fn summary_writes_respect_locks_and_readonly_workspace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Table", "layout": "table"}))["id"].as_str().unwrap().to_string();
    let cfg = json!({"points": "sum"});
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": cfg}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "summaries": cfg}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    fs::write(root.join("workspace.json"), "{\"name\":\"x\",\"readonly\":true}").unwrap();
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "summaries": cfg}));
    assert!(e.to_lowercase().contains("read-only") || e.to_lowercase().contains("readonly"), "{e}");
}
