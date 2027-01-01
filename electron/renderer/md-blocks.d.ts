export interface ParsedBlock {
  type: string;
  text: string;
  checked?: boolean;
  depth?: number;
  lang?: string;
  line_numbers?: boolean;
  preview_only?: boolean;
  caption?: string;
  columns?: number;
  column?: number;
  column_group?: string;
  column_weight?: number;
  box_group?: string;
  box_variant?: string;
  box_title?: string;
}

export declare const EMPTY_PARAGRAPH_MARKER = "<!-- Space -->";
export declare function parseMarkdownBlocks(md: string): ParsedBlock[];
export declare function looksLikeMarkdown(text: string): boolean;
export declare function todoInputRule(text: string): { checked: boolean; text: string } | null;
export declare function parsedBlockToEditor(parsed: ParsedBlock): Record<string, unknown>;
export declare function parseBoxHeader(line: string): { variant: string; title: string };
