export interface ThemeSettings {
  general: string;
  generalRandom: "" | "all" | "light" | "dark";
  code: string;
  drawingTheme: string;
  graphTheme: string;
  highlightColor: string;
  highlightPalette: "default" | "theme" | "colorblind";
  monoFont: string;
  monoSize: number;
  serifFont: string;
  serifSize: number;
  sansFont: string;
  sansSize: number;
  contrast: number;
}
export interface SavedTheme {
  name: string;
  settings: ThemeSettings;
}
export declare const SYSTEM_THEME_ID: "system";
export declare function setSystemThemeSchemes(schemes: { general: Record<string, any>; code: Record<string, any> } | null): void;
export declare const GENERAL_SCHEMES: Array<Record<string, any> & { id: string; name: string; dark: boolean }>;
export declare const CODE_SCHEMES: Array<Record<string, any> & { id: string; name: string }>;
export declare const THEME_HIGHLIGHT_COLORS: Array<{ id: string; label: string; hex: string }>;
export declare const HIGHLIGHT_PALETTES: Record<"default" | "colorblind", Array<{ id: string; label: string; hex: string }>>;
export declare const HIGHLIGHT_PALETTE_IDS: string[];
export declare function themeHighlightPalette(generalId: string): Array<{ id: string; label: string; hex: string }>;
export declare function highlightPaletteFor(rawTheme: unknown, fontOptions?: unknown): Array<{ id: string; label: string; hex: string }>;
export declare function pickWelcomeThemes(random?: () => number, schemes?: any[]): any[];
export declare const FONT_OPTIONS: Record<"mono" | "serif" | "sans", Array<{ id: string; label: string; stack: string }>>;
export declare const DEFAULT_THEME_SETTINGS: Readonly<ThemeSettings>;
export declare const CONTRAST_MIN: number;
export declare const CONTRAST_MAX: number;
export declare const CONTRAST_DEFAULT: number;
export declare function normalizeFontOptions(raw: unknown): Record<"mono" | "serif" | "sans", Array<{ id: string; label: string; stack: string }>>;
export declare function normalizeThemeSettings(raw: unknown, fontOptions?: unknown): ThemeSettings;
export declare function resolveRandomTheme(rawTheme: unknown, random?: () => number): ThemeSettings;
export declare function themeForSlot(rawTheme: unknown, slot: string, fontOptions?: unknown): ThemeSettings;
export declare function generalScheme(id: string): Record<string, any> & { id: string; name: string; dark: boolean };
export declare function codeScheme(id: string): Record<string, any> & { id: string; name: string };
export declare function themeCssVars(raw: unknown, fontOptions?: unknown): Record<string, string>;
export declare function normalizeSavedThemes(raw: unknown): SavedTheme[];
export declare function saveThemePreset(list: unknown, name: unknown, settings: unknown): SavedTheme[];
export declare function removeThemePreset(list: unknown, name: unknown): SavedTheme[];
export interface ResolvedSlideshowTheme {
  requested: string;
  locked: boolean;
  fallback: boolean;
  id: string;
  scheme: Record<string, any> & { id: string; name: string; dark: boolean };
  settings: ThemeSettings;
  vars: Record<string, string>;
}
export declare function resolveSlideshowTheme(lockId: unknown, rawTheme: unknown, fontOptions?: unknown): ResolvedSlideshowTheme;
