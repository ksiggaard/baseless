export declare const MAX_IMAGE_EDGE: number;
export declare const MIN_IMAGE_QUALITY: number;
export declare const MAX_IMAGE_QUALITY: number;
export declare const DEFAULT_IMAGE_QUALITY: number;
export declare function normalizeImageQuality(raw: unknown): number;
export declare function fitImageSize(width: number, height: number, maxEdge?: number): { width: number; height: number } | null;
export declare function replaceWithWebpName(name: string): string;
export declare function imageMimeForName(name: string): string;
export declare function shouldKeepOriginalImage(input?: { name?: string; mime?: string }): boolean;
export declare function compressImageBase64(input: {
  name?: string;
  base64?: string;
  mime?: string;
  quality?: number;
  maxEdge?: number;
}): Promise<{
  base64: string;
  name: string;
  mime: string;
  width?: number;
  height?: number;
  compressed: boolean;
  resized?: boolean;
  skipped?: boolean;
}>;
