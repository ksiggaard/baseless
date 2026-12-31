export declare const ZONE: number;

export interface SidebarDragRow {
  id: string;
  kind: "page" | "database" | string;
  depth: number;
  parent?: string | null;
  top: number;
  height: number;
}

export interface SidebarDrop {
  mode: "child" | "before" | "after";
  parentId: string | null;
  index: number;
  depth: number;
  y: number;
  left: number;
  width: number;
  targetId: string | null;
}

export declare function sidebarDropDecoration(input: {
  y: number;
  rect: { left: number; right: number; top: number; bottom: number; height: number };
  kind: string;
  id: string;
  draggedId?: string | null;
  depth?: number;
}): { kind: "append-page-link"; mode: "append"; targetId: string; parentId: string; index: number; depth: number; x: number; y: number; left: number; width: number } | null;

export declare function computeSidebarDrop(input: {
  x: number;
  y: number;
  rows: SidebarDragRow[];
  dragged: { id: string };
  treeRect: { left: number; right: number };
}): SidebarDrop | null;
