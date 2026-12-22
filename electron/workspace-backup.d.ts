export declare function backupStamp(now?: Date): string;
export declare function backupWorkspace(
  root: string,
  opts?: { now?: Date; copy?: (src: string, dest: string, opts?: unknown) => unknown },
): { ok: true; path: string } | { ok: false; error: string };
