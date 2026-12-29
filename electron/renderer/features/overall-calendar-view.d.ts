export interface OverallCalendarViewContext {
  el: (...args: any[]) => any;
  state: any;
  render: () => void;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
  openCalendarGotoDialog: (viewYM: { year: number; month: number }, onPick: (next: { year: number; month: number }) => void) => void;
}

/** Render the top-level Overall Calendar view. */
export function renderOverallCalendarView(ctx: OverallCalendarViewContext): any;
