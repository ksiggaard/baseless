export declare const MENU_MARGIN: number;
export declare const MENU_MAX_HEIGHT: string;
export declare function clampAxis(start: number, size: number, limit: number, margin?: number): number;
export declare function placeMenu(x: number, y: number, width: number, height: number, opts?: { vw?: number; vh?: number; margin?: number; gap?: number; anchorBottom?: number }): { left: number; top: number; placement: "below" | "above" };
export declare function makeScrollable(elv: HTMLElement | null | undefined): void;
export declare function fitMenuInViewport(elv: HTMLElement | null | undefined, opts?: { vw?: number; vh?: number; margin?: number; gap?: number; anchorTop?: number | null; anchorRight?: number; rightAligned?: boolean }): void;
