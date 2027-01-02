export const QUIZ_PAGE_TYPE: "quiz";
export const QUIZ_SETTINGS_LANG: "quiz";
export const QUIZ_ANSWER_DELIMITER: string;
export const DEFAULT_MEMORY_SHOW_TIME: number;
export interface QuizPageSettings {
  defaultTimeLimit: number;
  answerDelay: number;
  speedBonus: boolean;
  autoAdvance: boolean;
  autoAdvanceSeconds: number;
  scoring: "partial" | "all_or_nothing";
  sounds: boolean;
  intro: boolean;
  roundVote: boolean;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  theme: string;
  backgroundImage: string;
}
export interface QuizQuestionSettings {
  type?: "single" | "multiple" | "number" | "ordering" | "date" | "memory";
  askType?: "single" | "multiple" | "number" | "ordering" | "date";
  showTime?: number;
  items?: string[];
  precision?: "century" | "decade" | "year" | "month" | "day";
  answer?: number | string;
  round?: string;
  roundTime?: number;
  icon?: string;
  backgroundDim?: number;
  answer?: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  timeLimit?: number;
  answerDelay?: number;
  scoring?: "partial" | "all_or_nothing" | "proximity" | "closest" | "exact";
  points?: number;
  id?: string;
  explanation?: string;
  backgroundImage?: string;
  videoStart?: number;
  videoEnd?: number;
}
export interface QuizOption { id: string; text: string; correct: boolean }
export interface QuizOrderingItem { id: string; text: string; index: number }
export interface QuizParsedDate { year: number; month: number; day: number; ms: number }
export interface QuizOrderingResult { points: number; basePoints: number; correct: boolean; matched: number; hits: boolean[]; placed: boolean; totalCorrect: number; scoring: "exact" | "partial" }
export interface QuizDateResultRow { id: string; name: string; value: string | null; distance: number | null; distanceLabel?: string | null; winner: boolean; points: number; correct: boolean; matched: number }
export interface QuizDateResults { target: string | null; precision: QuizDatePrecision; tolerance: number; scoring?: "proximity" | "closest"; winnerIds: string[]; maxDistance: number; results: QuizDateResultRow[] }
export type QuizDatePrecision = "century" | "decade" | "year" | "month" | "day";
export interface QuizMedia { type: "image" | "video" | "audio" | "chart"; path?: string; url?: string; alt?: string; youtubeId?: string; start?: number; end?: number; config?: any; svg?: string; error?: string }
export interface QuizRoundStart { title: string; subtitle?: string; timeLimit: number; backgroundImage?: string; backgroundDim?: number | null; icon?: string; media?: QuizMedia[] }
export interface QuizRound { id: string; title: string; subtitle: string; timeLimit: number; manual: boolean; backgroundImage: string; backgroundDim: number | null; icon: string; promptBlocks?: any[]; media: QuizMedia[]; questionIndex: number | null }
export interface QuizQuestion {
  round?: string;
  roundStart?: QuizRoundStart;
  id: string;
  index: number;
  type: "single" | "multiple" | "number" | "ordering" | "date" | "memory";
  askType?: "single" | "multiple" | "number" | "ordering" | "date";
  showTime?: number;
  showBlocks?: any[];
  showText?: string;
  showMedia?: QuizMedia[];
  answer?: number | string | null;
  parsedDate?: QuizParsedDate | null;
  items?: QuizOrderingItem[];
  precision?: QuizDatePrecision;
  unit?: string;
  step?: number;
  min?: number | null;
  max?: number | null;
  thousands?: boolean;
  decimals?: number | null;
  input?: "stepper" | "slider";
  promptBlocks: any[];
  promptText: string;
  media: QuizMedia[];
  hasDelimiter: boolean;
  options: QuizOption[];
  correctCount: number;
  timeLimit: number;
  answerDelay: number;
  scoring: "partial" | "all_or_nothing" | "proximity" | "closest" | "exact";
  scoringOverride?: "" | "partial" | "all_or_nothing" | "proximity" | "closest" | "exact";
  points: number;
  explanation: string;
  backgroundImage: string;
  backgroundImageOverride: string;
  videoStart: number | null;
  videoEnd: number | null;
  videoStartOverride: number | null;
  videoEndOverride: number | null;
  valid: boolean;
  error: string;
}
export interface ParsedQuiz { settings: QuizPageSettings; questions: QuizQuestion[]; rounds: QuizRound[]; errors: string[]; warnings: string[] }
export interface QuizCheckQuestion { number: number; index: number; id: string; type: "single" | "multiple" | "number" | "ordering" | "date" | "memory"; askType?: string; showTime?: number; show?: string; showMediaTypes?: string[]; prompt: string; mediaTypes: string[]; options: { text: string; correct: boolean }[]; correctCount: number; answer?: number | string | null; target?: string; unit?: string; step?: number; min?: number | null; max?: number | null; hasDelimiter: boolean; timeLimit: number; answerDelay: number; scoring: string; points: number; valid: boolean; error: string }
export interface QuizCheckResult { isQuiz: boolean; valid: boolean; ready: boolean; questionCount: number; errors: string[]; warnings: string[]; questions: QuizCheckQuestion[]; settings: QuizPageSettings }
export interface QuizScoreResult { points: number; basePoints: number; correct: boolean; matched: number; totalCorrect: number; selected: number; wrong: number }
export const DEFAULT_QUIZ_PAGE_SETTINGS: Readonly<QuizPageSettings>;
export function isQuizPageData(data: any): boolean;
export function isQuizSettingsBlock(block: any): boolean;
export function normalizeQuizPageSettings(properties?: any): QuizPageSettings;
export function normalizeQuizQuestionSettings(raw?: any): QuizQuestionSettings;
export function parseQuizSettingsBlock(block: any): QuizQuestionSettings | null;
export function serializeQuizQuestionSettings(settings: any): string;
export function splitQuestions(blocks: any[]): any[][];
export function promptTextFromBlocks(blocks: any[]): string;
export function numberGuessHint(question: any): string;
export function splitPromptBlocks(blocks: any[]): { lead: string[]; rest: string[]; text: string };
export function questionMediaFromBlocks(blocks: any[]): QuizMedia[];
export function enrichQuizMedia(quiz: ParsedQuiz, loadTable: (tableId: string) => Promise<any>): Promise<ParsedQuiz>;
export function parseQuizPage(pageData?: any): ParsedQuiz;
export function checkQuizPage(pageData?: any): QuizCheckResult;
export function quizAnswerExpectation(question?: any): { kind: "single" | "multiple" | "none" | "number" | "ordering" | "date"; badge: string; instruction: string };
export function quizAskType(question?: any): "single" | "multiple" | "number" | "ordering" | "date";
export function quizIntroMeta(question?: any): { kind: "single" | "multiple" | "none" | "number"; icon: string; title: string; hint: string };
export function formatGuessNumber(value: any, opts?: { thousands?: boolean; decimals?: number | null; unit?: string }): string;
export function numberSliderRange(question?: any): { min: number; max: number; step: number };
export function scoreNumberGuesses(question: QuizQuestion, guesses: Array<{ id: string; name?: string; value: number }>, pageSettings?: Partial<QuizPageSettings>, remainingRatio?: number, perGuess?: (id: string) => { at?: number; startedAt?: number; deadlineAt?: number } | null): { target: number | null; winnerIds: string[]; results: Array<{ id: string; name: string; value: number; distance: number | null; winner: boolean; points: number; correct: boolean; matched: number }> };
export function defaultTextAnswerDelay(promptText?: any): number;
export function renderQuizPromptHtml(text: any): string;
export function updateQuestionSettings(blocks: any[], index: number, patch?: Record<string, any>): any[];
export function questionGroupIndex(blocks: any[], questionIndex: number): number;
export function updateQuestionSettingsByQuestion(blocks: any[], questionIndex: number, patch?: Record<string, any>): any[];
export function moveQuestion(blocks: any[], index: number, delta: number): any[];
export function updateRoundSettings(blocks: any[], questionIndex: number, patch?: Record<string, any>): any[];
export function updateRoundSettingsAt(blocks: any[], groupIndex: number, patch?: Record<string, any>): any[];
export function removeQuestion(blocks: any[], index: number): any[];
export function isRoundSettings(block: any): boolean;
export function insertRoundSeparator(blocks: any[], title?: string, opts?: { beforeIndex?: number; afterIndex?: number; appendAtEnd?: boolean; roundTime?: number; backgroundImage?: string; backgroundDim?: number; icon?: string }): any[];
export function shuffleQuestionAnswers(blocks: any[], random?: () => number): any[];
export function defaultQuizBlocks(): any[];
export function isQuizAnswerDelimiter(block: any): boolean;
export function blocksToQuizMarkdown(blocks: any[]): string;
export function quizMarkdownToBlocks(markdown: string): any[];
export function scoreQuizAnswer(question: QuizQuestion, selectedIds: string[], remainingRatio?: number, pageSettings?: Partial<QuizPageSettings>): QuizScoreResult;

export const DATE_PRECISIONS: QuizDatePrecision[];
export const DATE_MIN_YEAR: number;
export const DATE_MAX_YEAR: number;
export function orderingItemIds(question: QuizQuestion): string[];
export function scoreOrderingAnswer(question: QuizQuestion, order: string[], remainingRatio?: number, pageSettings?: any): QuizOrderingResult;
export function datePrecisionUnitMs(precision: QuizDatePrecision): number;
export function dateToleranceMs(precision: QuizDatePrecision): number;
export function parseDateAnswer(value: unknown): QuizParsedDate | null;
export function formatDateAnswer(year: number, month: number, day: number, precision?: QuizDatePrecision): string;
export function dateTimelineRange(question: any): { min: number; max: number; precision: QuizDatePrecision; step: number };
export function scoreDateGuesses(question: QuizQuestion, guesses: { id: string; name?: string; value: unknown }[], pageSettings?: any, remainingRatio?: number, perGuess?: ((id: string) => { at?: number; startedAt?: number; deadlineAt?: number } | null) | null): QuizDateResults;
export function dateDistanceMs(guess: QuizParsedDate, target: QuizParsedDate): number | null;
export function formatDateDistance(ms: number): string;
export function daysInDateMonth(year: number, month: number): number;
export function snapDateYear(year: number, precision: QuizDatePrecision): number;
export function normalizePickedDate(question: any, value: unknown, fallbackYear?: number | null): string;
export function datePickerStep(question: any, value: unknown, direction?: number): string;
export function datePickerPick(question: any, value: unknown, field: "century" | "decade" | "year" | "month" | "day", nextValue: number): string;
export function datePickerYearRange(question: any): { min: number; max: number };
export function formatDatePickerValue(parsed: QuizParsedDate | null, precision?: QuizDatePrecision): string;
export interface QuizDatePickerItem { value: number; label: string; selected: boolean; index: number; offset: number }
export interface QuizDatePickerColumn { field: string; value: number; items: QuizDatePickerItem[]; selectedIndex: number }
export interface QuizDatePickerState {
  precision: QuizDatePrecision;
  timeline: { min: number; max: number; precision: QuizDatePrecision; step: number };
  value: string;
  parsed: QuizParsedDate;
  summary: string;
  columns: QuizDatePickerColumn[];
}
export function datePickerState(question: any, value?: unknown): QuizDatePickerState;
export function centuryMidpoint(year: number): number;
