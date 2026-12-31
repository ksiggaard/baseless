export function createWebShareServer(opts: { core: { request(cmd: string, args?: any): Promise<any> }; getRoot: () => string | null; configFile: string; onChange?: (state: any) => void }): {
  start(opts?: any): Promise<any>;
  stop(reason?: string): void;
  addShare(opts: any): Promise<any>;
  removeShare(token: string): boolean;
  listShares(): any[];
  getState(): any;
  setPassword(password: string): any;
  getConfig(): any;
  getServer(): any;
  quizState(token: string, host?: boolean): any;
  quizCommand(token: string, command: string): any;
  quizTick(token: string, nowMs?: number): boolean;
  setWorkspaceShare(token: string, patch?: any): Promise<any>;
  setItemPermission(token: string, id: string, permission: string): any;
  listAddresses(): any[];
};
export function qrSvgFor(url: string): string;
