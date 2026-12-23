export interface DrawingElement {
  id: string;
  type: string;
  x?: number; y?: number; w?: number; h?: number;
  points?: number[][];
  from?: { id?: string; side?: string; x?: number; y?: number };
  to?: { id?: string; side?: string; x?: number; y?: number };
  target?: string;
  kind?: string;
  label?: string;
  text?: string;
  fontSize?: number;
  fontWeight?: string;
  stroke?: string;
  fill?: string;
  strokeWidth?: number;
  [key: string]: any;
}
export interface DrawingScene { v: number; type: "drawing"; elements: DrawingElement[]; }
export interface DrawingAnchor { id?: string; side?: string; x?: number; y?: number; }
export declare const DRAWING_SCHEMA_VERSION: number;
export declare function emptyDrawing(): DrawingScene;
export declare function addShape(scene: DrawingScene, type: "rect" | "ellipse" | "diamond", opts?: Record<string, any>): DrawingElement;
export declare function addText(scene: DrawingScene, opts?: Record<string, any>): DrawingElement;
export declare function addFreehand(scene: DrawingScene, opts?: Record<string, any>): DrawingElement;
export declare function addArrow(scene: DrawingScene, opts?: Record<string, any>): DrawingElement;
export declare function addLine(scene: DrawingScene, opts?: Record<string, any>): DrawingElement;
export declare function setConnectorEndpoint(scene: DrawingScene, id: string, end: string, anchor: Record<string, any>): boolean;
export declare function addLink(scene: DrawingScene, opts?: Record<string, any>): DrawingElement;
export declare function getElement(scene: DrawingScene, id: string): DrawingElement | null;
export declare function anchorPoint(el: DrawingElement, side?: string, toward?: { x: number; y: number } | null): { x: number; y: number };
export declare function resolveArrow(scene: DrawingScene, arrow: DrawingElement): { x1: number; y1: number; x2: number; y2: number };
export declare function elementBounds(scene: DrawingScene | null, elOrId: DrawingElement | string): { x: number; y: number; w: number; h: number };
export declare function elementWorldBounds(scene: DrawingScene | null, elOrId: DrawingElement | string): { x: number; y: number; w: number; h: number };
export declare function normalizeRotation(deg: number): number;
export declare function isShapeType(type: string): boolean;
export declare function wrapDrawingText(text: string, maxWidth: number, fontSize?: number): string[];
export declare function shapeTextLayout(el: DrawingElement): { text: string; fontSize: number; fontWeight: string; lineHeight: number; padding: number; maxWidth: number; lines: string[]; textHeight: number; requiredHeight: number };
export declare function fitShapeText(el: DrawingElement): boolean;
export declare function setShapeText(scene: DrawingScene, id: string, text: string, opts?: { fontSize?: number; fontWeight?: string }): boolean;
export declare function setRotation(scene: DrawingScene, id: string, rotation: number): boolean;
export declare function resizeElementFromHandle(scene: DrawingScene, id: string, handle: string, point: { x: number; y: number }, start?: Record<string, any> | null): boolean;
export declare function moveElement(scene: DrawingScene, id: string, dx: number, dy: number): boolean;
export declare function resizeElement(scene: DrawingScene, id: string, box: { x: number; y: number; w: number; h: number }): boolean;
export declare function deleteElement(scene: DrawingScene, id: string): boolean;
export declare function hitTest(scene: DrawingScene, x: number, y: number, tolerance?: number): DrawingElement | null;
export declare function canonicalScene(scene: DrawingScene): DrawingScene;
export declare function serializeDrawingBlock(scene: DrawingScene): string;
export declare function parseDrawingBlock(text: string): DrawingScene | null;
