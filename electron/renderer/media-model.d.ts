export interface MediaReference {
  kind: string;
  id?: string;
  title?: string;
  context?: string;
  count?: number;
}

export interface MediaItem {
  path: string;
  name?: string;
  kind?: string;
  mime?: string;
  size?: number;
  local?: boolean;
  remote?: boolean;
  orphan?: boolean;
  reference_count?: number;
  references?: MediaReference[];
}

export declare const MEDIA_VIEW_MODES: Array<{ id: string; label: string }>;
export declare function normalizeMediaViewMode(value: unknown): "cards" | "list";
export declare const MEDIA_KIND_FILTERS: Array<{ id: string; label: string }>;
export declare function mediaContextLabel(context: string): string;
export declare function mediaKindLabel(kind: string): string;
export declare function mediaDisplayName(item: string | MediaItem): string;
export declare function filterMediaItems(items: MediaItem[], options?: { query?: string; kind?: string; filter?: string }): MediaItem[];
export declare function summarizeMedia(items: MediaItem[]): { total_count: number; total_bytes: number; orphan_count: number; orphan_bytes: number; remote_count: number };
