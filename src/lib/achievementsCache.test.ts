import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, Player, PlaySession } from '../types';
import { getCachedAchievementsSnapshot } from './achievementsCache';

function makeGame(id: string, name: string): BoardGame {
  return {
    id,
    name,
    thumbnail: '',
    image: '',
    description: '',
    minPlayers: 2,
    maxPlayers: 4,
    playingTime: 60,
    yearPublished: 2024,
    status: 'own',
    addedDate: '2026-01-01',
  };
}

function makePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    color: '#E5734F',
    createdAt: '2026-01-01',
  };
}

function makeSession(
  id: string,
  game: BoardGame,
  players: Array<{ id: string; name: string; score: number; isWinner: boolean }>
): PlaySession {
  const winnerIds = players.filter((p) => p.isWinner).map((p) => p.id);
  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: game.thumbnail,
    datePlayed: '2026-06-01',
    durationMinutes: 60,
    scoringMode: 'points',
    players: players.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      score: p.score,
      isWinner: p.isWinner,
    })),
    winnerIds,
    winnerId: winnerIds[0],
    firstPlayerMethod: 'manual',
    createdAt: '2026-06-01T20:00:00+07:00',
  };
}

test('getCachedAchievementsSnapshot returns identical snapshot ref for identical array refs and invalidates on change', () => {
  const game = makeGame('g1', 'Dune');
  const games1 = [game];
  const players1 = [makePlayer('p1', 'Heo'), makePlayer('p2', 'Hằng'), makePlayer('p3', 'Lộc')];
  const sessions1 = [
    makeSession('s1', game, [
      { id: 'p1', name: 'Heo', score: 12, isWinner: true },
      { id: 'p2', name: 'Hằng', score: 10, isWinner: false },
      { id: 'p3', name: 'Lộc', score: 8, isWinner: false },
    ]),
  ];

  // 1. Same references -> exact cached object identity
  const first = getCachedAchievementsSnapshot(sessions1, games1, players1);
  const second = getCachedAchievementsSnapshot(sessions1, games1, players1);
  assert.equal(first, second);

  // 2. Changing sessions array ref recomputes cleanly
  const sessions2 = [...sessions1];
  const afterSessionChange = getCachedAchievementsSnapshot(sessions2, games1, players1);
  assert.notEqual(afterSessionChange, first);
  assert.equal(
    getCachedAchievementsSnapshot(sessions2, games1, players1),
    afterSessionChange
  );

  // 3. Changing games or players array ref recomputes cleanly
  const games2 = [...games1];
  const afterGamesChange = getCachedAchievementsSnapshot(sessions1, games2, players1);
  assert.notEqual(afterGamesChange, first);

  const players2 = [...players1];
  const afterPlayersChange = getCachedAchievementsSnapshot(sessions1, games1, players2);
  assert.notEqual(afterPlayersChange, first);

  // 4. Separate datasets (e.g. Vault vs Spectator RAM snapshot) stay cached independently
  assert.equal(getCachedAchievementsSnapshot(sessions1, games1, players1), first);
});
