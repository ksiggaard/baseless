export type InlineFormatAction = "bold" | "italic" | "underline" | "strike" | "highlight" | "color" | "clear";
export declare const INLINE_FORMAT_SHORTCUTS: Array<{ kind: InlineFormatAction; keys: string; label: string }>;
export declare function inlineFormatAction(e: Partial<KeyboardEvent> | null | undefined): InlineFormatAction | null;
