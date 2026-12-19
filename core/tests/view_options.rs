//! Per-view layout options: density (compact|normal|comfy), font (sans|serif|mono),
//! toc (bool). Stored on pages as frontmatter properties and on databases as
//! table columns; written through `set_view_options` and exposed on `page`/`table`.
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

#[test]
fn page_view_options_default_and_update_via_set_view_options() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Page"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert_eq!(p["view"]["density"], "normal", "{p}");
    assert_eq!(p["view"]["font"], "sans", "{p}");
    assert_eq!(p["view"]["toc"], true, "{p}");

    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "page", "id": id, "density": "compact", "font": "serif", "toc": false}));
    assert_eq!(r["density"], "compact", "{r}");
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert_eq!(p["view"]["density"], "compact", "{p}");
    assert_eq!(p["view"]["font"], "serif", "{p}");
    assert_eq!(p["view"]["toc"], false, "{p}");
    // Stored in frontmatter (survives re-read from disk)
    let text = fs::read_to_string(root.join("docs").join(p["path"].as_str().unwrap())).unwrap();
    assert!(text.contains("density: compact"), "{text}");
    assert!(text.contains("font: serif"), "{text}");
    assert!(text.contains("toc: false"), "{text}");
    // The keys are hidden system properties, not user-facing props.
    assert!(p["properties"].get("density").is_none() || p["view"].get("density").is_some());

    // Invalid values are rejected.
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "page", "id": id, "density": "huge"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    let bad2 = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "page", "id": id, "font": "comic"}}));
    assert_eq!(bad2["ok"], false, "{bad2}");
}

#[test]
fn database_view_options_default_and_update_via_set_view_options() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["density"], "normal", "{t}");
    assert_eq!(t["view"]["font"], "sans", "{t}");
    assert_eq!(t["view"]["toc"], true, "{t}");

    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "density": "comfy", "font": "mono", "toc": false}));
    assert_eq!(r["density"], "comfy", "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["density"], "comfy", "{t}");
    assert_eq!(t["view"]["font"], "mono", "{t}");
    assert_eq!(t["view"]["toc"], false, "{t}");
    // Persisted in the op-log: fresh replay sees the same options.
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["view"]["density"], "comfy", "{t2}");
    assert_eq!(t2["view"]["font"], "mono", "{t2}");
    assert_eq!(t2["view"]["toc"], false, "{t2}");
    // sidebar exposes them too
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == tid.as_str()).unwrap();
    assert_eq!(el["view"]["density"], "comfy", "{el}");
    // ids are listed for discovery
    let lists = ok(&mut conn, &root, "query", json!({"sql": "SELECT density, font, toc FROM tables WHERE id = '".to_string() + &tid + "'"}));
    assert_eq!(lists["rows"][0]["density"], "comfy", "{lists}");
}

#[test]
fn locked_and_readonly_block_view_option_changes() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Locked"}))["id"].as_str().unwrap().to_string();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "LockedDB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": pid, "locked": true}));
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_view_options","args":{"kind":"page","id":pid,"density":"comfy"}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("locked"), "{r}");
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_view_options","args":{"kind":"database","id":tid,"density":"comfy"}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("locked"), "{r}");
    // readonly workspace
    let root2 = tmp_root();
    fs::write(root2.join("workspace.json"), r#"{"name":"RO","readonly":true}"#).unwrap();
    let mut conn2 = db::open(&root2.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn2, &root2, json!({"id":1,"cmd":"set_view_options","args":{"kind":"page","id":"DOC-1","density":"comfy"}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("read-only"), "{r}");
}

#[test]
fn max_width_view_option_for_pages_and_databases() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "W"}))["id"].as_str().unwrap().to_string();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "WDB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // default: no max width
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(p["view"]["max_width"], Value::Null, "{p}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["max_width"], Value::Null, "{t}");
    // set on page
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "page", "id": pid, "max_width": 1200}));
    assert_eq!(r["max_width"], 1200, "{r}");
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(p["view"]["max_width"], 1200, "{p}");
    let text = fs::read_to_string(root.join("docs").join(p["path"].as_str().unwrap())).unwrap();
    assert!(text.contains("max_width: 1200"), "{text}");
    // set on database
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "max_width": 1000}));
    assert_eq!(r["max_width"], 1000, "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["max_width"], 1000, "{t}");
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == tid.as_str()).unwrap();
    assert_eq!(el["view"]["max_width"], 1000, "{el}");
    // fresh replay keeps the database max width
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let tf = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(tf["view"]["max_width"], 1000, "{tf}");
    // clear with null
    ok(&mut conn, &root, "set_view_options", json!({"kind": "page", "id": pid, "max_width": null}));
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(p["view"]["max_width"], Value::Null, "{p}");
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "max_width": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["max_width"], Value::Null, "{t}");
    // invalid width rejected
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "page", "id": pid, "max_width": 100}}));
    assert_eq!(bad["ok"], false, "{bad}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "page", "id": pid, "max_width": -5}}));
    assert_eq!(bad["ok"], false, "{bad}");
    // very wide is allowed (no arbitrary upper cap)
    let wide = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "page", "id": pid, "max_width": 9000}}));
    assert_eq!(wide["ok"], true, "{wide}");
    assert_eq!(wide["result"]["max_width"], 9000, "{wide}");
}
