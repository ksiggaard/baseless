export interface SlidePopoverRect { left: number; top: number; width: number; height: number }
export interface SlidePopoverPlacement {
  left: number;
  top: number;
  maxHeight: number;
  placement: "left" | "right" | "above" | "below" | "floating";
}
export declare function rectsOverlap(a: unknown, b: unknown, gap?: number): boolean;
export declare function chooseSlideSettingsPlacement(input?: {
  popover?: { width?: number; height?: number } | null;
  anchor?: { left?: number; top?: number; right?: number; bottom?: number; width?: number; height?: number } | null;
  preview?: { left?: number; top?: number; right?: number; bottom?: number; width?: number; height?: number } | null;
  viewport?: { width?: number; height?: number } | null;
  gap?: number;
  margin?: number;
}): SlidePopoverPlacement;
