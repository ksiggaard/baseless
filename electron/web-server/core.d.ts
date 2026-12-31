export const DEFAULT_WEB_CONFIG: Record<string, any>;
export function normalizeWebConfig(raw: any): any;
export function readWebConfig(file: string): any;
export function writeWebConfig(file: string, patch?: any): any;
export function hashPassword(password: string, saltHex?: string): { passwordSalt: string; passwordHash: string; passwordAlgo: string };
export function verifyPassword(password: string, config: any): boolean;
export function newToken(bytes?: number): string;
export function tokenHash(token: string): string;
export function isLoopbackOrLanAddress(addr: unknown): boolean;
export function hostForAddress(address: string, port: number): string;
export function securityHeaders(opts?: { html?: boolean; csp?: string | null }): Record<string, string>;
export function checkHost(hostHeader: string | undefined, bindAddress: string, port: number): boolean;
export function checkOrigin(originHeader: string | undefined, bindAddress: string, port: number): boolean;
export class JoinRateLimiter { constructor(opts?: any); isBlocked(ip: string, now?: number): boolean; fail(ip: string, now?: number): boolean; succeed(ip: string): void; }
export class SessionStore { constructor(opts?: any); create(opts: any): any; get(id: string): any; delete(id: string): boolean; clear(): void; count(): number; }
export class ShareRegistry { add(opts: any): any; get(token: string): any; remove(token: string): boolean; list(): any[]; clear(): void; setWorkspaceShare(token: string, patch?: any): any; setItemPermission(token: string, id: string, permission: string): any; snapshot(s: any): any; }
export class EventHub { constructor(opts?: any); subscribe(res: any, shareToken: string, opts?: any): boolean; notify(shareToken: string, event: any): void; stopAll(): void; count(): number; }
export function appendAudit(root: string, entry: any): void;
export function sanitizePage(result: any): any;
export function sanitizeTable(result: any): any;
export function parseCookies(header: string | undefined): Record<string, string>;
export function clientFiles(): { root: URL };
