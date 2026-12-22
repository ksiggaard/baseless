export type ListItem =
  | { kind: "column"; key: string; hidden?: boolean }
  | { kind: "spacer"; width: number; hidden?: boolean }
  | { kind: "flex"; hidden?: boolean }
  | { kind: "separator"; hidden?: boolean };
export declare const LIST_ITEM_KINDS: string[];
export declare function titleKeyOf(defs: any[] | null | undefined): string;
export declare function defaultListItems(defs: any[] | null | undefined): ListItem[];
export declare function normalizeListItems(listItems: any, defs: any[] | null | undefined): ListItem[];
export declare function listDisplayItems(items: any, defs: any[] | null | undefined): ListItem[];
export declare function editorListItems(items: any, defs: any[] | null | undefined): ListItem[];
export declare function addListItem(items: ListItem[], kind: string, width?: number): ListItem[];
export declare function moveListItem(items: ListItem[], from: number, to: number, position?: "before" | "after"): ListItem[];
