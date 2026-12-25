export interface OverallCalendarTable { id: string; name?: string; defs: any[]; rows: any[]; }
export interface OverallCalendarSource extends OverallCalendarTable { dateFields: any[]; }
export interface OverallCalendarEvent {
  sourceIndex: number;
  sourceTableId: string;
  sourceTableName: string;
  start: string;
  end: string;
  time: string;
  isRange: boolean;
  title: string;
  fieldKey: string;
  fieldLabel: string;
  fieldIndex: number;
  row: any;
  page?: string | null;
  [key: string]: any;
}
export declare function overallCalendarSources(tables: OverallCalendarTable[]): OverallCalendarSource[];
export declare function buildOverallCalendarEvents(sources: OverallCalendarSource[]): OverallCalendarEvent[];
export declare function filterOverallCalendarEvents(events: OverallCalendarEvent[], hiddenSourceIds: Set<string> | Iterable<string>, hiddenDateFields?: Map<string, Set<string>> | Record<string, string[] | Set<string>> | null): OverallCalendarEvent[];
