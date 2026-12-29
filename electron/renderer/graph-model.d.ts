export interface GraphWindow {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}
export interface GraphExpression {
  source: string;
  rhs: string;
}
export interface ParsedGraphSource {
  window: GraphWindow;
  grid: boolean;
  expressions: GraphExpression[];
  errors: string[];
}
export interface CompiledGraphExpression {
  error: string;
  evaluate: (x: number) => number;
}
export interface GraphPoint {
  x: number;
  y: number;
}
export interface GraphCurve {
  source: string;
  rhs: string;
  color: string;
  segments: GraphPoint[][];
}
export interface SampledGraph {
  ok: boolean;
  window: GraphWindow;
  grid: boolean;
  expressions: GraphExpression[];
  curves: GraphCurve[];
  errors: string[];
}
export declare const GRAPH_COLORS: string[];
export declare const DEFAULT_GRAPH_WINDOW: GraphWindow;
export declare function compileGraphExpression(expr: string): CompiledGraphExpression;
export declare function evaluateGraphExpression(compiled: CompiledGraphExpression, x: number): number;
export declare function parseGraphSource(text: string): ParsedGraphSource;
export declare function graphZoomWindow(window: GraphWindow, factor: number): GraphWindow;
export declare function graphNiceStep(range: number, target?: number): number;
export declare function graphNiceTicks(min: number, max: number, target?: number): number[];
export declare function sampleGraph(source: string, options?: { samples?: number; zoom?: number }): SampledGraph;
