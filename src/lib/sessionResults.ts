import type { BoardGame, GameScoringMode, PlaySession, PlayerScore } from '../types';
import { getSessionWinners, resolveLowestScoreWins } from './gameScoringPresets';

export { getSessionWinners };

export interface TiedLeaderInfo {
  bestScore: number;
  tiedPlayers: PlayerScore[];
}

export interface SessionResultInput {
  mode: GameScoringMode;
  players: PlayerScore[];
  lowestScoreWins?: boolean;
  winnerIds?: string[];
  coopOutcome?: 'won' | 'lost';
}

export interface NormalizedSessionResult {
  players: PlayerScore[];
  winnerIds: string[];
  winnerId?: string;
  lowestScoreWins?: boolean;
  coopOutcome?: 'won' | 'lost';
  errors: string[];
}

const isFiniteScore = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Detects when 2+ players are tied for the leading score in a complete finite score set.
 * Returns null if scores are incomplete, empty, or there is a single clear leader.
 */
export function getTiedLeadingPlayers(
  players: readonly PlayerScore[],
  lowestScoreWins = false
): TiedLeaderInfo | null {
  if (players.length < 2) return null;
  if (!players.every((player) => isFiniteScore(player.score))) return null;

  let bestScore = players[0].score as number;
  for (let i = 1; i < players.length; i += 1) {
    const score = players[i].score as number;
    if (lowestScoreWins ? score < bestScore : score > bestScore) {
      bestScore = score;
    }
  }

  const tiedPlayers = players.filter((player) => player.score === bestScore);
  if (tiedPlayers.length < 2) return null;
  return { bestScore, tiedPlayers };
}

/** A completed competitive score session with no recorded outcome is pending, not result-less. */
export function isPendingPointsResult(session?: PlaySession | null): boolean {
  if (!session || session.status === 'draft' || session.status === 'in_progress') return false;
  if (session.scoringMode !== 'points') return false;

  const hasAnyScore = (session.players || []).some((player) => isFiniteScore(player.score));
  const hasWinner = Boolean(session.winnerId) || Boolean(session.winnerIds?.length) ||
    (session.players || []).some((player) => Boolean(player.isWinner));
  return !hasAnyScore && !hasWinner;
}

/**
 * Captures one unambiguous result representation for all save paths.
 * Points results are derived only from a complete finite score set; no player is
 * silently crowned while a score sheet is incomplete or intentionally blank.
 */
export function normalizeSessionResult(input: SessionResultInput): NormalizedSessionResult {
  const players = input.players.map((player) => ({
    ...player,
    score: isFiniteScore(player.score) ? player.score : undefined,
  }));
  const ids = new Set(players.map((player) => player.playerId));
  const requestedWinnerIds = [...new Set(input.winnerIds || [])].filter((id) => ids.has(id));

  if (input.mode === 'coop') {
    const coopOutcome = input.coopOutcome || 'lost';
    const won = coopOutcome === 'won';
    const winnerIds = won ? players.map((player) => player.playerId) : [];
    return {
      players: players.map((player) => ({
        ...player,
        score: undefined,
        rank: undefined,
        isWinner: won,
      })),
      winnerIds,
      winnerId: undefined,
      coopOutcome,
      errors: [],
    };
  }

  if (input.mode === 'win_only') {
    return {
      players: players.map((player) => ({
        ...player,
        score: undefined,
        rank: requestedWinnerIds.includes(player.playerId) ? 1 : undefined,
        isWinner: requestedWinnerIds.includes(player.playerId),
        scoreBreakdown: undefined,
      })),
      winnerIds: requestedWinnerIds,
      winnerId: requestedWinnerIds[0],
      errors: requestedWinnerIds.length === 0 ? ['Select at least one winner before saving.'] : [],
    };
  }

  const finiteScores = players.filter((player) => isFiniteScore(player.score));
  const hasAnyScore = finiteScores.length > 0;
  const hasCompleteScores = finiteScores.length === players.length;
  const lowestScoreWins = Boolean(input.lowestScoreWins);

  if (!hasAnyScore) {
    return {
      players: players.map((player) => ({ ...player, rank: undefined, isWinner: false })),
      winnerIds: [],
      winnerId: undefined,
      lowestScoreWins,
      errors: [],
    };
  }

  if (!hasCompleteScores) {
    return {
      players: players.map((player) => ({ ...player, rank: undefined, isWinner: false })),
      winnerIds: [],
      winnerId: undefined,
      lowestScoreWins,
      errors: ['Enter a score for every player or clear all scores before saving.'],
    };
  }

  const tiedInfo = getTiedLeadingPlayers(players, lowestScoreWins);
  const tiedLeaderIds = tiedInfo
    ? tiedInfo.tiedPlayers.map((player) => player.playerId)
    : [];
  const tiedLeaderSet = new Set(tiedLeaderIds);

  // Tie-breaker: honor explicit winnerIds ONLY when >= 2 players share the leading score
  // and requestedWinnerIds is a valid non-empty proper subset of those tied leaders.
  const hasValidTieBreaker =
    tiedLeaderIds.length >= 2 &&
    requestedWinnerIds.length > 0 &&
    requestedWinnerIds.length < tiedLeaderIds.length &&
    requestedWinnerIds.every((id) => tiedLeaderSet.has(id));

  const tieWinnerSet = hasValidTieBreaker ? new Set(requestedWinnerIds) : null;

  const sorted = [...players].sort((a, b) => {
    const scoreA = a.score as number;
    const scoreB = b.score as number;
    if (scoreA !== scoreB) return lowestScoreWins ? scoreA - scoreB : scoreB - scoreA;
    if (tieWinnerSet && tiedInfo && scoreA === tiedInfo.bestScore) {
      const winA = tieWinnerSet.has(a.playerId);
      const winB = tieWinnerSet.has(b.playerId);
      if (winA !== winB) return winA ? -1 : 1;
    }
    return a.playerId.localeCompare(b.playerId);
  });

  const bestScore = sorted[0].score as number;
  const winnerIds = hasValidTieBreaker
    ? sorted.filter((player) => tieWinnerSet!.has(player.playerId)).map((player) => player.playerId)
    : sorted.filter((player) => player.score === bestScore).map((player) => player.playerId);
  const winnerSet = new Set(winnerIds);

  const ranksByPlayerId = new Map<string, number>();
  let rank = 1;
  sorted.forEach((player, index) => {
    if (index > 0) {
      const prev = sorted[index - 1];
      const scoreChanged = player.score !== prev.score;
      const tieBreakSplit =
        hasValidTieBreaker &&
        player.score === bestScore &&
        prev.score === bestScore &&
        winnerSet.has(prev.playerId) !== winnerSet.has(player.playerId);
      if (scoreChanged || tieBreakSplit) {
        rank = index + 1;
      }
    }
    ranksByPlayerId.set(player.playerId, rank);
  });

  return {
    players: players.map((player) => ({
      ...player,
      rank: ranksByPlayerId.get(player.playerId),
      isWinner: winnerSet.has(player.playerId),
    })),
    winnerIds,
    winnerId: winnerIds[0],
    lowestScoreWins,
    errors: [],
  };
}

/** Session snapshots win direction; legacy records fall back to current game rules. */
export function resolveSessionLowestScoreWins(session?: PlaySession | null, game?: BoardGame | null): boolean {
  if (typeof session?.lowestScoreWins === 'boolean') return session.lowestScoreWins;
  return resolveLowestScoreWins(game);
}

/** Resolve team score for co-op sessions, falling back cleanly for legacy copied-score records. */
export function resolveSessionTeamScore(session?: PlaySession | null): number | undefined {
  if (!session) return undefined;
  const legacyCoopScore = (session as PlaySession & { coopScore?: unknown }).coopScore;
  const explicit = typeof session.teamScore === 'number' && Number.isFinite(session.teamScore)
    ? session.teamScore
    : typeof legacyCoopScore === 'number' && Number.isFinite(legacyCoopScore)
    ? legacyCoopScore
    : undefined;
  if (explicit !== undefined) return explicit;

  const finiteScores = (session.players || [])
    .map((player) => player.score)
    .filter((score): score is number => typeof score === 'number' && Number.isFinite(score));
  if (finiteScores.length === 0) return undefined;
  const first = finiteScores[0];
  return finiteScores.every((score) => score === first) ? first : undefined;
}
