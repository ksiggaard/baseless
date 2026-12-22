//! Inline database blocks: fenced ```inline-database JSON in page markdown,
//! parsed as BlockType::InlineDatabase and exposed in the sidebar with its
//! page-local view summaries.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};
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

#[test]
fn inline_database_fence_parses_roundtrips_and_maps_to_json() {
    let md = "```inline-database\n{\"id\":\"INL-1\"}\n```\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 1, "{blocks:?}");
    assert_eq!(blocks[0].ty, BlockType::InlineDatabase);
    assert_eq!(blocks[0].text, "{\"id\":\"INL-1\"}");
    assert_eq!(blocks_to_markdown(&blocks), md);
    let j = block_to_json(&blocks[0]);
    assert_eq!(j["type"], "inlinedb");
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.ty, BlockType::InlineDatabase);
    assert_eq!(back.text, blocks[0].text);
}

#[test]
fn page_with_inline_database_roundtrips_and_exposes_sidebar_views() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Home"}}));
    let pid = page["result"]["id"].as_str().unwrap().to_string();
    let table = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"Tasks"}}));
    let tid = table["result"]["id"].as_str().unwrap().to_string();

    let config = json!({
        "v": 1,
        "id": "INL-abc123",
        "table_id": tid,
        "views": [
            {"id":"IV-11111111","name":"Open tasks","layout":"table","icon":null},
            {"id":"IV-22222222","name":"Status board","layout":"board","icon":"view_kanban"}
        ],
        "active_view_id": "IV-11111111"
    });
    let blocks = json!([
        {"type":"paragraph","text":"Before"},
        {"type":"inlinedb","text": config.to_string()},
        {"type":"paragraph","text":"After"}
    ]);
    let saved = call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id":pid,"title":"Home","body":"","blocks":blocks}}));
    assert_eq!(saved["ok"], true, "{saved}");
    let page = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id":pid}}));
    assert_eq!(page["result"]["blocks"][1]["type"], "inlinedb", "{page}");
    let parsed: Value = serde_json::from_str(page["result"]["blocks"][1]["text"].as_str().unwrap()).unwrap();
    assert_eq!(parsed["table_id"], tid);
    let md = page["result"]["body"].as_str().unwrap();
    assert!(md.contains("```inline-database"), "{md}");

    let els = call(&mut conn, &root, json!({"id":5,"cmd":"sidebar"}))["result"]["elements"].as_array().cloned().unwrap_or_default();
    let page_el = els.iter().find(|e| e["id"] == pid).unwrap();
    let inline = page_el["inline_databases"].as_array().unwrap();
    assert_eq!(inline.len(), 1, "{page_el}");
    assert_eq!(inline[0]["id"], "INL-abc123");
    assert_eq!(inline[0]["table_id"], tid);
    assert_eq!(inline[0]["active_view_id"], "IV-11111111");
    let views = inline[0]["views"].as_array().unwrap();
    assert_eq!(views.len(), 2);
    assert_eq!(views[0]["id"], "IV-11111111");
    assert_eq!(views[0]["name"], "Open tasks");
    assert_eq!(views[1]["layout"], "board");
    assert_eq!(views[1]["icon"], "view_kanban");
}
