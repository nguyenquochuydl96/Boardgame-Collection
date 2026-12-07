import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGameStats,
  calculatePlayerStreaks,
  calculateLongestWinStreak,
  calculateHIndexProgress,
  getWoodenSpoonPlayerIds,
  isCoopSession,
  toLocalCalendarDate,
  toLocalYearMonth,
  formatMonthYear,
  formatRecordTimeAgo,
} from './utils';
import { extractCalendarDate } from './shareCard';
import { getGameScoringPreset, resolveGameScoringMode } from './gameScoringPresets';
import { BoardGame, PlaySession } from '../types';

test('extractCalendarDate strips ISO time portions and handles plain dates cleanly', () => {
  assert.equal(extractCalendarDate('2026-11-22T13:07:47.708Z'), '2026-11-22');
  assert.equal(extractCalendarDate('2026-04-05'), '2026-04-05');
  assert.equal(extractCalendarDate('  2026-01-09T00:00:00+07:00  '), '2026-01-09');
  assert.equal(extractCalendarDate(''), '');
  assert.equal(extractCalendarDate(undefined), '');
});

test('scoring presets use exact/alias matching and never misclassify Splendor or Skull King', () => {
  const gameNamed = (name: string) => ({ name } as unknown as BoardGame);

  assert.equal(getGameScoringPreset({ name: 'Splendor' }), undefined);
  assert.equal(resolveGameScoringMode(gameNamed('Splendor')), 'points');

  assert.equal(getGameScoringPreset({ name: 'Splendor Duel' })?.scoringMode, 'win_only');
  assert.equal(resolveGameScoringMode(gameNamed('Splendor Duel')), 'win_only');

  assert.equal(getGameScoringPreset({ name: 'Skull King' }), undefined);
  assert.equal(resolveGameScoringMode(gameNamed('Skull King')), 'points');

  assert.equal(getGameScoringPreset({ name: 'Skull' })?.scoringMode, 'win_only');
  assert.equal(resolveGameScoringMode(gameNamed('Skull')), 'win_only');

  assert.equal(getGameScoringPreset({ name: "Sailor's Quest" }), undefined);
  assert.equal(resolveGameScoringMode(gameNamed("Sailor's Quest")), 'points');

  assert.equal(getGameScoringPreset({ name: 'Sail' })?.scoringMode, 'coop');
  assert.equal(resolveGameScoringMode(gameNamed('Mind MGMT')), 'win_only');
  assert.equal(resolveGameScoringMode(gameNamed('Slay the Spire')), 'coop');
});

test('local timezone date helpers prevent UTC midnight rollover and future-date Today labels', () => {
  // 01:00 local time on Jan 1, 2026 (in UTC+7 this is 2025-12-31T18:00:00.000Z)
  const localNewYearEarly = new Date(2026, 0, 1, 1, 0, 0).toISOString();
  assert.equal(toLocalCalendarDate(localNewYearEarly), '2026-01-01');
  assert.equal(extractCalendarDate(localNewYearEarly), '2026-01-01');
  assert.deepEqual(toLocalYearMonth(localNewYearEarly), { year: '2026', month: 1 });
  assert.equal(formatMonthYear(localNewYearEarly), 'January 2026');

  // 23:30 local time on Dec 31, 2026 (in UTC-8 this is 2027-01-01T07:30:00.000Z)
  const localYearEndLate = new Date(2026, 11, 31, 23, 30, 0).toISOString();
  assert.equal(toLocalCalendarDate(localYearEndLate), '2026-12-31');
  assert.equal(extractCalendarDate(localYearEndLate), '2026-12-31');
  assert.deepEqual(toLocalYearMonth(localYearEndLate), { year: '2026', month: 12 });
  assert.equal(formatMonthYear(localYearEndLate), 'December 2026');

  // formatRecordTimeAgo uses local calendar days and never labels future dates as (Today)
  const localDayIso = (offsetDays: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  assert.ok(formatRecordTimeAgo(localDayIso(0)).endsWith('(Today)'));
  assert.ok(formatRecordTimeAgo(localDayIso(-1)).endsWith('(Yesterday)'));
  assert.ok(formatRecordTimeAgo(localDayIso(-3)).endsWith('(3d ago)'));
  assert.ok(formatRecordTimeAgo(localDayIso(1)).endsWith('(Tomorrow)'));
  assert.ok(formatRecordTimeAgo(localDayIso(5)).endsWith('(In 5d)'));
  assert.equal(formatRecordTimeAgo(localDayIso(1)).includes('(Today)'), false);
});

test('calculatePlayerStreaks and calculateLongestWinStreak respect gamesById coop rules for legacy sessions', () => {
  const skyjo = {
    id: 'g-skyjo',
    name: 'Skyjo',
    status: 'own',
    lowestScoreWins: true,
  } as unknown as BoardGame;
  const legacyCoopGame = {
    id: 'g-legacy-coop',
    name: 'Custom Team Game',
    status: 'own',
    scoringMode: 'coop',
  } as unknown as BoardGame;
  const gamesById = new Map<string, BoardGame>([
    [skyjo.id, skyjo],
    [legacyCoopGame.id, legacyCoopGame],
  ]);

  const sessions: PlaySession[] = [
    {
      id: 's-1',
      gameId: 'g-skyjo',
      gameName: 'Skyjo',
      gameThumbnail: '',
      datePlayed: '2026-10-01',
      createdAt: '2026-10-01T10:00:00Z',
      firstPlayerMethod: 'manual',
      lowestScoreWins: true,
      winnerIds: ['p-hang'],
      players: [
        { playerId: 'p-hang', playerName: 'Hằng', score: 8, isWinner: true, rank: 1 },
        { playerId: 'p-heo', playerName: 'Heo', score: 25, isWinner: false, rank: 2 },
      ],
    },
    {
      id: 's-legacy-coop-loss',
      gameId: 'g-legacy-coop',
      gameName: 'Custom Team Game',
      gameThumbnail: '',
      datePlayed: '2026-10-01T20:00:00Z',
      createdAt: '2026-10-01T20:00:00Z',
      firstPlayerMethod: 'manual',
      // Legacy co-op loss without session.scoringMode: relies on gamesById to classify as co-op.
      players: [
        { playerId: 'p-hang', playerName: 'Hằng', isWinner: false },
        { playerId: 'p-heo', playerName: 'Heo', isWinner: false },
      ],
    },
    {
      id: 's-2',
      gameId: 'g-skyjo',
      gameName: 'Skyjo',
      gameThumbnail: '',
      datePlayed: '2026-10-02',
      createdAt: '2026-10-02T10:00:00Z',
      firstPlayerMethod: 'manual',
      lowestScoreWins: true,
      winnerIds: ['p-hang'],
      players: [
        { playerId: 'p-hang', playerName: 'Hằng', score: 5, isWinner: true, rank: 1 },
        { playerId: 'p-heo', playerName: 'Heo', score: 19, isWinner: false, rank: 2 },
      ],
    },
  ];

  // With gamesById, the legacy co-op loss is excluded so Hằng's competitive 2-win streak stays intact.
  const hangCompetitive = calculatePlayerStreaks('p-hang', sessions, 'competitive', gamesById);
  const heoCompetitive = calculatePlayerStreaks('p-heo', sessions, 'competitive', gamesById);
  assert.equal(hangCompetitive.longestWinStreak.count, 2);
  assert.equal(hangCompetitive.currentStreak.type, 'win');
  assert.equal(heoCompetitive.longestLossStreak.count, 2);
  assert.equal(calculateLongestWinStreak('p-hang', sessions, 'competitive', gamesById), 2);
});

test('isCoopSession does not misclassify 2-player ties or scored competitive ties as co-op', () => {
  const twoPlayerScoredTie: PlaySession = {
    id: 's-2p-tie',
    gameId: 'g-azul',
    gameName: 'Azul',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 64, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 64, isWinner: true, rank: 1 },
    ],
  };
  assert.equal(isCoopSession(twoPlayerScoredTie), false);

  const twoPlayerScorelessTie: PlaySession = {
    id: 's-2p-scoreless-tie',
    gameId: 'g-unknown',
    gameName: 'Unknown Duel Game',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', isWinner: true },
    ],
  };
  assert.equal(isCoopSession(twoPlayerScorelessTie), false);

  const threePlayerScoredTie: PlaySession = {
    id: 's-3p-scored-tie',
    gameId: 'g-splendor',
    gameName: 'Splendor',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 15, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 15, isWinner: true },
      { playerId: 'p3', playerName: 'Minh', score: 15, isWinner: true },
    ],
  };
  assert.equal(isCoopSession(threePlayerScoredTie), false);

  const explicitCoop: PlaySession = {
    id: 's-explicit-coop',
    gameId: 'g-custom',
    gameName: 'Custom Game',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    scoringMode: 'coop',
    players: [
      { playerId: 'p1', playerName: 'Heo', isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', isWinner: true },
    ],
  };
  assert.equal(isCoopSession(explicitCoop), true);
});

test('calculateGameStats and calculatePlayerStreaks exclude drafts, in_progress, and pending points sessions', () => {
  const sessions: PlaySession[] = [
    {
      id: 's-completed',
      gameId: 'g1',
      gameName: 'Wingspan',
      gameThumbnail: '',
      datePlayed: '2026-11-01',
      createdAt: '2026-11-01T10:00:00Z',
      durationMinutes: 60,
      firstPlayerMethod: 'manual',
      status: 'completed',
      players: [
        { playerId: 'p1', playerName: 'Heo', score: 88, isWinner: true, rank: 1 },
        { playerId: 'p2', playerName: 'Hằng', score: 72, isWinner: false, rank: 2 },
      ],
    },
    {
      id: 's-draft',
      gameId: 'g1',
      gameName: 'Wingspan',
      gameThumbnail: '',
      datePlayed: '2026-11-02',
      createdAt: '2026-11-02T10:00:00Z',
      durationMinutes: 45,
      firstPlayerMethod: 'manual',
      status: 'draft',
      players: [
        { playerId: 'p1', playerName: 'Heo', score: 10, isWinner: false, rank: 2 },
        { playerId: 'p2', playerName: 'Hằng', score: 99, isWinner: true, rank: 1 },
      ],
    },
    {
      id: 's-in-progress',
      gameId: 'g1',
      gameName: 'Wingspan',
      gameThumbnail: '',
      datePlayed: '2026-11-03',
      createdAt: '2026-11-03T10:00:00Z',
      firstPlayerMethod: 'manual',
      status: 'in_progress',
      players: [
        { playerId: 'p1', playerName: 'Heo', isWinner: false },
        { playerId: 'p2', playerName: 'Hằng', isWinner: false },
      ],
    },
    {
      id: 's-pending-points',
      gameId: 'g1',
      gameName: 'Wingspan',
      gameThumbnail: '',
      datePlayed: '2026-11-04',
      createdAt: '2026-11-04T10:00:00Z',
      firstPlayerMethod: 'manual',
      scoringMode: 'points',
      players: [
        { playerId: 'p1', playerName: 'Heo', isWinner: false },
        { playerId: 'p2', playerName: 'Hằng', isWinner: false },
      ],
    },
  ];

  const stats = calculateGameStats(sessions);
  assert.equal(stats.totalPlays, 1);
  assert.equal(stats.highestScore?.score, 88);
  assert.equal(stats.lowestScore?.score, 72);

  const heoStreaks = calculatePlayerStreaks('p1', sessions, 'all');
  assert.equal(heoStreaks.longestWinStreak.count, 1);
  assert.equal(heoStreaks.longestLossStreak.count, 0);
  assert.equal(heoStreaks.currentStreak.type, 'win');
  assert.equal(heoStreaks.currentStreak.count, 1);
});

test('calculatePlayerStreaks breaks same-day ties chronologically by createdAt', () => {
  // Deliberately out of chronological order in input array (Win 18:00, Win 20:00, Loss 19:00)
  const sessions: PlaySession[] = [
    {
      id: 's-evening-1',
      gameId: 'g1',
      gameName: 'Azul',
      gameThumbnail: '',
      datePlayed: '2026-11-10',
      createdAt: '2026-11-10T18:00:00Z',
      firstPlayerMethod: 'manual',
      players: [
        { playerId: 'p1', playerName: 'Heo', score: 60, isWinner: true },
        { playerId: 'p2', playerName: 'Hằng', score: 50, isWinner: false },
      ],
    },
    {
      id: 's-evening-3',
      gameId: 'g1',
      gameName: 'Azul',
      gameThumbnail: '',
      datePlayed: '2026-11-10',
      createdAt: '2026-11-10T20:00:00Z',
      firstPlayerMethod: 'manual',
      players: [
        { playerId: 'p1', playerName: 'Heo', score: 70, isWinner: true },
        { playerId: 'p2', playerName: 'Hằng', score: 55, isWinner: false },
      ],
    },
    {
      id: 's-evening-2',
      gameId: 'g1',
      gameName: 'Azul',
      gameThumbnail: '',
      datePlayed: '2026-11-10',
      createdAt: '2026-11-10T19:00:00Z',
      firstPlayerMethod: 'manual',
      players: [
        { playerId: 'p1', playerName: 'Heo', score: 40, isWinner: false },
        { playerId: 'p2', playerName: 'Hằng', score: 65, isWinner: true },
      ],
    },
  ];

  // True chronological order is W (18:00) -> L (19:00) -> W (20:00), so max win streak is 1 (not 2)
  const streaks = calculatePlayerStreaks('p1', sessions, 'competitive');
  assert.equal(streaks.longestWinStreak.count, 1);
  assert.equal(streaks.currentStreak.type, 'win');
  assert.equal(streaks.currentStreak.count, 1);
});

test('getWoodenSpoonPlayerIds requires 3+ players and includes all tied last-place players', () => {
  const twoPlayer: PlaySession = {
    id: 'ws-2p',
    gameId: 'g1',
    gameName: '7 Wonders Duel',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 55, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 40, isWinner: false, rank: 2 },
    ],
  };
  assert.equal(getWoodenSpoonPlayerIds(twoPlayer).size, 0);

  const threePlayerTiedLast: PlaySession = {
    id: 'ws-3p-tied',
    gameId: 'g2',
    gameName: 'Cascadia',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 92, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 60, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Minh', score: 60, isWinner: false, rank: 2 },
    ],
  };
  assert.deepEqual([...getWoodenSpoonPlayerIds(threePlayerTiedLast)].sort(), ['p2', 'p3']);

  const threePlayerLowWinsTiedLast: PlaySession = {
    id: 'ws-3p-low',
    gameId: 'g3',
    gameName: 'Skyjo',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    lowestScoreWins: true,
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 12, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 48, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 48, isWinner: false },
    ],
  };
  assert.deepEqual([...getWoodenSpoonPlayerIds(threePlayerLowWinsTiedLast)].sort(), ['p2', 'p3']);

  const threePlayerAllTie: PlaySession = {
    id: 'ws-3p-all-tie',
    gameId: 'g2',
    gameName: 'Cascadia',
    gameThumbnail: '',
    datePlayed: '2026-11-01',
    createdAt: '2026-11-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 70, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 70, isWinner: true },
      { playerId: 'p3', playerName: 'Minh', score: 70, isWinner: true },
    ],
  };
  assert.equal(getWoodenSpoonPlayerIds(threePlayerAllTie).size, 0);
});

test('calculateHIndexProgress sums total plays needed across all top H+1 games', () => {
  // [5, 4, 3, 2] -> H=3, target=4 -> needs +1 on G3 and +2 on G4 = 3 total plays
  const case1 = calculateHIndexProgress([
    { id: 'g1', name: 'G1', plays: 5 },
    { id: 'g2', name: 'G2', plays: 4 },
    { id: 'g3', name: 'G3', plays: 3 },
    { id: 'g4', name: 'G4', plays: 2 },
  ]);
  assert.equal(case1.hIndex, 3);
  assert.equal(case1.nextTarget, 4);
  assert.equal(case1.totalPlaysNeeded, 3);
  assert.equal(case1.gamesNeedingPlays.length, 2);
  assert.equal(case1.needsNewGameSlots, 0);

  // [5, 5, 5, 3] -> H=3, target=4 -> needs +1 on G4
  const case2 = calculateHIndexProgress([
    { id: 'g1', name: 'G1', plays: 5 },
    { id: 'g2', name: 'G2', plays: 5 },
    { id: 'g3', name: 'G3', plays: 5 },
    { id: 'g4', name: 'G4', plays: 3 },
  ]);
  assert.equal(case2.hIndex, 3);
  assert.equal(case2.nextTarget, 4);
  assert.equal(case2.totalPlaysNeeded, 1);
  assert.equal(case2.gamesNeedingPlays.length, 1);

  // Only 3 games played ([3, 3, 3]) -> H=3, target=4 -> +1 on each of 3 games + 4 on 1 new game = 7
  const case3 = calculateHIndexProgress([
    { id: 'g1', name: 'G1', plays: 3 },
    { id: 'g2', name: 'G2', plays: 3 },
    { id: 'g3', name: 'G3', plays: 3 },
  ]);
  assert.equal(case3.hIndex, 3);
  assert.equal(case3.nextTarget, 4);
  assert.equal(case3.totalPlaysNeeded, 7);
  assert.equal(case3.needsNewGameSlots, 1);

  // Empty -> H=0, target=1 -> 1 play of 1 new game
  const empty = calculateHIndexProgress([]);
  assert.equal(empty.hIndex, 0);
  assert.equal(empty.nextTarget, 1);
  assert.equal(empty.totalPlaysNeeded, 1);
  assert.equal(empty.needsNewGameSlots, 1);
});
