export interface SpreadsheetSheet {
  name: string;
  rows: Array<Array<string | number | boolean | null>>;
}
export function parseSpreadsheetBuffer(buffer: Buffer): { sheets: SpreadsheetSheet[] };
export function readSpreadsheetFile(filePath: string): { format: string; sheets: SpreadsheetSheet[] };
export function writeSpreadsheetFile(filePath: string, payload: { format?: string; sheets?: SpreadsheetSheet[] }): { ok: boolean; path: string; format: string };
