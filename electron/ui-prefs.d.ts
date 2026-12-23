export interface UiPrefs {
  hideAppMenu: boolean;
  author: string;
  imageQuality: number;
  mcpEnabled: boolean;
}

export declare const DEFAULT_UI_PREFS: Readonly<UiPrefs>;
export declare const APP_MENU_TOGGLE_ACCELERATOR: string;
export declare function normalizeUiPrefs(raw: unknown): UiPrefs;
export declare function readUiPrefs(file: string): UiPrefs;
export declare function writeUiPrefs(file: string, patch: Partial<UiPrefs> | Record<string, unknown> | null | undefined): UiPrefs;
export declare function toggleAppMenuPrefs(
  prefs: Partial<UiPrefs> | null | undefined,
  platform?: string,
): UiPrefs;
export declare function applyMenuBarVisibility(
  win: { setMenuBarVisibility(visible: boolean): void; isDestroyed?(): boolean } | null | undefined,
  prefs: Partial<UiPrefs> | null | undefined,
  platform?: string,
): void;
