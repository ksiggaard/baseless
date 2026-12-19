// In-memory reference reducer (pure, commutative). It mirrors the SQLite
// materialization rules and is the specification for the future ingest path.
import { createHash } from "node:crypto";

export type FieldKind = "scalar" | "set" | "ordered_list" | "edge_ref";

export type ScalarState = { value: unknown; hlc: string; node: string; deleted: number };
export type SetState = { addHlc: string; addNode: string; tombHlc: string | null; tombNode: string | null };
export type OrderedListState = { pos: string; hlc: string; node: string; deleted: number };
export type EntityState = { deleted: number; lastHlc: string; lastNode: string };
export type ColumnState = { field_type: FieldKind; hlc: string; node: string };
export type QuarantineEntry = { segmentId: string; reason: string };

export type State = {
  entityState: Map<string, EntityState>;
  columnTypes: Map<string, ColumnState>;
  scalars: Map<string, ScalarState>;
  sets: Map<string, SetState>;
  lists: Map<string, OrderedListState>;
  quarantine: QuarantineEntry[];
};

export function newState(): State {
  return {
    entityState: new Map(),
    columnTypes: new Map(),
    scalars: new Map(),
    sets: new Map(),
    lists: new Map(),
    quarantine: [],
  };
}

/** True when (h1,n1) strictly beats (h2,n2) under (HLC, node) lexicographic comparison. */
function gt(h1: string, n1: string, h2: string, n2: string): boolean {
  return h1 !== h2 ? h1 > h2 : n1 > n2;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Resolve a field's declared kind for a row's table, defaulting by value shape. */
function fieldKind(state: State, tableId: string | undefined, key: string, value: unknown): FieldKind {
  if (tableId !== undefined) {
    const col = state.columnTypes.get(`${tableId}|${key}`);
    if (col) return col.field_type;
  }
  return Array.isArray(value) ? "set" : "scalar";
}

/** Parse one NDJSON segment, verify its checksum, quarantine on failure, then apply ops. */
export function ingestSegment(state: State, raw: string): void {
  let header: { segment_id?: string; sha256?: string } | undefined;
  try {
    const lines = raw.split("\n").filter((l) => l.trim() !== "");
    if (lines.length === 0) throw new Error("empty segment");
    const parsed: { segment_id?: string; sha256?: string } = JSON.parse(lines[0]!);
    header = parsed;
    const body = lines.slice(1).join("\n");
    if (sha256(body) !== parsed.sha256) {
      state.quarantine.push({ segmentId: parsed.segment_id ?? "<unknown>", reason: "checksum_mismatch" });
      return;
    }
    for (const line of lines.slice(1)) {
      applyOp(state, JSON.parse(line));
    }
  } catch (err) {
    const reason = err instanceof Error ? `parse_or_apply_error:${err.message}` : "parse_or_apply_error";
    state.quarantine.push({ segmentId: header?.segment_id ?? "<unknown>", reason });
  }
}

function applyOp(state: State, op: any): void {
  const overlay: string = op.overlay ?? "";
  const eKey = `${op.entity_id}|${overlay}`;
  const curE = state.entityState.get(eKey) ?? { deleted: 0, lastHlc: "", lastNode: "" };

  if (op.op === "del") {
    if (gt(op.hlc, op.node_id, curE.lastHlc, curE.lastNode)) {
      state.entityState.set(eKey, { deleted: 1, lastHlc: op.hlc, lastNode: op.node_id });
    }
    return;
  }

  if (gt(op.hlc, op.node_id, curE.lastHlc, curE.lastNode)) {
    state.entityState.set(eKey, { deleted: 0, lastHlc: op.hlc, lastNode: op.node_id });
  }

  if (op.entity_type === "column" && op.op === "upsert") {
    const cKey = `${op.fields.table_id}|${op.fields.key}`;
    const prev = state.columnTypes.get(cKey);
    if (!prev || gt(op.hlc, op.node_id, prev.hlc, prev.node)) {
      state.columnTypes.set(cKey, { field_type: op.fields.field_type, hlc: op.hlc, node: op.node_id });
    }
    return;
  }

  if (op.op === "upsert") {
    const tableId = op.fields.table_id ?? undefined;
    for (const [k, v] of Object.entries(op.fields)) {
      const fHlc: string = op.field_hlcs?.[k] ?? op.hlc;
      const kind = fieldKind(state, tableId, k, v);
      if (kind === "scalar") {
        const sKey = `${eKey}|${k}`;
        const prev = state.scalars.get(sKey) ?? { value: null, hlc: "", node: "", deleted: 0 };
        if (gt(fHlc, op.node_id, prev.hlc, prev.node)) {
          state.scalars.set(sKey, { value: v, hlc: fHlc, node: op.node_id, deleted: 0 });
        }
      } else if (kind === "set") {
        for (const item of v as string[]) {
          const mKey = `${eKey}|${k}|${item}`;
          const prev = state.sets.get(mKey) ?? { addHlc: "", addNode: "", tombHlc: null, tombNode: null };
          if (gt(fHlc, op.node_id, prev.addHlc, prev.addNode)) {
            state.sets.set(mKey, { ...prev, addHlc: fHlc, addNode: op.node_id });
          }
        }
      }
    }
    return;
  }

  if (op.op === "unset") {
    for (const k of op.fields as string[]) {
      const sKey = `${eKey}|${k}`;
      const prev = state.scalars.get(sKey) ?? { value: null, hlc: "", node: "", deleted: 0 };
      if (gt(op.hlc, op.node_id, prev.hlc, prev.node)) {
        state.scalars.set(sKey, { value: null, hlc: op.hlc, node: op.node_id, deleted: 1 });
      }
    }
    return;
  }

  if (op.op === "add_element") {
    const mKey = `${eKey}|${op.field}|${op.element}`;
    const prev = state.sets.get(mKey) ?? { addHlc: "", addNode: "", tombHlc: null, tombNode: null };
    if (gt(op.hlc, op.node_id, prev.addHlc, prev.addNode)) {
      state.sets.set(mKey, { ...prev, addHlc: op.hlc, addNode: op.node_id });
    }
    return;
  }

  if (op.op === "remove_element") {
    const mKey = `${eKey}|${op.field}|${op.element}`;
    const prev = state.sets.get(mKey) ?? { addHlc: "", addNode: "", tombHlc: null, tombNode: null };
    if (!prev.tombHlc || gt(op.hlc, op.node_id, prev.tombHlc, prev.tombNode ?? "")) {
      state.sets.set(mKey, { ...prev, tombHlc: op.hlc, tombNode: op.node_id });
    }
  }
}

/** Live set members: an element is live iff its add beats its tombstone. */
export function liveSet(state: State, entityId: string, overlay: string, field: string): string[] {
  const prefix = `${entityId}|${overlay}|${field}|`;
  const out: string[] = [];
  for (const [key, s] of state.sets) {
    if (!key.startsWith(prefix)) continue;
    const live = s.tombHlc === null || gt(s.addHlc, s.addNode, s.tombHlc, s.tombNode ?? "");
    if (live) out.push(key.slice(prefix.length));
  }
  return out.sort();
}

/** Canonical, order-independent serialization for byte-equality assertions. */
export function serializeState(state: State): string {
  const sorted = <T>(m: Map<string, T>) =>
    Object.fromEntries([...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return JSON.stringify({
    entityState: sorted(state.entityState),
    columnTypes: sorted(state.columnTypes),
    scalars: sorted(state.scalars),
    sets: sorted(state.sets),
    quarantine: [...state.quarantine].sort((a, b) => (a.segmentId < b.segmentId ? -1 : 1)),
  });
}
