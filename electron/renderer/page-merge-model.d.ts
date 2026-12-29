export interface PageMergeVersion { title?: string; blocks?: any[] }
export interface PageMergeConflict { type: "conflict"; id: number; baseBlocks: any[]; localBlocks: any[]; remoteBlocks: any[] }
export interface PageMergeResult {
  title: string;
  titleConflict: { base: string; local: string; remote: string } | null;
  chunks: Array<{ type: "blocks"; blocks: any[] } | PageMergeConflict>;
  conflicts: PageMergeConflict[];
  clean: boolean;
}
export declare function mergePageModels(input?: { base?: PageMergeVersion; local?: PageMergeVersion; remote?: PageMergeVersion }): PageMergeResult;
export declare function resolvePageMerge(merged: PageMergeResult | null, options?: { titleChoice?: "local" | "remote" | null; choices?: Record<number, "local" | "remote" | "both"> | Array<"local" | "remote" | "both"> }): { title: string; blocks: any[] } | null;
