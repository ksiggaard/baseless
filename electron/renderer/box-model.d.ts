export declare const BOX_VARIANTS: string[];
export declare const BOX_VARIANT_LABELS: Record<string, string>;

export interface BoxRun {
  start: number;
  end: number;
  group: string;
  blocks: any[];
}

export declare function boxRunOf(block: any, blocks: any[]): BoxRun | null;
export declare function boxTargetBlocks(block: any, blocks: any[], selection?: Set<any> | null): any[];
export declare function boxOp(
  block: any,
  blocks: any[],
  op: string,
  opts?: { newGroupId?: () => string; selection?: Set<any> | null },
): { focusUid: any } | null;
