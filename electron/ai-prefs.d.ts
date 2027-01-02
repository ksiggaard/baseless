export interface AiProviderInfo {
  id: string;
  label: string;
  defaultModel: string;
  needsKey: boolean;
  needsBaseUrl: boolean;
  cli: boolean;
}
export interface AiPrefs {
  enabled: boolean;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  panelPosition: "auto" | "right" | "bottom";
  imageSupport: "auto" | "yes" | "no";
}
export interface PublicAiPrefs {
  enabled: boolean;
  provider: string;
  model: string;
  effectiveModel: string;
  baseUrl: string;
  hasApiKey: boolean;
  needsKey: boolean;
  needsBaseUrl: boolean;
  isCli: boolean;
  panelPosition: "auto" | "right" | "bottom";
  imageSupport: "auto" | "yes" | "no";
}
export declare const AI_PROVIDERS: readonly AiProviderInfo[];
export declare const AI_PANEL_POSITIONS: readonly string[];
export declare const AI_IMAGE_SUPPORT: readonly ("auto" | "yes" | "no")[];
export declare const DEFAULT_AI_PREFS: Readonly<AiPrefs>;
export declare function aiProvider(id: string): AiProviderInfo | null;
export declare function normalizeAiPrefs(raw: unknown): AiPrefs;
export declare function effectiveAiModel(prefs: Partial<AiPrefs> | Record<string, unknown> | null | undefined): string;
export declare function mergeAiPrefs(current: Partial<AiPrefs> | Record<string, unknown> | null | undefined, patch: Record<string, unknown> | null | undefined): AiPrefs;
export declare function validateAiConfig(prefs: Partial<AiPrefs> | Record<string, unknown> | null | undefined, opts?: { claudeCliAvailable?: boolean }): { ok: boolean; error?: string };
export declare function publicAiPrefs(prefs: Partial<AiPrefs> | Record<string, unknown> | null | undefined): PublicAiPrefs;
export declare function readAiPrefs(file: string, opts?: { unprotect?: (s: string) => string }): AiPrefs;
export declare function writeAiPrefs(file: string, prefs: Partial<AiPrefs> | Record<string, unknown>, opts?: { protect?: (s: string) => string }): AiPrefs;
