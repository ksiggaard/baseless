//! Rust conformance tests: mirror the TS reducer oracle (`test/reducer.test.ts`).
//! Expected values are hand-derived literals, never produced by the code under test.

use baseless_core::reducer::{ingest_segment, live_set, serialize_state, State};
use sha2::{Digest, Sha256};

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn hlc(n: u32, node: &str) -> String {
    format!("2026-12-17T20:00:{:02}.000Z-0001-{}", n, node)
}

fn op(id: &str, n: u32, node: &str, rest: serde_json::Value) -> serde_json::Value {
    let mut m = rest.as_object().cloned().unwrap_or_default();
    m.insert("op_id".into(), id.into());
    m.insert("hlc".into(), hlc(n, node).into());
    m.insert("node_id".into(), node.into());
    serde_json::Value::Object(m)
}

fn seg(id: &str, node: &str, ops: &[serde_json::Value]) -> String {
    let body = ops
        .iter()
        .map(|o| serde_json::to_string(o).unwrap())
        .collect::<Vec<_>>()
        .join("\n");
    let header = serde_json::json!({
        "segment_id": id, "origin_node": node, "sha256": sha256_hex(&body)
    });
    format!("{}\n{}", header, body)
}

fn corrupt(id: &str, node: &str) -> String {
    format!(
        "{}\n{{\"broken\":",
        serde_json::json!({ "segment_id": id, "origin_node": node, "sha256": "0".repeat(64) })
    )
}

fn schema_ops() -> Vec<serde_json::Value> {
    vec![
        op("s1", 1, "nodeA", serde_json::json!({"entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Projects"}})),
        op("s2", 2, "nodeA", serde_json::json!({"entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","field_type":"scalar"}})),
        op("s3", 3, "nodeA", serde_json::json!({"entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"set"}})),
    ]
}

fn replay(segments: &[String]) -> State {
    let mut s = State::new();
    for raw in segments {
        ingest_segment(&mut s, raw);
    }
    s
}

#[test]
fn commutative_replay_converges_byte_identically() {
    let mut a_ops = schema_ops();
    a_ops.push(op("a4", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha","tags":["backend","v1"]}})));
    a_ops.push(op("a5", 10, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"unset","fields":["title"]})));
    let a = seg("seg-A", "nodeA", &a_ops);

    let b = seg("seg-B", "nodeB", &[
        op("b1", 6, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"Alpha-Stale-Edit","tags":["urgent"]}})),
        op("b2", 7, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"remove_element","field":"tags","element":"v1"})),
        op("b3", 5, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"del","reason":"accidental delete"})),
    ]);
    let c = corrupt("seg-C", "nodeC");

    let s1 = replay(&[a.clone(), b.clone(), c.clone()]);
    let s2 = replay(&[b, a, c]);

    assert_eq!(serialize_state(&s1), serialize_state(&s2));
    assert_eq!(s1.entity_state.get("ROW-1|").map(|e| e.deleted), Some(0));
    assert_eq!(s1.scalars.get("ROW-1||title").map(|s| s.deleted), Some(1));
    assert_eq!(live_set(&s1, "ROW-1", "", "tags"), vec!["backend".to_string(), "urgent".to_string()]);
    assert_eq!(s1.quarantine.len(), 1);
    assert_eq!(s1.quarantine[0].segment_id, "seg-C");
    assert_eq!(s1.quarantine[0].reason, "checksum_mismatch");
}

#[test]
fn scalar_lww_older_write_does_not_overwrite() {
    let s = replay(&[
        seg("A", "nodeA", &[
            schema_ops()[0].clone(), schema_ops()[1].clone(), schema_ops()[2].clone(),
            op("a1", 5, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"new"}})),
        ]),
        seg("B", "nodeB", &[
            op("b1", 4, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"old"}})),
        ]),
    ]);
    let t = s.scalars.get("ROW-1||title").expect("title state");
    assert_eq!(t.deleted, 0);
    assert_eq!(t.value, serde_json::json!("new"));
}

#[test]
fn unset_tombstone_blocks_delayed_older_upsert() {
    let s = replay(&[
        seg("A", "nodeA", &[
            op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha"}})),
            op("a2", 10, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"unset","fields":["title"]})),
        ]),
        seg("B", "nodeB", &[
            op("b1", 6, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"Late"}})),
        ]),
    ]);
    assert_eq!(s.scalars.get("ROW-1||title").map(|s| s.deleted), Some(1));
}

#[test]
fn newer_write_resurrects_unset_scalar() {
    let s = replay(&[
        seg("A", "nodeA", &[
            op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha"}})),
            op("a2", 10, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"unset","fields":["title"]})),
        ]),
        seg("B", "nodeB", &[
            op("b1", 11, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"Revived"}})),
        ]),
    ]);
    let t = s.scalars.get("ROW-1||title").expect("title state");
    assert_eq!(t.deleted, 0);
    assert_eq!(t.value, serde_json::json!("Revived"));
}

#[test]
fn set_out_of_order_tombstone_does_not_kill_later_add() {
    let a = seg("A", "nodeA", &[
        op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","tags":["x"]}})),
    ]);
    let b = seg("B", "nodeB", &[
        op("b1", 8, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"tags":["y"]}})),
        op("b2", 3, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"remove_element","field":"tags","element":"x"})),
    ]);
    let s1 = replay(&[a.clone(), b.clone()]);
    let s2 = replay(&[b, a]);
    assert_eq!(live_set(&s1, "ROW-1", "", "tags"), vec!["x".to_string(), "y".to_string()]);
    assert_eq!(live_set(&s2, "ROW-1", "", "tags"), vec!["x".to_string(), "y".to_string()]);
    assert_eq!(serialize_state(&s1), serialize_state(&s2));
}

#[test]
fn set_remove_newer_than_add_tombstones() {
    let s = replay(&[seg("A", "nodeA", &[
        op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","tags":["x"]}})),
        op("a2", 5, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"tags":["keep"]}})),
    ]), seg("B", "nodeB", &[
        op("b1", 9, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"remove_element","field":"tags","element":"x"})),
    ])]);
    assert_eq!(live_set(&s, "ROW-1", "", "tags"), vec!["keep".to_string()]);
}

#[test]
fn add_element_adds_to_set() {
    let s = replay(&[seg("A", "nodeA", &[
        op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","tags":["x"]}})),
        op("a2", 5, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"add_element","field":"tags","element":"added"})),
    ])]);
    assert_eq!(live_set(&s, "ROW-1", "", "tags"), vec!["added".to_string(), "x".to_string()]);
}

#[test]
fn field_hlcs_override_is_honored() {
    let s = replay(&[
        seg("A", "nodeA", &[
            op("a1", 5, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","field_hlcs":{"description":hlc(3,"nodeA")},"fields":{"table_id":"TBL-1","title":"T","description":"D"}})),
        ]),
        seg("B", "nodeB", &[
            op("b1", 4, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"description":"D2"}})),
        ]),
    ]);
    assert_eq!(s.scalars.get("ROW-1||title").map(|s| s.value.clone()), Some(serde_json::json!("T")));
    assert_eq!(s.scalars.get("ROW-1||description").map(|s| s.value.clone()), Some(serde_json::json!("D2")));
}

#[test]
fn column_resolution_is_per_table_and_key() {
    let s = replay(&[seg("A", "nodeA", &[
        schema_ops()[0].clone(), schema_ops()[1].clone(), schema_ops()[2].clone(),
        op("s4", 4, "nodeA", serde_json::json!({"entity_id":"TBL-2","entity_type":"table","op":"upsert","fields":{"name":"Other"}})),
        op("s5", 5, "nodeA", serde_json::json!({"entity_id":"COL-3","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-2","key":"tags","field_type":"scalar"}})),
        op("a1", 6, "nodeA", serde_json::json!({"entity_id":"ROW-2","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-2","tags":"single-string"}})),
        op("a2", 7, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","tags":["s1"]}})),
    ])]);
    assert_eq!(s.scalars.get("ROW-2||tags").map(|s| s.value.clone()), Some(serde_json::json!("single-string")));
    assert_eq!(live_set(&s, "ROW-1", "", "tags"), vec!["s1".to_string()]);
}

#[test]
fn del_competes_with_newer_upsert() {
    let a = seg("A", "nodeA", &[
        op("a1", 4, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"A"}})),
        op("a2", 10, "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"del"})),
    ]);
    let b = seg("B", "nodeB", &[
        op("b1", 11, "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"Revived"}})),
    ]);
    let s1 = replay(&[a.clone(), b.clone()]);
    let s2 = replay(&[b, a]);
    assert_eq!(s1.entity_state.get("ROW-1|").map(|e| e.deleted), Some(0));
    assert_eq!(s2.entity_state.get("ROW-1|").map(|e| e.deleted), Some(0));
    assert_eq!(serialize_state(&s1), serialize_state(&s2));
}

#[test]
fn column_redefinition_is_lww() {
    let a = seg("A", "nodeA", &[
        op("a1", 4, "nodeA", serde_json::json!({"entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"set"}})),
    ]);
    let b = seg("B", "nodeB", &[
        op("b1", 6, "nodeB", serde_json::json!({"entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"ordered_list"}})),
    ]);
    let s1 = replay(&[a, b]);
    assert_eq!(s1.column_types.get("TBL-1|tags").map(|c| c.field_type.as_str()), Some("ordered_list"));
    let s2 = replay(&[seg("A", "nodeA", &[serde_json::json!({"op_id":"a1","hlc":hlc(4,"nodeA"),"node_id":"nodeA","entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"set"}})]), seg("B", "nodeB", &[serde_json::json!({"op_id":"b1","hlc":hlc(6,"nodeB"),"node_id":"nodeB","entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"ordered_list"}})])]);
    assert_eq!(serialize_state(&s1), serialize_state(&s2));
}

#[test]
fn quarantine_is_order_independent() {
    let a = seg("A", "nodeA", &schema_ops());
    let c = corrupt("seg-C", "nodeC");
    let s1 = replay(&[a.clone(), c.clone()]);
    let s2 = replay(&[c, a]);
    assert_eq!(serialize_state(&s1), serialize_state(&s2));
}
