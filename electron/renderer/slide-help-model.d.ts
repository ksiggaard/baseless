export interface SlideSyntaxHelpItem {
  syntax: string;
  text: string;
}
export interface SlideSyntaxHelpSection {
  title: string;
  items: SlideSyntaxHelpItem[];
}
export declare const SLIDE_SYNTAX_EXAMPLE: string;
export declare const SLIDE_SYNTAX_HELP: SlideSyntaxHelpSection[];
