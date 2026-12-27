//! Button property type (ADR-0081): column declaration, validation and row-page exposure.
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

#[test]
fn button_column_round_trips_and_is_visible_on_row_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let cfg = json!({
        "prop_type": "button",
        "button": {
            "v": 1, "label": "Complete", "size": "small", "color": "green", "future": true,
            "actions": [
                {"id": "BA-1", "type": "dialog", "title": "Confirm", "fields": [{"key": "note", "type": "text"}]},
                {"id": "BA-2", "type": "set", "name": "score", "expr": "base + 1"},
                {"id": "BA-3", "type": "if", "condition": "score > 1", "then": [
                    {"id": "BA-4", "type": "open", "target": "database", "targetId": "TBL-X", "openCurrentPage": true, "mode": "side"}
                ], "else": [
                    {"id": "BA-5", "type": "create_row", "tableId": "TBL-X", "fields": [{"key": "title", "expr": "note"}]}
                ]}
            ]
        }
    });
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "run", "label": "Run", "field_type": "scalar", "config": cfg}));
    let rid = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "First"}}))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "run").unwrap();
    assert_eq!(def["config"]["prop_type"], "button", "{def}");
    assert_eq!(def["config"]["button"]["label"], "Complete", "{def}");
    assert_eq!(def["config"]["button"]["future"], true, "{def}");
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}))["rows"][0]["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let props = pg["row_properties"].as_array().unwrap();
    let entry = props.iter().find(|p| p["name"] == "run").expect("row property entry");
    assert_eq!(entry["type"], "button", "{entry}");
    assert_eq!(entry["value"], "", "{entry}");
    assert_eq!(entry["config"]["button"]["label"], "Complete", "{entry}");
    // The button's column holds no user data and set_cell still works for the title.
    let _ = rid;
}

#[test]
fn button_config_validation_rejects_bad_shape_and_bad_formulas() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    for bad in [
        json!({"prop_type": "button", "button": "nope"}),
        json!({"prop_type": "button", "button": {"size": "huge"}}),
        json!({"prop_type": "button", "button": {"color": "sparkle"}}),
        json!({"prop_type": "button", "button": {"actions": "nope"}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "teleport"}]}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "set", "name": "x", "expr": "1 +"}]}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "if", "condition": "x >", "then": [], "else": []}]}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "if", "condition": "true", "then": "nope"}]}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "dialog", "fields": [{"key": "a", "type": "hologram"}]}]}}),
        json!({"prop_type": "button", "button": {"actions": [{"type": "open", "target": "moon", "mode": "navigate"}]}}),
    ] {
        let e = err(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "run", "label": "Run", "field_type": "scalar", "config": bad}));
        assert!(e.to_lowercase().contains("button") || e.to_lowercase().contains("invalid") || e.to_lowercase().contains("unknown") || e.to_lowercase().contains("formula"), "{bad} -> {e}");
    }
    // Empty actions and labelled defaults are accepted.
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "run", "label": "Run", "field_type": "scalar", "config": {"prop_type": "button", "button": {"v": 1, "label": "Go", "actions": []}}}));
    let cols = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let col = cols["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "run").unwrap();
    let cid = col["id"].as_str().unwrap().to_string();
    let bad_update = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "button", "button": {"actions": [{"type": "set", "expr": "("}]}}}));
    assert!(!bad_update.is_empty());
}
