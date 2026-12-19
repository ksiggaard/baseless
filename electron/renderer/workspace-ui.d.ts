export interface WorkspaceMenuItem {
  id: string;
  label: string;
  kind: string;
}

export declare function workspaceMenuItems(): WorkspaceMenuItem[];
export declare function displayWorkspaceName(meta: { name?: string | null } | null | undefined, root: string): string;
export declare function isElementLocked(el: { locked?: boolean | number } | null | undefined): boolean;
export declare function isReadonlyMeta(meta: { readonly?: boolean } | null | undefined): boolean;
export declare function guideVersionMatches(installedVersion: string | null | undefined, appVersion: string | null | undefined): boolean;
