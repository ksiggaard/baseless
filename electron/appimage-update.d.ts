export declare function appImageTarget(env?: Record<string, string | undefined> | null): string | null;
export declare function installAppImageUpdate(opts: { target?: string | null; downloaded?: string | null }): { ok: true; target: string } | { ok: false; error: string };
export declare function relaunchPlan(env?: Record<string, string | undefined> | null): { execPath: string; args: string[] } | null;
