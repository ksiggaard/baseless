export interface SuperMenuItem {
  id: string;
  label: string;
  group: string;
  keywords: string[];
  hint: string;
  shortcut: string;
  active?: boolean;
}
export declare function superMenuItems(input?: { selection?: any; gitStatus?: any; aiEnabled?: boolean; aiConfigured?: boolean; platform?: string }): SuperMenuItem[];
export declare function themeMenuItems(schemes?: { id: string; name: string; dark?: boolean }[], currentId?: string): SuperMenuItem[];
export declare function filterSuperMenuItems(items: SuperMenuItem[], query?: string): SuperMenuItem[];
export declare function moveSuperSelection(index: number, delta: number, length: number): number;
export declare function isSuperMenuShortcut(e: { key?: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean } | null | undefined): boolean;
