// Shared shapes for the core NDJSON protocol and renderer-facing data.
// These are the type contracts the renderer/tests can rely on while the JS
// implementation is progressively checked with `tsc --checkJs`.

export type RowId = string;
export type PageId = string;
export type ColumnKey = string;
export type ColumnLabel = string;

export interface CoreSuccess<T = unknown> {
  id?: number | null;
  ok: true;
  result: T;
}

export interface CoreFailure {
  id?: number | null;
  ok: false;
  error: string;
}

export type CoreResponse<T = unknown> = CoreSuccess<T> | CoreFailure;

export interface ColumnDef {
  id?: string;
  key: ColumnKey;
  label?: ColumnLabel;
  field_type?: string;
  config?: Record<string, any> | null;
  read_only?: boolean;
  inherited?: boolean;
  sort_order?: number | null;
}

/** Fixed row metadata keys emitted alongside label-keyed user cells. */
export interface RowMeta {
  id: RowId;
  page: PageId | null;
  page_icon?: string | null;
  page_icon_image?: string | null;
  page_icon_color?: string | null;
  page_cover?: string | null;
  private?: boolean;
  private_local?: boolean;
}

/** A `table` response row: metadata under reserved keys, user cells under labels. */
export interface TableRow extends RowMeta {
  [label: string]: unknown;
}

export interface RowValueDef {
  key?: ColumnKey | null;
  label?: ColumnLabel | null;
}

export interface TableResponse {
  id: string;
  name?: string | null;
  columns: ColumnLabel[];
  column_defs: ColumnDef[];
  rows: TableRow[];
  total?: number;
  loaded?: number;
  has_more?: boolean;
  private?: boolean;
  private_local?: boolean;
  locked?: boolean;
  view?: Record<string, unknown> | null;
  views?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface PageResponse {
  id: PageId;
  title?: string | null;
  body?: string;
  blocks?: Array<Record<string, unknown>>;
  properties?: Record<string, unknown>;
  row_properties?: Array<Record<string, unknown>>;
  row?: { table_id: string; row_id: RowId } | null;
  locked?: boolean;
  private?: boolean;
  private_local?: boolean;
  content_hash?: string;
  [key: string]: unknown;
}

export interface WorkspaceInfo {
  root?: string;
  name?: string;
  readonly?: boolean;
  version?: string;
  schemaVersion?: number;
  allowMcp?: boolean;
  allowMcpWrites?: boolean;
  allowWeb?: boolean;
  allowWebWrites?: boolean;
  appVersion?: string;
  [key: string]: unknown;
}
