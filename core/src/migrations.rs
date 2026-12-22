//! Versioned workspace database migrations (ADR-0025).
//!
//! Every release that changes the on-disk workspace format (`workspace.json`,
//! `log/*.ndjson`, `docs/*.md`, assets/attachments) adds a `Migration` here.
//! Migrations are bundled in the latest build and applied in ascending
//! `version` order, so users who skip releases still receive every migration
//! newer than their workspace's `workspace.json` `schema_version`.
//!
//! The local SQLite index (`local/index.sqlite`) is disposable and is not
//! covered by this list; its schema is rebuilt/upgraded automatically in
//! `db::open` without risk to workspace data.

use serde_json::{json, Value};
use std::fs;
use std::path::Path;

pub struct Migration {
    /// Monotonic schema version after this migration succeeds (1, 2, ...).
    pub version: u32,
    /// App release that introduced this migration (for the warning UI).
    pub app_version: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    /// True when the transformation can remove or rewrite user data.
    pub data_loss_risk: bool,
    /// Transform the workspace files. Must be safe on partial retries where
    /// practical; `schema_version` is only advanced after `run` returns Ok.
    pub run: fn(&Path) -> Result<(), String>,
}

fn migrate_strip_volatile_page_meta(sync_root: &Path) -> Result<(), String> {
    fn walk(dir: &Path, out: &mut Vec<std::path::PathBuf>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() { walk(&p, out); }
            else if p.extension().and_then(|s| s.to_str()) == Some("md") { out.push(p); }
        }
    }
    let mut files = Vec::new();
    walk(&sync_root.join("docs"), &mut files);
    files.sort();
    for path in files {
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let (valid, fm, _body) = crate::frontmatter::parse(&text);
        if !valid { continue; }
        let Some(id) = fm.get("id").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string()) else { continue };
        let updated = fm.get("updated_at").and_then(|v| v.as_str()).map(|s| s.to_string());
        let edited = fm.get("last_edited_by").and_then(|v| v.as_str()).map(|s| s.to_string());
        if updated.is_none() && edited.is_none() { continue; }
        crate::db::merge_page_meta(sync_root, &id, updated.as_deref(), edited.as_deref())?;
        let mut out = String::with_capacity(text.len());
        let mut in_fm = false;
        let mut first = true;
        for line in text.split_inclusive('\n') {
            let content = line.trim_end_matches(['\r', '\n']);
            if first {
                first = false;
                if content == "---" { in_fm = true; out.push_str(line); continue; }
            }
            if in_fm {
                if content == "---" { in_fm = false; out.push_str(line); continue; }
                if content.starts_with("updated_at:") || content.starts_with("last_edited_by:") { continue; }
            }
            out.push_str(line);
        }
        if out != text {
            fs::write(&path, out).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// All migrations shipped with this build, ordered by `version`.
/// Add new migrations at the end. Never remove or edit an existing migration.
pub fn builtin_migrations() -> &'static [Migration] {
    static MIGRATIONS: &[Migration] = &[
        Migration {
            version: 1,
            app_version: "0.2.64",
            title: "Move volatile timestamps out of page files",
            description: "Stores updated_at and last_edited_by in local workspace metadata instead of synced page frontmatter, so concurrent edits do not conflict over changing metadata.",
            data_loss_risk: false,
            run: migrate_strip_volatile_page_meta,
        },
    ];
    MIGRATIONS
}

/// Latest schema version known to this build.
pub fn latest_version(migrations: &[Migration]) -> u32 {
    migrations.iter().map(|m| m.version).max().unwrap_or(0)
}

/// Validate ordering/uniqueness/labels of a migration list.
pub fn validate(migrations: &[Migration]) -> Result<(), String> {
    let mut prev = 0u32;
    for m in migrations {
        if m.version == 0 {
            return Err("migration version must be >= 1".into());
        }
        if m.version <= prev {
            return Err(format!(
                "migration versions must be strictly increasing and unique (got {} after {})",
                m.version, prev
            ));
        }
        if m.app_version.trim().is_empty() || m.title.trim().is_empty() || m.description.trim().is_empty() {
            return Err(format!("migration {} needs app_version, title and description", m.version));
        }
        prev = m.version;
    }
    Ok(())
}

/// Migrations newer than the workspace's recorded `schema_version`, in order.
pub fn pending<'a>(sync_root: &Path, migrations: &'a [Migration]) -> Vec<&'a Migration> {
    let current = crate::workspace::schema_version(sync_root);
    let mut out: Vec<&Migration> = migrations.iter().filter(|m| m.version > current).collect();
    out.sort_by_key(|m| m.version);
    out
}

/// JSON description for `workspace_migrations`.
pub fn describe(m: &Migration) -> Value {
    json!({
        "version": m.version,
        "app_version": m.app_version,
        "title": m.title,
        "description": m.description,
        "data_loss_risk": m.data_loss_risk,
    })
}

/// Apply every pending migration in ascending order, advancing and persisting
/// `schema_version` after each successful migration. Returns the applied
/// versions. On failure stops immediately and leaves the last good version.
pub fn apply(sync_root: &Path, migrations: &[Migration]) -> Result<Vec<u32>, String> {
    validate(migrations)?;
    let mut applied = Vec::new();
    for m in pending(sync_root, migrations) {
        (m.run)(sync_root).map_err(|e| format!("migration {} \"{}\" failed: {e}", m.version, m.title))?;
        crate::workspace::set_schema_version(sync_root, m.version)?;
        applied.push(m.version);
    }
    Ok(applied)
}

/// Copy the workspace (excluding the disposable `local/` index) to a temp
/// directory and run all pending migrations there. Returns the versions that
/// would be applied; the original workspace is never modified.
pub fn dry_run(sync_root: &Path, migrations: &[Migration]) -> Result<Vec<u32>, String> {
    validate(migrations)?;
    let pending: Vec<u32> = pending(sync_root, migrations).iter().map(|m| m.version).collect();
    if pending.is_empty() {
        return Ok(pending);
    }
    let temp = std::env::temp_dir().join(format!("baseless-migration-dry-run-{}", crate::node::random_hex(8)));
    let result = (|| {
        fs::create_dir_all(&temp).map_err(|e| e.to_string())?;
        copy_workspace(sync_root, &temp)?;
        apply(&temp, migrations)
    })();
    let _ = fs::remove_dir_all(&temp);
    result
}

fn copy_workspace(src: &Path, dst: &Path) -> Result<(), String> {
    fn copy_dir(src: &Path, dst: &Path, top: bool) -> Result<(), String> {
        fs::create_dir_all(dst).map_err(|e| e.to_string())?;
        for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let name = entry.file_name();
            if top && name == "local" {
                continue;
            }
            let from = entry.path();
            let to = dst.join(&name);
            let md = fs::symlink_metadata(&from).map_err(|e| e.to_string())?;
            if md.is_dir() {
                copy_dir(&from, &to, false)?;
            } else if md.file_type().is_symlink() {
                let target = fs::read_link(&from).map_err(|e| e.to_string())?;
                #[cfg(unix)]
                std::os::unix::fs::symlink(&target, &to).map_err(|e| e.to_string())?;
                #[cfg(not(unix))]
                {
                    if from.is_dir() { copy_dir(&from, &to, false)?; }
                    else { fs::copy(&from, &to).map_err(|e| e.to_string())?; }
                }
            } else {
                fs::copy(&from, &to).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }
    copy_dir(src, dst, true)
}
