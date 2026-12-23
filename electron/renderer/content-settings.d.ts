export type FileFormat = "images" | "audio" | "video" | "documents" | "other";
export interface ContentSettings {
  allow_emojis: boolean;
  allow_images: boolean;
  allow_cover_images: boolean;
  allow_icon_images: boolean;
  allow_icon_colors: boolean;
  allowed_file_formats: FileFormat[];
}
export declare const FILE_FORMATS: FileFormat[];
export declare const FILE_FORMAT_LABELS: Record<FileFormat, string>;
export declare const DEFAULT_CONTENT_SETTINGS: ContentSettings;
export declare function normalizeContentSettings(raw: unknown): ContentSettings;
export declare function fileFormatForName(name: string): FileFormat;
export declare function canStoreFile(settings: unknown, nameOrFormat: string): boolean;
