export interface HomePinEntry { kind: "page" | "database" | "row"; id: string; table_id?: string; }
export interface HomeConfig {
  enabled: boolean;
  show_recent: boolean;
  show_dates: boolean;
  show_insights: boolean;
  show_pinned: boolean;
  pinned: HomePinEntry[];
}
export declare const HOME_DATE_PAST_DAYS: number;
export declare const HOME_DATE_FUTURE_DAYS: number;
export declare const HOME_RECENT_LIMIT: number;
export declare function normalizeHomeConfig(raw: unknown): HomeConfig;
export declare function homePinKey(entry: unknown): string;
export declare function isPinnedToHome(config: unknown, entry: unknown): boolean;
export declare function toggleHomePin(config: unknown, entry: any): HomeConfig;
export declare function homeRelativeTime(ts: unknown, now?: number): string;
export declare function homePageSubtype(pageData: unknown): "slides" | "drawing" | "page";
export declare function buildHomeModel(input?: any): {
  recent: any[];
  pinned: any[];
  upcoming: any[];
  insights: { pages: number; databases: number; rows: number; columns: number; drawings: number; slides: number; mediaFiles: number; mediaBytes: number };
};
