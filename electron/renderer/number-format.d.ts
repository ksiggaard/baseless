export interface Regional { decimal: "." | ","; thousands: string; date_format: "iso" | "euro" | "us" | "friendly"; week_start: 0 | 1; time24: boolean; }
export interface NumberRule { op: string; value: number; color: string; }
export interface NumberFormat { decimals: number | null; thousands: boolean; style: "plain" | "percent" | "bar" | "donut"; prefix: string; suffix: string; max: number | null; rules: NumberRule[]; }
export declare const NUMBER_STYLES: Array<{ id: string; label: string }>;
export declare const NUMBER_RULE_OPS: Array<{ id: string; label: string }>;
export declare const NUMBER_RULE_COLORS: string[];
export declare function numberFraction(value: unknown, format: any): number;
export declare function numberRuleColor(value: unknown, format: any): string | null;
export declare const DEFAULT_REGIONAL: Regional;
export declare const DECIMAL_SEPARATORS: string[];
export declare const THOUSANDS_SEPARATORS: string[];
export declare const REGIONAL_DATE_FORMATS: Array<{ id: string; label: string }>;
export declare function normalizeRegional(raw: any): Regional;
export declare function normalizeNumberFormat(raw: any): NumberFormat;
export interface NumberParts { prefix: string; value: string; suffix: string; text: string; }
export declare function numberParts(value: unknown, format: any, regional: any): NumberParts;
export declare function formatNumber(value: unknown, format: any, regional: any): string;
export declare function formatDateRegional(value: unknown, regional: any): string;
