export declare const AI_FEATURE_GUIDE_JSON_PATH: string;
export declare function buildAiFeatureGuideData(): {
  index: string;
  topics: Array<{ id: string; title: string; summary: string; content: string }>;
};
export declare function renderAiFeatureGuideJson(): string;
