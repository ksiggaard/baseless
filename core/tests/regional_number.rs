//! Regional settings (workspace.json) and number column format validation.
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
fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} should fail: {r}");
    r["error"].as_str().unwrap().to_string()
}

#[test]
fn regional_settings_defaults_update_and_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // defaults
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["regional"], json!({
        "decimal": ".", "thousands": ",", "date_format": "iso", "week_start": 1, "time24": true
    }), "{info}");
    // update partial fields; anything omitted keeps
    let r = ok(&mut conn, &root, "workspace_set_regional", json!({"decimal": ",", "thousands": ".", "date_format": "euro", "week_start": 0, "time24": false}));
    assert_eq!(r["regional"], json!({"decimal": ",", "thousands": ".", "date_format": "euro", "week_start": 0, "time24": false}));
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["regional"]["decimal"], ",");
    assert_eq!(info["regional"]["week_start"], 0);
    // partial update keeps the rest
    let r = ok(&mut conn, &root, "workspace_set_regional", json!({"time24": true}));
    assert_eq!(r["regional"]["time24"], true);
    assert_eq!(r["regional"]["decimal"], ",");
    // persisted to workspace.json as `regional`
    let doc: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(doc["regional"]["date_format"], "euro");
    // validation
    let e = err(&mut conn, &root, "workspace_set_regional", json!({"decimal": ";", "thousands": "."}));
    assert!(e.contains("decimal"), "{e}");
    let e = err(&mut conn, &root, "workspace_set_regional", json!({"decimal": ".", "thousands": "."}));
    assert!(e.contains("thousands"), "{e}");
    let e = err(&mut conn, &root, "workspace_set_regional", json!({"date_format": "mayan"}));
    assert!(e.contains("date_format"), "{e}");
    let e = err(&mut conn, &root, "workspace_set_regional", json!({"week_start": 3}));
    assert!(e.contains("week_start"), "{e}");
    // separators: thousands may be "", " ", ".", ",", "'" or "_"? allow none + common; decimal only . or ,
    let r = ok(&mut conn, &root, "workspace_set_regional", json!({"decimal": ".", "thousands": " "}));
    assert_eq!(r["regional"]["thousands"], " ");
    let r = ok(&mut conn, &root, "workspace_set_regional", json!({"thousands": ""}));
    assert_eq!(r["regional"]["thousands"], "");
    // fresh reopen reads from workspace.json
    let info2 = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info2["regional"]["thousands"], "");
}

#[test]
fn number_format_config_validation_on_columns() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "N"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let col = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "price", "label": "Price", "field_type": "scalar",
        "config": {"prop_type": "number", "number": {"decimals": 2, "thousands": true, "style": "plain", "prefix": "$", "suffix": " DKK"}}}));
    let cid = col["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|c| c["id"] == cid).unwrap();
    assert_eq!(def["config"]["number"], json!({"decimals": 2, "thousands": true, "style": "plain", "prefix": "$", "suffix": " DKK"}));
    // percent style allowed, decimals null allowed
    ok(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"decimals": null, "style": "percent"}}}));
    // validation
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"decimals": 9}}}));
    assert!(e.contains("decimals"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"style": "fancy"}}}));
    assert!(e.contains("style"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"prefix": 5}}}));
    assert!(e.contains("prefix"), "{e}");
    // absent number config keeps legacy configs valid
    ok(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number"}}));
}

#[test]
fn number_format_bar_donut_max_and_conditional_rules_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "N"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let col = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "load", "label": "Load", "field_type": "scalar",
        "config": {"prop_type": "number", "number": {
            "style": "bar", "max": 10, "decimals": 1, "prefix": "", "suffix": "",
            "rules": [
                {"op": ">=", "value": 8, "color": "red"},
                {"op": ">=", "value": 5, "color": "orange"},
                {"op": "<", "value": 5, "color": "green"}
            ]
        }}}));
    let cid = col["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|c| c["id"] == cid).unwrap();
    assert_eq!(def["config"]["number"]["style"], "bar");
    assert_eq!(def["config"]["number"]["max"], 10);
    assert_eq!(def["config"]["number"]["rules"].as_array().unwrap().len(), 3);
    // donut style also allowed (max required for bar/donut? validate max positive when present; optional default 100)
    ok(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"style": "donut", "max": 100}}}));
    // style validation
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"style": "gauge"}}}));
    assert!(e.contains("style"), "{e}");
    // max validation
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"style": "bar", "max": 0}}}));
    assert!(e.contains("max"), "{e}");
    // rules validation
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"rules": [{"op": "~", "value": 1, "color": "red"}]}}}));
    assert!(e.contains("op"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"rules": [{"op": ">", "value": "x", "color": "red"}]}}}));
    assert!(e.contains("value"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"rules": [{"op": ">", "value": 1, "color": ""}]}}}));
    assert!(e.contains("color"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "config": {"prop_type": "number", "number": {"rules": "nope"}}}));
    assert!(e.contains("rules"), "{e}");
}
