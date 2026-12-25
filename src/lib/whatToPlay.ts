import type { BoardGame, Player, PlaySession } from '../types';
import { resolveGameScoringMode } from './gameScoringPresets';
import {
  formatCount,
  formatPlayerRange,
  isCompletedResultSession,
  toLocalCalendarDate,
} from './utils';

export type GameVibe = 'light' | 'mid' | 'heavy' | 'coop';
export type PlayerCountFilter = 'any' | '1' | '2' | '3' | '4' | '5+';
export type DurationFilter = 'any' | 'quick' | 'medium' | 'long' | 'epic';
export type LegacyDurationFilter = '<30m' | '30-60m' | '60-120m' | '120m+';
export type VibeFilter = 'all' | GameVibe;
export type FreshnessFilter = 'smart' | 'unplayed' | 'dusty';
export type PickerFlowMode = 'quick' | 'veto';

export interface GameCoPlaySessionRef {
  date: string;
  playerIds: string[];
}

export interface GamePlayMetrics {
  playCount: number;
  lastPlayedDate?: string; // YYYY-MM-DD (local calendar date)
  daysSinceLastPlayed: number | null; // null when playCount === 0
  isDusty: boolean;
  recentPlays7d: number;
  recentPlays14d: number;
  recentPlays30d: number;
  sessionCountByPlayer: Record<string, number>;
  recentCoPlaySessions: GameCoPlaySessionRef[];
}

/** Minimal metrics shape accepted by legacy callers/tests alongside full GamePlayMetrics. */
export interface GamePlayMetricsLike {
  playCount: number;
  lastPlayedDate?: string;
  daysSinceLastPlayed?: number | null;
  isDusty?: boolean;
  recentPlays7d?: number;
  recentPlays14d?: number;
  recentPlays30d?: number;
  sessionCountByPlayer?: Record<string, number>;
  recentCoPlaySessions?: GameCoPlaySessionRef[];
}

export interface WhatToPlayFilterOptions {
  shelfOnly?: boolean;
  ownedOnly?: boolean;
  playerCountFilter?: PlayerCountFilter;
  durationFilter?: DurationFilter | LegacyDurationFilter;
  vibeFilter?: VibeFilter;
  freshnessFilter?: FreshnessFilter;
  selectedPlayerIds?: readonly string[];
  /** @deprecated Legacy alias retained for countDustyGames / older unit tests. */
  dustyOnly?: boolean;
  gameMetricsMap?: Record<string, GamePlayMetricsLike>;
  vibeMap?: Record<string, GameVibe>;
  /** Optional crew habit profile; when supplied in 'smart' freshness mode, applies Smart Default Hard Gates. */
  habitProfile?: CrewHabitProfile;
}

export interface CrewTasteProfile {
  vibeShare: Record<GameVibe, number>;
  preferredMinTime: number;
  preferredMaxTime: number;
  totalSamplePlays: number;
}

export interface CrewHabitProfile {
  totalSamplePlays: number;
  playerCountShares: Record<number, number>;
  twoPlayerOrLessShare: number;
  typicalMinPlayers: number | null;
  typicalMaxPlayers: number | null;
  typicalRangeLabel: string | null;
  lightTimeShare: number;
  shouldExcludeTwoPlayerOnly: boolean;
  shouldExcludeLightByDefault: boolean;
}

export interface AppliedSmartGates {
  excludedTwoPlayerOnly: boolean;
  excludedLightParty: boolean;
  typicalRangeLabel: string | null;
}

export interface SmartGateResult {
  games: BoardGame[];
  appliedSmartGates: AppliedSmartGates;
}

export interface ScoreWhatToPlayOptions {
  selectedPlayerIds?: readonly string[];
  playerCountFilter?: PlayerCountFilter;
  durationFilter?: DurationFilter | LegacyDurationFilter;
  vibeFilter?: VibeFilter;
  freshnessFilter?: FreshnessFilter;
  nowDate?: Date | string;
  vibeMap?: Record<string, GameVibe>;
  tasteProfile?: CrewTasteProfile;
  habitProfile?: CrewHabitProfile;
  /** Default true when freshnessFilter === 'smart': automatically applies crew-habit Smart Hard Gates. */
  applySmartGates?: boolean;
}

export interface ScoredGameCandidate {
  game: BoardGame;
  vibe: GameVibe;
  metrics: GamePlayMetrics;
  weight: number;
  affinityScore: number;
  cooldownMultiplier: number;
  spamDecay: number;
  reasonTag: string;
}

export const VIBE_CONFIG: Record<GameVibe, { label: string; shortLabel: string; badgeClass: string }> = {
  light: {
    label: 'Light / Party',
    shortLabel: 'Light',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  mid: {
    label: 'Mid-weight',
    shortLabel: 'Mid',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  heavy: {
    label: 'Heavy Euro',
    shortLabel: 'Heavy',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  coop: {
    label: 'Co-op',
    shortLabel: 'Co-op',
    badgeClass: 'bg-[var(--good-soft)] text-[var(--good)] border-[var(--good-soft)]',
  },
};

const SEMI_COOP_RE = /semi[-\s]?co-?op(?:erative)?/i;
const COOP_TEXT_RE = /\bco-?op(?:erative)?\b/i;

const LIGHT_NAME_RE =
  /\b(skull|scout|startups|flip 7|fliptoons|love letter|durian|maskmen|deep sea adventure|waka tanka|codenames|saboteur|secret hitler|dokojong|sea salt|pixies|phase 10)\b/i;
const LIGHT_TAG_RE =
  /party|bluff|filler|quick|social deduction|push your luck|casual|micro|trick-?taking/i;
const LIGHT_DESC_RE = /party game|filler\b|quick card/i;

const HEAVY_NAME_RE =
  /\b(brass|ark nova|tiletum|darwin|great western trail|dune:\s*imperium|yokohama|scythe|burgundy|barrage|gaia project|terra mystica)\b/i;
const HEAVY_TAG_RE = /heavy|economic|euro/i;
const HEAVY_DESC_RE = /\b(heavy|economic|euro)\b/i;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function resolveNowCalendarDate(nowDate?: Date | string): string {
  if (typeof nowDate === 'string') {
    const trimmed = nowDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const converted = toLocalCalendarDate(trimmed);
    if (converted) return converted;
  }
  if (nowDate instanceof Date && !Number.isNaN(nowDate.getTime())) {
    return formatLocalDate(nowDate);
  }
  return formatLocalDate(new Date());
}

function parseYmdToUtcMs(ymd?: string): number | null {
  if (!ymd) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

function diffCalendarDays(laterYmd: string, earlierYmd: string): number {
  const laterMs = parseYmdToUtcMs(laterYmd);
  const earlierMs = parseYmdToUtcMs(earlierYmd);
  if (laterMs === null || earlierMs === null) return 0;
  return Math.max(0, Math.round((laterMs - earlierMs) / 86_400_000));
}

/**
 * Normalizes canonical and legacy duration bucket identifiers.
 */
export function normalizeDurationFilter(
  filter?: DurationFilter | LegacyDurationFilter
): DurationFilter {
  if (!filter || filter === 'any') return 'any';
  if (filter === '<30m' || filter === 'quick') return 'quick';
  if (filter === '30-60m' || filter === 'medium') return 'medium';
  if (filter === '60-120m' || filter === 'long') return 'long';
  if (filter === '120m+' || filter === 'epic') return 'epic';
  return 'any';
}

/**
 * Classifies a game into 'coop' | 'light' | 'heavy' | 'mid' consistently across both
 * the primary vault and Public Snapshot (even when tags or description are absent).
 */
export function getGameVibe(game: BoardGame): GameVibe {
  const legacyCoop = (game as BoardGame & { isCooperative?: boolean }).isCooperative === true;
  const tags = Array.isArray(game.tags) ? game.tags : [];
  const name = game.name || '';
  const desc = game.description || '';
  const hasExplicitNonCoop = game.scoringMode === 'points' || game.scoringMode === 'win_only';

  // 1. Co-op (delegate to canonical gameScoringPresets + guard against Semi-Cooperative)
  if (
    resolveGameScoringMode(game) === 'coop' ||
    (!hasExplicitNonCoop && legacyCoop) ||
    (!hasExplicitNonCoop &&
      COOP_TEXT_RE.test(`${name} ${desc}`) &&
      !SEMI_COOP_RE.test(`${name} ${desc}`) &&
      !tags.some((t) => SEMI_COOP_RE.test(t)))
  ) {
    return 'coop';
  }

  const pt = typeof game.playingTime === 'number' && Number.isFinite(game.playingTime) ? game.playingTime : 0;

  // 2. Heavy Euro / Strategy (check BEFORE Light so strategy games never get demoted to Light)
  if (
    pt >= 100 ||
    tags.some((t) => HEAVY_TAG_RE.test(t)) ||
    HEAVY_NAME_RE.test(name) ||
    HEAVY_DESC_RE.test(desc)
  ) {
    return 'heavy';
  }

  // 3. Light / Party / Filler (strictly < 30m aligns with 'quick' filter; avoids misclassifying 30m mid games)
  if (
    (pt > 0 && pt < 30) ||
    tags.some((t) => LIGHT_TAG_RE.test(t)) ||
    LIGHT_NAME_RE.test(name) ||
    LIGHT_DESC_RE.test(desc)
  ) {
    return 'light';
  }

  // 4. Mid-weight fallback
  return 'mid';
}

/**
 * Filters sessions strictly to completed play records (never drafts or in-progress games).
 */
export function getCompletedWhatToPlaySessions(sessions: readonly PlaySession[]): PlaySession[] {
  return (sessions || []).filter(
    (s) => Boolean(s) && (!s.status || s.status === 'completed') && isCompletedResultSession(s)
  );
}

/**
 * Computes timezone-safe play metrics per game strictly from completed sessions.
 */
export function computeGameMetrics(
  games: readonly BoardGame[],
  sessions: readonly PlaySession[],
  nowDate?: Date | string
): Record<string, GamePlayMetrics> {
  const todayYmd = resolveNowCalendarDate(nowDate);
  const completed = getCompletedWhatToPlaySessions(sessions);

  const acc = new Map<
    string,
    {
      playCount: number;
      lastPlayedDate?: string;
      recentPlays7d: number;
      recentPlays14d: number;
      recentPlays30d: number;
      sessionCountByPlayer: Record<string, number>;
      recentCoPlaySessions: GameCoPlaySessionRef[];
    }
  >();

  for (let i = 0; i < completed.length; i += 1) {
    const s = completed[i];
    if (!s.gameId) continue;

    let entry = acc.get(s.gameId);
    if (!entry) {
      entry = {
        playCount: 0,
        lastPlayedDate: undefined,
        recentPlays7d: 0,
        recentPlays14d: 0,
        recentPlays30d: 0,
        sessionCountByPlayer: {},
        recentCoPlaySessions: [],
      };
      acc.set(s.gameId, entry);
    }

    entry.playCount += 1;
    const dateYmd = toLocalCalendarDate(s.datePlayed) || toLocalCalendarDate(s.createdAt);
    if (dateYmd) {
      if (!entry.lastPlayedDate || dateYmd > entry.lastPlayedDate) {
        entry.lastPlayedDate = dateYmd;
      }
      const ageDays = diffCalendarDays(todayYmd, dateYmd);
      if (ageDays <= 7) entry.recentPlays7d += 1;
      if (ageDays <= 14) entry.recentPlays14d += 1;
      if (ageDays <= 30) entry.recentPlays30d += 1;
    }

    const uniquePlayerIds: string[] = [];
    const seenPlayers = new Set<string>();
    if (Array.isArray(s.players)) {
      for (const p of s.players) {
        if (!p?.playerId || seenPlayers.has(p.playerId)) continue;
        seenPlayers.add(p.playerId);
        uniquePlayerIds.push(p.playerId);
        entry.sessionCountByPlayer[p.playerId] = (entry.sessionCountByPlayer[p.playerId] ?? 0) + 1;
      }
    }

    if (dateYmd && uniquePlayerIds.length > 0) {
      entry.recentCoPlaySessions.push({ date: dateYmd, playerIds: uniquePlayerIds });
    }
  }

  const result: Record<string, GamePlayMetrics> = {};
  for (let i = 0; i < games.length; i += 1) {
    const g = games[i];
    const entry = acc.get(g.id);
    if (!entry || entry.playCount === 0) {
      result[g.id] = {
        playCount: 0,
        lastPlayedDate: undefined,
        daysSinceLastPlayed: null,
        isDusty: true,
        recentPlays7d: 0,
        recentPlays14d: 0,
        recentPlays30d: 0,
        sessionCountByPlayer: {},
        recentCoPlaySessions: [],
      };
      continue;
    }

    const daysSinceLastPlayed = entry.lastPlayedDate
      ? diffCalendarDays(todayYmd, entry.lastPlayedDate)
      : null;
    const isDusty = daysSinceLastPlayed !== null && daysSinceLastPlayed > 60;

    result[g.id] = {
      playCount: entry.playCount,
      lastPlayedDate: entry.lastPlayedDate,
      daysSinceLastPlayed,
      isDusty,
      recentPlays7d: entry.recentPlays7d,
      recentPlays14d: entry.recentPlays14d,
      recentPlays30d: entry.recentPlays30d,
      sessionCountByPlayer: entry.sessionCountByPlayer,
      recentCoPlaySessions: entry.recentCoPlaySessions,
    };
  }

  return result;
}

export function formatPlayHistoryBadge(metrics?: GamePlayMetricsLike): {
  text: string;
  isUnplayed: boolean;
  isDusty: boolean;
} {
  if (!metrics || metrics.playCount === 0) {
    return {
      text: '✨ Unplayed',
      isUnplayed: true,
      isDusty: true,
    };
  }

  const { playCount, daysSinceLastPlayed } = metrics;
  let timeStr = 'Recently';
  if (typeof daysSinceLastPlayed === 'number') {
    if (daysSinceLastPlayed === 0) timeStr = 'Today';
    else if (daysSinceLastPlayed === 1) timeStr = 'Yesterday';
    else if (daysSinceLastPlayed < 30) timeStr = `${daysSinceLastPlayed}d ago`;
    else if (daysSinceLastPlayed < 60) timeStr = '1 mo ago';
    else if (daysSinceLastPlayed < 365) timeStr = `${Math.floor(daysSinceLastPlayed / 30.4)} mos ago`;
    else timeStr = `${Math.floor(daysSinceLastPlayed / 365.25)}y ago`;
  }

  const isDusty =
    typeof metrics.isDusty === 'boolean'
      ? metrics.isDusty
      : typeof daysSinceLastPlayed === 'number' && daysSinceLastPlayed > 60;

  return {
    text: `${formatCount(playCount, 'play')} · Last: ${timeStr}`,
    isUnplayed: false,
    isDusty,
  };
}

/**
 * Pure filtering function for What to Play selection.
 */
export function filterWhatToPlayGames(
  allGames: readonly BoardGame[],
  options: WhatToPlayFilterOptions = {}
): BoardGame[] {
  const isOwnedOnly = options.ownedOnly ?? options.shelfOnly ?? true;
  const {
    playerCountFilter = 'any',
    durationFilter = 'any',
    vibeFilter = 'all',
    freshnessFilter,
    selectedPlayerIds,
    dustyOnly = false,
    gameMetricsMap,
    vibeMap,
    habitProfile,
  } = options;
  const normalizedDuration = normalizeDurationFilter(durationFilter);

  const filtered = allGames.filter((g) => {
    // 1. Ownership / Shelf availability
    if (isOwnedOnly) {
      const isOwned = g.status === 'own' || (g.status as string) === 'owned';
      const isBorrowed = g.status === 'borrowed';
      if (!isOwned && !isBorrowed) return false;
    } else if (
      g.status === 'sold' ||
      g.status === 'wishlist' ||
      g.status === 'previously_owned'
    ) {
      return false;
    }

    // 2. Player count filter (supports '1' Solo, '2', '3', '4', '5+')
    if (playerCountFilter !== 'any') {
      if (playerCountFilter === '5+') {
        if (typeof g.maxPlayers !== 'number' || g.maxPlayers < 5) return false;
      } else if (playerCountFilter === '1') {
        if (typeof g.minPlayers !== 'number' || g.minPlayers !== 1 || (typeof g.maxPlayers === 'number' && g.maxPlayers > 0 && g.maxPlayers < 1)) {
          return false;
        }
      } else {
        const target = Number(playerCountFilter);
        const min = g.minPlayers;
        const max = g.maxPlayers;
        if (typeof min !== 'number' || typeof max !== 'number' || min <= 0 || max <= 0) {
          return false;
        }
        if (min > target || max < target) return false;
      }
    }

    // 3. Playtime filter (strictly non-overlapping buckets: <30, 30-60, 61-120, >120)
    if (normalizedDuration !== 'any') {
      const pt = g.playingTime || 0;
      if (normalizedDuration === 'quick' && (pt <= 0 || pt >= 30)) return false;
      if (normalizedDuration === 'medium' && (pt < 30 || pt > 60)) return false;
      if (normalizedDuration === 'long' && (pt <= 60 || pt > 120)) return false;
      if (normalizedDuration === 'epic' && pt <= 120) return false;
    }

    // 4. Vibe / Weight filter
    if (vibeFilter !== 'all') {
      const gVibe = vibeMap?.[g.id] ?? getGameVibe(g);
      if (gVibe !== vibeFilter) return false;
    }

    // 5. Freshness filter (Shelf of Shame vs Dusty 60d+ vs Smart Mix)
    if (freshnessFilter === 'unplayed') {
      const m = gameMetricsMap?.[g.id];
      if ((m?.playCount ?? 0) !== 0) return false;
    } else if (freshnessFilter === 'dusty') {
      const m = gameMetricsMap?.[g.id];
      const days = m?.daysSinceLastPlayed;
      if (!m || m.playCount <= 0 || typeof days !== 'number' || days <= 60) return false;
    } else if (!freshnessFilter && dustyOnly) {
      const m = gameMetricsMap?.[g.id];
      const isDusty =
        typeof m?.isDusty === 'boolean'
          ? m.isDusty
          : (m?.playCount ?? 0) === 0 ||
            (typeof m?.daysSinceLastPlayed === 'number' && m.daysSinceLastPlayed > 60);
      if (!m || !isDusty) return false;
    }

    return true;
  });

  if (habitProfile && (freshnessFilter ?? 'smart') === 'smart' && !dustyOnly) {
    return applySmartDefaultGates(filtered, habitProfile, {
      freshnessFilter: freshnessFilter ?? 'smart',
      playerCountFilter,
      durationFilter: normalizedDuration,
      vibeFilter,
      selectedPlayerIds,
      vibeMap,
    }).games;
  }

  return filtered;
}

/**
 * Counts Dusty Gems (unplayed OR >60d unplayed) strictly within the active shelf scope.
 */
export function countDustyGames(
  allGames: readonly BoardGame[],
  shelfOnly: boolean,
  gameMetricsMap: Record<string, GamePlayMetricsLike>
): number {
  return filterWhatToPlayGames(allGames, {
    shelfOnly,
    dustyOnly: true,
    gameMetricsMap,
  }).length;
}

/**
 * Counts Shelf of Shame titles (`playCount === 0`) within the active shelf scope.
 */
export function countUnplayedGames(
  allGames: readonly BoardGame[],
  shelfOnly: boolean,
  gameMetricsMap: Record<string, GamePlayMetricsLike>
): number {
  return filterWhatToPlayGames(allGames, {
    shelfOnly,
    freshnessFilter: 'unplayed',
    gameMetricsMap,
  }).length;
}

/**
 * Counts previously played games not played in >60 days within the active shelf scope.
 */
export function countDustyPlayedGames(
  allGames: readonly BoardGame[],
  shelfOnly: boolean,
  gameMetricsMap: Record<string, GamePlayMetricsLike>
): number {
  return filterWhatToPlayGames(allGames, {
    shelfOnly,
    freshnessFilter: 'dusty',
    gameMetricsMap,
  }).length;
}

/**
 * Learns the group's real vibe & playtime profile from completed play history.
 * Uses `Math.sqrt(duration)` weighting so short 10-minute fillers never drown out 120-minute Euros.
 */
export function computeCrewTasteProfile(
  allGames: readonly BoardGame[],
  completedSessions: readonly PlaySession[],
  selectedPlayerIds: readonly string[] = [],
  vibeMap?: Record<string, GameVibe>
): CrewTasteProfile {
  const validSessions = getCompletedWhatToPlaySessions(completedSessions);
  const gamesById = new Map(allGames.map((g) => [g.id, g]));
  const selectedSet = new Set(selectedPlayerIds.filter(Boolean));

  const resolveVibe = (s: PlaySession): GameVibe => {
    const g = s.gameId ? gamesById.get(s.gameId) : undefined;
    if (g) return vibeMap?.[g.id] ?? getGameVibe(g);
    return getGameVibe({
      id: s.gameId || s.id,
      name: s.gameName || '',
      thumbnail: '',
      image: '',
      description: '',
      minPlayers: 1,
      maxPlayers: 4,
      playingTime: s.durationMinutes ?? 45,
      yearPublished: 2020,
      status: 'own',
      scoringMode: s.scoringMode ?? (s.isCoop ? 'coop' : undefined),
      addedDate: '',
    });
  };

  let weightedSessions: Array<{ session: PlaySession; sampleWeight: number }> = [];
  if (selectedSet.size > 0) {
    const minOverlap = Math.min(2, selectedSet.size);
    const strongMatches: PlaySession[] = [];
    const anyMatches: PlaySession[] = [];

    for (const s of validSessions) {
      if (!Array.isArray(s.players)) continue;
      let overlap = 0;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (p?.playerId && selectedSet.has(p.playerId) && !seen.has(p.playerId)) {
          seen.add(p.playerId);
          overlap += 1;
        }
      }
      if (overlap >= minOverlap) strongMatches.push(s);
      if (overlap >= 1) anyMatches.push(s);
    }

    const crewPool = strongMatches.length >= 3 ? strongMatches : anyMatches;
    if (crewPool.length >= 3) {
      weightedSessions = crewPool.map((session) => ({ session, sampleWeight: 1 }));
    } else if (crewPool.length > 0) {
      const crewIds = new Set(crewPool.map((s) => s.id));
      weightedSessions = [
        ...crewPool.map((session) => ({ session, sampleWeight: 1 })),
        ...validSessions
          .filter((s) => !crewIds.has(s.id))
          .map((session) => ({ session, sampleWeight: 0.35 })),
      ];
    } else {
      weightedSessions = validSessions.map((session) => ({ session, sampleWeight: 1 }));
    }
  } else {
    weightedSessions = validSessions.map((session) => ({ session, sampleWeight: 1 }));
  }

  const vibeTotals: Record<GameVibe, number> = { light: 0, mid: 0, heavy: 0, coop: 0 };
  const durations: number[] = [];
  let totalWeight = 0;

  for (const { session, sampleWeight } of weightedSessions) {
    const g = session.gameId ? gamesById.get(session.gameId) : undefined;
    const dur = Math.max(1, session.durationMinutes || g?.playingTime || 45);
    const w = Math.sqrt(dur) * sampleWeight;
    const v = resolveVibe(session);
    vibeTotals[v] += w;
    totalWeight += w;
    durations.push(dur);
  }

  const vibeShare: Record<GameVibe, number> =
    totalWeight > 0
      ? {
          light: vibeTotals.light / totalWeight,
          mid: vibeTotals.mid / totalWeight,
          heavy: vibeTotals.heavy / totalWeight,
          coop: vibeTotals.coop / totalWeight,
        }
      : { light: 0.25, mid: 0.25, heavy: 0.25, coop: 0.25 };

  durations.sort((a, b) => a - b);
  const preferredMinTime =
    durations.length >= 3 ? durations[Math.floor((durations.length - 1) * 0.25)] : 30;
  const preferredMaxTime =
    durations.length >= 3 ? durations[Math.floor((durations.length - 1) * 0.75)] : 120;

  return {
    vibeShare,
    preferredMinTime,
    preferredMaxTime,
    totalSamplePlays: validSessions.length,
  };
}

/**
 * Learns crew table-size & game-scale habits from completed session history:
 * - `twoPlayerOrLessShare` & `typicalRangeLabel` (e.g. "3–5P")
 * - `lightTimeShare` using ACTUAL minutes played (not sqrt or raw play counts)
 */
export function buildCrewHabitProfile(
  allGames: readonly BoardGame[],
  completedSessions: readonly PlaySession[],
  vibeMap?: Record<string, GameVibe>,
  selectedPlayerIds: readonly string[] = []
): CrewHabitProfile {
  const validSessions = getCompletedWhatToPlaySessions(completedSessions);
  const gamesById = new Map(allGames.map((g) => [g.id, g]));
  const selectedSet = new Set(selectedPlayerIds.filter(Boolean));

  let sample = validSessions;
  if (selectedSet.size > 0) {
    const minOverlap = Math.min(2, selectedSet.size);
    const strong: PlaySession[] = [];
    const anyMatch: PlaySession[] = [];
    for (const s of validSessions) {
      if (!Array.isArray(s.players)) continue;
      let overlap = 0;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (p?.playerId && selectedSet.has(p.playerId) && !seen.has(p.playerId)) {
          seen.add(p.playerId);
          overlap += 1;
        }
      }
      if (overlap >= minOverlap) strong.push(s);
      if (overlap >= 1) anyMatch.push(s);
    }
    const crewSubset = strong.length >= 3 ? strong : anyMatch;
    if (crewSubset.length >= 3) {
      sample = crewSubset;
    }
  }

  const countByPlayers: Record<number, number> = {};
  let sessionsWithPlayers = 0;
  let twoOrLessCount = 0;
  let totalMinutes = 0;
  let lightMinutes = 0;

  for (const s of sample) {
    const pCount = Array.isArray(s.players) ? s.players.length : 0;
    if (pCount >= 1) {
      countByPlayers[pCount] = (countByPlayers[pCount] ?? 0) + 1;
      sessionsWithPlayers += 1;
      if (pCount <= 2) twoOrLessCount += 1;
    }

    const g = s.gameId ? gamesById.get(s.gameId) : undefined;
    const minutes = Math.max(1, s.durationMinutes || g?.playingTime || 45);
    const vibe: GameVibe = g
      ? vibeMap?.[g.id] ?? getGameVibe(g)
      : getGameVibe({
          id: s.gameId || s.id,
          name: s.gameName || '',
          thumbnail: '',
          image: '',
          description: '',
          minPlayers: 1,
          maxPlayers: 4,
          playingTime: minutes,
          yearPublished: 2020,
          status: 'own',
          scoringMode: s.scoringMode ?? (s.isCoop ? 'coop' : undefined),
          addedDate: '',
        });

    const isLightSession =
      vibe === 'light' ||
      (vibe !== 'coop' && (g ? typeof g.playingTime === 'number' && g.playingTime > 0 && g.playingTime < 30 : minutes < 30));

    totalMinutes += minutes;
    if (isLightSession) lightMinutes += minutes;
  }

  const playerCountShares: Record<number, number> = {};
  if (sessionsWithPlayers > 0) {
    for (const [k, v] of Object.entries(countByPlayers)) {
      playerCountShares[Number(k)] = v / sessionsWithPlayers;
    }
  }

  const twoPlayerOrLessShare = sessionsWithPlayers > 0 ? twoOrLessCount / sessionsWithPlayers : 0;
  const shouldExcludeTwoPlayerOnly = sessionsWithPlayers >= 5 && twoPlayerOrLessShare < 0.30;

  const frequentCounts = Object.entries(playerCountShares)
    .filter(([, share]) => share >= 0.12)
    .map(([cnt]) => Number(cnt))
    .sort((a, b) => a - b);

  let typicalMinPlayers: number | null = null;
  let typicalMaxPlayers: number | null = null;
  if (frequentCounts.length > 0) {
    typicalMinPlayers = frequentCounts[0];
    typicalMaxPlayers = frequentCounts[frequentCounts.length - 1];
  } else if (shouldExcludeTwoPlayerOnly) {
    typicalMinPlayers = 3;
    typicalMaxPlayers = 5;
  }

  const typicalRangeLabel =
    typicalMinPlayers !== null && typicalMaxPlayers !== null
      ? typicalMinPlayers === typicalMaxPlayers
        ? `${typicalMinPlayers}P`
        : `${typicalMinPlayers}–${typicalMaxPlayers}P`
      : null;

  const lightTimeShare = totalMinutes > 0 ? lightMinutes / totalMinutes : 0;
  const shouldExcludeLightByDefault = sample.length >= 5 && lightTimeShare < 0.35;

  return {
    totalSamplePlays: sample.length,
    playerCountShares,
    twoPlayerOrLessShare,
    typicalMinPlayers,
    typicalMaxPlayers,
    typicalRangeLabel,
    lightTimeShare,
    shouldExcludeTwoPlayerOnly,
    shouldExcludeLightByDefault,
  };
}

function isTwoPlayerOnlyGame(game: BoardGame): boolean {
  return typeof game.maxPlayers === 'number' && game.maxPlayers > 0 && game.maxPlayers <= 2;
}

function isLightOrSmallGame(game: BoardGame, vibeMap?: Record<string, GameVibe>): boolean {
  const vibe = vibeMap?.[game.id] ?? getGameVibe(game);
  if (vibe === 'light') return true;
  if (vibe === 'coop' || vibe === 'heavy') return false;
  return typeof game.playingTime === 'number' && game.playingTime > 0 && game.playingTime < 30;
}

/**
 * Applies Smart Default Hard Gates (2P-only exclusion + Light/small party exclusion) ONLY in
 * 'smart' freshness mode when the user has not explicitly requested 2P / Light / <30m filters.
 * Automatically relaxes Gate 2 then Gate 1 so a non-empty shelf never returns 0 candidates.
 */
export function applySmartDefaultGates(
  candidates: readonly BoardGame[],
  habit: CrewHabitProfile,
  options: {
    freshnessFilter?: FreshnessFilter;
    playerCountFilter?: PlayerCountFilter;
    durationFilter?: DurationFilter | LegacyDurationFilter;
    vibeFilter?: VibeFilter;
    selectedPlayerIds?: readonly string[];
    vibeMap?: Record<string, GameVibe>;
  } = {}
): SmartGateResult {
  const freshnessFilter = options.freshnessFilter ?? 'smart';
  const playerCountFilter = options.playerCountFilter ?? 'any';
  const normalizedDuration = normalizeDurationFilter(options.durationFilter);
  const vibeFilter = options.vibeFilter ?? 'all';
  const selectedCount = (options.selectedPlayerIds ?? []).filter(Boolean).length;

  if (freshnessFilter !== 'smart' || candidates.length === 0) {
    return {
      games: [...candidates],
      appliedSmartGates: {
        excludedTwoPlayerOnly: false,
        excludedLightParty: false,
        typicalRangeLabel: null,
      },
    };
  }

  const wantGate1 =
    habit.shouldExcludeTwoPlayerOnly &&
    playerCountFilter === 'any' &&
    (selectedCount === 0 || selectedCount >= 3);
  const wantGate2 =
    habit.shouldExcludeLightByDefault &&
    vibeFilter === 'all' &&
    normalizedDuration === 'any';

  if (!wantGate1 && !wantGate2) {
    return {
      games: [...candidates],
      appliedSmartGates: {
        excludedTwoPlayerOnly: false,
        excludedLightParty: false,
        typicalRangeLabel: null,
      },
    };
  }

  const filterWith = (gate1: boolean, gate2: boolean): BoardGame[] =>
    candidates.filter((g) => {
      if (gate1 && isTwoPlayerOnlyGame(g)) return false;
      if (gate2 && isLightOrSmallGame(g, options.vibeMap)) return false;
      return true;
    });

  // 1. Try both requested gates
  let result = filterWith(wantGate1, wantGate2);
  let activeGate1 = wantGate1;
  let activeGate2 = wantGate2;

  // 2. Safe fallback: relax Gate 2 (Light/Party) first if empty
  if (result.length === 0 && activeGate2) {
    activeGate2 = false;
    result = filterWith(activeGate1, false);
  }

  // 3. Safe fallback: relax Gate 1 (2P-only) if still empty
  if (result.length === 0 && activeGate1) {
    activeGate1 = false;
    result = [...candidates];
  }

  return {
    games: result,
    appliedSmartGates: {
      excludedTwoPlayerOnly: activeGate1,
      excludedLightParty: activeGate2,
      typicalRangeLabel: activeGate1 ? habit.typicalRangeLabel : null,
    },
  };
}

function buildReasonTag(params: {
  game: BoardGame;
  metrics: GamePlayMetrics;
  vibeShare: number;
  totalSamplePlays: number;
  freshnessFilter: FreshnessFilter;
  favoritePlayerName?: string;
}): string {
  const { game, metrics, vibeShare, totalSamplePlays, freshnessFilter, favoritePlayerName } = params;
  const { playCount, daysSinceLastPlayed } = metrics;

  if (favoritePlayerName) {
    return `Crew favorite · ${favoritePlayerName}'s pick`;
  }

  if (playCount >= 2 && daysSinceLastPlayed !== null && daysSinceLastPlayed >= 21) {
    if (daysSinceLastPlayed >= 60) {
      const months = Math.max(2, Math.floor(daysSinceLastPlayed / 30.4));
      return `Crew favorite · ${months}mo ago`;
    }
    return `Crew favorite · ${daysSinceLastPlayed}d ago`;
  }

  if (playCount === 0) {
    if (freshnessFilter === 'unplayed' || (totalSamplePlays >= 3 && vibeShare < 0.16)) {
      return 'Shelf of Shame';
    }
    if (totalSamplePlays >= 3 && vibeShare >= 0.22) {
      return 'Unplayed · Matches crew vibe';
    }
    return 'Shelf of Shame';
  }

  if (daysSinceLastPlayed !== null && daysSinceLastPlayed <= 7) {
    if (daysSinceLastPlayed === 0) return 'Played today';
    if (daysSinceLastPlayed === 1) return 'Played yesterday';
    return `Played ${daysSinceLastPlayed}d ago`;
  }

  if (playCount >= 2) {
    return `Matches crew taste · ${formatCount(playCount, 'play')}`;
  }

  const playersShort = formatPlayerRange(game.minPlayers, game.maxPlayers, 'short');
  return game.playingTime > 0 ? `Fits ${playersShort} · ~${game.playingTime}m` : `Fits ${playersShort}`;
}

/**
 * Scores filtered candidates using Crew Taste Affinity + Recent Fatigue Cooldown + Spam Decay.
 */
export function scoreWhatToPlayCandidates(
  candidates: readonly BoardGame[],
  allGames: readonly BoardGame[],
  completedSessions: readonly PlaySession[],
  players: readonly Player[],
  metricsMap: Record<string, GamePlayMetrics>,
  options: ScoreWhatToPlayOptions = {}
): ScoredGameCandidate[] {
  const selectedPlayerIds = (options.selectedPlayerIds ?? []).filter(Boolean);
  const playerCountFilter = options.playerCountFilter ?? 'any';
  const durationFilter = options.durationFilter ?? 'any';
  const vibeFilter = options.vibeFilter ?? 'all';
  const freshnessFilter = options.freshnessFilter ?? 'smart';
  const shouldApplySmartGates = options.applySmartGates ?? freshnessFilter === 'smart';

  const vibeMap: Record<string, GameVibe> = options.vibeMap ?? {};
  if (!options.vibeMap) {
    for (const g of allGames) {
      vibeMap[g.id] = getGameVibe(g);
    }
  }

  const validSessions = getCompletedWhatToPlaySessions(completedSessions);
  const profile =
    options.tasteProfile ??
    computeCrewTasteProfile(allGames, validSessions, selectedPlayerIds, vibeMap);
  const habit =
    options.habitProfile ??
    buildCrewHabitProfile(allGames, validSessions, vibeMap, selectedPlayerIds);

  const activeCandidates = shouldApplySmartGates
    ? applySmartDefaultGates(candidates, habit, {
        freshnessFilter,
        playerCountFilter,
        durationFilter,
        vibeFilter,
        selectedPlayerIds,
        vibeMap,
      }).games
    : candidates;

  const selectedPlayers = selectedPlayerIds
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const selectedSet = new Set(selectedPlayerIds);

  // Pre-compute crew co-play counts per game when Who's Playing is active
  const crewPlayCountByGame = new Map<string, number>();
  if (selectedSet.size > 0) {
    const minOverlap = Math.min(2, selectedSet.size);
    const strongByGame = new Map<string, number>();
    const anyByGame = new Map<string, number>();

    for (const s of validSessions) {
      if (!s.gameId || !Array.isArray(s.players)) continue;
      let overlap = 0;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (p?.playerId && selectedSet.has(p.playerId) && !seen.has(p.playerId)) {
          seen.add(p.playerId);
          overlap += 1;
        }
      }
      if (overlap >= minOverlap) {
        strongByGame.set(s.gameId, (strongByGame.get(s.gameId) ?? 0) + 1);
      }
      if (overlap >= 1) {
        anyByGame.set(s.gameId, (anyByGame.get(s.gameId) ?? 0) + 1);
      }
    }

    for (const g of activeCandidates) {
      const strong = strongByGame.get(g.id) ?? 0;
      const any = anyByGame.get(g.id) ?? 0;
      crewPlayCountByGame.set(g.id, strong > 0 ? strong : any);
    }
  }

  const scored: ScoredGameCandidate[] = activeCandidates.map((game) => {
    const vibe = vibeMap[game.id] ?? getGameVibe(game);
    const metrics: GamePlayMetrics = metricsMap[game.id] ?? {
      playCount: 0,
      daysSinceLastPlayed: null,
      isDusty: true,
      recentPlays7d: 0,
      recentPlays14d: 0,
      recentPlays30d: 0,
      sessionCountByPlayer: {},
      recentCoPlaySessions: [],
    };

    const { playCount, daysSinceLastPlayed, recentPlays14d, recentPlays30d } = metrics;

    // 1. Proven history + selected crew signals
    const historyBase = 1.0 + Math.log2(1 + playCount) * 0.85;
    const crewPlayCount = crewPlayCountByGame.get(game.id) ?? 0;
    const crewCoPlayBoost = selectedSet.size > 0 ? Math.log2(1 + crewPlayCount) * 0.9 : 0;

    let profileBoost = 0;
    let favoritePlayerName: string | undefined;
    for (const player of selectedPlayers) {
      if (player.favoriteGameId === game.id) {
        profileBoost += 1.6;
        if (!favoritePlayerName) favoritePlayerName = player.name;
      }
      if (player.specialtyGameId === game.id) {
        profileBoost += 0.8;
      }
    }

    // 2. Crew Vibe Fit Multiplier (suppresses rarely played off-vibe fillers like Skull/Startups/Scout)
    const vibeShare = profile.vibeShare[vibe] ?? 0.25;
    let vibeMultiplier = 1.0;
    if (vibeFilter === 'all' && profile.totalSamplePlays >= 3) {
      if (playCount <= 2 && vibeShare < 0.16) {
        vibeMultiplier = 0.18;
      } else if (playCount === 0 && vibeShare >= 0.22) {
        vibeMultiplier = 1.35;
      }
    }

    // 3. Mild BGG rating nudge
    const bggMultiplier =
      typeof game.bggRating === 'number' && Number.isFinite(game.bggRating) && game.bggRating > 0
        ? clamp(0.88 + (game.bggRating - 7.0) * 0.08, 0.85, 1.15)
        : 1.0;

    // 3b. Player-count habit fit (rewards games covering the crew's common table sizes when Players = Any)
    let playerCountFitMultiplier = 1.0;
    if (
      playerCountFilter === 'any' &&
      selectedSet.size === 0 &&
      habit.totalSamplePlays >= 3 &&
      typeof game.minPlayers === 'number' &&
      typeof game.maxPlayers === 'number' &&
      game.minPlayers > 0 &&
      game.maxPlayers >= game.minPlayers
    ) {
      let overlapShare = 0;
      for (const [cntStr, share] of Object.entries(habit.playerCountShares)) {
        const cnt = Number(cntStr);
        if (cnt >= game.minPlayers && cnt <= game.maxPlayers) {
          overlapShare += share;
        }
      }
      playerCountFitMultiplier = clamp(0.45 + overlapShare * 0.95, 0.45, 1.35);
    }

    const affinityScore =
      (historyBase + crewCoPlayBoost + profileBoost) *
      vibeMultiplier *
      bggMultiplier *
      playerCountFitMultiplier;

    // 4. Recent Fatigue Cooldown Multiplier
    let cooldownMultiplier = 1.0;
    if (daysSinceLastPlayed !== null) {
      if (daysSinceLastPlayed <= 2) {
        cooldownMultiplier = 0.06;
      } else if (daysSinceLastPlayed <= 7) {
        cooldownMultiplier = 0.20;
      } else if (daysSinceLastPlayed <= 14) {
        cooldownMultiplier = 0.55;
      } else if (daysSinceLastPlayed <= 60) {
        cooldownMultiplier = playCount >= 2 ? 1.25 : 1.0;
      } else {
        cooldownMultiplier = playCount >= 2 ? 1.40 : 0.85;
      }
    }

    // 5. Frequency Spam Decay
    const spamDecay =
      1 / (1 + recentPlays14d * 0.75 + Math.max(0, recentPlays30d - recentPlays14d) * 0.25);

    const weight = Math.max(0.01, affinityScore * cooldownMultiplier * spamDecay);
    const reasonTag = buildReasonTag({
      game,
      metrics,
      vibeShare,
      totalSamplePlays: profile.totalSamplePlays,
      freshnessFilter,
      favoritePlayerName,
    });

    return {
      game,
      vibe,
      metrics,
      weight,
      affinityScore,
      cooldownMultiplier,
      spamDecay,
      reasonTag,
    };
  });

  scored.sort((a, b) => {
    if (b.weight !== a.weight) return b.weight - a.weight;
    const nameCmp = a.game.name.localeCompare(b.game.name);
    if (nameCmp !== 0) return nameCmp;
    return a.game.id.localeCompare(b.game.id);
  });

  return scored;
}

function sampleOneWeighted(
  pool: readonly ScoredGameCandidate[],
  rng: () => number
): ScoredGameCandidate {
  let total = 0;
  for (let i = 0; i < pool.length; i += 1) {
    total += Math.pow(Math.max(0.0001, pool[i].weight), 1.5);
  }
  const target = clamp(rng(), 0, 0.999999999) * total;
  let running = 0;
  for (let i = 0; i < pool.length; i += 1) {
    running += Math.pow(Math.max(0.0001, pool[i].weight), 1.5);
    if (target <= running) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * Picks a weighted candidate from the Shuffle Bag (items not yet in `excludeIds`).
 * Once the entire bag is exhausted, resets seamlessly while still avoiding repeating the last pick.
 */
export function pickWeightedCandidate(
  scoredList: readonly ScoredGameCandidate[],
  excludeIds: readonly string[] = [],
  rng: () => number = Math.random
): ScoredGameCandidate | null {
  if (scoredList.length === 0) return null;
  if (scoredList.length === 1) return scoredList[0];

  const excludeSet = new Set(excludeIds);
  const unseen = scoredList.filter((item) => !excludeSet.has(item.game.id));
  if (unseen.length > 0) {
    return sampleOneWeighted(unseen, rng);
  }

  // Bag exhausted: start a fresh cycle avoiding only the most recently displayed pick
  const lastId = excludeIds[excludeIds.length - 1];
  const resetPool = lastId ? scoredList.filter((item) => item.game.id !== lastId) : scoredList;
  return sampleOneWeighted(resetPool.length > 0 ? resetPool : scoredList, rng);
}

/**
 * Builds a weighted Table Veto pool without replacement, preferring games not in `recentlyVetoedIds`.
 */
export function buildWeightedVetoPool(
  scoredList: readonly ScoredGameCandidate[],
  count: number,
  recentlyVetoedIds: readonly string[] = [],
  rng: () => number = Math.random
): ScoredGameCandidate[] {
  const target = Math.min(Math.max(0, count), scoredList.length);
  if (target === 0) return [];

  const recentSet = new Set(recentlyVetoedIds);
  const primaryPool = scoredList.filter((item) => !recentSet.has(item.game.id));
  const fallbackPool = scoredList.filter((item) => recentSet.has(item.game.id));

  const picked: ScoredGameCandidate[] = [];
  const sampleFrom = (source: ScoredGameCandidate[]) => {
    const remaining = [...source];
    while (picked.length < target && remaining.length > 0) {
      const chosen = sampleOneWeighted(remaining, rng);
      picked.push(chosen);
      const idx = remaining.findIndex((item) => item.game.id === chosen.game.id);
      if (idx !== -1) remaining.splice(idx, 1);
    }
  };

  sampleFrom(primaryPool);
  if (picked.length < target) {
    sampleFrom(fallbackPool);
  }
  return picked;
}

/**
 * Formats a clean chat-ready message for Public Read-Only Copy Pick / Copy Consensus.
 */
export function formatWhatToPlayShareText(
  candidate: ScoredGameCandidate,
  options: { isConsensus?: boolean; groupName?: string } = {}
): string {
  const { game, reasonTag } = candidate;
  const playersStr = formatPlayerRange(game.minPlayers, game.maxPlayers, 'short');
  const metaParts = [playersStr];
  if (game.playingTime > 0) metaParts.push(`${game.playingTime}m`);
  const meta = metaParts.join(' · ');
  const prefix = options.isConsensus ? "🏆 Table consensus:" : "🎲 Tonight's pick:";
  const tail = reasonTag ? ` — ${reasonTag}` : '';
  return `${prefix} ${game.name} (${meta})${tail}`;
}
