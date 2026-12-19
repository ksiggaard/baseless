//! In-memory reference reducer (pure, commutative). Mirrors the SQLite
//! materialization rules and is the specification for the ingest path.
//! The TypeScript reducer in `src/core/reducer.ts` is the conformance oracle:
//! both must produce identical serialized state for the same segment fixtures.

use sha2::{Digest, Sha256};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

#[derive(Debug, Default, Clone)]
pub struct EntityState {
    pub deleted: i64,
    pub last_hlc: String,
    pub last_node: String,
}

#[derive(Debug, Default, Clone)]
pub struct ColumnState {
    pub field_type: String,
    pub hlc: String,
    pub node: String,
}

#[derive(Debug, Default, Clone)]
pub struct ScalarState {
    pub value: Value,
    pub hlc: String,
    pub node: String,
    pub deleted: i64,
}

#[derive(Debug, Default, Clone)]
pub struct SetState {
    pub add_hlc: String,
    pub add_node: String,
    pub tomb_hlc: Option<String>,
    pub tomb_node: Option<String>,
}

#[derive(Debug, Default, Clone)]
pub struct QuarantineEntry {
    pub segment_id: String,
    pub reason: String,
}

#[derive(Debug, Default)]
pub struct State {
    pub entity_state: BTreeMap<String, EntityState>,
    pub column_types: BTreeMap<String, ColumnState>,
    pub scalars: BTreeMap<String, ScalarState>,
    pub sets: BTreeMap<String, SetState>,
    pub quarantine: Vec<QuarantineEntry>,
}

impl State {
    pub fn new() -> Self {
        Self::default()
    }
}

fn gt(h1: &str, n1: &str, h2: &str, n2: &str) -> bool {
    if h1 != h2 {
        h1 > h2
    } else {
        n1 > n2
    }
}

fn sha256_hex(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn field_kind<'a>(state: &'a State, table_id: Option<&str>, key: &str, value: &Value) -> &'a str {
    if let Some(tid) = table_id {
        let ckey = format!("{tid}|{key}");
        if let Some(col) = state.column_types.get(&ckey) {
            return if col.field_type.is_empty() { "scalar" } else { &col.field_type };
        }
    }
    if value.is_array() { "set" } else { "scalar" }
}

/// Parse one NDJSON segment, verify its checksum, quarantine on failure, then apply ops.
pub fn ingest_segment(state: &mut State, raw: &str) {
    let lines: Vec<&str> = raw.lines().filter(|l| !l.trim().is_empty()).collect();
    if lines.is_empty() {
        state.quarantine.push(QuarantineEntry {
            segment_id: "<unknown>".into(),
            reason: "parse_or_apply_error:empty segment".into(),
        });
        return;
    }
    let header: Value = match serde_json::from_str(lines[0]) {
        Ok(v) => v,
        Err(e) => {
            state.quarantine.push(QuarantineEntry {
                segment_id: "<unknown>".into(),
                reason: format!("parse_or_apply_error:{e}"),
            });
            return;
        }
    };
    let segment_id = header
        .get("segment_id")
        .and_then(Value::as_str)
        .unwrap_or("<unknown>")
        .to_string();
    let body = lines[1..].join("\n");
    let expected = header.get("sha256").and_then(Value::as_str).unwrap_or("");
    if sha256_hex(&body) != expected {
        state.quarantine.push(QuarantineEntry {
            segment_id,
            reason: "checksum_mismatch".into(),
        });
        return;
    }
    for line in &lines[1..] {
        match serde_json::from_str::<Value>(line) {
            Ok(op) => apply_op(state, &op),
            Err(e) => {
                state.quarantine.push(QuarantineEntry {
                    segment_id: segment_id.clone(),
                    reason: format!("parse_or_apply_error:{e}"),
                });
                return;
            }
        }
    }
}

fn apply_op(state: &mut State, op: &Value) {
    let overlay = op.get("overlay").and_then(Value::as_str).unwrap_or("");
    let entity_id = op.get("entity_id").and_then(Value::as_str).unwrap_or("");
    let entity_type = op.get("entity_type").and_then(Value::as_str).unwrap_or("");
    let op_kind = op.get("op").and_then(Value::as_str).unwrap_or("");
    let hlc = op.get("hlc").and_then(Value::as_str).unwrap_or("");
    let node = op.get("node_id").and_then(Value::as_str).unwrap_or("");
    let e_key = format!("{entity_id}|{overlay}");

    let cur_e = state.entity_state.get(&e_key).cloned().unwrap_or_default();
    if op_kind == "del" {
        if gt(hlc, node, &cur_e.last_hlc, &cur_e.last_node) {
            state.entity_state.insert(
                e_key,
                EntityState { deleted: 1, last_hlc: hlc.into(), last_node: node.into() },
            );
        }
        return;
    }

    if gt(hlc, node, &cur_e.last_hlc, &cur_e.last_node) {
        state.entity_state.insert(
            e_key.clone(),
            EntityState { deleted: 0, last_hlc: hlc.into(), last_node: node.into() },
        );
    }

    if entity_type == "column" && op_kind == "upsert" {
        if let Some(fields) = op.get("fields").and_then(Value::as_object) {
            let table_id = fields.get("table_id").and_then(Value::as_str).unwrap_or("");
            let key = fields.get("key").and_then(Value::as_str).unwrap_or("");
            let field_type = fields.get("field_type").and_then(Value::as_str).unwrap_or("scalar");
            let c_key = format!("{table_id}|{key}");
            let prev = state.column_types.get(&c_key);
            let wins = match prev {
                None => true,
                Some(p) => gt(hlc, node, &p.hlc, &p.node),
            };
            if wins {
                state.column_types.insert(
                    c_key,
                    ColumnState { field_type: field_type.into(), hlc: hlc.into(), node: node.into() },
                );
            }
        }
        return;
    }

    match op_kind {
        "upsert" => {
            let Some(fields) = op.get("fields").and_then(Value::as_object) else { return };
            let table_id = fields.get("table_id").and_then(Value::as_str);
            let field_hlcs = op.get("field_hlcs").and_then(Value::as_object);
            for (k, v) in fields {
                let f_hlc = field_hlcs
                    .and_then(|m| m.get(k))
                    .and_then(Value::as_str)
                    .unwrap_or(hlc);
                let kind = field_kind(state, table_id, k, v);
                match kind {
                    "scalar" => {
                        let s_key = format!("{e_key}|{k}");
                        let prev = state.scalars.get(&s_key).cloned().unwrap_or_default();
                        if gt(f_hlc, node, &prev.hlc, &prev.node) {
                            state.scalars.insert(
                                s_key,
                                ScalarState {
                                    value: v.clone(),
                                    hlc: f_hlc.into(),
                                    node: node.into(),
                                    deleted: 0,
                                },
                            );
                        }
                    }
                    "set" => {
                        let items = v.as_array().map(|a| a.as_slice()).unwrap_or(&[]);
                        for item in items {
                            let Some(item_str) = item.as_str() else { continue };
                            let m_key = format!("{e_key}|{k}|{item_str}");
                            let mut prev = state.sets.get(&m_key).cloned().unwrap_or_default();
                            if gt(f_hlc, node, &prev.add_hlc, &prev.add_node) {
                                prev.add_hlc = f_hlc.into();
                                prev.add_node = node.into();
                                state.sets.insert(m_key, prev);
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
        "unset" => {
            let Some(fields) = op.get("fields").and_then(Value::as_array) else { return };
            for k in fields.iter().filter_map(Value::as_str) {
                let s_key = format!("{e_key}|{k}");
                let prev = state.scalars.get(&s_key).cloned().unwrap_or_default();
                if gt(hlc, node, &prev.hlc, &prev.node) {
                    state.scalars.insert(
                        s_key,
                        ScalarState {
                            value: Value::Null,
                            hlc: hlc.into(),
                            node: node.into(),
                            deleted: 1,
                        },
                    );
                }
            }
        }
        "add_element" => {
            let Some(field) = op.get("field").and_then(Value::as_str) else { return };
            let Some(element) = op.get("element").and_then(Value::as_str) else { return };
            let m_key = format!("{e_key}|{field}|{element}");
            let mut prev = state.sets.get(&m_key).cloned().unwrap_or_default();
            if gt(hlc, node, &prev.add_hlc, &prev.add_node) {
                prev.add_hlc = hlc.into();
                prev.add_node = node.into();
                state.sets.insert(m_key, prev);
            }
        }
        "remove_element" => {
            let Some(field) = op.get("field").and_then(Value::as_str) else { return };
            let Some(element) = op.get("element").and_then(Value::as_str) else { return };
            let m_key = format!("{e_key}|{field}|{element}");
            let mut prev = state.sets.get(&m_key).cloned().unwrap_or_default();
            let wins = match &prev.tomb_hlc {
                None => true,
                Some(th) => gt(hlc, node, th, prev.tomb_node.as_deref().unwrap_or("")),
            };
            if wins {
                prev.tomb_hlc = Some(hlc.into());
                prev.tomb_node = Some(node.into());
                state.sets.insert(m_key, prev);
            }
        }
        _ => {}
    }
}

/// Live set members: an element is live iff its add beats its tombstone.
pub fn live_set(state: &State, entity_id: &str, overlay: &str, field: &str) -> Vec<String> {
    let prefix = format!("{entity_id}|{overlay}|{field}|");
    let mut out: Vec<String> = Vec::new();
    for (key, s) in &state.sets {
        if !key.starts_with(&prefix) {
            continue;
        }
        let live = match &s.tomb_hlc {
            None => true,
            Some(th) => gt(&s.add_hlc, &s.add_node, th, s.tomb_node.as_deref().unwrap_or("")),
        };
        if live {
            out.push(key[prefix.len()..].to_string());
        }
    }
    out.sort();
    out
}

fn opt_str(o: &Option<String>) -> Value {
    match o {
        Some(s) => Value::String(s.clone()),
        None => Value::Null,
    }
}

/// Canonical, order-independent serialization for byte-equality assertions.
/// Must produce the same string as TS `serializeState`.
pub fn serialize_state(state: &State) -> String {
    let mut entity_state = Map::new();
    for (k, v) in &state.entity_state {
        entity_state.insert(
            k.clone(),
            json!({ "deleted": v.deleted, "lastHlc": v.last_hlc, "lastNode": v.last_node }),
        );
    }
    let mut column_types = Map::new();
    for (k, v) in &state.column_types {
        column_types.insert(
            k.clone(),
            json!({ "field_type": v.field_type, "hlc": v.hlc, "node": v.node }),
        );
    }
    let mut scalars = Map::new();
    for (k, v) in &state.scalars {
        scalars.insert(
            k.clone(),
            json!({ "value": v.value, "hlc": v.hlc, "node": v.node, "deleted": v.deleted }),
        );
    }
    let mut sets = Map::new();
    for (k, v) in &state.sets {
        sets.insert(
            k.clone(),
            json!({
                "addHlc": v.add_hlc,
                "addNode": v.add_node,
                "tombHlc": opt_str(&v.tomb_hlc),
                "tombNode": opt_str(&v.tomb_node),
            }),
        );
    }
    let mut quarantine: Vec<&QuarantineEntry> = state.quarantine.iter().collect();
    quarantine.sort_by(|a, b| a.segment_id.cmp(&b.segment_id));
    let q: Vec<Value> = quarantine
        .iter()
        .map(|e| json!({ "segmentId": e.segment_id, "reason": e.reason }))
        .collect();

    serde_json::to_string(&json!({
        "entityState": entity_state,
        "columnTypes": column_types,
        "scalars": scalars,
        "sets": sets,
        "quarantine": q,
    }))
    .unwrap_or_default()
}
