export declare function viewSelectionMode(opts?: { readonly?: boolean; locked?: boolean } | null): "session" | "persist";
export declare function tableLoadParams(state: { sessionView?: boolean; activeViewId?: string | null } | null | undefined): { viewId: string | null } | Record<string, never>;
