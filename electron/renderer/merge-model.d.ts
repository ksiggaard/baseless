export interface MergeConflictChunk {
  type: "conflict";
  id: number;
  base: string;
  local: string;
  remote: string;
  baseLines: string[];
  localLines: string[];
  remoteLines: string[];
}
export interface MergeTextChunk {
  type: "text";
  text: string;
}
export type MergeChunk = MergeTextChunk | MergeConflictChunk;
export type MergeChoice = "local" | "remote" | "both";
export declare function diffHunks(
  baseLines: string[],
  variantLines: string[],
): Array<{ baseStart: number; baseEnd: number; variantStart: number; variantEnd: number; lines: string[] }>;
export declare function threeWayMerge(input?: { base?: string; local?: string; remote?: string }): MergeChunk[];
export declare function conflictChunks(chunks: MergeChunk[]): MergeConflictChunk[];
export declare function renderConflictMarkers(chunk: MergeConflictChunk): string;
export declare function resolveMergeChunks(
  chunks: MergeChunk[],
  choices?: Record<number, MergeChoice | undefined> | Array<MergeChoice | undefined>,
): string;
export declare function hasConflictMarkers(text: string): boolean;
export interface MergeEligibleConflict {
  kind?: string;
  binary?: boolean;
  hasLocal?: boolean;
  hasRemote?: boolean;
  local?: string | null;
  remote?: string | null;
}
export declare function canUseMergeEditor(conflict: MergeEligibleConflict | null | undefined): boolean;
