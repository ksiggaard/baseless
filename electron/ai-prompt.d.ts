export declare function buildSystemPrompt(input?: {
  workspaceName?: string;
  platform?: string;
  context?: unknown;
  instructions?: string;
  memory?: string;
  skills?: { name?: string; slug?: string; content?: string }[];
  clientMemory?: string;
  tools?: any[];
  includeToolSchemas?: boolean;
  mode?: string;
  capabilities?: { provider?: string; providerLabel?: string; model?: string; canViewImages?: boolean | "unknown" } | null;
}): string;
