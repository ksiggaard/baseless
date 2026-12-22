export declare const AI_SHEET_BREAKPOINT: number;
export declare const AI_SHEET_MAX_FRACTION: number;
export declare const AI_SHEET_DEFAULT_FRACTION: number;
export declare function isNarrowAiViewport(width: number): boolean;
export declare function resolveAiPanelPlacement(setting: string | null | undefined, width: number): "right" | "bottom";
export declare function clampAiSheetHeight(height: number, viewportHeight: number): number;
export declare function aiSheetHeightToFraction(height: number, viewportHeight: number): number;
