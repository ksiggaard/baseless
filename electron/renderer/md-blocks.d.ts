export interface ParsedBlock {
  type: string;
  text: string;
  checked?: boolean;
  depth?: number;
  lang?: string;
}

export declare function parseMarkdownBlocks(md: string): ParsedBlock[];
export declare function looksLikeMarkdown(text: string): boolean;
export declare function todoInputRule(text: string): { checked: boolean; text: string } | null;
