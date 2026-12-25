//! Dashboard view layout (ADR-0068): saved views and the database "All rows"
//! can use layout "dashboard" with a `dashboard` config of live chart/metric
//! widgets bound to column keys of the owning database.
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
        ("budget", "Budget", json!({"prop_type": "number"})),
        ("score", "Score", json!({"prop_type": "number"})),
        ("owner", "Owner", json!({"prop_type": "text"})),
        ("notes", "Notes", json!({"prop_type": "text"})),
        ("secret", "Secret", json!({"prop_type": "text"})),
    ] {
        ok(conn, root, "add_column", json!({
            "tableId": tid, "key": key, "label": label, "field_type": "scalar", "config": pt
        }));
    }
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Alpha", "status": "Active", "budget": 100, "score": 4, "owner": "Ada", "notes": "hot", "secret": "x"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Beta", "status": "Done", "budget": 250, "score": 8, "owner": "Ada", "notes": "warm", "secret": "y"}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Gamma", "status": "Active", "budget": 50, "score": 6, "owner": "Grace", "notes": "cold", "secret": "z"}}));
    tid
}

fn sample_dashboard() -> Value {
    json!({
        "v": 1,
        "columns": 3,
        "widgets": [
            {
                "id": "W-11111111", "kind": "metric", "title": "Total budget",
                "aggregation": "sum", "field": "budget", "span": 1
            },
            {
                "id": "W-22222222", "kind": "chart", "title": "Budget by status",
                "type": "bar", "x": "status", "y": "budget", "aggregation": "sum",
                "groupBy": "owner", "palette": "theme", "legend": true,
                "legendPosition": "bottom", "stacked": false, "span": 2,
                "filter": {"combinator": "and", "children": [{"field": "notes", "op": "is_not_empty", "value": null}]}
            },
            {
                "id": "W-33333333", "kind": "future-widget", "title": "From the future",
                "unknown_key": {"nested": true}
            }
        ]
    })
}

#[test]
fn dashboard_view_layout_and_config_round_trip() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let dash = sample_dashboard();

    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Overview", "layout": "dashboard", "dashboard": dash
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["layout"], "dashboard");
    assert_eq!(v["dashboard"], dash, "upsert_view returns the dashboard config: {v}");

    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["layout"], "dashboard");
    assert_eq!(found["dashboard"], dash, "views lists the dashboard config: {found}");

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "dashboard");
    assert_eq!(t["dashboard"], dash, "table returns the active view's dashboard config: {t}");
    let tv = t["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap();
    assert_eq!(tv["dashboard"], dash, "table.views includes the dashboard config: {tv}");

    // Updating only the name keeps the dashboard config; null clears it.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Portfolio"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["dashboard"], dash, "renaming keeps dashboard config: {t}");

    // Switching layout away and back keeps the config stored on the view.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "table"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "table");
    assert_eq!(t["dashboard"], dash, "config survives switching layout: {t}");
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "dashboard"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t["layout"], "dashboard");
    assert_eq!(t["dashboard"], dash);

    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "dashboard": null}));
    assert!(cleared["dashboard"].is_null(), "{cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["dashboard"].is_null(), "{t}");

    // Fresh replay keeps the view record and its layout/config.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "layout": "dashboard", "dashboard": dash}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert_eq!(t2["layout"], "dashboard");
    assert_eq!(t2["dashboard"], dash, "fresh replay keeps dashboard config: {t2}");
}

#[test]
fn dashboard_config_validation_and_layout_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Dash", "layout": "dashboard"}))["id"].as_str().unwrap().to_string();

    for bad in [
        json!([]),
        json!({"columns": 1}),
        json!({"columns": 5}),
        json!({"columns": "3"}),
        json!({"widgets": "nope"}),
        json!({"widgets": [1]}),
        json!({"widgets": [{}]}),
        json!({"widgets": [{"id": "W-1", "kind": ""}]}),
        json!({"widgets": [{"id": "", "kind": "metric"}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "title": 5}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "span": 0}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "span": 5}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "span": true}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric"}, {"id": "W-1", "kind": "chart"}]}),
        json!({"widgets": [{"id": "W-1", "kind": "chart", "x": 5}]}),
        json!({"widgets": [{"id": "W-1", "kind": "chart", "legend": "yes"}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "field": 7}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "aggregation": 7}]}),
        json!({"widgets": [{"id": "W-1", "kind": "metric", "filter": {"combinator": "and", "children": [{"field": "budget", "op": "bogus", "value": 1}]}}]}),
        json!({"widgets": (0..65).map(|i| json!({"id": format!("W-{i}"), "kind": "metric"})).collect::<Vec<_>>() }),
    ] {
        let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "dashboard": bad}));
        assert!(e.contains("dashboard"), "{bad} -> {e}");
    }
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Bad", "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar|dashboard"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "layout": "gallery"}));
    assert!(e.contains("expected table|list|board|calendar|dashboard"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "dashboard": {"columns": 9}}));
    assert!(e.contains("dashboard"), "{e}");

    // Forward-compatible validation: unknown kinds/keys, incomplete widgets,
    // span "full", chart enums not known to core, valid nested filters.
    let forward = json!({
        "v": 99,
        "columns": 4,
        "extra_top": true,
        "widgets": [
            {"id": "W-a", "kind": "future-kind", "foo": 1},
            {"id": "W-b", "kind": "chart", "span": "full", "type": "sunburst", "x": "status", "extra": [1]},
            {"id": "W-c", "kind": "metric", "filter": {"combinator": "and", "children": [
                {"combinator": "or", "children": [{"field": "notes", "op": "contains", "value": "a"}]}
            ]}}
        ]
    });
    let saved = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "dashboard": forward}));
    assert_eq!(saved["dashboard"], forward, "unknown config is preserved verbatim: {saved}");
}

#[test]
fn dashboard_options_on_all_rows_and_view_isolation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let dash_db = json!({"v": 1, "widgets": [{"id": "W-db", "kind": "metric", "aggregation": "count"}]});
    let r = ok(&mut conn, &root, "set_view_options", json!({
        "kind": "database", "id": tid, "layout": "dashboard", "dashboard": dash_db
    }));
    assert_eq!(r["layout"], "dashboard", "{r}");
    assert_eq!(r["dashboard"], dash_db, "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "dashboard");
    assert_eq!(t["dashboard"], dash_db, "All pages dashboard config is returned: {t}");

    // A saved view's dashboard config wins when that view is selected; a view
    // without its own config does NOT fall back to the database's config.
    let dash_v = json!({"v": 1, "widgets": [{"id": "W-v", "kind": "metric", "aggregation": "count"}]});
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "View Dash", "layout": "dashboard", "dashboard": dash_v
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["dashboard"], dash_v);

    let plain = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Plain", "layout": "dashboard"
    }))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": plain}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(t["dashboard"].is_null(), "a view without a dashboard config never inherits the database's: {t}");

    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "dashboard": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": null}));
    assert!(t["dashboard"].is_null());
}

#[test]
fn dashboard_projection_includes_referenced_hidden_fields() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let dash = json!({
        "v": 1,
        "widgets": [
            {"id": "W-1", "kind": "metric", "aggregation": "sum", "field": "budget"},
            {"id": "W-2", "kind": "chart", "type": "bubble", "x": "score", "y": "budget", "size": "score", "value2": "score", "groupBy": "owner", "aggregation": "sum",
             "filter": {"combinator": "and", "children": [
                 {"field": "notes", "op": "is_not_empty", "value": null},
                 {"combinator": "or", "children": [{"field": "status", "op": "=", "value": "Active"}]}
             ]}}
        ]
    });
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Dash", "layout": "dashboard", "dashboard": dash,
        "visible_columns": ["title"]
    }))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Alpha").unwrap();
    for label in ["Budget", "Score", "Owner", "Notes", "Status"] {
        assert!(row.get(label).is_some(), "dashboard-referenced field {label} must be projected even when hidden: {row}");
    }
    assert!(row.get("Secret").is_none(), "unrelated hidden columns stay hidden: {row}");
}

#[test]
fn dashboard_ignore_row_limit_returns_all_filtered_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 1}));

    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["rows"].as_array().unwrap().len(), 1);
    assert_eq!(t["total"], 3);
    assert_eq!(t["has_more"], true);
    assert_eq!(t["row_limit"], 1);

    let full = ok(&mut conn, &root, "table", json!({"tableId": tid, "ignore_row_limit": true}));
    assert_eq!(full["rows"].as_array().unwrap().len(), 3, "ignore_row_limit returns all rows: {full}");
    assert_eq!(full["total"], 3);
    assert_eq!(full["loaded"], 3);
    assert_eq!(full["has_more"], false);
    assert_eq!(full["row_limit"], 1, "response still reports the configured database row_limit");

    // An explicit positive limit still wins over ignore_row_limit.
    let capped = ok(&mut conn, &root, "table", json!({"tableId": tid, "ignore_row_limit": true, "limit": 2}));
    assert_eq!(capped["rows"].as_array().unwrap().len(), 2);
    assert_eq!(capped["has_more"], true);

    // View filter still applies with ignore_row_limit.
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Active", "layout": "dashboard",
        "filter": {"combinator": "and", "children": [{"field": "status", "op": "=", "value": "Active"}]},
        "dashboard": {"v": 1, "widgets": [{"id": "W-1", "kind": "metric", "aggregation": "count"}]}
    }))["id"].as_str().unwrap().to_string();
    let filtered = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid, "ignore_row_limit": true}));
    assert_eq!(filtered["rows"].as_array().unwrap().len(), 2, "view filter applies: {filtered}");
}

#[test]
fn dashboard_writes_respect_locks_and_readonly_workspace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Dash", "layout": "dashboard"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "dashboard": {"v": 1, "widgets": []}}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "dashboard": {"v": 1, "widgets": []}}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    // read-only workspace blocks writes too.
    fs::write(root.join("workspace.json"), "{\"name\":\"x\",\"readonly\":true}").unwrap();
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "dashboard": {"v": 1, "widgets": []}}));
    assert!(e.to_lowercase().contains("read-only") || e.to_lowercase().contains("readonly"), "{e}");
}
