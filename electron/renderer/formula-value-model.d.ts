export interface FormulaRowRef { id: string; table_id: string; title: string; }
export declare function formulaRowRef(value: unknown): FormulaRowRef | null;
export declare function formulaHasRowRef(value: unknown): boolean;
export declare function formulaValueItems(value: unknown): Array<{ kind: "ref"; ref: FormulaRowRef } | { kind: "value"; value: any }>;
export declare function formulaDisplayText(value: unknown): string;
