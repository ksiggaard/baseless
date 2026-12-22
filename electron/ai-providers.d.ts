export interface ProviderConfig { provider: string; label: string; model: string; baseUrl: string; apiKey: string; }
export interface AiProviderResult { content: string; toolCalls: { id: string; name: string; arguments: Record<string, unknown> }[]; }
export declare function resolveProviderConfig(prefs: Record<string, unknown>, opts?: { claudeCliAvailable?: boolean }): ProviderConfig;
export declare function toolDefsForAnthropic(tools?: any[]): any[];
export declare function toolDefsForOpenAi(tools?: any[]): any[];
export declare function toAnthropicMessages(messages?: any[]): any[];
export declare function toOpenAiMessages(messages?: any[], systemPrompt?: string): any[];
export declare function buildAnthropicRequest(config: ProviderConfig, payload: { systemPrompt?: string; messages?: any[]; tools?: any[] }): { url: string; headers: Record<string, string>; body: Record<string, any> };
export declare function buildOpenAiRequest(config: ProviderConfig, payload: { systemPrompt?: string; messages?: any[]; tools?: any[] }): { url: string; headers: Record<string, string>; body: Record<string, any> };
export declare function parseAnthropicResponse(data: any): AiProviderResult;
export declare function parseOpenAiResponse(data: any): AiProviderResult;
export declare function extractClaudeCliResult(output: unknown): string;
export declare function parseClaudeCliResponse(output: unknown): AiProviderResult;
export declare function buildClaudeCliArgs(config: ProviderConfig): string[];
export declare function buildClaudeCliPrompt(payload: { systemPrompt?: string; messages?: any[]; tools?: any[] }): string;
export declare function claudeCliAvailable(bin?: string, spawnSyncImpl?: any): boolean;
export declare function callProvider(prefs: Record<string, unknown>, payload?: { systemPrompt?: string; messages?: any[]; tools?: any[]; cwd?: string }, opts?: { fetchImpl?: any; spawnImpl?: any; claudeCliAvailable?: boolean; env?: NodeJS.ProcessEnv }): Promise<AiProviderResult>;
