export interface SidebarSection { id: string; name: string; }
export declare function normalizeSections(raw: any): SidebarSection[];
export declare function filterSidebarElements<T extends { id: string; title?: string | null; parent_id?: string | null }>(elements: T[], query: string): T[];
export declare function partitionSidebar(elements: any[], sections: any[], query?: string): {
  favorites: any[];
  showFavorites: boolean;
  sections: Array<SidebarSection & { items: any[]; hasItems: boolean }>;
  pages: any[];
  showPages: boolean;
};
export declare function moveSection<T>(sections: T[], from: number, to: number): T[];
