export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}
export interface ReleaseAsset {
  name?: string;
  browser_download_url?: string;
}
export interface UpdateInfo {
  latest: string | null;
  newer: boolean;
  url?: string | null;
  assets?: ReleaseAsset[];
  notes?: string;
  publishedAt?: string | null;
}
export interface CheckResult extends UpdateInfo {
  ok: boolean;
  current?: string;
  error?: string;
}
export declare function parseSemver(input: string | null | undefined): Semver | null;
export declare function compareSemver(a: string, b: string): -1 | 0 | 1;
export declare function isNewerSemver(candidate: string, current: string): boolean;
export declare function parseReleaseTag(tag: string | null | undefined): string | null;
export declare function pickUpdate(input: { current?: string; releases?: unknown[] | null }): UpdateInfo;
export declare function platformAssetName(platform: string, version: string | null | undefined, arch?: string): string | null;
export declare function checksumForAsset(text: string, assetName: string): string | null;
export declare function verifyChecksum(actualHex: string | null | undefined, expectedHex: string | null | undefined): boolean;
export declare function shortChecksum(hex: string | null | undefined): string;
export declare function checkGithubRelease(opts?: {
  fetchImpl?: typeof fetch;
  repo?: string;
  current?: string;
  timeoutMs?: number;
  apiBase?: string;
}): Promise<CheckResult>;
export declare function updatePercent(loaded: number, total: number | null | undefined): number | null;
export declare function formatUpdateProgress(
  progress: { loaded?: number; total?: number; percent?: number | null } | null | undefined,
): string;
