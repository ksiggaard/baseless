export declare const CAPTION_MARKER_PREFIX: string;
export declare const CAPTION_MARKER_SUFFIX: string;
export declare function normalizeCaption(text: unknown): string;
export declare function isCaptionableBlock(block: { type?: string; lang?: string } | null | undefined): boolean;
export declare function encodeCaptionMarker(text: unknown): string;
export declare function parseCaptionMarker(line: unknown): string | null;
export declare function captionMarkdownForBlock(block: { type?: string; lang?: string; caption?: string } | null | undefined): string;
