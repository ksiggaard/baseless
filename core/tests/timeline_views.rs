//! Timeline view layout (ADR-0069): saved views and the database "All rows"
//! can use layout "timeline" with a `timeline` config binding start/end/color/
//! property columns on the owning database.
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
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    for (key, label, pt) in [
        ("status", "Status", json!({"prop_type": "select"})),
        ("start_date", "Start date", json!({"prop_type": "date", "date": {"format": "date"}})),
        ("end_date", "End date", json!({"prop_type": "date", "date": {"format": "date"}})),
        ("span", "Span", json!({"prop_type": "date", "date": {"format": "range"}})),
        ("budget", "Budget", json!({"prop_type": "number"})),
        ("owner", "Owner", json!({"prop_type": "text"})),
        ("notes", "Notes", json!({"prop_type": "text"})),
        ("secret", "Secret", json!({"prop_type": "text"})),
    ] {
        ok(conn, root, "add_column", json!({
            "tableId": tid, "key": key, "label": label, "field_type": "scalar", "config": pt
        }));
    }
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Alpha", "status": "Active", "start_date": "2026-01-10", "end_date": "2026-02-15", "span": "2026-01-05/2026-01-20", "budget": 100, "owner": "Ada", "notes": "kickoff", "secret": "x"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Beta", "status": "Done", "start_date": "2026-03-01", "end_date": "2026-03-01", "span": "2026-03-01/", "budget": 250, "owner": "Ada", "notes": "ship", "secret": "y"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Gamma", "status": "Active", "start_date": "", "end_date": "", "span": "", "budget": 50, "owner": "Grace", "notes": "", "secret": "z"}}));
    tid
}

fn sample_timeline() -> Value {
    json!({
        "v": 1,
        "start": "start_date",
        "end": "end_date",
        "zoom": "month",
        "color_by": "status",
        "properties": ["owner", "budget"],
        "show_property_names": true
    })
}

#[test]
fn timeline_view_layout_and_config_round_trip() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let cfg = sample_timeline();

    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Schedule", "layout": "timeline", "timeline": cfg
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["layout"], "timeline");
    assert_eq!(v["timeline"], cfg, "upsert_view returns the timeline config: {v}");

    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["layout"], "timeline");
    assert_eq!(found["timeline"], cfg, "views lists the timeline config: {found}");

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "timeline");
    assert_eq!(t["timeline"], cfg, "table returns the active view's timeline config: {t}");
    let tv = t["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap();
    assert_eq!(tv["timeline"], cfg, "table.views includes the timeline config: {tv}");

    // Updating only the name keeps the config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Roadmap"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["timeline"], cfg, "renaming keeps timeline config: {t}");

    // Switching layout away and back keeps the config stored on the view.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "table"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "table");
    assert_eq!(t["timeline"], cfg, "config survives switching layout: {t}");
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "timeline"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "timeline");
    assert_eq!(t["timeline"], cfg);

    // null clears the config.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "timeline": null}));
    assert!(cleared["timeline"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["timeline"].is_null(), "{t}");

    // Fresh replay keeps the view record and its layout/config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "timeline", "timeline": cfg}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t2["layout"], "timeline");
    assert_eq!(t2["timeline"], cfg, "fresh replay keeps timeline config: {t2}");
}

#[test]
fn timeline_config_validation_and_layout_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Schedule", "layout": "timeline"}))["id"].as_str().unwrap().to_string();

    for bad in [
        json!([]),
        json!({"start": 5}),
        json!({"start": ""}),
        json!({"start": "   "}),
        json!({"end": 5}),
        json!({"end": ""}),
        json!({"color_by": 5}),
        json!({"color_by": ""}),
        json!({"zoom": 5}),
        json!({"zoom": "decade"}),
        json!({"properties": "start_date"}),
        json!({"properties": [1]}),
        json!({"properties": [""]}),
        json!({"properties": ["  "]}),
        json!({"properties": (0..65).map(|i| format!("c{i}")).collect::<Vec<_>>() }),
        json!({"show_property_names": "yes"}),
    ] {
        let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "timeline": bad}));
        assert!(e.contains("timeline"), "{bad} -> {e}");
    }
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Bad", "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar|dashboard|timeline"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar|dashboard|timeline"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "timeline": {"zoom": "decade"}}));
    assert!(e.contains("timeline"), "{e}");

    // Forward-compatible validation: unknown top-level keys preserve, null
    // optional fields allowed, full valid config accepted verbatim.
    let forward = json!({
        "v": 1,
        "start": "span",
        "end": null,
        "zoom": "day",
        "color_by": "status",
        "properties": ["owner", "budget"],
        "show_property_names": false,
        "future_key": {"x": 1}
    });
    let saved = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "timeline": forward}));
    assert_eq!(saved["timeline"], forward, "unknown config is preserved verbatim: {saved}");
}

#[test]
fn timeline_options_on_all_rows_and_view_isolation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let db_cfg = json!({"v": 1, "start": "start_date", "end": "end_date", "zoom": "week"});
    let r = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "layout": "timeline", "timeline": db_cfg
    }));
    assert_eq!(r["layout"], "timeline", "{r}");
    assert_eq!(r["timeline"], db_cfg, "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "timeline");
    assert_eq!(t["timeline"], db_cfg, "All pages timeline config is returned: {t}");

    // A saved view's own config wins; a view without its own config does NOT
    // inherit the database's config.
    let view_cfg = json!({"v": 1, "start": "start_date", "zoom": "quarter"});
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "View Timeline", "layout": "timeline", "timeline": view_cfg
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["timeline"], view_cfg);

    let plain = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Plain", "layout": "timeline"
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": plain}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(t["timeline"].is_null(), "a view without a timeline config never inherits the database's: {t}");

    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "timeline": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": null}));
    assert!(t["timeline"].is_null());
}

#[test]
fn timeline_projection_includes_referenced_hidden_fields_and_grouping_field() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let cfg = json!({
        "v": 1,
        "start": "start_date",
        "end": "end_date",
        "color_by": "status",
        "properties": ["owner", "notes"]
    });
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Timeline", "layout": "timeline", "timeline": cfg,
        "group_by": {"field": "status"},
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Alpha").unwrap();
    for label in ["Start date", "End date", "Status", "Owner", "Notes"] {
        assert!(row.get(label).is_some(), "timeline-referenced field {label} must be projected even when hidden: {row}");
    }
    assert!(row.get("Budget").is_none(), "unrelated hidden columns stay hidden: {row}");
    assert!(row.get("Secret").is_none(), "unrelated hidden columns stay hidden: {row}");
}

#[test]
fn timeline_writes_respect_locks_and_readonly_workspace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Schedule", "layout": "timeline"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "timeline": {"v": 1, "zoom": "week"}}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "timeline": {"v": 1, "zoom": "week"}}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    // read-only workspace blocks writes too.
    fs::write(root.join("workspace.json"), "{\"name\":\"x\",\"readonly\":true}").unwrap();
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "timeline": {"v": 1, "zoom": "week"}}));
    assert!(e.to_lowercase().contains("read-only") || e.to_lowercase().contains("readonly"), "{e}");
}

#[test]
fn timeline_with_default_start_projects_date_fields_even_when_hidden() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Default dates", "layout": "timeline",
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let first = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Alpha").unwrap();
    assert_eq!(first["Start date"], "2026-01-10", "default timeline date fields must be projected: {t}");
    assert_eq!(first["End date"], "2026-02-15", "{t}");
}
