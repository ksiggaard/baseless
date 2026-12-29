export declare const PRESENTER_COMMANDS: string[];
export declare function presenterCommandFromKey(key: unknown): "next" | "prev" | "first" | "last" | "close" | null;
export interface PresenterState {
  pageId: string;
  pageTitle: string;
  index: number;
  stepIndex: number;
  slideCount: number;
  stepCount: number;
  notes: string;
  slideHtml: string;
  nextHtml: string;
  nextNotes: string;
  nextIndex: number | null;
  nextTitle: string;
  outline: Array<{ index: number; title: string }>;
  themeVars: Record<string, string>;
}
export declare function normalizePresenterState(raw: unknown): PresenterState;
export declare function presenterCounter(state: Partial<PresenterState>): string;
