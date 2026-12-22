export interface RevisionBlock {
  type: string;
  text: string;
  checked?: boolean;
  depth?: number;
  lang?: string;
  changed?: boolean;
}
export interface RevisionDocumentModel {
  meta: Record<string, string>;
  body: string;
  blocks: RevisionBlock[];
  titleChanged: boolean;
}
export declare function stripConflictMarkers(text: string): string;
export declare function parseRevisionPage(text: string): { meta: Record<string, string>; body: string };
export declare function markChangedBlocks(blocks: RevisionBlock[], previousBlocks: RevisionBlock[] | null): RevisionBlock[];
export declare function revisionDocumentModel(content: string, previousContent?: string | null): RevisionDocumentModel;
