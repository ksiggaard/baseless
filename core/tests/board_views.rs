//! Board view layout (ADR-0018): view layout "board" with a per-view board
//! config (base select column, card size, card properties, cover, hidden /
//! ordered board columns) on saved views and on the database ("All rows").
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

fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) -> (String, String, String) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "stage", "label": "Stage", "field_type": "scalar", "config": {"prop_type": "select", "options": [{"name": "Todo", "color": "gray"}, {"name": "Doing", "color": "blue"}, {"name": "Done", "color": "green"}]}}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "owner", "label": "Owner", "field_type": "scalar", "config": {"prop_type": "text"}}));
    let defs = ok(conn, root, "table", json!({"tableId": tid}))["column_defs"].as_array().unwrap().clone();
    let stage = defs.iter().find(|d| d["key"] == "stage").unwrap()["id"].as_str().unwrap().to_string();
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "A", "stage": "Todo", "owner": "Ann"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "B", "stage": "Doing", "owner": "Bob"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "C"}}));
    (tid, stage, "title".to_string())
}

#[test]
fn board_view_layout_and_options_round_trip_on_a_view() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _stage, _) = seed(&mut conn, &root);

    // A view with layout "board" and a board config.
    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Board", "layout": "board",
        "board": {
            "by": "stage",
            "card_size": "large",
            "properties": ["owner"],
            "show_cover": true,
            "colored_cards": true,
            "hidden_options": ["Done"],
            "order": ["Doing", "Todo"]
        }
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["layout"], "board");
    assert_eq!(v["board"]["by"], "stage");
    assert_eq!(v["board"]["card_size"], "large");
    assert_eq!(v["board"]["properties"], json!(["owner"]));
    assert_eq!(v["board"]["show_cover"], json!(true));
    assert_eq!(v["board"]["colored_cards"], json!(true));
    assert_eq!(v["board"]["hidden_options"], json!(["Done"]));
    assert_eq!(v["board"]["order"], json!(["Doing", "Todo"]));

    // The views listing and `table` carry it.
    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["layout"], "board");
    assert_eq!(found["board"]["by"], "stage");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "board");
    assert_eq!(t["board"]["by"], "stage");
    assert_eq!(t["board"]["properties"], json!(["owner"]));

    // Updating only the name keeps the board config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Roadmap"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["board"]["by"], "stage", "{t}");
    assert_eq!(t["board"]["card_size"], "large");

    // Invalid board configs are rejected.
    let bad_size = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"card_size": "huge"}}}));
    assert_eq!(bad_size["ok"], false, "{bad_size}");
    assert!(bad_size["error"].as_str().unwrap().contains("card_size"), "{bad_size}");
    let bad_props = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"properties": "owner"}}}));
    assert_eq!(bad_props["ok"], false, "{bad_props}");
    let bad_hidden = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"hidden_options": [1]}}}));
    assert_eq!(bad_hidden["ok"], false, "{bad_hidden}");
    let bad_order = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"order": [1]}}}));
    assert_eq!(bad_order["ok"], false, "{bad_order}");
    let bad_cover = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"show_cover": "yes"}}}));
    assert_eq!(bad_cover["ok"], false, "{bad_cover}");
    assert!(bad_cover["error"].as_str().unwrap().contains("show_cover"), "{bad_cover}");
    let bad_colored = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"colored_cards": "yes"}}}));
    assert_eq!(bad_colored["ok"], false, "{bad_colored}");
    assert!(bad_colored["error"].as_str().unwrap().contains("colored_cards"), "{bad_colored}");
    let bad_by = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "board": {"by": 5}}}));
    assert_eq!(bad_by["ok"], false, "{bad_by}");
    let bad_layout = call(&mut conn, &root, json!({"id": 1, "cmd": "upsert_view", "args": {"id": vid, "layout": "gallery"}}));
    assert_eq!(bad_layout["ok"], false, "{bad_layout}");
    assert!(bad_layout["error"].as_str().unwrap().contains("expected table|list|board"), "{bad_layout}");

    // null clears the board config; absent keeps it.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "board": null}));
    assert!(cleared["board"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["board"].is_null(), "{t}");
}

#[test]
fn board_projection_carries_grouping_column_when_hidden_from_visible_columns() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _stage, _) = seed(&mut conn, &root);
    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Board hidden status", "layout": "board",
        "visible_columns": ["title"],
        "board": {"by": "stage", "properties": []}
    }));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": v["id"]}));
    let first = &t["rows"][0];
    assert_eq!(first["Stage"], "Todo", "board.by column must be projected even when hidden: {t}");
}

#[test]
fn board_options_on_the_database_all_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _stage, _) = seed(&mut conn, &root);
    let r = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "layout": "board",
        "board": {"by": "stage", "card_size": "small", "properties": ["owner"], "show_cover": false, "hidden_options": [], "order": ["Todo"]}
    }));
    assert!(r.is_object(), "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "board");
    assert_eq!(t["board"]["by"], "stage");
    assert_eq!(t["board"]["card_size"], "small");
    assert_eq!(t["board"]["show_cover"], json!(false));
    assert_eq!(t["board"]["properties"], json!(["owner"]));
    // Invalid layout on set_view_options rejected with the updated message.
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_view_options", "args": {"kind": "database", "id": tid, "layout": "nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("expected table|list|board"), "{bad}");
}

#[test]
fn status_property_type_is_removed_but_legacy_status_columns_read_as_select() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // The "status" property type is no longer accepted when adding a column.
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {"tableId": tid, "key": "x", "label": "X", "field_type": "scalar", "config": {"prop_type": "status"}}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("prop_type"), "{bad}");
    // A legacy column stored with prop_type "status" still reads as a select.
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "stage", "label": "Stage", "field_type": "scalar", "config": {"prop_type": "select", "options": [{"name": "Open"}, {"name": "Done"}]}}));
    let defs = ok(&mut conn, &root, "table", json!({"tableId": tid}))["column_defs"].as_array().unwrap().clone();
    let stage = defs.iter().find(|d| d["key"] == "stage").unwrap()["id"].as_str().unwrap().to_string();
    // Rewrite its config to legacy prop_type "status" directly through an op.
    let seg = format!("{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis());
    let seg_path = root.join("log").join(format!("{seg}-legacy-status.ndjson"));
    let op = json!({"op_id": "legacy-1", "hlc": "2026-12-20T23:00:00Z-0001-n", "node_id": "n", "entity_id": stage, "entity_type": "column", "op": "upsert", "fields": {"table_id": tid, "key": "stage", "label": "Stage", "field_type": "scalar", "config": {"prop_type": "status", "options": [{"name": "Open"}, {"name": "Done"}]}}});
    let body = op.to_string();
    use sha2::{Digest, Sha256};
    let mut h = Sha256::new();
    h.update(body.as_bytes());
    let sha = format!("{:x}", h.finalize());
    let header = json!({"segment_id": format!("SEG-legacy-{seg}"), "origin_node": "n", "created_at": "2026-12-20T23:00:00Z", "prev_segment_ids": [], "sha256": sha});
    fs::write(&seg_path, format!("{}\n{}\n", header, body)).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "A", "stage": "Open"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "stage").unwrap().clone();
    assert_eq!(def["config"]["prop_type"], "select", "legacy status normalised to select: {def}");
    // Row pages expose it as a select property (not "status").
    let pid = row["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let prop = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "stage").unwrap().clone();
    assert_eq!(prop["type"], "select", "{prop}");
}
