import type { DrawingScene } from "./drawing-model.js";
export interface DrawingSvgOptions {
  view?: { x: number; y: number; w: number; h: number };
  exportMode?: boolean;
  selectedId?: string | null;
  selectedIds?: Array<string> | Set<string>;
  resolveLink?: (kind: string, target: string) => { title?: string; icon?: string | null } | null;
  palette?: Array<{ id: string; hex: string; label?: string }> | string;
  ink?: string;
  background?: string;
  cropFrame?: { x: number; y: number; w: number; h: number } | null;
}
export declare function svgExportBounds(scene: DrawingScene): { x: number; y: number; w: number; h: number };
export declare function renderDrawingSvg(scene: DrawingScene, opts?: DrawingSvgOptions): string;
