export interface AfterPackContext {
  electronPlatformName?: string;
  appOutDir?: string;
  packager?: { appInfo?: { productFilename?: string } };
  [key: string]: unknown;
}
export default function afterPack(context: AfterPackContext): Promise<void>;
