export const SPREADSHEET_IMPORT_TYPES: string[];
export function cellString(value: any): string;
export function isBlankCell(value: any): boolean;
export function inferImportType(values: any[]): string;
export function buildImportConfig(sheet: any, existingDefs?: any[], opts?: any): any;
export function convertCellValue(raw: any, type: string): { value: any; problem: string | null };
export function buildImportPlan(sheet: any, config: any, existingDefs?: any[], existingRows?: any[]): any;
export function buildExportMatrix(tableData: any): any[][];
