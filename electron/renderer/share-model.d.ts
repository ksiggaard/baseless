export type SharePermission = "none" | "read" | "write";
export interface WorkspaceShareView { version: number; workspace: boolean; workspacePermission: "read" | "write"; items: Record<string, SharePermission> }
export interface ShareTreeItem { id: string; kind: "page" | "database"; title: string; parent_id: string | null; depth: number; permission: SharePermission; icon?: any; icon_color?: any; icon_image?: any; source_table_id?: string | null; page_type?: string | null; explicit?: boolean }
export function normalizePermission(value: any): SharePermission;
export function normalizeWorkspaceShare(raw: any): WorkspaceShareView;
export function effectivePermission(id: string, elements: any[], rules: Record<string, string>, opts?: { workspace?: boolean; defaultPermission?: SharePermission }): SharePermission;
export function visibleTree(elements: any[], rules: Record<string, string>, opts?: { workspace?: boolean; defaultPermission?: SharePermission }): ShareTreeItem[];
export function setSharePermission(rules: Record<string, string>, id: string, permission: string): Record<string, SharePermission>;
export function describeItemShare(id: string, elements: any[], rules: Record<string, string>, opts?: { workspace?: boolean; defaultPermission?: SharePermission }): { permission: SharePermission; source: string; explicit: string };
