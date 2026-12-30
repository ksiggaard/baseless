export interface CalendarDateConfig { dates: string[] | null; properties: string[]; show_property_names: boolean; }
export interface CalendarEvent {
  rowId: string;
  row: any;
  page: string | null;
  title: string;
  fieldKey: string;
  fieldLabel: string;
  fieldIndex: number;
  start: string;
  end: string;
  time: string;
  isRange: boolean;
  recurrence: { every: number; unit: string } | null;
  recurring?: boolean;
  value: string;
}
export interface CalendarDay { iso: string; day: number; inMonth: boolean; }
export declare const CALENDAR_DATE_TYPES: string[];
export declare function isCalendarDateType(type: unknown): boolean;
export declare function calendarDateFields(defs: any[]): any[];
export declare function normalizeCalendarConfig(raw: any): CalendarDateConfig | null;
export declare function effectiveCalendarDates(raw: any, defs: any[]): string[];
export declare function calendarCardProperties(raw: any, defs: any[]): any[];
export declare function calendarShowPropertyNames(raw: any): boolean;
export declare function parseCalendarDateValue(value: unknown): { start: string; end: string; time: string; isRange: boolean } | null;
export declare function isoDateParts(iso: unknown): { year: number; month: number; day: number } | null;
export declare function formatIsoDate(year: number, month: number, day: number): string;
export declare function addCalendarDays(iso: string, delta: number): string;
export declare function recurrenceOccurrenceForDay(ev: any, iso: string): { start: string; end: string; index: number } | null;
export declare function todayIso(now?: Date | number): string;
export declare function calendarDateValueForDay(iso: unknown, format?: string): string | null;
export declare function calendarMonthLabel(year: number, month: number): string;
export declare function calendarWeekdayLabels(weekStart?: number): string[];
export declare function shiftCalendarMonth(year: number, month: number, delta: number): { year: number; month: number };
export declare function calendarEventMonthKeys(events: Array<{ start?: string; end?: string }>): Set<number>;
export declare function adjacentEventMonth(events: Array<{ start?: string; end?: string; recurrence?: any }>, year: number, month: number, direction: number): { year: number; month: number } | null;
export declare function normalizeCalendarMonthInput(yearValue: unknown, monthValue: unknown): { year: number; month: number } | null;
export declare function monthGrid(year: number, month: number, weekStart?: number): CalendarDay[][];
export declare function calendarEventsFromRow(row: any, def: any, fieldIndex?: number, titleLabel?: string): CalendarEvent | null;
export declare function buildCalendarEvents(rows: any[], defs: any[], selectedKeys: string[]): CalendarEvent[];
export declare function eventsForDay(events: CalendarEvent[], iso: string): CalendarEvent[];
export declare function agendaDaysForMonth(events: CalendarEvent[], year: number, month: number): Array<{ iso: string; day: number; events: CalendarEvent[] }>;
