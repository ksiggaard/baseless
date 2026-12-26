export interface AiModeInfo { id: string; label: string; hint: string; icon: string; }
export declare const AI_MODES: AiModeInfo[];
export declare const AI_MODE_IDS: string[];
export declare const DEFAULT_AI_MODE: string;
export declare function normalizeAiMode(value: unknown): string;
export declare function aiModeInfo(mode: unknown): AiModeInfo;
export declare function nextAiMode(mode: unknown, delta?: number): string;
export declare function isReadOnlyAiTool(name: unknown): boolean;
export declare function aiModeToolNames(mode: unknown): string[];
export declare function aiModeAllowsTool(mode: unknown, name: unknown): boolean;
export declare function aiModeTools(mode: unknown): Array<Record<string, any>>;
export declare function aiModePrompt(mode: unknown): string;
