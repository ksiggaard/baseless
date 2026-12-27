export declare function methodsForType(type: string): Array<{ name: string; detail: string; returnType: string }>;
export declare function inferFormulaType(expr: string, defs?: any[]): string;
export declare function autocompleteFormula(expression: string, cursorPos: number, defs?: any[], opts?: { explicit?: boolean }): {
  context: { kind: string; receiverType?: string };
  from: number;
  to: number;
  items: Array<{ label: string; kind: string; detail: string; insertText: string; cursorOffset?: number; returnType?: string; typeLabel?: string }>;
};
export declare function indentFormula(value: string, start: number, end: number, outdent?: boolean, unit?: string): { value: string; start: number; end: number };
export declare function autoIndentEnter(value: string, start: number, end: number, unit?: string): { value: string; start: number; end: number };
