export interface ScrollAnchorRow { uid: string | number; top: number; bottom: number; }
export interface ScrollAnchor { uid: string; offset: number; }
export declare function pickScrollAnchor(rows: ScrollAnchorRow[] | null | undefined, viewportTop: number, viewportBottom: number): ScrollAnchor | null;
export declare function scrollTopForAnchor(input: { scrollTop: number; currentOffset: number; anchorOffset: number; maxScroll: number }): number;
