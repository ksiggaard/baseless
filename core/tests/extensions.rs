//! Extended databases: source rows + extension-owned columns/values keyed by
//! qualified field keys `__ext__/<ext_id>/<key>`. ADR-0084.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn write_segment(root: &std::path::Path, name: &str, ops: &[Value]) {
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":name,"origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256":sha256_hex(&body)});
    fs::write(root.join("log").join(format!("{name}.ndjson")), format!("{}\n{}", header, body)).unwrap();
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} should fail: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

struct W {
    root: std::path::PathBuf,
    conn: rusqlite::Connection,
    src: String,
    alice: String,
    bob: String,
}

fn setup() -> W {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let src = ok(&mut conn, &root, "create", json!({"kind":"database","title":"Employees"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId":src,"key":"department","label":"Department","field_type":"scalar"}));
    ok(&mut conn, &root, "add_column", json!({"tableId":src,"key":"level","label":"Level","field_type":"scalar"}));
    let alice = ok(&mut conn, &root, "add_row", json!({"tableId":src,"fields":{"title":"Alice","department":"Engineering","level":"Senior"}}))["id"].as_str().unwrap().to_string();
    let bob = ok(&mut conn, &root, "add_row", json!({"tableId":src,"fields":{"title":"Bob","department":"Design","level":"Mid"}}))["id"].as_str().unwrap().to_string();
    W { root, conn, src, alice, bob }
}

fn new_ext(w: &mut W, title: &str) -> String {
    let r = ok(&mut w.conn, &w.root, "create_extension", json!({"sourceTableId": w.src, "title": title}));
    let id = r["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "ingest", json!({}));
    id
}

fn table(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> Value {
    ok(conn, root, "table", json!({"tableId": id, "raw": true}))
}

fn col_names(t: &Value) -> Vec<String> {
    t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap().to_string()).collect()
}

fn row_by_title<'a>(t: &'a Value, title: &str) -> &'a Value {
    t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == title).unwrap_or_else(|| panic!("row {title} missing in {t}"))
}

#[test]
fn extension_creation_reads_source_rows_and_columns_read_only() {
    let mut w = setup();
    let r = ok(&mut w.conn, &w.root, "create_extension", json!({"sourceTableId": w.src, "title": "Performance Review 2025"}));
    let ext = r["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "ingest", json!({}));

    // Nested under its source in the sidebar and bound to it.
    let s = ok(&mut w.conn, &w.root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == ext.as_str()).unwrap();
    assert_eq!(el["parent_id"], w.src.as_str(), "{el}");
    assert_eq!(el["source_table_id"], w.src.as_str(), "{el}");

    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"performance","label":"Performance","field_type":"scalar"}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"growth","label":"Growth potential","field_type":"scalar"}));

    let t = table(&mut w.conn, &w.root, &ext);
    assert_eq!(t["source_table_id"], w.src.as_str(), "{t}");
    assert_eq!(col_names(&t), vec!["Name", "Department", "Level", "Performance", "Growth potential"]);
    let defs = t["column_defs"].as_array().unwrap();
    for key in ["title", "department", "level"] {
        let d = defs.iter().find(|d| d["key"] == key).unwrap();
        assert_eq!(d["read_only"], true, "source column {key}: {d}");
        assert_eq!(d["inherited"], true, "source column {key}: {d}");
    }
    for key in ["performance", "growth"] {
        let d = defs.iter().find(|d| d["key"] == key).unwrap();
        assert_eq!(d["read_only"], false, "extension column {key}: {d}");
    }
    assert_eq!(t["rows"].as_array().unwrap().len(), 2);
    assert_eq!(row_by_title(&t, "Alice")["Department"], "Engineering");
    assert_eq!(row_by_title(&t, "Bob")["Level"], "Mid");

    // Extension of an extension is rejected (depth 1).
    let e = err(&mut w.conn, &w.root, "create_extension", json!({"sourceTableId": ext, "title": "Nested"}));
    assert!(e.contains("extension"), "{e}");

    // Extension columns reject formula/rollup and raw prefix keys.
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"f","label":"F","field_type":"formula","config":{"formula":{"expr":"1"}}})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"r","label":"R","field_type":"rollup","config":{"rollup":{"relation":"x","aggregate":"count"}}})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"__ext__/x","label":"X"})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":w.src,"key":"__ext__/x","label":"X"})).is_empty());
}

#[test]
fn extension_values_are_isolated_from_source_and_siblings() {
    let mut w = setup();
    let ext25 = new_ext(&mut w, "Performance Review 2025");
    let ext26 = new_ext(&mut w, "Performance Review 2026");
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext25,"key":"performance","label":"Performance","field_type":"scalar"}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext26,"key":"performance","label":"Performance","field_type":"scalar"}));
    // Sibling extensions may use the same extra column key/label.
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext25,"key":"retention","label":"Retention risk","field_type":"set"}));
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext26,"key":"retention","label":"Retention risk","field_type":"set"}));

    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext25,"key":"performance","value":"Exceeds"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext25,"key":"retention","value":["high","critical"]}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext26,"key":"performance","value":"Meets"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext26,"key":"retention","value":["low"]}));

    let t25 = table(&mut w.conn, &w.root, &ext25);
    assert_eq!(row_by_title(&t25, "Alice")["Performance"], "Exceeds");
    assert_eq!(row_by_title(&t25, "Alice")["Retention risk"], json!(["critical", "high"]));
    let t26 = table(&mut w.conn, &w.root, &ext26);
    assert_eq!(row_by_title(&t26, "Alice")["Performance"], "Meets");
    assert_eq!(row_by_title(&t26, "Alice")["Retention risk"], json!(["low"]));

    // Source schema and row values stay pristine: no extension columns, only
    // qualified storage keys for extra values.
    let src_t = table(&mut w.conn, &w.root, &w.src);
    assert_eq!(col_names(&src_t), vec!["Name", "Department", "Level"]);
    assert!(!src_t.to_string().contains("Exceeds"));
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM columns WHERE table_id = '{}' AND key IN ('performance','retention')", w.src)}));
    assert_eq!(q["rows"][0]["n"], 0, "{q}");
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT field_key, value_json FROM row_field_scalar WHERE row_id = '{}' AND field_key = '__ext__/{}/performance'", w.alice, ext25)}));
    assert_eq!(q["rows"][0]["value_json"], "\"Exceeds\"", "{q}");

    // Source columns are read-only in extension context; raw qualified keys are rejected.
    let e = err(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext25,"key":"department","value":"Sales"}));
    assert!(e.contains("read") || e.contains("inherited") || e.contains("source"), "{e}");
    assert!(!err(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"key":format!("__ext__/{}/performance", ext25),"value":"Raw"})).is_empty());

    // Source edits are visible in all extensions; source adds appear too.
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"key":"department","value":"Platform"}));
    let charlie = ok(&mut w.conn, &w.root, "add_row", json!({"tableId":w.src,"fields":{"title":"Charlie","department":"Ops"}}))["id"].as_str().unwrap().to_string();
    assert_eq!(row_by_title(&table(&mut w.conn, &w.root, &ext25), "Alice")["Department"], "Platform");
    assert_eq!(row_by_title(&table(&mut w.conn, &w.root, &ext26), "Charlie")["Department"], "Ops");
    let src_t = table(&mut w.conn, &w.root, &w.src);
    assert_eq!(src_t["rows"].as_array().unwrap().len(), 3);

    // Adding a row through an extension creates a canonical source row; extension
    // fields are stored as extension data and returned as canonical ids.
    let added = ok(&mut w.conn, &w.root, "add_row", json!({"tableId":ext25,"fields":{"title":"Dana","department":"Data","performance":"Strong"}}));
    assert_eq!(added["table_id"], w.src.as_str(), "{added}");
    let dana = added["id"].as_str().unwrap().to_string();
    let src_t = table(&mut w.conn, &w.root, &w.src);
    assert_eq!(src_t["rows"].as_array().unwrap().len(), 4);
    assert_eq!(row_by_title(&src_t, "Dana")["Department"], "Data");
    let t25 = table(&mut w.conn, &w.root, &ext25);
    assert_eq!(row_by_title(&t25, "Dana")["Performance"], "Strong");
    // The new row also appears in the sibling with empty extra value.
    assert_eq!(row_by_title(&table(&mut w.conn, &w.root, &ext26), "Dana")["Performance"], Value::Null);
    // Page parent is the canonical source table id.
    let page_id = added["page"].as_str().unwrap();
    let page = ok(&mut w.conn, &w.root, "page", json!({"id": page_id}));
    assert_eq!(page["row"]["table_id"], w.src.as_str(), "{page}");

    // Collision rules both ways (key and label), and raw prefix reserved.
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext25,"key":"department","label":"Dept 2"})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext25,"key":"dept2","label":"  department  "})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":w.src,"key":"performance","label":"Perf 2"})).is_empty());
    assert!(!err(&mut w.conn, &w.root, "add_column", json!({"tableId":w.src,"key":"perf2","label":"PERFORMANCE"})).is_empty());

    // Deleting a row from an extension warns first, then deletes the canonical
    // source row and removes it from siblings.
    let warn = ok(&mut w.conn, &w.root, "delete_row", json!({"rowId":w.alice,"tableId":ext25}));
    assert_eq!(warn["needs_confirmation"], true, "{warn}");
    assert_eq!(warn["source_table_id"], w.src.as_str(), "{warn}");
    let exts = warn["extensions"].as_array().unwrap();
    assert!(exts.iter().any(|e| e["id"] == ext25.as_str()), "{warn}");
    assert!(exts.iter().any(|e| e["id"] == ext26.as_str()), "{warn}");
    assert_eq!(table(&mut w.conn, &w.root, &w.src)["rows"].as_array().unwrap().len(), 4, "warning must not delete");
    let del = ok(&mut w.conn, &w.root, "delete_row", json!({"rowId":w.alice,"tableId":ext25,"confirm":true}));
    assert_eq!(del["deleted"], true, "{del}");
    assert_eq!(table(&mut w.conn, &w.root, &w.src)["rows"].as_array().unwrap().len(), 3);
    assert!(table(&mut w.conn, &w.root, &ext25)["rows"].as_array().unwrap().iter().all(|r| r["Name"] != "Alice"));
    assert!(table(&mut w.conn, &w.root, &ext26)["rows"].as_array().unwrap().iter().all(|r| r["Name"] != "Alice"));
    assert!(table(&mut w.conn, &w.root, &ext26)["rows"].as_array().unwrap().iter().any(|r| r["id"] == dana.as_str()));

    // Source-context delete also warns when a row carries extension data (Bob is untouched so add data).
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.bob,"tableId":ext26,"key":"performance","value":"Solid"}));
    let warn2 = ok(&mut w.conn, &w.root, "delete_row", json!({"rowId":w.bob}));
    assert_eq!(warn2["needs_confirmation"], true, "{warn2}");
    assert!(table(&mut w.conn, &w.root, &w.src)["rows"].as_array().unwrap().iter().any(|r| r["Name"] == "Bob"));
    ok(&mut w.conn, &w.root, "delete_row", json!({"rowId":w.bob,"confirm":true}));
    assert!(table(&mut w.conn, &w.root, &w.src)["rows"].as_array().unwrap().iter().all(|r| r["Title"] != "Bob"));
    // Plain row without extension data deletes without a warning.
    let plain = ok(&mut w.conn, &w.root, "delete_row", json!({"rowId":charlie}));
    assert_eq!(plain["deleted"], true, "{plain}");
}

#[test]
fn discarding_an_extension_removes_only_its_columns_values_and_views() {
    let mut w = setup();
    let ext = new_ext(&mut w, "Performance Review 2025");
    let sibling = new_ext(&mut w, "Performance Review 2026");
    for id in [&ext, &sibling] {
        ok(&mut w.conn, &w.root, "add_column", json!({"tableId":id,"key":"performance","label":"Performance","field_type":"scalar"}));
    }
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"performance","value":"Exceptional"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":sibling,"key":"performance","value":"Meets"}));
    // A saved view on the extension.
    ok(&mut w.conn, &w.root, "upsert_view", json!({"tableId":ext,"name":"Top performers","layout":"table"}));

    let d = ok(&mut w.conn, &w.root, "delete_element", json!({"kind":"database","id":ext}));
    assert_eq!(d["deleted"], true, "{d}");
    assert!(!err(&mut w.conn, &w.root, "table", json!({"tableId":ext})).is_empty());

    // Source and sibling are untouched.
    let src_t = table(&mut w.conn, &w.root, &w.src);
    assert_eq!(src_t["rows"].as_array().unwrap().len(), 2);
    assert_eq!(col_names(&src_t), vec!["Name", "Department", "Level"]);
    let sib_t = table(&mut w.conn, &w.root, &sibling);
    assert_eq!(row_by_title(&sib_t, "Alice")["Performance"], "Meets");
    // No live extension columns/views/qualified values remain.
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM columns WHERE table_id = '{}' AND deleted = 0", ext)}));
    assert_eq!(q["rows"][0]["n"], 0, "{q}");
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM views WHERE table_id = '{}' AND deleted = 0", ext)}));
    assert_eq!(q["rows"][0]["n"], 0, "{q}");
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM row_field_scalar WHERE field_key LIKE '__ext__/{}/%' AND deleted = 0", ext)}));
    assert_eq!(q["rows"][0]["n"], 0, "{q}");

    // Replaying the log in a fresh index reproduces the discard without damaging the source.
    let mut fresh = db::open(&w.root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &w.root, "ingest", json!({}));
    assert!(call(&mut fresh, &w.root, json!({"id":1,"cmd":"table","args":{"tableId":ext}}))["ok"] == false);
    let fresh_src = ok(&mut fresh, &w.root, "table", json!({"tableId":w.src,"raw":true}));
    assert_eq!(fresh_src["rows"].as_array().unwrap().len(), 2);
    let fresh_sib = ok(&mut fresh, &w.root, "table", json!({"tableId":sibling,"raw":true}));
    assert_eq!(row_by_title(&fresh_sib, "Alice")["Performance"], "Meets");
}

#[test]
fn merge_extension_preview_and_actual_merge_move_schema_and_values() {
    let mut w = setup();
    let ext = new_ext(&mut w, "Review");
    let col_id = ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"performance","label":"Performance","field_type":"scalar"}))["id"].as_str().unwrap().to_string();
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"strengths","label":"Strengths","field_type":"set"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"performance","value":"Exceeds"}));
    ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"strengths","value":["mentoring","design"]}));

    // Preview does not write.
    let preview = ok(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext,"dryRun":true}));
    assert_eq!(preview["dry_run"], true, "{preview}");
    assert_eq!(preview["can_merge"], true, "{preview}");
    assert_eq!(preview["extension_id"], ext.as_str(), "{preview}");
    assert_eq!(preview["source_table_id"], w.src.as_str(), "{preview}");
    assert_eq!(preview["conflicts"].as_array().unwrap().len(), 0, "{preview}");
    let pcols = preview["columns"].as_array().unwrap();
    assert!(pcols.iter().any(|c| c["id"] == col_id.as_str() && c["key"] == "performance"), "{preview}");
    assert_eq!(preview["rows_with_values"], 1, "{preview}");
    assert_eq!(preview["row_count"], 2, "{preview}");
    assert_eq!(col_names(&table(&mut w.conn, &w.root, &w.src)), vec!["Name", "Department", "Level"]);
    assert_eq!(row_by_title(&table(&mut w.conn, &w.root, &w.src), "Alice")["Performance"], Value::Null);

    // Actual merge moves columns to source with the same ids and copies values.
    let merged = ok(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext}));
    assert_eq!(merged["merged"], true, "{merged}");
    assert!(call(&mut w.conn, &w.root, json!({"id":1,"cmd":"table","args":{"tableId":ext}}))["ok"] == false);
    let src_t = table(&mut w.conn, &w.root, &w.src);
    assert_eq!(col_names(&src_t), vec!["Name", "Department", "Level", "Performance", "Strengths"]);
    let defs = src_t["column_defs"].as_array().unwrap();
    let moved = defs.iter().find(|d| d["key"] == "performance").unwrap();
    assert_eq!(moved["id"], col_id.as_str(), "{moved}");
    assert_eq!(row_by_title(&src_t, "Alice")["Performance"], "Exceeds");
    assert_eq!(row_by_title(&src_t, "Alice")["Strengths"], json!(["design", "mentoring"]));
    // Live qualified values were tombstoned.
    let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM row_field_scalar WHERE field_key = '__ext__/{}/performance' AND deleted = 0", ext)}));
    assert_eq!(q["rows"][0]["n"], 0, "{q}");

    // Fresh replay sees the merged state.
    let mut fresh = db::open(&w.root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &w.root, "ingest", json!({}));
    let fresh_src = ok(&mut fresh, &w.root, "table", json!({"tableId":w.src,"raw":true}));
    assert_eq!(row_by_title(&fresh_src, "Alice")["Performance"], "Exceeds");
    assert_eq!(row_by_title(&fresh_src, "Alice")["Strengths"], json!(["design", "mentoring"]));
}

#[test]
fn merge_rejects_column_collisions() {
    let mut w = setup();
    let ext = new_ext(&mut w, "Review");
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"performance","label":"Performance","field_type":"scalar"}));
    // Simulate a legacy source column that collides with the extension column.
    write_segment(&w.root, "collide", &[
        json!({"op_id":"c1","hlc":"2026-12-27T20:00:01Z-0001-n","node_id":"n","entity_id":"COL-COLLIDE","entity_type":"column","op":"upsert","fields":{"table_id":w.src,"key":"performance","label":"Performance","field_type":"scalar"}}),
    ]);
    ok(&mut w.conn, &w.root, "ingest", json!({}));
    let preview = ok(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext,"dryRun":true}));
    assert_eq!(preview["can_merge"], false, "{preview}");
    assert!(!preview["conflicts"].as_array().unwrap().is_empty(), "{preview}");
    let e = err(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext}));
    assert!(e.contains("conflict") || e.contains("exists"), "{e}");
    // Extension and source remain intact after the rejected merge.
    assert!(call(&mut w.conn, &w.root, json!({"id":1,"cmd":"table","args":{"tableId":ext}}))["ok"] == true);
}

#[test]
fn locks_block_extension_mutations_discard_and_merge() {
    let mut w = setup();
    let ext = new_ext(&mut w, "Locked review");
    ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"performance","label":"Performance","field_type":"scalar"}));
    ok(&mut w.conn, &w.root, "set_locked", json!({"kind":"database","id":ext,"locked":true}));

    let e = err(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"performance","value":"X"}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "add_row", json!({"tableId":ext,"fields":{"title":"Zed"}}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "delete_element", json!({"kind":"database","id":ext}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext}));
    assert!(e.contains("locked"), "{e}");

    ok(&mut w.conn, &w.root, "set_locked", json!({"kind":"database","id":ext,"locked":false}));
    // Locking the source blocks shared-row and extension writes/deletes.
    ok(&mut w.conn, &w.root, "set_locked", json!({"kind":"database","id":w.src,"locked":true}));
    let e = err(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"performance","value":"X"}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "add_row", json!({"tableId":ext,"fields":{"title":"Zed"}}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "delete_row", json!({"rowId":w.alice,"tableId":ext}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut w.conn, &w.root, "merge_extension", json!({"extensionId":ext}));
    assert!(e.contains("locked"), "{e}");
}

#[test]
fn deleting_a_source_database_discards_its_extensions() {
    for mode in ["cascade", "orphan"] {
        let mut w = setup();
        let ext = new_ext(&mut w, "Review");
        ok(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"performance","label":"Performance","field_type":"scalar"}));
        ok(&mut w.conn, &w.root, "set_cell", json!({"rowId":w.alice,"tableId":ext,"key":"performance","value":"Good"}));
        ok(&mut w.conn, &w.root, "delete_element", json!({"kind":"database","id":w.src,"mode":mode}));
        assert!(!err(&mut w.conn, &w.root, "table", json!({"tableId":w.src})).is_empty());
        assert!(!err(&mut w.conn, &w.root, "table", json!({"tableId":ext})).is_empty(), "extension discarded ({mode})");
        let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM columns WHERE table_id = '{}' AND deleted = 0", ext)}));
        assert_eq!(q["rows"][0]["n"], 0, "{mode}: {q}");
        let q = ok(&mut w.conn, &w.root, "query", json!({"sql": format!("SELECT COUNT(*) AS n FROM row_field_scalar WHERE field_key LIKE '__ext__/{}/%' AND deleted = 0", ext)}));
        assert_eq!(q["rows"][0]["n"], 0, "{mode}: {q}");
        let s = ok(&mut w.conn, &w.root, "sidebar", json!({}));
        assert!(s["elements"].as_array().unwrap().iter().all(|e| e["id"] != ext.as_str()), "{mode}: extension not in sidebar: {s}");
    }
}

#[test]
fn extension_relation_target_and_reverse_creation_limits() {
    let mut w = setup();
    let ext = new_ext(&mut w, "Review");
    // Relation from extension to a normal table is allowed; reverse-column creation is not.
    let e = err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"dept_rel","label":"Dept rel","field_type":"edge_ref","config":{"relation":{"target_table":w.src}},"create_reverse_column":true}));
    assert!(!e.is_empty());
    // A normal source relation targeting an extension is rejected.
    let ext2 = new_ext(&mut w, "Other");
    let e = err(&mut w.conn, &w.root, "add_column", json!({"tableId":ext,"key":"other_rel","label":"Other rel","field_type":"edge_ref","config":{"relation":{"target_table":ext2}}}));
    assert!(e.contains("extension") || e.contains("target"), "{e}");
}
