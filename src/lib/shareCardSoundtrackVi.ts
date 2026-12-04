import type { Desk } from './shareCardEditions';
import { contextMusic, musicBank, type MusicEntry } from './shareCardMusic';
import type { ContextPool } from './shareCardEditions';

type Player = { name: string; score?: number; won: boolean };
export interface SoundtrackContextVi {
  desk: Desk;
  gameBggId?: string;
  gameTitle: string;
  roster: readonly Player[];
  lowest: boolean;
  durationMinutes?: number;
  teamScore?: number;
  mode: 'points' | 'coop' | 'win_only';
  /** Consecutive wins of the single winner on this game (only when >= 2 is it a streak). */
  winnerGameStreak?: number;
  /** The winning score beat every earlier settled score for this game. */
  isNewRecord?: boolean;
}
export type SoundtrackOptionVi = Pick<MusicEntry, 'musicTitle' | 'musicArtist' | 'musicQuote'>;

export function getSoundtrackVi(ctx: SoundtrackContextVi, context?: ContextPool): SoundtrackOptionVi[] {
  if (!ctx.roster.length || (ctx.mode !== 'coop' && !ctx.roster.some(p => p.won))) return [];
  const source = context ? contextMusic[context] : musicBank[ctx.desk];
  return source.map(({ musicTitle, musicArtist, musicQuote }) => ({
    musicTitle, musicArtist, ...(musicQuote ? { musicQuote } : {}),
  }));
}
