//! Workspace-level content settings (`workspace.json` `content`):
//! icon/image/cover restrictions, allowed file formats and Git defaults.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use baseless_core::workspace;
use serde_json::{json, Value};
use std::fs;

fn tmp_root(name: &str) -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    let root = d.join(name);
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    root
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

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

fn create_page(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    r["result"]["id"].as_str().unwrap().to_string()
}

#[test]
fn content_settings_default_to_allowed_and_persist_partial_updates() {
    let root = tmp_root("content-defaults");
    fs::write(root.join("workspace.json"), r#"{"name":"Content WS","readonly":false,"custom":"keep"}"#).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let info = call(&mut conn, &root, json!({"id":1,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["ok"], true, "{info}");
    assert_eq!(info["result"]["content"], json!({
        "allow_emojis": true,
        "allow_images": true,
        "allow_cover_images": true,
        "allow_icon_images": true,
        "allow_icon_colors": true,
        "allowed_file_formats": ["images", "audio", "video", "documents", "other"],
    }), "{info}");

    let r = call(&mut conn, &root, json!({"id":2,"cmd":"workspace_set_content","args":{
        "allow_emojis": false, "allow_icon_colors": false,
        "allowed_file_formats": ["documents", "images", "documents"]
    }}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["content"]["allow_emojis"], false);
    assert_eq!(r["result"]["content"]["allow_images"], true, "omitted booleans keep defaults");
    assert_eq!(r["result"]["content"]["allowed_file_formats"], json!(["images", "documents"]));

    let doc: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(doc["custom"], "keep");
    assert_eq!(doc["content"]["allow_emojis"], false);
    assert_eq!(doc["content"]["allowed_file_formats"], json!(["images", "documents"]));

    // Empty file format list is valid and persists (Git default).
    let r2 = call(&mut conn, &root, json!({"id":3,"cmd":"workspace_set_content","args":{"allowed_file_formats":[]}}));
    assert_eq!(r2["result"]["content"]["allowed_file_formats"], json!([]));
    let info2 = call(&mut conn, &root, json!({"id":4,"cmd":"workspace_info","args":{}}));
    assert_eq!(info2["result"]["content"]["allowed_file_formats"], json!([]));
    assert_eq!(info2["result"]["content"]["allow_emojis"], false, "partial update keeps earlier fields");

    // Validation errors.
    assert_eq!(call(&mut conn, &root, json!({"id":5,"cmd":"workspace_set_content","args":{"allow_emojis":"no"}}))["ok"], false);
    assert_eq!(call(&mut conn, &root, json!({"id":6,"cmd":"workspace_set_content","args":{"allowed_file_formats":["bogus"]}}))["ok"], false);
    assert_eq!(call(&mut conn, &root, json!({"id":7,"cmd":"workspace_set_content","args":{"allowed_file_formats":"images"}}))["ok"], false);
}

#[test]
fn workspace_set_content_is_allowed_in_readonly_workspace_like_other_meta_settings() {
    let root = tmp_root("content-ro");
    fs::write(root.join("workspace.json"), r#"{"name":"RO","readonly":true}"#).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"workspace_set_content","args":{"allow_images":false}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(workspace::content(&root)["allow_images"], false);
}

#[test]
fn icon_restrictions_apply_to_page_database_and_workspace_icons() {
    let root = tmp_root("content-icons");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = create_page(&mut conn, &root);
    let did = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D"}}))["result"]["id"]
        .as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    call(&mut conn, &root, json!({"id":4,"cmd":"workspace_set_content","args":{
        "allow_emojis": false, "allow_icon_images": false, "allow_icon_colors": false
    }}));

    for (kind, id) in [("page", pid.as_str()), ("database", did.as_str()), ("workspace", "")] {
        let emoji = call(&mut conn, &root, json!({"id":10,"cmd":"set_icon","args":{"kind":kind,"id":id,"icon":"🚀"}}));
        assert_eq!(emoji["ok"], false, "{kind}: {emoji}");
        assert!(emoji["error"].as_str().unwrap_or("").contains("content settings"), "{emoji}");

        let mat = call(&mut conn, &root, json!({"id":11,"cmd":"set_icon","args":{"kind":kind,"id":id,"icon":"material:home","icon_color":null}}));
        assert_eq!(mat["ok"], true, "material icons are always supported for {kind}: {mat}");
        assert!(mat["result"]["icon_color"].is_null(), "{mat}");

        let colored = call(&mut conn, &root, json!({"id":12,"cmd":"set_icon","args":{"kind":kind,"id":id,"icon":"material:home","icon_color":"blue"}}));
        assert_eq!(colored["ok"], false, "{kind}: {colored}");
        assert!(colored["error"].as_str().unwrap_or("").contains("colored icons"), "{colored}");

        let img = call(&mut conn, &root, json!({"id":13,"cmd":"set_icon","args":{"kind":kind,"id":id,"image_base64":b64(&tiny_png()),"filename":"icon.png"}}));
        assert_eq!(img["ok"], false, "{kind}: {img}");
        assert!(img["error"].as_str().unwrap_or("").contains("image icons"), "{img}");
    }

    // Clearing icons and removing colours remain allowed.
    let cleared = call(&mut conn, &root, json!({"id":14,"cmd":"set_icon","args":{"kind":"page","id":pid,"icon":null}}));
    assert_eq!(cleared["ok"], true, "{cleared}");
    let clear_color = call(&mut conn, &root, json!({"id":15,"cmd":"set_icon","args":{"kind":"database","id":did,"icon_color":null}}));
    assert_eq!(clear_color["ok"], true, "{clear_color}");

    // Re-enable options individually.
    call(&mut conn, &root, json!({"id":16,"cmd":"workspace_set_content","args":{"allow_emojis":true,"allow_icon_colors":true}}));
    let emoji2 = call(&mut conn, &root, json!({"id":17,"cmd":"set_icon","args":{"kind":"page","id":pid,"icon":"🚀"}}));
    assert_eq!(emoji2["ok"], true, "{emoji2}");
    let color2 = call(&mut conn, &root, json!({"id":18,"cmd":"set_icon","args":{"kind":"page","id":pid,"icon":"material:home","icon_color":"green"}}));
    assert_eq!(color2["ok"], true, "{color2}");
    assert_eq!(color2["result"]["icon_color"], "green");
}

#[test]
fn cover_restriction_blocks_new_covers_but_allows_clearing() {
    let root = tmp_root("content-covers");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = create_page(&mut conn, &root);
    let cover = "assets/ab/abc_banner.png";
    let set = call(&mut conn, &root, json!({"id":2,"cmd":"set_cover","args":{"kind":"page","id":pid,"cover":cover}}));
    assert_eq!(set["ok"], true, "{set}");

    call(&mut conn, &root, json!({"id":3,"cmd":"workspace_set_content","args":{"allow_cover_images":false}}));
    let blocked = call(&mut conn, &root, json!({"id":4,"cmd":"set_cover","args":{"kind":"page","id":pid,"cover":"assets/cd/cde.png"}}));
    assert_eq!(blocked["ok"], false, "{blocked}");
    assert!(blocked["error"].as_str().unwrap_or("").contains("cover images"), "{blocked}");
    let grad = call(&mut conn, &root, json!({"id":5,"cmd":"set_cover","args":{"kind":"page","id":pid,"cover":"gradient:ocean"}}));
    assert_eq!(grad["ok"], false, "{grad}");
    let cleared = call(&mut conn, &root, json!({"id":6,"cmd":"set_cover","args":{"kind":"page","id":pid,"cover":null}}));
    assert_eq!(cleared["ok"], true, "clearing a cover stays allowed: {cleared}");
}

#[test]
fn allowed_file_formats_gate_store_asset_by_category() {
    let root = tmp_root("content-files");
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let cases = [
        ("photo.PNG", "images"),
        ("song.mp3", "audio"),
        ("clip.mp4", "video"),
        ("report.pdf", "documents"),
        ("archive.zip", "other"),
        ("README", "other"),
    ];
    for (name, category) in cases {
        // Allowed when every category is enabled.
        call(&mut conn, &root, json!({"id":0,"cmd":"workspace_set_content","args":{"allowed_file_formats":["images","audio","video","documents","other"]}}));
        let ok = call(&mut conn, &root, json!({"id":1,"cmd":"store_asset","args":{"filename":name,"data_base64":"aGVsbG8="}}));
        assert_eq!(ok["ok"], true, "{name}: {ok}");
        // Disable everything, then verify this category is blocked.
        call(&mut conn, &root, json!({"id":2,"cmd":"workspace_set_content","args":{"allowed_file_formats":[]}}));
        let blocked = call(&mut conn, &root, json!({"id":3,"cmd":"store_asset","args":{"filename":name,"data_base64":"aGVsbG8="}}));
        assert_eq!(blocked["ok"], false, "{name}: {blocked}");
        let err = blocked["error"].as_str().unwrap_or("");
        assert!(err.contains("content settings"), "{name}: {err}");
        assert!(err.contains(category), "{name}: {err}");
        // Enable only this category and verify it passes.
        call(&mut conn, &root, json!({"id":4,"cmd":"workspace_set_content","args":{"allowed_file_formats":[category]}}));
        let allowed = call(&mut conn, &root, json!({"id":5,"cmd":"store_asset","args":{"filename":name,"data_base64":"aGVsbG8="}}));
        assert_eq!(allowed["ok"], true, "{name} with {category} allowed: {allowed}");
    }
    // Image icons also require the Images file format.
    let pid = create_page(&mut conn, &root);
    call(&mut conn, &root, json!({"id":6,"cmd":"workspace_set_content","args":{"allow_icon_images":true,"allowed_file_formats":["audio"]}}));
    let icon = call(&mut conn, &root, json!({"id":7,"cmd":"set_icon","args":{"kind":"page","id":pid,"image_base64":b64(&tiny_png()),"filename":"icon.png"}}));
    assert_eq!(icon["ok"], false, "{icon}");
    assert!(icon["error"].as_str().unwrap_or("").contains("images"), "{icon}");
}

#[test]
fn file_format_classification_matches_renderer_categories() {
    assert_eq!(workspace::file_format_of("photo.PNG"), "images");
    assert_eq!(workspace::file_format_of("song.mp3"), "audio");
    assert_eq!(workspace::file_format_of("clip.MP4"), "video");
    assert_eq!(workspace::file_format_of("report.pdf"), "documents");
    assert_eq!(workspace::file_format_of("archive.zip"), "other");
    assert_eq!(workspace::file_format_of("README"), "other");
    assert_eq!(workspace::file_format_of("trailing."), "other");
}
