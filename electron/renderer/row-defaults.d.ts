export declare function inferFilterDefaults(filter: any, defs: any[]): Record<string, any>;
export declare function inferGroupDefaults(groupBy: any, group: any, defs: any[]): Record<string, any>;
export declare function inferNewRowFields(input?: {
  filter?: any;
  groupBy?: any;
  group?: any;
  defs?: any[];
  fields?: Record<string, any>;
}): Record<string, any>;
