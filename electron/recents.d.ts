export declare function readRecents(file: string): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function touchRecent(file: string, entry: { root: string; name?: string }): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function removeRecent(file: string, root: string): import("./renderer/workspace-ui.js").RecentWorkspace[];
export declare function resolvedRecents(file: string, check: (root: string) => { exists: boolean; broken: boolean; reason?: string | null }): import("./renderer/workspace-ui.js").RecentWorkspace[];
