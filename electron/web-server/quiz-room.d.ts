import type { ParsedQuiz } from "../renderer/quiz-model.js";
export interface QuizRoomOptions { quiz: ParsedQuiz; code?: string; hostToken?: string; passcode?: string; now?: () => number; random?: () => number; introMs?: number; testMode?: boolean }
export interface QuizRoom {
  addPlayer(id: string, name: string, color?: string, emoji?: string): any;
  removePlayer(id: string): boolean;
  verifyPasscode(input: string): boolean;
  hasMediaPath(path: string): boolean;
  start(at?: number, opts?: { startIndex?: number }): { ok: boolean; error?: string; state?: any };
  lock(at?: number): boolean;
  advance(at?: number): { ok: boolean; error?: string; state?: any };
  finish(at?: number): { ok: boolean; error?: string; state?: any };
  submitAnswer(playerId: string, questionId: string, optionIds: Array<string | number>, at?: number): { ok: boolean; error?: string; accepted?: boolean; duplicate?: boolean; locked?: boolean };
  tick(at?: number): boolean;
  addSimulatedPlayer(name?: string): any;
  markSimulated(id: string): any;
  simulatedAnswer(playerId: string, at?: number, explicit?: any): { ok: boolean; error?: string; accepted?: boolean; duplicate?: boolean; locked?: boolean };
  hostCommand(command: string, at?: number, opts?: { startIndex?: number }): { ok: boolean; error?: string; state?: any };
  hostState(): any;
  playerState(playerId: string): any;
  dispose(): void;
  readonly code: string;
  readonly hostToken: string;
  readonly joinPasscode: string;
  readonly phase: string;
  readonly revision: number;
  readonly questionIndex: number;
  readonly questionCount: number;
  readonly playerCount: number;
  readonly settings: any;
  readonly testMode: boolean;
  readonly deadlineAt: number | null;
  readonly autoAdvanceAt: number | null;
}
export const PLAYER_COLORS: string[];
export const DEFAULT_PLAYER_COLOR: string;
export const DEFAULT_PLAYER_EMOJI: string;
export const INTRO_MIN_MS: number;
export const INTRO_DEFAULT_MS: number;
export function createQuizRoom(opts: QuizRoomOptions): QuizRoom;
