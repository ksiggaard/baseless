export declare function readRecents(file: string): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function touchRecent(file: string, entry: { root: string; name?: string }): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function removeRecent(file: string, root: string): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function resolvedRecents(file: string, check: (root: string) => { exists: boolean; broken: boolean; reason?: string | null }): import("./renderer/workspace-ui.js").RecentWorkspace[];

export declare function readActiveWorkspace(file: string): string | null;
export declare function writeActiveWorkspace(file: string, root: string): string | null;
export declare function startupWorkspaceRoot(input: { envRoot?: string; activeFile?: string; defaultRoot: string; check?: (root: string) => { exists?: boolean; broken?: boolean; reason?: string | null } }): string;
