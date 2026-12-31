export interface LinkMeta {
  title: string;
  description: string;
  site: string;
  image: string;
  videoId?: string;
  fill?: string;
  start?: string;
  end?: string;
}

export interface LinkBlockData {
  style: "card" | "url" | "title" | "embed";
  url: string;
  meta: LinkMeta;
}

export declare function isSingleUrl(text: string): string | null;
export declare function youtubeId(url: string): string | null;
export declare function parseLinkLine(text: string): LinkBlockData | null;
export declare function formatLinkLine(input: { style: string; url: string; meta?: Partial<LinkMeta> }): string;

export declare function parseYouTubeTime(value: unknown): number | null;
export declare function formatYouTubeTime(value: unknown): string;
export declare function youtubeRangeFromUrl(url: string): { start: number | null; end: number | null };
export declare function youtubeEmbedSrc(origin: string, videoId: string, opts?: { start?: unknown; end?: unknown; meta?: Partial<LinkMeta>; url?: string }): string;
