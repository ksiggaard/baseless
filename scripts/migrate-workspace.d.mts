export interface MigrateOptions {
  root: string | null;
  apply: boolean;
  backup: boolean;
  help: boolean;
}
export declare function parseMigrateOptions(argv: string[]): MigrateOptions;
export declare function main(argv?: string[]): number;
