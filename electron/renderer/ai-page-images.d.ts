export declare function extractRemoteImageLines(markdown: unknown, opts?: { max?: number }): Array<{ line: number; alt: string; url: string }>;
export declare function replaceRemoteImageLines(markdown: unknown, replacements?: Array<{ line: number; markdown: string }>): string;
