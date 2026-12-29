//! Private pages/databases: AI/MCP filtering and hard blocks.
use baseless_core::db;
use baseless_core::privacy::PrivacySet;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn root(name: &str) -> std::path::PathBuf {
    let dir = tempfile::tempdir().unwrap().keep();
    let root = dir.join(name);
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    root
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}))
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, cmd, args.clone());
    assert_eq!(r["ok"], true, "{cmd} {args}: {r}");
    r["result"].clone()
}

fn ai_call(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, mut args: Value) -> Value {
    if let Some(o) = args.as_object_mut() { o.insert("exclude_private".into(), json!(true)); }
    call(conn, root, cmd, args)
}

#[test]
fn private_page_and_database_are_inherited_and_hidden_from_ai() {
    let root = root("private-ws");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let secret = ok(&mut conn, &root, "create", json!({"kind":"page","title":"Secret"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id":secret,"title":"Secret","body":"top secret pineapple"}));
    let child = ok(&mut conn, &root, "create", json!({"kind":"page","title":"Child","parent_id":secret}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id":child,"title":"Child","body":"child secret guava"}));
    let public = ok(&mut conn, &root, "create", json!({"kind":"page","title":"Public"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id":public,"title":"Public","body":"public papaya"}));

    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":secret,"private":true}));
    let p = ok(&mut conn, &root, "page", json!({"id":secret}));
    assert_eq!(p["private"], true);
    assert_eq!(p["private_local"], true);
    let cp = ok(&mut conn, &root, "page", json!({"id":child}));
    assert_eq!(cp["private"], true, "child inherits privacy");
    assert_eq!(cp["private_local"], false);
    let pp = ok(&mut conn, &root, "page", json!({"id":public}));
    assert_eq!(pp["private"], false);

    // UI sidebar sees all with flags; AI sidebar hides private subtree.
    let sidebar = ok(&mut conn, &root, "sidebar", json!({}));
    assert!(sidebar["elements"].as_array().unwrap().iter().any(|e| e["id"] == secret && e["private"] == true));
    let ai_sidebar = ai_call(&mut conn, &root, "sidebar", json!({}));
    assert_eq!(ai_sidebar["ok"], true);
    let ai_ids: Vec<&str> = ai_sidebar["result"]["elements"].as_array().unwrap().iter().filter_map(|e| e["id"].as_str()).collect();
    assert!(!ai_ids.contains(&secret.as_str()) && !ai_ids.contains(&child.as_str()), "{ai_ids:?}");
    assert!(ai_ids.contains(&public.as_str()));

    // Direct reads by id are blocked; search hides private content/title.
    let r = ai_call(&mut conn, &root, "page", json!({"id": secret}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(!r.to_string().contains("pineapple"));
    let r = ai_call(&mut conn, &root, "page", json!({"id": child}));
    assert_eq!(r["ok"], false, "{r}");
    let search = ai_call(&mut conn, &root, "search", json!({"query":"pineapple"}));
    assert_eq!(search["ok"], true);
    assert_eq!(search["result"]["results"].as_array().unwrap().len(), 0, "{search}");
    let search = ai_call(&mut conn, &root, "search", json!({"query":"Secret"}));
    assert_eq!(search["result"]["results"].as_array().unwrap().len(), 0, "{search}");
    let search = ai_call(&mut conn, &root, "search", json!({"query":"papaya"}));
    assert_eq!(search["result"]["results"].as_array().unwrap().len(), 1, "{search}");

    // AI mutations targeting the private page/subtree are rejected.
    let r = ai_call(&mut conn, &root, "save_page", json!({"id":secret,"title":"x","body":"hacked"}));
    assert_eq!(r["ok"], false, "{r}");
    let r = ai_call(&mut conn, &root, "delete_element", json!({"kind":"page","id":secret,"mode":"orphan"}));
    assert_eq!(r["ok"], false, "{r}");
    let r = ai_call(&mut conn, &root, "create", json!({"kind":"page","title":"Sneaky","parent_id":secret}));
    assert_eq!(r["ok"], false, "{r}");
    let r = ai_call(&mut conn, &root, "set_private", json!({"kind":"page","id":secret,"private":false}));
    assert_eq!(r["ok"], false, "{r}");
    let r = ai_call(&mut conn, &root, "query", json!({"sql":"SELECT id, title FROM doc_ref"}));
    assert_eq!(r["ok"], false, "raw SQL is blocked when private items exist: {r}");
    // The human UI can still edit/query normally.
    assert_eq!(ok(&mut conn, &root, "query", json!({"sql":"SELECT id FROM doc_ref"}))["rows"].as_array().unwrap().len(), 3);
    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":secret,"private":false}));
    let search = ai_call(&mut conn, &root, "search", json!({"query":"pineapple"}));
    assert_eq!(search["result"]["results"].as_array().unwrap().len(), 1, "un-private makes visible again: {search}");
}

#[test]
fn private_database_and_private_row_page_are_blocked_for_ai() {
    let root = root("private-db");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let db = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Vault"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId":db,"fields":{"title":"hidden ruby"}}));
    let row_id = row["id"].as_str().unwrap().to_string();
    let row_page = row["page"].as_str().unwrap().to_string();

    // Public database: private row page is hidden from AI rows and direct read.
    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":row_page,"private":true}));
    let t = ok(&mut conn, &root, "table", json!({"tableId":db,"raw":true}));
    assert_eq!(t["rows"].as_array().unwrap().len(), 1);
    assert_eq!(t["rows"][0]["private"], true);
    let ai_t = ai_call(&mut conn, &root, "table", json!({"tableId":db,"raw":true}));
    assert_eq!(ai_t["ok"], true, "{ai_t}");
    assert_eq!(ai_t["result"]["rows"].as_array().unwrap().len(), 0, "{ai_t}");
    assert_eq!(ai_t["result"]["total"], 0, "{ai_t}");
    assert_eq!(ai_t["result"]["all_rows_count"], 0, "{ai_t}");
    let r = ai_call(&mut conn, &root, "page", json!({"id": row_page}));
    assert_eq!(r["ok"], false, "{r}");
    let r = ai_call(&mut conn, &root, "set_cell", json!({"rowId":row_id,"key":"title","value":"x"}));
    assert_eq!(r["ok"], false, "{r}");
    let search = ai_call(&mut conn, &root, "search", json!({"query":"hidden ruby"}));
    assert_eq!(search["result"]["results"].as_array().unwrap().len(), 0, "{search}");

    // Private database: table/tables/sidebar/search all hide it.
    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":row_page,"private":false}));
    ok(&mut conn, &root, "set_private", json!({"kind":"database","id":db,"private":true}));
    let t = ok(&mut conn, &root, "table", json!({"tableId":db,"raw":true}));
    assert_eq!(t["private"], true);
    let r = ai_call(&mut conn, &root, "table", json!({"tableId":db,"raw":true}));
    assert_eq!(r["ok"], false, "{r}");
    let tables = ai_call(&mut conn, &root, "tables", json!({}));
    assert_eq!(tables["result"]["tables"].as_array().unwrap().len(), 0, "{tables}");
    let sidebar = ai_call(&mut conn, &root, "sidebar", json!({}));
    assert_eq!(sidebar["result"]["elements"].as_array().unwrap().len(), 0, "{sidebar}");
    let r = ai_call(&mut conn, &root, "delete_row", json!({"rowId":row_id}));
    assert_eq!(r["ok"], false, "{r}");
    let ps = PrivacySet::compute(&conn, &root);
    assert!(ps.table_private(&db) && ps.row_private(&row_id) && !ps.is_empty());
}

#[test]
fn ai_scrubbing_a_computed_column_keyed_id_keeps_row_metadata() {
    let root = root("scrub-id-column");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let db = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Calc"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let hidden = ok(&mut conn, &root, "create", json!({"kind":"page","title":"Hidden"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":hidden,"private":true}));
    ok(&mut conn, &root, "add_column", json!({
        "tableId": db, "key": "id", "label": "Calc", "field_type": "formula",
        "config": {"prop_type": "formula", "formula": {"expr": "1 + 1"}}
    }));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": db, "fields": {"title": "One"}}));
    let row_id = row["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": db, "raw": true}));
    let got = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == row_id).expect("row found");
    assert_eq!(got["Calc"], 2, "{got}");
    let ai = ai_call(&mut conn, &root, "table", json!({"tableId": db, "raw": true}));
    let ai_row = ai["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == row_id)
        .unwrap_or_else(|| panic!("AI row must keep its real row id: {ai}"));
    assert_eq!(ai_row["Calc"], Value::Null, "computed column is scrubbed: {ai_row}");
}

#[test]
fn private_database_inherits_to_child_database_and_parent_database_makes_rows_private() {
    let root = root("inherit");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let parent = ok(&mut conn, &root, "create", json!({"kind":"page","title":"Secret parent"}))["id"].as_str().unwrap().to_string();
    let inner = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Inner","parent_id":parent}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_private", json!({"kind":"page","id":parent,"private":true}));
    let t = ok(&mut conn, &root, "table", json!({"tableId":inner,"raw":true}));
    assert_eq!(t["private"], true);
    assert_eq!(t["private_local"], false);
    let r = ai_call(&mut conn, &root, "table", json!({"tableId":inner,"raw":true}));
    assert_eq!(r["ok"], false, "{r}");
}
