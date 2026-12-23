export interface TableColumn { key: string; width?: number; type?: "select" | "multi_select" | "date" | "number" | "url" | "email"; options?: string[]; decimals?: number; sort?: "asc" | "desc"; }
export interface TableRow { id: string; height?: number; }
export interface TableMerge { row: number; col: number; rowspan: number; colspan: number; }
export interface TableModel { columns: TableColumn[]; rows: TableRow[]; headerRow: boolean; headerCol: boolean; cells: Record<string, string>; merges: TableMerge[]; full_width: boolean; customOrder?: string[]; }
export declare const TABLE_COLUMN_TYPES: readonly string[];
export declare function parseColumnOptions(text: string): string[];
export declare function setColumnType(model: TableModel, colIndex: number, type: string, config?: { options?: string[]; decimals?: number }): TableModel;
export declare function setColumnSort(model: TableModel, colIndex: number, dir: "asc" | "desc" | null): TableModel;
export declare function createTable(rows?: number, cols?: number): TableModel;
export declare function parseTable(text: string): TableModel;
export declare function serializeTable(model: TableModel): string;
export declare function rowIds(model: TableModel): string[];
export declare function colKeys(model: TableModel): string[];
export declare function cellText(model: TableModel, rowId: string, colKey: string): string;
export declare function setCellText(model: TableModel, rowId: string, colKey: string, text: string): TableModel;
export declare function toggleHeaderRow(model: TableModel): TableModel;
export declare function toggleHeaderCol(model: TableModel): TableModel;
export declare function setColWidth(model: TableModel, colIndex: number, width: number | null | undefined): TableModel;
export declare function setRowHeight(model: TableModel, rowIndex: number, height: number | null | undefined): TableModel;
export declare function insertRow(model: TableModel, at: number): TableModel;
export declare function deleteRow(model: TableModel, at: number): TableModel;
export declare function insertCol(model: TableModel, at: number): TableModel;
export declare function deleteCol(model: TableModel, at: number): TableModel;
export declare function cellCoverage(model: TableModel): { byTop: Map<string, { rowspan: number; colspan: number }>; covered: Set<string> };
export declare function isMerged(model: TableModel, row: number, col: number): boolean;
export declare function mergeCells(model: TableModel, r0: number, c0: number, r1: number, c1: number): TableModel;
export declare function splitCell(model: TableModel, row: number, col: number): TableModel;
export declare const TABLE_MAX_ROWS: number;
export declare const TABLE_MAX_COLS: number;
export declare function clampTableSize(rows: number, cols: number): { rows: number; cols: number };
export declare function duplicateCol(model: TableModel, at: number): TableModel;
export declare function duplicateRow(model: TableModel, at: number): TableModel;
export declare function clearCol(model: TableModel, at: number): TableModel;
export declare function clearRow(model: TableModel, at: number): TableModel;
export declare function moveCell(model: TableModel, r: number, c: number, dir: "up" | "down" | "left" | "right"): { r: number; c: number } | "next-block" | "prev-block" | null;
export declare function nearAddButton(point: { x: number; y: number }, rowRect: { left: number; right: number; top: number; bottom: number } | null | undefined, colRect: { left: number; right: number; top: number; bottom: number } | null | undefined, pad?: number): "row" | "col" | null;
