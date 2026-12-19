//! Typed properties: `types` and `prop_meta` frontmatter maps round-trip through
//! save_page/page like any other property (no protocol changes needed).
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

#[test]
fn types_and_prop_meta_roundtrip_in_frontmatter() {
    let root = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root.join("docs")).unwrap();
    fs::create_dir_all(root.join("log")).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({
        "id": id, "title": "T", "blocks": [],
        "properties": {
            "status": "draft", "price": 450, "notes": "a\nb",
            "types": {"status": "select", "price": "number", "notes": "long_text"},
            "prop_meta": {"notes": {"long": "bullets"}, "price": {"show": "empty"}}
        }
    }));
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert_eq!(p["properties"]["types"]["status"], "select", "{p}");
    assert_eq!(p["properties"]["types"]["price"], "number");
    assert_eq!(p["properties"]["prop_meta"]["notes"]["long"], "bullets");
    assert_eq!(p["properties"]["prop_meta"]["price"]["show"], "empty");
    assert_eq!(p["properties"]["price"], 450);
    // type change + remove property (null) + set types
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "T", "blocks": [], "properties": {"status": ["draft", "x"], "types": {"status": "multi_select"}}}));
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert_eq!(p["properties"]["status"], json!(["draft", "x"]), "{p}");
    assert_eq!(p["properties"]["types"]["status"], "multi_select");
    // removing a property deletes the key
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "T", "blocks": [], "properties": {"price": null, "prop_meta": {"notes": {"show": "hidden"}}}}));
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert!(p["properties"].get("price").is_none(), "{p}");
    assert_eq!(p["properties"]["prop_meta"]["notes"]["show"], "hidden");
}
