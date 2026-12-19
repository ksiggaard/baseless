//! Explicit log compaction: collapse a node's many small segments into one,
//! deduplicating ops by op_id and sorting deterministically. Quarantined /
//! malformed files are never touched.
use rusqlite::Connection;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::Path;

use crate::node;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn rand_hex(n: usize) -> String {
    crate::node::random_hex(n)
}

fn now_ts() -> String {
    // Compact filename timestamp: YYYYMMDD-HHMMSS in UTC.
    crate::db::now_utc().replace([':', '-'], "").replace('T', "-").replace('Z', "")
}

pub struct CompactStats {
    pub compacted_nodes: Vec<String>,
    pub removed_files: usize,
    pub created_files: usize,
}

struct SegInfo {
    path: std::path::PathBuf,
    segment_id: String,
    origin_node: String,
}

/// Read a segment file: returns header and ops, or None if the file is not a
/// valid segment (bad header, checksum mismatch, bad op JSON). Invalid files
/// are left alone (they are already quarantined by ingest; compaction never
/// touches them).
fn read_valid_segment(path: &Path) -> Option<(Value, Vec<Value>)> {
    let bytes = fs::read(path).ok()?;
    let text = String::from_utf8_lossy(&bytes);
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    if lines.is_empty() {
        return None;
    }
    let header: Value = serde_json::from_str(lines[0]).ok()?;
    let body = lines[1..].join("\n");
    let actual = sha256_hex(&body);
    let expected = header.get("sha256").and_then(|v| v.as_str()).unwrap_or("");
    if actual != expected {
        return None;
    }
    let mut ops = Vec::new();
    for line in &lines[1..] {
        let op: Value = serde_json::from_str(line).ok()?;
        ops.push(op);
    }
    Some((header, ops))
}

/// Run compaction over `log/`. A node with `>= min_segments` valid segments is
/// collapsed into a single `CMP-*` segment; its source segments are removed
/// after the compacted segment is recorded in `applied_segments`.
pub fn compact(conn: &mut Connection, sync_root: &Path, min_segments: usize) -> Result<CompactStats, String> {
    // Make sure the current index reflects every source segment before any is
    // removed: a compacted batch is recorded as applied, so the state it
    // represents must already be in the index (or replayable from the CMP file,
    // which it is — but this keeps the live index correct immediately).
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    let log_dir = sync_root.join("log");
    let mut files: Vec<std::path::PathBuf> = match fs::read_dir(&log_dir) {
        Ok(rd) => rd.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.extension().and_then(|s| s.to_str()) == Some("ndjson")).collect(),
        Err(_) => Vec::new(),
    };
    files.sort();

    // Group valid segments by origin_node.
    let mut by_node: BTreeMap<String, Vec<(SegInfo, Vec<Value>)>> = BTreeMap::new();
    for path in files {
        let Some((header, ops)) = read_valid_segment(&path) else { continue };
        let segment_id = header.get("segment_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let origin_node = header.get("origin_node").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if segment_id.is_empty() || origin_node.is_empty() {
            continue;
        }
        by_node.entry(origin_node).or_default().push((
            SegInfo { path, segment_id, origin_node: String::new() },
            ops,
        ));
    }

    let mut out = CompactStats { compacted_nodes: Vec::new(), removed_files: 0, created_files: 0 };
    for (origin_node, group) in by_node {
        if group.len() < min_segments.max(2) {
            continue;
        }
        // Collect ops, dedupe by op_id (first occurrence wins), sort by
        // (hlc, node_id, op_id).
        let mut by_op_id: HashMap<String, Value> = HashMap::new();
        let mut order: Vec<String> = Vec::new();
        for (_, ops) in &group {
            for op in ops {
                let op_id = op.get("op_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if op_id.is_empty() || !by_op_id.contains_key(&op_id) {
                    if !op_id.is_empty() {
                        order.push(op_id.clone());
                    }
                    let key = if op_id.is_empty() { format!("__anon-{}", order.len()) } else { op_id };
                    by_op_id.entry(key).or_insert_with(|| op.clone());
                }
            }
        }
        let mut ops: Vec<Value> = by_op_id.into_values().collect();
        ops.sort_by(|a, b| {
            let ka = (
                a.get("hlc").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                a.get("node_id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                a.get("op_id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            );
            let kb = (
                b.get("hlc").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                b.get("node_id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                b.get("op_id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            );
            ka.cmp(&kb)
        });

        let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
        let sha = sha256_hex(&body);
        let created = crate::db::now_utc();
        let segment_id = format!("CMP-{}-{}-{}", now_ts(), origin_node, rand_hex(3));
        // Chain: the compacted segment points at the previous head of this
        // node (the last source segment in the chain), or the lexically last
        // segment id when no head is recorded.
        let prev_ids: Vec<String> = {
            let heads = node::read_heads(sync_root);
            if let Some(head) = heads.get(&origin_node) {
                if group.iter().any(|(info, _)| &info.segment_id == head) {
                    vec![head.clone()]
                } else {
                    group.iter().map(|(info, _)| info.segment_id.clone()).max().into_iter().collect()
                }
            } else {
                group.iter().map(|(info, _)| info.segment_id.clone()).max().into_iter().collect()
            }
        };
        let header = json!({
            "segment_id": segment_id,
            "origin_node": origin_node.clone(),
            "created_at": created,
            "prev_segment_ids": prev_ids,
            "sha256": sha,
        });
        let filename = format!("{}.ndjson", segment_id);
        let target = log_dir.join(&filename);
        let tmp = log_dir.join(format!(".{filename}.tmp-{}", rand_hex(3)));
        {
            use std::io::Write;
            let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
            f.write_all(format!("{}\n{}", header, body).as_bytes()).map_err(|e| e.to_string())?;
            f.sync_all().map_err(|e| e.to_string())?;
        }
        fs::rename(&tmp, &target).map_err(|e| e.to_string())?;

        // Record the compacted segment before removing sources so a crash
        // never loses track of it.
        conn.execute(
            "INSERT OR REPLACE INTO applied_segments (segment_id, origin_node, sha256, op_count, applied_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![segment_id, origin_node, sha, ops.len() as i64, created],
        )
        .map_err(|e| e.to_string())?;
        // Remove the source segments for this batch.
        for (info, _) in &group {
            if fs::remove_file(&info.path).is_ok() {
                out.removed_files += 1;
            }
        }
        out.created_files += 1;
        out.compacted_nodes.push(origin_node.clone());
        // If the compacted segment is now the latest for this origin node,
        // update heads so future local writes chain from it. (For the local
        // node only; other nodes' heads are just carried over.)
        let local = node::node_id(sync_root).ok();
        if local.as_deref() == Some(origin_node.as_str()) {
            let _ = node::set_head(sync_root, &origin_node, &segment_id);
        }
    }
    Ok(out)
}
