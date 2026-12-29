export interface FuzzyMatch {
  score: number;
  positions: number[];
}

export interface FuzzyHit {
  kind: string;
  id: string;
  title?: string | null;
  icon?: string | null;
  icon_image?: string | null;
  icon_color?: string | null;
  path?: string | null;
  snippet?: string;
  score?: number;
  titleScore?: number | null;
  rankBoost?: number;
  matchPositions?: number[];
  favorite?: boolean;
  parent_id?: string | null;
  parent_title?: string | null;
}

export declare function fuzzyScore(query: string, text: string): FuzzyMatch | null;
export declare function rankResults(query: string, hits: FuzzyHit[], options?: { recentIds?: string[]; favoriteIds?: string[] }): FuzzyHit[];
export declare function highlightMatchSegments(text: string, query: string): { text: string; match: boolean }[];
export declare function orderEmptyHits(hits: FuzzyHit[], options?: { recentIds?: string[]; favoriteIds?: string[] }): FuzzyHit[];
