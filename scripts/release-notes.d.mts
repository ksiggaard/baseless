export interface ReleaseCommit {
  hash: string;
  subject: string;
  body: string;
}
export interface GroupedCommits {
  breaking: ReleaseCommit[];
  features: ReleaseCommit[];
  fixes: ReleaseCommit[];
  other: ReleaseCommit[];
}
export declare function parseCommitLines(raw: string | null | undefined): ReleaseCommit[];
export declare function groupCommits(commits: ReleaseCommit[] | null | undefined): GroupedCommits;
export declare function fallbackNotes(input: { version: string; previousTag?: string | null; commits: ReleaseCommit[] }): string;
export declare function matchReleaseTag(tag: string | null | undefined, version: string | null | undefined): boolean;
export declare function releaseVersionFromTag(tag: string | null | undefined): string | null;
export declare function notesFilePath(version: string): string;
export declare function normalizeNotes(text: string | null | undefined): string;
export declare function readNotesFile(root: string, version: string): string | null;
