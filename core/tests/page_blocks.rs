//! Protocol-level block round-trip: page returns `blocks`; save_page accepts
//! `blocks` and writes canonical markdown; the markdown stays valid on disk.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

fn make_page(conn: &mut rusqlite::Connection, root: &std::path::Path, body: &str) -> (String, String) {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"B"}}));
    let id = r["result"]["id"].as_str().unwrap().to_string();
    let path = r["result"]["path"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"save_page","args":{"id": id, "title":"B", "body": body}}));
    (id, path)
}

#[test]
fn page_returns_blocks_parsed_from_markdown() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, _) = make_page(&mut conn, &root, "# Hi\n\n- a\n- b\n\npara text\n");
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    let blocks = r["result"]["blocks"].as_array().unwrap();
    let types: Vec<&str> = blocks.iter().map(|b| b["type"].as_str().unwrap()).collect();
    assert_eq!(types, vec!["h1", "bullet", "bullet", "paragraph"]);
    assert_eq!(blocks[0]["text"], "Hi");
    assert_eq!(blocks[1]["text"], "a");
    assert_eq!(blocks[3]["text"], "para text");
}

#[test]
fn save_page_with_blocks_writes_markdown_and_reads_back_same_blocks() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, path) = make_page(&mut conn, &root, "");
    let blocks = json!([
        {"type":"h2","text":"Section"},
        {"type":"paragraph","text":"Hello **world**"},
        {"type":"bullet","text":"one"},
        {"type":"numbered","text":"first"},
        {"type":"todo","text":"task","checked":true},
        {"type":"quote","text":"q"},
        {"type":"code","text":"let x = 1;"},
        {"type":"divider","text":""},
        {"type":"step","text":""},
    ]);
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id": id, "title":"B", "blocks": blocks}}));
    assert_eq!(r["ok"], true, "{r}");

    // Disk markdown is canonical.
    let md = fs::read_to_string(root.join("docs").join(&path)).unwrap();
    assert!(md.contains("## Section"), "{md}");
    assert!(md.contains("- [x] task"), "{md}");
    assert!(md.contains("1. first"), "{md}");
    assert!(md.contains("```\nlet x = 1;\n```"), "{md}");
    assert!(md.contains("---"), "{md}");
    assert!(md.contains("+++"), "{md}");

    // Read back: same block types/text/checked.
    let back = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": id}}));
    let got = back["result"]["blocks"].as_array().unwrap();
    assert_eq!(got.len(), 9);
    assert_eq!(got[0]["type"], "h2");
    assert_eq!(got[0]["text"], "Section");
    assert_eq!(got[4]["type"], "todo");
    assert_eq!(got[4]["text"], "task");
    assert_eq!(got[4]["checked"], true);
    assert_eq!(got[5]["type"], "quote");
    assert_eq!(got[6]["type"], "code");
    assert_eq!(got[6]["text"], "let x = 1;");
    assert_eq!(got[7]["type"], "divider");
    assert_eq!(got[8]["type"], "step");
}

#[test]
fn save_page_still_accepts_plain_body_for_backcompat() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, _) = make_page(&mut conn, &root, "# x\n\nbody\n");
    let back = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    assert_eq!(back["result"]["blocks"].as_array().unwrap().len(), 2);
    assert_eq!(back["result"]["body"].as_str().unwrap(), "# x\n\nbody\n");
}

#[test]
fn save_page_with_blocks_preserves_empty_spacing_paragraphs_on_reload() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, _) = make_page(&mut conn, &root, "");
    let blocks = json!([
        {"type":"paragraph","text":"First"},
        {"type":"paragraph","text":""},
        {"type":"paragraph","text":"Second"},
    ]);
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id": id, "title":"B", "blocks": blocks}}));
    assert_eq!(r["ok"], true, "{r}");

    // Reopen (as leaving and returning to the document does): the empty
    // paragraph between the two text blocks is still there.
    let back = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": id}}));
    let got = back["result"]["blocks"].as_array().unwrap();
    assert_eq!(got.len(), 3, "{got:?}");
    assert_eq!(got[0]["text"], "First");
    assert_eq!(got[1]["type"], "paragraph");
    assert_eq!(got[1]["text"], "");
    assert_eq!(got[2]["text"], "Second");
}
