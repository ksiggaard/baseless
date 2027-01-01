export const QUIZ_PAGE_TYPE: "quiz";
export const QUIZ_SETTINGS_LANG: "quiz";
export const QUIZ_ANSWER_DELIMITER: string;
export interface QuizPageSettings {
  defaultTimeLimit: number;
  answerDelay: number;
  speedBonus: boolean;
  autoAdvance: boolean;
  autoAdvanceSeconds: number;
  scoring: "partial" | "all_or_nothing";
  sounds: boolean;
  intro: boolean;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  theme: string;
  backgroundImage: string;
}
export interface QuizQuestionSettings {
  type?: "single" | "multiple" | "number";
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
  scoring?: "partial" | "all_or_nothing" | "proximity" | "closest";
  points?: number;
  id?: string;
  explanation?: string;
  backgroundImage?: string;
  videoStart?: number;
  videoEnd?: number;
}
export interface QuizOption { id: string; text: string; correct: boolean }
export interface QuizMedia { type: "image" | "video" | "audio" | "chart"; path?: string; url?: string; alt?: string; youtubeId?: string; start?: number; end?: number; config?: any; svg?: string; error?: string }
export interface QuizRoundStart { title: string; subtitle?: string; timeLimit: number; backgroundImage?: string; backgroundDim?: number | null; icon?: string; media?: QuizMedia[] }
export interface QuizRound { id: string; title: string; subtitle: string; timeLimit: number; manual: boolean; backgroundImage: string; backgroundDim: number | null; icon: string; promptBlocks?: any[]; media: QuizMedia[]; questionIndex: number | null }
export interface QuizQuestion {
  round?: string;
  roundStart?: QuizRoundStart;
  id: string;
  index: number;
  type: "single" | "multiple" | "number";
  answer?: number | null;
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
  scoring: "partial" | "all_or_nothing" | "proximity" | "closest";
  scoringOverride?: "" | "partial" | "all_or_nothing" | "proximity" | "closest";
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
export interface QuizCheckQuestion { number: number; index: number; id: string; type: "single" | "multiple" | "number"; prompt: string; mediaTypes: string[]; options: { text: string; correct: boolean }[]; correctCount: number; answer?: number | null; unit?: string; step?: number; min?: number | null; max?: number | null; hasDelimiter: boolean; timeLimit: number; answerDelay: number; scoring: string; points: number; valid: boolean; error: string }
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
export function quizAnswerExpectation(question?: any): { kind: "single" | "multiple" | "none" | "number"; badge: string; instruction: string };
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
