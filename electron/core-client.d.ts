export declare class CoreClient {
  constructor(opts: { root: string; index?: string; bin: string });
  start(): this;
  request(cmd: string, args?: Record<string, unknown>): Promise<any>;
  stop(): void;
}
export declare function coreBinCandidates(opts?: {
  appDir: string;
  env?: Record<string, string | undefined>;
  platform?: string;
  resourcesPath?: string;
  packaged?: boolean;
}): string[];
export declare function resolveCoreBin(appDir: string, packaged?: boolean): string;
