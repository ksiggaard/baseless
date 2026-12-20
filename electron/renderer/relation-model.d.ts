export interface RelationConfig { target_table: string | null; cardinality: "one" | "many"; paired_column: string | null; display_properties?: string[]; filter?: any | null; }
export interface RelationExtra { key: string; label: string; text: string; }
export declare function relationDisplayValue(value: unknown): string;
export declare function relationExtras(defs: any[], rows: any[], displayProperties: string[] | undefined, ids?: string[] | null): Record<string, RelationExtra[]>;
export declare function relationConfig(def: any): RelationConfig | null;
export declare function relationTargets<T = any>(candidates: T[], config: RelationConfig | null): T[];
export declare function relationSetValue(currentIds: string[], nextIds: string[], cardinality: "one" | "many"): string[];
