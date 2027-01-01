// Deterministic op-log seed segment writer for the generated dev-workspace.
// Mirrors the on-disk shape read by core/src/compact.rs: a header line with a
// sha256 of the body (ops joined by "\n", no trailing newline) followed by one
// JSON op per line. Fixed segment_id/origin/timestamps and deterministic
// entity IDs keep the workspace byte-stable across regenerations.
import { createHash } from "node:crypto";

export const SEED_NODE = "seed";
export const BASE_TIME = Date.UTC(2026, 11, 31, 12, 0, 0);

/** Build a seed segment [{segment_id, origin_node, created_at, prev_segment_ids, sha256}, ...ops]. */
export function buildSegment(segmentId, ops) {
  const lines = ops.map((op) => JSON.stringify(op));
  const body = lines.join("\n");
  const sha256 = createHash("sha256").update(body, "utf8").digest("hex");
  const header = {
    segment_id: segmentId,
    origin_node: SEED_NODE,
    created_at: new Date(BASE_TIME).toISOString().replace(".000Z", "Z"),
    prev_segment_ids: [],
    sha256,
  };
  return [JSON.stringify(header), ...lines].join("\n") + "\n";
}

/** Sequential op factory: deterministic op_id, hlc, node and base fields. */
export function createOpWriter() {
  let seq = 0;
  const started = BASE_TIME;
  return function op(entityType, entityId, op, fields, extra = {}) {
    seq += 1;
    const t = new Date(started + seq * 1000).toISOString().replace(".000Z", "Z");
    const out = {
      op_id: `dev-${String(seq).padStart(4, "0")}`,
      hlc: `${t}-${String(seq).padStart(4, "0")}-${SEED_NODE}`,
      node_id: SEED_NODE,
      entity_id: entityId,
      entity_type: entityType,
      op,
      fields,
      ...extra,
    };
    return out;
  };
}

