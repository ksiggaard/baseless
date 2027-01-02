export interface UiPrefs {
  hideAppMenu: boolean;
  customTopBar: boolean;
  windowControlsSide: "left" | "right";
  windowControlsStyle: "baseless" | "windows" | "gnome" | "kde" | "mac";
  author: string;
  imageQuality: number;
  mcpEnabled: boolean;
  mcpWritesEnabled: boolean;
  webServerEnabled: boolean;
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
export declare function windowControlsSide(
  prefs: Partial<UiPrefs> | null | undefined,
  platform?: string,
): "left" | "right" | null;
export declare function customTopBarWindowOptions(
  prefs: Partial<UiPrefs> | null | undefined,
  platform?: string,
): { frame?: boolean; titleBarStyle?: string; trafficLightPosition?: { x: number; y: number } };
