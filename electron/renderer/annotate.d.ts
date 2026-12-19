export declare const LAYER_KINDS: string[];

export interface AnnotationLayer {
  id?: string;
  kind: "rect" | "ellipse" | "line" | "arrow" | "pen" | "text";
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  points?: [number, number][];
  text?: string;
  size?: number;
  color?: string;
  stroke?: number;
  bend?: number;
  rot?: number;
  bold?: boolean;
  italic?: boolean;
  mono?: boolean;
}

export declare function clamp01(n: number | string): number;
export declare function clampPoint(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): { x: number; y: number };
export declare function strokePx(stroke: number, w?: number, h?: number): number;
export declare function layerBounds(layer: AnnotationLayer): { x0: number; y0: number; x1: number; y1: number };
export declare function hitTestLayer(layer: AnnotationLayer, px: number, py: number, tol?: number): boolean;
export declare function arrowHeadPoints(x0: number, y0: number, x1: number, y1: number, size: number): [[number, number], [number, number]];
export declare function drawLayers(ctx: CanvasRenderingContext2D, layers: AnnotationLayer[], w: number, h: number): void;
export declare function wrapText(ctx: { measureText(t: string): { width: number } }, text: string, maxWidth: number): string[];
export declare function textFont(layer: Partial<AnnotationLayer>, sizePx: number): string;
export declare function drawTextLayer(ctx: CanvasRenderingContext2D, layer: Partial<AnnotationLayer>, px: number, py: number, sizePx: number, w: number, h: number): void;

export declare function linePoints(layer: AnnotationLayer, samples?: number): [number, number][];
export declare function lineMidpoint(layer: AnnotationLayer): [number, number];
export declare function lineEndTangent(layer: AnnotationLayer): [number, number, number];
export declare function curveArrowHeadPoints(layer: AnnotationLayer, size: number): [[number, number], [number, number]];
export declare function rotatePoint(px: number, py: number, cx: number, cy: number, angle: number): [number, number];
export declare function resizeLayerFromHandle(layer: AnnotationLayer, orig: AnnotationLayer, which: string, dx: number, dy: number): void;
export declare function resizeRotatedLayer(layer: AnnotationLayer, orig: AnnotationLayer, which: string, dx: number, dy: number): void;
