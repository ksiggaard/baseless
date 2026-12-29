export interface LibraryViewContext {
  el: (...args: any[]) => any;
  state: any;
  render: () => void;
  workspaceReadonly: () => boolean;
  api: any;
  showToast: (message: string) => void;
  confirmDialog: (opts: Record<string, unknown>) => Promise<boolean>;
  renderIconEl: (...args: any[]) => any;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  openElement: (kind: string, id: string, opts?: Record<string, unknown>) => Promise<unknown>;
}

/** Render the Library view (page/database list or AI workspace tab). */
export function renderLibraryView(ctx: LibraryViewContext): any;
