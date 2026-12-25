export interface OmarchySchemeSet {
  general: Record<string, any> & { id: string; name: string; dark: boolean };
  code: Record<string, any> & { id: string; name: string };
}
export declare function parseOmarchyColors(text: string): Record<string, string>;
export declare function omarchyThemeSchemes(colors: Record<string, string> | null | undefined): OmarchySchemeSet | null;
