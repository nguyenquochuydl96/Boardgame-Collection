import { BoardGame, PlaySession, Player, PlayerScore } from '../types';
import {
  getSessionWinners,
  isCompletedResultSession,
  isCoopSession,
  isWinOnlySession,
  toLocalCalendarDate,
} from './utils';
import { resolveSessionLowestScoreWins } from './sessionResults';

export type LeaderboardWindow = 'all' | 'year' | 'recent20';

export type HeadToHeadOutcome = 'win' | 'loss' | 'tie';

export interface TableAdjustedRatingEntry {
  playerId: string;
  playerName: string;
  plays: number;
  wins: number;
  actualWinShares: number;
  expectedWins: number;
  rating: number;
  avgTableSize: number;
  minPlaysRequired: number;
  isQualified: boolean;
}

export interface HeadToHeadFormItem {
  outcome: HeadToHeadOutcome;
  sessionId: string;
  gameName: string;
  datePlayed: string;
}

export interface HeadToHeadPairRecord {
  playerId: string;
  opponentId: string;
  opponentName: string;
  opponentPlayer?: Player;
  sharedPlays: number;
  wins: number;
  losses: number;
  ties: number;
  /** (wins + 0.5 * ties) / sharedPlays, in [0, 1] */
  scoreRate: number;
  /** Rounded percentage (0..100) of scoreRate */
  winRate: number;
  /** wins - losses */
  differential: number;
  /** |wins - losses| */
  absDifferential: number;
  /** Up to the 5 most recent head-to-head results ordered oldest -> newest */
  recentForm: HeadToHeadFormItem[];
}

export interface PlayerRivalrySpotlight {
  nemesis: HeadToHeadPairRecord | null;
  favoriteRival: HeadToHeadPairRecord | null;
  closestRivalry: (HeadToHeadPairRecord & { usedFallbackThreshold: boolean }) | null;
  minSharedPlays: number;
}

export interface PlayerPerGameStat {
  gameId: string;
  gameName: string;
  thumbnail?: string;
  plays: number;
  wins: number;
  winRate: number;
}

export type ResolvedGameSpotlight = PlayerPerGameStat & { isPinned: boolean };

export interface PlayerGameSpotlightsResult {
  signatureGame: ResolvedGameSpotlight | null;
  nemesisGame: ResolvedGameSpotlight | null;
  targetMinPlays: number;
  signatureMinPlays: number;
  signatureUsedAverage: boolean;
  nemesisMinPlays: number;
  nemesisUsedAverage: boolean;
}

export const TABLE_RATING_MIN_PLAYS: Record<LeaderboardWindow, number> = {
  all: 5,
  year: 5,
  recent20: 3,
};

export const GROUP_LEADERBOARD_MIN_PLAY_RATIO = 0.05;
export const GROUP_LEADERBOARD_MIN_PLAYS_FLOOR = 5;

/**
 * Dynamic group-wide leaderboard qualification threshold: 5% of total group
 * competitive plays in the active window, with a minimum floor (default: 5).
 */
export function getGroupLeaderboardMinPlays(
  totalCompetitivePlays: number,
  floor = GROUP_LEADERBOARD_MIN_PLAYS_FLOOR
): number {
  if (!Number.isFinite(totalCompetitivePlays) || totalCompetitivePlays <= 0) {
    return floor;
  }
  return Math.max(floor, Math.round(totalCompetitivePlays * GROUP_LEADERBOARD_MIN_PLAY_RATIO));
}

export const RIVALRY_MIN_SHARED_PLAYS = 5;
export const RIVALRY_MAX_SHARED_PLAYS = 80;
export const CLOSEST_RIVALRY_PREFERRED_PLAYS = 10;
export const RECENT_WINDOW_LIMIT = 20;
export const GAME_SPOTLIGHT_MIN_PLAYS = 5;
export const NEMESIS_GAME_MAX_WIN_RATE = 40;

/**
 * Dynamic shared-play floor for Rivalry Spotlight: scales with 10% of the player's
 * competitive plays, clamped to [5, 80] so veterans ignore brief guest series.
 */
export function getRivalryMinSharedPlays(playerCompetitivePlays: number): number {
  if (!Number.isFinite(playerCompetitivePlays) || playerCompetitivePlays <= 0) {
    return RIVALRY_MIN_SHARED_PLAYS;
  }
  return Math.max(
    RIVALRY_MIN_SHARED_PLAYS,
    Math.min(RIVALRY_MAX_SHARED_PLAYS, Math.round(playerCompetitivePlays * 0.1))
  );
}

/**
 * Dynamic per-game play threshold for Signature & Nemesis Game cards:
 * scales with the player's personal average plays per competitive game, floored at 5.
 */
export function getGameSpotlightMinPlays(
  playerCompetitivePlays: number,
  uniqueCompetitiveGamesPlayed: number
): number {
  if (
    !Number.isFinite(playerCompetitivePlays) ||
    !Number.isFinite(uniqueCompetitiveGamesPlayed) ||
    playerCompetitivePlays <= 0 ||
    uniqueCompetitiveGamesPlayed <= 0
  ) {
    return GAME_SPOTLIGHT_MIN_PLAYS;
  }
  return Math.max(
    GAME_SPOTLIGHT_MIN_PLAYS,
    Math.round(playerCompetitivePlays / uniqueCompetitiveGamesPlayed)
  );
}

/**
 * Resolves a player's Signature Game and Nemesis Game using their personal average plays threshold
 * (falling back to the floor of 5 plays if no games qualify), honoring manual pins and preventing
 * the same single auto-selected game from filling both cards.
 */
export function resolvePlayerGameSpotlights({
  perGameStats,
  playerCompetitivePlays,
  uniqueCompetitiveGamesPlayed,
  pinnedSignatureGameId,
  pinnedNemesisGameId,
  gamesById,
}: {
  perGameStats: readonly PlayerPerGameStat[];
  playerCompetitivePlays: number;
  uniqueCompetitiveGamesPlayed: number;
  pinnedSignatureGameId?: string;
  pinnedNemesisGameId?: string;
  gamesById?: ReadonlyMap<string, BoardGame>;
}): PlayerGameSpotlightsResult {
  const targetMinPlays = getGameSpotlightMinPlays(
    playerCompetitivePlays,
    uniqueCompetitiveGamesPlayed
  );
  const usesPersonalAverage = targetMinPlays > GAME_SPOTLIGHT_MIN_PLAYS;

  const resolvePinned = (pinnedId?: string): ResolvedGameSpotlight | null => {
    if (!pinnedId) return null;
    const stat = perGameStats.find((g) => g.gameId === pinnedId);
    if (stat) return { ...stat, isPinned: true };
    const storeGame = gamesById?.get(pinnedId);
    if (storeGame) {
      return {
        gameId: storeGame.id,
        gameName: storeGame.name,
        thumbnail: storeGame.thumbnail,
        plays: 0,
        wins: 0,
        winRate: 0,
        isPinned: true,
      };
    }
    return null;
  };

  let signatureGame = resolvePinned(pinnedSignatureGameId);
  let signatureMinPlays = targetMinPlays;
  let signatureUsedAverage = usesPersonalAverage;

  if (!signatureGame) {
    const avgEligible = perGameStats.filter((g) => g.plays >= targetMinPlays);
    const hasAvgPool = avgEligible.length > 0;
    const sigPool = hasAvgPool
      ? avgEligible
      : perGameStats.filter((g) => g.plays >= GAME_SPOTLIGHT_MIN_PLAYS);
    signatureMinPlays = hasAvgPool ? targetMinPlays : GAME_SPOTLIGHT_MIN_PLAYS;
    signatureUsedAverage = hasAvgPool && usesPersonalAverage;

    const sortedSig = [...sigPool].sort((a, b) => {
      const rateA = a.plays > 0 ? a.wins / a.plays : 0;
      const rateB = b.plays > 0 ? b.wins / b.plays : 0;
      if (Math.abs(rateB - rateA) > 1e-9) return rateB - rateA;
      if (b.plays !== a.plays) return b.plays - a.plays;
      const nameCmp = a.gameName.localeCompare(b.gameName, 'vi', { sensitivity: 'base' });
      if (nameCmp !== 0) return nameCmp;
      return a.gameId.localeCompare(b.gameId);
    });
    if (sortedSig[0]) {
      signatureGame = { ...sortedSig[0], isPinned: false };
    }
  }

  let nemesisGame = resolvePinned(pinnedNemesisGameId);
  let nemesisMinPlays = targetMinPlays;
  let nemesisUsedAverage = usesPersonalAverage;

  if (!nemesisGame) {
    // Prevent a player's lone qualifying game from filling both Signature and Nemesis automatically.
    const excludeGameId = signatureGame && !signatureGame.isPinned ? signatureGame.gameId : null;
    const avgEligible = perGameStats.filter(
      (g) =>
        g.plays >= targetMinPlays &&
        g.winRate <= NEMESIS_GAME_MAX_WIN_RATE &&
        g.gameId !== excludeGameId
    );
    const hasAvgPool = avgEligible.length > 0;
    const nemPool = hasAvgPool
      ? avgEligible
      : perGameStats.filter(
          (g) =>
            g.plays >= GAME_SPOTLIGHT_MIN_PLAYS &&
            g.winRate <= NEMESIS_GAME_MAX_WIN_RATE &&
            g.gameId !== excludeGameId
        );
    nemesisMinPlays = hasAvgPool ? targetMinPlays : GAME_SPOTLIGHT_MIN_PLAYS;
    nemesisUsedAverage = hasAvgPool && usesPersonalAverage;

    const sortedNem = [...nemPool].sort((a, b) => {
      const rateA = a.plays > 0 ? a.wins / a.plays : 0;
      const rateB = b.plays > 0 ? b.wins / b.plays : 0;
      if (Math.abs(rateA - rateB) > 1e-9) return rateA - rateB;
      if (b.plays !== a.plays) return b.plays - a.plays;
      const nameCmp = a.gameName.localeCompare(b.gameName, 'vi', { sensitivity: 'base' });
      if (nameCmp !== 0) return nameCmp;
      return a.gameId.localeCompare(b.gameId);
    });
    if (sortedNem[0]) {
      nemesisGame = { ...sortedNem[0], isPinned: false };
    }
  }

  return {
    signatureGame,
    nemesisGame,
    targetMinPlays,
    signatureMinPlays,
    signatureUsedAverage,
    nemesisMinPlays,
    nemesisUsedAverage,
  };
}

/**
 * Unified leaderboard qualification threshold for any time window (`all` | `year` | `recent20`):
 * - `all` & `year`: `Math.max(5, Math.round(totalSessionsInWindow * 0.05))`
 * - `recent20`: fixed minimum of `3` plays
 */
export function getWindowLeaderboardMinPlays(
  window: LeaderboardWindow,
  totalSessionsInWindow?: number
): number {
  const floor = TABLE_RATING_MIN_PLAYS[window];
  if (window === 'recent20') {
    return floor;
  }
  if (typeof totalSessionsInWindow === 'number') {
    return getGroupLeaderboardMinPlays(totalSessionsInWindow, floor);
  }
  return floor;
}

/**
 * Returns the minimum competitive plays required for official Table-Adjusted Rating ranking.
 * In `all` and `year` windows, scales at 5% of total group competitive plays (floor 5).
 * In `recent20`, keeps the 3-play minimum for the 20-game window.
 */
export function getTableRatingMinPlays(
  window: LeaderboardWindow,
  totalCompetitivePlays?: number
): number {
  return getWindowLeaderboardMinPlays(window, totalCompetitivePlays);
}

/**
 * Formats a Table-Adjusted Rating ratio as e.g. "1.32x".
 */
export function formatTableRating(rating: number): string {
  if (!Number.isFinite(rating) || rating < 0) return '0.00x';
  return `${rating.toFixed(2)}x`;
}

/**
 * Returns distinct valid PlayerScore entries for a session (guards against duplicate playerIds).
 */
function getUniqueSessionPlayers(session: PlaySession): PlayerScore[] {
  const raw = Array.isArray(session.players) ? session.players : [];
  if (raw.length === 0) return [];
  const seen = new Set<string>();
  const unique: PlayerScore[] = [];
  for (const entry of raw) {
    if (!entry?.playerId || seen.has(entry.playerId)) continue;
    seen.add(entry.playerId);
    unique.push(entry);
  }
  return unique;
}

/**
 * Returns true if the session is a completed competitive match with at least 2 distinct players.
 * Excludes drafts, in-progress sessions, pending blank-score sessions, co-op sessions, and solo plays.
 */
export function isEligibleCompetitiveSession(
  session?: PlaySession | null,
  gamesById?: ReadonlyMap<string, BoardGame>
): session is PlaySession {
  if (!session || !isCompletedResultSession(session)) return false;
  const game = gamesById?.get(session.gameId);
  if (isCoopSession(session, game)) return false;
  return getUniqueSessionPlayers(session).length >= 2;
}

function parseTimestampMs(value?: string): number {
  if (!value) return Number.NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * Chronological comparator using local calendar date (toLocalCalendarDate), then createdAt, then id.
 * Returns negative when `a` is older than `b`.
 */
export function compareSessionsChronologicallyAsc(a: PlaySession, b: PlaySession): number {
  const dateA = toLocalCalendarDate(a.datePlayed || a.createdAt);
  const dateB = toLocalCalendarDate(b.datePlayed || b.createdAt);
  if (dateA !== dateB) return dateA.localeCompare(dateB);

  const timeA = parseTimestampMs(a.createdAt);
  const timeB = parseTimestampMs(b.createdAt);
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeA - timeB;
  }

  const createdA = a.createdAt || '';
  const createdB = b.createdAt || '';
  if (createdA !== createdB) return createdA.localeCompare(createdB);

  return (a.id || '').localeCompare(b.id || '');
}

/**
 * Reverse chronological comparator (newest first) using local calendar date, then createdAt, then id.
 */
export function compareSessionsChronologicallyDesc(a: PlaySession, b: PlaySession): number {
  return compareSessionsChronologicallyAsc(b, a);
}

/**
 * Filters a list of sessions by leaderboard time window:
 * - 'all': returns all input sessions.
 * - 'year': returns sessions whose local calendar year (toLocalCalendarDate) matches referenceDate's local year.
 * - 'recent20': returns the 20 most recent sessions ordered by toLocalCalendarDate desc, then createdAt desc.
 */
export function filterSessionsByWindow(
  sessions: readonly PlaySession[],
  window: LeaderboardWindow,
  referenceDate: Date = new Date()
): PlaySession[] {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];

  if (window === 'all') {
    return [...sessions];
  }

  if (window === 'year') {
    const targetYear = String(referenceDate.getFullYear());
    return sessions.filter((session) => {
      const localDate = toLocalCalendarDate(session.datePlayed || session.createdAt);
      return localDate.length >= 4 && localDate.slice(0, 4) === targetYear;
    });
  }

  return [...sessions]
    .sort(compareSessionsChronologicallyDesc)
    .slice(0, RECENT_WINDOW_LIMIT);
}

/**
 * Filters to completed competitive sessions (N >= 2 players, non-co-op, non-draft, non-in-progress, non-pending)
 * and applies the requested LeaderboardWindow ('all' | 'year' | 'recent20').
 */
export function filterCompetitiveSessionsByWindow(
  sessions: readonly PlaySession[],
  window: LeaderboardWindow,
  gamesById?: ReadonlyMap<string, BoardGame>,
  referenceDate: Date = new Date()
): PlaySession[] {
  const eligible = (sessions || []).filter((session) =>
    isEligibleCompetitiveSession(session, gamesById)
  );
  return filterSessionsByWindow(eligible, window, referenceDate);
}

/**
 * Computes Table-Adjusted Rating for every player present in the filtered competitive sessions.
 *
 * Math & conservation guarantee:
 * - For each completed competitive table with N >= 2 players and K >= 1 winners:
 *   - Every seated player accrues `expectedWins += 1 / N` (table sum = 1.0).
 *   - Every winning player accrues `actualWinShares += 1 / K` (table sum = 1.0).
 * - `rating = actualWinShares / expectedWins` (1.00x = expected average for table size).
 * - Qualified players (`plays >= minPlaysRequired`) always sort ahead of unqualified players.
 */
export function calculateTableAdjustedRatings(
  sessions: readonly PlaySession[],
  options?: {
    window?: LeaderboardWindow;
    gamesById?: ReadonlyMap<string, BoardGame>;
    playersById?: ReadonlyMap<string, Player>;
    referenceDate?: Date;
  }
): {
  entries: TableAdjustedRatingEntry[];
  byPlayerId: Map<string, TableAdjustedRatingEntry>;
  countedSessionsCount: number;
  minPlaysRequired: number;
} {
  const window: LeaderboardWindow = options?.window ?? 'all';
  const gamesById = options?.gamesById;
  const playersById = options?.playersById;

  const windowedSessions = filterCompetitiveSessionsByWindow(
    sessions,
    window,
    gamesById,
    options?.referenceDate
  );

  const accMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      plays: number;
      wins: number;
      actualWinShares: number;
      expectedWins: number;
      totalTableSize: number;
    }
  >();

  let countedSessionsCount = 0;

  for (const session of windowedSessions) {
    const game = gamesById?.get(session.gameId);
    const uniquePlayers = getUniqueSessionPlayers(session);
    const tableSize = uniquePlayers.length;
    if (tableSize < 2) continue;

    const seatIds = new Set(uniquePlayers.map((p) => p.playerId));
    const winners = getSessionWinners(session, game);
    const uniqueWinnerIds = new Set<string>();
    for (const w of winners) {
      if (w?.playerId && seatIds.has(w.playerId)) {
        uniqueWinnerIds.add(w.playerId);
      }
    }

    // Skip anomalous competitive records with zero winners so sum(actualWinShares) === sum(expectedWins) === 1.0 per table
    if (uniqueWinnerIds.size === 0) continue;

    countedSessionsCount += 1;
    const expectedShare = 1 / tableSize;
    const winShare = 1 / uniqueWinnerIds.size;

    for (const p of uniquePlayers) {
      const resolvedName = playersById?.get(p.playerId)?.name || p.playerName || 'Player';
      const cur = accMap.get(p.playerId) || {
        playerId: p.playerId,
        playerName: resolvedName,
        plays: 0,
        wins: 0,
        actualWinShares: 0,
        expectedWins: 0,
        totalTableSize: 0,
      };

      cur.playerName = resolvedName;
      cur.plays += 1;
      cur.expectedWins += expectedShare;
      cur.totalTableSize += tableSize;

      if (uniqueWinnerIds.has(p.playerId)) {
        cur.wins += 1;
        cur.actualWinShares += winShare;
      }

      accMap.set(p.playerId, cur);
    }
  }

  const minPlaysRequired = getTableRatingMinPlays(window, countedSessionsCount);

  const entries: TableAdjustedRatingEntry[] = Array.from(accMap.values()).map((item) => ({
    playerId: item.playerId,
    playerName: item.playerName,
    plays: item.plays,
    wins: item.wins,
    actualWinShares: item.actualWinShares,
    expectedWins: item.expectedWins,
    rating: item.expectedWins > 0 ? item.actualWinShares / item.expectedWins : 0,
    avgTableSize: item.plays > 0 ? item.totalTableSize / item.plays : 0,
    minPlaysRequired,
    isQualified: item.plays >= minPlaysRequired,
  }));

  entries.sort((a, b) => {
    if (a.isQualified !== b.isQualified) return a.isQualified ? -1 : 1;
    if (a.isQualified) {
      if (Math.abs(b.rating - a.rating) > 1e-9) return b.rating - a.rating;
      if (Math.abs(b.actualWinShares - a.actualWinShares) > 1e-9) {
        return b.actualWinShares - a.actualWinShares;
      }
      if (b.plays !== a.plays) return b.plays - a.plays;
    } else {
      if (b.plays !== a.plays) return b.plays - a.plays;
      if (Math.abs(b.rating - a.rating) > 1e-9) return b.rating - a.rating;
    }
    return a.playerName.localeCompare(b.playerName, 'vi', { sensitivity: 'base' });
  });

  const byPlayerId = new Map<string, TableAdjustedRatingEntry>();
  for (const entry of entries) {
    byPlayerId.set(entry.playerId, entry);
  }

  return {
    entries,
    byPlayerId,
    countedSessionsCount,
    minPlaysRequired,
  };
}

/**
 * Determines the head-to-head outcome for `playerAId` against `playerBId` within a single completed
 * competitive session, honoring score direction (`lowestScoreWins`), tie-breakers (`getSessionWinners`),
 * and explicit `rank` values.
 *
 * Returns null if the session is ineligible or either player did not sit at the table.
 */
export function compareHeadToHeadInSession(
  session: PlaySession,
  playerAId: string,
  playerBId: string,
  game?: BoardGame | null
): HeadToHeadOutcome | null {
  if (!playerAId || !playerBId || playerAId === playerBId) return null;
  if (!isCompletedResultSession(session)) return null;
  if (isCoopSession(session, game)) return null;

  const uniquePlayers = getUniqueSessionPlayers(session);
  if (uniquePlayers.length < 2) return null;

  const entryA = uniquePlayers.find((p) => p.playerId === playerAId);
  const entryB = uniquePlayers.find((p) => p.playerId === playerBId);
  if (!entryA || !entryB) return null;

  const winOnly = isWinOnlySession(session, game);
  const hasScoreA = !winOnly && typeof entryA.score === 'number' && Number.isFinite(entryA.score);
  const hasScoreB = !winOnly && typeof entryB.score === 'number' && Number.isFinite(entryB.score);

  const hasRankA = typeof entryA.rank === 'number' && Number.isFinite(entryA.rank) && entryA.rank > 0;
  const hasRankB = typeof entryB.rank === 'number' && Number.isFinite(entryB.rank) && entryB.rank > 0;

  if (hasScoreA && hasScoreB) {
    const lowestScoreWins = resolveSessionLowestScoreWins(session, game);
    if (entryA.score !== entryB.score) {
      const aBetter = lowestScoreWins
        ? (entryA.score as number) < (entryB.score as number)
        : (entryA.score as number) > (entryB.score as number);
      return aBetter ? 'win' : 'loss';
    }

    // Equal scores: respect tie-breaker winnerIds via getSessionWinners first
    const winnerIds = new Set(getSessionWinners(session, game).map((w) => w.playerId));
    const aWon = winnerIds.has(playerAId);
    const bWon = winnerIds.has(playerBId);
    if (aWon !== bWon) {
      return aWon ? 'win' : 'loss';
    }

    // Fallback to explicit rank if tie-breaker differentiated non-winning seats
    if (hasRankA && hasRankB && entryA.rank !== entryB.rank) {
      return (entryA.rank as number) < (entryB.rank as number) ? 'win' : 'loss';
    }

    return 'tie';
  }

  // Win-only or scoreless competitive sessions: winners beat non-winners, then compare ranks
  const winnerIds = new Set(getSessionWinners(session, game).map((w) => w.playerId));
  const aWon = winnerIds.has(playerAId);
  const bWon = winnerIds.has(playerBId);
  if (aWon !== bWon) {
    return aWon ? 'win' : 'loss';
  }
  if (aWon && bWon) {
    return 'tie';
  }

  if (hasRankA && hasRankB && entryA.rank !== entryB.rank) {
    return (entryA.rank as number) < (entryB.rank as number) ? 'win' : 'loss';
  }

  return 'tie';
}

/**
 * Computes head-to-head records for `playerId` against all opponents across completed competitive sessions.
 */
export function getAllHeadToHeadRecords(
  playerId: string,
  sessions: readonly PlaySession[],
  players?: readonly Player[],
  gamesById?: ReadonlyMap<string, BoardGame>
): HeadToHeadPairRecord[] {
  if (!playerId || !Array.isArray(sessions) || sessions.length === 0) return [];

  const playersById = new Map<string, Player>();
  if (players) {
    for (const p of players) {
      if (p?.id) playersById.set(p.id, p);
    }
  }

  // Chronological ascending so recentForm naturally accumulates oldest -> newest
  const eligible = sessions
    .filter((s) => isEligibleCompetitiveSession(s, gamesById))
    .filter((s) => getUniqueSessionPlayers(s).some((p) => p.playerId === playerId))
    .sort(compareSessionsChronologicallyAsc);

  const pairMap = new Map<
    string,
    {
      opponentId: string;
      opponentName: string;
      sharedPlays: number;
      wins: number;
      losses: number;
      ties: number;
      form: HeadToHeadFormItem[];
    }
  >();

  for (const session of eligible) {
    const game = gamesById?.get(session.gameId);
    const uniquePlayers = getUniqueSessionPlayers(session);
    const localDate = toLocalCalendarDate(session.datePlayed || session.createdAt);

    for (const opp of uniquePlayers) {
      if (opp.playerId === playerId) continue;

      const outcome = compareHeadToHeadInSession(session, playerId, opp.playerId, game);
      if (!outcome) continue;

      const resolvedName = playersById.get(opp.playerId)?.name || opp.playerName || 'Player';
      const cur = pairMap.get(opp.playerId) || {
        opponentId: opp.playerId,
        opponentName: resolvedName,
        sharedPlays: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        form: [],
      };

      cur.opponentName = resolvedName;
      cur.sharedPlays += 1;
      if (outcome === 'win') cur.wins += 1;
      else if (outcome === 'loss') cur.losses += 1;
      else cur.ties += 1;

      cur.form.push({
        outcome,
        sessionId: session.id,
        gameName: session.gameName || game?.name || 'Boardgame',
        datePlayed: localDate || session.datePlayed || '',
      });

      pairMap.set(opp.playerId, cur);
    }
  }

  return Array.from(pairMap.values()).map((item) => {
    const scoreRate =
      item.sharedPlays > 0 ? (item.wins + 0.5 * item.ties) / item.sharedPlays : 0;
    const differential = item.wins - item.losses;
    return {
      playerId,
      opponentId: item.opponentId,
      opponentName: item.opponentName,
      opponentPlayer: playersById.get(item.opponentId),
      sharedPlays: item.sharedPlays,
      wins: item.wins,
      losses: item.losses,
      ties: item.ties,
      scoreRate,
      winRate: Math.round(scoreRate * 100),
      differential,
      absDifferential: Math.abs(differential),
      recentForm: item.form.slice(-5),
    };
  });
}

/**
 * Returns the pairwise head-to-head record between two specific players, or null if they have no shared competitive sessions.
 */
export function getHeadToHeadPairRecord(
  playerId: string,
  opponentId: string,
  sessions: readonly PlaySession[],
  players?: readonly Player[],
  gamesById?: ReadonlyMap<string, BoardGame>
): HeadToHeadPairRecord | null {
  if (!playerId || !opponentId || playerId === opponentId) return null;
  const all = getAllHeadToHeadRecords(playerId, sessions, players, gamesById);
  return all.find((r) => r.opponentId === opponentId) ?? null;
}

/**
 * Computes the 3 Rivalry Spotlight cards for a player across all completed competitive sessions
 * using dynamic threshold `minSharedPlays = getRivalryMinSharedPlays(playerCompetitivePlays)`:
 * 1. Nemesis: lowest H2H win rate among opponents with >= minSharedPlays where opponent leads (losses > wins).
 * 2. Favorite Rival: highest H2H win rate among opponents with >= minSharedPlays where player leads (wins > losses).
 * 3. Closest Rivalry: closest H2H win rate to 50% (|scoreRate - 0.5|, then higher sharedPlays) among opponents with >= max(minSharedPlays, 10) shared plays
 *    (falling back to >= minSharedPlays when none reach max(minSharedPlays, 10)),
 *    including the last 5 head-to-head results ordered oldest -> newest.
 */
export function getPlayerRivalrySpotlight(
  playerId: string,
  sessions: readonly PlaySession[],
  players?: readonly Player[],
  gamesById?: ReadonlyMap<string, BoardGame>
): PlayerRivalrySpotlight {
  const playerCompetitivePlays =
    !playerId || !Array.isArray(sessions) || sessions.length === 0
      ? 0
      : sessions.filter(
          (s) =>
            isEligibleCompetitiveSession(s, gamesById) &&
            getUniqueSessionPlayers(s).some((p) => p.playerId === playerId)
        ).length;
  const minSharedPlays = getRivalryMinSharedPlays(playerCompetitivePlays);

  const records = getAllHeadToHeadRecords(playerId, sessions, players, gamesById);
  if (records.length === 0) {
    return { nemesis: null, favoriteRival: null, closestRivalry: null, minSharedPlays };
  }

  const eligiblePool = records.filter((r) => r.sharedPlays >= minSharedPlays);

  // 1. Nemesis: lowest win rate, opponent leads (losses > wins), >= minSharedPlays
  const nemesisCandidates = eligiblePool
    .filter((r) => r.losses > r.wins)
    .sort((a, b) => {
      if (Math.abs(a.scoreRate - b.scoreRate) > 1e-9) return a.scoreRate - b.scoreRate;
      const deficitDiff = (b.losses - b.wins) - (a.losses - a.wins);
      if (deficitDiff !== 0) return deficitDiff;
      if (b.sharedPlays !== a.sharedPlays) return b.sharedPlays - a.sharedPlays;
      return a.opponentName.localeCompare(b.opponentName, 'vi', { sensitivity: 'base' });
    });

  // 2. Favorite Rival: highest win rate, player leads (wins > losses), >= minSharedPlays
  const favoriteCandidates = eligiblePool
    .filter((r) => r.wins > r.losses)
    .sort((a, b) => {
      if (Math.abs(b.scoreRate - a.scoreRate) > 1e-9) return b.scoreRate - a.scoreRate;
      const leadDiff = (b.wins - b.losses) - (a.wins - a.losses);
      if (leadDiff !== 0) return leadDiff;
      if (b.sharedPlays !== a.sharedPlays) return b.sharedPlays - a.sharedPlays;
      return a.opponentName.localeCompare(b.opponentName, 'vi', { sensitivity: 'base' });
    });

  // 3. Closest Rivalry: >= max(minSharedPlays, 10) preferred, fallback to >= minSharedPlays
  const closestPreferredPlays = Math.max(minSharedPlays, CLOSEST_RIVALRY_PREFERRED_PLAYS);
  const preferredPool = records.filter((r) => r.sharedPlays >= closestPreferredPlays);
  const usedFallbackThreshold =
    closestPreferredPlays > minSharedPlays && preferredPool.length === 0;
  const closestPool = usedFallbackThreshold ? eligiblePool : preferredPool;

  const closestCandidates = [...closestPool].sort((a, b) => {
    const distA = Math.abs(a.scoreRate - 0.5);
    const distB = Math.abs(b.scoreRate - 0.5);
    if (Math.abs(distA - distB) > 1e-9) return distA - distB;
    if (b.sharedPlays !== a.sharedPlays) return b.sharedPlays - a.sharedPlays;
    if (a.absDifferential !== b.absDifferential) return a.absDifferential - b.absDifferential;
    const nameCmp = a.opponentName.localeCompare(b.opponentName, 'vi', { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return a.opponentId.localeCompare(b.opponentId);
  });

  const closestMatch = closestCandidates[0]
    ? { ...closestCandidates[0], usedFallbackThreshold }
    : null;

  return {
    nemesis: nemesisCandidates[0] ?? null,
    favoriteRival: favoriteCandidates[0] ?? null,
    closestRivalry: closestMatch,
    minSharedPlays,
  };
}

export const computeRivalrySpotlight = getPlayerRivalrySpotlight;
