import type { BoardGame, PlaySession, Player } from '../types';
import {
  computeAchievementsSnapshot,
  type AchievementsSnapshot,
} from './achievements';

type GamesMap = WeakMap<readonly BoardGame[], WeakMap<readonly Player[], AchievementsSnapshot>>;

// Nested WeakMap cache keyed by exact array object references (auto-GC'd, safe across main Vault & Spectator RAM)
const snapshotRefCache = new WeakMap<readonly PlaySession[], GamesMap>();

/**
 * Memoized wrapper around {@link computeAchievementsSnapshot} keyed by `(sessions, games, players)`
 * object identity so page/tab switches avoid redundant O(N) full-vault scans while immediately
 * invalidating whenever any store or snapshot array changes.
 */
export function getCachedAchievementsSnapshot(
  sessions: readonly PlaySession[],
  games: readonly BoardGame[],
  players: readonly Player[]
): AchievementsSnapshot {
  let byGames = snapshotRefCache.get(sessions);
  if (byGames) {
    const byPlayers = byGames.get(games);
    if (byPlayers) {
      const hit = byPlayers.get(players);
      if (hit) return hit;
    }
  }

  const computed = computeAchievementsSnapshot(sessions, games, players);

  if (!byGames) {
    byGames = new WeakMap();
    snapshotRefCache.set(sessions, byGames);
  }
  let byPlayers = byGames.get(games);
  if (!byPlayers) {
    byPlayers = new WeakMap();
    byGames.set(games, byPlayers);
  }
  byPlayers.set(players, computed);

  return computed;
}
