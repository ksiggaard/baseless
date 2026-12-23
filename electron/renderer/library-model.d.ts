export interface LibraryFilter { id: "all" | "parentless" | "unreferenced"; label: string; }
export declare function libraryFilters(): LibraryFilter[];
export declare function filterLibraryElements<T extends { title?: string | null; id: string; parentless?: boolean; unreferenced?: boolean }>(elements: T[] | null | undefined, opts?: { filter?: string; query?: string }): T[];
export declare function sortLibraryElements<T extends { title?: string | null; id: string }>(elements: T[] | null | undefined): T[];
export declare function formatLibraryDate(iso: string | null | undefined): string;

export declare function libraryTabs(aiEnabled: boolean): { id: "pages" | "ai"; label: string }[];
