export interface AiToolDef {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
}
export declare const AI_TOOLS: AiToolDef[];
export declare function aiTool(name: string): AiToolDef | null;
export declare function toolRequiresConfirmation(name: string, args?: Record<string, unknown>): boolean;
export declare function toolSpecsForProvider(tools?: AiToolDef[]): { name: string; description: string; inputSchema: Record<string, unknown> }[];
export declare function describeToolCall(name: string, args?: Record<string, unknown>): string;
