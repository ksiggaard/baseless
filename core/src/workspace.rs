//! Workspace metadata file `<root>/workspace.json`:
//!   { "name": "Pretty Name", "readonly": false, "version": "0.1.0" }
//! `name` defaults to the folder basename; `readonly` blocks every mutating
//! core command; `version` records the bundled guide/app version.
use serde_json::Value;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Default)]
pub struct WorkspaceMeta {
    pub name: String,
    pub readonly: bool,
    pub version: Option<String>,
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
    let fallback = WorkspaceMeta { name: basename(sync_root), readonly: false, version: None, exists: false };
    let Ok(text) = fs::read_to_string(sync_root.join("workspace.json")) else {
        return fallback;
    };
    let Ok(v) = serde_json::from_str::<Value>(&text) else {
        return fallback;
    };
    let name = v.get("name").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).map(|s| s.to_string()).unwrap_or(fallback.name);
    let readonly = v.get("readonly").and_then(|x| x.as_bool()).unwrap_or(false);
    let version = v.get("version").and_then(|x| x.as_str()).map(|s| s.to_string());
    WorkspaceMeta { name, readonly, version, exists: true }
}

pub fn is_readonly(sync_root: &Path) -> bool {
    meta(sync_root).readonly
}

/// Create `workspace.json` when it does not exist yet (never overwrites an
/// existing meta file). Returns the effective meta afterwards.
pub fn ensure_meta(sync_root: &Path, name: Option<&str>) -> Result<WorkspaceMeta, String> {
    if sync_root.join("workspace.json").exists() {
        return Ok(meta(sync_root));
    }
    fs::create_dir_all(sync_root).map_err(|e| e.to_string())?;
    let name = name.filter(|s| !s.trim().is_empty()).map(|s| s.trim().to_string()).unwrap_or_else(|| basename(sync_root));
    let doc = serde_json::json!({ "name": name, "readonly": false });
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
