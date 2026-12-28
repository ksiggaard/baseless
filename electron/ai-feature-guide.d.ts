export interface AiFeatureGuideTopic { id: string; title: string; summary: string; }
export interface AiFeatureGuideSection { id: string; title: string; summary: string; content: string; }
export declare const AI_FEATURE_GUIDE_TOPICS: AiFeatureGuideTopic[];
export declare const AI_FEATURE_GUIDES: Record<string, string>;
export declare function featureGuideTopicIds(): string[];
export declare function featureGuideFor(input?: string | string[] | { topics?: string[]; topic?: string }): { sections: AiFeatureGuideSection[]; unknown: string[] };
export declare function buildFeatureGuideIndex(): string;
