export interface ViewTabItem {
  id: string | null;
  key: string;
  label: string;
  count: number | null;
  view: any;
  active: boolean;
}
export declare function viewTabItems(data: any, activeViewId?: string | null): ViewTabItem[];
export declare function shouldCollapseViewTabs(input?: { horizontal?: boolean; naturalWidth?: number; availableWidth?: number }): boolean;
