// Shared types for the Settings feature slices.
import type { ElBuilder, IconRenderer } from "./types.js";

export interface SettingsState {
  meta: Record<string, any>;
  settingsTab?: string;
  theme: Record<string, any>;
  omarchy: Record<string, any>;
  uiPrefs: Record<string, any>;
  gitStatus?: Record<string, any> | null;
  update: Record<string, any>;
  selection: Record<string, any>;
  fontOptions?: Record<string, any[]>;
  fontSource?: string;
  themePresets: any[];
}

export interface SettingsApi {
  request(cmd: string, args?: Record<string, unknown>): Promise<any>;
  [key: string]: any;
}

export interface SettingsContext {
  openLogs?: () => void;
  el: ElBuilder;
  state: SettingsState;
  api: SettingsApi;
  showToast: (message: string) => void;
  render: () => void;
  renderIconEl: IconRenderer;
  brandSvg: () => any;
  isBundledDocs: () => boolean;
  workspaceReadonly: () => boolean;
  settingsTabs: (docs: boolean) => Array<[string, string]>;
  adoptUiPrefs: (prefs: Record<string, unknown>) => void;
  updateTheme: (theme: Record<string, any>) => void;
  persistThemePresets: () => void;
  renderAiSettingsCard: () => any;
  creditsSelection: () => Record<string, any>;
  formatShortcut: (key: string, platform: string) => string;
  platform: string;
  [key: string]: any;
}
