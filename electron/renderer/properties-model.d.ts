export interface PropertyType { id: string; label: string; icon: string; disabled?: boolean; }
export interface PropertyEntry { name: string; type: string; value: unknown; icon: string; label: string; show: "always" | "empty" | "hidden"; }
export declare const PROPERTY_TYPES: PropertyType[];
export declare const TYPE_BY_ID: Record<string, PropertyType>;
export declare function isPropertyType(id: string): boolean;
export declare function inferType(value: unknown): string;
export declare function normalizeTypes(raw: any): Record<string, string>;
export declare function normalizeMeta(raw: any): Record<string, { show?: string; long?: string }>;
export declare const TYPE_DEFAULTS: Record<string, unknown>;
export declare function isEmptyValue(type: string, value: unknown): boolean;
export declare function propertyEntries(props: any, types: any, meta: any, locked?: string[]): PropertyEntry[];
export declare function visibleEntries(entries: PropertyEntry[]): PropertyEntry[];
export declare function coerceValue(fromType: string, toType: string, value: unknown): unknown;
export declare function parsePropertyValue(type: string, raw: string): { ok: boolean; value: unknown; error: string | null };
export declare function propertyDraft(type: string, value: unknown): string;
export declare function optionsFor(props: any, types: any, name: string, type?: string, includeOwn?: boolean): string[];
export declare function statusColor(label: string): number;
export declare function longShapeOf(meta: any, name: string): string;
export declare function rowPropertyEntries(rowProperties: any): Array<PropertyEntry & { fieldType: string; columnId: string | null; config: Record<string, any> | null }>;
export declare function columnSpecFor(propType: string): { field_type: string; config?: Record<string, string> };
export declare function propTypeForColumn(def: any): string;
export declare function columnKeyFor(name: string, existingKeys?: string[]): string;
export declare const OPTION_COLORS: string[];
export declare function optionColorMap(options: any): Record<string, string | null>;
export declare function optionNames(options: any): string[];
export declare function unlistedOptionValues(rows: any[], label: string, options: any): string[];
export declare function columnIcon(def: any): string;
