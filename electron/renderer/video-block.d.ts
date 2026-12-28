export declare const VIDEO_RECORDING_BITS_PER_SECOND: number;
export declare const VIDEO_RECORDING_AUDIO_BITS_PER_SECOND: number;
export declare function parseVideoLine(text: unknown): { path: string } | null;
export declare function formatVideoLine(path: unknown): string;
export declare function chooseVideoRecordingFormat(isSupported?: (mime: string) => boolean): { mime: string; extension: string };
export declare function base64PayloadFromDataUrl(dataUrl: unknown): string;
export declare function videoRecordingFilename(format: { extension?: string }, now?: number): string;
