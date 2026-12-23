import type { DrawingScene } from "./drawing-model.js";
export interface DrawingSvgOptions {
  view?: { x: number; y: number; w: number; h: number };
  exportMode?: boolean;
  selectedId?: string | null;
  resolveLink?: (kind: string, target: string) => { title?: string; icon?: string | null } | null;
}
export declare function svgExportBounds(scene: DrawingScene): { x: number; y: number; w: number; h: number };
export declare function renderDrawingSvg(scene: DrawingScene, opts?: DrawingSvgOptions): string;
