export interface ImageLine {
  alt: string;
  path: string;
  width: number | null;
  crop: [number, number, number, number] | null;
  fill?: "container" | null;
}

export declare function parseImageLine(text: string): ImageLine | null;
export declare function formatImageLine(input: ImageLine): string;

export interface CropGeometry {
  aspectRatio: string;
  imgWidthPct: number;
  translateXPct: number;
  translateYPct: number;
}

export declare function cropGeometry(crop: number[], naturalWidth?: number, naturalHeight?: number): CropGeometry;
