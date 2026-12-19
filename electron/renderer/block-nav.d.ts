export declare function navKind(type: string): "text" | "select" | "skip";
export type MoveResult = { index: number; mode: "focus"; caret: "start" | "end" } | { index: number; mode: "select" } | { index: -1; mode: "title" };
export declare function moveBlock(blocks: Array<{ type: string }>, fromIndex: number, direction: "up" | "down"): MoveResult | null;
export declare function moveBlockForSelection(blocks: Array<{ type: string }>, fromIndex: number, direction: "up" | "down"): number | null;
