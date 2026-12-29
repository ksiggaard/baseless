export interface CreditsViewContext<El = any> {
  el: (tag: string, attrs?: Record<string, any>, ...children: any[]) => El;
  brandSvg: () => any;
  openExternal?: (url: string) => void;
  onBack: () => void;
}

/** Render the Credits view using an injected element builder and callbacks. */
export function renderCreditsView<El = any>(ctx: CreditsViewContext<El>): El;
