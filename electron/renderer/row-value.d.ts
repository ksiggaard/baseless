import type { RowValueDef, TableRow } from "../protocol-types.js";

export type { RowValueDef };

/** Read a row's value for a column def (prefers label, falls back to key), or a raw property name. */
export function rowValue(
  row: TableRow | Record<string, unknown> | null | undefined,
  def: RowValueDef | string | null | undefined,
): unknown;
