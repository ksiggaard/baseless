export declare const AUDIO_RECORDING_BITS_PER_SECOND: number;
export declare function parseAudioLine(text: unknown): { path: string } | null;
export declare function formatAudioLine(path: unknown): string;
export declare function formatAudioTime(seconds: unknown): string;
export declare function chooseAudioRecordingFormat(isSupported?: (mime: string) => boolean): { mime: string; extension: string };
export declare function audioRecordingFilename(format: { extension?: string } | null | undefined, now?: number): string;
export declare function audioWaveformBars(values: ArrayLike<number>, bars?: number): number[];
export declare function audioSpectrogramColumn(freqData: ArrayLike<number>, rows?: number): number[];
export declare function audioSpectrogramColor(value: unknown): [number, number, number];
