export type RowTemplate = {
  id: string;
  name: string;
  title: string;
  default: boolean;
  properties: Record<string, unknown>;
};
export declare function tableTemplates(data: { templates?: RowTemplate[] } | null | undefined): RowTemplate[];
export declare function defaultTemplate(data: { templates?: RowTemplate[] } | null | undefined): RowTemplate | null;
export declare function newRowArgs(tableId: string, fields?: Record<string, unknown>, templateId?: string): { tableId: string; fields: Record<string, unknown>; templateId?: string };
export declare function templateSummary(tpl: RowTemplate | null | undefined, defs?: Array<{ key?: string; label?: string }>): string;
export declare function templatePresetPatch(current: Record<string, unknown> | null | undefined, overrides?: Record<string, unknown>): Record<string, unknown>;
