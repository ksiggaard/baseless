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
  matchPositions?: number[];
}

export declare function fuzzyScore(query: string, text: string): FuzzyMatch | null;
export declare function rankResults(query: string, hits: FuzzyHit[]): FuzzyHit[];
