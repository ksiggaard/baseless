import type { DrawingScene } from "./renderer/drawing-model.js";
export declare function buildAiDrawing(spec?: Record<string, any>): {
  scene: DrawingScene;
  nodeCount: number;
  connectionCount: number;
  skippedConnections: Array<{ from: string; to: string; reason: string }>;
};
