import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { newState, ingestSegment, liveSet, serializeState, type State } from "../src/core/reducer.ts";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const hlc = (n: number, node: string) =>
  `2026-12-17T20:00:${String(n).padStart(2, "0")}.000Z-0001-${node}`;

const op = (id: string, n: number, node: string, rest: Record<string, unknown>) => ({
  op_id: id,
  hlc: hlc(n, node),
  node_id: node,
  ...rest,
});

function seg(id: string, node: string, ops: object[]): string {
  const body = ops.map((o) => JSON.stringify(o)).join("\n");
  return `${JSON.stringify({ segment_id: id, origin_node: node, sha256: sha256(body) })}\n${body}`;
}

function corrupt(id: string, node: string): string {
  return `${JSON.stringify({ segment_id: id, origin_node: node, sha256: "0".repeat(64) })}\n{"broken":`;
}

const schemaOps = (nOffset = 0) => [
  op("s1", 1 + nOffset, "nodeA", { entity_id: "TBL-1", entity_type: "table", op: "upsert", fields: { name: "Projects" } }),
  op("s2", 2 + nOffset, "nodeA", { entity_id: "COL-1", entity_type: "column", op: "upsert", fields: { table_id: "TBL-1", key: "title", field_type: "scalar" } }),
  op("s3", 3 + nOffset, "nodeA", { entity_id: "COL-2", entity_type: "column", op: "upsert", fields: { table_id: "TBL-1", key: "tags", field_type: "set" } }),
];

function replay(...segments: string[]): State {
  const s = newState();
  for (const raw of segments) ingestSegment(s, raw);
  return s;
}

test("commutative replay: [A,B,C] and [B,A,C] converge byte-identically", () => {
  const A = seg("seg-A", "nodeA", [
    ...schemaOps(0),
    op("a4", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", title: "Alpha", tags: ["backend", "v1"] } }),
    op("a5", 10, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "unset", fields: ["title"] }),
  ]);
  const B = seg("seg-B", "nodeB", [
    op("b1", 6, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "Alpha-Stale-Edit", tags: ["urgent"] } }),
    op("b2", 7, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "remove_element", field: "tags", element: "v1" }),
    op("b3", 5, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "del", reason: "accidental delete" }),
  ]);
  const C = corrupt("seg-C", "nodeC");

  const s1 = replay(A, B, C);
  const s2 = replay(B, A, C);
  assert.equal(serializeState(s1), serializeState(s2));

  // ROW-1 not deleted: stale del (20:00:05) loses to newer unset (20:00:10)
  assert.equal(s1.entityState.get("ROW-1|")?.deleted, 0);
  // newest title write is the unset at 20:00:10, and b1's 20:00:06 write is a live LWW candidate but loses
  assert.equal(s1.scalars.get("ROW-1||title")?.deleted, 1);
  // set: union of adds {"backend","v1"} ∪ {"urgent"} minus tombstoned "v1" (tomb 20:00:07 > add 20:00:04)
  assert.deepEqual(liveSet(s1, "ROW-1", "", "tags"), ["backend", "urgent"]);
  // corrupt segment quarantined without corrupting healthy state
  assert.equal(s1.quarantine.length, 1);
  assert.equal(s1.quarantine[0]?.segmentId, "seg-C");
  assert.equal(s1.quarantine[0]?.reason, "checksum_mismatch");
});

test("scalar LWW: a write older than the stored winner does not overwrite it", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("a1", 5, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", title: "new" } }),
    ]),
    seg("B", "nodeB", [
      op("b1", 4, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "old" } }),
    ]),
  );
  const t = s.scalars.get("ROW-1||title");
  assert.equal(t?.deleted, 0);
  assert.equal(t?.value, "new");
});

test("scalar LWW: an unset tombstone blocks a delayed older upsert from resurrecting the value", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", title: "Alpha" } }),
      op("a2", 10, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "unset", fields: ["title"] }),
    ]),
    seg("B", "nodeB", [
      op("b1", 6, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "Late" } }),
    ]),
  );
  assert.equal(s.scalars.get("ROW-1||title")?.deleted, 1);
});

test("scalar LWW: a write newer than the unset resurrects the value", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", title: "Alpha" } }),
      op("a2", 10, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "unset", fields: ["title"] }),
    ]),
    seg("B", "nodeB", [
      op("b1", 11, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "Revived" } }),
    ]),
  );
  const t = s.scalars.get("ROW-1||title");
  assert.equal(t?.deleted, 0);
  assert.equal(t?.value, "Revived");
});

test("set commutativity: out-of-order tombstone (remove older than later add) does not kill the add", () => {
  // add at 20:00:08, remove at 20:00:03 -> add wins; live set must contain "x"
  const A = seg("A", "nodeA", [
    ...schemaOps(0),
    op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", tags: ["x"] } }),
  ]);
  const B = seg("B", "nodeB", [
    op("b1", 8, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { tags: ["y"] } }),
    op("b2", 3, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "remove_element", field: "tags", element: "x" }),
  ]);
  const s1 = replay(A, B);
  const s2 = replay(B, A);
  assert.deepEqual(liveSet(s1, "ROW-1", "", "tags"), ["x", "y"]);
  assert.deepEqual(liveSet(s2, "ROW-1", "", "tags"), ["x", "y"]);
  assert.equal(serializeState(s1), serializeState(s2));
});

test("set commutativity: remove newer than add tombstones the element", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", tags: ["x"] } }),
      op("a2", 5, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { tags: ["keep"] } }),
    ]),
    seg("B", "nodeB", [
      op("b1", 9, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "remove_element", field: "tags", element: "x" }),
    ]),
  );
  assert.deepEqual(liveSet(s, "ROW-1", "", "tags"), ["keep"]);
});

test("add_element op adds to a set field", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", tags: ["x"] } }),
      op("a2", 5, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "add_element", field: "tags", element: "added" }),
    ]),
  );
  assert.deepEqual(liveSet(s, "ROW-1", "", "tags"), ["added", "x"]);
});

test("upsert with field_hlcs: per-field override is honored", () => {
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      // title at op.hlc=20:00:05; description overridden to 20:00:03
      op("a1", 5, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", field_hlcs: { description: hlc(3, "nodeA") }, fields: { table_id: "TBL-1", title: "T", description: "D" } }),
    ]),
    seg("B", "nodeB", [
      // description at 20:00:04 beats the override at 20:00:03
      op("b1", 4, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { description: "D2" } }),
    ]),
  );
  assert.equal(s.scalars.get("ROW-1||title")?.value, "T");
  assert.equal(s.scalars.get("ROW-1||description")?.value, "D2");
});

test("column resolution is per (table_id, key): same key differs across tables", () => {
  // TBL-1.tags is a set; TBL-2.tags is scalar. A row in TBL-2 must not treat tags as a set.
  const s = replay(
    seg("A", "nodeA", [
      ...schemaOps(0),
      op("s4", 4, "nodeA", { entity_id: "TBL-2", entity_type: "table", op: "upsert", fields: { name: "Other" } }),
      op("s5", 5, "nodeA", { entity_id: "COL-3", entity_type: "column", op: "upsert", fields: { table_id: "TBL-2", key: "tags", field_type: "scalar" } }),
      op("a1", 6, "nodeA", { entity_id: "ROW-2", entity_type: "row", op: "upsert", fields: { table_id: "TBL-2", tags: "single-string" } }),
      op("a2", 7, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", tags: ["s1"] } }),
    ]),
  );
  // ROW-2.tags is scalar
  assert.equal(s.scalars.get("ROW-2||tags")?.value, "single-string");
  // ROW-1.tags is set
  assert.deepEqual(liveSet(s, "ROW-1", "", "tags"), ["s1"]);
});

test("del competes with later upserts on HLC: newer upsert revives a deleted entity", () => {
  const A = seg("A", "nodeA", [
    ...schemaOps(0),
    op("a1", 4, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-1", title: "A" } }),
    op("a2", 10, "nodeA", { entity_id: "ROW-1", entity_type: "row", op: "del" }),
  ]);
  const B = seg("B", "nodeB", [
    op("b1", 11, "nodeB", { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "Revived" } }),
  ]);
  const s1 = replay(A, B);
  const s2 = replay(B, A);
  assert.equal(s1.entityState.get("ROW-1|")?.deleted, 0);
  assert.equal(s2.entityState.get("ROW-1|")?.deleted, 0);
  assert.equal(serializeState(s1), serializeState(s2));
});

test("column redefinition across nodes is LWW (commutative)", () => {
  const A = seg("A", "nodeA", [
    op("a1", 4, "nodeA", { entity_id: "COL-2", entity_type: "column", op: "upsert", fields: { table_id: "TBL-1", key: "tags", field_type: "set" } }),
  ]);
  const B = seg("B", "nodeB", [
    op("b1", 6, "nodeB", { entity_id: "COL-2", entity_type: "column", op: "upsert", fields: { table_id: "TBL-1", key: "tags", field_type: "ordered_list" } }),
  ]);
  const s1 = replay(A, B);
  const s2 = replay(B, A);
  assert.equal(serializeState(s1), serializeState(s2));
  assert.equal(s1.columnTypes.get("TBL-1|tags")?.field_type, "ordered_list");
});

test("quarantine is order-independent in serialized state", () => {
  const A = seg("A", "nodeA", schemaOps(0));
  const C = corrupt("seg-C", "nodeC");
  const s1 = replay(A, C);
  const s2 = replay(C, A);
  assert.equal(serializeState(s1), serializeState(s2));
});
