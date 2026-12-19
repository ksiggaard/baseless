//! Icons: every page/database can have an emoji icon or an image icon.
//! - pages: frontmatter properties `icon` / `icon_image` (relative path)
//! - databases: `icon` / `icon_image` fields on the table entity (new segment)
//! - image icon: content-addressed file under attachments/<prefix>/<sha256>_<name>
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

// 1x1 PNG
fn tiny_png() -> Vec<u8> {
    vec![
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
        0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
        0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
        0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]
}

fn b64(bytes: &[u8]) -> String {
    // Standard base64, no external crate: tiny encoder.
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

#[test]
fn set_emoji_icon_on_page_and_database_and_sidebar_lists_them() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"My Page"}}));
    let pid = p["result"]["id"].as_str().unwrap().to_string();
    let d = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"My DB"}}));
    let did = d["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    let r1 = call(&mut conn, &root, json!({"id":4,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon":"🚀"}}));
    assert_eq!(r1["ok"], true, "{r1}");
    let r2 = call(&mut conn, &root, json!({"id":5,"cmd":"set_icon","args":{"kind":"database","id": did, "icon":"📊"}}));
    assert_eq!(r2["ok"], true, "{r2}");

    // Page icon is a frontmatter property on disk.
    let doc_path = p["result"]["path"].as_str().unwrap();
    let text = fs::read_to_string(root.join("docs").join(doc_path)).unwrap();
    assert!(text.contains("icon: 🚀"), "{text}");
    // Re-index via a fresh connection: page property and database field surface in the sidebar.
    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    let ing = call(&mut conn2, &root, json!({"id":6,"cmd":"ingest"}));
    assert_eq!(ing["ok"], true);
    let side = call(&mut conn2, &root, json!({"id":7,"cmd":"sidebar"}));
    let els = side["result"]["elements"].as_array().unwrap();
    let page = els.iter().find(|e| e["id"] == pid).unwrap();
    let db_el = els.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(page["icon"], "🚀");
    assert_eq!(db_el["icon"], "📊");
    // Page read also returns the icon property.
    let pg = call(&mut conn2, &root, json!({"id":8,"cmd":"page","args":{"id": pid}}));
    assert_eq!(pg["result"]["properties"]["icon"], "🚀");
}

#[test]
fn clear_page_icon_by_setting_null_removes_property() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    let pid = p["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon":"🔥"}}));
    call(&mut conn, &root, json!({"id":3,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon": null}}));
    let pg = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": pid}}));
    assert!(pg["result"]["properties"].get("icon").map(|v| v.is_null()).unwrap_or(true), "{pg}");
    let text = fs::read_to_string(root.join("docs").join(p["result"]["path"].as_str().unwrap())).unwrap();
    assert!(!text.contains("icon:"), "{text}");
}

#[test]
fn image_icon_is_content_addressed_and_set_on_page_and_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    let pid = p["result"]["id"].as_str().unwrap().to_string();
    let d = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D"}}));
    let did = d["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    let png = tiny_png();
    let payload = json!({"id":4,"cmd":"set_icon","args":{"kind":"page","id": pid, "image_base64": b64(&png), "filename":"logo.png"}});
    let r = call(&mut conn, &root, payload);
    assert_eq!(r["ok"], true, "{r}");
    let rel = r["result"]["icon_image"].as_str().unwrap().to_string();
    assert!(rel.starts_with("attachments/"), "{rel}");
    assert!(rel.ends_with("_logo.png"), "{rel}");
    // File is content-addressed by sha256 and exists on disk with the same bytes.
    let sha = format!("{:x}", {
        use sha2::{Digest, Sha256};
        let mut h = Sha256::new(); h.update(&png); h.finalize()
    });
    assert!(rel.contains(&sha), "{rel} should contain {sha}");
    assert_eq!(fs::read(root.join(&rel)).unwrap(), png);

    let r2 = call(&mut conn, &root, json!({"id":5,"cmd":"set_icon","args":{"kind":"database","id": did, "image_base64": b64(&png), "filename":"logo.png"}}));
    assert_eq!(r2["ok"], true, "{r2}");
    let rel2 = r2["result"]["icon_image"].as_str().unwrap();
    assert_eq!(rel2, rel, "same image dedupes to the same attachment path");

    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn2, &root, json!({"id":6,"cmd":"ingest"}));
    let side = call(&mut conn2, &root, json!({"id":7,"cmd":"sidebar"}));
    let els = side["result"]["elements"].as_array().unwrap();
    let page = els.iter().find(|e| e["id"] == pid).unwrap();
    let db_el = els.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(page["icon_image"], rel);
    assert_eq!(db_el["icon_image"], rel);
}

#[test]
fn set_icon_unknown_element_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_icon","args":{"kind":"database","id":"TBL-NOPE","icon":"x"}}));
    assert_eq!(r["ok"], false);
    let r2 = call(&mut conn, &root, json!({"id":2,"cmd":"set_icon","args":{"kind":"widget","id":"x","icon":"x"}}));
    assert_eq!(r2["ok"], false);
    let r3 = call(&mut conn, &root, json!({"id":3,"cmd":"set_icon","args":{"kind":"page","id":"DOC-NOPE","icon":"x"}}));
    assert_eq!(r3["ok"], false);
}

#[test]
fn icon_color_and_material_icon_name_surface_in_sidebar() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    let pid = p["result"]["id"].as_str().unwrap().to_string();
    let d = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D"}}));
    let did = d["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    // Material icon name (prefixed) + a palette color.
    let r1 = call(&mut conn, &root, json!({"id":4,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon":"material:home", "icon_color":"blue"}}));
    assert_eq!(r1["ok"], true, "{r1}");
    let r2 = call(&mut conn, &root, json!({"id":5,"cmd":"set_icon","args":{"kind":"database","id": did, "icon":"material:rocket_launch", "icon_color":"orange"}}));
    assert_eq!(r2["ok"], true, "{r2}");

    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn2, &root, json!({"id":6,"cmd":"ingest"}));
    let side = call(&mut conn2, &root, json!({"id":7,"cmd":"sidebar"}));
    let els = side["result"]["elements"].as_array().unwrap();
    let page = els.iter().find(|e| e["id"] == pid).unwrap();
    let db_el = els.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(page["icon"], "material:home");
    assert_eq!(page["icon_color"], "blue");
    assert_eq!(db_el["icon"], "material:rocket_launch");
    assert_eq!(db_el["icon_color"], "orange");
}

#[test]
fn changing_icon_color_updates_existing_icon() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    let pid = p["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon":"material:home", "icon_color":"blue"}}));
    // Re-colour only: same icon, new color.
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon":"material:home", "icon_color":"red"}}));
    assert_eq!(r["ok"], true, "{r}");
    let pg = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": pid}}));
    assert_eq!(pg["result"]["properties"]["icon"], "material:home");
    assert_eq!(pg["result"]["properties"]["icon_color"], "red");
    // Clearing the icon clears the color too.
    call(&mut conn, &root, json!({"id":5,"cmd":"set_icon","args":{"kind":"page","id": pid, "icon": null}}));
    let pg2 = call(&mut conn, &root, json!({"id":6,"cmd":"page","args":{"id": pid}}));
    assert!(pg2["result"]["properties"].get("icon_color").map(|v| v.is_null()).unwrap_or(true), "{pg2}");
}
