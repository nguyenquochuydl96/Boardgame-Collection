import type { BoardGame, GameScoringMode, PlaySession } from '../types';
import { getSessionWinners, isCoopSession, isWinOnlySession } from './gameScoringPresets';
import { isPendingPointsResult, resolveSessionLowestScoreWins } from './sessionResults';

interface ShareResult {
  mode: GameScoringMode;
  resolved: boolean;
  winnerIds: Set<string>;
  coopOutcome?: 'won' | 'lost';
}

/** Used by both the page gate and the card, without building the editorial or history data. */
export function resolveShareResult(session: PlaySession, game?: BoardGame | null): ShareResult {
  const mode = isCoopSession(session, game) ? 'coop' : isWinOnlySession(session, game) ? 'win_only' : 'points';
  const players = session.players || [];
  const pending = { mode, resolved: false, winnerIds: new Set<string>() } as const;
  if (!players.length || session.status === 'draft' || session.status === 'in_progress') return pending;

  if (mode === 'coop') {
    // Older sessions can record a team victory on the player rows alone. Absence
    // of that signal isn't a defeat; only an explicit loss can publish as one.
    const coopOutcome = session.coopOutcome ?? (getSessionWinners(session, game).length ? 'won' : undefined);
    if (!coopOutcome) return pending;
    return { mode, resolved: true, coopOutcome,
      winnerIds: new Set(coopOutcome === 'won' ? players.map((p) => p.playerId) : []) };
  }

  if (mode === 'points' && (isPendingPointsResult(session) || !players.every((p) => Number.isFinite(p.score)))) {
    return pending;
  }
  const winnerIds = new Set<string>(getSessionWinners(session, game).map((p) => p.playerId));
  if (mode === 'points' && !winnerIds.size && !Array.isArray(session.winnerIds)) {
    // Some historical complete sheets have scores but no saved winners.
    const scores = players.map((p) => p.score!);
    const best = resolveSessionLowestScoreWins(session, game) ? Math.min(...scores) : Math.max(...scores);
    for (const p of players) if (p.score === best) winnerIds.add(p.playerId);
  }
  return { mode, winnerIds, resolved: winnerIds.size > 0 };
}

export function isSessionShareable(session?: PlaySession | null, game?: BoardGame | null): boolean {
  return !!session && resolveShareResult(session, game).resolved;
}
