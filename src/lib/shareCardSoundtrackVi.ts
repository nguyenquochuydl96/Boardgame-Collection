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
}
export type SoundtrackOptionVi = Pick<MusicEntry, 'musicTitle' | 'musicArtist' | 'musicQuote'>;

export function getSoundtrackVi(ctx: SoundtrackContextVi): SoundtrackOptionVi[] {
  if (!ctx.roster.length || (ctx.mode !== 'coop' && !ctx.roster.some(p => p.won))) return [];
  return musicBank[ctx.desk].map(({ musicTitle, musicArtist, musicQuote }) => ({
    musicTitle, musicArtist, ...(musicQuote ? { musicQuote } : {}),
  }));
}
