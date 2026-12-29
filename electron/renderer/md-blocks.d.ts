export interface ParsedBlock {
  type: string;
  text: string;
  checked?: boolean;
  depth?: number;
  lang?: string;
  line_numbers?: boolean;
  preview_only?: boolean;
  caption?: string;
}

export declare const EMPTY_PARAGRAPH_MARKER = "<!-- Space -->";
export declare function parseMarkdownBlocks(md: string): ParsedBlock[];
export declare function looksLikeMarkdown(text: string): boolean;
export declare function todoInputRule(text: string): { checked: boolean; text: string } | null;
