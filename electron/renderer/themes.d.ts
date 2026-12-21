export interface ThemeSettings {
  general: string;
  code: string;
  highlightColor: string;
  highlightPalette: "default" | "colorblind";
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
export declare const GENERAL_SCHEMES: Array<Record<string, any> & { id: string; name: string; dark: boolean }>;
export declare const CODE_SCHEMES: Array<Record<string, any> & { id: string; name: string }>;
export declare const THEME_HIGHLIGHT_COLORS: Array<{ id: string; label: string; hex: string }>;
export declare const HIGHLIGHT_PALETTES: Record<"default" | "colorblind", Array<{ id: string; label: string; hex: string }>>;
export declare function pickWelcomeThemes(random?: () => number, schemes?: any[]): any[];
export declare const FONT_OPTIONS: Record<"mono" | "serif" | "sans", Array<{ id: string; label: string; stack: string }>>;
export declare const DEFAULT_THEME_SETTINGS: Readonly<ThemeSettings>;
export declare const CONTRAST_MIN: number;
export declare const CONTRAST_MAX: number;
export declare const CONTRAST_DEFAULT: number;
export declare function normalizeFontOptions(raw: unknown): Record<"mono" | "serif" | "sans", Array<{ id: string; label: string; stack: string }>>;
export declare function normalizeThemeSettings(raw: unknown, fontOptions?: unknown): ThemeSettings;
export declare function generalScheme(id: string): Record<string, any> & { id: string; name: string; dark: boolean };
export declare function codeScheme(id: string): Record<string, any> & { id: string; name: string };
export declare function themeCssVars(raw: unknown, fontOptions?: unknown): Record<string, string>;
export declare function normalizeSavedThemes(raw: unknown): SavedTheme[];
export declare function saveThemePreset(list: unknown, name: unknown, settings: unknown): SavedTheme[];
export declare function removeThemePreset(list: unknown, name: unknown): SavedTheme[];
