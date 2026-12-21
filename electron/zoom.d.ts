export const MIN_ZOOM: number;
export const MAX_ZOOM: number;
export const ZOOM_STEPS: readonly number[];

export interface ZoomInput {
  type?: string;
  key?: string;
  control?: boolean;
  meta?: boolean;
  alt?: boolean;
}

export function normalizeZoomFactor(raw: unknown): number;
export function zoomAction(input: ZoomInput | null | undefined, platform?: string): "in" | "out" | "reset" | null;
export function nextZoomFactor(current: number, action: "in" | "out" | "reset" | string): number;
export function readZoomFactor(file: string): number;
export function writeZoomFactor(file: string, factor: number): number;
