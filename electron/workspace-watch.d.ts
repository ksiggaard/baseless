export declare function isSyncableWorkspacePath(rel: string): boolean;
export declare function watchWorkspaceChanges(root: string, onChange: (relPath: string) => void, opts?: { debounceMs?: number }): { close(): void };
