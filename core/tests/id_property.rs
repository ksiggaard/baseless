//! ID property type: generates immutable unique values on row creation, with
//! configurable prefix/suffix affixes.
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
fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Orders"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "name", "label": "Name", "field_type": "scalar", "config": {"prop_type": "text"}}));
    tid
}

#[test]
fn id_property_generates_unique_immutable_values_with_prefix_and_suffix() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let cid = ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "code", "label": "Code", "field_type": "scalar",
        "config": {"prop_type": "id", "id": {"prefix": "PRE-", "suffix": "-APP"}}
    }))["id"].as_str().unwrap().to_string();
    let r1 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"name": "One"}}));
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"name": "Two", "code": "MANUAL"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let row_for = |rid: &str| t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid).unwrap().clone();
    let a = row_for(r1["id"].as_str().unwrap());
    let b = row_for(r2["id"].as_str().unwrap());
    let code_a = a["Code"].as_str().unwrap().to_string();
    let code_b = b["Code"].as_str().unwrap().to_string();
    assert!(code_a.starts_with("PRE-") && code_a.ends_with("-APP"), "{code_a}");
    assert!(code_b.starts_with("PRE-") && code_b.ends_with("-APP"), "{code_b}");
    assert_ne!(code_a, code_b, "IDs are unique per database");
    assert_ne!(code_b, "MANUAL", "caller-supplied value is ignored on creation");
    // Row-page property exposure shows id type and read-only value.
    let pid = a["page"].as_str().unwrap();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let entry = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "code").expect("code property");
    assert_eq!(entry["type"], "id", "{entry}");
    assert_eq!(entry["value"], code_a, "{entry}");
    assert_eq!(entry["config"]["id"]["prefix"], "PRE-", "{entry}");
    // Manual edits are rejected through both cell and page-property paths.
    let e1 = err(&mut conn, &root, "set_cell", json!({"rowId": r1["id"], "key": "code", "value": "CHANGED"}));
    assert!(e1.to_lowercase().contains("id") || e1.to_lowercase().contains("generated"), "{e1}");
    let e2 = err(&mut conn, &root, "set_row_property", json!({"pageId": pid, "name": "code", "value": "CHANGED"}));
    assert!(e2.to_lowercase().contains("id") || e2.to_lowercase().contains("generated"), "{e2}");
    // Affix changes affect only future rows; existing IDs follow their document.
    ok(&mut conn, &root, "update_column", json!({
        "columnId": cid, "config": {"prop_type": "id", "id": {"prefix": "NEW-", "suffix": "-X"}}
    }));
    let t2 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let a2 = t2["rows"].as_array().unwrap().iter().find(|r| r["id"] == r1["id"]).unwrap();
    assert_eq!(a2["Code"], code_a, "existing ID stays stable after config change");
    let r3 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"name": "Three"}}));
    let t3 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let c = t3["rows"].as_array().unwrap().iter().find(|r| r["id"] == r3["id"]).unwrap();
    let code_c = c["Code"].as_str().unwrap();
    assert!(code_c.starts_with("NEW-") && code_c.ends_with("-X"), "{code_c}");
    assert_ne!(code_c, code_a);
}

#[test]
fn adding_or_converting_an_id_column_backfills_existing_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    for name in ["Alpha", "Beta", "Gamma"] {
        ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"name": name}}));
    }
    ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "code", "label": "Code", "field_type": "scalar",
        "config": {"prop_type": "id", "id": {"prefix": "B-", "suffix": "-Z"}}
    }));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let vals: Vec<String> = t["rows"].as_array().unwrap().iter().map(|r| r["Code"].as_str().unwrap().to_string()).collect();
    assert_eq!(vals.len(), 3);
    assert!(vals.iter().all(|v| v.starts_with("B-") && v.ends_with("-Z")), "{vals:?}");
    let mut unique = vals.clone();
    unique.sort();
    unique.dedup();
    assert_eq!(unique.len(), 3, "backfilled IDs are unique: {vals:?}");
    // Converting an existing text column to id backfills too.
    let cid = ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "alt", "label": "Alt", "field_type": "scalar", "config": {"prop_type": "text"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "update_column", json!({
        "columnId": cid, "config": {"prop_type": "id", "id": {"prefix": "ALT-", "suffix": ""}}
    }));
    let t2 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let alts: Vec<String> = t2["rows"].as_array().unwrap().iter().map(|r| r["Alt"].as_str().unwrap_or("").to_string()).collect();
    assert_eq!(alts.len(), 3);
    assert!(alts.iter().all(|v| v.starts_with("ALT-")), "{alts:?}");
}

#[test]
fn id_config_validation_rejects_non_string_affixes() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    for bad in [
        json!({"prop_type": "id", "id": "PRE-{ID}-APP"}),
        json!({"prop_type": "id", "id": {"prefix": 5}}),
        json!({"prop_type": "id", "id": {"suffix": false}}),
    ] {
        let e = err(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "code", "field_type": "scalar", "config": bad}));
        assert!(e.to_lowercase().contains("id") || e.to_lowercase().contains("prefix") || e.to_lowercase().contains("suffix"), "{bad} -> {e}");
    }
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "code", "field_type": "scalar", "config": {"prop_type": "id", "id": {"prefix": "PRE-", "suffix": "-APP"}}}));
}

#[test]
fn id_column_keyed_id_does_not_shadow_row_metadata() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "id", "label": "ID", "field_type": "scalar",
        "config": {"prop_type": "id", "id": {"prefix": "", "suffix": ""}}
    }));
    let added = ok(&mut conn, &root, "add_row", json!({
        "tableId": tid, "fields": {"name": "One"}
    }));
    let row_id = added["id"].as_str().unwrap().to_string();
    let page_id = added["page"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == row_id)
        .unwrap_or_else(|| panic!("row metadata id must stay the ROW id {row_id}; got rows: {t}"))
        .clone();
    let expected_generated = row_id.strip_prefix("ROW-").unwrap().to_ascii_uppercase();
    assert_eq!(row["ID"], expected_generated, "ID property column keeps its generated value: {row}");
    assert_eq!(row["page"], page_id, "page metadata must not be shadowed by a 'page' column: {row}");
    // The row metadata id must still address mutations (board drag/set_cell).
    ok(&mut conn, &root, "set_cell", json!({"rowId": row_id, "key": "name", "tableId": tid, "value": "Updated"}));
    ok(&mut conn, &root, "move_row", json!({"rowId": row_id, "index": 0, "tableId": tid}));
    // Grouping by the `id` column key must use the ID property value, not the
    // row metadata id (both share the name `id` in different namespaces).
    let grouped = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "group_by": {"field": "id"}}));
    let labels: Vec<&str> = grouped["groups"].as_array().unwrap().iter().filter_map(|g| g["label"].as_str()).collect();
    assert_eq!(labels, vec![expected_generated.as_str()], "grouped by ID column value: {grouped}");
    // A view that hides the ID column but filters/sorts on it must still carry
    // the hidden ID value so the renderer's client-side filter/sort matches the
    // core (the row metadata id is not the ID cell value).
    let vid = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Only name",
        "visible_columns": ["title"],
        "filter": {"combinator": "and", "children": [{"field": "id", "op": "=", "value": expected_generated}]},
        "sort": [{"field": "id", "direction": "asc"}]
    }))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let rows = t["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 1, "filter on hidden ID column keeps the row: {t}");
    assert_eq!(rows[0]["id"], row_id.as_str(), "row metadata id preserved: {t}");
    assert_eq!(rows[0]["ID"], expected_generated, "hidden filtered/sorted ID column value is projected: {t}");
}
