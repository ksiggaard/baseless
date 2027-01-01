//! Read-only MCP server: access gates, recent-workspace listing/switching and
//! read tools.
use baseless_core::mcp::{McpOptions, McpServer, is_readonly_sql};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

fn workspace(base: &std::path::Path, folder: &str, name: &str, allow_mcp: Option<bool>, doc_text: &str) -> PathBuf {
    let root = base.join(folder);
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    let mut meta = json!({"name": name, "readonly": false});
    if let Some(a) = allow_mcp { meta["allow_mcp"] = json!(a); }
    fs::write(root.join("workspace.json"), serde_json::to_string_pretty(&meta).unwrap()).unwrap();
    fs::write(root.join("docs/DOC-1.md"), format!("---\nid: DOC-1\ntitle: {name} Note\n---\n{doc_text}\n")).unwrap();
    root
}

fn call(server: &mut McpServer, method: &str, params: Value) -> Value {
    server.handle(&json!({"jsonrpc":"2.0","id":1,"method":method,"params":params})).expect("response")
}

fn tool(server: &mut McpServer, name: &str, args: Value) -> (bool, String) {
    let r = call(server, "tools/call", json!({"name": name, "arguments": args}));
    let res = &r["result"];
    let is_error = res.get("isError").and_then(|v| v.as_bool()).unwrap_or(false);
    let text = res["content"][0]["text"].as_str().unwrap_or("").to_string();
    (is_error, text)
}

fn write_recents(file: &std::path::Path, roots: &[&PathBuf]) {
    let arr: Vec<Value> = roots.iter().map(|r| json!({"root": r.to_string_lossy()})).collect();
    fs::write(file, serde_json::to_string(&Value::Array(arr)).unwrap()).unwrap();
}

#[test]
fn mcp_is_off_by_default_and_workspace_disallow_blocks_access() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha secret");
    let b = workspace(&base, "b", "Beta", Some(false), "beta secret");
    let recents = base.join("recents.json");
    write_recents(&recents, &[&a, &b]);

    // Missing prefs file means off (default).
    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(recents.clone()), app_prefs: Some(base.join("prefs.json")), index: None, active_file: None });
    assert_eq!(call(&mut s, "initialize", json!({"protocolVersion":"2024-11-05"}))["result"]["serverInfo"]["name"], "baseless-mcp");
    let (err, text) = tool(&mut s, "list_workspace", json!({}));
    assert!(err, "{text}");
    assert!(text.contains("disabled in Baseless Settings"), "{text}");

    // App enabled: workspace A works, workspace B (allow_mcp:false) is blocked.
    fs::write(base.join("prefs.json"), r#"{"mcpEnabled":true}"#).unwrap();
    let (err, text) = tool(&mut s, "list_workspace", json!({}));
    assert!(!err, "{text}");
    assert!(text.contains("Alpha"), "{text}");
    let mut blocked = McpServer::new(McpOptions { root: Some(b.clone()), recents: Some(recents.clone()), app_prefs: Some(base.join("prefs.json")), index: None, active_file: None });
    let (err, text) = tool(&mut blocked, "list_workspace", json!({}));
    assert!(err, "{text}");
    assert!(text.contains("allow_mcp: false"), "{text}");
    let (err, text) = tool(&mut blocked, "read_page", json!({"id":"DOC-1"}));
    assert!(err && !text.contains("beta secret"), "{text}");
}

#[test]
fn mcp_lists_allowed_recent_workspaces_and_switches_only_the_session() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha body");
    let b = workspace(&base, "b", "Beta", None, "beta body");
    let c = workspace(&base, "c", "Blocked", Some(false), "blocked body");
    let recents = base.join("recents.json");
    write_recents(&recents, &[&a, &b, &c]);
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(recents.clone()), app_prefs: Some(prefs.clone()), index: None, active_file: None });

    let (err, text) = tool(&mut s, "list_workspaces", json!({}));
    assert!(!err, "{text}");
    let v: Value = serde_json::from_str(&text).unwrap();
    let list = v["workspaces"].as_array().unwrap();
    assert_eq!(list.len(), 2, "blocked workspace hidden: {text}");
    assert!(list.iter().any(|w| w["name"] == "Alpha" && w["current"] == true), "{text}");
    assert!(list.iter().any(|w| w["name"] == "Beta" && w["current"] == false), "{text}");
    assert!(!text.contains("Blocked"), "{text}");

    // Switch to Beta; read page comes from Beta.
    let (err, text) = tool(&mut s, "switch_workspace", json!({"root": b.to_string_lossy()}));
    assert!(!err, "{text}");
    assert!(text.contains("Beta"), "{text}");
    let (err, text) = tool(&mut s, "read_page", json!({"id":"DOC-1"}));
    assert!(!err, "{text}");
    assert!(text.contains("beta body") && !text.contains("alpha body"), "{text}");
    // Switching to a disallowed workspace is rejected and keeps Beta active.
    let (err, text) = tool(&mut s, "switch_workspace", json!({"root": c.to_string_lossy()}));
    assert!(err, "{text}");
    let (_, text) = tool(&mut s, "read_page", json!({"id":"DOC-1"}));
    assert!(text.contains("beta body"), "{text}");
    // Switching to an arbitrary path not in recents is rejected.
    let (err, _) = tool(&mut s, "switch_workspace", json!({"root": base.to_string_lossy()}));
    assert!(err);
    // Switch to A works too.
    let (err, _) = tool(&mut s, "switch_workspace", json!({"root": a.to_string_lossy()}));
    assert!(!err);
}

#[test]
fn mcp_exposes_read_tools_and_rejects_mutating_sql() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha pineapple body");
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(base.join("none.json")), app_prefs: Some(prefs), index: None, active_file: None });

    let list = call(&mut s, "tools/list", json!({}));
    let names: Vec<&str> = list["result"]["tools"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).collect();
    for n in ["list_workspaces", "switch_workspace", "list_workspace", "search_workspace", "read_page", "read_database", "query_sql"] {
        assert!(names.contains(&n), "missing {n}: {names:?}");
    }
    let (err, text) = tool(&mut s, "search_workspace", json!({"query":"pineapple"}));
    assert!(!err && text.contains("Alpha"), "{text}");
    let (err, text) = tool(&mut s, "read_page", json!({"id":"DOC-1"}));
    assert!(!err && text.contains("alpha pineapple body"), "{text}");
    let (err, text) = tool(&mut s, "query_sql", json!({"sql":"SELECT title FROM doc_ref"}));
    assert!(!err && text.contains("Alpha Note"), "{text}");
    let (err, text) = tool(&mut s, "query_sql", json!({"sql":"DELETE FROM doc_ref"}));
    assert!(err && text.contains("read-only"), "{text}");
    let (err, text) = tool(&mut s, "query_sql", json!({"sql":"SELECT 1; DROP TABLE doc_ref"}));
    assert!(err && text.contains("read-only"), "{text}");
    assert!(!is_readonly_sql("INSERT INTO doc_ref VALUES (1)"));
    // File was not changed by MCP reads.
    assert!(fs::read_to_string(a.join("docs/DOC-1.md")).unwrap().contains("alpha pineapple body"));
}


#[test]
fn mcp_defaults_to_last_active_workspace_when_no_root_argument() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "active alpha body");
    let active = base.join("active.json");
    fs::write(&active, json!({"root": a.to_string_lossy()}).to_string()).unwrap();
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    let mut s = McpServer::new(McpOptions { root: None, recents: Some(base.join("none.json")), app_prefs: Some(prefs), index: None, active_file: Some(active) });
    let (err, text) = tool(&mut s, "read_page", json!({"id":"DOC-1"}));
    assert!(!err && text.contains("active alpha body"), "{text}");
}

#[test]
fn mcp_hides_private_items_and_blocks_direct_access_and_sql() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha public body");
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    // Add a private page and a public database with a private row page.
    fs::write(a.join("docs/DOC-PRIV.md"), "---\nid: DOC-PRIV\ntitle: Secret Pineapple\nprivate: true\n---\nprivate pineapple body\n").unwrap();
    let mut conn = baseless_core::db::open(&a.join("local/index.sqlite")).unwrap();
    let mk = |conn: &mut rusqlite::Connection, cmd: &str, args: Value| -> Value {
        let r = baseless_core::protocol::handle_request(conn, &a, &json!({"id":1,"cmd":cmd,"args":args}));
        assert_eq!(r["ok"], true, "{r}");
        r["result"].clone()
    };
    let db = mk(&mut conn, "create", json!({"kind":"database","title":"Public DB"}))["id"].as_str().unwrap().to_string();
    mk(&mut conn, "ingest", json!({}));
    let row = mk(&mut conn, "add_row", json!({"tableId":db,"fields":{"title":"public row"}}));
    let row_page = row["page"].as_str().unwrap().to_string();
    mk(&mut conn, "set_private", json!({"kind":"page","id":row_page,"private":true}));
    mk(&mut conn, "ingest", json!({}));

    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(base.join("none.json")), app_prefs: Some(prefs), index: None, active_file: None });
    let (err, text) = tool(&mut s, "list_workspace", json!({}));
    assert!(!err, "{text}");
    assert!(text.contains("Alpha Note") && text.contains("Public DB"), "{text}");
    assert!(!text.contains("Secret Pineapple") && !text.contains("DOC-PRIV"), "{text}");

    let (err, text) = tool(&mut s, "read_page", json!({"id":"DOC-PRIV"}));
    assert!(err, "{text}");
    assert!(!text.contains("private pineapple"), "{text}");
    let (err, text) = tool(&mut s, "search_workspace", json!({"query":"pineapple"}));
    assert!(!err, "{text}");
    assert!(!text.contains("Secret Pineapple") && !text.contains("private pineapple"), "{text}");
    let (err, text) = tool(&mut s, "read_database", json!({"tableId":db}));
    assert!(!err, "{text}");
    assert!(!text.contains("public row") && !text.contains(&row_page), "{text}");
    let (err, text) = tool(&mut s, "read_page", json!({"id":row_page}));
    assert!(err, "{text}");
    let (err, text) = tool(&mut s, "query_sql", json!({"sql":"SELECT id, title FROM doc_ref"}));
    assert!(err && text.contains("private items"), "{text}");
}

fn set_ws_flag(root: &std::path::Path, key: &str, value: bool) {
    let path = root.join("workspace.json");
    let mut v: Value = serde_json::from_str(&fs::read_to_string(&path).unwrap_or_else(|_| "{}".into())).unwrap_or_else(|_| json!({}));
    v[key] = json!(value);
    fs::write(path, serde_json::to_string_pretty(&v).unwrap()).unwrap();
}

#[test]
fn mcp_exposes_extended_read_tools_and_refreshes_without_full_rebuild() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha body");
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    // Add a database and a saved view through the core protocol.
    let mut conn = baseless_core::db::open(&a.join("local/index.sqlite")).unwrap();
    let mk = |conn: &mut rusqlite::Connection, cmd: &str, args: Value| -> Value {
        let r = baseless_core::protocol::handle_request(conn, &a, &json!({"id":1,"cmd":cmd,"args":args}));
        assert_eq!(r["ok"], true, "{r}");
        r["result"].clone()
    };
    let dbid = mk(&mut conn, "create", json!({"kind":"database","title":"Tasks"}))["id"].as_str().unwrap().to_string();
    let _ = mk(&mut conn, "ingest", json!({}));
    let vid = mk(&mut conn, "upsert_view", json!({"tableId":dbid,"name":"Open"}))["id"].as_str().unwrap().to_string();
    drop(conn);

    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(base.join("none.json")), app_prefs: Some(prefs), index: None, active_file: None });
    let list = call(&mut s, "tools/list", json!({}));
    let names: Vec<&str> = list["result"]["tools"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).collect();
    for n in ["list_library", "media_library", "list_views", "read_view", "workspace_stats", "database_health", "workspace_migrations"] {
        assert!(names.contains(&n), "missing read tool {n}: {names:?}");
    }
    let (err, text) = tool(&mut s, "list_library", json!({}));
    assert!(!err && text.contains("Alpha Note"), "{text}");
    let (err, text) = tool(&mut s, "media_library", json!({}));
    assert!(!err && text.contains("items"), "{text}");
    let (err, text) = tool(&mut s, "list_views", json!({"tableId": dbid}));
    assert!(!err && text.contains("Open"), "{text}");
    let (err, text) = tool(&mut s, "read_view", json!({"viewId": vid}));
    assert!(!err && text.contains("Open"), "{text}");
    let (err, text) = tool(&mut s, "workspace_stats", json!({}));
    assert!(!err && text.contains("pages"), "{text}");
    let (err, text) = tool(&mut s, "database_health", json!({}));
    assert!(!err && text.contains("score"), "{text}");
    let (err, text) = tool(&mut s, "workspace_migrations", json!({}));
    assert!(!err, "{text}");

    // External page edit is picked up by read/search without a full-search-rebuild ingest.
    fs::write(a.join("docs/DOC-2.md"), "---\nid: DOC-2\ntitle: External\n---\nexternal mango body\n").unwrap();
    let (err, text) = tool(&mut s, "search_workspace", json!({"query":"mango"}));
    assert!(!err && text.contains("External"), "{text}");
}

#[test]
fn mcp_write_tools_need_global_and_workspace_opt_in_confirmations_and_respect_privacy() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha body");
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(base.join("none.json")), app_prefs: Some(prefs.clone()), index: None, active_file: None });

    // Global writes off by default: write tools are not listed and calls fail.
    let names = |s: &mut McpServer| -> Vec<String> {
        call(s, "tools/list", json!({}))["result"]["tools"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str().map(str::to_string)).collect()
    };
    assert!(!names(&mut s).contains(&"create_page".to_string()));
    let (err, text) = tool(&mut s, "create_page", json!({"title":"Nope"}));
    assert!(err && text.contains("write tools are disabled"), "{text}");

    // Enable global writes: write tools appear, but workspace opt-in is still required.
    fs::write(&prefs, r#"{"mcpEnabled":true,"mcpWritesEnabled":true}"#).unwrap();
    let names2 = names(&mut s);
    for n in ["create_page", "update_page", "create_database", "add_row", "set_cell", "delete_row", "add_column", "update_column", "upsert_view", "set_view", "delete_view", "set_view_options", "rename_element", "move_element", "duplicate_element", "set_favorite", "set_locked", "delete_element", "add_section", "rename_section", "delete_section", "set_element_section", "clean_orphaned_assets"] {
        assert!(names2.contains(&n.to_string()), "missing write tool {n}: {names2:?}");
    }
    let (err, text) = tool(&mut s, "create_page", json!({"title":"Blocked"}));
    assert!(err && text.contains("allow_mcp_writes"), "{text}");

    // Workspace opt-in enables writes.
    set_ws_flag(&a, "allow_mcp_writes", true);
    let (err, text) = tool(&mut s, "create_page", json!({"title":"Created by MCP","markdown":"# Hello\n\nmcp body"}));
    assert!(!err, "{text}");
    let created: Value = serde_json::from_str(&text).unwrap();
    let pid = created["id"].as_str().unwrap().to_string();
    let (err, text) = tool(&mut s, "read_page", json!({"id": pid}));
    assert!(!err && text.contains("mcp body"), "{text}");
    let (err, text) = tool(&mut s, "update_page", json!({"id": pid, "mode":"append", "markdown":"more text"}));
    assert!(!err, "{text}");
    let (err, text) = tool(&mut s, "read_page", json!({"id": pid}));
    assert!(!err && text.contains("mcp body") && text.contains("more text"), "{text}");

    // Create a database with columns and rows, then mutate cells/views.
    let (err, text) = tool(&mut s, "create_database", json!({
        "title":"MCP DB", "titleColumnLabel":"Name",
        "columns":[{"key":"score","label":"Score","field_type":"scalar"}],
        "rows":[{"title":"One","score":1},{"title":"Two","score":2}]
    }));
    assert!(!err, "{text}");
    let dbres: Value = serde_json::from_str(&text).unwrap();
    let tid = dbres["tableId"].as_str().unwrap().to_string();
    assert_eq!(dbres["rows"].as_array().unwrap().len(), 2, "{dbres}");
    let (err, text) = tool(&mut s, "add_row", json!({"tableId": tid, "fields":{"title":"Three","score":3}}));
    assert!(!err, "{text}");
    let row: Value = serde_json::from_str(&text).unwrap();
    let rid = row["id"].as_str().unwrap().to_string();
    let (err, text) = tool(&mut s, "set_cell", json!({"tableId": tid, "rowId": rid, "key":"score", "value":9}));
    assert!(!err, "{text}");
    let (err, text) = tool(&mut s, "upsert_view", json!({"tableId": tid, "name":"High"}));
    assert!(!err && text.contains("High"), "{text}");
    let vid = serde_json::from_str::<Value>(&text).unwrap()["id"].as_str().unwrap().to_string();
    let (err, _) = tool(&mut s, "set_view", json!({"tableId": tid, "viewId": vid}));
    assert!(!err);
    let (err, _) = tool(&mut s, "delete_view", json!({"id": vid}));
    assert!(err, "destructive tools need confirm:true");
    let (err, _) = tool(&mut s, "delete_view", json!({"id": vid, "confirm": true}));
    assert!(!err);

    // Rename + delete confirmations.
    let (err, _) = tool(&mut s, "rename_element", json!({"kind":"page","id":pid,"title":"Renamed"}));
    assert!(!err);
    let (err, _) = tool(&mut s, "delete_element", json!({"kind":"page","id":pid}));
    assert!(err, "delete_element needs confirm:true");
    let (err, _) = tool(&mut s, "delete_element", json!({"kind":"page","id":pid,"confirm":true}));
    assert!(!err);

    // Private page cannot be written by MCP.
    fs::write(a.join("docs/DOC-PRIV.md"), "---\nid: DOC-PRIV\ntitle: Secret\nprivate: true\n---\nsecret body\n").unwrap();
    let (err, text) = tool(&mut s, "update_page", json!({"id":"DOC-PRIV", "markdown":"hack"}));
    assert!(err && !text.contains("secret body"), "{text}");
    // Read-only workspace rejects writes even with both gates on.
    set_ws_flag(&a, "readonly", true);
    let (err, text) = tool(&mut s, "create_page", json!({"title":"ReadOnly"}));
    assert!(err && text.contains("read-only"), "{text}");
}

#[test]
fn mcp_exposes_the_shared_feature_guide_including_the_quiz_skill() {
    let base = tempfile::tempdir().unwrap().keep();
    let a = workspace(&base, "a", "Alpha", None, "alpha body");
    let prefs = base.join("prefs.json");
    fs::write(&prefs, r#"{"mcpEnabled":true}"#).unwrap();
    let mut s = McpServer::new(McpOptions { root: Some(a.clone()), recents: Some(base.join("none.json")), app_prefs: Some(prefs), index: None, active_file: None });

    // The tool is advertised as read-only (available without write gates).
    let list = call(&mut s, "tools/list", json!({}));
    let guide_tool = list["result"]["tools"].as_array().unwrap().iter().find(|t| t["name"] == "read_feature_guide").expect("read_feature_guide tool listed");
    assert_eq!(guide_tool["annotations"]["readOnlyHint"], true, "{guide_tool}");
    // Write tool descriptions (only listed when write gates are on) document quiz authoring.
    let write_tools = baseless_core::mcp::write_tool_definitions();
    for n in ["create_page", "update_page"] {
        let desc = write_tools.as_array().unwrap().iter().find(|t| t["name"] == n).and_then(|t| t["description"].as_str()).unwrap_or("");
        assert!(desc.contains("quiz"), "{n} mentions quizzes: {desc}");
        assert!(desc.contains("???"), "{n} mentions the answer delimiter: {desc}");
    }

    // No topics: compact topic list, including quizzes.
    let (err, text) = tool(&mut s, "read_feature_guide", json!({}));
    assert!(!err, "{text}");
    assert!(text.contains("\"quizzes\""), "{text}");
    assert!(text.contains("pages-blocks"), "{text}");

    // The quiz skill loads with the new question types and test mode.
    let (err, text) = tool(&mut s, "read_feature_guide", json!({"topics": ["quizzes"]}));
    assert!(!err, "{text}");
    let v: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(v["ok"], true, "{v}");
    assert_eq!(v["guides"][0]["id"], "quizzes", "{v}");
    let content = v["guides"][0]["content"].as_str().unwrap();
    for token in ["Put-in-order questions", "\"type\": \"ordering\"", "Pick-a-date questions", "\"type\": \"date\"", "Test from here", "simulated players", "Question settings", "Quiz settings"] {
        assert!(content.contains(token), "MCP quizzes skill covers {token}");
    }

    // Mixed valid/unknown topics report the unknown ones without dropping the valid ones.
    let (err, text) = tool(&mut s, "read_feature_guide", json!({"topics": ["quizzes", "not-a-topic"]}));
    assert!(!err, "{text}");
    let v: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(v["guides"][0]["id"], "quizzes", "{v}");
    assert_eq!(v["unknown"], json!(["not-a-topic"]), "{v}");

    // Unknown-only topics is a clear error naming available topics.
    let (err, text) = tool(&mut s, "read_feature_guide", json!({"topics": ["nope"]}));
    assert!(err, "{text}");
    assert!(text.contains("quizzes"), "{text}");

    // Server instructions point MCP clients at the guide and quiz authoring.
    let init = call(&mut s, "initialize", json!({"protocolVersion":"2024-11-05"}));
    let instructions = init["result"]["instructions"].as_str().unwrap_or("");
    assert!(instructions.contains("read_feature_guide"), "{instructions}");
    assert!(instructions.contains("quiz"), "{instructions}");
    assert!(instructions.contains("ordering"), "{instructions}");
}
