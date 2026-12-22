export declare function windowsInstallerArgs(): string[];
export declare function installWindowsUpdate(opts?: {
  installerPath?: string | null;
  platform?: string;
  run?: (cmd: string, args: string[], opts: Record<string, unknown>) => { unref?: () => void };
  env?: NodeJS.ProcessEnv;
}): { ok: true; path: string } | { ok: false; error: string };
