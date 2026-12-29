export interface GitConfig {
  remoteUrl: string;
  branch: string;
  auth: "https" | "ssh" | "";
  sshKeyPath: string;
  autoPull: boolean;
  syncOnChange: boolean;
  autoSyncMinutes: number;
  autoCheckMinutes: number;
}
export interface GitStatus {
  repo: boolean;
  branch: string | null;
  remoteUrl: string;
  auth: string;
  sshKeyPath: string;
  autoPull: boolean;
  syncOnChange: boolean;
  autoSyncMinutes: number;
  autoCheckMinutes: number;
  dirty: boolean;
  changedCount?: number;
  ahead: number;
  behind: number;
  conflicts: string[];
  clean: boolean;
  userName: string;
}
export interface GitConflict {
  path: string;
  kind: "page" | "log" | "workspace" | "binary" | "other";
  hasLocal: boolean;
  hasRemote: boolean;
  hasBase: boolean;
  binary: boolean;
  base: string | null;
  local: string | null;
  remote: string | null;
}
export declare const DEFAULT_BRANCH: string;
export declare const AUTO_SYNC_INTERVALS: number[];
export declare const DEFAULT_AUTO_SYNC_MINUTES: number;
export declare function gitConfigPath(root: string): string;
export declare function readGitConfig(root: string): GitConfig;
export declare function writeGitConfig(root: string, patch?: Partial<GitConfig>): GitConfig;
export declare function authModeForUrl(url: string): "https" | "ssh" | null;
export declare function expandKeyPath(keyPath: string, home?: string): string;
export declare function shellQuote(value: string): string;
export declare function sshCommandForKey(keyPath: string, home?: string): string;
export declare function gitEnv(opts?: { auth?: string; sshKeyPath?: string; env?: Record<string, string | undefined> }): Record<string, string | undefined>;
export declare function gitAvailable(): boolean;
export declare function isGitRepo(root: string): boolean;
export declare function gitConfigUserName(root: string): string;
export declare function friendlyGitError(
  text: string,
  opts?: { auth?: string; remoteUrl?: string; sshKeyPath?: string },
): string;
export declare function gitStatus(root: string): GitStatus;
export declare function configureGitWorkspace(root: string, patch?: Partial<GitConfig>): GitStatus;
export declare function initGitWorkspace(root: string, opts?: { remoteUrl?: string; branch?: string; auth?: string; sshKeyPath?: string; autoPull?: boolean; syncOnChange?: boolean; autoSyncMinutes?: number; autoCheckMinutes?: number }): { ok: true; status: GitStatus };
export declare function cloneGitWorkspace(opts: { dest?: string; remoteUrl?: string; branch?: string; auth?: string; sshKeyPath?: string; syncOnChange?: boolean; autoSyncMinutes?: number; autoCheckMinutes?: number }): { ok: true; status: GitStatus };
export declare function checkRemoteUpdate(root: string): { ok: boolean; error?: string; status?: GitStatus };
export declare function testGitConnection(root: string): { ok: true; remoteUrl: string };
export declare function commitPending(root: string, message?: string): { committed: boolean; status: GitStatus };
export declare function pullWorkspace(root: string): { ok: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus };
export declare function pushWorkspace(root: string): { ok: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus };
export declare function syncWorkspace(root: string): { ok: boolean; localOnly?: boolean; skipped?: boolean; changed?: boolean; committed?: boolean; pulled?: boolean; pushed?: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus };
export declare function autoSyncWorkspace(root: string): { ok: boolean; skipped?: boolean; reason?: string; changed?: boolean; committed?: boolean; pulled?: boolean; pushed?: boolean; localOnly?: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus };
export declare function listBranches(root: string): { current: string; local: string[]; remote: string[] };
export declare function createBranch(root: string, name: string): { ok: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus; branches?: { current: string; local: string[]; remote: string[] } };
export declare function checkoutBranch(root: string, name: string): { ok: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus; branches?: { current: string; local: string[]; remote: string[] } };
export declare function syncMediaGitIgnore(root: string, exclude: boolean): { ok: true; excluded: boolean; status: GitStatus };
export declare function mergeBranch(root: string, name: string): { ok: boolean; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus };
export declare function closeBranch(root: string, name?: string): { ok: boolean; closed?: string; merged_into?: string; conflicted?: boolean; error?: string; conflicts?: GitConflict[]; status?: GitStatus; branches?: { current: string; local: string[]; remote: string[] } };
export declare function conflictPaths(root: string): string[];
export declare function listConflicts(root: string): GitConflict[];
export declare function resolveConflict(root: string, opts: { path: string; resolution: "local" | "remote" | "both" | "manual"; content?: string }): { ok: true; remaining: number; merged: boolean; conflicts: GitConflict[]; status: GitStatus };
export declare function abortMerge(root: string): { ok: true; status: GitStatus };

export interface GitCommitInfo {
  hash: string;
  author: string;
  email: string;
  date: string;
  subject: string;
}
export declare function listFileHistory(root: string, path: string, opts?: { limit?: number }): GitCommitInfo[];
export declare function fileCommitDiff(root: string, path: string, hash: string): string;
export declare function fileAtCommit(root: string, path: string, hash: string): string;
export declare function previousFileAtCommit(root: string, path: string, hash: string): string | null;
export declare function restoreFileVersion(root: string, path: string, hash: string): { ok: true; path: string; commit: string };
export declare function listDatabaseHistory(root: string, tableId: string, opts?: { limit?: number }): GitCommitInfo[];
export declare function databaseCommitDiff(root: string, tableId: string, hash: string): string;

export interface GitRowSnapshot {
  fields: Record<string, any>;
  deleted: boolean;
}
export interface GitRowAtCommit extends GitRowSnapshot {
  previous: GitRowSnapshot | null;
}
export interface GitRowCommit extends GitCommitInfo {
  pageChanged: boolean;
  rowChanged: boolean;
}
export declare function listRowHistory(
  root: string,
  opts: { path?: string; tableId?: string; rowId: string },
  opts2?: { limit?: number },
): GitRowCommit[];
export declare function rowAtCommit(root: string, tableId: string, rowId: string, hash: string): GitRowAtCommit;
export declare function rowCommitDiff(root: string, tableId: string, rowId: string, hash: string): string;
