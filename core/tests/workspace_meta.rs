//! Workspace meta (`workspace.json`): pretty name, readonly flag, version.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use baseless_core::workspace;
use serde_json::{json, Value};
use std::fs;

fn tmp_root(name: &str) -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    let root = d.join(name);
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    root
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

#[test]
fn meta_of_missing_workspace_json_defaults_name_to_folder_basename() {
    let root = tmp_root("my-notes");
    let m = workspace::meta(&root);
    assert_eq!(m.name, "my-notes");
    assert!(!m.readonly);
    assert_eq!(m.version, None);
    assert!(!m.exists);
}

#[test]
fn meta_reads_workspace_json_fields() {
    let root = tmp_root("ws");
    fs::write(root.join("workspace.json"), r#"{"name":"Acme Research","readonly":true,"version":"0.1.0"}"#).unwrap();
    let m = workspace::meta(&root);
    assert_eq!(m.name, "Acme Research");
    assert!(m.readonly);
    assert_eq!(m.version.as_deref(), Some("0.1.0"));
    assert!(m.exists);
    assert!(workspace::is_readonly(&root));
}

#[test]
fn meta_invalid_json_falls_back_to_basename_and_not_readonly() {
    let root = tmp_root("broken");
    fs::write(root.join("workspace.json"), "{not json").unwrap();
    let m = workspace::meta(&root);
    assert_eq!(m.name, "broken");
    assert!(!m.readonly);
}

#[test]
fn ensure_meta_writes_name_and_keeps_readonly_false() {
    let root = tmp_root("fresh");
    let m = workspace::ensure_meta(&root, Some("Fresh Workspace")).unwrap();
    assert_eq!(m.name, "Fresh Workspace");
    assert!(!m.readonly);
    assert!(root.join("workspace.json").exists());
    let v: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(v["name"], "Fresh Workspace");
    assert_eq!(v["readonly"], false);
    // Existing meta is not overwritten.
    let again = workspace::ensure_meta(&root, Some("Other")).unwrap();
    assert_eq!(again.name, "Fresh Workspace");
    // Refuses a read-only workspace name change? ensure_meta only creates when absent.
}

#[test]
fn readonly_workspace_rejects_mutating_commands_but_allows_reads() {
    let root = tmp_root("ro");
    fs::write(root.join("workspace.json"), r#"{"name":"Read Only","readonly":true}"#).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();

    for (cmd, args) in [
        ("create", json!({"kind":"page","title":"X"})),
        ("save_page", json!({"id":"DOC-1","title":"X","body":"y"})),
        ("set_locked", json!({"kind":"page","id":"DOC-1","locked":true})),
        ("add_column", json!({"tableId":"TBL-1","key":"x"})),
        ("add_row", json!({"tableId":"TBL-1"})),
        ("set_cell", json!({"rowId":"ROW-1","key":"x","value":1})),
        ("delete_element", json!({"kind":"page","id":"DOC-1"})),
        ("rename_element", json!({"kind":"page","id":"DOC-1","title":"Y"})),
        ("duplicate_element", json!({"kind":"page","id":"DOC-1"})),
        ("move_element", json!({"kind":"page","id":"DOC-1","parent_id":null,"index":0})),
        ("set_icon", json!({"kind":"page","id":"DOC-1","icon":"x"})),
        ("store_asset", json!({"filename":"a.png","data_base64":"aGk="})),
        ("clean_orphaned_assets", json!({})),
        ("set_favorite", json!({"kind":"page","id":"DOC-1","favorite":true})),
    ] {
        let r = call(&mut conn, &root, json!({"id":1,"cmd":cmd,"args":args}));
        assert_eq!(r["ok"], false, "{cmd} must be rejected in readonly: {r}");
        assert!(r["error"].as_str().unwrap().contains("read-only"), "{cmd}: {r}");
    }

    // Reads still work.
    for cmd in ["ping", "ingest", "query", "sidebar", "tables", "search"] {
        let args = if cmd == "query" { json!({"sql":"SELECT 1 AS one"}) } else if cmd == "search" { json!({"query":"x"}) } else { json!({}) };
        let r = call(&mut conn, &root, json!({"id":1,"cmd":cmd,"args":args}));
        assert_eq!(r["ok"], true, "{cmd} should work in readonly: {r}");
    }
    // Export snapshot is allowed (read-only export).
    let dest = root.join("export");
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"export_snapshot","args":{"dest": dest.to_string_lossy()}}));
    assert_eq!(r["ok"], true, "{r}");
}

#[test]
fn normal_workspace_allows_mutations() {
    let root = tmp_root("rw");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"X"}}));
    assert_eq!(r["ok"], true, "{r}");
}
