export interface ViewOptions { density: "compact" | "normal" | "comfy"; font: "sans" | "serif" | "mono"; toc: boolean; maxWidth: number | null; rowLimit: number | null; }
export declare const DENSITIES: Array<{ value: string; label: string }>;
export declare const FONTS: Array<{ value: string; label: string }>;
export declare function normalizeViewOptions(raw: any): ViewOptions;
export declare function densityLabel(v: string): string;
export declare function fontLabel(v: string): string;
export declare function viewClasses(raw: any): string[];
export declare const MAX_WIDTH_MIN: number;
export declare function validateMaxWidth(raw: string | number | null | undefined): { ok: boolean; value: number | null; error: string | null };
export declare function containerMaxWidth(kind: string, raw: any, fullWidth?: boolean): number | null;
