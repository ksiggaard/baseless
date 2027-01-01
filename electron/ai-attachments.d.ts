export declare const MAX_AI_ATTACHMENTS: number;
export declare const MAX_AI_ATTACHMENT_BYTES: number;
export interface AiAttachment { name: string; mime: string; data: string }
export declare function parseDataUrl(url: unknown): { mime: string; data: string } | null;
export declare function normalizeAttachment(raw: any): AiAttachment | null;
export declare function normalizeAttachments(list: any): AiAttachment[];
export declare function attachmentFromDataUrl(dataUrl: unknown, name?: string): AiAttachment | null;
export declare function attachmentFromBase64(base64: unknown, mime: unknown, name?: string): AiAttachment | null;
export declare function attachmentDataUrl(att: any): string;
export declare function imagePathsFromBlocks(blocks: any): Array<{ path: string; alt: string }>;
export declare function mimeFromName(name: unknown): string;
