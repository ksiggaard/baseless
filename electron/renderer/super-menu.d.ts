export interface SuperMenuItem {
  id: string;
  label: string;
  group: string;
  keywords: string[];
  hint: string;
  shortcut: string;
  icon?: string;
  disabled?: boolean;
  reason?: string;
  active?: boolean;
  query?: string;
  matchPositions?: number[];
}
export declare function superMenuItems(input?: {
  selection?: any;
  gitStatus?: any;
  aiEnabled?: boolean;
  aiConfigured?: boolean;
  platform?: string;
  readonly?: boolean;
  locked?: boolean;
  selectedText?: string;
}): SuperMenuItem[];
export declare function themeMenuItems(schemes?: { id: string; name: string; dark?: boolean }[], currentId?: string): SuperMenuItem[];
export declare function filterSuperMenuItems(items: SuperMenuItem[], query?: string, options?: { recentIds?: string[] }): SuperMenuItem[];
export declare function highlightSuperLabel(label: string, positions?: number[]): { text: string; match: boolean }[];
export declare function rememberSuperAction(recents?: string[], id?: string, limit?: number): string[];
export declare function superMenuNavIndex(key: string, index: number, length: number, mods?: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): number | null;
export declare function superMenuFallbackItem(query?: string): SuperMenuItem | null;
export declare function moveSuperSelection(index: number, delta: number, length: number): number;
export declare function isSuperMenuShortcut(e: { key?: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean } | null | undefined): boolean;
