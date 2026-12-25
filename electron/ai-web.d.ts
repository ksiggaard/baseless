export declare function decodeHtmlEntities(text: unknown): string;
export declare function parseBingRss(xml: unknown): Array<{ title: string; url: string; snippet: string }>;
export declare function parseBingNewsRss(xml: unknown): Array<{ title: string; url: string; snippet: string }>;
export declare function extractReadableText(html: unknown, opts?: { maxChars?: number }): { title: string; description: string; content: string; truncated: boolean };
export declare function isPrivateAddress(address: unknown): boolean;
export declare function validatePublicUrl(rawUrl: unknown, opts?: Record<string, any>): Promise<URL>;
export declare function searchWeb(query: unknown, opts?: Record<string, any>): Promise<{ query: string; results: Array<{ title: string; url: string; snippet: string }> }>;
export declare function fetchWebPage(rawUrl: unknown, opts?: Record<string, any>): Promise<{ url: string; title: string; description: string; content: string; truncated: boolean; contentType: string; images: Array<{ url: string; alt: string }>; links: Array<{ url: string; text: string }> }>;

export declare function extractPageAssets(html: unknown, baseUrl: unknown): { images: Array<{ url: string; alt: string }>; links: Array<{ url: string; text: string }> };
export declare function fetchWebImage(rawUrl: unknown, opts?: Record<string, any>): Promise<{ url: string; name: string; contentType: string; base64: string }>;
