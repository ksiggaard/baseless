//! Workspace Home config: dynamic Home space enabled/configured in
//! workspace.json with pinned pages/database rows and section toggles.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    fs::write(d.join("workspace.json"), "{\n  \"name\": \"Acme\",\n  \"readonly\": false,\n  \"custom\": \"keep\"\n}\n").unwrap();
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
fn home_defaults_off_and_set_home_persists_toggles_and_pins() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["home"]["enabled"], false, "{info}");
    assert_eq!(info["home"]["pinned"], json!([]));
    assert_eq!(info["home"]["show_recent"], true);
    assert_eq!(info["home"]["show_dates"], true);
    assert_eq!(info["home"]["show_insights"], true);
    assert_eq!(info["home"]["show_pinned"], true);
    let home = ok(&mut conn, &root, "workspace_set_home", json!({
        "enabled": true, "show_dates": false,
        "pinned": [
            {"kind": "page", "id": "DOC-1"},
            {"kind": "row", "id": "ROW-1", "table_id": "TBL-1"},
            {"kind": "page", "id": "DOC-1"}
        ]
    }))["home"].clone();
    assert_eq!(home["enabled"], true);
    assert_eq!(home["show_dates"], false);
    assert_eq!(home["pinned"].as_array().unwrap().len(), 2, "duplicates collapse: {home}");
    assert_eq!(home["pinned"][0], json!({"kind": "page", "id": "DOC-1"}));
    assert_eq!(home["pinned"][1], json!({"kind": "row", "id": "ROW-1", "table_id": "TBL-1"}));
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["home"], home);
    // Partial update keeps existing fields/pins; other workspace.json fields stay.
    let home = ok(&mut conn, &root, "workspace_set_home", json!({"show_recent": false}))["home"].clone();
    assert_eq!(home["enabled"], true);
    assert_eq!(home["show_recent"], false);
    assert_eq!(home["pinned"].as_array().unwrap().len(), 2);
    let disk: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(disk["name"], "Acme");
    assert_eq!(disk["custom"], "keep");
    assert_eq!(disk["home"]["enabled"], true);
}

#[test]
fn set_home_validates_shapes_and_is_allowed_in_read_only_workspaces() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    for bad in [
        json!({"enabled": "yes"}),
        json!({"pinned": "nope"}),
        json!({"pinned": [{"kind": "moon", "id": "X"}]}),
        json!({"pinned": [{"kind": "page", "id": ""}]}),
        json!({"pinned": [{"kind": "row", "id": "ROW-1", "table_id": 5}]}),
    ] {
        let e = err(&mut conn, &root, "workspace_set_home", bad);
        assert!(!e.is_empty());
    }
    fs::write(root.join("workspace.json"), "{\n  \"name\": \"Read only\",\n  \"readonly\": true\n}\n").unwrap();
    let home = ok(&mut conn, &root, "workspace_set_home", json!({"enabled": true}))["home"].clone();
    assert_eq!(home["enabled"], true);
}
