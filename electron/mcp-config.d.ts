export interface McpConfigInfo {
  platform: string;
  command: string;
  args: string[];
  config: { mcpServers: { baseless: { command: string; args: string[] } } };
  json: string;
}
export declare function mcpConfigInfo(input: { command?: string; platform?: string }): McpConfigInfo;
