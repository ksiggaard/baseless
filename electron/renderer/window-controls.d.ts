export type WindowControlsStyle = "baseless" | "windows" | "gnome" | "kde" | "mac";
export type WindowControlId = "min" | "max" | "close";
export declare const WINDOW_CONTROL_STYLES: readonly WindowControlsStyle[];
export declare function normalizeWindowControlsStyle(value: unknown): WindowControlsStyle;
export declare function resolveWindowControlsSide(
  value: unknown,
  platform?: string,
  style?: unknown,
): "left" | "right" | null;
export declare function canChooseWindowControlsSide(platform?: string): boolean;
export declare function drawsWindowControls(platform?: string, style?: unknown): boolean;
export declare function windowControlsOrder(style: unknown, side: "left" | "right" | null): WindowControlId[];
