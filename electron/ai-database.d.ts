export interface AiDatabaseColumn { key: string; label: string; type: string; field_type: string; config: Record<string, any>; }
export interface AiDatabasePlan { titleColumnLabel: string; columns: AiDatabaseColumn[]; rows: Array<Record<string, any>>; }
export declare function normalizeDatabasePlan(input?: Record<string, any>): AiDatabasePlan;
export declare function normalizeAddColumnArgs(args?: Record<string, any>): Record<string, any>;
