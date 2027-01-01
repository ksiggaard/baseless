export interface LogWriter {
  write(level: string, source: string, message: unknown, extra?: Record<string, unknown>): any;
  flushNow(): void;
  read(opts?: { levels?: string | string[]; days?: number; limit?: number; query?: string }): { entries: any[]; total: number; files: string[]; dir: string };
  clear(): void;
  prune(at?: number): void;
  onChange(fn: () => void): () => void;
  dirInfo(): { dir: string; exists: boolean; files: number; bytes: number; retentionDays: number };
  readonly dir: string;
}
export declare function createLogWriter(dir: string, opts?: { now?: () => number; appVersion?: string; platform?: string; workspace?: () => string; retentionDays?: number }): LogWriter;
