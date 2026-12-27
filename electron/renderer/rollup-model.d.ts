export interface RollupConfig { relation: string; direction: "forward" | "inbound" | null; target_field: string | null; aggregate: "list" | "count" | "sum" | "min" | "max" | "avg"; display: "inline" | "lines"; }
export interface RollupSource { key: string; label: string; direction: "forward" | "inbound"; targetTable: string | null; tableId: string; tableName?: string; }
export declare function rollupConfig(def: any): RollupConfig | null;
export declare function rollupSources(tableId: string, tables: any[]): RollupSource[];
export declare function rollupFieldOptions(source: RollupSource | null, tables: any[]): Array<{ key: string; label: string; field_type: string }>;
export declare function rollupNumberFormat(def: any): Record<string, any> | null;
export declare function formatRollupValue(value: unknown, config: { display?: string; aggregate?: string } | null): { text: string; lines: string[] };
