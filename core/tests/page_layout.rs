//! Database-wide page property layout config (ADR-0074): custom sections,
//! tabs and per-property size/display options shared by every row page.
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

fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) -> (String, String) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tickets"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "status", "label": "Status", "field_type": "scalar", "config": {"prop_type": "select", "options": [{"name": "Open", "color": "blue"}]}}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "notes", "label": "Notes", "field_type": "scalar", "config": {"prop_type": "long_text"}}));
    let _rid = ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "First", "status": "Open", "notes": "hello"}}))["id"].as_str().unwrap().to_string();
    let pid = ok(conn, root, "table", json!({"tableId": tid, "raw": true}))["rows"][0]["page"].as_str().unwrap().to_string();
    (tid, pid)
}

fn sample_layout() -> Value {
    json!({
        "v": 1,
        "tabs": [
            {"id": "PT-overview", "name": "Overview"},
            {"id": "PT-details", "name": "Details"}
        ],
        "sections": [
            {"id": "PS-main", "name": "Summary", "tab": "PT-overview", "properties": [
                {"key": "status", "size": "large", "mode": "default"}
            ]},
            {"id": "PS-long", "name": "Long text", "tab": "PT-details", "properties": [
                {"key": "notes", "size": "full", "mode": "card"}
            ]}
        ]
    })
}

#[test]
fn page_layout_round_trips_on_database_table_and_row_page() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, pid) = seed(&mut conn, &root);
    let layout = sample_layout();

    let tv = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": layout}));
    assert_eq!(tv["page_layout"], layout, "{tv}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t["page_layout"], layout, "{t}");
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["page_layout"], layout, "{pg}");

    // null clears; fresh replay from the op-log preserves the layout.
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert!(t["page_layout"].is_null(), "{t}");
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": layout}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t2["page_layout"], layout, "fresh replay keeps page layout: {t2}");
    let pg2 = ok(&mut fresh, &root, "page", json!({"id": pid}));
    assert_eq!(pg2["page_layout"], layout, "fresh replay page keeps layout: {pg2}");
}

#[test]
fn page_layout_validation_and_forward_compatibility() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _) = seed(&mut conn, &root);
    let good_filter = json!({"combinator": "and", "children": []});
    let _ = good_filter;
    for bad in [
        json!([]),
        json!({"tabs": "nope"}),
        json!({"tabs": [{"id": "", "name": "A"}]}),
        json!({"tabs": [{"id": "T1", "name": "A"}, {"id": "T1", "name": "B"}]}),
        json!({"sections": "nope"}),
        json!({"sections": [{"id": "S1", "properties": "nope"}]}),
        json!({"sections": [{"id": "S1", "properties": [1]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": ""}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a"}]}, {"id": "S2", "properties": [{"key": "a"}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "size": "huge"}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "mode": "sparkle"}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a"}]}, {"id": "S1", "properties": [{"key": "b"}]}]}),
        json!({"sections": [{"id": "S1", "columns": 3, "properties": [{"key": "a"}]}]}),
        json!({"sections": [{"id": "S1", "columns": "two", "properties": [{"key": "a"}]}]}),
        json!({"sections": [{"id": "S1", "collapsed": "yes", "properties": [{"key": "a"}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": "red"}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": {"rules": "nope"}}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": {"rules": [{"op": "??", "value": 1, "color": "red"}]}}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": {"rules": [{"op": ">", "value": "abc", "color": "red"}]}}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": {"rules": [{"op": ">=", "value": 10, "color": "sparkle"}]}}]}]}),
        json!({"sections": [{"id": "S1", "properties": [{"key": "a", "style": {"rules": [{"op": "contains", "value": "", "color": "red"}]}}]}]}),
    ] {
        let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": bad}));
        assert!(e.contains("page_layout"), "{bad} -> {e}");
    }
    // Every display mode and size is accepted.
    for (mode, size) in [("stat", "large"), ("callout", "full"), ("meter", "normal"), ("records", "full")] {
        let accepted = json!({"sections": [{"id": "PS-a", "name": "A", "properties": [
            {"key": "status", "size": size, "mode": mode}
        ]}]});
        ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": accepted}));
    }
    // Section columns/collapse and per-property style rules are accepted.
    let advanced = json!({
        "v": 1,
        "sections": [{"id": "PS-a", "name": "Main", "columns": 2, "collapsed": true, "properties": [
            {"key": "status", "size": "large", "mode": "stat", "style": {"rules": [
                {"id": "r1", "op": ">=", "value": 70, "color": "green"},
                {"op": "contains", "value": "risk", "color": "orange"}
            ]}}
        ]}]
    });
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": advanced}));
    // Unknown keys are preserved for forward compatibility.
    let forward = json!({
        "v": 1, "future_top": true,
        "tabs": [{"id": "PT-a", "name": "One", "future_tab": 1}],
        "sections": [{"id": "PS-a", "name": "Main", "tab": "PT-a", "future_section": true, "columns": 2, "collapsed": false, "properties": [
            {"key": "status", "size": "large", "mode": "card", "future_prop": "x", "style": {"future_style": true, "rules": [
                {"op": ">", "value": 1, "color": "green", "future_rule": "keep"}
            ]}}
        ]}]
    });
    let saved = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": forward}));
    assert_eq!(saved["page_layout"], forward);
}

#[test]
fn page_layout_writes_respect_locks_and_readonly_workspace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _) = seed(&mut conn, &root);
    let layout = sample_layout();
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": layout}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    fs::write(root.join("workspace.json"), "{\"name\":\"x\",\"readonly\":true}").unwrap();
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "page_layout": layout}));
    assert!(e.to_lowercase().contains("read-only") || e.to_lowercase().contains("readonly"), "{e}");
}
