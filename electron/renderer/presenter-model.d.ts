export declare const PRESENTER_COMMANDS: string[];
export interface PresenterLayout { id: string; label: string; hint: string }
export declare const PRESENTER_LAYOUTS: PresenterLayout[];
export declare function normalizePresenterLayout(value: unknown): string;
export declare function presenterCommandFromKey(key: unknown): "next" | "prev" | "first" | "last" | "close" | null;
export interface PresenterState {
  pageId: string;
  pageTitle: string;
  index: number;
  stepIndex: number;
  slideCount: number;
  stepCount: number;
  notes: string;
  notesEditable: boolean;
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

export declare function applyNotesFormat(text: string, selectionStart: number, selectionEnd: number, action: string): { text: string; selectionStart: number; selectionEnd: number };
