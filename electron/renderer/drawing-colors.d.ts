export declare const DRAWING_COLOR_IDS: string[];
export declare const DRAWING_DEFAULT_INK: string;
export declare function drawingPalette(palette?: any): Array<{ id: string; label?: string; hex: string }>;
export declare function isDrawingColorId(ref: unknown): boolean;
export declare function mixHex(a: string, b: string, t: number): string;
export declare function resolveDrawingStroke(ref: unknown, palette?: any, ink?: string): string;
export declare function resolveDrawingFill(ref: unknown, palette?: any, ink?: string): string;

export declare function luminance(hex: string): number;
export declare function contrastRatio(a: string, b: string): number;
export declare function resolveShapeTextStroke(el: any, palette?: any, ink?: string): string;
