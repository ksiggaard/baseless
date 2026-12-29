//! Central media library: one inventory for images, videos, audio and files
//! stored under `assets/` (legacy `attachments/` files remain supported),
//! with reference tracking per page/database/workspace and orphan detection.
use rusqlite::Connection;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::path::Path;
use std::time::UNIX_EPOCH;

pub const MEDIA_PREFIXES: [&str; 2] = ["assets/", "attachments/"];

/// Validate a workspace-relative media path under `assets/` or `attachments/`.
pub fn normalize_media_path(raw: &str) -> Option<String> {
    let p = String::from(raw)
        .replace('\\', "/")
        .trim()
        .trim_start_matches("./")
        .to_string();
    if p.is_empty() || p.starts_with('/') || p.starts_with("../") || p == ".." {
        return None;
    }
    let parts: Vec<&str> = p.split('/').filter(|s| !s.is_empty()).collect();
    if parts.len() < 2 {
        return None;
    }
    if parts.iter().any(|s| *s == "." || *s == "..") {
        return None;
    }
    if !MEDIA_PREFIXES.contains(&format!("{}/", parts[0]).as_str()) {
        return None;
    }
    Some(parts.join("/"))
}

fn is_path_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '/' | '.' | '_' | '-' | '+' | '~' | '%' | '@')
}

/// Extract workspace media paths (`assets/...` / `attachments/...`) from text
/// (markdown, frontmatter values, JSON blocks, page properties).
pub fn extract_media_paths(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < text.len() {
        let rest = &text[i..];
        let next = MEDIA_PREFIXES
            .iter()
            .filter_map(|p| rest.find(p).map(|idx| (idx, *p)))
            .min_by_key(|(idx, _)| *idx);
        let Some((idx, _)) = next else { break };
        let start = i + idx;
        let prev = text[..start].chars().next_back();
        if prev.map(is_path_char).unwrap_or(false) {
            i = start + 1;
            continue;
        }
        let tail = &text[start..];
        let end_rel = tail.char_indices().find(|(_, c)| !is_path_char(*c)).map(|(j, _)| j).unwrap_or(tail.len());
        let candidate = &tail[..end_rel];
        if let Some(normalized) = normalize_media_path(candidate) {
            out.push(normalized);
        }
        i = start + end_rel.max(1);
    }
    out
}

fn media_mime(name: &str) -> String {
    let ext = name.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase()).unwrap_or_default();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" | "jfif" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "tif" | "tiff" => "image/tiff",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" | "oga" => "audio/ogg",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "flac" => "audio/flac",
        "opus" => "audio/opus",
        "weba" => "audio/webm",
        "wma" => "audio/x-ms-wma",
        "mid" | "midi" => "audio/midi",
        "aiff" | "aif" => "audio/aiff",
        "webm" => "video/webm",
        "mp4" | "m4v" => "video/mp4",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        "ogv" => "video/ogg",
        "pdf" => "application/pdf",
        "txt" => "text/plain; charset=utf-8",
        "md" | "markdown" => "text/markdown; charset=utf-8",
        "json" => "application/json",
        "html" | "htm" => "text/html; charset=utf-8",
        "csv" => "text/csv; charset=utf-8",
        _ => "application/octet-stream",
    }
    .to_string()
}

fn file_kind(name: &str) -> &'static str {
    match crate::workspace::file_format_of(name) {
        "images" => "image",
        "video" => "video",
        "audio" => "audio",
        _ => "file",
    }
}

fn read_ebml_vint(data: &[u8], pos: usize, keep_marker: bool) -> Option<(u64, usize)> {
    let first = *data.get(pos)?;
    if first == 0 {
        return None;
    }
    let len = (first.leading_zeros() as usize) + 1;
    if len > 8 || pos + len > data.len() {
        return None;
    }
    let mut value = if keep_marker {
        first as u64
    } else {
        (first as u64) & ((1u64 << (8 - len)) - 1)
    };
    for i in 1..len {
        value = (value << 8) | (data[pos + i] as u64);
    }
    if !keep_marker {
        let all_ones = (1u64 << (7 * len)) - 1;
        if value == all_ones {
            return Some((u64::MAX, len));
        }
    }
    Some((value, len))
}

fn scan_ebml_track_types(data: &[u8], start: usize, end: usize, depth: usize, found: &mut Option<(bool, bool)>) {
    if depth > 8 || start >= end || end > data.len() {
        return;
    }
    let mut pos = start;
    while pos < end {
        let Some((id, id_len)) = read_ebml_vint(data, pos, true) else { break };
        let Some((size, size_len)) = read_ebml_vint(data, pos + id_len, false) else { break };
        let content_start = pos + id_len + size_len;
        if content_start > end {
            break;
        }
        let content_end = if size == u64::MAX {
            end
        } else {
            content_start.saturating_add(size as usize).min(end)
        };
        match id {
            // EBML header, Segment, Tracks, TrackEntry containers.
            0x1A45DFA3 | 0x18538067 | 0x1654AE6B | 0xAE => {
                scan_ebml_track_types(data, content_start, content_end, depth + 1, found);
            }
            // TrackType: 1 = video, 2 = audio.
            0x83 => {
                if let Some(v) = data.get(content_start).copied() {
                    let f = found.get_or_insert((false, false));
                    if v == 1 {
                        f.0 = true;
                    } else if v == 2 {
                        f.1 = true;
                    }
                }
            }
            _ => {}
        }
        if content_end <= pos {
            break;
        }
        pos = content_end;
    }
}

/// Inspect only the container headers (bounded read) to tell whether an
/// ambiguous `.webm`/`.mkv`/`.mp4`/`.mov` file has actual video tracks.
fn sniff_track_types(path: &Path) -> Option<(bool, bool)> {
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    let mut file = fs::File::open(path).ok()?;
    let mut data = Vec::new();
    file.by_ref().take(4 * 1024 * 1024).read_to_end(&mut data).ok()?;
    if matches!(ext.as_str(), "webm" | "mkv") {
        if data.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
            let mut found = None;
            scan_ebml_track_types(&data, 0, data.len(), 0, &mut found);
            if let Some((video, audio)) = found {
                if video || audio {
                    return Some((video, audio));
                }
            }
        }
        return None;
    }
    if matches!(ext.as_str(), "mp4" | "m4v" | "mov") {
        let mut video = false;
        let mut audio = false;
        for i in 0..data.len().saturating_sub(15) {
            if &data[i..i + 4] != b"hdlr" {
                continue;
            }
            let handler = &data[i + 12..i + 16];
            if handler == b"vide" {
                video = true;
            } else if handler == b"soun" {
                audio = true;
            }
        }
        if video || audio {
            return Some((video, audio));
        }
    }
    None
}

fn has_context(entries: Option<&BTreeMap<RefKey, u64>>, context: &str) -> bool {
    entries
        .map(|m| m.keys().any(|k| k.context == context))
        .unwrap_or(false)
}

fn classify_media_kind(abs: Option<&Path>, path: &str, mime: &str, refs: Option<&BTreeMap<RefKey, u64>>) -> &'static str {
    if mime.starts_with("image/") {
        return "image";
    }
    if mime.starts_with("audio/") {
        return "audio";
    }
    let audio_ref = has_context(refs, "audio");
    let video_ref = has_context(refs, "video");
    if mime.starts_with("video/") {
        if audio_ref && !video_ref {
            return "audio";
        }
        if let Some((video, audio)) = abs.and_then(sniff_track_types) {
            if audio && !video {
                return "audio";
            }
            if video {
                return "video";
            }
        }
        return "video";
    }
    let fallback = file_kind(path);
    if fallback == "video" {
        if audio_ref && !video_ref {
            return "audio";
        }
        if let Some((video, audio)) = abs.and_then(sniff_track_types) {
            if audio && !video {
                return "audio";
            }
        }
        return "video";
    }
    if fallback == "audio" {
        return "audio";
    }
    if audio_ref && !video_ref {
        return "audio";
    }
    fallback
}

fn audio_mime_for_container(mime: &str) -> Option<&'static str> {
    match mime {
        "video/webm" => Some("audio/webm"),
        "video/x-matroska" => Some("audio/x-matroska"),
        "video/mp4" | "video/quicktime" => Some("audio/mp4"),
        "video/ogg" => Some("audio/ogg"),
        _ => None,
    }
}

fn fallback_name(path: &str) -> String {
    let base = path.rsplit('/').next().unwrap_or(path);
    if path.starts_with("attachments/") {
        if let Some((sha, rest)) = base.split_once('_') {
            if sha.len() >= 16 && sha.chars().all(|c| c.is_ascii_hexdigit()) && !rest.is_empty() {
                return rest.to_string();
            }
        }
    }
    base.to_string()
}

#[derive(Clone, Eq, PartialEq, Ord, PartialOrd)]
struct RefKey {
    kind: String,
    id: String,
    title: String,
    context: String,
}

type RefTable = HashMap<String, BTreeMap<RefKey, u64>>;

fn add_ref(table: &mut RefTable, path: &str, kind: &str, id: &str, title: &str, context: &str) {
    let key = RefKey {
        kind: kind.to_string(),
        id: id.to_string(),
        title: title.to_string(),
        context: context.to_string(),
    };
    *table.entry(path.to_string()).or_default().entry(key).or_insert(0) += 1;
}

fn collect_values(table: &mut RefTable, text: &str, kind: &str, id: &str, title: &str, context: &str) {
    for path in extract_media_paths(text) {
        add_ref(table, &path, kind, id, title, context);
    }
}

fn body_context(line: &str) -> &'static str {
    if line.contains("\"background\"") {
        "slide_background"
    } else if line.contains("[video]") || line.contains("video]") {
        "video"
    } else if line.contains("[audio]") || line.contains("audio]") {
        "audio"
    } else if line.contains("![") {
        "image"
    } else if line.contains("\"image\"") || line.contains("link:") {
        "link_preview"
    } else {
        "content"
    }
}

fn collect_frontmatter(table: &mut RefTable, value: &Value, top_key: &str, kind: &str, id: &str, title: &str) {
    match value {
        Value::String(s) => {
            let context = match top_key {
                "cover" => "cover",
                "icon_image" => "icon",
                _ => "property",
            };
            collect_values(table, s, kind, id, title, context);
        }
        Value::Array(items) => {
            for item in items {
                collect_frontmatter(table, item, top_key, kind, id, title);
            }
        }
        Value::Object(obj) => {
            for (k, v) in obj {
                collect_frontmatter(table, v, k, kind, id, title);
            }
        }
        _ => {}
    }
}

fn collect_references(conn: &Connection, sync_root: &Path) -> RefTable {
    let mut table: RefTable = HashMap::new();

    // Pages (including row pages and templates): body markdown + frontmatter.
    if let Ok(mut stmt) = conn.prepare("SELECT id, COALESCE(title, ''), path FROM doc_ref WHERE active = 1") {
        let docs: Vec<(String, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        for (id, title, rel) in docs {
            let raw = fs::read_to_string(sync_root.join("docs").join(&rel)).unwrap_or_default();
            let (_valid, fm, body) = crate::frontmatter::parse(&raw);
            let fm_val = Value::Object(fm);
            if let Some(obj) = fm_val.as_object() {
                for (key, value) in obj {
                    collect_frontmatter(&mut table, value, key, "page", &id, &title);
                }
            }
            for line in body.lines() {
                let paths = extract_media_paths(line);
                if paths.is_empty() {
                    continue;
                }
                let context = body_context(line);
                for path in paths {
                    add_ref(&mut table, &path, "page", &id, &title, context);
                }
            }
        }
    }

    // Databases: cover + image icon.
    if let Ok(mut stmt) = conn.prepare("SELECT id, COALESCE(name, 'Untitled'), cover, icon_image FROM tables WHERE deleted = 0 AND overlay = ''") {
        let rows: Vec<(String, String, Option<String>, Option<String>)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        for (id, title, cover, icon_image) in rows {
            if let Some(c) = cover.as_deref() {
                collect_values(&mut table, c, "database", &id, &title, "cover");
            }
            if let Some(ic) = icon_image.as_deref() {
                collect_values(&mut table, ic, "database", &id, &title, "icon");
            }
        }
    }

    // Workspace image icon.
    if let Ok(text) = fs::read_to_string(sync_root.join("workspace.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
            let title = v.get("name").and_then(|x| x.as_str()).unwrap_or("Workspace");
            if let Some(ic) = v.get("icon_image").and_then(|x| x.as_str()) {
                collect_values(&mut table, ic, "workspace", "", title, "icon");
            }
            // Row/page property values persisted in SQLite can also name media.
        }
    }
    table
}

/// Reference paths currently used anywhere in the workspace (for orphan
/// cleanup). Includes page body/frontmatter, database covers/icons and the
/// workspace icon.
pub fn referenced_media_paths(conn: &Connection, sync_root: &Path) -> HashSet<String> {
    collect_references(conn, sync_root).into_keys().collect()
}

struct LocalFile {
    size: u64,
    modified: Option<u64>,
}

fn walk_media_files(root: &Path, dir: &str, out: &mut BTreeMap<String, LocalFile>) {
    let base = root.join(dir);
    fn walk(base: &Path, prefix: &str, out: &mut BTreeMap<String, LocalFile>) {
        let Ok(rd) = fs::read_dir(base) else { return };
        for e in rd.flatten() {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let rel = format!("{prefix}/{name}");
            let Ok(meta) = fs::metadata(&p) else { continue };
            if meta.is_dir() {
                walk(&p, &rel, out);
            } else if meta.is_file() {
                let modified = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs());
                out.insert(rel, LocalFile { size: meta.len(), modified });
            }
        }
    }
    walk(&base, dir, out);
}

/// Inventory media files + references for the media library UI.
pub fn media_library(conn: &Connection, sync_root: &Path) -> Result<Value, String> {
    let refs = collect_references(conn, sync_root);
    let names = crate::workspace::media_names(sync_root);
    let mut local: BTreeMap<String, LocalFile> = BTreeMap::new();
    walk_media_files(sync_root, "assets", &mut local);
    walk_media_files(sync_root, "attachments", &mut local);

    // Remote-only files from the S3 manifest still belong in the library.
    let mut remote: BTreeMap<String, Value> = BTreeMap::new();
    if let Ok(text) = fs::read_to_string(sync_root.join("workspace.json")) {
        if let Ok(ws) = serde_json::from_str::<Value>(&text) {
            if let Some(files) = ws.get("storage").and_then(|s| s.get("files")).and_then(|f| f.as_object()) {
                for (path, meta) in files {
                    let Some(norm) = normalize_media_path(path) else { continue };
                    remote.insert(norm, meta.clone());
                }
            }
        }
    }

    let mut all_paths: Vec<String> = local.keys().cloned().collect();
    for p in remote.keys() {
        if !local.contains_key(p) {
            all_paths.push(p.clone());
        }
    }
    all_paths.sort();

    let mut items: Vec<Value> = Vec::new();
    let mut total_bytes = 0u64;
    let mut orphan_count = 0u64;
    let mut orphan_bytes = 0u64;
    let mut remote_count = 0u64;
    for path in &all_paths {
        let loc = local.get(path);
        let rem = remote.get(path);
        let rem_size = rem.and_then(|m| m.get("size")).and_then(|v| v.as_u64());
        let size = loc.map(|l| l.size).or(rem_size).unwrap_or(0);
        let entries = refs.get(path);
        let mut mime = rem
            .and_then(|m| m.get("contentType"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| media_mime(path));
        let abs_path = loc.map(|_| sync_root.join(path));
        let kind = classify_media_kind(abs_path.as_deref(), path, &mime, entries);
        if kind == "audio" {
            if let Some(audio_mime) = audio_mime_for_container(&mime) {
                mime = audio_mime.to_string();
            }
        }
        let name = names.get(path).cloned().unwrap_or_else(|| fallback_name(path));
        let mut reference_values = Vec::new();
        let mut ref_count = 0u64;
        if let Some(entries) = entries {
            for (key, count) in entries {
                reference_values.push(json!({
                    "kind": key.kind,
                    "id": key.id,
                    "title": key.title,
                    "context": key.context,
                    "count": count,
                }));
                ref_count += *count;
            }
        }
        let orphan = ref_count == 0;
        total_bytes += size;
        if orphan {
            orphan_count += 1;
            orphan_bytes += size;
        }
        if rem.is_some() {
            remote_count += 1;
        }
        items.push(json!({
            "path": path,
            "name": name,
            "kind": kind,
            "mime": mime,
            "size": size,
            "local": loc.is_some(),
            "remote": rem.is_some(),
            "modified": loc.and_then(|l| l.modified),
            "uploaded_at": rem.and_then(|m| m.get("uploadedAt")).and_then(|v| v.as_str()),
            "references": reference_values,
            "reference_count": ref_count,
            "orphan": orphan,
        }));
    }
    Ok(json!({
        "items": items,
        "summary": {
            "total_count": all_paths.len(),
            "total_bytes": total_bytes,
            "orphan_count": orphan_count,
            "orphan_bytes": orphan_bytes,
            "remote_count": remote_count,
        },
        "git_ignored": crate::workspace::media_config(sync_root)["exclude_from_git"].as_bool().unwrap_or(false),
    }))
}

/// Delete a local media file only when it is orphaned (or `force` is true).
pub fn delete_media(conn: &Connection, sync_root: &Path, raw_path: &str, force: bool) -> Result<Value, String> {
    if crate::workspace::is_readonly(sync_root) {
        return Err("workspace is read-only: edits are disabled".into());
    }
    let path = normalize_media_path(raw_path).ok_or_else(|| "invalid media path".to_string())?;
    let refs = collect_references(conn, sync_root);
    let uses: u64 = refs.get(&path).map(|m| m.values().sum()).unwrap_or(0);
    if uses > 0 && !force {
        return Err(format!("media is still referenced ({uses} use(s)); remove those references first"));
    }
    let abs = sync_root.join(path.split('/').collect::<Vec<_>>().join(std::path::MAIN_SEPARATOR_STR));
    let meta = fs::metadata(&abs).map_err(|_| format!("media file not found: {path}"))?;
    if !meta.is_file() {
        return Err(format!("media path is not a file: {path}"));
    }
    fs::remove_file(&abs).map_err(|e| e.to_string())?;
    crate::workspace::forget_media_name(sync_root, &path);
    Ok(json!({ "deleted": path, "references": uses }))
}
