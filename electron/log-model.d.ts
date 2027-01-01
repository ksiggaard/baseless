export declare const LOG_RETENTION_DAYS: number;
export declare const LOG_LEVELS: readonly string[];
export declare const MAX_LOG_MESSAGE: number;
export declare const MAX_LOG_STACK: number;
export declare const MAX_LOG_CONTEXT: number;
export declare const MAX_ISSUE_ENTRIES: number;
export declare const MAX_ISSUE_BODY_CHARS: number;
export declare const GITHUB_REPO: string;
export interface LogEntry { ts: string; level: "warn" | "error"; source: string; message: string; stack?: string; context?: string; appVersion?: string; platform?: string; workspace?: string }
export interface IssuePlan { url: string; copyBody: boolean; title: string; body: string }
export declare function normalizeLogLevel(level: unknown): "warn" | "error";
export declare function normalizeLogEntry(raw: any, opts?: { now?: () => number; appVersion?: string; platform?: string; workspace?: string }): LogEntry;
export declare function dayKey(value: unknown): string;
export declare function logFileName(value: unknown): string;
export declare function dayFromFileName(name: string): number | null;
export declare function isExpiredLogFile(name: string, opts?: { now?: number; days?: number }): boolean;
export declare function parseLogLine(line: string): any;
export declare function filterLogEntries(entries: any[], opts?: { levels?: string | string[]; days?: number; query?: string; now?: number }): any[];
export declare function formatLogLine(entry: any): string;
export declare function issueTitleFor(entries: any[], opts?: { appVersion?: string }): string;
export declare function buildIssueBody(entries: any[], opts?: { appVersion?: string; platform?: string; workspace?: string; logDir?: string; maxEntries?: number }): string;
export declare function githubIssueUrl(opts?: { title?: string; body?: string; repo?: string; bodyTooLong?: boolean }): string;
export declare function planGithubIssue(opts?: { title?: string; body?: string; repo?: string; maxUrl?: number }): IssuePlan;
