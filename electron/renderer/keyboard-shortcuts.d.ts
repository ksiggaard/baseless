export type KeyboardShortcutItem = { keys: string; label: string; keywords: string[] };
export type KeyboardShortcutGroup = { name: string; items: KeyboardShortcutItem[] };
export declare function keyboardShortcutGroups(opts?: { platform?: string; aiEnabled?: boolean }): KeyboardShortcutGroup[];
export declare function filterKeyboardShortcuts(groups: KeyboardShortcutGroup[], query: string): KeyboardShortcutGroup[];
