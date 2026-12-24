//! Database page templates: multiple templates per database, default template,
//! preset properties/title/content, inline databases and dynamic references.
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

fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "status", "label": "Status", "field_type": "scalar", "config": {"prop_type": "select"}}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "notes", "label": "Notes", "field_type": "scalar"}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "due", "label": "Due", "field_type": "scalar"}));
    tid
}

#[test]
fn templates_are_listed_and_can_be_created_edited_defaulted_and_deleted() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let t1 = ok(&mut conn, &root, "create_template", json!({
        "tableId": tid, "name": "Bug report", "title": "New bug", "properties": {"status": "Open"}, "default": true
    }));
    let id1 = t1["id"].as_str().unwrap().to_string();
    assert!(id1.starts_with("DOC-"), "{t1}");
    let t2 = ok(&mut conn, &root, "create_template", json!({
        "tableId": tid, "name": "Feature", "properties": {"status": "Idea"}
    }));
    let id2 = t2["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let list = t["templates"].as_array().expect("table.templates");
    assert_eq!(list.len(), 2, "{t}");
    let a = list.iter().find(|x| x["id"] == id1.as_str()).unwrap();
    assert_eq!(a["name"], "Bug report");
    assert_eq!(a["title"], "New bug");
    assert_eq!(a["default"], true);
    assert_eq!(a["properties"]["status"], "Open");
    // Making the second template default clears the first.
    ok(&mut conn, &root, "update_template", json!({"id": id2, "default": true, "name": "Feature request", "title": "Feature"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let list = t["templates"].as_array().unwrap();
    assert_eq!(list.iter().filter(|x| x["default"] == true).count(), 1, "{t}");
    assert_eq!(list.iter().find(|x| x["id"] == id2.as_str()).unwrap()["default"], true);
    assert_eq!(list.iter().find(|x| x["id"] == id1.as_str()).unwrap()["name"], "Bug report");
    // Edit template content through save_page; delete removes it from the list and disk.
    ok(&mut conn, &root, "save_page", json!({"id": id1, "title": "Bug report", "blocks": [{"type": "paragraph", "text": "Steps"}]}));
    ok(&mut conn, &root, "delete_template", json!({"id": id1}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let list = t["templates"].as_array().unwrap();
    assert_eq!(list.len(), 1, "{t}");
    assert!(!list.iter().any(|x| x["id"] == id1.as_str()));
    assert!(call(&mut conn, &root, json!({"id": 1, "cmd": "page", "args": {"id": id1}}))["ok"] == false);
}

#[test]
fn add_row_applies_default_template_with_title_props_content_and_inline_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let tpl = ok(&mut conn, &root, "create_template", json!({
        "tableId": tid, "name": "Bug report", "title": "@prop.Status bug",
        "properties": {"status": "Open", "notes": "Preset note"}, "default": true
    }));
    let tpl_id = tpl["id"].as_str().unwrap().to_string();
    let inline = json!({"v": 1, "id": "INL-1", "table_id": tid, "views": []}).to_string();
    ok(&mut conn, &root, "save_page", json!({
        "id": tpl_id, "title": "Bug report",
        "blocks": [
            {"type": "paragraph", "text": "Status: @prop.Status; notes: @prop.Notes; page: @page.title"},
            {"type": "inlinedb", "text": inline}
        ]
    }));
    // Default template: no templateId argument.
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let page_id = row["page"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let r = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == row["id"]).unwrap();
    assert_eq!(r["Status"], "Open", "{t}");
    assert_eq!(r["Notes"], "Preset note", "{t}");
    assert_eq!(r["Name"], "Open bug", "{r}");
    let pg = ok(&mut conn, &root, "page", json!({"id": page_id}));
    assert_eq!(pg["title"], "Open bug", "{pg}");
    let body = pg["body"].as_str().unwrap();
    assert!(body.contains("Status: Open; notes: Preset note; page: Open bug"), "{body}");
    assert!(pg["blocks"].as_array().unwrap().iter().any(|b| b["type"] == "inlinedb" && b["text"] == inline), "{pg}");
    // Explicit blank skips the default template.
    let blank = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "templateId": ""}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let r = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == blank["id"]).unwrap();
    assert_eq!(r["Name"], "Untitled", "{r}");
    assert_eq!(r["Status"], Value::Null, "{r}");
    let pg = ok(&mut conn, &root, "page", json!({"id": blank["page"]}));
    assert_eq!(pg["body"], "", "{pg}");
}

#[test]
fn add_row_selects_an_explicit_template_and_caller_fields_win() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let a = ok(&mut conn, &root, "create_template", json!({"tableId": tid, "name": "A", "properties": {"status": "A"}}));
    let b = ok(&mut conn, &root, "create_template", json!({"tableId": tid, "name": "B", "title": "Bee", "properties": {"status": "B", "notes": "bee"}}));
    ok(&mut conn, &root, "save_page", json!({"id": a["id"], "title": "A", "blocks": [{"type": "paragraph", "text": "body A"}]}));
    ok(&mut conn, &root, "save_page", json!({"id": b["id"], "title": "B", "blocks": [{"type": "paragraph", "text": "body B"}]}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "templateId": b["id"], "fields": {"title": "Custom", "status": "Mine"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let r = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == row["id"]).unwrap();
    assert_eq!(r["Name"], "Custom");
    assert_eq!(r["Status"], "Mine");
    assert_eq!(r["Notes"], "bee");
    let pg = ok(&mut conn, &root, "page", json!({"id": row["page"]}));
    assert_eq!(pg["body"], "body B\n");
}

#[test]
fn templates_resolve_dynamic_date_and_property_references() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let tpl = ok(&mut conn, &root, "create_template", json!({
        "tableId": tid, "name": "Dates", "title": "Dated @date.today",
        "properties": {"status": "Scheduled", "due": "@date.today"}
    }));
    let body = "today=@date.today yesterday=@date.yesterday tomorrow=@date.tomorrow year=@date.today.year month=@date.today.month day=@date.today.day now=@date.now hour=@date.now.hour minute=@date.now.minute second=@date.now.second tz=@date.now.timezone named=@prop.Status unknown=@prop.Nope";
    ok(&mut conn, &root, "save_page", json!({"id": tpl["id"], "title": "Dates", "blocks": [{"type": "paragraph", "text": body}]}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "templateId": tpl["id"]}));
    let pg = ok(&mut conn, &root, "page", json!({"id": row["page"]}));
    let b = pg["body"].as_str().unwrap();
    let today = &pg["title"].as_str().unwrap()["Dated ".len()..];
    assert!(today.len() == 10 && today.as_bytes()[4] == b'-' && today.as_bytes()[7] == b'-', "date title: {}", pg["title"]);
    assert!(b.contains(&format!("today={today}")), "{b}");
    assert!(b.contains("yesterday="), "{b}");
    assert!(b.contains("tomorrow="), "{b}");
    assert!(b.contains(&format!("year={}", &today[0..4])), "{b}");
    assert!(b.contains(&format!("month={}", &today[5..7])), "{b}");
    assert!(b.contains(&format!("day={}", &today[8..10])), "{b}");
    assert!(b.contains("tz=UTC"), "{b}");
    assert!(b.contains("named=Scheduled"), "{b}");
    assert!(b.contains("unknown=@prop.Nope"), "unknown tokens stay visible: {b}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let r = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == row["id"]).unwrap();
    assert_eq!(r["Due"], today, "{r}");
}

#[test]
fn template_pages_are_hidden_from_sidebar_library_and_search() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let tpl = ok(&mut conn, &root, "create_template", json!({"tableId": tid, "name": "Secret Template", "default": true}));
    let tpl_id = tpl["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": tpl_id, "title": "Secret Template", "blocks": [{"type": "paragraph", "text": "very secret template text"}]}));
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    assert!(!s["elements"].as_array().unwrap().iter().any(|e| e["id"] == tpl_id.as_str()), "{s}");
    let lib = ok(&mut conn, &root, "library", json!({}));
    assert!(!lib["elements"].as_array().unwrap().iter().any(|e| e["id"] == tpl_id.as_str()), "{lib}");
    let search = ok(&mut conn, &root, "search", json!({"query": "very secret template"}));
    assert!(!search["results"].as_array().unwrap().iter().any(|e| e["id"] == tpl_id.as_str()), "{search}");
}

#[test]
fn template_page_exposes_inline_metadata_and_preset_properties() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let tpl = ok(&mut conn, &root, "create_template", json!({
        "tableId": tid, "name": "Bug report", "title": "New bug",
        "properties": {"status": "Open", "notes": "Preset note"}, "default": true
    }));
    let tpl_id = tpl["id"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": tpl_id}));
    let meta = &pg["template"];
    assert_eq!(meta["table_id"], tid.as_str(), "{pg}");
    assert_eq!(meta["name"], "Bug report", "{pg}");
    assert_eq!(meta["title"], "New bug", "{pg}");
    assert_eq!(meta["default"], true, "{pg}");
    let props = pg["template_properties"].as_array().expect("template_properties");
    let status = props.iter().find(|p| p["name"] == "status").expect("status property");
    assert_eq!(status["label"], "Status");
    assert_eq!(status["type"], "select");
    assert_eq!(status["value"], "Open");
    let notes = props.iter().find(|p| p["name"] == "notes").expect("notes property");
    assert_eq!(notes["value"], "Preset note");
    // Editing metadata through update_template is reflected by a fresh page read.
    ok(&mut conn, &root, "update_template", json!({
        "id": tpl_id, "name": "Bug", "title": null, "properties": {"status": "Closed"}
    }));
    let pg = ok(&mut conn, &root, "page", json!({"id": tpl_id}));
    assert_eq!(pg["template"]["name"], "Bug", "{pg}");
    assert_eq!(pg["template"]["title"], "Bug", "{pg}");
    let props = pg["template_properties"].as_array().unwrap();
    let status = props.iter().find(|p| p["name"] == "status").unwrap();
    assert_eq!(status["value"], "Closed");
    let notes = props.iter().find(|p| p["name"] == "notes").unwrap();
    assert_eq!(notes["value"], "");
    // Saving blocks on the template page keeps it a template with its presets.
    ok(&mut conn, &root, "save_page", json!({
        "id": tpl_id, "title": "Bug",
        "blocks": [{"type": "h2", "text": "Steps"}, {"type": "paragraph", "text": "Describe it"}]
    }));
    let pg = ok(&mut conn, &root, "page", json!({"id": tpl_id}));
    assert_eq!(pg["template"]["name"], "Bug", "{pg}");
    assert_eq!(pg["template"]["properties"]["status"], "Closed", "{pg}");
    assert_eq!(pg["blocks"].as_array().unwrap()[0]["text"], "Steps", "{pg}");
}
