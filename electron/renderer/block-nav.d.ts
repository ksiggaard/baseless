export declare function navKind(type: string): "text" | "select" | "skip";
export declare function isTextBlockType(type: string): boolean;
export type MoveResult = { index: number; mode: "focus"; caret: "start" | "end" } | { index: number; mode: "select" } | { index: -1; mode: "title" };
export declare function moveBlock(blocks: Array<{ type: string }>, fromIndex: number, direction: "up" | "down"): MoveResult | null;
export declare function moveBlockForSelection(blocks: Array<{ type: string }>, fromIndex: number, direction: "up" | "down"): number | null;
export type BlockLike = { type: string; text?: string; depth?: number };
export declare function deleteBlockAt(blocks: BlockLike[], index: number): { blocks: BlockLike[]; focus: { index: number; caret: "start" | "end" } | null };
export declare function backspaceIntent(block: BlockLike, index: number, blocks: BlockLike[], caretAtStart: boolean): "none" | "delete" | "outdent" | "merge-prev";
export declare function deleteIntent(block: BlockLike, index: number, blocks: BlockLike[], caretAtEnd: boolean): "none" | "delete" | "merge-next";
