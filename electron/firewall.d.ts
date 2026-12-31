export interface FirewallStatus { tool: string; enabled: boolean; port: number; interfaceName: string; needsAllow: boolean; canAllow: boolean }
export interface FirewallOptions { platform?: NodeJS.Platform; port?: number; interfaceName?: string; readFile?: (file: string) => string | null; ufwPath?: string }
export function parseUfwAllowsPort(rulesText: string, port: number, interfaceName?: string): boolean;
export function detectFirewallStatus(opts?: FirewallOptions): FirewallStatus;
export function firewallAllowCommand(opts?: FirewallOptions): { command: string; args: string[] } | null;
