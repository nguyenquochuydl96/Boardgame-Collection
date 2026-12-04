import type { Desk } from './shareCardEditions';
import { musicBank, type MusicEntry } from './shareCardMusic';

type Player = { name: string; score?: number; won: boolean };
export interface SoundtrackContextVi {
  desk: Desk;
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

export function getSoundtrackVi(ctx: SoundtrackContextVi): SoundtrackOptionVi[] {
  if (!ctx.roster.length || (ctx.mode !== 'coop' && !ctx.roster.some(p => p.won))) return [];
  return musicBank[ctx.desk].map(({ musicTitle, musicArtist, musicQuote }) => ({
    musicTitle, musicArtist, ...(musicQuote ? { musicQuote } : {}),
  }));
}
