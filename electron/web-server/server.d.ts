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
  listAddresses(): any[];
};
