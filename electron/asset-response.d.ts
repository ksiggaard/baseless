export declare function parseRangeHeader(
  value: string | null | undefined,
  size: number,
): { start: number; end: number } | { invalid: true } | null;
export declare function assetCacheControl(rel: string): string;
