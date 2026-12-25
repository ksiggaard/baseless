export interface WorkspaceMenuItem {
  id: string;
  label: string;
  kind: string;
  icon: string;
}

export declare function workspaceMenuItems(): WorkspaceMenuItem[];
export declare function settingsTabs(bundledDocs: boolean): string[][];
export declare function displayWorkspaceName(meta: { name?: string | null } | null | undefined, root: string): string;
export declare function isElementLocked(el: { locked?: boolean | number } | null | undefined): boolean;
export declare function isElementPrivate(el: { private?: boolean | number } | null | undefined): boolean;
export declare function isReadonlyMeta(meta: { readonly?: boolean } | null | undefined): boolean;
export declare function guideVersionMatches(installedVersion: string | null | undefined, appVersion: string | null | undefined): boolean;
export interface RecentWorkspace {
  root: string;
  name: string;
  lastOpenedAt: string;
  icon?: string | null;
  iconColor?: string | null;
  iconImage?: string | null;
  broken?: boolean;
  reason?: string | null;
}
export declare const RECENTS_MAX: number;
export declare function normalizeRecent(entry: any): { root: string; name: string; lastOpenedAt: string } | null;
export declare function addRecent(list: any[], entry: any): { root: string; name: string; lastOpenedAt: string }[];
export declare function listRecents(recents: any[], check: (root: string) => { exists: boolean; broken: boolean; reason?: string | null }): RecentWorkspace[];
export declare function favoriteElements<T extends { id?: string; favorite?: unknown }>(elements: T[] | null | undefined): T[];
export declare function favoritesSectionVisible(elements: Array<{ id?: string; favorite?: unknown }> | null | undefined): boolean;

export interface MigrationInfo {
  version: number;
  appVersion: string;
  title: string;
  description: string;
  dataLossRisk: boolean;
}
export interface MigrationWarning {
  newer: boolean;
  pending: MigrationInfo[];
  schemaVersion: number;
  latest: number;
}
export declare function migrationWarning(status: any): MigrationWarning | null;

export interface UpdateIndicatorInfo {
  latest: string;
  status: string;
  title: string;
  canUpdate: boolean;
}
export declare function updateIndicator(update: any): UpdateIndicatorInfo | null;

export interface ReloadMenuItem {
  id: string;
  label: string;
  kind: "local" | "git";
  shortcut?: string;
}
export declare function shortcutModifier(platform?: string): "Cmd" | "Ctrl";
export declare function formatShortcut(keys: string, platform?: string): string;
export declare function formatShortcutSpaced(keys: string, platform?: string): string;
export declare function adaptShortcutText(text: string, platform?: string): string;
export declare function reloadMenuItems(gitStatus: any, platform?: string): ReloadMenuItem[];

export declare function gitShortcutAction(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): "push" | "pull" | "sync" | null;

export declare function gitShortcutLabel(action: string, platform?: string): string;
export interface GitSyncIndicator {
  tone: "warn" | "danger";
  badge: string;
  title: string;
  conflicts: number;
  dirty: number;
  ahead: number;
  behind: number;
}
export declare function gitSyncIndicator(gitStatus: any): GitSyncIndicator | null;

export declare function isSettingsShortcut(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): boolean;

export declare function isAiChatShortcut(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): boolean;

export declare function isNewAiChatShortcut(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): boolean;

export declare function isAiModeCycleShortcut(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): boolean;
