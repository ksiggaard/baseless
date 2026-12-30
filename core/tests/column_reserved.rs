//! Reserved row-model column keys/labels: user columns must not collide with
//! hidden row fields (`page`, `position`, `table_id`) or row metadata keys.
use baseless_core::create::column_key_for;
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

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} unexpectedly succeeded: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

#[test]
fn reserved_row_field_keys_are_rejected_and_skipped_by_key_derivation() {
    assert_eq!(column_key_for("Page", &[]), "page_2");
    assert_eq!(column_key_for("Position", &[]), "position_2");
    assert_eq!(column_key_for("Table id", &[]), "table_id_2");
    assert_eq!(column_key_for("Page", &["page_2".into()]), "page_3");

    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Things"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    for key in ["page", "position", "table_id"] {
        let e = err(&mut conn, &root, "add_column", json!({"tableId": tid, "key": key, "label": "Safe", "field_type": "scalar"}));
        assert!(e.contains("reserved"), "{key}: {e}");
    }
    // Even a stray write cannot touch hidden row fields.
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "One"}}));
    let rid = row["id"].as_str().unwrap();
    for key in ["page", "position", "table_id"] {
        let e = err(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": key, "value": "bad"}));
        assert!(e.contains("reserved"), "{key}: {e}");
    }
}

#[test]
fn generated_reverse_relation_labels_avoid_reserved_metadata_names() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let target = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Target"}))["id"].as_str().unwrap().to_string();
    let source = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "id"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({
        "tableId": source, "key": "link", "label": "Link", "field_type": "edge_ref",
        "config": {"prop_type": "relation", "relation": {"target_table": target, "cardinality": "many"}},
        "create_reverse_column": true
    }));
    let t = ok(&mut conn, &root, "table", json!({"tableId": target, "raw": true}));
    let labels: Vec<&str> = t["column_defs"].as_array().unwrap().iter().filter_map(|c| c["label"].as_str()).collect();
    assert!(!labels.contains(&"id"), "reverse label must not collide with row metadata: {labels:?}");
    assert!(labels.iter().any(|l| l.contains("id (reverse)")), "reverse label should be made safe: {labels:?}");
}

#[test]
fn reserved_row_metadata_labels_are_rejected() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Things"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // Exact metadata names are reserved; display-style uppercase "ID" is fine.
    for label in ["id", "page", "page_icon", "page_cover", "private"] {
        let e = err(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "safe_key", "label": label, "field_type": "scalar"}));
        assert!(e.contains("reserved"), "{label}: {e}");
    }
    // A value column can be added with a normal label, then renamed onto a
    // reserved metadata label — that must be rejected too.
    let col = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "safe_key", "label": "Safe", "field_type": "scalar"}));
    let cid = col["id"].as_str().unwrap();
    let e = err(&mut conn, &root, "update_column", json!({"columnId": cid, "label": "page"}));
    assert!(e.contains("reserved"), "{e}");
    ok(&mut conn, &root, "update_column", json!({"columnId": cid, "label": "ID"}));
}
