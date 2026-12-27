export declare const FORMULA_KEYWORDS: Set<string>;
export declare const FORMULA_FUNCTIONS: Set<string>;
export declare const FORMULA_DOC_SECTIONS: Array<{ title: string; items: Array<{ syntax: string; text: string }> }>;
export declare function highlightFormula(expr: unknown, defs?: any[]): string;
