export type MacUpdateRun = (cmd: string, args: string[]) => unknown;

export declare function macAppBundlePath(execPath?: string | null): string | null;
export declare function macRelaunchPlan(execPath?: string | null): { execPath: string; args: string[] } | null;
export declare function installMacUpdate(opts?: {
  targetApp?: string | null;
  downloaded?: string | null;
  run?: MacUpdateRun;
  platform?: string;
  tmpRoot?: string;
}): { ok: true; target: string } | { ok: false; error: string };
