export declare function planBlockMoveToPage(
  sourceBlocks: any[],
  movedUids: Set<string | number> | Array<string | number>,
  targetBlocks: any[] | null | undefined,
): { sourceBlocks: any[]; targetBlocks: any[]; movedCount: number } | null;

export declare function planBlockCopyToPage(sourceBlocks: any[], copiedUids: Set<string | number> | Array<string | number>, targetBlocks: any[]): { targetBlocks: any[]; copiedCount: number } | null;
