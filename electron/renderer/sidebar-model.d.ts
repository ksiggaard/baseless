export interface SidebarSection { id: string; name: string; }
export declare function normalizeSections(raw: any): SidebarSection[];
export declare function filterSidebarElements<T extends { id: string; title?: string | null; parent_id?: string | null }>(elements: T[], query: string): T[];
export declare function partitionSidebar(elements: any[], sections: any[], query?: string): {
  favorites: any[];
  showFavorites: boolean;
  sections: Array<SidebarSection & { items: any[]; hasItems: boolean }>;
  pages: any[];
  showPages: boolean;
};
export declare function moveSection<T>(sections: T[], from: number, to: number): T[];
export declare function firstWorkspaceElement(elements: any[] | null | undefined, sections?: any[] | null): any | null;
export type SidebarMode = "expanded" | "compact" | "hidden";
export declare const SIDEBAR_MODES: readonly SidebarMode[];
export declare function normalizeSidebarMode(raw: unknown): SidebarMode;
export declare function nextSidebarMode(mode: unknown): SidebarMode;
export interface RecentSidebarElement {
  kind: "page" | "database";
  id: string;
  title?: string;
}
export declare function pushRecentElement(list: any[] | null | undefined, entry: any, max?: number): RecentSidebarElement[];
export declare function compactRecentLimit(viewportHeight: unknown): number;
export declare function compactRecentShortcutIndex(e: {
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
} | null | undefined): number;
export declare function isSidebarToggleShortcut(e: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  getModifierState?(key: string): boolean;
} | null | undefined): boolean;
export declare function sidebarRowScrollDelta(
  scrollerRect: { top: number; bottom: number } | null | undefined,
  rowRect: { top: number; bottom: number } | null | undefined,
  padding?: number,
): number;
