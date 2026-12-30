//! Calendar view layout (ADR-0060): saved views and the database "All rows"
//! can use layout "calendar" with a `calendar` config selecting date fields.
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

fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Events"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    for (key, label, fmt) in [("start", "Start", "date"), ("due", "Due", "range"), ("at", "At", "datetime")] {
        ok(conn, root, "add_column", json!({
            "tableId": tid, "key": key, "label": label, "field_type": "scalar",
            "config": {"prop_type": "date", "date": {"format": fmt, "default": "none"}}
        }));
    }
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "notes", "label": "Notes", "field_type": "scalar", "config": {"prop_type": "text"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Launch", "start": "2026-12-19", "due": "2026-12-20/2026-12-22", "at": "2026-12-19T14:30", "notes": "Important"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Review", "start": "2026-12-19T09:05"}}));
    tid
}

#[test]
fn calendar_view_layout_and_date_fields_round_trip() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);

    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Calendar", "layout": "calendar",
        "calendar": {"dates": ["start", "due", "at"], "properties": ["notes"], "show_property_names": true}
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["layout"], "calendar");
    assert_eq!(v["calendar"], json!({"dates": ["start", "due", "at"], "properties": ["notes"], "show_property_names": true}));

    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["layout"], "calendar");
    assert_eq!(found["calendar"], json!({"dates": ["start", "due", "at"], "properties": ["notes"], "show_property_names": true}));

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "calendar");
    assert_eq!(t["calendar"], json!({"dates": ["start", "due", "at"], "properties": ["notes"], "show_property_names": true}));

    // Updating only the name keeps the calendar config; null clears it.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Schedule"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["calendar"], json!({"dates": ["start", "due", "at"], "properties": ["notes"], "show_property_names": true}), "{t}");
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "calendar": null}));
    assert!(cleared["calendar"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["calendar"].is_null(), "{t}");
}

#[test]
fn calendar_config_validation_and_layout_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Cal", "layout": "calendar"}))["id"].as_str().unwrap().to_string();
    for bad in [
        json!({"dates": "start"}), json!({"dates": [1]}), json!({"dates": [""]}), json!({"dates": ["  "]}),
        json!({"properties": "notes"}), json!({"properties": [1]}), json!({"properties": [""]}),
        json!({"show_property_names": "yes"}),
    ] {
        let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "calendar": bad}));
        assert!(e.contains("calendar"), "{bad} -> {e}");
    }
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "calendar": ["start"]}));
    assert!(e.contains("calendar"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "calendar": {"dates": "start"}}));
    assert!(e.contains("calendar"), "{e}");
}

#[test]
fn calendar_options_on_all_rows_and_hidden_date_projection() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let r = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "layout": "calendar",
        "calendar": {"dates": ["start", "due"], "properties": ["notes"], "show_property_names": false}
    }));
    assert_eq!(r["layout"], "calendar", "{r}");
    assert_eq!(r["calendar"], json!({"dates": ["start", "due"], "properties": ["notes"], "show_property_names": false}), "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "calendar");
    assert_eq!(t["calendar"], json!({"dates": ["start", "due"], "properties": ["notes"], "show_property_names": false}));
    // A view's own calendar config wins over the database All rows config.
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Due only", "layout": "calendar",
        "calendar": {"dates": ["due"], "properties": ["notes"], "show_property_names": true},
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["calendar"], json!({"dates": ["due"], "properties": ["notes"], "show_property_names": true}));
    let first = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Launch").unwrap();
    assert_eq!(first["Due"], "2026-12-20/2026-12-22", "calendar date field projected even when hidden in table: {first}");
    assert_eq!(first["Notes"], "Important", "calendar card property projected even when hidden in table: {first}");
    assert!(first.get("Start").is_none(), "other hidden columns stay hidden: {first}");
    // Fresh replay keeps both All rows and view calendar settings.
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t2["layout"], "calendar");
    assert_eq!(t2["calendar"], json!({"dates": ["due"], "properties": ["notes"], "show_property_names": true}));
    let raw = ok(&mut fresh, &root, "table", json!({"tableId": tid, "raw": true}));
    let dbview = ok(&mut fresh, &root, "set_view_options", json!({"kind": "database", "id": tid}));
    assert_eq!(dbview["layout"], "calendar");
    assert_eq!(dbview["calendar"], json!({"dates": ["start", "due"], "properties": ["notes"], "show_property_names": false}));
    assert_eq!(raw["id"], tid);
}

#[test]
fn calendar_with_default_dates_projects_all_date_fields_even_when_hidden() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "All dates", "layout": "calendar",
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let first = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Launch").unwrap();
    assert_eq!(first["Start"], "2026-12-19", "default calendar date fields must be projected: {t}");
    assert_eq!(first["Due"], "2026-12-20/2026-12-22", "{t}");
    assert_eq!(first["At"], "2026-12-19T14:30", "{t}");
}
