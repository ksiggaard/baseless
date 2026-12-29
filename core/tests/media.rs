//! Central media library: assets/attachments inventory, reference tracking,
//! orphan overview and safe orphan deletion.
use baseless_core::create;
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    fs::write(d.join("workspace.json"), "{\n  \"name\": \"Media Test\",\n  \"readonly\": false\n}\n").unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn library(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": "media_library", "args": {}}));
    assert_eq!(r["ok"], true, "{r}");
    r["result"].clone()
}

fn item<'a>(lib: &'a Value, path: &str) -> &'a Value {
    lib["items"].as_array().unwrap().iter().find(|i| i["path"] == path).unwrap_or_else(|| panic!("media item {path} missing: {lib}"))
}

fn refs(item: &Value) -> Vec<(String, String, String, u64)> {
    item["references"].as_array().unwrap().iter().map(|r| {
        (r["kind"].as_str().unwrap().to_string(), r["id"].as_str().unwrap().to_string(), r["context"].as_str().unwrap().to_string(), r["count"].as_u64().unwrap())
    }).collect()
}

#[test]
fn media_library_lists_files_names_references_and_orphans() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Home"}}))["result"]["id"].as_str().unwrap().to_string();
    let used = call(&mut conn, &root, json!({"id":2,"cmd":"store_asset","args":{"filename":"photo.png","data_base64":"dXNlZC1pbWFnZQ=="}}))["result"]["path"].as_str().unwrap().to_string();
    let orphan = call(&mut conn, &root, json!({"id":3,"cmd":"store_asset","args":{"filename":"orphan.webp","data_base64":"b3JwaGFuLWltYWdl"}}))["result"]["path"].as_str().unwrap().to_string();
    let legacy = "attachments/ab/legacy_logo.png";
    fs::create_dir_all(root.join("attachments/ab")).unwrap();
    fs::write(root.join(legacy), b"legacy-icon").unwrap();
    let body = format!("![one]({used})\n\n![two]({used})\n\n![legacy]({legacy})\n");
    let saved = call(&mut conn, &root, json!({"id":4,"cmd":"save_page","args":{"id": page_id, "title":"Home", "body": body}}));
    assert_eq!(saved["ok"], true, "{saved}");
    // Database cover and icon.
    let db_id = call(&mut conn, &root, json!({"id":5,"cmd":"create","args":{"kind":"database","title":"Gallery"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":6,"cmd":"ingest"}));
    let db_cover = create::store_asset(&root, b"db-cover", "cover.jpg").unwrap();
    let db_icon = create::store_asset(&root, b"db-icon", "icon.png").unwrap();
    assert_eq!(call(&mut conn, &root, json!({"id":7,"cmd":"set_cover","args":{"kind":"database","id": db_id, "cover": db_cover}}))["ok"], true);
    assert_eq!(call(&mut conn, &root, json!({"id":8,"cmd":"set_icon","args":{"kind":"database","id": db_id, "image_path": db_icon}}))["ok"], true);
    // Workspace icon.
    let ws_icon = create::store_asset(&root, b"ws-icon", "ws.png").unwrap();
    assert_eq!(call(&mut conn, &root, json!({"id":9,"cmd":"set_icon","args":{"kind":"workspace","id":"","image_path": ws_icon}}))["ok"], true);

    let lib = library(&mut conn, &root);
    assert_eq!(item(&lib, &used)["name"], "photo.png", "keeps original upload name: {lib}");
    assert_eq!(item(&lib, &used)["kind"], "image");
    assert_eq!(item(&lib, &used)["mime"], "image/png");
    assert_eq!(item(&lib, &used)["local"], true);
    assert_eq!(item(&lib, &used)["remote"], false);
    assert_eq!(item(&lib, &used)["orphan"], false);
    assert_eq!(
        refs(item(&lib, &used)),
        vec![("page".to_string(), page_id.clone(), "image".to_string(), 2)],
        "page body references counted: {lib}"
    );
    assert_eq!(item(&lib, &used)["reference_count"], 2);

    assert_eq!(refs(item(&lib, &legacy)), vec![("page".to_string(), page_id.clone(), "image".to_string(), 1)]);
    assert_eq!(item(&lib, &db_cover)["name"], "cover.jpg");
    assert_eq!(refs(item(&lib, &db_cover)), vec![("database".to_string(), db_id.clone(), "cover".to_string(), 1)]);
    assert_eq!(refs(item(&lib, &db_icon)), vec![("database".to_string(), db_id.clone(), "icon".to_string(), 1)]);
    assert_eq!(refs(item(&lib, &ws_icon)), vec![("workspace".to_string(), "".to_string(), "icon".to_string(), 1)]);
    assert_eq!(item(&lib, &orphan)["orphan"], true);
    assert_eq!(item(&lib, &orphan)["reference_count"], 0);
    assert_eq!(item(&lib, &orphan)["name"], "orphan.webp");
    // WebM audio (.weba) is classified as audio, not video.
    let audio_rel = "assets/ee/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.weba";
    fs::create_dir_all(root.join("assets/ee")).unwrap();
    fs::write(root.join(audio_rel), b"audio").unwrap();
    let lib = library(&mut conn, &root);
    assert_eq!(item(&lib, audio_rel)["kind"], "audio");
    assert_eq!(item(&lib, audio_rel)["mime"], "audio/webm");
    let summary = &lib["summary"];
    assert_eq!(summary["total_count"], 7, "{summary}");
    assert_eq!(summary["orphan_count"], 2, "{summary}");
    assert!(summary["orphan_bytes"].as_u64().unwrap() >= (b"orphan-image".len() + b"audio".len()) as u64);
}

#[test]
fn media_library_includes_remote_only_s3_manifest_entries() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let remote = "assets/cd/cdremote.webp";
    let mut doc: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    doc["storage"] = json!({
        "v": 1, "enabled": true, "mode": "on_demand", "provider": "custom",
        "endpoint": "https://s3.example.com", "region": "us-east-1", "bucket": "b", "prefix": "p", "pathStyle": true,
        "selected": [remote],
        "files": { remote: { "key": "p/assets/cd/cdremote.webp", "size": 1234, "sha256": "abc", "uploadedAt": "2026-01-01T00:00:00Z", "contentType": "image/webp" } }
    });
    fs::write(root.join("workspace.json"), serde_json::to_string_pretty(&doc).unwrap() + "\n").unwrap();
    let lib = library(&mut conn, &root);
    let it = item(&lib, remote);
    assert_eq!(it["local"], false);
    assert_eq!(it["remote"], true);
    assert_eq!(it["size"], 1234);
    assert_eq!(it["mime"], "image/webp");
    assert_eq!(it["kind"], "image");
    assert_eq!(it["orphan"], true);
    assert_eq!(lib["summary"]["orphan_count"], 1);
}

#[test]
fn delete_media_refuses_referenced_and_unsafe_paths_and_removes_orphans() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Home"}}))["result"]["id"].as_str().unwrap().to_string();
    let used = create::store_asset(&root, b"used", "used.png").unwrap();
    let orphan = create::store_asset(&root, b"orphan", "orphan.png").unwrap();
    call(&mut conn, &root, json!({"id":2,"cmd":"save_page","args":{"id": page_id, "title":"Home", "body": format!("![x]({used})")}}));

    let r = call(&mut conn, &root, json!({"id":3,"cmd":"delete_media","args":{"path": used}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("referenced"), "{r}");
    assert!(root.join(&used).exists());

    let bad = call(&mut conn, &root, json!({"id":4,"cmd":"delete_media","args":{"path":"../workspace.json"}}));
    assert_eq!(bad["ok"], false, "{bad}");

    let ok = call(&mut conn, &root, json!({"id":5,"cmd":"delete_media","args":{"path": orphan}}));
    assert_eq!(ok["ok"], true, "{ok}");
    assert!(!root.join(&orphan).exists());
    let lib = library(&mut conn, &root);
    assert!(lib["items"].as_array().unwrap().iter().all(|i| i["path"] != orphan));

    // Read-only workspaces can still view media but not delete or upload.
    call(&mut conn, &root, json!({"id":6,"cmd":"set_workspace_readonly","args":{"readonly": true}}));
    let ro = call(&mut conn, &root, json!({"id":7,"cmd":"delete_media","args":{"path": orphan}}));
    assert_eq!(ro["ok"], false, "{ro}");
    let lib_ro = library(&mut conn, &root);
    assert!(lib_ro["items"].is_array());
    let upload = call(&mut conn, &root, json!({"id":8,"cmd":"store_asset","args":{"filename":"x.png","data_base64":"eA=="}}));
    assert_eq!(upload["ok"], false, "{upload}");
}

#[test]
fn set_icon_accepts_media_library_path_and_new_icons_live_in_assets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}))["result"]["id"].as_str().unwrap().to_string();
    let icon = create::store_asset(&root, b"existing-icon", "logo.png").unwrap();
    assert!(icon.starts_with("assets/"), "{icon}");
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"set_icon","args":{"kind":"page","id": page_id, "image_path": icon}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["icon_image"], icon);

    // Uploaded icon bytes are stored in the same central assets folder.
    let up = call(&mut conn, &root, json!({"id":3,"cmd":"set_icon","args":{"kind":"database","id":"nope","image_base64":"aGk=","filename":"logo.png"}}));
    assert_eq!(up["ok"], false);
    let db_id = call(&mut conn, &root, json!({"id":4,"cmd":"create","args":{"kind":"database","title":"D"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":5,"cmd":"ingest"}));
    let up = call(&mut conn, &root, json!({"id":6,"cmd":"set_icon","args":{"kind":"database","id": db_id,"image_base64":"aGk=","filename":"logo.png"}}));
    assert_eq!(up["ok"], true, "{up}");
    let rel = up["result"]["icon_image"].as_str().unwrap();
    assert!(rel.starts_with("assets/") && rel.ends_with(".png"), "{rel}");
}

fn ebml_track_file(track_types: &[u8]) -> Vec<u8> {
    // EBML header (empty), Segment (unknown size), Tracks (unknown size),
    // then one TrackEntry per TrackType value (1=video, 2=audio).
    let mut b = vec![0x1A, 0x45, 0xDF, 0xA3, 0x81, 0x00];
    b.extend([0x18, 0x53, 0x80, 0x67, 0xFF, 0x16, 0x54, 0xAE, 0x6B, 0xFF]);
    for t in track_types {
        b.extend([0xAE, 0xFF, 0x83, 0x81, *t]);
    }
    b
}

#[test]
fn audio_only_containers_audio_references_and_more_audio_extensions_are_audio() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    fs::create_dir_all(root.join("assets/11")).unwrap();
    let audio_only = "assets/11/audioonly.webm";
    fs::write(root.join(audio_only), ebml_track_file(&[2])).unwrap();
    let video_only = "assets/11/videoonly.webm";
    fs::write(root.join(video_only), ebml_track_file(&[1])).unwrap();
    let av = "assets/11/av.webm";
    fs::write(root.join(av), ebml_track_file(&[1, 2])).unwrap();
    let mp4_audio = "assets/11/voice.mp4";
    let mut mp4 = Vec::new();
    mp4.extend(b"ftypisom");
    mp4.extend(b"hdlr");
    mp4.extend([0u8; 8]);
    mp4.extend(b"soun");
    mp4.extend([0u8; 8]);
    fs::write(root.join(mp4_audio), mp4).unwrap();
    let ref_audio = "assets/11/refaudio.webm";
    fs::write(root.join(ref_audio), b"not-ebml-but-referenced-as-audio").unwrap();
    let ref_video = "assets/11/refvideo.webm";
    fs::write(root.join(ref_video), b"not-ebml-but-referenced-as-video").unwrap();
    let wma = "assets/11/song.wma";
    fs::write(root.join(wma), b"wma").unwrap();
    let aiff = "assets/11/song.aiff";
    fs::write(root.join(aiff), b"aiff").unwrap();
    let body = format!("[audio]({ref_audio})\n\n[video]({ref_video})\n");
    // mk_page helper needs a page; create+save directly.
    let page_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Sounds"}}))["result"]["id"].as_str().unwrap().to_string();
    assert_eq!(call(&mut conn, &root, json!({"id":2,"cmd":"save_page","args":{"id": page_id, "title":"Sounds", "body": body}}))["ok"], true);

    let lib = library(&mut conn, &root);
    let audio_only_item = item(&lib, audio_only);
    assert_eq!(audio_only_item["kind"], "audio", "{audio_only_item}");
    assert_eq!(audio_only_item["mime"], "audio/webm");
    assert_eq!(item(&lib, video_only)["kind"], "video");
    assert_eq!(item(&lib, av)["kind"], "video", "files with real video tracks stay video");
    assert_eq!(item(&lib, mp4_audio)["kind"], "audio");
    assert_eq!(item(&lib, mp4_audio)["mime"], "audio/mp4");
    assert_eq!(item(&lib, ref_audio)["kind"], "audio", "audio block reference classifies ambiguous container");
    assert_eq!(item(&lib, ref_audio)["mime"], "audio/webm");
    assert_eq!(item(&lib, ref_video)["kind"], "video");
    assert_eq!(item(&lib, wma)["kind"], "audio");
    assert_eq!(item(&lib, wma)["mime"], "audio/x-ms-wma");
    assert_eq!(item(&lib, aiff)["kind"], "audio");
    assert_eq!(item(&lib, aiff)["mime"], "audio/aiff");
}

#[test]
fn workspace_set_media_toggles_git_exclusion_and_preserves_names() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let path = create::store_asset(&root, b"named-bytes", "holiday photo.webp").unwrap();
    let doc: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(doc["media"]["names"][&path], "holiday photo.webp");
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"workspace_set_media","args":{"exclude_from_git": true}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["media"]["exclude_from_git"], true);
    let lib = library(&mut conn, &root);
    assert_eq!(lib["git_ignored"], true);
    assert_eq!(item(&lib, &path)["name"], "holiday photo.webp");
    let info = call(&mut conn, &root, json!({"id":2,"cmd":"workspace_info","args":{}}));
    assert_eq!(info["result"]["media"]["exclude_from_git"], true, "{info}");
    let bad = call(&mut conn, &root, json!({"id":3,"cmd":"workspace_set_media","args":{}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn clean_orphaned_assets_keeps_icons_covers_and_referenced_legacy_attachments() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}))["result"]["id"].as_str().unwrap().to_string();
    let db_id = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));
    let db_icon = create::store_asset(&root, b"db-icon", "icon.png").unwrap();
    assert_eq!(call(&mut conn, &root, json!({"id":4,"cmd":"set_icon","args":{"kind":"database","id": db_id, "image_path": db_icon}}))["ok"], true);
    let ws_icon = create::store_asset(&root, b"ws-icon", "ws.png").unwrap();
    assert_eq!(call(&mut conn, &root, json!({"id":5,"cmd":"set_icon","args":{"kind":"workspace","id":"", "image_path": ws_icon}}))["ok"], true);
    let page_icon = create::store_asset(&root, b"page-icon", "pi.png").unwrap();
    assert_eq!(call(&mut conn, &root, json!({"id":6,"cmd":"set_icon","args":{"kind":"page","id": page_id, "image_path": page_icon}}))["ok"], true);
    let orphan = create::store_asset(&root, b"orphan-bytes", "orphan.png").unwrap();
    let removed = create::clean_orphaned_assets(&root, &conn, 0).unwrap();
    assert!(removed.contains(&orphan), "{removed:?}");
    for kept in [&db_icon, &ws_icon, &page_icon] {
        assert!(root.join(kept).exists(), "referenced media kept: {kept}");
    }
}
