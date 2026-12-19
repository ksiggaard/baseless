export interface LinkMeta {
  title: string;
  description: string;
  site: string;
  image: string;
  videoId?: string;
  fill?: string;
}

export interface LinkBlockData {
  style: "card" | "url" | "title";
  url: string;
  meta: LinkMeta;
}

export declare function isSingleUrl(text: string): string | null;
export declare function youtubeId(url: string): string | null;
export declare function parseLinkLine(text: string): LinkBlockData | null;
export declare function formatLinkLine(input: { style: string; url: string; meta?: Partial<LinkMeta> }): string;
