import type { DrawingScene } from "./drawing-model.js";
export interface DrawingView { x: number; y: number; w: number; h: number; }
export declare const DRAWING_DEFAULT_VIEW: Readonly<DrawingView>;
export declare const DRAWING_MIN_VIEW_WIDTH: number;
export declare const DRAWING_MAX_VIEW_WIDTH: number;
export declare function drawingZoomPercent(view: DrawingView | null | undefined): number;
export declare function resetDrawingView(): DrawingView;
export declare function zoomDrawingView(view: DrawingView, factor: number, anchor?: { x: number; y: number } | null): DrawingView;
export declare function fitDrawingView(bounds: { x: number; y: number; w: number; h: number } | null, aspect?: number, padding?: number): DrawingView;
export declare function selectionBounds(scene: DrawingScene, ids: Iterable<string> | null | undefined): { x: number; y: number; w: number; h: number } | null;
