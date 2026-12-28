export declare const TABLE_RENDER_CHUNK: number;
export declare const TABLE_AUTOFIT_ROW_CAP: number;
export type CellEditReloadContext = {
  layout?: string;
  defKeys?: string[];
  defKey?: string;
  filterFields?: string[];
  sortFields?: string[];
  sessionSortKey?: string | null;
  groupField?: string | null;
  searchQuery?: string;
  hasComputedColumn?: boolean;
  hasRowFormatting?: boolean;
};
export declare function cellEditNeedsReload(opts?: CellEditReloadContext): boolean;
export declare function tableChunkEnd(rendered: number, total: number, chunk?: number): number;
