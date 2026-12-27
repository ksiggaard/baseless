export declare const SUMMARY_AGGREGATIONS: Array<{ id: string; label: string }>;
export declare function isSummaryLang(lang: unknown): boolean;
export declare function defaultSummaryConfig(patch?: Record<string, any>): any;
export declare function normalizeSummaryConfig(raw: unknown): any;
export declare function parseSummaryConfig(text: unknown): { ok: boolean; config?: any; error?: string };
export declare function serializeSummaryConfig(config: any): string;
export declare function buildSummaryData(configInput: unknown, table: any): any;
