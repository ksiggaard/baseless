export interface ExcalidrawImportResult {
  scene: import("./drawing-model.js").DrawingScene;
  skipped: number;
}
export function excalidrawToDrawing(input: unknown): ExcalidrawImportResult | null;
export function drawingToExcalidraw(scene: unknown): { type: "excalidraw"; version: number; source: string; elements: any[]; appState: Record<string, unknown>; files: Record<string, unknown> };
export function serializeExcalidraw(scene: unknown): string;
