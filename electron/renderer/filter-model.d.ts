export interface FilterRule { field: string; op: string; value: unknown; }
export interface FilterGroup { combinator: "and" | "or"; children: Array<FilterRule | FilterGroup>; }
export type FilterNode = FilterRule | FilterGroup;
export interface FilterOp { id: string; label: string; }
export interface ColumnDef { id?: string; key: string; label?: string; field_type?: string; config?: any; }
export interface ViewDef { id: string; name: string; filter?: FilterGroup | null; visible_columns?: string[] | null; sort?: any[] | null; }
export interface TableViewState { activeViewId?: string | null; draft?: FilterGroup | null; dirty?: boolean; tempFilter?: FilterGroup | null; }
export declare const OPS: FilterOp[];
export declare const KNOWN_OPS: Set<string>;
export declare function emptyGroup(): FilterGroup;
export declare function emptyRule(): FilterRule;
export declare function opsForColumn(def: ColumnDef | null | undefined): FilterOp[];
export declare function normalizeFilter(f: any): FilterGroup;
export declare function normalizeViewLayout(layout: unknown): "table" | "list" | "board" | "calendar" | "dashboard" | "timeline";
export declare function cleanFilterDraft(group: any): FilterGroup;
export declare function filterIsEmpty(f: any): boolean;
export declare function countRules(f: any): number;
export declare function filterFields(f: any): Set<string>;
export declare function describeRule(rule: FilterRule | null | undefined, defs: ColumnDef[]): string;
export declare function describeFilter(f: any, defs: ColumnDef[]): string;
export declare function applyFilter(rows: any[], filter: any, defs: ColumnDef[], opts?: { today?: string; emptyMatchesNotEqual?: boolean } | null): any[];
export declare function applyViewColumns(rows: any[], columns: string[] | null | undefined, defs: ColumnDef[]): any[];
export declare function effectiveFilter(state: TableViewState | null | undefined, views: ViewDef[] | null | undefined): FilterGroup;
export interface NumberGroupBy { mode: "distinct" | "range"; interval?: number; }
export interface GroupBy { field: string; date: "hour" | "day" | "month" | "year" | "decade" | "century" | null; number: NumberGroupBy | null; }
export interface RowGroup { key: string | number | null; label: string; rows: any[]; }
export interface ViewSort { field: string; direction: "asc" | "desc"; }
export declare const DATE_BUCKETS: Array<{ id: string; label: string }>;
export declare function normalizeGroupBy(g: any): GroupBy | null;
export declare function describeGroupBy(g: any, defs: ColumnDef[]): string;
export declare function groupRows(rows: any[], groupBy: any, defs: ColumnDef[], sorts?: ViewSort[] | null): RowGroup[];
export declare function sortRows(rows: any[], sort: ViewSort[] | null | undefined, defs: ColumnDef[]): any[];
export interface GroupDisplay { hidden: Set<string>; hideUngrouped: boolean; order: string[]; }
export declare function groupKeyString(g: any): string;
export declare function normalizeGroupDisplay(view: any): GroupDisplay;
export declare function applyGroupDisplay(groups: any[], display: GroupDisplay | null | undefined): { groups: any[]; hiddenCount: number; total: number };
export declare function reorderGroups(order: string[], fromKey: string, toKey: string, position?: "before" | "after"): string[];
export interface ColumnLayout { keys: string[]; visibleCount: number; }
export interface ViewColumnLists { visible_columns: string[] | null; hidden_columns: string[] | null; }
export declare function isTitleColumnDef(def: ColumnDef | null | undefined): boolean;
export declare function columnLayout(defs: ColumnDef[], view: { visible_columns?: string[] | null; hidden_columns?: string[] | null } | null | undefined): ColumnLayout;
export declare function layoutDisplayKeys(layout: ColumnLayout | null | undefined): string[];
export declare function layoutHiddenKeys(layout: ColumnLayout | null | undefined): string[];
export declare function clampLayoutDivider(layout: ColumnLayout, defs: ColumnDef[]): ColumnLayout;
export declare function moveColumnInLayout(layout: ColumnLayout, defs: ColumnDef[], key: string, toIndex: number): ColumnLayout;
export declare function setLayoutDivider(layout: ColumnLayout, defs: ColumnDef[], visibleCount: number): ColumnLayout;
export declare function layoutToView(layout: ColumnLayout, defs: ColumnDef[]): ViewColumnLists;
export declare function visibleColumnKeys(defs: ColumnDef[], activeView: { visible_columns?: string[] | null; hidden_columns?: string[] | null } | null | undefined): string[];
export declare function hiddenColumnKeys(defs: ColumnDef[], activeView: { visible_columns?: string[] | null; hidden_columns?: string[] | null } | null | undefined): string[];
export declare function toggleVisibleColumn(defs: ColumnDef[], current: string[] | null | undefined, hidden: string[] | null | undefined, key: string | null, hide: boolean): ViewColumnLists;
