export declare function normalizeArticleUrl(raw: unknown): string | null;
export declare function articleNeedsClarification(page: unknown): boolean;
export declare function articleTitle(page: unknown): string;
export declare function articleMarkdown(page: unknown, opts?: { includeImages?: boolean; maxImages?: number }): string;
