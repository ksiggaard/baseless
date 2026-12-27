//! Row conditional formatting config (ADR-0070): saved views and the
//! database "All rows" can carry row_formatting rules bound to column keys.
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
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    for (key, label, pt) in [
        ("status", "Status", json!({"prop_type": "select"})),
        ("deadline", "Deadline", json!({"prop_type": "date", "date": {"format": "date"}})),
        ("budget", "Budget", json!({"prop_type": "number"})),
        ("tags", "Tags", json!({"prop_type": "multi_select"})),
        ("fte", "FTE", json!({"prop_type": "formula", "formula": {"expr": "1"}})),
        ("secret", "Secret", json!({"prop_type": "text"})),
    ] {
        ok(conn, root, "add_column", json!({
            "tableId": tid, "key": key, "label": label, "field_type": "scalar", "config": pt
        }));
    }
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Alpha", "status": "Active", "deadline": "2026-12-30", "budget": 120, "tags": ["bug", "urgent"], "secret": "x"}}));
    tid
}

fn sample_formatting() -> Value {
    json!({
        "v": 1,
        "rules": [
            {
                "id": "RF-11111111", "color": "red", "enabled": true,
                "filter": {"combinator": "and", "children": [
                    {"field": "deadline", "op": ">", "value": {"today": true}},
                    {"field": "status", "op": "!=", "value": "Done"}
                ]}
            },
            {"id": "RF-22222222", "color": "blue", "filter": {"combinator": "or", "children": [
                {"field": "budget", "op": ">", "value": 100},
                {"field": "tags", "op": "=", "value": "bug"},
                {"field": "fte", "op": "!=", "value": 1}
            ]}}
        ]
    })
}

#[test]
fn row_formatting_round_trips_on_views_and_all_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let cfg = sample_formatting();

    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Table", "layout": "table", "row_formatting": cfg
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["row_formatting"], cfg, "upsert_view returns row_formatting: {v}");

    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["row_formatting"], cfg, "views lists row_formatting: {found}");

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["row_formatting"], cfg, "table returns active view formatting: {t}");
    let tv = t["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap();
    assert_eq!(tv["row_formatting"], cfg);

    // Renaming and switching layout keep the formatting config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Tasks Table"}));
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "list"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "list");
    assert_eq!(t["row_formatting"], cfg, "layout switch keeps formatting: {t}");

    // null clears.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": null}));
    assert!(cleared["row_formatting"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["row_formatting"].is_null());

    // All pages config via set_view_options; fresh replay keeps both.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": cfg}));
    let dbview = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "row_formatting": cfg
    }));
    assert_eq!(dbview["row_formatting"], cfg, "{dbview}");
    let t_all = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": null}));
    assert_eq!(t_all["row_formatting"], cfg);
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t2["row_formatting"], cfg, "fresh replay keeps view formatting: {t2}");
    let dbv2 = ok(&mut fresh, &root, "set_view_options", json!({"kind": "database", "id": tid}));
    assert_eq!(dbv2["row_formatting"], cfg, "fresh replay keeps All pages formatting: {dbv2}");
}

#[test]
fn row_formatting_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Table", "layout": "table"}))["id"].as_str().unwrap().to_string();
    let good_filter = json!({"combinator": "and", "children": [{"field": "budget", "op": ">", "value": 1}]});

    for bad in [
        json!([]),
        json!({"rules": "nope"}),
        json!({"rules": [1]}),
        json!({"rules": [{"id": "RF-1", "color": "red"}]}),
        json!({"rules": [{"id": "RF-1", "color": "red", "filter": "nope"}]}),
        json!({"rules": [{"id": "RF-1", "color": "red", "filter": {"combinator": "and", "children": [{"field": "budget", "op": "bogus", "value": 1}]}}]}),
        json!({"rules": [{"id": "RF-1", "color": "red", "filter": {"combinator": "and", "children": [{"field": "", "op": "=", "value": 1}]}}]}),
        json!({"rules": [{"id": "RF-1", "filter": good_filter}]}),
        json!({"rules": [{"id": "RF-1", "color": "neon", "filter": good_filter}]}),
        json!({"rules": [{"id": "", "color": "red", "filter": good_filter}]}),
        json!({"rules": [{"id": "RF-1", "color": "red", "filter": good_filter}, {"id": "RF-1", "color": "blue", "filter": good_filter}]}),
        json!({"rules": [{"id": "RF-1", "color": "red", "filter": good_filter, "enabled": "yes"}]}),
        json!({"rules": (0..101).map(|i| json!({"id": format!("RF-{i}"), "color": "red", "filter": good_filter})).collect::<Vec<_>>() }),
    ] {
        let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": bad}));
        assert!(e.contains("row_formatting"), "{bad} -> {e}");
    }
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_formatting": {"rules": [{"color": "neon", "filter": good_filter}]}}));
    assert!(e.contains("row_formatting"), "{e}");

    // Forward-compatible: unknown keys and today sentinel value preserved.
    let forward = json!({
        "v": 1, "future_top": true,
        "rules": [{
            "id": "RF-a", "color": "green", "enabled": false, "future_rule": 7,
            "filter": {"combinator": "and", "children": [
                {"field": "deadline", "op": ">", "value": {"today": true}},
                {"combinator": "or", "children": [
                    {"field": "tags", "op": "=", "value": "bug"},
                    {"field": "fte", "op": "!=", "value": 1}
                ]}
            ]}
        }]
    });
    let saved = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": forward}));
    assert_eq!(saved["row_formatting"], forward, "forward config preserved: {saved}");
}

#[test]
fn row_formatting_view_config_wins_over_all_rows_and_projects_hidden_rule_fields() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let db_cfg = json!({"v": 1, "rules": [{"id": "RF-db", "color": "red", "filter": {"combinator": "and", "children": [{"field": "budget", "op": ">", "value": 1}]}}]});
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_formatting": db_cfg}));
    let view_cfg = json!({"v": 1, "rules": [{"id": "RF-v", "color": "blue", "filter": {"combinator": "and", "children": [
        {"field": "deadline", "op": ">", "value": {"today": true}},
        {"field": "status", "op": "!=", "value": "Done"},
        {"field": "zte", "op": "=", "value": "x"}
    ]}}]});
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Formatted", "layout": "table", "row_formatting": view_cfg,
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["row_formatting"], view_cfg, "active view formatting wins: {t}");
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Alpha").unwrap();
    for label in ["Deadline", "Status"] {
        assert!(row.get(label).is_some(), "formatting rule field {label} projected: {row}");
    }
    assert!(row.get("Budget").is_none(), "unrelated hidden column stays hidden: {row}");
    assert!(row.get("Secret").is_none(), "unrelated hidden column stays hidden: {row}");

    // A view without its own formatting config does not inherit the database's.
    let plain = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Plain", "layout": "table"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": plain}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(t["row_formatting"].is_null(), "plain view never inherits database formatting: {t}");
}

#[test]
fn row_formatting_writes_respect_locks_and_readonly_workspace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Table", "layout": "table"}))["id"].as_str().unwrap().to_string();
    let cfg = json!({"v": 1, "rules": []});
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": cfg}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_formatting": cfg}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    fs::write(root.join("workspace.json"), "{\"name\":\"x\",\"readonly\":true}").unwrap();
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "row_formatting": cfg}));
    assert!(e.to_lowercase().contains("read-only") || e.to_lowercase().contains("readonly"), "{e}");
}
