export interface RowValueDef {
  key?: string;
  label?: string;
}

/** Read a row's value for a column def (prefers label, falls back to key), or a raw property name. */
export function rowValue(row: Record<string, any> | null | undefined, def: RowValueDef | string | null | undefined): any;
