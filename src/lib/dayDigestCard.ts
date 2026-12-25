import { BoardGame, GameLocation, PlaySession, Player } from '../types';
import { getDeterministicAvatar } from './boardgameAvatars';
import {
  formatNumber,
  getWoodenSpoonPlayerIds,
  normalizeLocationKey,
  resolveAvatarImage,
  toLocalCalendarDate,
} from './utils';
import { isPendingPointsResult, resolveSessionLowestScoreWins, resolveSessionTeamScore } from './sessionResults';
import { resolveShareResult } from './sessionShareEligibility';
import { formatDuration } from './shareCard';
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
} from './shareCardMusic';
import { resolveGameLoreProfile } from './shareCardGameLore';

export type DayArchetype = 'sweep' | 'split' | 'marathon' | 'coop' | 'classic';
export type DayDigestStyle = 'newspaper' | 'magazine';

export function normalizeDayDigestStyle(value?: string | null): DayDigestStyle {
  return value === 'magazine' ? 'magazine' : 'newspaper';
}

export interface DayDigestHonouree {
  id?: string;
  name: string;
  avatarUrl?: string;
  avatarEmoji?: string;
  color: string;
  monogram: string;
}

export interface EligibleDayDigestDay {
  dateKey: string;
  dateFormatted: string;
  totalGames: number;
  uniqueGamesCount: number;
  primaryLocation?: string;
}

export interface DayDigestLineupItem {
  sessionId: string;
  gameName: string;
  winnerLabel: string;
  summaryLabel: string;
  isCoop: boolean;
}

export interface DayDigestAwardBox {
  label: string;
  value: string;
  subtext?: string;
}

export interface DayDigestCoverItem {
  gameId: string;
  gameName: string;
  coverUrl: string;
}

export interface DayDigestTemplate {
  id: string;
  archetype: DayArchetype;
  headline: string;
  commentary: string;
}

export interface DayDigestOptions {
  games?: readonly BoardGame[];
  gamesById?: ReadonlyMap<string, BoardGame>;
  players?: readonly Player[];
  locations?: readonly GameLocation[];
  style?: DayDigestStyle | string;
  storySeed?: number;
  trackSeed?: number;
  showMusic?: boolean;
  customHeadline?: string;
  customClosingNote?: string;
  photoIndex?: number;
  visualMode?: 'photo' | 'covers';
}

export interface DayDigestData {
  dateKey: string; // YYYY-MM-DD (local timezone)
  dateFormatted: string; // e.g. "Dec 7, 2026"
  issueCode: string; // e.g. "DAY-20261207"
  issueNumber: string; // e.g. "NO. 2026.1207"
  style: DayDigestStyle;
  archetype: DayArchetype;
  templateId: string;
  totalGames: number;
  uniqueGamesCount: number;
  totalDurationMinutes: number;
  durationFormatted?: string;
  uniquePlayersCount: number;
  uniquePlayerNames: string[];
  primaryLocation?: string;
  datelineText: string;
  headline: string;
  commentary: string;
  mvpBox: DayDigestAwardBox;
  mvpHonourees: DayDigestHonouree[];
  highlightBox: DayDigestAwardBox;
  highlightText: string;
  lineup: DayDigestLineupItem[];
  overflowCount: number;
  fullLineup?: DayDigestLineupItem[];
  dayPhotos: string[];
  selectedPhotoIndex: number;
  gameCovers: DayDigestCoverItem[];
  visualMode: 'photo' | 'covers';
  showMusic: boolean;
  musicTitle: string;
  musicArtist: string;
  musicQuote?: string;
  musicKey: string;
  customClosingNote?: string;
  storySeed: number;
  trackSeed: number;
}

export const MAX_DAY_DIGEST_LINEUP = 5;
export const MAX_DAY_DIGEST_HEADLINE = 100;
export const MAX_DAY_DIGEST_NOTE = 140;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Curated Play-Day Digest editorial templates (15 total, 3 per archetype).
 * Strictly A2-B1 cheerful newspaper English: NO gender pronouns, NO time-of-day words,
 * and NO fabricated match details beyond actual day statistics.
 */
export const DAY_DIGEST_TEMPLATES: readonly DayDigestTemplate[] = [
  // SWEEP (3)
  {
    id: 'day-sweep-01',
    archetype: 'sweep',
    headline: '{mvp} Ran the Whole Table!',
    commentary: '{games} games hit the felt across {uniqueGames} {boxWord}, and {mvp} took charge from start to finish. Every rival left planning a rematch.',
  },
  {
    id: 'day-sweep-02',
    archetype: 'sweep',
    headline: 'Clean Sweep Energy for {mvp}',
    commentary: 'Across {games} finished games with {players} at the table, {mvp} kept stacking wins. The scoreboard barely left room for anyone else.',
  },
  {
    id: 'day-sweep-03',
    archetype: 'sweep',
    headline: 'One Name Owned the Scorecard',
    commentary: '{mvp} led the entire {games}-game slate from {firstGame} through {lastGame}. The rest of the crew is already circling the next date.',
  },

  // SPLIT (3)
  {
    id: 'day-split-01',
    archetype: 'split',
    headline: 'Honours Shared Across the Table',
    commentary: '{winnersCount} different winners traded victories across {games} games. Nobody walked away with a monopoly on the trophy shelf.',
  },
  {
    id: 'day-split-02',
    archetype: 'split',
    headline: 'Back-and-Forth on Every Box',
    commentary: 'From {firstGame} to {lastGame}, the lead changed hands all day. {players} players kept every single result up for grabs.',
  },
  {
    id: 'day-split-03',
    archetype: 'split',
    headline: 'No Single Ruler at This Table',
    commentary: '{games} completed games produced {winnersCount} separate winners. Every match flipped the script from the one before.',
  },

  // MARATHON (3)
  {
    id: 'day-marathon-01',
    archetype: 'marathon',
    headline: 'A Full-Scale Tabletop Marathon',
    commentary: '{games} games and {uniqueGames} different boxes kept the table busy from {firstGame} to {lastGame}. {players} players put in a serious shift.',
  },
  {
    id: 'day-marathon-02',
    archetype: 'marathon',
    headline: '{games} Games Logged on One Slate!',
    commentary: 'Box after box came off the shelf as the crew powered through {uniqueGames} titles. Dice rolled, cards flew, and every seat stayed warm.',
  },
  {
    id: 'day-marathon-03',
    archetype: 'marathon',
    headline: 'Nonstop Action Across {uniqueGames} Titles',
    commentary: 'Opening with {firstGame} and closing on {lastGame}, the group stacked {games} full plays on the board. A stacked page for the archive.',
  },

  // CO-OP (3)
  {
    id: 'day-coop-01',
    archetype: 'coop',
    headline: 'All Hands on Deck Against the Board',
    commentary: 'The crew tackled {games} cooperative games together, finishing with a {coopWins}/{coopTotal} team record. Every plan was a group call.',
  },
  {
    id: 'day-coop-02',
    archetype: 'coop',
    headline: 'Teamwork Front and Center',
    commentary: '{players} players teamed up across {games} co-op tables from {firstGame} to {lastGame}. Final ledger for the squad: {coopWins}/{coopTotal} won.',
  },
  {
    id: 'day-coop-03',
    archetype: 'coop',
    headline: 'United Front at the Game Table',
    commentary: 'No rivals here—just {players} teammates facing {games} shared challenges. The board gave what it got, ending {coopWins}/{coopTotal}.',
  },

  // CLASSIC (3)
  {
    id: 'day-classic-01',
    archetype: 'classic',
    headline: 'A Crisp {games}-Game Table Session',
    commentary: '{players} players gathered for {games} completed games starting with {firstGame}. Good pace, clean scores, and fresh numbers for the books.',
  },
  {
    id: 'day-classic-02',
    archetype: 'classic',
    headline: 'Short Slate, Big Table Energy',
    commentary: 'Opening with {firstGame} and wrapping up on {lastGame}, the group logged {games} solid plays. Every round added another line to the archive.',
  },
  {
    id: 'day-classic-03',
    archetype: 'classic',
    headline: 'Fresh Ink in the Play Ledger',
    commentary: '{games} finished games brought {players} players around the felt. Compact schedule, plenty of laughs, and zero wasted turns.',
  },
];

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function modulo(n: number, size: number): number {
  if (size <= 0) return 0;
  return ((n % size) + size) % size;
}

function cleanSingleLine(value: string | undefined, maxChars: number): string | undefined {
  if (!value) return undefined;
  const compact = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!compact) return undefined;
  return Array.from(compact).slice(0, maxChars).join('');
}

export function formatCalendarDateLabel(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return dateKey || 'Date unknown';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthName = MONTHS[month - 1];
  return monthName ? `${monthName} ${day}, ${year}` : dateKey;
}

/**
 * Checks whether a session counts as a completed, settled game for Play-Day Digest.
 * Strictly excludes drafts, in-progress sessions, pending scores, and unresolved entries.
 */
export function isEligibleDayDigestSession(
  session: PlaySession | null | undefined,
  game?: BoardGame | null
): boolean {
  if (!session) return false;
  const status = session.status as string | undefined;
  if (status === 'draft' || status === 'in_progress' || status === 'pending') return false;
  if (isPendingPointsResult(session)) return false;
  if (!toLocalCalendarDate(session.datePlayed)) return false;
  const res = resolveShareResult(session, game);
  return res.resolved;
}

/**
 * Groups completed sessions strictly by local calendar date (`toLocalCalendarDate`, UTC+7 safe)
 * and sorts each day's plays chronologically ascending by `createdAt` then `id`.
 */
export function groupSessionsByLocalDay(
  sessions: readonly PlaySession[],
  gamesById?: ReadonlyMap<string, BoardGame>
): Map<string, PlaySession[]> {
  const map = new Map<string, PlaySession[]>();
  for (const session of sessions) {
    const game = session.gameId ? gamesById?.get(session.gameId) : undefined;
    if (!isEligibleDayDigestSession(session, game)) continue;
    const key = toLocalCalendarDate(session.datePlayed);
    if (!key) continue;
    const bucket = map.get(key);
    if (bucket) bucket.push(session);
    else map.set(key, [session]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => {
      const cComp = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (cComp !== 0) return cComp;
      const dComp = (a.datePlayed || '').localeCompare(b.datePlayed || '');
      if (dComp !== 0) return dComp;
      return (a.id || '').localeCompare(b.id || '');
    });
  }
  return map;
}

/**
 * Lists all local calendar dates eligible for Play-Day Digest (`>= 2` completed sessions),
 * sorted newest -> oldest with game counts and primary location.
 */
export function listEligibleDayDigestDays(
  sessions: readonly PlaySession[],
  gamesById?: ReadonlyMap<string, BoardGame>,
  locations?: readonly GameLocation[]
): EligibleDayDigestDay[] {
  const locationsByKey = new Map<string, string>();
  if (locations) {
    for (const loc of locations) {
      const k = normalizeLocationKey(loc.name);
      if (k && !locationsByKey.has(k)) locationsByKey.set(k, loc.name.trim());
    }
  }

  const grouped = groupSessionsByLocalDay(sessions, gamesById);
  const eligible: EligibleDayDigestDay[] = [];

  for (const [dateKey, daySessions] of grouped.entries()) {
    if (daySessions.length < 2) continue;

    const uniqueGameKeys = new Set<string>();
    const venueCounts = new Map<string, { label: string; count: number }>();

    for (const session of daySessions) {
      const storeGame = session.gameId ? gamesById?.get(session.gameId) : undefined;
      const gameName = (storeGame?.name || session.gameName || 'Untitled Game').normalize('NFC').trim() || 'Untitled Game';
      uniqueGameKeys.add(session.gameId || gameName.toLowerCase());

      if (session.location?.trim()) {
        const rawLoc = session.location.trim();
        const locKey = normalizeLocationKey(rawLoc);
        const canonical = (locKey && locationsByKey.get(locKey)) || rawLoc;
        const bucketKey = locKey || rawLoc.toLowerCase();
        const existing = venueCounts.get(bucketKey);
        if (existing) existing.count += 1;
        else venueCounts.set(bucketKey, { label: canonical, count: 1 });
      }
    }

    let primaryLocation: string | undefined;
    if (venueCounts.size > 0) {
      const sortedVenues = [...venueCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      primaryLocation = sortedVenues[0].label;
    }

    eligible.push({
      dateKey,
      dateFormatted: formatCalendarDateLabel(dateKey),
      totalGames: daySessions.length,
      uniqueGamesCount: uniqueGameKeys.size,
      ...(primaryLocation ? { primaryLocation } : {}),
    });
  }

  eligible.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  return eligible;
}

function resolveDayHonouree(
  playerId: string,
  player: Player | undefined,
  name: string
): DayDigestHonouree {
  const defaultBg = getDeterministicAvatar(name);
  const rawAvatar = player?.avatar?.trim();
  const color = player?.color || defaultBg.color;
  const avatarUrl = resolveAvatarImage(rawAvatar) || undefined;
  const automatic = player?.avatarIsDefault ?? (player?.isGuest && rawAvatar === '🎲');
  const avatarEmoji =
    !avatarUrl &&
    !automatic &&
    rawAvatar &&
    rawAvatar.length <= 32 &&
    /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(rawAvatar) &&
    !/\s/u.test(rawAvatar)
      ? rawAvatar
      : undefined;

  const words = name.normalize('NFC').trim().split(/\s+/);
  const initials = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const monogram = initials.map((word) => Array.from(word)[0]).join('').toUpperCase() || 'P';

  return {
    ...(playerId ? { id: playerId } : {}),
    name,
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(avatarEmoji ? { avatarEmoji } : {}),
    color,
    monogram,
  };
}

function rotateList<T>(items: readonly T[], offset: number): T[] {
  if (items.length <= 1) return [...items];
  const shift = modulo(offset, items.length);
  return [...items.slice(shift), ...items.slice(0, shift)];
}

function buildDayMusicPool(
  archetype: DayArchetype,
  coopAllLost: boolean,
  dayGameSlugs: readonly string[],
  dayKeyHash: number
): MusicEntry[] {
  const allowedMoods: readonly MusicMood[] =
    archetype === 'coop'
      ? coopAllLost
        ? ['loss']
        : ['win', 'neutral']
      : archetype === 'sweep'
      ? ['win', 'neutral']
      : archetype === 'marathon'
      ? ['neutral', 'chaos', 'win']
      : archetype === 'split'
      ? ['chaos', 'neutral', 'win']
      : ['win', 'neutral', 'chaos'];

  const filterMood = (list: readonly MusicEntry[]) =>
    list.filter((entry) => allowedMoods.includes(entry.mood));

  const seen = new Set<string>();
  const collectUnique = (list: readonly MusicEntry[]): MusicEntry[] => {
    const out: MusicEntry[] = [];
    for (const entry of list) {
      const key = musicTrackKey(entry);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
    return out;
  };

  let themeTier: MusicEntry[] = [];
  if (!(archetype === 'coop' && coopAllLost)) {
    const overrideMatches: MusicEntry[] = [];
    const themeMatches: MusicEntry[] = [];
    for (const slug of dayGameSlugs) {
      const overrides = GAME_MUSIC_OVERRIDES[slug];
      if (overrides) overrideMatches.push(...filterMood(overrides));
      const tags = GAME_THEME_MAP[slug] ?? [];
      for (const tag of tags) {
        themeMatches.push(...filterMood(THEME_MUSIC_POOLS[tag]));
      }
    }
    themeTier = collectUnique([...overrideMatches, ...themeMatches]);
  }

  let archetypeTier: MusicEntry[] = [];
  let secondaryTier: MusicEntry[] = [];

  if (archetype === 'coop') {
    if (coopAllLost) {
      archetypeTier = collectUnique([...filterMood(musicBank.coopLost), ...filterMood(bottomTableMusic)]);
    } else {
      archetypeTier = collectUnique(filterMood(musicBank.coopWon));
      secondaryTier = collectUnique(filterMood(musicBank.standard));
    }
  } else if (archetype === 'sweep') {
    archetypeTier = collectUnique([...filterMood(musicBank.blowout), ...filterMood(contextMusic.streak)]);
    secondaryTier = collectUnique(filterMood(musicBank.standard));
  } else if (archetype === 'marathon') {
    archetypeTier = collectUnique([...filterMood(contextMusic.marathon), ...filterMood(musicBank.crowded)]);
    secondaryTier = collectUnique(filterMood(musicBank.standard));
  } else if (archetype === 'split') {
    archetypeTier = collectUnique([...filterMood(musicBank.close), ...filterMood(musicBank.tie)]);
    secondaryTier = collectUnique([...filterMood(musicBank.crowded), ...filterMood(musicBank.standard)]);
  } else {
    archetypeTier = collectUnique(filterMood(musicBank.standard));
    secondaryTier = collectUnique([...filterMood(musicBank.crowded), ...filterMood(musicBank.close)]);
  }

  const ordered = [
    ...rotateList(themeTier, dayKeyHash),
    ...rotateList(archetypeTier, dayKeyHash),
    ...rotateList(secondaryTier, dayKeyHash),
  ];
  return ordered.length > 0 ? ordered : rotateList(musicBank.standard, dayKeyHash);
}

function interpolateTemplate(text: string, words: Record<string, string>): string {
  return text.replace(/\{([^{}]+)\}/g, (_, token: string) =>
    Object.prototype.hasOwnProperty.call(words, token) ? words[token] : ''
  );
}

/**
 * Pure data builder for Play-Day Digest (Tờ Báo Tổng Kết Ngày Chơi).
 * Returns `null` when the target local calendar date has fewer than 2 completed sessions.
 */
export function buildDayDigestData(
  dateKey: string,
  allSessions: readonly PlaySession[],
  options: DayDigestOptions = {}
): DayDigestData | null {
  const normalizedDateKey = toLocalCalendarDate(dateKey) || dateKey.trim();
  if (!normalizedDateKey) return null;

  const gamesById = new Map<string, BoardGame>();
  if (options.gamesById) {
    for (const [id, g] of options.gamesById.entries()) gamesById.set(id, g);
  }
  if (options.games) {
    for (const g of options.games) {
      if (g.id) gamesById.set(g.id, g);
    }
  }

  const playersById = new Map<string, Player>();
  if (options.players) {
    for (const p of options.players) {
      if (p.id) playersById.set(p.id, p);
    }
  }

  const locationsByKey = new Map<string, string>();
  if (options.locations) {
    for (const loc of options.locations) {
      const k = normalizeLocationKey(loc.name);
      if (k && !locationsByKey.has(k)) locationsByKey.set(k, loc.name.trim());
    }
  }

  const grouped = groupSessionsByLocalDay(allSessions, gamesById);
  const daySessions = grouped.get(normalizedDateKey) || [];
  if (daySessions.length < 2) return null;

  const getPlayerName = (playerId: string, fallback?: string): string =>
    (playersById.get(playerId)?.name || fallback || 'Player').normalize('NFC').trim() || 'Player';

  const getGameName = (s: PlaySession): string => {
    const storeGame = s.gameId ? gamesById.get(s.gameId) : undefined;
    return (storeGame?.name || s.gameName || 'Untitled Game').normalize('NFC').trim() || 'Untitled Game';
  };

  // Overview stats
  const totalGames = daySessions.length;
  let totalDurationMinutes = 0;
  const uniqueGameKeys = new Set<string>();
  const uniquePlayerMap = new Map<string, string>();
  const venueCounts = new Map<string, { label: string; count: number }>();
  const dayPhotos: string[] = [];
  const seenPhotos = new Set<string>();
  const gameCovers: DayDigestCoverItem[] = [];
  const seenCoverGames = new Set<string>();
  const dayGameSlugCounts = new Map<string, number>();

  // Competitive & Co-op tracking
  let coopCount = 0;
  let coopWins = 0;
  let competitiveCount = 0;
  const compWinsByPlayer = new Map<string, { name: string; wins: number }>();
  const cellarCountsByPlayer = new Map<string, { name: string; count: number }>();

  let closestFinish: { gameName: string; margin: number; isTieBreak: boolean } | null = null;
  let longestGame: { gameName: string; duration: number } | null = null;

  const allLineup: DayDigestLineupItem[] = [];

  for (const session of daySessions) {
    const game = session.gameId ? gamesById.get(session.gameId) : undefined;
    const gameName = getGameName(session);
    const gameKey = session.gameId || gameName.toLowerCase();
    uniqueGameKeys.add(gameKey);

    const loreProfile = resolveGameLoreProfile(game?.bggId, gameName);
    if (loreProfile?.slug) {
      dayGameSlugCounts.set(loreProfile.slug, (dayGameSlugCounts.get(loreProfile.slug) ?? 0) + 1);
    }

    if (typeof session.durationMinutes === 'number' && Number.isFinite(session.durationMinutes) && session.durationMinutes > 0) {
      totalDurationMinutes += Math.round(session.durationMinutes);
      if (session.durationMinutes >= 60 && (!longestGame || session.durationMinutes > longestGame.duration)) {
        longestGame = { gameName, duration: Math.round(session.durationMinutes) };
      }
    }

    if (session.location?.trim()) {
      const rawLoc = session.location.trim();
      const locKey = normalizeLocationKey(rawLoc);
      const canonical = (locKey && locationsByKey.get(locKey)) || rawLoc;
      const existing = venueCounts.get(locKey || rawLoc.toLowerCase());
      if (existing) existing.count += 1;
      else venueCounts.set(locKey || rawLoc.toLowerCase(), { label: canonical, count: 1 });
    }

    if (Array.isArray(session.photos)) {
      for (const photo of session.photos) {
        const clean = typeof photo === 'string' ? photo.trim() : '';
        if (clean && !seenPhotos.has(clean)) {
          seenPhotos.add(clean);
          dayPhotos.push(clean);
        }
      }
    }

    if (!seenCoverGames.has(gameKey)) {
      seenCoverGames.add(gameKey);
      const coverUrl = game?.image?.trim() || game?.thumbnail?.trim() || session.gameThumbnail?.trim() || '';
      gameCovers.push({ gameId: gameKey, gameName, coverUrl });
    }

    const rawPlayers = Array.isArray(session.players) ? session.players : [];
    for (const p of rawPlayers) {
      if (!uniquePlayerMap.has(p.playerId)) {
        uniquePlayerMap.set(p.playerId, getPlayerName(p.playerId, p.playerName));
      }
    }

    const resolved = resolveShareResult(session, game);

    if (resolved.mode === 'coop') {
      coopCount += 1;
      const won = resolved.coopOutcome === 'won';
      if (won) coopWins += 1;
      const teamScore = resolveSessionTeamScore(session);
      allLineup.push({
        sessionId: session.id,
        gameName,
        winnerLabel: won ? 'Co-op Won' : 'Co-op Lost',
        summaryLabel: teamScore !== undefined ? `${formatNumber(teamScore)} pts` : won ? 'Team Win' : 'Team Loss',
        isCoop: true,
      });
      continue;
    }

    competitiveCount += 1;
    const winners = rawPlayers.filter((p) => resolved.winnerIds.has(p.playerId));
    for (const w of winners) {
      const wName = getPlayerName(w.playerId, w.playerName);
      const rec = compWinsByPlayer.get(w.playerId);
      if (rec) rec.wins += 1;
      else compWinsByPlayer.set(w.playerId, { name: wName, wins: 1 });
    }

    // Track wooden spoons on >= 3-player competitive tables
    if (rawPlayers.length >= 3) {
      const spoons = getWoodenSpoonPlayerIds(session, game);
      for (const pid of spoons) {
        const pEntry = rawPlayers.find((p) => p.playerId === pid);
        const pName = getPlayerName(pid, pEntry?.playerName);
        const rec = cellarCountsByPlayer.get(pid);
        if (rec) rec.count += 1;
        else cellarCountsByPlayer.set(pid, { name: pName, count: 1 });
      }
    }

    const lowest = resolved.mode === 'points' && resolveSessionLowestScoreWins(session, game);
    const winnerNames = winners.map((w) => getPlayerName(w.playerId, w.playerName));
    const winnerLabel = winnerNames.length > 2
      ? `${winnerNames[0]} +${winnerNames.length - 1}`
      : winnerNames.join(' & ') || 'Winner';

    let summaryLabel = winners.length > 1 ? 'Shared Win' : 'Win';
    if (resolved.mode === 'points') {
      const scored = rawPlayers.filter((p) => typeof p.score === 'number' && Number.isFinite(p.score));
      if (scored.length === rawPlayers.length && scored.length >= 2) {
        const sorted = [...scored].sort((a, b) => {
          const wDiff = Number(resolved.winnerIds.has(b.playerId)) - Number(resolved.winnerIds.has(a.playerId));
          if (wDiff !== 0) return wDiff;
          return lowest ? (a.score as number) - (b.score as number) : (b.score as number) - (a.score as number);
        });
        const topScore = sorted[0].score as number;
        const secondScore = sorted[1].score as number;
        const margin = lowest ? secondScore - topScore : topScore - secondScore;

        if (winners.length === 1 && margin >= 0) {
          const isCloseEnough =
            margin <= 3 ||
            (margin <= 10 && topScore !== 0 && margin / Math.max(1, Math.abs(topScore)) <= 0.08);
          if (isCloseEnough && (!closestFinish || margin < closestFinish.margin)) {
            closestFinish = { gameName, margin, isTieBreak: margin === 0 };
          }
          summaryLabel = `${formatNumber(topScore)} pts`;
        } else if (winners.length > 1) {
          summaryLabel = 'Shared Win';
        }
      }
    }

    allLineup.push({
      sessionId: session.id,
      gameName,
      winnerLabel,
      summaryLabel,
      isCoop: false,
    });
  }

  // Primary venue (most frequent if multiple)
  let primaryLocation: string | undefined;
  if (venueCounts.size > 0) {
    const sortedVenues = [...venueCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    primaryLocation = sortedVenues[0].label;
  }

  // MVP calculation
  const sortedWinners = [...compWinsByPlayer.entries()].sort(
    (a, b) => b[1].wins - a[1].wins || a[1].name.localeCompare(b[1].name)
  );
  const topWins = sortedWinners[0]?.[1].wins ?? 0;
  const mvpEntries = sortedWinners.filter(([, rec]) => rec.wins === topWins);
  const uniqueWinnersCount = sortedWinners.length;

  // Archetype selection
  const allCoop = coopCount === totalGames;
  const isSweep =
    !allCoop &&
    competitiveCount >= 2 &&
    mvpEntries.length === 1 &&
    topWins >= 2 &&
    topWins / competitiveCount >= 0.6;
  const isMarathon = !allCoop && (totalGames >= 4 || uniqueGameKeys.size >= 3);
  const isSplit = !allCoop && uniqueWinnersCount >= 2;

  const archetype: DayArchetype = allCoop
    ? 'coop'
    : isSweep
    ? 'sweep'
    : isMarathon
    ? 'marathon'
    : isSplit
    ? 'split'
    : 'classic';

  // MVP Box
  let mvpBox: DayDigestAwardBox;
  let mvpShortName = 'The Table';
  if (allCoop) {
    mvpBox = {
      label: 'CO-OP RECORD',
      value: `${coopWins}/${coopCount} WON`,
      subtext:
        coopWins === coopCount
          ? 'Clean team sweep'
          : coopWins === 0
          ? 'The board held strong'
          : 'Shared squad effort',
    };
    mvpShortName = 'The Squad';
  } else if (mvpEntries.length === 1) {
    mvpShortName = mvpEntries[0][1].name;
    mvpBox = {
      label: 'MVP OF THE DAY',
      value: mvpShortName,
      subtext: `${formatNumber(topWins)} of ${formatNumber(competitiveCount)} ${competitiveCount === 1 ? 'win' : 'games'}`,
    };
  } else if (mvpEntries.length === 2) {
    mvpShortName = `${mvpEntries[0][1].name} & ${mvpEntries[1][1].name}`;
    mvpBox = {
      label: 'CO-MVPS',
      value: mvpShortName,
      subtext: `${formatNumber(topWins)} ${topWins === 1 ? 'win' : 'wins'} each`,
    };
  } else if (mvpEntries.length >= 3) {
    mvpShortName = `${mvpEntries.length}-Way Tie`;
    mvpBox = {
      label: 'SHARED CROWN',
      value: mvpShortName,
      subtext: `${formatNumber(topWins)} ${topWins === 1 ? 'win' : 'wins'} each`,
    };
  } else {
    mvpBox = {
      label: 'MVP OF THE DAY',
      value: 'Shared Table',
      subtext: `${formatNumber(totalGames)} games logged`,
    };
  }

  // Day Highlight (strictly 1 item in priority order 1 -> 2 -> 3 -> 4)
  let highlightBox: DayDigestAwardBox;
  let highlightText: string;

  const regularCellars = [...cellarCountsByPlayer.values()]
    .filter((entry) => entry.count >= 2)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  if (closestFinish) {
    const tag = closestFinish.isTieBreak ? 'TIE-BREAK' : `+${formatNumber(closestFinish.margin)} PTS`;
    highlightBox = {
      label: 'CLOSEST FINISH',
      value: closestFinish.gameName,
      subtext: closestFinish.isTieBreak ? 'Decided on tie-breaker' : `Decided by ${formatNumber(closestFinish.margin)} ${closestFinish.margin === 1 ? 'pt' : 'pts'}`,
    };
    highlightText = `CLOSEST FINISH: ${closestFinish.gameName.toLocaleUpperCase('vi-VN')} (${tag})`;
  } else if (longestGame) {
    const durStr = formatDuration(longestGame.duration);
    highlightBox = {
      label: 'LONGEST TABLE',
      value: longestGame.gameName,
      subtext: `${durStr} on the felt`,
    };
    highlightText = `LONGEST TABLE: ${longestGame.gameName.toLocaleUpperCase('vi-VN')} (${durStr.toUpperCase()})`;
  } else if (regularCellars.length > 0) {
    const topCellar = regularCellars[0];
    highlightBox = {
      label: 'CELLAR REGULAR',
      value: topCellar.name,
      subtext: `Last place ${formatNumber(topCellar.count)}× on the day`,
    };
    highlightText = `CELLAR REGULAR: ${topCellar.name.toLocaleUpperCase('vi-VN')} (${topCellar.count}X)`;
  } else if (uniqueGameKeys.size >= 2) {
    highlightBox = {
      label: 'SHELF VARIETY',
      value: `${formatNumber(uniqueGameKeys.size)} Different Boxes`,
      subtext: `${formatNumber(totalGames)} plays hit the table`,
    };
    highlightText = `${uniqueGameKeys.size} DIFFERENT BOXES HIT THE TABLE`;
  } else {
    const singleName = getGameName(daySessions[0]);
    highlightBox = {
      label: 'REMATCH RUN',
      value: singleName,
      subtext: `${formatNumber(totalGames)} rounds back to back`,
    };
    highlightText = `${totalGames} ROUNDS OF ${singleName.toLocaleUpperCase('vi-VN')}`;
  }

  // Story template selection
  const dayKeyHash = stableHash(`day-digest:${normalizedDateKey}:${totalGames}`);
  const storySeed = Number.isFinite(options.storySeed) ? Math.max(0, Math.trunc(options.storySeed!)) : 0;
  const matchingTemplates = DAY_DIGEST_TEMPLATES.filter((t) => t.archetype === archetype);
  const templatePool = matchingTemplates.length > 0 ? matchingTemplates : DAY_DIGEST_TEMPLATES;
  const chosenTemplate = templatePool[modulo((dayKeyHash % templatePool.length) + storySeed, templatePool.length)];

  const words: Record<string, string> = {
    mvp: mvpShortName,
    games: formatNumber(totalGames),
    uniqueGames: formatNumber(uniqueGameKeys.size),
    boxWord: uniqueGameKeys.size === 1 ? 'title' : 'titles',
    players: formatNumber(uniquePlayerMap.size),
    venue: primaryLocation || 'the table',
    coopWins: formatNumber(coopWins),
    coopTotal: formatNumber(coopCount),
    firstGame: getGameName(daySessions[0]),
    lastGame: getGameName(daySessions[daySessions.length - 1]),
    winnersCount: formatNumber(Math.max(1, uniqueWinnersCount)),
  };

  const customHeadline = cleanSingleLine(options.customHeadline, MAX_DAY_DIGEST_HEADLINE);
  const customClosingNote = cleanSingleLine(options.customClosingNote, MAX_DAY_DIGEST_NOTE);

  const headline = customHeadline || interpolateTemplate(chosenTemplate.headline, words);
  const commentary = interpolateTemplate(chosenTemplate.commentary, words);

  // Verified track selection from shareCardMusic.ts
  const orderedDayGameSlugs = [...dayGameSlugCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([slug]) => slug);
  const trackSeed = Number.isFinite(options.trackSeed) ? Math.max(0, Math.trunc(options.trackSeed!)) : 0;
  const musicPool = buildDayMusicPool(archetype, allCoop && coopWins === 0, orderedDayGameSlugs, dayKeyHash);
  const chosenTrack = musicPool[modulo(trackSeed, musicPool.length)];

  const durationFormatted = totalDurationMinutes > 0 ? formatDuration(totalDurationMinutes) : undefined;
  const dateFormatted = formatCalendarDateLabel(normalizedDateKey);
  const compactDate = normalizedDateKey.replace(/-/g, '');
  const issueCode = `DAY-${compactDate}`;
  const issueNumber = `NO. ${compactDate.slice(0, 4)}.${compactDate.slice(4)}`;

  const datelineParts = [
    dateFormatted.toUpperCase(),
    `${formatNumber(totalGames)} GAMES`,
    durationFormatted ? durationFormatted.toUpperCase() : undefined,
    `${formatNumber(uniquePlayerMap.size)} ${uniquePlayerMap.size === 1 ? 'PLAYER' : 'PLAYERS'}`,
    primaryLocation ? primaryLocation.toLocaleUpperCase('vi-VN') : undefined,
  ].filter(Boolean);

  const selectedPhotoIndex =
    dayPhotos.length > 0
      ? modulo(Number.isFinite(options.photoIndex) ? Math.trunc(options.photoIndex!) : 0, dayPhotos.length)
      : 0;
  const visualMode: 'photo' | 'covers' =
    dayPhotos.length > 0 && options.visualMode !== 'covers' ? 'photo' : 'covers';

  const visibleLineup = allLineup.slice(0, MAX_DAY_DIGEST_LINEUP);
  const overflowCount = Math.max(0, allLineup.length - MAX_DAY_DIGEST_LINEUP);

  const mvpHonourees: DayDigestHonouree[] =
    !allCoop && (mvpEntries.length === 1 || mvpEntries.length === 2)
      ? mvpEntries.map(([playerId, rec]) =>
          resolveDayHonouree(playerId, playersById.get(playerId), rec.name)
        )
      : [];

  const style: DayDigestStyle = normalizeDayDigestStyle(options.style);

  return {
    dateKey: normalizedDateKey,
    dateFormatted,
    issueCode,
    issueNumber,
    style,
    archetype,
    templateId: chosenTemplate.id,
    totalGames,
    uniqueGamesCount: uniqueGameKeys.size,
    totalDurationMinutes,
    durationFormatted,
    uniquePlayersCount: uniquePlayerMap.size,
    uniquePlayerNames: [...uniquePlayerMap.values()],
    primaryLocation,
    datelineText: datelineParts.join(' · '),
    headline,
    commentary,
    mvpBox,
    mvpHonourees,
    highlightBox,
    highlightText,
    lineup: visibleLineup,
    overflowCount,
    fullLineup: allLineup,
    dayPhotos,
    selectedPhotoIndex,
    gameCovers,
    visualMode,
    showMusic: options.showMusic !== false,
    musicTitle: chosenTrack.musicTitle,
    musicArtist: chosenTrack.musicArtist,
    ...(chosenTrack.musicQuote ? { musicQuote: chosenTrack.musicQuote } : {}),
    musicKey: musicTrackKey(chosenTrack),
    customClosingNote,
    storySeed,
    trackSeed,
  };
}
