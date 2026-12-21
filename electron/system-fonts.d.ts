export interface InstalledFont { id: string; label: string; stack: string; }
export interface InstalledFontGroups { mono: InstalledFont[]; serif: InstalledFont[]; sans: InstalledFont[]; }
export declare function parseFcList(output: string): Array<{ family: string; spacing: number }>;
export declare function classifyFamily(family: string, spacing?: number): "mono" | "serif" | "sans";
export declare function systemFontsFromFcList(output: string): InstalledFontGroups;
export declare function listSystemFonts(): Promise<{ source: string; groups: InstalledFontGroups } | null>;
