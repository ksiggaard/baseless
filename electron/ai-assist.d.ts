export declare const AI_ASSIST_KINDS: string[];
export declare function buildAiAssistRequest(input?: Record<string, any>, workspace?: Record<string, any>): { systemPrompt: string; messages: Array<{ role: string; content: string }> };
export declare function extractAiJsonObject(text: unknown): any;
export declare function parseButtonAssistResponse(text: unknown, opts?: { current?: any; context?: any }): { ok: boolean; config?: any; error?: string };
export declare function parseFormulaAssistResponse(text: unknown): { ok: boolean; formula?: string; error?: string };
