export declare function blockMarkdownForContainer(block: any): string;
export declare function typedContainerConversion(
  closerBlock: any,
  blocks: any[],
  opts?: { newUid?: () => any; newGroupId?: () => string },
): { start: number; end: number; replacement: any[]; focusUid: any } | null;
export declare function typedContainerForEdit(
  editedBlock: any,
  blocks: any[],
  opts?: { newUid?: () => any; newGroupId?: () => string },
): { start: number; end: number; replacement: any[]; focusUid: any } | null;
