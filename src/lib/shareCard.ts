import { BoardGame, GameLocation, PlaySession, Player, ScoringSheetSnapshot } from '../types';
import { getDeterministicAvatar } from './boardgameAvatars';
import {
  normalizeLocationKey,
  resolveAvatarImage,
  toLocalCalendarDate,
} from './utils';
import { resolveSessionLowestScoreWins, resolveSessionTeamScore } from './sessionResults';
import { resolveShareResult } from './sessionShareEligibility';
import { analyzeShareCardBreakdown, isBreakdownEditionId, resolveBreakdownEditions, type BreakdownEdition } from './shareCardBreakdown';
import { contextEditions, editions, type ContextPool, type Desk, type Edition } from './shareCardEditions';
import { isGameLoreEditionId, resolveGameLoreEditions, resolveGameLoreProfile, type GameLoreEdition } from './shareCardGameLore';
import {
  GAME_MUSIC_OVERRIDES,
  GAME_THEME_MAP,
  THEME_MUSIC_POOLS,
  bottomTableMusic,
  contextMusic,
  musicBank,
  musicTrackKey,
  type MusicEntry,
  type MusicMood,
  type MusicOutcomeFilter,
} from './shareCardMusic';
import { getSoundtrackVi } from './shareCardSoundtrackVi';

const numberEn = new Intl.NumberFormat('en-US');
const formatNumber = (n: number) => numberEn.format(n);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type ShareCardMode = 'points' | 'win_only' | 'coop';
export type ShareCardResultStatus = 'resolved' | 'pending';

export type ShareCardFormat = 'broadsheet' | 'cover_extra' | 'gazette' | 'almanac';
export type ActiveShareCardFormat = 'broadsheet' | 'cover_extra';
export type ShareCardStyle = 'newspaper' | 'magazine';

const formats: readonly ActiveShareCardFormat[] = ['broadsheet', 'cover_extra'] as const;
const formatsWithoutPlate: readonly ActiveShareCardFormat[] = ['broadsheet'] as const;

export function normalizeShareCardStyle(value?: string | null): ShareCardStyle {
  return value === 'magazine' || value === 'cover_extra' ? 'magazine' : 'newspaper';
}

export function normalizeShareCardFormat(value?: string | null): ActiveShareCardFormat {
  return value === 'cover_extra' || value === 'magazine' ? 'cover_extra' : 'broadsheet';
}

export interface ShareCardPresentationOptions {
  /** Fixed format or style for proofing; legacy 'poster'/'blueprint'/'gazette'/'almanac' normalize to 'broadsheet' (newspaper). */
  format?: ShareCardFormat | ShareCardStyle | string;
  style?: ShareCardStyle | string;
  /** Optional override for whether Photo Edition (cover_extra) may be auto-selected on shuffle. */
  allowPhotoFormat?: boolean;
  shuffleSeed?: number;
  /** Independent story shuffle step (defaults to shuffleSeed when omitted). */
  storySeed?: number;
  /** Independent track advance offset within the current story's 2-axis pool (0 = default). */
  musicSeed?: number;
  /** Keep this track when cycling stories unless crossing the loss mood-lock boundary. */
  lockedMusicKey?: string;
  /** Whether lockedMusicKey came from a loss-locked story (bottom-table or co-op loss). */
  lockedFromLossArticle?: boolean;
  /** Track currently shown before starting a New Track cycle so the first click always advances. */
  baseMusicKey?: string;
  customHeadline?: string;
  /** Replaces the DISPATCH text (trimmed, one line, at most 260 characters). */
  customDispatch?: string;
  /** Editions this group already printed; unseen ones are preferred. */
  seenEditionIds?: readonly string[];
  /** Tracks this group already printed (see musicTrackKey); unseen ones are preferred. */
  seenMusicKeys?: readonly string[];
  /** @deprecated Use customHeadline. Kept while existing callers migrate. */
  customCaption?: string;
}

export interface ShareCardPlayerAvatar {
  avatarUrl?: string;
  avatarEmoji?: string;
  color: string;
  monogram: string;
}

export interface ShareCardPointsPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  rank: number;
  playerName: string;
  score: number;
  scoreFormatted: string;
  isWinner: boolean;
  scorePercentage: number; // 0 to 100
  microTag?: string; // e.g. "+32 pts ahead", "Close call · +1 pt", "Shared win"
  gapFromLeaderText?: string; // e.g. "-32" or "+4"
}

export interface ShareCardWinnerPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface ShareCardOtherPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface ShareCardTeamPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface SessionShareCardData {
  mode: ShareCardMode;
  format?: ShareCardFormat;
  style?: ShareCardStyle;
  issueLabel: string;
  gameTitle: string;
  coverUrl?: string;
  tablePhotoUrl?: string;
  dateFormatted: string;
  filenameDate: string; // clean YYYY-MM-DD for file exports (never raw ISO timestamp)
  colophonText: string; // e.g. "PLAY #41 · NOV 22, 2026"
  locationName?: string;
  venueDateFormatted: string;
  durationFormatted?: string;
  playerCountFormatted: string;
  playIndexFormatted: string; // e.g. "Play #42"
  playNumber: number;
  isNewRecord: boolean;
  isNewRecordLow: boolean;
  hasCellarGap: boolean;
  lowestScoreWins: boolean;
  calloutBadge: string; // e.g. "★ NEW RECORD", "BIG WIN · +32", "CLOSE CALL · +1", "3 WINNERS"
  winnerGameStreak?: number; // e.g. 3 for 3-win streak on this specific game
  ticketSerial: string; // e.g. "NO. 0041"
  ticketBarcode: string; // e.g. "HEO-41-20261122"
  resultStatus: ShareCardResultStatus;
  shuffleSeed: number;
  kicker: string;
  headline: string;
  subhead: string;
  dispatch: string;
  musicTitle: string;
  musicArtist: string;
  musicQuote?: string;
  footer: string;
  stamp: string;
  /** Stable id of the printed edition (undefined for pending results). */
  editionId?: string;
  /** musicTrackKey of the printed track, for anti-repeat history. */
  musicKey?: string;
  /** True when the printed story belongs to the strict loss-mood-locked group. */
  isLossLockedMusic?: boolean;
  /** Optional 1-line historical archive flash detected from prior completed sessions. */
  historicalDrama?: string;
  customDispatch?: string;
  customHeadline?: string;
  /** @deprecated Alias retained for legacy callers. */
  customCaption?: string;

  // Points mode
  leaderboard?: ShareCardPointsPlayer[];
  overflowPlayerCount?: number;

  // Win-only mode
  winners?: ShareCardWinnerPlayer[];
  otherPlayers?: ShareCardOtherPlayer[];
  overflowOtherCount?: number;

  // Co-op mode
  coopOutcome?: 'won' | 'lost';
  teamScoreFormatted?: string;
  teamPlayers?: ShareCardTeamPlayer[];
  overflowTeamCount?: number;
}

export interface BuildShareCardContext extends ShareCardPresentationOptions {
  game?: BoardGame | null;
  allSessions?: PlaySession[];
  players?: Player[];
  locations?: GameLocation[];
  useTablePhoto?: boolean;
}

/**
 * Extracts a clean calendar date string (YYYY-MM-DD) from date-only or ISO timestamp inputs.
 * Prevents raw ISO timestamps (e.g. "2026-11-22T13:07:47.708Z") from leaking into barcodes or filenames.
 */
export function extractCalendarDate(raw?: string | null): string {
  return toLocalCalendarDate(raw);
}

/**
 * Builds a CORS-proxy URL (via wsrv.nl) for external images (e.g. BGG CDN),
 * while preserving idb://, data:, blob:, and relative URLs unchanged.
 */
export function buildProxiedImageUrl(url?: string | null, width = 800): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('idb://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=${width}&output=png`;
  }
  return trimmed;
}

/** A shared win has either one/two equal cameos or none. Never single out two
 * people from a larger group, and never fetch personal photos for an open result. */
export function getShareCardHonourees(card: SessionShareCardData): ShareCardWinnerPlayer[] {
  if (card.resultStatus !== 'resolved' || card.mode === 'coop') return [];
  const group = card.mode === 'points' ? card.leaderboard?.filter(p => p.isWinner) : card.winners;
  return group && group.length <= 2 ? group : [];
}

/** A generated app avatar is not a personal portrait. Keep the monogram for print. */
function resolvePlayerAvatar(
  player: Player | undefined,
  name: string
): ShareCardPlayerAvatar {
  const defaultBg = getDeterministicAvatar(name);
  const rawAvatar = player?.avatar?.trim();
  const color = player?.color || defaultBg.color;
  const avatarImageUrl = resolveAvatarImage(rawAvatar);
  const automatic = player?.avatarIsDefault ?? (player?.isGuest && rawAvatar === '🎲');
  const avatarEmoji = !avatarImageUrl && !automatic && rawAvatar && rawAvatar.length <= 32 &&
    /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(rawAvatar) && !/\s/u.test(rawAvatar)
    ? rawAvatar : undefined;

  const words = name.normalize('NFC').trim().split(/\s+/);
  const initials = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const monogram = initials.map((word) => Array.from(word)[0]).join('').toUpperCase() || 'P';

  return {
    avatarUrl: avatarImageUrl || undefined,
    avatarEmoji,
    color,
    monogram,
  };
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function cleanCustomHeadline(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const compact = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  return Array.from(compact).slice(0, 120).join('') || undefined;
}

function modulo(n: number, size: number) {
  return ((n % size) + size) % size;
}

function selectFormat(sessionKey: number, shuffle: number, hasImage: boolean, pairingCount: number) {
  const pool = hasImage ? formats : formatsWithoutPlate;
  // After the last article/song pairing, step only on subsequent passes when pairingCount is a multiple
  // of pool.length so every (edition, song) pair still visits all active formats.
  const run = Math.floor(shuffle / pairingCount);
  const advance = run >= 0 && pairingCount % pool.length === 0 ? run : 0;
  return pool[modulo(stableHash(`format:${sessionKey}`) % pool.length + modulo(shuffle, pool.length) + advance, pool.length)];
}

type BaseNewsroom = Parameters<typeof getSoundtrackVi>[0];
export type Newsroom = Omit<BaseNewsroom, 'roster'> & {
  roster: ReadonlyArray<BaseNewsroom['roster'][number] & { scoreBreakdown?: Record<string, number> }>;
  scoringSheetSnapshot?: ScoringSheetSnapshot;
  isNewRecordLow?: boolean;
  previousWorstScore?: number;
  isClose?: boolean;
  isBlowout?: boolean;
};

export interface BottomTableAnalysis {
  hasRecordLow: boolean;
  hasCellarGap: boolean;
  recordLowGap?: number;
  cellarGap?: number;
}

/**
 * Evaluates bottom-of-table landmarks (`recordLow` and `cellarGap`) independently from
 * scoreBreakdown, honoring both high-wins and lowestScoreWins directions while ignoring
 * co-op, win-only, and tied-last outcomes.
 */
export function analyzeBottomTable(facts: Newsroom): BottomTableAnalysis {
  if (facts.mode !== 'points') return { hasRecordLow: false, hasCellarGap: false };
  const winners = facts.roster.filter(player => player.won);
  const nonWinners = facts.roster.filter(player => !player.won && Number.isFinite(player.score));
  const finiteRoster = facts.roster.filter(player => Number.isFinite(player.score));
  if (!winners.length || !nonWinners.length) return { hasRecordLow: false, hasCellarGap: false };

  const lowest = Boolean(facts.lowest);
  const rankedOthers = [...nonWinners].sort((a, b) => (lowest ? a.score! - b.score! : b.score! - a.score!));
  const lastScore = rankedOthers.at(-1)!.score!;
  const uniqueNonWinnerLast = rankedOthers.filter(player => player.score === lastScore).length === 1;
  const uniqueOverallWorst = finiteRoster.filter(player => player.score === lastScore).length === 1 &&
    finiteRoster.every(player => player.score === lastScore || (lowest ? player.score! < lastScore : player.score! > lastScore));
  if (!uniqueNonWinnerLast || !uniqueOverallWorst) return { hasRecordLow: false, hasCellarGap: false };

  const prevWorst = facts.previousWorstScore;
  const beatsPrevWorst = Number.isFinite(prevWorst) && (lowest ? lastScore > prevWorst! : lastScore < prevWorst!);
  const hasRecordLow = Boolean(facts.isNewRecordLow && beatsPrevWorst);
  const recordLowGap = beatsPrevWorst ? Math.abs(lastScore - prevWorst!) : undefined;

  let hasCellarGap = false;
  let cellarGap: number | undefined;
  if (finiteRoster.length >= 3) {
    const sortedScores = finiteRoster.map(player => player.score!).sort((a, b) => (lowest ? a - b : b - a));
    const bestScore = sortedScores[0];
    const penultimateScore = sortedScores[sortedScores.length - 2];
    const totalSpread = lowest ? lastScore - bestScore : bestScore - lastScore;
    const packSpread = lowest ? penultimateScore - bestScore : bestScore - penultimateScore;
    const drop = lowest ? lastScore - penultimateScore : penultimateScore - lastScore;
    const scaleRef = Math.max(1, Math.abs(bestScore), Math.abs(lastScore));
    const isSignificantDrop = (drop >= 15 && drop / scaleRef >= 0.15) || (drop >= 8 && drop / scaleRef >= 0.25);
    hasCellarGap = totalSpread >= 10 && isSignificantDrop && drop / totalSpread >= 0.45 && drop >= packSpread * 1.5;
    if (drop > 0) cellarGap = drop;
  }

  return { hasRecordLow, hasCellarGap, recordLowGap, cellarGap };
}

/** "2h 17m", "45m", "2h". Empty when there is nothing worth printing. */
export function formatDuration(totalMinutes: number): string {
  const minutes = Math.round(totalMinutes), hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(' ');
}

/** Resolve facts once, independently of copy. Recorded wins outrank score inference. */
export function resolveShareEditorialWords(facts: Newsroom) {
  const missing = 'unknown', notApplicable = 'n/a';
  const group = 'the team', remaining = 'the rest of the table';
  const name = (player: Newsroom['roster'][number]) => player.name.trim() ? player.name : 'Player';
  const names = (players: Newsroom['roster']) => players.map(name).join(' & ');
  const winners = facts.roster.filter(player => player.won);
  const nonWinners = facts.roster.filter(player => !player.won);
  const coop = facts.mode === 'coop', points = facts.mode === 'points';
  const winner = coop ? group : names(winners) || 'the winner';
  // With exactly one other player there is a clear loser even when no score was recorded.
  const soleOther = !coop && nonWinners.length === 1 ? name(nonWinners[0]) : undefined;
  const rankedOthers = points ? nonWinners.filter(player => Number.isFinite(player.score))
    .sort((a, b) => facts.lowest ? a.score! - b.score! : b.score! - a.score!) : [];
  const runnerScore = rankedOthers[0]?.score, lastScore = rankedOthers.at(-1)?.score;
  // A shared score is printable only if every recorded winner actually has it.
  const winnerScore = points && winners.length && Number.isFinite(winners[0].score) &&
    winners.every(player => player.score === winners[0].score) ? winners[0].score : undefined;
  const score = coop ? facts.teamScore : winnerScore;
  const rawMargin = points && winners.length === 1 && winnerScore !== undefined && runnerScore !== undefined
    ? (facts.lowest ? runnerScore - winnerScore : winnerScore - runnerScore) : undefined;
  const minutes = facts.durationMinutes;
  const duration = Number.isFinite(minutes) && minutes! > 0 ? formatDuration(minutes!) : '';
  const streak = facts.winnerGameStreak;
  const breakdown = analyzeShareCardBreakdown(facts);
  const bottom = analyzeBottomTable(facts);
  return {
    winner,
    winner1: coop ? group : winners[0] ? name(winners[0]) : winner,
    winner2: coop ? group : winners[1] ? name(winners[1]) : winner,
    runnerUp: coop ? group : names(rankedOthers.filter(player => player.score === runnerScore)) || soleOther || remaining,
    last: coop ? group : names(rankedOthers.filter(player => player.score === lastScore)) || soleOther || remaining,
    margin: rawMargin !== undefined && Number.isFinite(rawMargin) && rawMargin >= 0 ? formatNumber(rawMargin) : notApplicable,
    score: Number.isFinite(score) ? formatNumber(score!) : missing,
    lastScore: Number.isFinite(lastScore) ? formatNumber(lastScore!) : missing,
    prevWorstScore: Number.isFinite(facts.previousWorstScore) ? formatNumber(facts.previousWorstScore!) : missing,
    recordLowGap: bottom.recordLowGap !== undefined && Number.isFinite(bottom.recordLowGap) ? formatNumber(bottom.recordLowGap) : notApplicable,
    cellarGap: bottom.cellarGap !== undefined && Number.isFinite(bottom.cellarGap) ? formatNumber(bottom.cellarGap) : notApplicable,
    game: facts.gameTitle.trim() ? facts.gameTitle : 'Untitled Game',
    playerCount: String(facts.roster.length),
    duration: duration || missing,
    streak: Number.isFinite(streak) && streak! >= 2 ? String(streak) : missing,
    carryCategory: breakdown?.carry?.categoryLabel ?? missing,
    carryScore: breakdown?.carry ? formatNumber(breakdown.carry.primaryValue) : missing,
    carryGap: breakdown?.carry ? formatNumber(breakdown.carry.gap) : missing,
    swingCategory: breakdown?.swing?.categoryLabel ?? missing,
    swingGap: breakdown?.swing ? formatNumber(breakdown.swing.gap) : missing,
    dragCategory: breakdown?.drag?.categoryLabel ?? missing,
    dragScore: breakdown?.drag ? formatNumber(breakdown.drag.primaryValue) : missing,
    dragGap: breakdown?.drag ? formatNumber(breakdown.drag.gap) : missing,
  };
}

export type ShareEditorialWords = ReturnType<typeof resolveShareEditorialWords>;

/** Single-pass callback preserves literal dollars/braces in names. Unknown copy
 *  tokens degrade safely in production; authored-token coverage lives in tests. */
export function interpolateShareEditorial(copy: string, words: ShareEditorialWords): string {
  return copy.replace(/\{([^{}]*)\}/g, (_, token: string) =>
    Object.prototype.hasOwnProperty.call(words, token) ? words[token as keyof ShareEditorialWords] : 'unknown');
}

/** Context pools join the outcome desk only when this game really matches them. */
export function resolveActiveContextPools(facts: Newsroom): ContextPool[] {
  const coop = facts.mode === 'coop', points = facts.mode === 'points';
  const winners = facts.roster.filter(player => player.won);
  const minutes = facts.durationMinutes ?? 0;
  const others = points ? facts.roster.filter(player => !player.won && Number.isFinite(player.score)) : [];
  const bottom = analyzeBottomTable(facts);
  const pools: ContextPool[] = [];
  if (points && !facts.lowest && others.length && Math.min(...others.map(player => player.score!)) < 0) pools.push('negativeLast');
  if (!coop && (facts.winnerGameStreak ?? 0) >= 2) pools.push('streak');
  if (points && facts.isNewRecord && winners.length && Number.isFinite(winners[0].score) &&
    winners.every(player => player.score === winners[0].score)) pools.push('record');
  if (bottom.hasRecordLow) pools.push('recordLow');
  if (bottom.hasCellarGap) pools.push('cellarGap');
  if (!coop && Number.isFinite(minutes) && minutes >= 120) pools.push('marathon');
  if (!coop && Number.isFinite(minutes) && minutes > 0 && minutes <= 20) pools.push('blitz');
  if (!coop && facts.roster.length === 2 && winners.length === 1) pools.push('duel');
  return pools;
}

/** Two outcome editions, then one context edition, so a matching context shows up regularly. */
function interleave<T>(core: readonly T[], extra: readonly T[]): T[] {
  const out: T[] = [];
  let i = 0, j = 0;
  while (i < core.length || j < extra.length) {
    for (let k = 0; k < 2 && i < core.length; k++) out.push(core[i++]);
    if (j < extra.length) out.push(extra[j++]);
  }
  return out;
}

export const MAX_CUSTOM_DISPATCH = 260;
function cleanCustomDispatch(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const compact = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  return Array.from(compact).slice(0, MAX_CUSTOM_DISPATCH).join('') || undefined;
}

/** Alternates game-specific rulebook editions with general/context copy without duplicating IDs. */
function interleaveGameLore(lore: readonly Edition[], base: readonly Edition[]): Edition[] {
  const seen = new Set<string>();
  const out: Edition[] = [];
  let i = 0, j = 0;
  const push = (item: Edition) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };
  while (i < lore.length || j < base.length) {
    if (i < lore.length) push(lore[i++]);
    if (j < base.length) push(base[j++]);
  }
  return out;
}

interface EditionChoice {
  storySeed?: number;
  musicSeed?: number;
  lockedMusicKey?: string;
  lockedFromLossArticle?: boolean;
  baseMusicKey?: string;
  customHeadline?: string;
  customDispatch?: string;
  seenEditionIds?: readonly string[];
  seenMusicKeys?: readonly string[];
}

let musicEntryByKeyCache: Map<string, MusicEntry> | null = null;
function findMusicEntryByKey(key?: string): MusicEntry | undefined {
  if (!key) return undefined;
  if (!musicEntryByKeyCache) {
    const map = new Map<string, MusicEntry>();
    const add = (list: readonly MusicEntry[]) => {
      for (const entry of list) {
        const k = musicTrackKey(entry);
        if (!map.has(k)) map.set(k, entry);
      }
    };
    Object.values(musicBank).forEach(add);
    Object.values(contextMusic).forEach(add);
    Object.values(GAME_MUSIC_OVERRIDES).forEach(add);
    Object.values(THEME_MUSIC_POOLS).forEach(add);
    add(bottomTableMusic);
    musicEntryByKeyCache = map;
  }
  return musicEntryByKeyCache.get(key);
}

const MAX_DRAMA_CHARS = 52;

function trimNameForDramaLine(rawName: string, maxChars: number): string {
  const chars = Array.from(rawName.normalize('NFC').trim());
  if (chars.length <= maxChars) return chars.join('');
  if (maxChars <= 1) return chars[0] || '';
  return `${chars.slice(0, maxChars - 1).join('').trimEnd()}…`;
}

function compareSessionsChronologically(a: PlaySession, b: PlaySession): number {
  const dateA = toLocalCalendarDate(a.datePlayed);
  const dateB = toLocalCalendarDate(b.datePlayed);
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  const createdA = a.createdAt || '';
  const createdB = b.createdAt || '';
  if (createdA !== createdB) return createdA.localeCompare(createdB);
  return (a.id || '').localeCompare(b.id || '');
}

function isSameGameSession(a: PlaySession, b: PlaySession): boolean {
  if (a.gameId && b.gameId) return a.gameId === b.gameId;
  const nameA = a.gameName?.trim().toLowerCase();
  const nameB = b.gameName?.trim().toLowerCase();
  return Boolean(nameA && nameB && nameA === nameB);
}

function isSettledSession(s: PlaySession): boolean {
  const status = s.status as string | undefined;
  return status !== 'draft' && status !== 'in_progress' && status !== 'pending';
}

/**
 * Detects at most ONE concise, factual archive flash ("Tin Vắn Hồ Sơ") from completed
 * sessions strictly prior to `session` (zero future leakage). Priority order:
 * 1. Streak Slayer (defeated an opponent on a >= 4 competitive win streak, game or overall)
 * 2. Curse Breaker (winner ends a >= 5 consecutive loss streak in this specific game)
 * 3. Table Debut Win (winner wins on their first play of a game with >= 3 prior plays)
 * 4. Tight Rivalry Update (clear 1st & 2nd, >= 10 shared competitive plays incl. this, |W-L| <= 3)
 */
export function detectHistoricalDrama(
  session: PlaySession,
  allSessions: readonly PlaySession[],
  game?: BoardGame | null,
  players?: readonly Player[]
): string | null {
  if (!session || !isSettledSession(session)) return null;
  const currentRes = resolveShareResult(session, game);
  if (!currentRes.resolved || currentRes.mode === 'coop') return null;

  const rawPlayers = Array.isArray(session.players) ? session.players : [];
  if (rawPlayers.length < 2 || currentRes.winnerIds.size !== 1) return null;

  const [winnerId] = currentRes.winnerIds;
  const nonWinners = rawPlayers.filter((p) => p.playerId !== winnerId);
  if (nonWinners.length === 0) return null;

  const playerMap = new Map<string, Player>();
  if (players) {
    for (const p of players) {
      if (p.id) playerMap.set(p.id, p);
    }
  }
  const getUpperName = (playerId: string, fallback?: string): string => {
    const raw = (playerMap.get(playerId)?.name || fallback || 'Player').normalize('NFC').trim();
    return (raw || 'Player').toLocaleUpperCase('vi-VN');
  };

  // Strictly prior completed & resolved sessions (sorted oldest -> newest).
  const priorSettled = allSessions
    .filter((s) => s.id !== session.id && isSettledSession(s) && compareSessionsChronologically(s, session) < 0)
    .sort(compareSessionsChronologically);

  const priorCompletedWithResult = priorSettled
    .map((s) => {
      const sameGame = isSameGameSession(s, session);
      const res = resolveShareResult(s, sameGame ? game : undefined);
      return { session: s, sameGame, res };
    })
    .filter((entry) => entry.res.resolved);

  const priorCompetitive = priorCompletedWithResult.filter(
    (entry) => entry.res.mode !== 'coop' && (entry.session.players?.length ?? 0) >= 2
  );
  const priorGameCompleted = priorCompletedWithResult.filter((entry) => entry.sameGame);
  const priorGameCompetitive = priorCompetitive.filter((entry) => entry.sameGame);

  // 1. Streak Slayer: opponent at table held >= 4 consecutive competitive wins (this game OR overall)
  const calcPriorWinStreak = (
    list: ReadonlyArray<{ session: PlaySession; res: ReturnType<typeof resolveShareResult> }>,
    targetId: string
  ): number => {
    let streak = 0;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const { session: prev, res } = list[i];
      if (!prev.players.some((p) => p.playerId === targetId)) continue;
      if (res.winnerIds.has(targetId)) streak += 1;
      else break;
    }
    return streak;
  };

  let bestSlain: { name: string; streak: number } | null = null;
  for (const opp of nonWinners) {
    const overallStreak = calcPriorWinStreak(priorCompetitive, opp.playerId);
    const gameStreak = calcPriorWinStreak(priorGameCompetitive, opp.playerId);
    const streak = Math.max(overallStreak, gameStreak);
    if (streak >= 4 && (!bestSlain || streak > bestSlain.streak)) {
      bestSlain = { name: getUpperName(opp.playerId, opp.playerName), streak };
    }
  }
  if (bestSlain) {
    const prefix = 'SNAPPED ';
    const suffix = `'S ${bestSlain.streak}-WIN STREAK`;
    const maxName = Math.max(4, MAX_DRAMA_CHARS - prefix.length - suffix.length);
    return `${prefix}${trimNameForDramaLine(bestSlain.name, maxName)}${suffix}`;
  }

  // 2. Curse Breaker: winner ends >= 5 consecutive losses at this specific game
  let priorLossStreak = 0;
  for (let i = priorGameCompetitive.length - 1; i >= 0; i -= 1) {
    const { session: prev, res } = priorGameCompetitive[i];
    if (!prev.players.some((p) => p.playerId === winnerId)) continue;
    if (!res.winnerIds.has(winnerId)) priorLossStreak += 1;
    else break;
  }
  if (priorLossStreak >= 5) {
    return `FIRST WIN HERE AFTER ${priorLossStreak} LOSSES`;
  }

  // 3. Table Debut Win: winner's very first recorded play of this game, which already has >= 3 prior plays
  if (priorGameCompleted.length >= 3) {
    const winnerPlayedBefore = priorGameCompleted.some((entry) =>
      entry.session.players.some((p) => p.playerId === winnerId)
    );
    if (!winnerPlayedBefore) {
      return 'WON ON TABLE DEBUT';
    }
  }

  // 4. Tight Rivalry Update: clear 1st and clear 2nd, >= 10 shared competitive plays (incl. current), |W-L| <= 3
  let runnerUp: (typeof rawPlayers)[number] | undefined;
  if (currentRes.mode === 'points') {
    const lowest = resolveSessionLowestScoreWins(session, game);
    const scoredNonWinners = nonWinners.filter((p) => typeof p.score === 'number' && Number.isFinite(p.score));
    if (scoredNonWinners.length === nonWinners.length && scoredNonWinners.length >= 1) {
      let bestOther = scoredNonWinners[0].score as number;
      for (let i = 1; i < scoredNonWinners.length; i += 1) {
        const sc = scoredNonWinners[i].score as number;
        if (lowest ? sc < bestOther : sc > bestOther) bestOther = sc;
      }
      const runners = scoredNonWinners.filter((p) => p.score === bestOther);
      if (runners.length === 1) runnerUp = runners[0];
    }
  } else if (currentRes.mode === 'win_only') {
    if (nonWinners.length === 1) {
      runnerUp = nonWinners[0];
    } else {
      const rankTwo = nonWinners.filter((p) => p.rank === 2);
      if (rankTwo.length === 1) runnerUp = rankTwo[0];
    }
  }

  if (runnerUp) {
    let sharedCount = 1; // include current competitive match
    let winnerWins = 1; // winner won current match
    let runnerUpWins = 0;

    for (const { session: prev, res } of priorCompetitive) {
      const hasWinner = prev.players.some((p) => p.playerId === winnerId);
      const hasRunner = prev.players.some((p) => p.playerId === runnerUp!.playerId);
      if (!hasWinner || !hasRunner) continue;
      sharedCount += 1;
      if (res.winnerIds.has(winnerId)) winnerWins += 1;
      if (res.winnerIds.has(runnerUp.playerId)) runnerUpWins += 1;
    }

    if (sharedCount >= 10 && Math.abs(winnerWins - runnerUpWins) <= 3) {
      const prefix = 'H2H VS ';
      const suffix = `: ${winnerWins}–${runnerUpWins}`;
      const maxName = Math.max(4, MAX_DRAMA_CHARS - prefix.length - suffix.length);
      const oppName = trimNameForDramaLine(getUpperName(runnerUp.playerId, runnerUp.playerName), maxName);
      return `${prefix}${oppName}${suffix}`;
    }
  }

  return null;
}

function resolveContextPoolEditions(pool: ContextPool, lowest: boolean): Edition[] {
  return contextEditions[pool].filter(
    (item) => !item.scoring || (lowest ? item.scoring === 'low' : item.scoring === 'high'),
  );
}

function rotateList<T>(items: readonly T[], offset: number): T[] {
  if (items.length <= 1) return [...items];
  const shift = modulo(offset, items.length);
  return [...items.slice(shift), ...items.slice(0, shift)];
}

/** Places one opening spotlight item from each active bucket up front, then weaves
 *  remaining featured items with general desk/context editions without duplicate IDs. */
function interleaveSpotlight(buckets: ReadonlyArray<readonly Edition[]>, general: readonly Edition[]): Edition[] {
  const seen = new Set<string>();
  const out: Edition[] = [];
  const push = (item: Edition) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };

  for (const bucket of buckets) {
    if (bucket.length > 0) push(bucket[0]);
  }
  const maxBucketLen = buckets.reduce((max, b) => Math.max(max, b.length), 0);
  let genIdx = 0;
  for (let round = 1; round < maxBucketLen || genIdx < general.length; round += 1) {
    for (const bucket of buckets) {
      if (round < bucket.length) push(bucket[round]);
    }
    if (genIdx < general.length) push(general[genIdx++]);
  }
  return out;
}

function selectEdition(facts: Newsroom, sessionKey: number, shuffle: number, choice: EditionChoice = {}) {
  const activeContexts = resolveActiveContextPools(facts);
  const winnersCount = facts.roster.filter(p => p.won).length;
  const breakdownAnalysis = analyzeShareCardBreakdown(facts);
  const breakdownItems = resolveBreakdownEditions(breakdownAnalysis);
  const gameLore = resolveGameLoreEditions({
    gameBggId: facts.gameBggId,
    gameTitle: facts.gameTitle,
    desk: facts.desk,
    mode: facts.mode,
    winnersCount,
    activeContexts,
    isClose: facts.isClose,
    isBlowout: facts.isBlowout,
  });
  const recordLowItems = activeContexts.includes('recordLow') ? resolveContextPoolEditions('recordLow', facts.lowest) : [];
  const cellarGapItems = activeContexts.includes('cellarGap') ? resolveContextPoolEditions('cellarGap', facts.lowest) : [];
  const otherContextItems = activeContexts
    .filter(pool => pool !== 'recordLow' && pool !== 'cellarGap')
    .flatMap(pool => resolveContextPoolEditions(pool, facts.lowest));

  const seenEditions = new Set(choice.seenEditionIds ?? []), seenMusic = new Set(choice.seenMusicKeys ?? []);
  const primaryKind = breakdownAnalysis?.primary.kind;
  const hasBottomSpotlight = recordLowItems.length > 0 || cellarGapItems.length > 0;

  let articles: Edition[];
  let startIndex: number;
  if (hasBottomSpotlight) {
    const primaryBd = primaryKind ? breakdownItems.filter(item => item.signal === primaryKind) : [];
    const secondaryBd = primaryKind ? breakdownItems.filter(item => item.signal !== primaryKind) : breakdownItems;
    const bdOrdered = [...rotateList(primaryBd, sessionKey), ...rotateList(secondaryBd, sessionKey)];
    const recLowRot = rotateList(recordLowItems, sessionKey);
    const cellarRot = rotateList(cellarGapItems, sessionKey);
    const loreRot = rotateList(gameLore, sessionKey);
    const generalRot = rotateList(interleave(editions[facts.desk], otherContextItems), sessionKey);

    const orderedBuckets = (bdOrdered.length > 0
      ? [bdOrdered, recLowRot, cellarRot, loreRot]
      : recLowRot.length > 0
        ? [recLowRot, cellarRot, loreRot]
        : [loreRot, cellarRot]
    ).filter(bucket => bucket.length > 0);

    const unseenBuckets = orderedBuckets
      .map(bucket => bucket.filter(item => !seenEditions.has(item.id)))
      .filter(bucket => bucket.length > 0);
    const unseenGeneral = generalRot.filter(item => !seenEditions.has(item.id));
    articles = unseenBuckets.length || unseenGeneral.length
      ? interleaveSpotlight(unseenBuckets, unseenGeneral)
      : interleaveSpotlight(orderedBuckets, generalRot);
    startIndex = 0;
  } else {
    const featuredEditions = interleaveGameLore(breakdownItems, gameLore);
    const everyEdition = interleaveGameLore(featuredEditions, interleave(editions[facts.desk], otherContextItems));
    // Prefer issues and songs this group has not printed yet; only when all of the
    // candidates have been seen does the wheel start again from the full set.
    const unseenEditions = everyEdition.filter(item => !seenEditions.has(item.id));
    articles = unseenEditions.length ? unseenEditions : everyEdition;
    const primaryBdIds = new Set(
      primaryKind ? breakdownItems.filter(item => item.signal === primaryKind).map(item => item.id) : [],
    );
    const primaryIndices = articles.map((item, idx) => primaryBdIds.has(item.id) ? idx : -1).filter(idx => idx >= 0);
    const bdIndices = articles.map((item, idx) => isBreakdownEditionId(item.id) ? idx : -1).filter(idx => idx >= 0);
    const loreIndices = articles.map((item, idx) => isGameLoreEditionId(item.id) ? idx : -1).filter(idx => idx >= 0);
    startIndex = primaryIndices.length
      ? primaryIndices[modulo(sessionKey, primaryIndices.length)]
      : bdIndices.length
        ? bdIndices[modulo(sessionKey, bdIndices.length)]
        : loreIndices.length
          ? loreIndices[modulo(sessionKey, loreIndices.length)]
          : modulo(sessionKey, articles.length);
  }
  // Two-axis music engine (Game Overrides & Themes x Situation Pools) locked strictly
  // to the angle & allowed mood of the displayed edition, with a 10-turn anti-repeat window.
  const deskTracks = getSoundtrackVi(facts);
  const a = articles.length, deskM = Math.max(1, deskTracks.length);
  let gcd = a, n = deskM;
  while (n) [gcd, n] = [n, gcd % n];
  const phaseAt = (step: number) => {
    const lap = Math.floor(modulo(step, a * deskM) / (a * deskM / gcd));
    return lap * (gcd === 2 ? 3 : 1);
  };
  const articleAt = (step: number) => articles[modulo(startIndex + modulo(step, a) + phaseAt(step), a)];
  const storyStep = Number.isFinite(choice.storySeed) ? Math.trunc(choice.storySeed!) : shuffle;
  const musicOffset = Number.isFinite(choice.musicSeed) ? Math.max(0, Math.trunc(choice.musicSeed!)) : 0;
  const article = articleAt(storyStep);

  const profile = resolveGameLoreProfile(facts.gameBggId, facts.gameTitle);
  const sessionOutcome: MusicOutcomeFilter = facts.mode === 'coop'
    ? (facts.desk === 'coopWon' ? 'coopWon' : 'coopLost')
    : (facts.desk === 'tie' || (facts.mode === 'win_only' && winnersCount > 1) ? 'tie' : 'win');
  const gameOverrides: MusicEntry[] = (profile ? (GAME_MUSIC_OVERRIDES[profile.slug] ?? []) : [])
    .filter(item => !item.onlyOutcomes || item.onlyOutcomes.includes(sessionOutcome));
  const gameThemes: MusicEntry[] = profile
    ? (GAME_THEME_MAP[profile.slug] ?? []).flatMap(tag => THEME_MUSIC_POOLS[tag])
    : [];

  const interleaveUniqueMusic = (left: readonly MusicEntry[], right: readonly MusicEntry[]): MusicEntry[] => {
    const out: MusicEntry[] = [];
    const seen = new Set<string>();
    const push = (item: MusicEntry) => {
      const k = musicTrackKey(item);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(item);
    };
    let i = 0, j = 0;
    while (i < left.length || j < right.length) {
      if (i < left.length) push(left[i++]);
      if (j < right.length) push(right[j++]);
    }
    return out;
  };

  const isBottomArticleFor = (ed: Edition): boolean => {
    const matchedContext = activeContexts.find(pool => contextEditions[pool].some(item => item.id === ed.id));
    const bd = isBreakdownEditionId(ed.id) ? breakdownItems.find(item => item.id === ed.id) : undefined;
    const lore = isGameLoreEditionId(ed.id) ? gameLore.find(item => item.id === ed.id) : undefined;
    return matchedContext === 'recordLow'
      || matchedContext === 'cellarGap'
      || matchedContext === 'negativeLast'
      || bd?.signal === 'breakdownDrag'
      || Boolean(lore?.outcomes?.includes('negativeLast'));
  };

  const currentArticleIsLossLocked = facts.desk === 'coopLost' || isBottomArticleFor(article);

  const buildOrderedMusicPool = (ed: Edition): { primary: MusicEntry[]; fallback: MusicEntry[]; totalUnique: number } => {
    const matchedContext = activeContexts.find(pool => contextEditions[pool].some(item => item.id === ed.id));
    const bd = isBreakdownEditionId(ed.id) ? breakdownItems.find(item => item.id === ed.id) : undefined;
    const lore = isGameLoreEditionId(ed.id) ? gameLore.find(item => item.id === ed.id) : undefined;

    const filterMood = (list: readonly MusicEntry[], moods: readonly MusicMood[]) =>
      list.filter(item => moods.includes(item.mood));

    let tier1: MusicEntry[] = [];
    let tier2: MusicEntry[] = [];
    let tier3: MusicEntry[] = [];

    const isBottomArticle = isBottomArticleFor(ed);

    if (isBottomArticle) {
      const bottomCtx = (matchedContext === 'recordLow' || matchedContext === 'cellarGap' || matchedContext === 'negativeLast')
        ? matchedContext
        : bd?.signal === 'breakdownDrag' ? 'cellarGap' : 'negativeLast';
      const anchor = bottomCtx === 'recordLow'
        ? contextMusic.recordLow.slice(0, 1)
        : bottomCtx === 'cellarGap' ? contextMusic.cellarGap.slice(0, 3) : [];
      tier1 = filterMood([...gameOverrides, ...anchor], ['loss']);
      tier2 = filterMood([...contextMusic[bottomCtx], ...gameThemes], ['loss']);
      tier3 = filterMood(bottomTableMusic, ['loss']);
    } else if (facts.desk === 'coopLost') {
      tier1 = filterMood([...gameOverrides, ...gameThemes], ['loss']);
      tier2 = filterMood(musicBank.coopLost, ['loss']);
      tier3 = filterMood(bottomTableMusic, ['loss']);
    } else if (bd?.signal === 'breakdownCarry'
      || matchedContext === 'streak'
      || matchedContext === 'record'
      || facts.desk === 'blowout'
      || (lore?.outcomes?.length === 1 && lore.outcomes[0] === 'blowout')) {
      const moods: readonly MusicMood[] = facts.lowest ? ['neutral', 'win'] : ['win'];
      const sit = matchedContext === 'streak'
        ? contextMusic.streak
        : matchedContext === 'record'
          ? contextMusic.record
          : musicBank[facts.lowest ? 'lowest' : 'blowout'];
      tier1 = filterMood(gameOverrides, moods);
      tier2 = interleaveUniqueMusic(filterMood(gameThemes, moods), filterMood(sit, moods));
      tier3 = filterMood(facts.lowest ? musicBank.standard : musicBank.blowout, moods);
    } else if (bd?.signal === 'breakdownSwing'
      || facts.desk === 'close'
      || (lore?.outcomes?.length === 1 && lore.outcomes[0] === 'close')) {
      tier1 = [...musicBank.close];
      tier2 = filterMood([...gameOverrides, ...gameThemes], ['loss', 'chaos']);
      tier3 = filterMood(musicBank.standard, ['win', 'neutral']);
    } else if (matchedContext === 'duel' || matchedContext === 'marathon' || matchedContext === 'blitz') {
      const ctxMoods: readonly MusicMood[] = matchedContext === 'duel'
        ? ['win', 'chaos']
        : matchedContext === 'marathon' ? ['neutral'] : ['chaos'];
      tier1 = [...contextMusic[matchedContext]];
      tier2 = filterMood([...gameOverrides, ...gameThemes], ctxMoods);
      tier3 = filterMood(musicBank.standard, ['win', 'neutral']);
    } else if (facts.desk === 'coopWon') {
      tier1 = [...filterMood(gameOverrides, ['win', 'neutral']), ...filterMood(gameThemes, ['win'])];
      tier2 = [...musicBank.coopWon];
      tier3 = filterMood(musicBank.standard, ['win', 'neutral']);
    } else if (facts.desk === 'tie') {
      tier1 = [...musicBank.tie];
      tier2 = filterMood([...gameOverrides, ...gameThemes], ['neutral']);
      tier3 = [...musicBank.coopWon, ...musicBank.standard]
        .filter(item => item.mood !== 'loss' && item.musicTitle !== 'The Winner Takes It All');
    } else if (lore) {
      const moods: readonly MusicMood[] = ['win', 'neutral', 'chaos'];
      const themeTracks = filterMood(gameThemes, moods);
      tier1 = filterMood(gameOverrides, moods);
      if (facts.desk === 'standard' && themeTracks.length > 0) {
        tier2 = themeTracks;
      } else {
        const deskSit = filterMood(musicBank[facts.desk], moods);
        tier2 = interleaveUniqueMusic(themeTracks, deskSit);
      }
      tier3 = filterMood(musicBank.standard, moods);
    } else {
      const moods: readonly MusicMood[] = facts.desk === 'lowest'
        ? ['neutral', 'win']
        : facts.desk === 'crowded' ? ['chaos', 'win'] : ['win', 'neutral', 'chaos'];
      const themeTracks = filterMood(gameThemes, moods);
      if (facts.desk === 'standard' && themeTracks.length > 0) {
        tier1 = filterMood(gameOverrides, moods);
        tier2 = themeTracks;
        tier3 = filterMood(musicBank.standard, moods);
      } else {
        const deskSit = filterMood(musicBank[facts.desk], moods);
        tier1 = interleaveUniqueMusic(filterMood(gameOverrides, moods), deskSit);
        tier2 = themeTracks;
        tier3 = filterMood(musicBank.standard, ['win', 'neutral']);
      }
    }

    const rotated = [...tier1, ...rotateList(tier2, sessionKey), ...rotateList(tier3, sessionKey)];
    const unique: MusicEntry[] = [];
    const seenKeysInPool = new Set<string>();
    for (const item of rotated) {
      const key = musicTrackKey(item);
      if (seenKeysInPool.has(key)) continue;
      seenKeysInPool.add(key);
      unique.push(item);
    }
    const unseen = unique.filter(item => !seenMusic.has(musicTrackKey(item)));
    const seen = unique.filter(item => seenMusic.has(musicTrackKey(item)));
    return { primary: unseen.length ? unseen : unique, fallback: unseen.length ? seen : [], totalUnique: unique.length };
  };

  const isPureSingleDesk = !gameOverrides.length
    && !gameThemes.length
    && !activeContexts.length
    && !breakdownItems.length
    && musicBank[facts.desk].length >= 8;

  const pureDeskTracks = isPureSingleDesk ? (() => {
    const raw = musicBank[facts.desk];
    const unseen = raw.filter(item => !seenMusic.has(musicTrackKey(item)));
    return unseen.length ? unseen : raw;
  })() : undefined;

  const currentPool = buildOrderedMusicPool(article);
  const m = pureDeskTracks ? Math.max(1, pureDeskTracks.length) : Math.max(1, currentPool.totalUnique);

  const pickTrackAtStep = (step: number): MusicEntry | undefined => {
    if (pureDeskTracks) {
      return pureDeskTracks[modulo(step, Math.max(1, pureDeskTracks.length))];
    }
    const passSize = 10;
    const stepInPass = modulo(step, passSize);
    const passBase = step - stepInPass;
    const usedKeys = new Set<string>();
    const usedQuotes = new Set<string>();

    const pickUnused = (list: readonly MusicEntry[], requireUnusedQuote: boolean) => {
      for (const candidate of list) {
        const key = musicTrackKey(candidate);
        if (usedKeys.has(key)) continue;
        const quote = candidate.musicQuote?.trim();
        if (requireUnusedQuote && quote && usedQuotes.has(quote)) continue;
        return candidate;
      }
      return undefined;
    };

    let selected: MusicEntry | undefined;
    for (let i = 0; i <= stepInPass; i += 1) {
      const s = passBase + i;
      const stepPool = buildOrderedMusicPool(articleAt(s));
      const picked = pickUnused(stepPool.primary, true)
        ?? pickUnused(stepPool.fallback, true)
        ?? pickUnused(stepPool.primary, false)
        ?? pickUnused(stepPool.fallback, false)
        ?? stepPool.primary[0];
      if (picked) {
        usedKeys.add(musicTrackKey(picked));
        if (picked.musicQuote?.trim()) usedQuotes.add(picked.musicQuote.trim());
      }
      if (i === stepInPass) selected = picked;
    }
    return selected;
  };

  let chosen: MusicEntry | undefined;

  // 1. Honor lockedMusicKey when switching stories unless crossing the strict loss mood-lock boundary.
  if (choice.lockedMusicKey) {
    const lockedEntry = findMusicEntryByKey(choice.lockedMusicKey);
    if (lockedEntry) {
      const lossLockFlipped = typeof choice.lockedFromLossArticle === 'boolean'
        && choice.lockedFromLossArticle !== currentArticleIsLossLocked;
      const moodViolation = currentArticleIsLossLocked
        ? lockedEntry.mood !== 'loss'
        : (lockedEntry.mood === 'loss' && facts.desk !== 'close');
      if (!lossLockFlipped && !moodViolation) {
        chosen = lockedEntry;
      }
    }
  }

  // 2. Independent "New Track" cycling strictly inside the displayed article's 2-axis pool with passSize = 10.
  if (!chosen && musicOffset > 0) {
    if (pureDeskTracks) {
      const baseIndex = choice.baseMusicKey
        ? pureDeskTracks.findIndex(item => musicTrackKey(item) === choice.baseMusicKey)
        : modulo(storyStep, Math.max(1, pureDeskTracks.length));
      const startIdx = baseIndex >= 0 ? baseIndex : modulo(storyStep, Math.max(1, pureDeskTracks.length));
      chosen = pureDeskTracks[modulo(startIdx + musicOffset, Math.max(1, pureDeskTracks.length))];
    } else {
      const passSize = 10;
      const stepInPass = modulo(musicOffset, passSize);
      const usedKeys = new Set<string>();
      const usedQuotes = new Set<string>();

      const seedTrack = (choice.baseMusicKey ? findMusicEntryByKey(choice.baseMusicKey) : undefined)
        ?? pickTrackAtStep(storyStep);
      if (seedTrack && stepInPass > 0) {
        usedKeys.add(musicTrackKey(seedTrack));
        if (seedTrack.musicQuote?.trim()) usedQuotes.add(seedTrack.musicQuote.trim());
      }

      const pickUnused = (list: readonly MusicEntry[], requireUnusedQuote: boolean) => {
        for (const candidate of list) {
          const key = musicTrackKey(candidate);
          if (usedKeys.has(key)) continue;
          const quote = candidate.musicQuote?.trim();
          if (requireUnusedQuote && quote && usedQuotes.has(quote)) continue;
          return candidate;
        }
        return undefined;
      };

      const iterations = stepInPass === 0 ? 1 : stepInPass;
      for (let i = 0; i < iterations; i += 1) {
        const picked = pickUnused(currentPool.primary, true)
          ?? pickUnused(currentPool.fallback, true)
          ?? pickUnused(currentPool.primary, false)
          ?? pickUnused(currentPool.fallback, false)
          ?? currentPool.primary[0];
        if (picked) {
          usedKeys.add(musicTrackKey(picked));
          if (picked.musicQuote?.trim()) usedQuotes.add(picked.musicQuote.trim());
        }
        chosen = picked;
      }
    }
  }

  // 3. Default Shuffle All / initial pairing (or mood-lock re-selection on New Story).
  if (!chosen) {
    chosen = pickTrackAtStep(storyStep);
  }

  const track = chosen
    ? {
        musicTitle: chosen.musicTitle,
        musicArtist: chosen.musicArtist,
        ...(chosen.musicQuote ? { musicQuote: chosen.musicQuote } : {}),
      }
    : { musicTitle: '', musicArtist: '' };
  const words = resolveShareEditorialWords(facts);
  const fill = (copy: string) => interpolateShareEditorial(copy, words);
  return { ...track, musicKey: chosen ? musicTrackKey(chosen) : undefined,
    isLossLockedMusic: currentArticleIsLossLocked,
    editionId: article.id, headline: choice.customHeadline ?? fill(article.headline), subhead: fill(article.subhead),
    dispatch: choice.customDispatch ?? fill(article.dispatch), footer: fill(article.footer), pairCount: a * m };
}

/** The eighth row becomes an overflow notice only when the roster exceeds eight. */
function visibleRoster<T>(rows: T[]) {
  return rows.length <= 8 ? { rows, overflow: undefined } : { rows: rows.slice(0, 7), overflow: rows.length - 7 };
}

/**
 * Pure data builder preparing display payload for the Session Share Card.
 * Fully decoupled from DOM/Canvas to enable deterministic unit testing.
 */
export function buildSessionShareCardData(
  session: PlaySession,
  context: BuildShareCardContext = {}
): SessionShareCardData {
  const {
    game,
    allSessions = [],
    players = [],
    locations = [],
    allowPhotoFormat,
    shuffleSeed,
    storySeed,
    musicSeed,
    lockedMusicKey,
    lockedFromLossArticle,
    baseMusicKey,
    customHeadline,
    customCaption,
    customDispatch,
    seenEditionIds,
    seenMusicKeys,
  } = context;
  const resolvedShuffleSeed = Number.isFinite(shuffleSeed) ? Math.trunc(shuffleSeed!) : 0;
  const sessionKey = stableHash(`${session.id}|${session.createdAt}|${session.gameId}`);
  const resolvedCustomHeadline = cleanCustomHeadline(customHeadline ?? customCaption);
  const resolvedCustomDispatch = cleanCustomDispatch(customDispatch);
  const { mode, resolved, winnerIds, coopOutcome } = resolveShareResult(session, game);

  // 2. Resolve common metadata
  const gameTitle = (game?.name || session.gameName || 'Untitled Game').trim();
  const coverUrl = game?.image?.trim() || game?.thumbnail?.trim() || session.gameThumbnail?.trim() || '';
  const tablePhotoUrl = Array.isArray(session.photos)
    ? session.photos.find((photo) => typeof photo === 'string' && photo.trim())?.trim() : undefined;
  const hasPlate = typeof allowPhotoFormat === 'boolean' ? allowPhotoFormat : true;
  const calendarDate = extractCalendarDate(session.datePlayed);
  const [dateYear, dateMonth, dateDay] = calendarDate.split('-').map(Number);
  const dateFormatted = calendarDate && MONTHS[dateMonth - 1] ? `${MONTHS[dateMonth - 1]} ${dateDay}, ${dateYear}` : 'Date unknown';
  const filenameDate = calendarDate || 'play';

  // Canonical venue lookup
  let locationName: string | undefined;
  if (session.location && session.location.trim()) {
    const rawLoc = session.location.trim();
    const locKey = normalizeLocationKey(rawLoc);
    const matched = locations.find((l) => normalizeLocationKey(l.name) === locKey);
    locationName = matched ? matched.name : rawLoc;
  }

  const venueDateFormatted = locationName
    ? `${locationName} · ${dateFormatted}`
    : dateFormatted;

  // Duration
  let durationFormatted: string | undefined;
  if (typeof session.durationMinutes === 'number' && Number.isFinite(session.durationMinutes) && session.durationMinutes > 0) {
    durationFormatted = formatDuration(session.durationMinutes) || undefined;
  }

  // Player count
  const rawPlayers = Array.isArray(session.players) ? session.players : [];
  const playerCountFormatted = `${rawPlayers.length} ${rawPlayers.length === 1 ? 'player' : 'players'}`;

  // Player map lookup
  const playerStoreMap = new Map<string, Player>();
  for (const p of players) {
    if (p.id) {
      playerStoreMap.set(p.id, p);
    }
  }

  const getPlayerDetails = (p: { playerId: string; playerName?: string }) => {
    const storePlayer = playerStoreMap.get(p.playerId);
    const resolvedName = (storePlayer?.name || p.playerName || 'Player').trim();
    const avatar = resolvePlayerAvatar(storePlayer, resolvedName);
    return { playerId: p.playerId, playerName: resolvedName, ...avatar };
  };

  // Play #N calculation
  const targetGameId = session.gameId;
  const gameSessions = allSessions.filter((s) => {
    if (targetGameId && s.gameId) {
      return s.gameId === targetGameId;
    }
    return s.gameName?.toLowerCase() === session.gameName?.toLowerCase();
  });

  const hasCurrentSession = gameSessions.some((s) => s.id === session.id);
  const orderedSessions = hasCurrentSession ? [...gameSessions] : [...gameSessions, session];

  orderedSessions.sort((a, b) => {
    const dComp = (a.datePlayed || '').localeCompare(b.datePlayed || '');
    if (dComp !== 0) return dComp;
    const cComp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (cComp !== 0) return cComp;
    return (a.id || '').localeCompare(b.id || '');
  });

  const sessionIndex = orderedSessions.findIndex((s) => s.id === session.id);
  const playNumber = sessionIndex >= 0 ? sessionIndex + 1 : orderedSessions.length;
  const playIndexFormatted = `Play #${formatNumber(playNumber)}`;

  // Clean print serial, barcode, and colophon (never raw ISO timestamp)
  const ticketSerial = `NO. ${String(playNumber).padStart(4, '0')}`;
  const dateCompact = (calendarDate || '').replace(/-/g, '') || '20261124';
  const ticketBarcode = `HEO-${playNumber}-${dateCompact}`;
  const colophonText = `${playIndexFormatted.toUpperCase()} · ${dateFormatted.toUpperCase()}`;

  const resultStatus: ShareCardResultStatus = resolved ? 'resolved' : 'pending';
  const historicalDrama = resolved
    ? detectHistoricalDrama(session, allSessions, game, players) ?? undefined
    : undefined;

  const hasRequestedStyle = context.style !== undefined || context.format !== undefined;
  const resolvedRequestedFormat = hasRequestedStyle
    ? normalizeShareCardFormat(context.style ?? context.format)
    : undefined;

  const base = {
    mode, gameTitle, coverUrl, tablePhotoUrl, dateFormatted, filenameDate, colophonText,
    issueLabel: `No. ${playNumber}${resolvedShuffleSeed ? `.${Math.abs(resolvedShuffleSeed) + 1}` : ''}`,
    locationName, venueDateFormatted, durationFormatted, playerCountFormatted, playIndexFormatted,
    playNumber, ticketSerial, ticketBarcode,
    resultStatus,
    historicalDrama,
    isNewRecord: false, isNewRecordLow: false, hasCellarGap: false, lowestScoreWins: false,
    shuffleSeed: resolvedShuffleSeed, customHeadline: resolvedCustomHeadline, customCaption: resolvedCustomHeadline, customDispatch: resolvedCustomDispatch,
  };
  const presentation = (
    desk: Desk,
    calloutBadge: string,
    extras: {
      winnerGameStreak?: number;
      isNewRecord?: boolean;
      isNewRecordLow?: boolean;
      previousWorstScore?: number;
      isClose?: boolean;
      isBlowout?: boolean;
    } = {},
  ) => {
    if (!resolved) {
      const pendingFormat = resolvedRequestedFormat ?? 'broadsheet';
      return { format: pendingFormat, style: normalizeShareCardStyle(pendingFormat), kicker: 'TABLE NEWS', stamp: 'PENDING',
        calloutBadge: 'RESULT PENDING', headline: resolvedCustomHeadline ?? 'Result pending',
        subhead: 'This game has no final result yet.', dispatch: '', musicTitle: '', musicArtist: '', footer: '' };
    }
    const { pairCount, ...copy } = selectEdition({ desk, mode, gameBggId: game?.bggId, gameTitle,
      roster: rawPlayers.map(p => ({ name: getPlayerDetails(p).playerName, score: Number.isFinite(p.score) ? p.score : undefined, won: winnerIds.has(p.playerId), scoreBreakdown: p.scoreBreakdown })),
      lowest: mode === 'points' && resolveSessionLowestScoreWins(session, game),
      durationMinutes: session.durationMinutes, teamScore: mode === 'coop' ? resolveSessionTeamScore(session) : undefined,
      scoringSheetSnapshot: session.scoringSheetSnapshot,
      winnerGameStreak: extras.winnerGameStreak, isNewRecord: extras.isNewRecord,
      isNewRecordLow: extras.isNewRecordLow, previousWorstScore: extras.previousWorstScore,
      isClose: extras.isClose, isBlowout: extras.isBlowout,
    }, sessionKey, resolvedShuffleSeed, {
      storySeed,
      musicSeed,
      lockedMusicKey,
      lockedFromLossArticle,
      baseMusicKey,
      customHeadline: resolvedCustomHeadline,
      customDispatch: resolvedCustomDispatch,
      seenEditionIds,
      seenMusicKeys,
    });
    const finalFormat = resolvedRequestedFormat ?? selectFormat(sessionKey, resolvedShuffleSeed, hasPlate, pairCount);
    return { ...copy, format: finalFormat, style: normalizeShareCardStyle(finalFormat),
      kicker: 'THE TABLE CHRONICLE', stamp: calloutBadge, calloutBadge };
  };
  const tableDesk = rawPlayers.length >= 5 ? 'crowded' : 'standard';

  if (mode === 'coop') {
    const teamScore = resolveSessionTeamScore(session);
    const team = visibleRoster(rawPlayers.map(getPlayerDetails));
    return {
      ...base, ...presentation(coopOutcome === 'won' ? 'coopWon' : 'coopLost', coopOutcome === 'won' ? 'TEAM WIN' : 'TEAM LOSS'),
      coopOutcome, teamScoreFormatted: teamScore === undefined ? undefined : formatNumber(teamScore),
      teamPlayers: team.rows, overflowTeamCount: team.overflow,
    };
  }

  let winnerGameStreak: number | undefined;
  if (winnerIds.size === 1) {
    const [winnerId] = winnerIds;
    let streak = 1;
    for (let i = sessionIndex - 1; i >= 0; i--) {
      if (!resolveShareResult(orderedSessions[i], game).winnerIds.has(winnerId)) break;
      streak++;
    }
    if (streak > 1) winnerGameStreak = streak;
  }

  if (mode === 'win_only') {
    // A shared win (e.g. a hidden-role team) isn't necessarily a score tie.
    const winners = rawPlayers.filter((p) => winnerIds.has(p.playerId));
    const others = rawPlayers.filter((p) => !winnerIds.has(p.playerId));
    const visible = visibleRoster([...winners, ...others]);
    const rows = visible.rows.map(getPlayerDetails);
    return {
      ...base, ...presentation(tableDesk, winners.length > 1 ? `${formatNumber(winners.length)} WINNERS` : 'WINNER', { winnerGameStreak }),
      winnerGameStreak, winners: rows.slice(0, winners.length), otherPlayers: rows.slice(winners.length),
      overflowOtherCount: visible.overflow,
    };
  }

  const lowestScoreWins = resolveSessionLowestScoreWins(session, game);
  // Recorded results can break a points tie; don't give the lead row to a
  // non-winner merely because their name sorts ahead of the actual winner.
  const sorted = [...rawPlayers].sort((a, b) => {
    const winnerOrder = Number(winnerIds.has(b.playerId)) - Number(winnerIds.has(a.playerId));
    if (winnerOrder) return winnerOrder;
    if (Number.isFinite(a.score) && Number.isFinite(b.score) && a.score !== b.score) {
      return lowestScoreWins ? a.score! - b.score! : b.score! - a.score!;
    }
    if (Number.isFinite(a.score) !== Number.isFinite(b.score)) return Number.isFinite(a.score) ? -1 : 1;
    return (a.rank ?? Infinity) - (b.rank ?? Infinity) || (a.playerName || '').localeCompare(b.playerName || '');
  });
  const topScore = sorted[0]?.score;
  const runnerScore = sorted[1]?.score;
  const scoreMargin = resolved && winnerIds.size === 1 && topScore !== undefined && runnerScore !== undefined
    ? (lowestScoreWins ? runnerScore - topScore : topScore - runnerScore) : undefined;
  // If an imported manual winner did not win on points, don't claim a margin.
  const margin = scoreMargin !== undefined && scoreMargin >= 0 ? scoreMargin : undefined;
  const close = margin !== undefined && margin > 0 && margin <= 2;
  const blowout = margin !== undefined && !close &&
    (margin >= 15 || (runnerScore !== undefined && runnerScore > 0 && margin / runnerScore >= 0.25));
  const shared = winnerIds.size > 1;
  const desk: Desk = shared ? 'tie' : lowestScoreWins ? 'lowest' : close ? 'close' : blowout ? 'blowout' : tableDesk;

  // Compare only settled, earlier points results for this game.
  let previousBest: number | undefined;
  let priorValidPointsSessions = 0;
  let previousWorst: number | undefined;
  if (resolved) {
    for (const previous of orderedSessions.slice(0, sessionIndex)) {
      if ((previous.status as string | undefined) === 'pending') continue;
      const result = resolveShareResult(previous, game);
      if (!result.resolved || result.mode !== 'points') continue;
      for (const { score } of previous.players) {
        if (previousBest === undefined || (lowestScoreWins ? score! < previousBest : score! > previousBest)) previousBest = score!;
      }
      if (resolveSessionLowestScoreWins(previous, game) !== lowestScoreWins) continue;
      const prevScores = (Array.isArray(previous.players) ? previous.players : [])
        .map((p) => p.score)
        .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
      if (prevScores.length < 2) continue;
      priorValidPointsSessions += 1;
      for (const s of prevScores) {
        if (previousWorst === undefined || (lowestScoreWins ? s > previousWorst : s < previousWorst)) previousWorst = s;
      }
    }
  }
  const isNewRecord = previousBest !== undefined && topScore !== undefined && (lowestScoreWins ? topScore < previousBest : topScore > previousBest);
  const bottomAnalysis = resolved
    ? analyzeBottomTable({
        desk,
        mode,
        gameBggId: game?.bggId,
        gameTitle,
        roster: rawPlayers.map((p) => ({
          name: getPlayerDetails(p).playerName,
          score: Number.isFinite(p.score) ? p.score : undefined,
          won: winnerIds.has(p.playerId),
          scoreBreakdown: p.scoreBreakdown,
        })),
        lowest: lowestScoreWins,
        isNewRecordLow: priorValidPointsSessions >= 5 && previousWorst !== undefined,
        previousWorstScore: previousWorst,
      })
    : { hasRecordLow: false, hasCellarGap: false };
  const isNewRecordLow = bottomAnalysis.hasRecordLow;
  const hasCellarGap = bottomAnalysis.hasCellarGap;
  const calloutBadge = isNewRecord ? '★ NEW RECORD' : shared ? 'SHARED WIN'
    : close ? `CLOSE CALL · +${formatNumber(margin)}` : blowout ? `BIG WIN · +${formatNumber(margin)}`
    : margin === 0 ? 'LEVEL ON POINTS' : margin !== undefined ? `+${formatNumber(margin)} POINTS AHEAD` : 'WINNER';
  const microTag = shared ? 'Shared win' : close ? `Close call · +${formatNumber(margin)} pts`
    : margin === 0 ? 'Level on points' : margin !== undefined ? `+${formatNumber(margin)} pts ahead` : undefined;
  let rank = 1;
  const leaderboard = visibleRoster(sorted.map((p, i): ShareCardPointsPlayer => {
    const isWinner = winnerIds.has(p.playerId);
    if (i && (p.score !== sorted[i - 1].score || isWinner !== winnerIds.has(sorted[i - 1].playerId))) rank = i + 1;
    const score = Number.isFinite(p.score) ? p.score! : 0;
    const ratio = !resolved ? 0 : lowestScoreWins ? Math.max(1, topScore ?? 0) / Math.max(1, score)
      : topScore && topScore > 0 ? Math.max(0, score) / topScore : 1;
    return {
      ...getPlayerDetails(p), rank: resolved ? p.rank ?? rank : 0, score,
      scoreFormatted: Number.isFinite(p.score) ? formatNumber(score) : '—', isWinner,
      scorePercentage: resolved ? Math.max(15, Math.min(100, Math.round(ratio * 100))) : 0,
      microTag: isWinner ? microTag : undefined,
      gapFromLeaderText: resolved && !isWinner && topScore !== undefined && score !== topScore
        ? `${score > topScore ? '+' : '-'}${formatNumber(Math.abs(score - topScore))}` : undefined,
    };
  }));
  return {
    ...base, ...presentation(desk, calloutBadge, {
      winnerGameStreak,
      isNewRecord,
      isNewRecordLow,
      previousWorstScore: previousWorst,
      isClose: close && !shared,
      isBlowout: blowout && !shared,
    }),
    lowestScoreWins, isNewRecord, isNewRecordLow, hasCellarGap, winnerGameStreak,
    leaderboard: leaderboard.rows, overflowPlayerCount: leaderboard.overflow,
  };
}