export interface HomeViewContext {
  el: (...args: any[]) => any;
  renderIconEl: (...args: any[]) => any;
  state: any;
  workspaceReadonly: () => boolean;
  createElement: (kind: string, opts?: Record<string, unknown>) => Promise<unknown>;
  openFuzzyFinder: (opts?: Record<string, unknown>) => void;
  loadHome: (opts?: { silent?: boolean }) => Promise<unknown>;
  openWorkspaceView: () => void;
  toggleHomePinEntry: (entry: Record<string, unknown>) => Promise<unknown>;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
}

/** Render the dynamic Workspace Home overview with injected shell callbacks. */
export function renderHomeView(ctx: HomeViewContext): any;
