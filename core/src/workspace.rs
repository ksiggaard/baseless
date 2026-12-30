//! Workspace metadata file `<root>/workspace.json`:
//!   { "name": "Pretty Name", "readonly": false, "version": "0.1.0", "last_client": "0.1.1" }
//! `name` defaults to the folder basename; `readonly` blocks every mutating
//! core command; `version` records the bundled guide/app version;
//! `last_client` is the app version that last opened the workspace (a newer
//! `last_client` than the running app makes the workspace "broken" for this
//! client: it cannot be opened by an older version).
use rusqlite::Connection;
use serde_json::Value;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Default)]
pub struct WorkspaceMeta {
    pub name: String,
    pub readonly: bool,
    pub version: Option<String>,
    /// App version that last opened this workspace (written on open).
    pub last_client: Option<String>,
    /// Whether MCP clients may access this workspace (default true; explicit
    /// `allow_mcp: false` disallows MCP for the workspace and syncs via Git).
    pub allow_mcp: bool,
    /// Whether MCP clients may use write tools in this workspace (default
    /// false; explicit `allow_mcp_writes: true` opts in and syncs via Git).
    pub allow_mcp_writes: bool,
    /// Highest workspace database migration version applied (0 when absent).
    pub schema_version: u32,
    /// Workspace icon (emoji or `material:<name>`), optional color, optional image.
    pub icon: Option<String>,
    pub icon_color: Option<String>,
    pub icon_image: Option<String>,
    /// True when `workspace.json` existed and parsed.
    pub exists: bool,
}

fn basename(root: &Path) -> String {
    root.file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("workspace")
        .to_string()
}

/// Read `<root>/workspace.json` (never fails: missing/invalid falls back to
/// the folder basename and `readonly: false`).
pub fn meta(sync_root: &Path) -> WorkspaceMeta {
    let fallback = WorkspaceMeta { name: basename(sync_root), readonly: false, version: None, last_client: None, allow_mcp: true, allow_mcp_writes: false, schema_version: 0, icon: None, icon_color: None, icon_image: None, exists: false };
    let Ok(text) = fs::read_to_string(sync_root.join("workspace.json")) else {
        return fallback;
    };
    let Ok(v) = serde_json::from_str::<Value>(&text) else {
        return fallback;
    };
    let name = v.get("name").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).map(|s| s.to_string()).unwrap_or(fallback.name);
    let readonly = v.get("readonly").and_then(|x| x.as_bool()).unwrap_or(false);
    let version = v.get("version").and_then(|x| x.as_str()).map(|s| s.to_string());
    let last_client = v.get("last_client").and_then(|x| x.as_str()).map(|s| s.to_string());
    let allow_mcp = v.get("allow_mcp").and_then(|x| x.as_bool()).unwrap_or(true);
    let allow_mcp_writes = v.get("allow_mcp_writes").and_then(|x| x.as_bool()).unwrap_or(false);
    let schema_version = v.get("schema_version").and_then(|x| x.as_u64()).map(|n| n.min(u32::MAX as u64) as u32).unwrap_or(0);
    let icon = v.get("icon").and_then(|x| x.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string());
    let icon_color = v.get("icon_color").and_then(|x| x.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string());
    let icon_image = v.get("icon_image").and_then(|x| x.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string());
    WorkspaceMeta { name, readonly, version, last_client, allow_mcp, allow_mcp_writes, schema_version, icon, icon_color, icon_image, exists: true }
}

/// Compare two dotted numeric versions (`0.1.1` vs `0.2.0`); `None` if either
/// isn't numeric-dotted. Returns Ordering of `a` vs `b`.
pub fn compare_versions(a: &str, b: &str) -> Option<std::cmp::Ordering> {
    fn parts(s: &str) -> Option<Vec<u64>> {
        let mut out = Vec::new();
        for p in s.trim().trim_start_matches('v').split('.') {
            // Strip any pre-release suffix from the last segment.
            let num: String = p.chars().take_while(|c| c.is_ascii_digit()).collect();
            if num.is_empty() {
                return None;
            }
            out.push(num.parse().ok()?);
        }
        Some(out)
    }
    let (pa, pb) = (parts(a)?, parts(b)?);
    let n = pa.len().max(pb.len());
    for i in 0..n {
        let x = pa.get(i).copied().unwrap_or(0);
        let y = pb.get(i).copied().unwrap_or(0);
        if x != y {
            return Some(x.cmp(&y));
        }
    }
    Some(std::cmp::Ordering::Equal)
}

/// Result of the simple "is this workspace usable by this client?" check.
#[derive(Debug, Clone, serde::Serialize)]
pub struct CheckResult {
    pub exists: bool,
    pub broken: bool,
    pub reason: Option<String>,
}

/// Simple broken check (not deep): the folder must exist, `workspace.json`
/// (if present) must parse, and its `last_client` must not be newer than the
/// running app version. Missing `workspace.json` is a valid legacy folder.
pub fn check(sync_root: &Path, app_version: &str) -> CheckResult {
    if !sync_root.exists() {
        return CheckResult { exists: false, broken: true, reason: Some("folder does not exist".into()) };
    }
    let path = sync_root.join("workspace.json");
    if !path.exists() {
        return CheckResult { exists: true, broken: false, reason: None };
    }
    let text = match fs::read_to_string(&path) {
        Ok(t) => t,
        Err(_) => return CheckResult { exists: true, broken: true, reason: Some("workspace.json is unreadable".into()) },
    };
    let v: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => return CheckResult { exists: true, broken: true, reason: Some("workspace.json is not valid JSON".into()) },
    };
    if !v.is_object() {
        return CheckResult { exists: true, broken: true, reason: Some("workspace.json is not an object".into()) };
    }
    if let Some(lc) = v.get("last_client").and_then(|x| x.as_str()) {
        if let Some(std::cmp::Ordering::Greater) = compare_versions(lc, app_version) {
            return CheckResult {
                exists: true,
                broken: true,
                reason: Some(format!("workspace needs a newer app version (last used by {lc}, this app is {app_version})")),
            };
        }
    }
    CheckResult { exists: true, broken: false, reason: None }
}

/// Record the current client version in `workspace.json` (creates the file
/// with name/readonly defaults when absent). Does not touch other fields.
pub fn touch_client(sync_root: &Path, app_version: &str) -> Result<WorkspaceMeta, String> {
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let path = sync_root.join("workspace.json");
    let mut v: Value = fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| serde_json::json!({}));
    if !v.is_object() {
        v = serde_json::json!({});
    }
    if v.get("name").and_then(|x| x.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true) {
        v["name"] = Value::String(basename(sync_root));
    }
    if v.get("readonly").is_none() {
        v["readonly"] = Value::Bool(false);
    }
    v["last_client"] = Value::String(app_version.to_string());
    fs::write(&path, format!("{}\n", serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    Ok(meta(sync_root))
}

pub fn is_readonly(sync_root: &Path) -> bool {
    meta(sync_root).readonly
}

/// Highest applied workspace migration version (`schema_version`), 0 if absent.
pub fn schema_version(sync_root: &Path) -> u32 {
    meta(sync_root).schema_version
}

/// Persist `<root>/workspace.json` `schema_version`, preserving all fields.
pub fn set_schema_version(sync_root: &Path, version: u32) -> Result<WorkspaceMeta, String> {
    let mut v = read_doc(sync_root);
    v["schema_version"] = Value::from(version);
    write_doc(sync_root, &v)?;
    Ok(meta(sync_root))
}

/// Create `workspace.json` when it does not exist yet (never overwrites an
/// existing meta file). Returns the effective meta afterwards.
pub fn ensure_meta(sync_root: &Path, name: Option<&str>) -> Result<WorkspaceMeta, String> {
    if sync_root.join("workspace.json").exists() {
        return Ok(meta(sync_root));
    }
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let name = name.filter(|s| !s.trim().is_empty()).map(|s| s.trim().to_string()).unwrap_or_else(|| basename(sync_root));
    let latest = crate::migrations::latest_version(crate::migrations::builtin_migrations());
    let doc = serde_json::json!({ "name": name, "readonly": false, "schema_version": latest });
    fs::write(sync_root.join("workspace.json"), format!("{}\n", serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    Ok(meta(sync_root))
}

/// Update the pretty name in `workspace.json` (creates the file if missing).
pub fn set_name(sync_root: &Path, name: &str) -> Result<WorkspaceMeta, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("workspace name is required".into());
    }
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let mut v: Value = fs::read_to_string(sync_root.join("workspace.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| serde_json::json!({}));
    if !v.is_object() {
        v = serde_json::json!({});
    }
    v["name"] = Value::String(name.to_string());
    if v.get("readonly").is_none() {
        v["readonly"] = Value::Bool(false);
    }
    fs::write(sync_root.join("workspace.json"), format!("{}\n", serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    Ok(meta(sync_root))
}

/// True when MCP access is allowed for this workspace (default true unless
/// `workspace.json` explicitly sets `allow_mcp: false`).
pub fn mcp_allowed(sync_root: &Path) -> bool {
    meta(sync_root).allow_mcp
}

/// Set `workspace.json` `allow_mcp` (workspace-level MCP access policy).
pub fn set_mcp_allowed(sync_root: &Path, allow: bool) -> Result<WorkspaceMeta, String> {
    let mut v = read_doc(sync_root);
    v["allow_mcp"] = Value::Bool(allow);
    write_doc(sync_root, &v)?;
    Ok(meta(sync_root))
}

/// True when MCP write tools are allowed for this workspace (default false
/// unless `workspace.json` explicitly sets `allow_mcp_writes: true`).
pub fn mcp_writes_allowed(sync_root: &Path) -> bool {
    meta(sync_root).allow_mcp_writes
}

/// Set `workspace.json` `allow_mcp_writes` (workspace-level MCP write policy).
pub fn set_mcp_writes_allowed(sync_root: &Path, allow: bool) -> Result<WorkspaceMeta, String> {
    let mut v = read_doc(sync_root);
    v["allow_mcp_writes"] = Value::Bool(allow);
    write_doc(sync_root, &v)?;
    Ok(meta(sync_root))
}

/// True when local-network web sharing is allowed for this workspace.
pub fn web_allowed(sync_root: &Path) -> bool {
    read_doc(sync_root).get("allow_web").and_then(|v| v.as_bool()).unwrap_or(false)
}

/// True when web shares may edit content (requires allow_web).
pub fn web_writes_allowed(sync_root: &Path) -> bool {
    let v = read_doc(sync_root);
    v.get("allow_web").and_then(|x| x.as_bool()).unwrap_or(false)
        && v.get("allow_web_writes").and_then(|x| x.as_bool()).unwrap_or(false)
}

/// Set `workspace.json` `allow_web` (preserves unknown fields).
pub fn set_web_allowed(sync_root: &Path, allow: bool) -> Result<Value, String> {
    let mut v = read_doc(sync_root);
    v["allow_web"] = Value::Bool(allow);
    if !allow { v["allow_web_writes"] = Value::Bool(false); }
    write_doc(sync_root, &v)?;
    let writes = allow && v.get("allow_web_writes").and_then(|x| x.as_bool()).unwrap_or(false);
    Ok(serde_json::json!({"allow_web": allow, "allow_web_writes": writes}))
}

/// Set `workspace.json` `allow_web_writes` (requires allow_web).
pub fn set_web_writes_allowed(sync_root: &Path, allow: bool) -> Result<Value, String> {
    let mut v = read_doc(sync_root);
    let web = v.get("allow_web").and_then(|x| x.as_bool()).unwrap_or(false);
    if allow && !web { return Err("enable allow_web before allowing web writes".into()); }
    v["allow_web_writes"] = Value::Bool(allow);
    write_doc(sync_root, &v)?;
    Ok(serde_json::json!({"allow_web": web, "allow_web_writes": allow}))
}

// ---- Content settings (workspace.json `content`) ---------------------------
pub const FILE_FORMATS: [&str; 5] = ["images", "audio", "video", "documents", "other"];

const IMAGE_EXTS: [&str; 14] = [
    "png", "jpg", "jpeg", "jfif", "gif", "webp", "bmp", "svg", "avif", "ico",
    "tif", "tiff", "heic", "heif",
];
const AUDIO_EXTS: [&str; 14] = [
    "mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus", "weba", "wma", "mid",
    "midi", "aiff", "aif",
];
const VIDEO_EXTS: [&str; 12] = [
    "mp4", "m4v", "mov", "webm", "mkv", "avi", "wmv", "flv", "mpeg", "mpg",
    "3gp", "ogv",
];
const DOCUMENT_EXTS: [&str; 23] = [
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
    "txt", "md", "markdown", "rtf", "csv", "tsv", "epub", "json", "xml", "yaml",
    "yml", "html", "htm",
];

/// Classify a filename (or bare category name) into one of [`FILE_FORMATS`].
pub fn file_format_of(name: &str) -> &'static str {
    let trimmed = name.trim();
    if let Some(cat) = FILE_FORMATS.iter().find(|f| **f == trimmed) {
        return cat;
    }
    let base = trimmed.rsplit(['/', '\\']).next().unwrap_or(trimmed);
    let ext = match base.rsplit_once('.') {
        Some((_, e)) if !e.is_empty() && e.chars().all(|c| c.is_ascii_alphanumeric()) => e.to_ascii_lowercase(),
        _ => return "other",
    };
    if IMAGE_EXTS.contains(&ext.as_str()) {
        "images"
    } else if AUDIO_EXTS.contains(&ext.as_str()) {
        "audio"
    } else if VIDEO_EXTS.contains(&ext.as_str()) {
        "video"
    } else if DOCUMENT_EXTS.contains(&ext.as_str()) {
        "documents"
    } else {
        "other"
    }
}

/// Normalized content policy from `workspace.json` (all allowed by default;
/// an explicit empty `allowed_file_formats` list disables every file format).
pub fn content(sync_root: &Path) -> Value {
    let v = read_doc(sync_root);
    let c = v.get("content").and_then(|x| x.as_object());
    let b = |key: &str| c.and_then(|o| o.get(key)).and_then(|x| x.as_bool()).unwrap_or(true);
    let formats: Vec<Value> = match c.and_then(|o| o.get("allowed_file_formats")).and_then(|x| x.as_array()) {
        Some(arr) => {
            let wanted: Vec<&str> = arr.iter().filter_map(|x| x.as_str()).collect();
            FILE_FORMATS
                .iter()
                .filter(|f| wanted.contains(*f))
                .map(|f| Value::String((*f).to_string()))
                .collect()
        }
        None => FILE_FORMATS.iter().map(|f| Value::String((*f).to_string())).collect(),
    };
    serde_json::json!({
        "allow_emojis": b("allow_emojis"),
        "allow_images": b("allow_images"),
        "allow_cover_images": b("allow_cover_images"),
        "allow_icon_images": b("allow_icon_images"),
        "allow_icon_colors": b("allow_icon_colors"),
        "allowed_file_formats": formats,
    })
}

/// True when the filename's category is allowed by the workspace content
/// settings. Missing settings default to allowing every format.
pub fn file_format_allowed(sync_root: &Path, filename: &str) -> bool {
    let category = file_format_of(filename);
    content(sync_root)["allowed_file_formats"]
        .as_array()
        .map(|arr| arr.iter().any(|x| x.as_str() == Some(category)))
        .unwrap_or(true)
}

/// Update content settings in `workspace.json` (partial update; omitted
/// fields keep their current normalized value). Rejects non-boolean switches
/// and unknown/duplicate file-format category names.
pub fn set_content(sync_root: &Path, patch: &Value) -> Result<Value, String> {
    let mut next = content(sync_root);
    for key in ["allow_emojis", "allow_images", "allow_cover_images", "allow_icon_images", "allow_icon_colors"] {
        if let Some(v) = patch.get(key) {
            let b = v.as_bool().ok_or_else(|| format!("invalid {key}: expected true or false"))?;
            next[key] = Value::Bool(b);
        }
    }
    if let Some(v) = patch.get("allowed_file_formats") {
        let arr = v.as_array().ok_or("invalid allowed_file_formats: expected an array")?;
        let mut requested: Vec<&str> = Vec::new();
        for item in arr {
            let s = item.as_str().ok_or("invalid allowed_file_formats: entries must be strings")?;
            if !FILE_FORMATS.contains(&s) {
                return Err(format!("invalid file format '{s}' (expected images|audio|video|documents|other)"));
            }
            requested.push(s);
        }
        let formats: Vec<Value> = FILE_FORMATS
            .iter()
            .filter(|f| requested.contains(*f))
            .map(|f| Value::String((*f).to_string()))
            .collect();
        next["allowed_file_formats"] = Value::Array(formats);
    }
    let mut doc = read_doc(sync_root);
    if let Some(o) = doc.as_object_mut() {
        o.insert("content".into(), next.clone());
    }
    write_doc(sync_root, &doc)?;
    Ok(next)
}

// ---- Workspace Home (workspace.json `home`) --------------------------------
/// Normalized Workspace Home config: enable flag, section toggles and pinned
/// page/database/row references. Missing fields default to enabled toggles
/// and an empty pin list; Home itself defaults to off.
pub fn home_config(sync_root: &Path) -> Value {
    let v = read_doc(sync_root);
    let h = v.get("home").and_then(|x| x.as_object());
    let flag = |key: &str, default: bool| -> bool {
        h.and_then(|o| o.get(key)).and_then(|x| x.as_bool()).unwrap_or(default)
    };
    let mut pinned: Vec<Value> = Vec::new();
    let mut seen: Vec<(String, String, String)> = Vec::new();
    if let Some(arr) = h.and_then(|o| o.get("pinned")).and_then(|x| x.as_array()) {
        for item in arr {
            let Some(o) = item.as_object() else { continue };
            let kind = o.get("kind").and_then(|x| x.as_str()).unwrap_or("");
            let id = o.get("id").and_then(|x| x.as_str()).unwrap_or("");
            if !matches!(kind, "page" | "database" | "row") || id.trim().is_empty() { continue; }
            let table_id = if kind == "row" {
                o.get("table_id").and_then(|x| x.as_str()).unwrap_or("").to_string()
            } else { String::new() };
            let key = (kind.to_string(), id.to_string(), table_id.clone());
            if seen.contains(&key) { continue; }
            seen.push(key);
            let mut out = serde_json::Map::new();
            out.insert("kind".into(), Value::String(kind.into()));
            out.insert("id".into(), Value::String(id.into()));
            if kind == "row" && !table_id.is_empty() {
                out.insert("table_id".into(), Value::String(table_id));
            }
            pinned.push(Value::Object(out));
        }
    }
    serde_json::json!({
        "enabled": flag("enabled", false),
        "show_recent": flag("show_recent", true),
        "show_dates": flag("show_dates", true),
        "show_insights": flag("show_insights", true),
        "show_pinned": flag("show_pinned", true),
        "pinned": pinned,
    })
}

/// Update Workspace Home config in `workspace.json` (partial update; omitted
/// fields keep their current value). Booleans must be booleans; `pinned` is a
/// de-duplicated array of `{kind: page|database|row, id, table_id?}` entries.
pub fn set_home(sync_root: &Path, patch: &Value) -> Result<Value, String> {
    let cur = home_config(sync_root);
    let mut next = cur.clone();
    for key in ["enabled", "show_recent", "show_dates", "show_insights", "show_pinned"] {
        if let Some(v) = patch.get(key) {
            let b = v.as_bool().ok_or_else(|| format!("invalid {key}: expected true or false"))?;
            next[key] = Value::Bool(b);
        }
    }
    if let Some(v) = patch.get("pinned") {
        let arr = v.as_array().ok_or("invalid pinned: expected an array")?;
        let mut out: Vec<Value> = Vec::new();
        let mut seen: Vec<(String, String, String)> = Vec::new();
        for item in arr {
            let Some(o) = item.as_object() else { return Err("invalid pinned entry: expected an object".into()); };
            let kind = o.get("kind").and_then(|x| x.as_str()).unwrap_or("");
            if !matches!(kind, "page" | "database" | "row") {
                return Err(format!("invalid pinned kind '{kind}' (expected page|database|row)"));
            }
            let id = o.get("id").and_then(|x| x.as_str()).unwrap_or("");
            if id.trim().is_empty() { return Err("pinned entry requires a non-empty id".into()); }
            let table_id = match o.get("table_id") {
                None | Some(Value::Null) => String::new(),
                Some(x) => match x.as_str() {
                    Some(s) => s.to_string(),
                    None => return Err("pinned table_id must be a string".into()),
                },
            };
            let key = (kind.to_string(), id.to_string(), table_id.clone());
            if seen.contains(&key) { continue; }
            seen.push(key);
            let mut entry = serde_json::Map::new();
            entry.insert("kind".into(), Value::String(kind.into()));
            entry.insert("id".into(), Value::String(id.into()));
            if kind == "row" && !table_id.is_empty() {
                entry.insert("table_id".into(), Value::String(table_id));
            }
            out.push(Value::Object(entry));
        }
        next["pinned"] = Value::Array(out);
    }
    let mut doc = read_doc(sync_root);
    if let Some(o) = doc.as_object_mut() {
        o.insert("home".into(), next.clone());
    }
    write_doc(sync_root, &doc)?;
    Ok(home_config(sync_root))
}

/// Simple per-workspace statistics for the workspace settings view (read-only).
pub fn stats(conn: &Connection, sync_root: &Path) -> Result<serde_json::Value, String> {
    use rusqlite::OptionalExtension;
    let count = |sql: &str| -> i64 { conn.query_row(sql, [], |r| r.get(0)).unwrap_or(0) };
    // Row pages (pages backing database rows) count as rows, not pages.
    let pages: i64 = count("SELECT COUNT(*) FROM doc_ref d WHERE d.active = 1 AND NOT EXISTS (SELECT 1 FROM rows r JOIN row_field_scalar f ON f.row_id = r.id AND f.overlay = '' AND f.field_key = 'page' AND f.deleted = 0 WHERE r.deleted = 0 AND r.overlay = '' AND json_extract(f.value_json, '$') = d.id)");
    let databases: i64 = count("SELECT COUNT(*) FROM tables WHERE deleted = 0 AND overlay = ''");
    let rows: i64 = count("SELECT COUNT(*) FROM rows WHERE deleted = 0 AND overlay = ''");
    let columns: i64 = count("SELECT COUNT(*) FROM columns WHERE deleted = 0 AND overlay = ''");
    fn dir_stats(dir: &Path) -> (u64, u64) {
        fn walk(d: &Path, files: &mut u64, bytes: &mut u64) {
            let Ok(rd) = fs::read_dir(d) else { return };
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    walk(&p, files, bytes);
                } else if let Ok(m) = fs::metadata(&p) {
                    *files += 1;
                    *bytes += m.len();
                }
            }
        }
        let (mut f, mut b) = (0u64, 0u64);
        walk(dir, &mut f, &mut b);
        (f, b)
    }
    let (assets, asset_bytes) = dir_stats(&sync_root.join("assets"));
    let (attachments, attachment_bytes) = dir_stats(&sync_root.join("attachments"));
    let (log_segments, log_bytes) = dir_stats(&sync_root.join("log"));
    let node_id: Option<String> = crate::node::node_id(sync_root).ok();
    let last_applied: Option<String> = conn
        .query_row("SELECT applied_at FROM applied_segments ORDER BY applied_at DESC LIMIT 1", [], |r| r.get(0))
        .optional()
        .ok()
        .flatten();
    Ok(serde_json::json!({
        "path": sync_root.to_string_lossy(),
        "pages": pages,
        "databases": databases,
        "columns": columns,
        "rows": rows,
        "assets": assets,
        "asset_bytes": asset_bytes,
        "attachments": attachments,
        "attachment_bytes": attachment_bytes,
        "log_segments": log_segments,
        "log_bytes": log_bytes,
        "node_id": node_id,
        "last_ingest": last_applied,
    }))
}

/// Toggle the workspace `readonly` flag in `workspace.json` (preserves other
/// fields; creates the file with name default if absent). Workspace-meta
/// command, allowed even while the workspace is currently read-only.
pub fn set_readonly(sync_root: &Path, readonly: bool) -> Result<WorkspaceMeta, String> {
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let path = sync_root.join("workspace.json");
    let mut v: Value = fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| serde_json::json!({}));
    if !v.is_object() {
        v = serde_json::json!({});
    }
    if v.get("name").and_then(|x| x.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true) {
        v["name"] = Value::String(basename(sync_root));
    }
    v["readonly"] = Value::Bool(readonly);
    fs::write(&path, format!("{}\n", serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    Ok(meta(sync_root))
}

/// Set (or clear) the workspace icon fields in `workspace.json`. `props` is a
/// JSON object with any of `icon`, `icon_color`, `icon_image` (null clears).
/// Preserves all other fields.
pub fn set_icon_fields(sync_root: &Path, props: &serde_json::Map<String, Value>) -> Result<WorkspaceMeta, String> {
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let path = sync_root.join("workspace.json");
    let mut v: Value = fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| serde_json::json!({}));
    if !v.is_object() {
        v = serde_json::json!({});
    }
    if v.get("name").and_then(|x| x.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true) {
        v["name"] = Value::String(basename(sync_root));
    }
    if v.get("readonly").is_none() {
        v["readonly"] = Value::Bool(false);
    }
    for (k, val) in props {
        if val.is_null() || val.as_str().map(|s| s.is_empty()).unwrap_or(false) {
            v.as_object_mut().unwrap().remove(k);
        } else {
            v[k] = val.clone();
        }
    }
    fs::write(&path, format!("{}\n", serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    Ok(meta(sync_root))
}

// ---- Sidebar custom sections (workspace.json `sections`) -------------------
/// Media library settings from `workspace.json` `media` (optional fields).
pub fn media_config(sync_root: &Path) -> Value {
    let v = read_doc(sync_root);
    let m = v.get("media").and_then(|x| x.as_object());
    let exclude = m.and_then(|o| o.get("exclude_from_git")).and_then(|x| x.as_bool()).unwrap_or(false);
    serde_json::json!({ "exclude_from_git": exclude })
}

/// Persist whether workspace media is kept out of Git (preserves all other
/// workspace.json fields including recorded media names).
pub fn set_media_git_excluded(sync_root: &Path, exclude: bool) -> Result<Value, String> {
    let mut v = read_doc(sync_root);
    if !v.get("media").map(|x| x.is_object()).unwrap_or(false) {
        v["media"] = serde_json::json!({});
    }
    if let Some(obj) = v.get_mut("media").and_then(|x| x.as_object_mut()) {
        obj.insert("exclude_from_git".into(), Value::Bool(exclude));
    }
    write_doc(sync_root, &v)?;
    Ok(media_config(sync_root))
}

/// Record the original uploaded filename for a content-addressed media path
/// in `workspace.json` `media.names`, so the media library can show a readable
/// name without changing the deduplicated path on disk.
pub(crate) fn remember_media_name(sync_root: &Path, rel: &str, name: &str) {
    let safe = Path::new(name).file_name().and_then(|s| s.to_str()).unwrap_or("").trim();
    if safe.is_empty() || rel.trim().is_empty() {
        return;
    }
    let mut v = read_doc(sync_root);
    if !v.get("media").map(|x| x.is_object()).unwrap_or(false) {
        v["media"] = serde_json::json!({});
    }
    if let Some(media) = v.get_mut("media").and_then(|x| x.as_object_mut()) {
        if !media.get("names").map(|x| x.is_object()).unwrap_or(false) {
            media.insert("names".into(), serde_json::json!({}));
        }
        if let Some(names) = media.get_mut("names").and_then(|x| x.as_object_mut()) {
            names.insert(rel.to_string(), Value::String(safe.to_string()));
        }
    }
    let _ = write_doc(sync_root, &v);
}

pub(crate) fn forget_media_name(sync_root: &Path, rel: &str) {
    let mut v = read_doc(sync_root);
    let Some(names) = v.get_mut("media").and_then(|x| x.as_object_mut()).and_then(|m| m.get_mut("names")).and_then(|x| x.as_object_mut()) else { return; };
    if names.remove(rel).is_some() {
        let _ = write_doc(sync_root, &v);
    }
}

pub(crate) fn media_names(sync_root: &Path) -> std::collections::HashMap<String, String> {
    let v = read_doc(sync_root);
    v.get("media")
        .and_then(|x| x.get("names"))
        .and_then(|x| x.as_object())
        .map(|names| {
            names
                .iter()
                .filter_map(|(k, val)| val.as_str().map(|s| (k.clone(), s.to_string())))
                .collect()
        })
        .unwrap_or_default()
}

fn read_doc(sync_root: &Path) -> Value {
    let mut v: Value = fs::read_to_string(sync_root.join("workspace.json"))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| serde_json::json!({}));
    if !v.is_object() {
        v = serde_json::json!({});
    }
    if v.get("name").and_then(|x| x.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true) {
        v["name"] = Value::String(basename(sync_root));
    }
    if v.get("readonly").is_none() {
        v["readonly"] = Value::Bool(false);
    }
    v
}

fn write_doc(sync_root: &Path, v: &Value) -> Result<(), String> {
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    fs::write(sync_root.join("workspace.json"), format!("{}\n", serde_json::to_string_pretty(v).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())
}

/// Ordered sidebar sections: `[{id, name}]`.
pub fn sections(sync_root: &Path) -> Vec<Value> {
    let v = read_doc(sync_root);
    v.get("sections")
        .and_then(|s| s.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|s| {
                    let id = s.get("id").and_then(|x| x.as_str())?;
                    let name = s.get("name").and_then(|x| x.as_str())?;
                    Some(serde_json::json!({"id": id, "name": name}))
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn section_exists(sync_root: &Path, id: &str) -> bool {
    sections(sync_root).iter().any(|s| s.get("id").and_then(|v| v.as_str()) == Some(id))
}

/// Add a new custom section with a generated `SEC-<hex>` id.
pub fn add_section(sync_root: &Path, name: &str) -> Result<Value, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("section name is required".into());
    }
    let mut v = read_doc(sync_root);
    let mut list = v.get("sections").and_then(|s| s.as_array()).cloned().unwrap_or_default();
    let id = format!("SEC-{}", crate::node::random_hex(6));
    list.push(serde_json::json!({"id": id, "name": name}));
    v["sections"] = Value::Array(list);
    write_doc(sync_root, &v)?;
    Ok(serde_json::json!({"id": id, "name": name}))
}

/// Rename a section in place.
pub fn rename_section(sync_root: &Path, id: &str, name: &str) -> Result<Value, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("section name is required".into());
    }
    let mut v = read_doc(sync_root);
    let mut list = v.get("sections").and_then(|s| s.as_array()).cloned().unwrap_or_default();
    let mut found = false;
    for s in list.iter_mut() {
        if s.get("id").and_then(|x| x.as_str()) == Some(id) {
            s["name"] = Value::String(name.to_string());
            found = true;
        }
    }
    if !found {
        return Err(format!("section {id} not found"));
    }
    v["sections"] = Value::Array(list);
    write_doc(sync_root, &v)?;
    Ok(serde_json::json!({"id": id, "name": name}))
}

/// Remove a section from workspace.json (membership cleanup on elements is
/// done by create::delete_section). Returns false when the id did not exist.
pub fn remove_section(sync_root: &Path, id: &str) -> Result<bool, String> {
    let mut v = read_doc(sync_root);
    let list = v.get("sections").and_then(|s| s.as_array()).cloned().unwrap_or_default();
    let before = list.len();
    let filtered: Vec<Value> = list.into_iter().filter(|s| s.get("id").and_then(|x| x.as_str()) != Some(id)).collect();
    let removed = filtered.len() != before;
    if removed {
        v["sections"] = Value::Array(filtered);
        write_doc(sync_root, &v)?;
    }
    Ok(removed)
}

/// Reorder the sidebar sections to the given id order. Ids that don't exist
/// are ignored, duplicates dropped; sections not listed keep their relative
/// order after the listed ones.
pub fn reorder_sections(sync_root: &Path, ids: &[String]) -> Result<Vec<Value>, String> {
    let mut v = read_doc(sync_root);
    let list = v.get("sections").and_then(|s| s.as_array()).cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::new();
    let mut used: Vec<String> = Vec::new();
    for id in ids {
        if used.iter().any(|u| u == id) {
            continue;
        }
        if let Some(sec) = list.iter().find(|s| s.get("id").and_then(|x| x.as_str()) == Some(id.as_str())) {
            out.push(sec.clone());
            used.push(id.clone());
        }
    }
    for sec in &list {
        let id = sec.get("id").and_then(|x| x.as_str()).unwrap_or("");
        if !used.iter().any(|u| u == id) {
            out.push(sec.clone());
        }
    }
    v["sections"] = Value::Array(out.clone());
    write_doc(sync_root, &v)?;
    Ok(out)
}

// ---- Regional formatting settings (workspace.json `regional`) --------------
pub const DECIMAL_SEPARATORS: [&str; 2] = [".", ","];
pub const THOUSANDS_SEPARATORS: [&str; 5] = [",", ".", " ", "'", ""];
pub const DATE_FORMATS: [&str; 4] = ["iso", "euro", "us", "friendly"];

/// Normalized regional settings from `workspace.json` (defaults:
/// decimal ".", thousands ",", date_format "iso", week_start 1 (Monday),
/// time24 true).
pub fn regional(sync_root: &Path) -> Value {
    let v = read_doc(sync_root);
    let r = v.get("regional").cloned().unwrap_or_else(|| serde_json::json!({}));
    let decimal = r.get("decimal").and_then(|x| x.as_str()).filter(|s| DECIMAL_SEPARATORS.contains(s)).unwrap_or(".");
    let thousands = r.get("thousands").and_then(|x| x.as_str()).filter(|s| THOUSANDS_SEPARATORS.contains(s)).unwrap_or(",");
    let date_format = r.get("date_format").and_then(|x| x.as_str()).filter(|s| DATE_FORMATS.contains(s)).unwrap_or("iso");
    let week_start = r.get("week_start").and_then(|x| x.as_i64()).filter(|n| *n == 0 || *n == 1).unwrap_or(1);
    let time24 = r.get("time24").and_then(|x| x.as_bool()).unwrap_or(true);
    serde_json::json!({
        "decimal": decimal, "thousands": thousands, "date_format": date_format,
        "week_start": week_start, "time24": time24,
    })
}

/// Update regional settings in `workspace.json` (partial updates; omitted
/// fields keep their current value). Validates separators/date format/week day.
pub fn set_regional(sync_root: &Path, patch: &Value) -> Result<Value, String> {
    let cur = regional(sync_root);
    let mut next = cur.clone();
    if let Some(v) = patch.get("decimal") {
        let d = v.as_str().ok_or("invalid decimal separator")?;
        if !DECIMAL_SEPARATORS.contains(&d) {
            return Err(format!("invalid decimal separator '{d}' (expected . or ,)"));
        }
        next["decimal"] = serde_json::json!(d);
    }
    if let Some(v) = patch.get("thousands") {
        let t = v.as_str().ok_or("invalid thousands separator")?;
        if !THOUSANDS_SEPARATORS.contains(&t) {
            return Err(format!("invalid thousands separator '{t}'"));
        }
        next["thousands"] = serde_json::json!(t);
    }
    if next["decimal"].as_str() == next["thousands"].as_str() && next["thousands"].as_str() != Some("") {
        return Err("thousands separator must differ from the decimal separator".into());
    }
    if let Some(v) = patch.get("date_format") {
        let f = v.as_str().ok_or("invalid date_format")?;
        if !DATE_FORMATS.contains(&f) {
            return Err(format!("invalid date_format '{f}' (expected iso|euro|us|friendly)"));
        }
        next["date_format"] = serde_json::json!(f);
    }
    if let Some(v) = patch.get("week_start") {
        let w = v.as_i64().ok_or("invalid week_start")?;
        if w != 0 && w != 1 {
            return Err(format!("invalid week_start '{w}' (expected 0=Sunday or 1=Monday)"));
        }
        next["week_start"] = serde_json::json!(w);
    }
    if let Some(v) = patch.get("time24") {
        let b = v.as_bool().ok_or("invalid time24")?;
        next["time24"] = serde_json::json!(b);
    }
    let mut doc = read_doc(sync_root);
    if let Some(o) = doc.as_object_mut() {
        o.insert("regional".into(), next.clone());
    }
    write_doc(sync_root, &doc)?;
    Ok(next)
}
