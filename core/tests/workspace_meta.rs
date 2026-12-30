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

// ---- client note + broken check + rename + stats ----

#[test]
fn meta_tracks_last_client_and_write_client_notes_current_version() {
    let root = tmp_root("client");
    fs::write(root.join("workspace.json"), r#"{"name":"C","readonly":false,"last_client":"0.1.0"}"#).unwrap();
    let m = workspace::meta(&root);
    assert_eq!(m.last_client.as_deref(), Some("0.1.0"));
    // Recording the current client preserves name/readonly and updates last_client.
    workspace::touch_client(&root, "0.2.0").unwrap();
    let m = workspace::meta(&root);
    assert_eq!(m.name, "C");
    assert!(!m.readonly);
    assert_eq!(m.last_client.as_deref(), Some("0.2.0"));
    // Missing workspace.json: touch creates it (name from folder, readonly false, client set).
    let root2 = tmp_root("fresh2");
    workspace::touch_client(&root2, "0.2.0").unwrap();
    let m2 = workspace::meta(&root2);
    assert_eq!(m2.name, "fresh2");
    assert_eq!(m2.last_client.as_deref(), Some("0.2.0"));
}

#[test]
fn broken_check_flags_worse_than_simple_problems() {
    // Missing folder -> broken.
    let missing = tmp_root("gone");
    let b = workspace::check(&missing, "0.2.0");
    fs::remove_dir_all(&missing).unwrap();
    let b = workspace::check(&missing, "0.2.0");
    assert!(!b.exists, "missing folder does not exist: {b:?}");
    assert!(b.broken, "missing folder is broken: {b:?}");

    // Unparseable workspace.json -> broken.
    let bad = tmp_root("badjson");
    fs::write(bad.join("workspace.json"), "{not json").unwrap();
    let b = workspace::check(&bad, "0.2.0");
    assert!(b.exists && b.broken, "invalid json is broken: {b:?}");

    // last_client newer than the running app -> broken (can't be opened by this client).
    let newer = tmp_root("newer");
    fs::write(newer.join("workspace.json"), r#"{"name":"N","readonly":false,"last_client":"9.0.0"}"#).unwrap();
    let b = workspace::check(&newer, "0.2.0");
    assert!(b.exists && b.broken, "newer last_client is broken: {b:?}");
    assert!(b.reason.as_deref().unwrap_or("").contains("newer"), "{b:?}");

    // Same or older last_client (or absent) -> not broken.
    let ok = tmp_root("ok");
    fs::write(ok.join("workspace.json"), r#"{"name":"O","last_client":"0.1.0"}"#).unwrap();
    assert!(!workspace::check(&ok, "0.2.0").broken);
    let legacy = tmp_root("legacy");
    assert!(!workspace::check(&legacy, "0.2.0").broken, "missing workspace.json is a valid legacy folder");
    let _ = b;
}

#[test]
fn rename_preserves_last_client_and_readonly() {
    let root = tmp_root("ren");
    fs::write(root.join("workspace.json"), r#"{"name":"Old","readonly":true,"last_client":"0.1.0"}"#).unwrap();
    let m = workspace::set_name(&root, "New Name").unwrap();
    assert_eq!(m.name, "New Name");
    assert!(m.readonly);
    assert_eq!(m.last_client.as_deref(), Some("0.1.0"));
    let bad = workspace::set_name(&root, "  ");
    assert!(bad.is_err());
}

#[test]
fn stats_command_counts_pages_databases_rows_and_sizes() {
    let root = tmp_root("stats");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // 2 pages
    let mut call = |cmd: &str, args: Value| handle_request(&mut conn, &root, &json!({"id":1,"cmd":cmd,"args":args}));
    call("create", json!({"kind":"page","title":"One"}));
    call("create", json!({"kind":"page","title":"Two"}));
    // 1 database with 1 column and 2 rows
    let dbid = call("create", json!({"kind":"database","title":"DB"}))["result"]["id"].as_str().unwrap().to_string();
    call("ingest", json!({}));
    call("add_row", json!({"tableId": dbid, "fields":{"title":"a"}}));
    call("add_row", json!({"tableId": dbid, "fields":{"title":"b"}}));
    // one asset + one attachment file
    fs::create_dir_all(root.join("assets/ab")).unwrap();
    fs::write(root.join("assets/ab/a.bin"), vec![0u8; 100]).unwrap();
    fs::create_dir_all(root.join("attachments/cd")).unwrap();
    fs::write(root.join("attachments/cd/c.bin"), vec![0u8; 50]).unwrap();
    let r = call("workspace_stats", json!({}));
    assert_eq!(r["ok"], true, "{r}");
    let s = &r["result"];
    assert_eq!(s["pages"], 2, "{s}");
    assert_eq!(s["databases"], 1, "{s}");
    assert_eq!(s["rows"], 2, "{s}");
    assert_eq!(s["assets"], 1, "{s}");
    assert_eq!(s["attachments"], 1, "{s}");
    assert_eq!(s["asset_bytes"], 100, "{s}");
    assert_eq!(s["attachment_bytes"], 50, "{s}");
    assert!(s["log_segments"].as_u64().unwrap() >= 1, "{s}");
    assert!(s["log_bytes"].as_u64().unwrap() > 0, "{s}");
    assert!(s["path"].as_str().unwrap().ends_with("stats"), "{s}");
}

#[test]
fn set_readonly_command_toggles_workspace_readonly_and_blocks_mutations() {
    let root = tmp_root("toggle");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"set_workspace_readonly","args":{"readonly":true}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["readonly"], true, "{r}");
    assert!(workspace::is_readonly(&root));
    // mutating blocked
    let c = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"create","args":{"kind":"page","title":"X"}}));
    assert_eq!(c["ok"], false, "{c}");
    // toggling back is allowed even while read-only (it's a workspace meta command)
    let r = handle_request(&mut conn, &root, &json!({"id":3,"cmd":"set_workspace_readonly","args":{"readonly":false}}));
    assert_eq!(r["ok"], true, "{r}");
    assert!(!workspace::is_readonly(&root));
    let c = handle_request(&mut conn, &root, &json!({"id":4,"cmd":"create","args":{"kind":"page","title":"X"}}));
    assert_eq!(c["ok"], true, "{c}");
    // name preserved on toggle
    let n = handle_request(&mut conn, &root, &json!({"id":5,"cmd":"workspace_set_name","args":{"name":"Toggled"}}));
    assert_eq!(n["ok"], true, "{n}");
    handle_request(&mut conn, &root, &json!({"id":6,"cmd":"set_workspace_readonly","args":{"readonly":true}}));
    assert_eq!(workspace::meta(&root).name, "Toggled");
}

#[test]
fn workspace_icon_set_in_workspace_json_and_exposed_in_meta_and_info() {
    let root = tmp_root("iconws");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"set_icon","args":{"kind":"workspace","id":"","icon":"🚀","icon_color":"blue"}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["icon"], "🚀", "{r}");
    assert_eq!(r["result"]["icon_color"], "blue", "{r}");
    let m = workspace::meta(&root);
    assert_eq!(m.icon.as_deref(), Some("🚀"));
    assert_eq!(m.icon_color.as_deref(), Some("blue"));
    // Exposed via workspace_info too
    let info = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["result"]["icon"], "🚀", "{info}");
    assert_eq!(info["result"]["icon_color"], "blue", "{info}");
    // Toggling name/readonly preserves the icon
    handle_request(&mut conn, &root, &json!({"id":3,"cmd":"workspace_set_name","args":{"name":"Renamed"}}));
    assert_eq!(workspace::meta(&root).icon.as_deref(), Some("🚀"));
    // Clearing with icon:null removes the icon
    let c = handle_request(&mut conn, &root, &json!({"id":4,"cmd":"set_icon","args":{"kind":"workspace","id":"","icon":null}}));
    assert_eq!(c["ok"], true, "{c}");
    assert_eq!(workspace::meta(&root).icon, None);
    // A material icon survives too
    let mat = handle_request(&mut conn, &root, &json!({"id":5,"cmd":"set_icon","args":{"kind":"workspace","id":"","icon":"material:folder_special","icon_color":null}}));
    assert_eq!(mat["ok"], true, "{mat}");
    assert_eq!(workspace::meta(&root).icon.as_deref(), Some("material:folder_special"));
}

#[test]
fn workspace_mcp_policy_defaults_allowed_and_can_be_disallowed() {
    let root = tmp_root("mcpws");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    assert!(workspace::meta(&root).allow_mcp, "MCP defaults allowed unless workspace disallows");
    let r = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"workspace_set_mcp","args":{"allow_mcp":false}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["allow_mcp"], false);
    assert!(!workspace::mcp_allowed(&root));
    let info = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["result"]["allow_mcp"], false, "{info}");
    let v: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(v["allow_mcp"], false);
    let r = handle_request(&mut conn, &root, &json!({"id":3,"cmd":"workspace_set_mcp","args":{"allow_mcp":true}}));
    assert_eq!(r["result"]["allow_mcp"], true);
    assert!(workspace::mcp_allowed(&root));
}

#[test]
fn workspace_mcp_write_policy_defaults_disabled_and_can_be_enabled() {
    let root = tmp_root("mcpwritews");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    assert!(!workspace::meta(&root).allow_mcp_writes, "MCP writes default off");
    let r = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"workspace_set_mcp_writes","args":{"allow_mcp_writes":true}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["allow_mcp_writes"], true);
    assert!(workspace::mcp_writes_allowed(&root));
    let info = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["result"]["allow_mcp_writes"], true, "{info}");
    let v: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(v["allow_mcp_writes"], true);
    let r = handle_request(&mut conn, &root, &json!({"id":3,"cmd":"workspace_set_mcp_writes","args":{"allow_mcp_writes":false}}));
    assert_eq!(r["result"]["allow_mcp_writes"], false);
    assert!(!workspace::mcp_writes_allowed(&root));
}

#[test]
fn workspace_web_policy_defaults_off_and_requires_allow_web_for_writes() {
    let root = tmp_root("webws");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    assert!(!workspace::web_allowed(&root), "web sharing defaults off");
    assert!(!workspace::web_writes_allowed(&root), "web writes default off");
    let bad = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"workspace_set_web_writes","args":{"allow_web_writes":true}}));
    assert_eq!(bad["ok"], false, "writes require allow_web first: {bad}");
    let r = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"workspace_set_web","args":{"allow_web":true}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["allow_web"], true);
    assert_eq!(r["result"]["allow_web_writes"], false);
    let w = handle_request(&mut conn, &root, &json!({"id":3,"cmd":"workspace_set_web_writes","args":{"allow_web_writes":true}}));
    assert_eq!(w["ok"], true, "{w}");
    assert!(workspace::web_writes_allowed(&root));
    let info = handle_request(&mut conn, &root, &json!({"id":4,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["result"]["allow_web"], true, "{info}");
    assert_eq!(info["result"]["allow_web_writes"], true, "{info}");
    // Disabling allow_web also clears write permission.
    let off = handle_request(&mut conn, &root, &json!({"id":5,"cmd":"workspace_set_web","args":{"allow_web":false}}));
    assert_eq!(off["result"]["allow_web"], false);
    assert_eq!(off["result"]["allow_web_writes"], false);
    assert!(!workspace::web_writes_allowed(&root));
}
