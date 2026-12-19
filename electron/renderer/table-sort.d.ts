export declare function sortTableRows<T extends Record<string, any>>(rows: T[], key: string | null, dir: "asc" | "desc" | null): T[];
export declare function nextSort(current: { key: string; dir: "asc" | "desc" } | null, key: string): { key: string; dir: "asc" | "desc" } | null;
