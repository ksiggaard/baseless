export const SITE_SRC: string;
export const SITE_OUT: string;
export const REPO: string;
export function parseGuideCommands(guideMarkdown: string): Array<{ group: string; name: string; desc: string }>;
export function renderCommandsSection(guideMarkdown: string): string;
export function renderMarkdown(md: string): string;
export function parseDocHeader(md: string): { meta: Record<string, string>; body: string };
export function buildSite(outDir?: string, options?: { fetchRelease?: boolean }): Promise<string>;
