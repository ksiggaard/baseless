export type SummaryAggregationId = "filled" | "empty" | "unique" | "sum" | "avg" | "median" | "min" | "max" | "most_common" | "checked" | "unchecked" | "percent_checked" | "earliest" | "latest" | "total_items" | "unique_items";
export interface SummaryAggregationDef { id: SummaryAggregationId; label: string; shortLabel: string; }
export interface ColumnSummaryResult { agg: SummaryAggregationId; label: string; shortLabel: string; value: unknown; rows: number; count: number | null; }
export declare const SUMMARY_AGGREGATIONS: SummaryAggregationDef[];
export declare function summaryAggregation(id: unknown): SummaryAggregationDef | null;
export declare function normalizeSummaries(raw: unknown): Record<string, SummaryAggregationId>;
export declare function summaryOptionsForColumn(def: any): SummaryAggregationDef[];
export declare function computeColumnSummary(rows: any[], def: any, aggId: unknown): ColumnSummaryResult | null;
