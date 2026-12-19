export interface PageHistory {
  canUndo(): boolean;
  canRedo(): boolean;
  current(): any;
  record(next: any, opts?: { coalesce?: number; now?: number }): void;
  undo(): any;
  redo(): any;
  clear(): void;
}
export declare function createHistory(limit?: number): PageHistory;
