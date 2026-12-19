// SPEC-UNIMPLEMENTED — normative contract; not yet consulted by the reducer.
// The reducer currently uses structural/loose types so the conformance tests
// exercise behavior independently of this contract.

export type EntityId = string;
export type OverlayName = string;
export type NodeId = string;
export type HlcTimestamp = string;
export type FractionalIndex = string;

export type FieldKind = "scalar" | "set" | "ordered_list" | "edge_ref";

export type EntityType = "table" | "column" | "view" | "row" | "edge" | "attachment";

export type ScalarValue = string | number | boolean | null;

export interface OrderedListEntry {
  item_id: string;
  pos: FractionalIndex;
  hlc: HlcTimestamp;
  node_id: NodeId;
}

export interface SetMutationPayload {
  values?: string[];
  removals?: Array<{ value: string; hlc: HlcTimestamp; node_id: NodeId }>;
}

export type FieldPatchMap = Record<
  string,
  ScalarValue | SetMutationPayload | OrderedListEntry[] | EntityId | EntityId[]
>;

interface BaseOp {
  op_id: string;
  hlc: HlcTimestamp;
  node_id: NodeId;
  entity_id: EntityId;
  entity_type: EntityType;
  overlay?: OverlayName | null;
}

export interface UpsertOp extends BaseOp {
  op: "upsert";
  field_hlcs?: Record<string, HlcTimestamp>;
  fields: FieldPatchMap;
}

export interface UnsetOp extends BaseOp {
  op: "unset";
  fields: string[];
}

export interface AddElementOp extends BaseOp {
  op: "add_element";
  field: string;
  element: string;
  pos?: FractionalIndex;
}

export interface RemoveElementOp extends BaseOp {
  op: "remove_element";
  field: string;
  element: string;
}

export interface DeleteEntityOp extends BaseOp {
  op: "del";
  reason?: string;
}

export type LogOp = UpsertOp | UnsetOp | AddElementOp | RemoveElementOp | DeleteEntityOp;

export interface SegmentHeader {
  segment_id: string;
  origin_node: NodeId;
  created_at: string;
  prev_segment_ids?: string[];
  sha256: string;
}
