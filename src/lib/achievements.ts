import type { BoardGame, PlaySession, Player, PlayerScore } from '../types';
import {
  formatCount,
  formatNumber,
  getSessionWinners,
  getWoodenSpoonPlayerIds,
  isCompletedResultSession,
  isCoopSession,
  isWinOnlySession,
  resolveLowestScoreWins,
  toLocalCalendarDate,
} from './utils';
import {
  getTiedLeadingPlayers,
  resolveSessionLowestScoreWins,
} from './sessionResults';

export type GroupCrownId =
  | 'hot_form'
  | 'iron_survivor'
  | 'boss_hunter'
  | 'tie_breaker_king'
  | 'record_sovereign';

export type PlayerBadgeGroup = 'streak' | 'clutch' | 'milestone';

export type PlayerBadgeId =
  | 'hot_streak'
  | 'survivor_streak'
  | 'podium_streak'
  | 'above_par'
  | 'photo_finish'
  | 'zero_to_hero'
  | 'clean_sweep'
  | 'curse_breaker'
  | 'record_breaker'
  | 'coop_streak';

export type BadgeTier = 0 | 1 | 2 | 3;

export interface GroupCrownRunnerUp {
  playerIds: string[];
  value: number;
  valueLabel: string;
}

export interface GroupCrownStatus {
  id: GroupCrownId;
  title: string;
  subtitle: string;
  description: string;
  holderIds: string[];
  value: number;
  valueLabel: string;
  contextLabel?: string;
  runnerUp?: GroupCrownRunnerUp;
}

export interface PlayerBadgeProgress {
  id: PlayerBadgeId;
  group: PlayerBadgeGroup;
  title: string;
  description: string;
  unlocked: boolean;
  tiered: boolean;
  tier: BadgeTier;
  thresholds: number[];
  current: number;
  nextTarget: number | null;
  liveStreak?: number;
  unlockedAt?: string;
  unlockedSessionId?: string;
  unlockedGameId?: string;
  unlockedGameName?: string;
  contextLabel?: string;
}

export interface AchievementsSnapshot {
  referenceDate: string | null;
  activePlayerIds: string[];
  crowns: GroupCrownStatus[];
  byPlayer: Map<string, PlayerBadgeProgress[]>;
  crownsByPlayer: Map<string, GroupCrownStatus[]>;
}

export interface AchievementBadgeUnlockEvent {
  eventKey: string;
  playerId: string;
  badgeId: PlayerBadgeId;
  title: string;
  group: PlayerBadgeGroup;
  previousTier: BadgeTier;
  newTier: BadgeTier;
  tiered: boolean;
  current: number;
  badge: PlayerBadgeProgress;
}

export interface CrownTakeoverEvent {
  eventKey: string;
  crownId: GroupCrownId;
  title: string;
  previousHolderIds: string[];
  newHolderIds: string[];
  holderIds: string[];
  value: number;
  valueLabel: string;
  crown: GroupCrownStatus;
}

export interface AchievementChanges {
  newlyUnlockedBadges: AchievementBadgeUnlockEvent[];
  crownTakeovers: CrownTakeoverEvent[];
}

export interface SeenAchievementsState {
  version: 1;
  seededAt: string;
  badgeTiers: Record<string, number>;
  crownHolders: Record<string, string>;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export const SEEN_ACHIEVEMENTS_STORAGE_KEY = 'bgvault_seen_achievements_v1';

export const ACTIVE_WINDOW_DAYS = 180;
export const ACTIVE_MIN_COMPETITIVE_3P_PLAYS = 10;
export const HOT_FORM_PLAY_DAYS = 10;
export const HOT_FORM_MIN_PLAYS = 10;
export const IRON_SURVIVOR_MIN_STREAK = 5;
export const BOSS_HUNTER_MIN_TARGET_STREAK = 4;
export const RECORD_QUALIFIED_MIN_PLAYS = 10;
export const CLEAN_SWEEP_MIN_PLAYS = 3;

interface BadgeDefinition {
  id: PlayerBadgeId;
  group: PlayerBadgeGroup;
  title: string;
  description: string;
  tiered: boolean;
  thresholds: number[];
  tracksLiveStreak: boolean;
}

const BADGE_DEFINITIONS: readonly BadgeDefinition[] = [
  {
    id: 'hot_streak',
    group: 'streak',
    title: 'Hot Streak',
    description: 'Longest consecutive competitive win streak (3+ player tables).',
    tiered: true,
    thresholds: [2, 5, 8],
    tracksLiveStreak: true,
  },
  {
    id: 'survivor_streak',
    group: 'streak',
    title: 'Survivor Streak',
    description: 'Longest consecutive run without finishing last (3+ player tables).',
    tiered: true,
    thresholds: [5, 15, 30],
    tracksLiveStreak: true,
  },
  {
    id: 'podium_streak',
    group: 'streak',
    title: 'Podium Streak',
    description: 'Longest consecutive Top-2 finish streak on 4+ player tables.',
    tiered: true,
    thresholds: [3, 8, 15],
    tracksLiveStreak: true,
  },
  {
    id: 'above_par',
    group: 'streak',
    title: 'Above Par',
    description: 'Longest consecutive run beating the table average score (3+ player scored tables).',
    tiered: true,
    thresholds: [4, 8, 12],
    tracksLiveStreak: true,
  },
  {
    id: 'photo_finish',
    group: 'clutch',
    title: 'Photo Finish',
    description: 'Solo competitive wins by an exact 1-point margin over second place (3+ players).',
    tiered: true,
    thresholds: [1, 10, 25],
    tracksLiveStreak: false,
  },
  {
    id: 'zero_to_hero',
    group: 'clutch',
    title: 'Zero to Hero',
    description: 'Bounce back from last place to 1st place on your very next 3+ player game the same day.',
    tiered: true,
    thresholds: [1, 15, 50],
    tracksLiveStreak: false,
  },
  {
    id: 'clean_sweep',
    group: 'clutch',
    title: 'Clean Sweep',
    description: 'Win 100% of your 3+ player competitive games on a single play day (min 3 plays).',
    tiered: false,
    thresholds: [1],
    tracksLiveStreak: false,
  },
  {
    id: 'curse_breaker',
    group: 'clutch',
    title: 'Curse Breaker',
    description: 'Longest losing streak at a single game finally broken with a 3+ player win.',
    tiered: true,
    thresholds: [10, 20, 50],
    tracksLiveStreak: false,
  },
  {
    id: 'record_breaker',
    group: 'milestone',
    title: 'Record Breaker',
    description: 'Times you broke the all-time high score in an established game (10+ prior scored 3+p plays).',
    tiered: true,
    thresholds: [1, 3, 10],
    tracksLiveStreak: false,
  },
  {
    id: 'coop_streak',
    group: 'milestone',
    title: 'Co-op Streak',
    description: 'Longest consecutive team victory streak in cooperative sessions.',
    tiered: true,
    thresholds: [3, 5, 7],
    tracksLiveStreak: true,
  },
];

interface UnlockMetadata {
  unlockedAt?: string;
  unlockedSessionId?: string;
  unlockedGameId?: string;
  unlockedGameName?: string;
}

interface DaySweepTracker {
  localDate: string;
  plays: number;
  wins: number;
  lastSessionId: string;
  lastGameId: string;
  lastGameName: string;
}

interface PlayerAccumulator {
  // Crown-only counters
  hotFormPlays: number;
  hotFormWins: number;
  bossHunterCount: number;
  tieBreakerWins: number;

  // Badge 1: hot_streak
  hotStreakLive: number;
  hotStreakMax: number;
  hotStreakTier: BadgeTier;
  hotStreakMeta: UnlockMetadata;

  // Badge 2: survivor_streak
  survivorLive: number;
  survivorMax: number;
  survivorTier: BadgeTier;
  survivorMeta: UnlockMetadata;

  // Badge 3: podium_streak
  podiumLive: number;
  podiumMax: number;
  podiumTier: BadgeTier;
  podiumMeta: UnlockMetadata;

  // Badge 4: above_par
  aboveParLive: number;
  aboveParMax: number;
  aboveParTier: BadgeTier;
  aboveParMeta: UnlockMetadata;

  // Badge 5: photo_finish
  photoFinishCount: number;
  photoFinishTier: BadgeTier;
  photoFinishMeta: UnlockMetadata;

  // Badge 6: zero_to_hero
  lastComp3pDay: string | null;
  wasLastPlaceInPrevComp3p: boolean;
  zeroToHeroCount: number;
  zeroToHeroTier: BadgeTier;
  zeroToHeroMeta: UnlockMetadata;

  // Badge 7: clean_sweep (aggregated by local calendar date)
  comp3pByDay: Map<string, DaySweepTracker>;

  // Badge 8: curse_breaker
  lossStreakByGame: Map<string, number>;
  curseBreakerMax: number;
  curseBreakerTier: BadgeTier;
  curseBreakerMeta: UnlockMetadata;
  curseBreakerContext?: string;

  // Badge 9: record_breaker
  recordBreakerCount: number;
  recordBreakerTier: BadgeTier;
  recordBreakerMeta: UnlockMetadata;

  // Badge 10: coop_streak
  coopLive: number;
  coopMax: number;
  coopTier: BadgeTier;
  coopMeta: UnlockMetadata;
}

interface NormalizedSessionEntry {
  session: PlaySession;
  game: BoardGame | undefined;
  displayGameName: string;
  localDate: string;
  datePlayedMs: number;
  createdAtMs: number;
  players: PlayerScore[];
  isCoop: boolean;
  isWinOnly: boolean;
  isCompetitive3p: boolean;
  isScoredCompetitive3p: boolean;
  lowestScoreWins: boolean;
}

interface GameRecordTracker {
  scoredPlays: number;
  lowestScoreWins: boolean;
  bestScore: number | null;
  recordHolderIds: Set<string>;
}

const MS_PER_DAY = 86_400_000;

function isFiniteScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseTimestampMs(raw?: string | null): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseCalendarDateUtcMs(yyyyMmDd: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return null;
  const year = Number(yyyyMmDd.slice(0, 4));
  const month = Number(yyyyMmDd.slice(5, 7));
  const day = Number(yyyyMmDd.slice(8, 10));
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return Date.UTC(year, month - 1, day);
}

function daysBetweenCalendarDates(earlierDate: string, laterDate: string): number | null {
  const earlierMs = parseCalendarDateUtcMs(earlierDate);
  const laterMs = parseCalendarDateUtcMs(laterDate);
  if (earlierMs === null || laterMs === null) return null;
  return Math.round((laterMs - earlierMs) / MS_PER_DAY);
}

function resolveEffectiveLowestScoreWins(
  session: PlaySession,
  game: BoardGame | undefined
): boolean {
  if (typeof session.lowestScoreWins === 'boolean') {
    return session.lowestScoreWins;
  }
  if (game) {
    return resolveSessionLowestScoreWins(session, game);
  }
  if (session.gameName) {
    return resolveLowestScoreWins({ name: session.gameName } as BoardGame);
  }
  return false;
}

function dedupeSessionPlayers(players: readonly PlayerScore[]): PlayerScore[] {
  const seen = new Set<string>();
  const result: PlayerScore[] = [];
  for (const p of players) {
    if (!p?.playerId || seen.has(p.playerId)) continue;
    seen.add(p.playerId);
    result.push(p);
  }
  return result;
}

function computeTier(current: number, thresholds: readonly number[]): BadgeTier {
  let tier = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (current >= thresholds[i]) {
      tier = i + 1;
    } else {
      break;
    }
  }
  return Math.min(3, tier) as BadgeTier;
}

function computeNextTarget(current: number, thresholds: readonly number[]): number | null {
  for (let i = 0; i < thresholds.length; i += 1) {
    if (current < thresholds[i]) {
      return thresholds[i];
    }
  }
  return null;
}

function createPlayerAccumulator(): PlayerAccumulator {
  return {
    hotFormPlays: 0,
    hotFormWins: 0,
    bossHunterCount: 0,
    tieBreakerWins: 0,

    hotStreakLive: 0,
    hotStreakMax: 0,
    hotStreakTier: 0,
    hotStreakMeta: {},

    survivorLive: 0,
    survivorMax: 0,
    survivorTier: 0,
    survivorMeta: {},

    podiumLive: 0,
    podiumMax: 0,
    podiumTier: 0,
    podiumMeta: {},

    aboveParLive: 0,
    aboveParMax: 0,
    aboveParTier: 0,
    aboveParMeta: {},

    photoFinishCount: 0,
    photoFinishTier: 0,
    photoFinishMeta: {},

    lastComp3pDay: null,
    wasLastPlaceInPrevComp3p: false,
    zeroToHeroCount: 0,
    zeroToHeroTier: 0,
    zeroToHeroMeta: {},

    comp3pByDay: new Map(),

    lossStreakByGame: new Map(),
    curseBreakerMax: 0,
    curseBreakerTier: 0,
    curseBreakerMeta: {},
    curseBreakerContext: undefined,

    recordBreakerCount: 0,
    recordBreakerTier: 0,
    recordBreakerMeta: {},

    coopLive: 0,
    coopMax: 0,
    coopTier: 0,
    coopMeta: {},
  };
}

function updateTierMeta(
  currentValue: number,
  thresholds: readonly number[],
  prevTier: BadgeTier,
  prevMeta: UnlockMetadata,
  entry: NormalizedSessionEntry
): { tier: BadgeTier; meta: UnlockMetadata } {
  const nextTier = computeTier(currentValue, thresholds);
  if (nextTier > prevTier) {
    return {
      tier: nextTier,
      meta: {
        unlockedAt: entry.localDate || undefined,
        unlockedSessionId: entry.session.id,
        unlockedGameId: entry.session.gameId,
        unlockedGameName: entry.displayGameName,
      },
    };
  }
  return { tier: prevTier, meta: prevMeta };
}

/**
 * Computes exact competition ranks (1-based) for a rankable competitive session.
 * Returns null if the session is win-only or lacks both complete finite scores and complete ranks.
 */
function computeSessionRanks(
  players: readonly PlayerScore[],
  winnerIds: ReadonlySet<string>,
  lowestScoreWins: boolean,
  isWinOnly: boolean
): Map<string, number> | null {
  if (isWinOnly || players.length < 2) return null;

  const allScored = players.every((p) => isFiniteScore(p.score));
  if (allScored) {
    const tiedInfo = getTiedLeadingPlayers(players, lowestScoreWins);
    const tiedLeaderIds = new Set(
      tiedInfo ? tiedInfo.tiedPlayers.map((p) => p.playerId) : []
    );
    const hasTieBreakSplit =
      tiedInfo !== null &&
      winnerIds.size > 0 &&
      winnerIds.size < tiedInfo.tiedPlayers.length &&
      Array.from(winnerIds).every((id) => tiedLeaderIds.has(id));

    const sorted = [...players].sort((a, b) => {
      const sa = a.score as number;
      const sb = b.score as number;
      if (sa !== sb) return lowestScoreWins ? sa - sb : sb - sa;
      if (hasTieBreakSplit && tiedInfo && sa === tiedInfo.bestScore) {
        const wa = winnerIds.has(a.playerId);
        const wb = winnerIds.has(b.playerId);
        if (wa !== wb) return wa ? -1 : 1;
      }
      return a.playerId.localeCompare(b.playerId);
    });

    const bestScore = sorted[0].score as number;
    const ranks = new Map<string, number>();
    let rank = 1;
    sorted.forEach((p, idx) => {
      if (idx > 0) {
        const prev = sorted[idx - 1];
        const scoreChanged = p.score !== prev.score;
        const tieBreakBoundary =
          hasTieBreakSplit &&
          p.score === bestScore &&
          prev.score === bestScore &&
          winnerIds.has(prev.playerId) !== winnerIds.has(p.playerId);
        if (scoreChanged || tieBreakBoundary) {
          rank = idx + 1;
        }
      }
      ranks.set(p.playerId, rank);
    });
    return ranks;
  }

  const allRanked = players.every(
    (p) => typeof p.rank === 'number' && Number.isFinite(p.rank) && p.rank > 0
  );
  if (allRanked) {
    const ranks = new Map<string, number>();
    for (const p of players) {
      ranks.set(p.playerId, p.rank as number);
    }
    return ranks;
  }

  return null;
}

/**
 * Resolves winners who won specifically via a tie-breaker on a tied leading score,
 * matching the canonical tie-breaker rule in `sessionResults.ts` (and optional legacy `tieBreakerWinnerId`).
 */
function resolveTieBreakerWinnerIds(
  session: PlaySession,
  players: readonly PlayerScore[],
  winnerIds: ReadonlySet<string>,
  lowestScoreWins: boolean
): string[] {
  const tiedInfo = getTiedLeadingPlayers(players, lowestScoreWins);
  if (!tiedInfo || tiedInfo.tiedPlayers.length < 2) return [];

  const tiedLeaderIds = new Set(tiedInfo.tiedPlayers.map((p) => p.playerId));
  const canonicalWinners = Array.from(winnerIds);
  const hasCanonicalTieBreak =
    canonicalWinners.length > 0 &&
    canonicalWinners.length < tiedInfo.tiedPlayers.length &&
    canonicalWinners.every((id) => tiedLeaderIds.has(id));

  if (hasCanonicalTieBreak) {
    return canonicalWinners;
  }

  const explicitTieBreakerId = (
    session as PlaySession & { tieBreakerWinnerId?: string }
  ).tieBreakerWinnerId;
  if (explicitTieBreakerId && tiedLeaderIds.has(explicitTieBreakerId)) {
    return [explicitTieBreakerId];
  }

  return [];
}

interface CandidateMetric {
  playerId: string;
  value: number;
  exactSortValue: number;
  valueLabel: string;
}

function buildCrownFromCandidates(
  meta: { id: GroupCrownId; title: string; subtitle: string; description: string },
  candidates: readonly CandidateMetric[],
  minValue: number,
  emptyValueLabel: string,
  buildContextLabel?: (holders: readonly CandidateMetric[]) => string | undefined
): GroupCrownStatus {
  const eligible = candidates
    .filter((c) => c.value >= minValue)
    .sort(
      (a, b) =>
        b.exactSortValue - a.exactSortValue || a.playerId.localeCompare(b.playerId)
    );

  if (eligible.length === 0) {
    return {
      ...meta,
      holderIds: [],
      value: 0,
      valueLabel: emptyValueLabel,
      contextLabel: buildContextLabel ? buildContextLabel([]) : undefined,
      runnerUp: undefined,
    };
  }

  const EPS = 1e-9;
  const topExact = eligible[0].exactSortValue;
  const holders = eligible.filter((c) => Math.abs(c.exactSortValue - topExact) <= EPS);

  // Runner-up: highest strictly-lower candidate with value > 0 (even if below minValue?
  // For Hot Form all candidates already met >= 10 plays; for Crowns #2-#5 include any active candidate with value > 0 below top).
  const lowerPool = candidates
    .filter((c) => c.value > 0 && c.exactSortValue < topExact - EPS)
    .sort(
      (a, b) =>
        b.exactSortValue - a.exactSortValue || a.playerId.localeCompare(b.playerId)
    );

  let runnerUp: GroupCrownRunnerUp | undefined;
  if (lowerPool.length > 0) {
    const secondExact = lowerPool[0].exactSortValue;
    const secondHolders = lowerPool.filter(
      (c) => Math.abs(c.exactSortValue - secondExact) <= EPS
    );
    runnerUp = {
      playerIds: secondHolders.map((c) => c.playerId),
      value: secondHolders[0].value,
      valueLabel: secondHolders[0].valueLabel,
    };
  }

  return {
    ...meta,
    holderIds: holders.map((h) => h.playerId),
    value: holders[0].value,
    valueLabel: holders[0].valueLabel,
    contextLabel: buildContextLabel ? buildContextLabel(holders) : undefined,
    runnerUp,
  };
}

/**
 * Pure, deterministic single-pass computation of all 5 Group Crowns and 10 Personal Badges
 * across the entire vault history (safe across timezones including UTC+7).
 */
export function computeAchievementsSnapshot(
  sessions: readonly PlaySession[],
  games: readonly BoardGame[],
  players: readonly Player[]
): AchievementsSnapshot {
  const gamesById = new Map<string, BoardGame>();
  for (const g of games) {
    if (g?.id) gamesById.set(g.id, g);
  }

  // 1. Filter completed sessions & normalize metadata
  const normalized: NormalizedSessionEntry[] = [];
  for (const session of sessions) {
    if (!isCompletedResultSession(session)) continue;
    if (!Array.isArray(session.players) || session.players.length === 0) continue;

    const dedupedPlayers = dedupeSessionPlayers(session.players);
    if (dedupedPlayers.length === 0) continue;

    const game = session.gameId ? gamesById.get(session.gameId) : undefined;
    const isCoop = isCoopSession(session, game);
    const isWinOnly = !isCoop && isWinOnlySession(session, game);
    const isCompetitive3p = !isCoop && dedupedPlayers.length >= 3;
    const allFiniteScores = dedupedPlayers.every((p) => isFiniteScore(p.score));
    const isScoredCompetitive3p = isCompetitive3p && !isWinOnly && allFiniteScores;
    const lowestScoreWins = resolveEffectiveLowestScoreWins(session, game);
    const localDate = toLocalCalendarDate(session.datePlayed);

    normalized.push({
      session,
      game,
      displayGameName: game?.name || session.gameName || 'Board Game',
      localDate,
      datePlayedMs: parseTimestampMs(session.datePlayed),
      createdAtMs: parseTimestampMs(session.createdAt),
      players: dedupedPlayers,
      isCoop,
      isWinOnly,
      isCompetitive3p,
      isScoredCompetitive3p,
      lowestScoreWins,
    });
  }

  // 2. Deterministic chronological sort: localDate -> datePlayed timestamp -> createdAt -> id
  normalized.sort((a, b) => {
    if (a.localDate !== b.localDate) {
      return a.localDate < b.localDate ? -1 : 1;
    }
    if (a.datePlayedMs !== b.datePlayedMs) {
      return a.datePlayedMs - b.datePlayedMs;
    }
    if (a.createdAtMs !== b.createdAtMs) {
      return a.createdAtMs - b.createdAtMs;
    }
    const idA = a.session.id || '';
    const idB = b.session.id || '';
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });

  // 3. Determine referenceDate (latest local calendar date among completed sessions)
  let referenceDate: string | null = null;
  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    if (normalized[i].localDate) {
      referenceDate = normalized[i].localDate;
      break;
    }
  }

  // 4. Identify last 10 distinct competitive3p play days (for Hot Form)
  //    and 180-day active competitive3p play counts (for Crowns #2-#5)
  const hotFormDaySet = new Set<string>();
  const recentComp3pCounts = new Map<string, number>();

  for (let i = normalized.length - 1; i >= 0; i -= 1) {
    const entry = normalized[i];
    if (!entry.isCompetitive3p || !entry.localDate) continue;

    if (hotFormDaySet.size < HOT_FORM_PLAY_DAYS) {
      hotFormDaySet.add(entry.localDate);
    }

    if (referenceDate) {
      const diffDays = daysBetweenCalendarDates(entry.localDate, referenceDate);
      if (diffDays !== null && diffDays >= 0 && diffDays <= ACTIVE_WINDOW_DAYS) {
        for (const p of entry.players) {
          recentComp3pCounts.set(
            p.playerId,
            (recentComp3pCounts.get(p.playerId) || 0) + 1
          );
        }
      }
    }
  }

  const activePlayerSet = new Set<string>();
  for (const [pid, count] of recentComp3pCounts.entries()) {
    if (count >= ACTIVE_MIN_COMPETITIVE_3P_PLAYS) {
      activePlayerSet.add(pid);
    }
  }

  // Pre-seed accumulators for all roster players
  const accumulators = new Map<string, PlayerAccumulator>();
  const getAcc = (playerId: string): PlayerAccumulator => {
    let acc = accumulators.get(playerId);
    if (!acc) {
      acc = createPlayerAccumulator();
      accumulators.set(playerId, acc);
    }
    return acc;
  };

  for (const p of players) {
    if (p?.id) getAcc(p.id);
  }

  // Track game-level all-time high scores for Record Breaker & Record Sovereign
  const gameRecords = new Map<string, GameRecordTracker>();

  // 5. Single chronological forward pass across all completed sessions
  for (const entry of normalized) {
    const { session, game, players: tablePlayers, isCoop, isWinOnly, isCompetitive3p, isScoredCompetitive3p, lowestScoreWins, localDate } = entry;

    const winners = getSessionWinners(session, game);
    const winnerIds = new Set<string>(winners.map((w) => w.playerId));

    // --- A. Co-op Sessions (Badge #10: coop_streak) ---
    if (isCoop) {
      const teamWon =
        session.coopOutcome === 'won' ||
        (session.coopOutcome === undefined && winnerIds.size > 0);
      for (const p of tablePlayers) {
        const acc = getAcc(p.playerId);
        if (teamWon) {
          acc.coopLive += 1;
          if (acc.coopLive > acc.coopMax) {
            acc.coopMax = acc.coopLive;
          }
          const updated = updateTierMeta(
            acc.coopMax,
            [3, 5, 7],
            acc.coopTier,
            acc.coopMeta,
            entry
          );
          acc.coopTier = updated.tier;
          acc.coopMeta = updated.meta;
        } else {
          acc.coopLive = 0;
        }
      }
      continue;
    }

    // --- B. Exclude 2-player competitive sessions from group competitive achievements ---
    if (!isCompetitive3p) {
      continue;
    }

    // Resolve tie-breaker winners (supporting both canonical sessionResults.ts rule & optional tieBreakerWinnerId)
    const tieBreakerWinners = isScoredCompetitive3p
      ? resolveTieBreakerWinnerIds(session, tablePlayers, winnerIds, lowestScoreWins)
      : [];
    const effectiveWinnerIds = new Set<string>(winnerIds);
    if (
      tieBreakerWinners.length > 0 &&
      tieBreakerWinners.length < effectiveWinnerIds.size
    ) {
      effectiveWinnerIds.clear();
      for (const id of tieBreakerWinners) {
        effectiveWinnerIds.add(id);
      }
    }

    // Crown #4: Tie-Breaker King
    if (tieBreakerWinners.length > 0) {
      for (const tbWinnerId of tieBreakerWinners) {
        getAcc(tbWinnerId).tieBreakerWins += 1;
      }
    }

    // Crown #3: Boss Hunter — check BEFORE updating hotStreakLive for this session
    let hadSlainBoss = false;
    for (const p of tablePlayers) {
      if (!effectiveWinnerIds.has(p.playerId)) {
        const enteringStreak = getAcc(p.playerId).hotStreakLive;
        if (enteringStreak >= BOSS_HUNTER_MIN_TARGET_STREAK) {
          hadSlainBoss = true;
          break;
        }
      }
    }
    if (hadSlainBoss) {
      for (const winnerId of effectiveWinnerIds) {
        getAcc(winnerId).bossHunterCount += 1;
      }
    }

    // Ranks & Last-Place (Wooden Spoon)
    const ranks = computeSessionRanks(
      tablePlayers,
      effectiveWinnerIds,
      lowestScoreWins,
      isWinOnly
    );
    const isRankableForSurvivor = ranks !== null;
    const lastPlaceIds = isRankableForSurvivor
      ? getWoodenSpoonPlayerIds(session, game)
      : new Set<string>();

    // Crown #1: Hot Form (last 10 competitive3p play days)
    const inHotFormWindow = Boolean(localDate && hotFormDaySet.has(localDate));

    // Badge #4: Above Par — sum of table scores for exact comparison (score * N vs sum)
    let tableScoreSum = 0;
    if (isScoredCompetitive3p) {
      for (const p of tablePlayers) {
        tableScoreSum += p.score as number;
      }
    }

    // Badge #5: Photo Finish — solo winner with exact 1-point margin over 2nd place
    let photoFinishWinnerId: string | null = null;
    if (isScoredCompetitive3p && effectiveWinnerIds.size === 1) {
      const sortedScores = tablePlayers
        .map((p) => p.score as number)
        .sort((a, b) => (lowestScoreWins ? a - b : b - a));
      const bestScore = sortedScores[0];
      const secondScore = sortedScores[1];
      // Must be strictly unique top score (no tie at 1st) and exact margin of 1
      if (
        bestScore !== secondScore &&
        Math.abs(Math.abs(bestScore - secondScore) - 1) < 1e-9
      ) {
        const soloWinner = tablePlayers.find((p) => p.score === bestScore);
        if (soloWinner && effectiveWinnerIds.has(soloWinner.playerId)) {
          photoFinishWinnerId = soloWinner.playerId;
        }
      }
    }

    // Badge #9 (Record Breaker) & Crown #5 (Record Sovereign)
    if (isScoredCompetitive3p && session.gameId) {
      let tracker = gameRecords.get(session.gameId);
      if (!tracker) {
        tracker = {
          scoredPlays: 0,
          lowestScoreWins,
          bestScore: null,
          recordHolderIds: new Set<string>(),
        };
        gameRecords.set(session.gameId, tracker);
      }

      let sessionBest = tablePlayers[0].score as number;
      for (let i = 1; i < tablePlayers.length; i += 1) {
        const sc = tablePlayers[i].score as number;
        if (lowestScoreWins ? sc < sessionBest : sc > sessionBest) {
          sessionBest = sc;
        }
      }
      const sessionBestPlayerIds = tablePlayers
        .filter((p) => p.score === sessionBest)
        .map((p) => p.playerId);

      const isStrictlyBetterThanAllTime =
        tracker.bestScore !== null &&
        (lowestScoreWins
          ? sessionBest < tracker.bestScore
          : sessionBest > tracker.bestScore);

      // Permanent Record Breaker credit if game already had >= 10 prior scored comp3p plays
      if (
        tracker.scoredPlays >= RECORD_QUALIFIED_MIN_PLAYS &&
        isStrictlyBetterThanAllTime
      ) {
        for (const pid of sessionBestPlayerIds) {
          const acc = getAcc(pid);
          acc.recordBreakerCount += 1;
          const updated = updateTierMeta(
            acc.recordBreakerCount,
            [1, 3, 10],
            acc.recordBreakerTier,
            acc.recordBreakerMeta,
            entry
          );
          acc.recordBreakerTier = updated.tier;
          acc.recordBreakerMeta = updated.meta;
        }
      }

      // Update game's all-time best score & holders (for Record Sovereign)
      if (tracker.bestScore === null || isStrictlyBetterThanAllTime) {
        tracker.bestScore = sessionBest;
        tracker.recordHolderIds = new Set(sessionBestPlayerIds);
      } else if (sessionBest === tracker.bestScore) {
        for (const pid of sessionBestPlayerIds) {
          tracker.recordHolderIds.add(pid);
        }
      }
      tracker.scoredPlays += 1;
      tracker.lowestScoreWins = lowestScoreWins;
    }

    // Per-player updates for this competitive3p session
    const tableSize = tablePlayers.length;
    for (const p of tablePlayers) {
      const pid = p.playerId;
      const acc = getAcc(pid);
      const isWinner = effectiveWinnerIds.has(pid);

      // Hot Form window counts
      if (inHotFormWindow) {
        acc.hotFormPlays += 1;
        if (isWinner) acc.hotFormWins += 1;
      }

      // Badge #1: Hot Streak
      if (isWinner) {
        acc.hotStreakLive += 1;
        if (acc.hotStreakLive > acc.hotStreakMax) {
          acc.hotStreakMax = acc.hotStreakLive;
        }
        const updated = updateTierMeta(
          acc.hotStreakMax,
          [2, 5, 8],
          acc.hotStreakTier,
          acc.hotStreakMeta,
          entry
        );
        acc.hotStreakTier = updated.tier;
        acc.hotStreakMeta = updated.meta;
      } else {
        acc.hotStreakLive = 0;
      }

      // Badge #2: Survivor Streak & Crown #2: Iron Survivor
      const isLastPlace = lastPlaceIds.has(pid);
      if (isRankableForSurvivor) {
        if (!isLastPlace) {
          acc.survivorLive += 1;
          if (acc.survivorLive > acc.survivorMax) {
            acc.survivorMax = acc.survivorLive;
          }
          const updated = updateTierMeta(
            acc.survivorMax,
            [5, 15, 30],
            acc.survivorTier,
            acc.survivorMeta,
            entry
          );
          acc.survivorTier = updated.tier;
          acc.survivorMeta = updated.meta;
        } else {
          acc.survivorLive = 0;
        }
      }

      // Badge #3: Podium Streak (4+ player rankable competitive tables, rank <= 2)
      if (tableSize >= 4 && ranks !== null) {
        const playerRank = ranks.get(pid);
        if (playerRank !== undefined && playerRank <= 2) {
          acc.podiumLive += 1;
          if (acc.podiumLive > acc.podiumMax) {
            acc.podiumMax = acc.podiumLive;
          }
          const updated = updateTierMeta(
            acc.podiumMax,
            [3, 8, 15],
            acc.podiumTier,
            acc.podiumMeta,
            entry
          );
          acc.podiumTier = updated.tier;
          acc.podiumMeta = updated.meta;
        } else {
          acc.podiumLive = 0;
        }
      }

      // Badge #4: Above Par (strictly better than table average score)
      if (isScoredCompetitive3p) {
        const score = p.score as number;
        const scaled = score * tableSize;
        const beatPar = lowestScoreWins
          ? scaled < tableScoreSum - 1e-9
          : scaled > tableScoreSum + 1e-9;
        if (beatPar) {
          acc.aboveParLive += 1;
          if (acc.aboveParLive > acc.aboveParMax) {
            acc.aboveParMax = acc.aboveParLive;
          }
          const updated = updateTierMeta(
            acc.aboveParMax,
            [4, 8, 12],
            acc.aboveParTier,
            acc.aboveParMeta,
            entry
          );
          acc.aboveParTier = updated.tier;
          acc.aboveParMeta = updated.meta;
        } else {
          acc.aboveParLive = 0;
        }
      }

      // Badge #5: Photo Finish
      if (photoFinishWinnerId === pid) {
        acc.photoFinishCount += 1;
        const updated = updateTierMeta(
          acc.photoFinishCount,
          [1, 10, 25],
          acc.photoFinishTier,
          acc.photoFinishMeta,
          entry
        );
        acc.photoFinishTier = updated.tier;
        acc.photoFinishMeta = updated.meta;
      }

      // Badge #6: Zero to Hero (same local calendar day, last -> immediate next comp3p 1st)
      if (
        localDate &&
        acc.lastComp3pDay === localDate &&
        acc.wasLastPlaceInPrevComp3p &&
        isWinner
      ) {
        acc.zeroToHeroCount += 1;
        const updated = updateTierMeta(
          acc.zeroToHeroCount,
          [1, 15, 50],
          acc.zeroToHeroTier,
          acc.zeroToHeroMeta,
          entry
        );
        acc.zeroToHeroTier = updated.tier;
        acc.zeroToHeroMeta = updated.meta;
      }
      acc.lastComp3pDay = localDate || null;
      acc.wasLastPlaceInPrevComp3p = isLastPlace;

      // Badge #7: Clean Sweep (aggregate per local calendar day)
      if (localDate) {
        let dayTracker = acc.comp3pByDay.get(localDate);
        if (!dayTracker) {
          dayTracker = {
            localDate,
            plays: 0,
            wins: 0,
            lastSessionId: session.id,
            lastGameId: session.gameId,
            lastGameName: entry.displayGameName,
          };
          acc.comp3pByDay.set(localDate, dayTracker);
        }
        dayTracker.plays += 1;
        if (isWinner) dayTracker.wins += 1;
        dayTracker.lastSessionId = session.id;
        dayTracker.lastGameId = session.gameId;
        dayTracker.lastGameName = entry.displayGameName;
      }

      // Badge #8: Curse Breaker (longest losing streak at one gameId broken by a win)
      if (session.gameId) {
        const prevLossStreak = acc.lossStreakByGame.get(session.gameId) || 0;
        if (!isWinner) {
          acc.lossStreakByGame.set(session.gameId, prevLossStreak + 1);
        } else {
          if (prevLossStreak > acc.curseBreakerMax) {
            acc.curseBreakerMax = prevLossStreak;
            acc.curseBreakerContext = localDate
              ? `${entry.displayGameName} · ${localDate}`
              : entry.displayGameName;
          }
          const updated = updateTierMeta(
            acc.curseBreakerMax,
            [10, 20, 50],
            acc.curseBreakerTier,
            acc.curseBreakerMeta,
            entry
          );
          acc.curseBreakerTier = updated.tier;
          acc.curseBreakerMeta = updated.meta;
          acc.lossStreakByGame.set(session.gameId, 0);
        }
      }
    }
  }

  // 6. Build the 5 Group Crowns
  const hotFormDaysCount = hotFormDaySet.size;
  const hotFormCandidates: CandidateMetric[] = [];
  for (const [pid, acc] of accumulators.entries()) {
    if (acc.hotFormPlays < HOT_FORM_MIN_PLAYS) continue;
    const exactPct = (acc.hotFormWins / acc.hotFormPlays) * 100;
    const roundedPct = Math.round(exactPct * 10) / 10;
    hotFormCandidates.push({
      playerId: pid,
      value: roundedPct,
      exactSortValue: exactPct,
      valueLabel: `${roundedPct.toFixed(1)}%`,
    });
  }

  const hotFormCrown = buildCrownFromCandidates(
    {
      id: 'hot_form',
      title: 'Hot Form',
      subtitle: 'Hottest recent win rate',
      description: 'Highest competitive win rate (3+ players) across the group’s last 10 play days (min 10 plays).',
    },
    hotFormCandidates,
    0.0001,
    '—',
    (holders) => {
      const daysLabel = `last ${formatCount(hotFormDaysCount || HOT_FORM_PLAY_DAYS, 'play day')}`;
      if (holders.length === 0) {
        return `Requires ≥ ${HOT_FORM_MIN_PLAYS} plays in ${daysLabel}`;
      }
      if (holders.length === 1) {
        const acc = accumulators.get(holders[0].playerId)!;
        return `${formatNumber(acc.hotFormWins)}/${formatNumber(acc.hotFormPlays)} wins · ${daysLabel}`;
      }
      return `${formatNumber(holders.length)} tied · ${daysLabel}`;
    }
  );

  // Active-only candidate pools for Crowns #2–#5
  const activePlayerIds = Array.from(activePlayerSet).sort((a, b) => a.localeCompare(b));

  const ironSurvivorCandidates: CandidateMetric[] = activePlayerIds.map((pid) => {
    const val = accumulators.get(pid)?.survivorMax ?? 0;
    return {
      playerId: pid,
      value: val,
      exactSortValue: val,
      valueLabel: formatCount(val, 'game'),
    };
  });
  const ironSurvivorCrown = buildCrownFromCandidates(
    {
      id: 'iron_survivor',
      title: 'Iron Survivor',
      subtitle: 'Longest run avoiding last place',
      description: 'Active member with the longest streak of 3+ player games without finishing last (min 5 games).',
    },
    ironSurvivorCandidates,
    IRON_SURVIVOR_MIN_STREAK,
    '—',
    (holders) =>
      holders.length === 0
        ? `Requires ≥ ${IRON_SURVIVOR_MIN_STREAK} consecutive games without last place`
        : 'All-time record among active players'
  );

  const bossHunterCandidates: CandidateMetric[] = activePlayerIds.map((pid) => {
    const val = accumulators.get(pid)?.bossHunterCount ?? 0;
    return {
      playerId: pid,
      value: val,
      exactSortValue: val,
      valueLabel: formatCount(val, 'streak cut', 'streaks cut'),
    };
  });
  const bossHunterCrown = buildCrownFromCandidates(
    {
      id: 'boss_hunter',
      title: 'Boss Hunter',
      subtitle: 'Most win streaks ended',
      description: 'Active member with the most wins defeating an opponent entering on a 4+ game win streak (3+ players).',
    },
    bossHunterCandidates,
    1,
    '—',
    (holders) =>
      holders.length === 0
        ? 'No 4+ win streaks ended by an active member yet'
        : 'Defeated opponents on ≥ 4-game streaks'
  );

  const tieBreakerCandidates: CandidateMetric[] = activePlayerIds.map((pid) => {
    const val = accumulators.get(pid)?.tieBreakerWins ?? 0;
    return {
      playerId: pid,
      value: val,
      exactSortValue: val,
      valueLabel: formatCount(val, 'tie-break win'),
    };
  });
  const tieBreakerCrown = buildCrownFromCandidates(
    {
      id: 'tie_breaker_king',
      title: 'Tie-Breaker King',
      subtitle: 'Most tie-breaker victories',
      description: 'Active member with the most 3+ player victories decided by a tie-breaker.',
    },
    tieBreakerCandidates,
    1,
    '—',
    (holders) =>
      holders.length === 0
        ? 'No tie-breaker victories recorded yet'
        : 'Victories won on official tie-breakers'
  );

  // Crown #5: Record Sovereign
  let qualifiedRecordGamesCount = 0;
  const activeRecordsHeldCount = new Map<string, number>();
  for (const tracker of gameRecords.values()) {
    if (tracker.scoredPlays < RECORD_QUALIFIED_MIN_PLAYS) continue;
    qualifiedRecordGamesCount += 1;
    for (const holderId of tracker.recordHolderIds) {
      if (activePlayerSet.has(holderId)) {
        activeRecordsHeldCount.set(
          holderId,
          (activeRecordsHeldCount.get(holderId) || 0) + 1
        );
      }
    }
  }

  const recordSovereignCandidates: CandidateMetric[] = activePlayerIds.map((pid) => {
    const val = activeRecordsHeldCount.get(pid) ?? 0;
    return {
      playerId: pid,
      value: val,
      exactSortValue: val,
      valueLabel: formatCount(val, 'record'),
    };
  });
  const recordSovereignCrown = buildCrownFromCandidates(
    {
      id: 'record_sovereign',
      title: 'Record Sovereign',
      subtitle: 'Most all-time game high scores',
      description: 'Active member holding or sharing the all-time best score across the most qualified games (≥ 10 scored 3+p plays).',
    },
    recordSovereignCandidates,
    1,
    '—',
    () =>
      qualifiedRecordGamesCount > 0
        ? `Across ${formatCount(qualifiedRecordGamesCount, 'qualified game')}`
        : `Requires games with ≥ ${RECORD_QUALIFIED_MIN_PLAYS} scored 3+p plays`
  );

  const crowns: GroupCrownStatus[] = [
    hotFormCrown,
    ironSurvivorCrown,
    bossHunterCrown,
    tieBreakerCrown,
    recordSovereignCrown,
  ];

  // 7. Build per-player 10-badge progress arrays
  const byPlayer = new Map<string, PlayerBadgeProgress[]>();

  for (const [pid, acc] of accumulators.entries()) {
    // Evaluate Clean Sweep days for this player
    let cleanSweepCount = 0;
    let firstCleanSweepDay: DaySweepTracker | null = null;
    let bestCleanSweepDay: DaySweepTracker | null = null;

    for (const dayTracker of acc.comp3pByDay.values()) {
      if (dayTracker.plays >= CLEAN_SWEEP_MIN_PLAYS && dayTracker.wins === dayTracker.plays) {
        cleanSweepCount += 1;
        if (!firstCleanSweepDay || dayTracker.localDate < firstCleanSweepDay.localDate) {
          firstCleanSweepDay = dayTracker;
        }
        if (
          !bestCleanSweepDay ||
          dayTracker.plays > bestCleanSweepDay.plays ||
          (dayTracker.plays === bestCleanSweepDay.plays &&
            dayTracker.localDate > bestCleanSweepDay.localDate)
        ) {
          bestCleanSweepDay = dayTracker;
        }
      }
    }

    const cleanSweepContext = bestCleanSweepDay
      ? `${formatNumber(bestCleanSweepDay.wins)}/${formatNumber(bestCleanSweepDay.plays)} wins · ${bestCleanSweepDay.localDate}`
      : undefined;

    const cleanSweepMeta: UnlockMetadata = firstCleanSweepDay
      ? {
          unlockedAt: firstCleanSweepDay.localDate,
          unlockedSessionId: firstCleanSweepDay.lastSessionId,
          unlockedGameId: firstCleanSweepDay.lastGameId,
          unlockedGameName: firstCleanSweepDay.lastGameName,
        }
      : {};

    const valueByBadgeId: Record<
      PlayerBadgeId,
      {
        current: number;
        liveStreak?: number;
        meta: UnlockMetadata;
        contextLabel?: string;
      }
    > = {
      hot_streak: {
        current: acc.hotStreakMax,
        liveStreak: acc.hotStreakLive,
        meta: acc.hotStreakMeta,
      },
      survivor_streak: {
        current: acc.survivorMax,
        liveStreak: acc.survivorLive,
        meta: acc.survivorMeta,
      },
      podium_streak: {
        current: acc.podiumMax,
        liveStreak: acc.podiumLive,
        meta: acc.podiumMeta,
      },
      above_par: {
        current: acc.aboveParMax,
        liveStreak: acc.aboveParLive,
        meta: acc.aboveParMeta,
      },
      photo_finish: {
        current: acc.photoFinishCount,
        meta: acc.photoFinishMeta,
      },
      zero_to_hero: {
        current: acc.zeroToHeroCount,
        meta: acc.zeroToHeroMeta,
      },
      clean_sweep: {
        current: cleanSweepCount,
        meta: cleanSweepMeta,
        contextLabel: cleanSweepContext,
      },
      curse_breaker: {
        current: acc.curseBreakerMax,
        meta: acc.curseBreakerMeta,
        contextLabel: acc.curseBreakerContext,
      },
      record_breaker: {
        current: acc.recordBreakerCount,
        meta: acc.recordBreakerMeta,
      },
      coop_streak: {
        current: acc.coopMax,
        liveStreak: acc.coopLive,
        meta: acc.coopMeta,
      },
    };

    const badges: PlayerBadgeProgress[] = BADGE_DEFINITIONS.map((def) => {
      const data = valueByBadgeId[def.id];
      const tier = computeTier(data.current, def.thresholds);
      const unlocked = tier > 0;
      const nextTarget = computeNextTarget(data.current, def.thresholds);

      const badge: PlayerBadgeProgress = {
        id: def.id,
        group: def.group,
        title: def.title,
        description: def.description,
        unlocked,
        tiered: def.tiered,
        tier,
        thresholds: [...def.thresholds],
        current: data.current,
        nextTarget,
      };

      if (def.tracksLiveStreak) {
        badge.liveStreak = data.liveStreak ?? 0;
      }
      if (unlocked) {
        if (data.meta.unlockedAt) badge.unlockedAt = data.meta.unlockedAt;
        if (data.meta.unlockedSessionId) badge.unlockedSessionId = data.meta.unlockedSessionId;
        if (data.meta.unlockedGameId) badge.unlockedGameId = data.meta.unlockedGameId;
        if (data.meta.unlockedGameName) badge.unlockedGameName = data.meta.unlockedGameName;
      }
      if (data.contextLabel) {
        badge.contextLabel = data.contextLabel;
      }
      return badge;
    });

    byPlayer.set(pid, badges);
  }

  // 8. Map crowns by player for O(1) lookup on player profiles
  const crownsByPlayer = new Map<string, GroupCrownStatus[]>();
  for (const pid of accumulators.keys()) {
    crownsByPlayer.set(pid, []);
  }
  for (const crown of crowns) {
    for (const holderId of crown.holderIds) {
      const list = crownsByPlayer.get(holderId);
      if (list) {
        list.push(crown);
      } else {
        crownsByPlayer.set(holderId, [crown]);
      }
    }
  }

  return {
    referenceDate,
    activePlayerIds,
    crowns,
    byPlayer,
    crownsByPlayer,
  };
}

/**
 * Compares two achievement snapshots (before vs after saving a session) and detects:
 * - newly unlocked badges or tier upgrades for focused players
 * - group crown takeovers (new holder(s) overtaking or joining the crown)
 */
export function detectAchievementChanges(
  before: AchievementsSnapshot,
  after: AchievementsSnapshot,
  focusPlayerIds?: readonly string[]
): AchievementChanges {
  const focusSet =
    focusPlayerIds !== undefined ? new Set(focusPlayerIds) : null;

  const newlyUnlockedBadges: AchievementBadgeUnlockEvent[] = [];
  const candidatePlayerIds = focusSet
    ? Array.from(focusSet)
    : Array.from(after.byPlayer.keys());

  for (const playerId of candidatePlayerIds) {
    const afterBadges = after.byPlayer.get(playerId);
    if (!afterBadges) continue;
    const beforeBadges = before.byPlayer.get(playerId) ?? [];
    const beforeById = new Map(beforeBadges.map((b) => [b.id, b]));

    for (const afterBadge of afterBadges) {
      const prevTier: BadgeTier = beforeById.get(afterBadge.id)?.tier ?? 0;
      if (afterBadge.tier > prevTier) {
        newlyUnlockedBadges.push({
          eventKey: `badge:${playerId}:${afterBadge.id}:t${afterBadge.tier}`,
          playerId,
          badgeId: afterBadge.id,
          title: afterBadge.title,
          group: afterBadge.group,
          previousTier: prevTier,
          newTier: afterBadge.tier,
          tiered: afterBadge.tiered,
          current: afterBadge.current,
          badge: afterBadge,
        });
      }
    }
  }

  const crownTakeovers: CrownTakeoverEvent[] = [];
  const beforeCrownsById = new Map(before.crowns.map((c) => [c.id, c]));

  for (const afterCrown of after.crowns) {
    if (afterCrown.holderIds.length === 0) continue;
    const beforeCrown = beforeCrownsById.get(afterCrown.id);
    const beforeHolderIds = beforeCrown?.holderIds ?? [];
    const beforeHolderSet = new Set(beforeHolderIds);

    const newHolderIds = afterCrown.holderIds.filter(
      (id) => !beforeHolderSet.has(id)
    );
    if (newHolderIds.length === 0) continue;

    if (focusSet && !newHolderIds.some((id) => focusSet.has(id))) {
      continue;
    }

    const sortedSignature = [...afterCrown.holderIds].sort().join(',');
    crownTakeovers.push({
      eventKey: `crown:${afterCrown.id}:${sortedSignature}`,
      crownId: afterCrown.id,
      title: afterCrown.title,
      previousHolderIds: [...beforeHolderIds],
      newHolderIds,
      holderIds: [...afterCrown.holderIds],
      value: afterCrown.value,
      valueLabel: afterCrown.valueLabel,
      crown: afterCrown,
    });
  }

  return {
    newlyUnlockedBadges,
    crownTakeovers,
  };
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readSeenState(storage?: StorageLike | null): SeenAchievementsState | null {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(SEEN_ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SeenAchievementsState>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.badgeTiers !== 'object' ||
      parsed.badgeTiers === null ||
      typeof parsed.crownHolders !== 'object' ||
      parsed.crownHolders === null
    ) {
      return null;
    }
    return {
      version: 1,
      seededAt: typeof parsed.seededAt === 'string' ? parsed.seededAt : '',
      badgeTiers: { ...parsed.badgeTiers },
      crownHolders: { ...parsed.crownHolders },
    };
  } catch {
    return null;
  }
}

function writeSeenState(
  state: SeenAchievementsState,
  storage?: StorageLike | null
): boolean {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(SEEN_ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function buildSeenStateFromSnapshot(snapshot: AchievementsSnapshot): SeenAchievementsState {
  const badgeTiers: Record<string, number> = {};
  for (const [playerId, badges] of snapshot.byPlayer.entries()) {
    for (const badge of badges) {
      if (badge.tier > 0) {
        badgeTiers[`${playerId}:${badge.id}`] = badge.tier;
      }
    }
  }

  const crownHolders: Record<string, string> = {};
  for (const crown of snapshot.crowns) {
    if (crown.holderIds.length > 0) {
      crownHolders[crown.id] = [...crown.holderIds].sort().join(',');
    }
  }

  return {
    version: 1,
    seededAt: snapshot.referenceDate ?? '',
    badgeTiers,
    crownHolders,
  };
}

/**
 * Silently seeds `localStorage` (`bgvault_seen_achievements_v1`) with all existing
 * historical badges and crowns on first app open so historical achievements never spam notifications.
 * Returns `true` if newly seeded, `false` if already seeded or storage unavailable.
 */
export function seedSeenAchievementsIfNeeded(
  snapshot: AchievementsSnapshot,
  storage?: StorageLike | null
): boolean {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return false;
  const existing = readSeenState(target);
  if (existing) return false;
  const initial = buildSeenStateFromSnapshot(snapshot);
  return writeSeenState(initial, target);
}

/**
 * Filters out badge unlocks and crown takeovers that have already been recorded as seen.
 * Safe when `localStorage` is unavailable (returns input events unchanged).
 */
export function filterUnseenAchievementEvents(
  changes: AchievementChanges,
  storage?: StorageLike | null
): AchievementChanges {
  const seen = readSeenState(storage);
  if (!seen) {
    return {
      newlyUnlockedBadges: [...changes.newlyUnlockedBadges],
      crownTakeovers: [...changes.crownTakeovers],
    };
  }

  const newlyUnlockedBadges = changes.newlyUnlockedBadges.filter((event) => {
    const key = `${event.playerId}:${event.badgeId}`;
    const seenTier = seen.badgeTiers[key] ?? 0;
    return event.newTier > seenTier;
  });

  const crownTakeovers = changes.crownTakeovers.filter((event) => {
    const sig = [...event.holderIds].sort().join(',');
    return seen.crownHolders[event.crownId] !== sig;
  });

  return {
    newlyUnlockedBadges,
    crownTakeovers,
  };
}

/**
 * Marks a set of achievement change events as seen in `localStorage` (`bgvault_seen_achievements_v1`).
 * Safe no-op when `localStorage` is unavailable.
 */
export function markAchievementEventsSeen(
  changes: AchievementChanges,
  storage?: StorageLike | null
): boolean {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return false;

  const state: SeenAchievementsState = readSeenState(target) ?? {
    version: 1,
    seededAt: '',
    badgeTiers: {},
    crownHolders: {},
  };

  for (const event of changes.newlyUnlockedBadges) {
    const key = `${event.playerId}:${event.badgeId}`;
    const prev = state.badgeTiers[key] ?? 0;
    if (event.newTier > prev) {
      state.badgeTiers[key] = event.newTier;
    }
  }

  for (const event of changes.crownTakeovers) {
    if (event.holderIds.length > 0) {
      state.crownHolders[event.crownId] = [...event.holderIds].sort().join(',');
    }
  }

  return writeSeenState(state, target);
}
