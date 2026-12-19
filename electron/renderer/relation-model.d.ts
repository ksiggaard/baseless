export interface RelationConfig { target_table: string | null; cardinality: "one" | "many"; paired_column: string | null; }
export declare function relationConfig(def: any): RelationConfig | null;
export declare function relationTargets<T = any>(candidates: T[], config: RelationConfig | null): T[];
export declare function relationSetValue(currentIds: string[], nextIds: string[], cardinality: "one" | "many"): string[];
