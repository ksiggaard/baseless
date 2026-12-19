export interface TocHeading {
  uid: any;
  level: number;
  text: string;
}

export declare function extractHeadings(blocks: Array<{ __uid?: any; type?: string; text?: string }> | null | undefined): TocHeading[];
export declare function activeHeadingIndex(tops: number[], thresholdY: number): number;
