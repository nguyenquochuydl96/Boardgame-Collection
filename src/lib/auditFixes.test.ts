import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRematchDraftFromSession,
  calculateGameStats,
  calculatePlayerStreaks,
  calculateLongestWinStreak,
  calculateHIndexProgress,
  getWoodenSpoonPlayerIds,
  isCoopSession,
  resolveRematchFirstPlayer,
  toLocalCalendarDate,
  toLocalYearMonth,
  formatMonthYear,
  formatRecordTimeAgo,
} from './utils';
import {
  buildSessionShareCardData,
  detectHistoricalDrama,
  extractCalendarDate,
  type ShareCardFormat,
} from './shareCard';
import { drawBroadsheet } from './shareCardRenderer';
import { drawFolio } from './shareCardFolio';
import { H, W } from './shareCardPrint';
import {
  GAME_MUSIC_OVERRIDES,
  THEME_MUSIC_POOLS,
  bottomTableMusic,
  contextMusic,
  musicBank,
  musicTrackKey,
  type MusicEntry,
} from './shareCardMusic';
import { getGameScoringPreset, resolveGameScoringMode } from './gameScoringPresets';
import { getSessionWinners, getTiedLeadingPlayers, normalizeSessionResult } from './sessionResults';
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

test('points tie-breaker honors valid subset for high-score and lowest-score-wins while preserving shared win default and invalid fallbacks', () => {
  // 1. High-score-wins: valid tie-breaker picks p2 while preserving equal 64 pts
  const highTie = normalizeSessionResult({
    mode: 'points',
    lowestScoreWins: false,
    winnerIds: ['p2'],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 64, isWinner: false },
      { playerId: 'p2', playerName: 'Hằng', score: 64, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 50, isWinner: false },
    ],
  });
  assert.deepEqual(highTie.winnerIds, ['p2']);
  assert.equal(highTie.winnerId, 'p2');
  assert.equal(highTie.players.find((p) => p.playerId === 'p2')?.isWinner, true);
  assert.equal(highTie.players.find((p) => p.playerId === 'p2')?.rank, 1);
  assert.equal(highTie.players.find((p) => p.playerId === 'p1')?.isWinner, false);
  assert.equal(highTie.players.find((p) => p.playerId === 'p1')?.rank, 2);
  assert.equal(highTie.players.find((p) => p.playerId === 'p1')?.score, 64);
  assert.equal(highTie.players.find((p) => p.playerId === 'p3')?.rank, 3);

  const highTieSession: PlaySession = {
    id: 'tb-high-1',
    gameId: 'g-azul',
    gameName: 'Azul',
    gameThumbnail: '',
    datePlayed: '2026-12-01',
    createdAt: '2026-12-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    scoringMode: 'points',
    lowestScoreWins: false,
    winnerIds: highTie.winnerIds,
    winnerId: highTie.winnerId,
    players: highTie.players,
  };
  assert.deepEqual(
    getSessionWinners(highTieSession).map((w) => w.playerId),
    ['p2']
  );

  // 2. Lowest-score-wins: valid tie-breaker picks p1 at 12 pts
  const lowTie = normalizeSessionResult({
    mode: 'points',
    lowestScoreWins: true,
    winnerIds: ['p1'],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 12, isWinner: false },
      { playerId: 'p2', playerName: 'Hằng', score: 12, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 45, isWinner: false },
    ],
  });
  assert.deepEqual(lowTie.winnerIds, ['p1']);
  assert.equal(lowTie.players.find((p) => p.playerId === 'p1')?.rank, 1);
  assert.equal(lowTie.players.find((p) => p.playerId === 'p2')?.rank, 2);
  assert.equal(lowTie.players.find((p) => p.playerId === 'p2')?.isWinner, false);

  const lowTieSession: PlaySession = {
    ...highTieSession,
    id: 'tb-low-1',
    gameName: 'Skyjo',
    lowestScoreWins: true,
    winnerIds: lowTie.winnerIds,
    winnerId: lowTie.winnerId,
    players: lowTie.players,
  };
  assert.deepEqual(
    getSessionWinners(lowTieSession).map((w) => w.playerId),
    ['p1']
  );

  // 3. Default shared win when winnerIds is empty
  const sharedDefault = normalizeSessionResult({
    mode: 'points',
    lowestScoreWins: false,
    winnerIds: [],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 64, isWinner: false },
      { playerId: 'p2', playerName: 'Hằng', score: 64, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 50, isWinner: false },
    ],
  });
  assert.deepEqual(sharedDefault.winnerIds, ['p1', 'p2']);
  assert.equal(sharedDefault.players.find((p) => p.playerId === 'p1')?.rank, 1);
  assert.equal(sharedDefault.players.find((p) => p.playerId === 'p2')?.rank, 1);
  assert.equal(sharedDefault.players.find((p) => p.playerId === 'p3')?.rank, 3);

  // 4. Fallback when invalid non-leader is passed for a tie
  const invalidTieBreaker = normalizeSessionResult({
    mode: 'points',
    lowestScoreWins: false,
    winnerIds: ['p3'],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 64, isWinner: false },
      { playerId: 'p2', playerName: 'Hằng', score: 64, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 50, isWinner: false },
    ],
  });
  assert.deepEqual(invalidTieBreaker.winnerIds, ['p1', 'p2']);
  assert.deepEqual(
    getSessionWinners({ ...highTieSession, winnerIds: ['p3'], players: sharedDefault.players }).map((w) => w.playerId),
    ['p1', 'p2']
  );

  // 5. Fallback when scores are NOT tied (ignore stale winnerIds)
  const noTie = normalizeSessionResult({
    mode: 'points',
    lowestScoreWins: false,
    winnerIds: ['p2'],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 70, isWinner: false },
      { playerId: 'p2', playerName: 'Hằng', score: 64, isWinner: false },
    ],
  });
  assert.deepEqual(noTie.winnerIds, ['p1']);
  assert.equal(getTiedLeadingPlayers(noTie.players, false), null);
  assert.deepEqual(
    getSessionWinners({ ...highTieSession, winnerIds: ['p2'], players: noTie.players }).map((w) => w.playerId),
    ['p1']
  );
});

test('resolveRematchFirstPlayer and quickJumpToScoring jump to Step 5 and suggest last place or rotated seat', () => {
  const highScoreSession: PlaySession = {
    id: 'rm-1',
    gameId: 'g-azul',
    gameName: 'Azul',
    gameThumbnail: '',
    datePlayed: '2026-11-20',
    createdAt: '2026-11-20T12:00:00Z',
    location: 'Home',
    firstPlayerMethod: 'random_wheel',
    firstPlayerId: 'p1',
    scoringMode: 'points',
    notes: 'Old notes',
    photos: ['idb://old'],
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 80, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 65, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Minh', score: 42, isWinner: false, rank: 3 },
    ],
  };

  // Clear last place (p3 = 42) in high-score game
  assert.deepEqual(resolveRematchFirstPlayer(highScoreSession), {
    playerId: 'p3',
    reason: 'last_place',
  });

  const quickDraft = buildRematchDraftFromSession(highScoreSession, {
    quickJumpToScoring: true,
    now: Date.parse('2026-12-06T12:00:00Z'),
  });
  assert.equal(quickDraft.targetStep, 5);
  assert.equal(quickDraft.draft.currentStep, 5);
  assert.equal(quickDraft.draft.firstPlayerId, 'p3');
  assert.equal(quickDraft.suggestedFirstPlayerReason, 'last_place');
  assert.deepEqual(quickDraft.draft.scoresByPlayerId, {});
  assert.equal(quickDraft.draft.notes, '');
  assert.deepEqual(quickDraft.draft.photos, []);

  // Lowest-score-wins: highest score (p2 = 58) is last place
  const lowWinsSession: PlaySession = {
    ...highScoreSession,
    id: 'rm-low',
    gameName: 'Skyjo',
    lowestScoreWins: true,
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 14, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 58, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 31, isWinner: false },
    ],
  };
  assert.deepEqual(resolveRematchFirstPlayer(lowWinsSession), {
    playerId: 'p2',
    reason: 'last_place',
  });

  // Tied last place -> rotates to next seat after previous firstPlayerId (p3 -> wraps to p1)
  const tiedLastSession: PlaySession = {
    ...highScoreSession,
    id: 'rm-tied-last',
    firstPlayerId: 'p3',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 90, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 50, isWinner: false },
      { playerId: 'p3', playerName: 'Minh', score: 50, isWinner: false },
    ],
  };
  assert.deepEqual(resolveRematchFirstPlayer(tiedLastSession), {
    playerId: 'p1',
    reason: 'rotated_seat',
  });

  // Co-op session -> no firstPlayerId, jumps straight to Step 5
  const coopSession: PlaySession = {
    ...highScoreSession,
    id: 'rm-coop',
    scoringMode: 'coop',
    isCoop: true,
    coopOutcome: 'lost',
  };
  assert.deepEqual(resolveRematchFirstPlayer(coopSession), {});
  const coopQuick = buildRematchDraftFromSession(coopSession, { quickJumpToScoring: true });
  assert.equal(coopQuick.targetStep, 5);
  assert.equal(coopQuick.draft.firstPlayerId, undefined);
});

// ============================================================================
// LƯỢT 1B: Independent Format / Story / Track Controls + Historical Drama
// ============================================================================

const allMusicMoodByKey = (() => {
  const map = new Map<string, MusicEntry['mood']>();
  const add = (list: readonly MusicEntry[]) => {
    for (const entry of list) {
      const key = musicTrackKey(entry);
      if (!map.has(key)) map.set(key, entry.mood);
    }
  };
  Object.values(musicBank).forEach(add);
  Object.values(contextMusic).forEach(add);
  Object.values(GAME_MUSIC_OVERRIDES).forEach(add);
  Object.values(THEME_MUSIC_POOLS).forEach(add);
  add(bottomTableMusic);
  return map;
})();

const makeCompSession = (
  id: string,
  datePlayed: string,
  createdAt: string,
  gameId: string,
  gameName: string,
  players: PlaySession['players'],
  extra: Partial<PlaySession> = {}
): PlaySession => ({
  id,
  gameId,
  gameName,
  gameThumbnail: '/cover.jpg',
  datePlayed,
  createdAt,
  firstPlayerMethod: 'manual',
  scoringMode: 'points',
  players,
  ...extra,
});

test('Lượt 1B: format switching preserves exact story & music, and allowPhotoFormat=false locks out cover_extra', () => {
  const session = makeCompSession(
    'fmt-lock-1',
    '2026-11-20',
    '2026-11-20T12:00:00Z',
    'g-forest',
    'Forest Shuffle',
    [
      { playerId: 'p1', playerName: 'Heo', score: 155, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 120, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Lộc', score: 105, isWinner: false, rank: 3 },
    ]
  );

  const formats: ShareCardFormat[] = ['broadsheet', 'cover_extra', 'gazette', 'almanac'];
  const cards = formats.map((format) =>
    buildSessionShareCardData(session, { format, shuffleSeed: 2, storySeed: 2, musicSeed: 0 })
  );
  const base = cards[0];
  for (let i = 0; i < formats.length; i += 1) {
    assert.equal(cards[i].format, formats[i]);
    assert.equal(cards[i].editionId, base.editionId);
    assert.equal(cards[i].headline, base.headline);
    assert.equal(cards[i].dispatch, base.dispatch);
    assert.equal(cards[i].musicKey, base.musicKey);
    assert.equal(cards[i].musicTitle, base.musicTitle);
    assert.equal(cards[i].musicArtist, base.musicArtist);
  }

  // With allowPhotoFormat: false (session has no table photos), Shuffle All never selects cover_extra
  for (let shuffleSeed = 0; shuffleSeed < 16; shuffleSeed += 1) {
    const autoCard = buildSessionShareCardData(session, {
      shuffleSeed,
      allowPhotoFormat: false,
    });
    assert.notEqual(autoCard.format, 'cover_extra');
  }
});

test('Lượt 1B: New Story keeps format & track unless crossing loss mood-lock boundary; New Track respects 2-axis pool & anti-repeat', () => {
  // Construct a session with cellarGap (produces BOTH loss-locked bottom-table stories AND normal stories)
  const cellarSession = makeCompSession(
    'cellar-story-1',
    '2026-11-22',
    '2026-11-22T15:00:00Z',
    'g-wingspan',
    'Wingspan',
    [
      { playerId: 'p1', playerName: 'Heo', score: 112, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng', score: 106, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Lộc', score: 34, isWinner: false, rank: 3 },
    ]
  );

  // Locate one loss-locked storySeed and one non-loss-locked storySeed
  let lossSeed = -1;
  let normalSeed1 = -1;
  let normalSeed2 = -1;
  for (let s = 0; s < 20; s += 1) {
    const probe = buildSessionShareCardData(cellarSession, { format: 'gazette', storySeed: s });
    if (probe.isLossLockedMusic && lossSeed === -1) lossSeed = s;
    if (!probe.isLossLockedMusic) {
      if (normalSeed1 === -1) normalSeed1 = s;
      else if (normalSeed2 === -1 && probe.editionId !== buildSessionShareCardData(cellarSession, { format: 'gazette', storySeed: normalSeed1 }).editionId) {
        normalSeed2 = s;
      }
    }
  }
  assert.ok(lossSeed >= 0, 'Expected at least one loss-locked bottom-table story');
  assert.ok(normalSeed1 >= 0 && normalSeed2 >= 0, 'Expected at least two non-loss-locked stories');

  // 1. Normal -> Normal via New Story: keeps format AND keeps exact musicKey
  const normal1 = buildSessionShareCardData(cellarSession, { format: 'almanac', storySeed: normalSeed1 });
  const normal2 = buildSessionShareCardData(cellarSession, {
    format: 'almanac',
    storySeed: normalSeed2,
    lockedMusicKey: normal1.musicKey,
    lockedFromLossArticle: normal1.isLossLockedMusic,
  });
  assert.equal(normal2.format, 'almanac');
  assert.notEqual(normal2.editionId, normal1.editionId);
  assert.equal(normal2.musicKey, normal1.musicKey);

  // 2. Normal -> Loss-locked via New Story: MUST re-select a strict 'loss' mood track
  const intoLoss = buildSessionShareCardData(cellarSession, {
    format: 'almanac',
    storySeed: lossSeed,
    lockedMusicKey: normal1.musicKey,
    lockedFromLossArticle: normal1.isLossLockedMusic,
  });
  assert.equal(intoLoss.format, 'almanac');
  assert.equal(intoLoss.isLossLockedMusic, true);
  assert.equal(allMusicMoodByKey.get(intoLoss.musicKey!), 'loss');
  assert.notEqual(intoLoss.musicKey, normal1.musicKey);

  // 3. Loss-locked -> Normal via New Story: MUST re-select out of loss-locked track
  const outOfLoss = buildSessionShareCardData(cellarSession, {
    format: 'almanac',
    storySeed: normalSeed1,
    lockedMusicKey: intoLoss.musicKey,
    lockedFromLossArticle: true,
  });
  assert.equal(outOfLoss.isLossLockedMusic, false);
  assert.notEqual(outOfLoss.musicKey, intoLoss.musicKey);

  // 4. New Track on a loss-locked story: keeps format & story identical, cycles 6 distinct 'loss' tracks with no immediate repeats
  const lossTrackKeys: string[] = [intoLoss.musicKey!];
  for (let musicSeed = 1; musicSeed <= 6; musicSeed += 1) {
    const nextTrack = buildSessionShareCardData(cellarSession, {
      format: 'almanac',
      storySeed: lossSeed,
      musicSeed,
      baseMusicKey: intoLoss.musicKey,
    });
    assert.equal(nextTrack.format, 'almanac');
    assert.equal(nextTrack.editionId, intoLoss.editionId);
    assert.equal(nextTrack.headline, intoLoss.headline);
    assert.equal(allMusicMoodByKey.get(nextTrack.musicKey!), 'loss', `musicSeed=${musicSeed} must remain loss mood`);
    lossTrackKeys.push(nextTrack.musicKey!);
  }
  assert.equal(new Set(lossTrackKeys).size, lossTrackKeys.length, 'New Track must not repeat within 10-track window');

  // 5. New Track respects seenMusicKeys (bgvault_share_seen_music)
  const freshTrack = buildSessionShareCardData(cellarSession, {
    format: 'broadsheet',
    storySeed: normalSeed1,
    musicSeed: 1,
    baseMusicKey: normal1.musicKey,
  });
  const avoidingFresh = buildSessionShareCardData(cellarSession, {
    format: 'broadsheet',
    storySeed: normalSeed1,
    musicSeed: 1,
    baseMusicKey: normal1.musicKey,
    seenMusicKeys: [freshTrack.musicKey!],
  });
  assert.notEqual(avoidingFresh.musicKey, freshTrack.musicKey, 'seenMusicKeys should steer New Track to an unseen song');
});

test('Lượt 1B: detectHistoricalDrama handles all 4 priorities, strict order, zero future leakage, and editorial safety', () => {
  const GENDER_PRONOUN_RE = /\b(he|she|him|her|his|hers)\b/i;
  const TIME_OF_DAY_RE = /\b(tonight|morning|afternoon|evening|midnight|\d+\s*(am|pm))\b/i;
  const assertCleanDrama = (line: string | null) => {
    assert.ok(line !== null && line.length > 0);
    assert.ok(Array.from(line).length <= 52, `Drama line too long (${Array.from(line).length}): ${line}`);
    assert.equal(GENDER_PRONOUN_RE.test(line), false, `Gender pronoun found in: ${line}`);
    assert.equal(TIME_OF_DAY_RE.test(line), false, `Time-of-day found in: ${line}`);
  };

  // --- Priority 1: Streak Slayer (>= 4 consecutive competitive wins by defeated opponent) ---
  const streakHistory: PlaySession[] = [1, 2, 3, 4, 5].map((day) =>
    makeCompSession(`st-${day}`, `2026-10-0${day}`, `2026-10-0${day}T10:00:00Z`, 'g-catan', 'Catan', [
      { playerId: 'hang', playerName: 'Hằng', score: 10, isWinner: true },
      { playerId: 'heo', playerName: 'Heo', score: 8, isWinner: false },
    ])
  );
  const streakBroken = makeCompSession('st-6', '2026-10-06', '2026-10-06T10:00:00Z', 'g-catan', 'Catan', [
    { playerId: 'heo', playerName: 'Heo', score: 10, isWinner: true },
    { playerId: 'hang', playerName: 'Hằng', score: 9, isWinner: false },
  ]);
  const slain = detectHistoricalDrama(streakBroken, [...streakHistory, streakBroken]);
  assert.equal(slain, "SNAPPED HẰNG'S 5-WIN STREAK");
  assertCleanDrama(slain);

  // Streak of 3 is NOT enough for Streak Slayer
  const shortStreakBroken = makeCompSession('st-4-short', '2026-10-04', '2026-10-04T10:00:00Z', 'g-catan', 'Catan', [
    { playerId: 'heo', playerName: 'Heo', score: 10, isWinner: true },
    { playerId: 'hang', playerName: 'Hằng', score: 9, isWinner: false },
  ]);
  assert.equal(detectHistoricalDrama(shortStreakBroken, [...streakHistory.slice(0, 3), shortStreakBroken]), null);

  // --- Priority 2: Curse Breaker (>= 5 consecutive losses at this game) ---
  const curseHistory: PlaySession[] = [1, 2, 3, 4, 5, 6].map((day) =>
    makeCompSession(`cb-${day}`, `2026-09-0${day}`, `2026-09-0${day}T10:00:00Z`, 'g-azul', 'Azul', [
      { playerId: day % 2 === 0 ? 'loc' : 'minh', playerName: day % 2 === 0 ? 'Lộc' : 'Minh', score: 80, isWinner: true },
      { playerId: 'heo', playerName: 'Heo', score: 50, isWinner: false },
    ])
  );
  const curseBroken = makeCompSession('cb-7', '2026-09-07', '2026-09-07T10:00:00Z', 'g-azul', 'Azul', [
    { playerId: 'heo', playerName: 'Heo', score: 92, isWinner: true },
    { playerId: 'loc', playerName: 'Lộc', score: 75, isWinner: false },
  ]);
  const curseLine = detectHistoricalDrama(curseBroken, [...curseHistory, curseBroken]);
  assert.equal(curseLine, 'FIRST WIN HERE AFTER 6 LOSSES');
  assertCleanDrama(curseLine);

  // --- Priority 3: Table Debut Win (first play of game with >= 3 prior completed plays) ---
  const debutHistory: PlaySession[] = [1, 2, 3].map((day) =>
    makeCompSession(`db-${day}`, `2026-08-0${day}`, `2026-08-0${day}T10:00:00Z`, 'g-brass', 'Brass: Birmingham', [
      { playerId: day % 2 === 0 ? 'hang' : 'loc', playerName: day % 2 === 0 ? 'Hằng' : 'Lộc', score: 140, isWinner: true },
      { playerId: day % 2 === 0 ? 'loc' : 'hang', playerName: day % 2 === 0 ? 'Lộc' : 'Hằng', score: 110, isWinner: false },
    ])
  );
  const debutWin = makeCompSession('db-4', '2026-08-04', '2026-08-04T10:00:00Z', 'g-brass', 'Brass: Birmingham', [
    { playerId: 'newbie', playerName: 'Anh Huy', score: 155, isWinner: true },
    { playerId: 'hang', playerName: 'Hằng', score: 145, isWinner: false },
  ]);
  const debutLine = detectHistoricalDrama(debutWin, [...debutHistory, debutWin]);
  assert.equal(debutLine, 'WON ON TABLE DEBUT');
  assertCleanDrama(debutLine);
  // Fewer than 3 prior plays -> null
  assert.equal(detectHistoricalDrama(debutWin, [...debutHistory.slice(0, 2), debutWin]), null);

  // --- Priority 4: Tight Rivalry Update (>= 10 shared competitive plays incl. current, |W-L| <= 3) ---
  const h2hHistory: PlaySession[] = [];
  for (let i = 1; i <= 9; i += 1) {
    const day = String(i).padStart(2, '0');
    const heoWon = i % 2 === 0; // Alternating: Heo 4 wins (2,4,6,8), Hằng 5 wins (1,3,5,7,9) -> no streak >= 4
    h2hHistory.push(
      makeCompSession(`h2h-${i}`, `2026-07-${day}`, `2026-07-${day}T10:00:00Z`, `g-${i}`, `Game ${i}`, [
        { playerId: 'heo', playerName: 'Heo', score: heoWon ? 70 : 55, isWinner: heoWon },
        { playerId: 'hang', playerName: 'Hằng', score: heoWon ? 55 : 70, isWinner: !heoWon },
      ])
    );
  }
  const h2hMatch10 = makeCompSession('h2h-10', '2026-07-10', '2026-07-10T10:00:00Z', 'g-10', 'Game 10', [
    { playerId: 'heo', playerName: 'Heo', score: 88, isWinner: true },
    { playerId: 'hang', playerName: 'Hằng', score: 84, isWinner: false },
  ]);
  const rivalryLine = detectHistoricalDrama(h2hMatch10, [...h2hHistory, h2hMatch10]);
  assert.equal(rivalryLine, 'H2H VS HẰNG: 5–5');
  assertCleanDrama(rivalryLine);

  // --- Strict Priority Order: Streak Slayer > Curse Breaker > Table Debut > Tight Rivalry ---
  // Current match satisfies BOTH Streak Slayer (Hằng 5 wins) AND Curse Breaker (Heo 5 prior losses in Catan)
  assert.equal(
    detectHistoricalDrama(streakBroken, [...streakHistory, streakBroken]),
    "SNAPPED HẰNG'S 5-WIN STREAK"
  );

  // --- Zero Future Leakage + Draft/In-Progress/Pending Exclusion ---
  const oldMatch = makeCompSession('old-1', '2026-01-01', '2026-01-01T10:00:00Z', 'g-catan', 'Catan', [
    { playerId: 'heo', playerName: 'Heo', score: 10, isWinner: true },
    { playerId: 'hang', playerName: 'Hằng', score: 8, isWinner: false },
  ]);
  // Even with 5 future Hằng wins and 6 future Heo losses in allSessions, oldMatch MUST return null
  assert.equal(
    detectHistoricalDrama(oldMatch, [oldMatch, ...streakHistory, ...curseHistory]),
    null,
    'Future sessions must never leak backwards into an older session'
  );

  // Draft / in_progress / pending prior sessions must be ignored
  const draftPrior = streakHistory.map((s) => ({ ...s, status: 'draft' as const }));
  assert.equal(detectHistoricalDrama(streakBroken, [...draftPrior, streakBroken]), null);
  const inProgressPrior = streakHistory.map((s) => ({ ...s, status: 'in_progress' as const }));
  assert.equal(detectHistoricalDrama(streakBroken, [...inProgressPrior, streakBroken]), null);

  // --- Long Vietnamese Name Truncation Safety (<= 52 chars) ---
  const longName = 'Nguyễn Trần Đỗ Hoàng Minh Khôi Nguyên Bảo Lộc';
  const longStreakHistory: PlaySession[] = [1, 2, 3, 4].map((day) =>
    makeCompSession(`long-${day}`, `2026-06-0${day}`, `2026-06-0${day}T10:00:00Z`, 'g-catan', 'Catan', [
      { playerId: 'longp', playerName: longName, score: 10, isWinner: true },
      { playerId: 'heo', playerName: 'Heo', score: 7, isWinner: false },
    ])
  );
  const longBroken = makeCompSession('long-5', '2026-06-05', '2026-06-05T10:00:00Z', 'g-catan', 'Catan', [
    { playerId: 'heo', playerName: 'Heo', score: 10, isWinner: true },
    { playerId: 'longp', playerName: longName, score: 8, isWinner: false },
  ]);
  const longLine = detectHistoricalDrama(longBroken, [...longStreakHistory, longBroken]);
  assertCleanDrama(longLine);
  assert.ok(longLine!.endsWith("'S 4-WIN STREAK"));
});

test('Lượt 1B: historicalDrama renders within 1080x1350 Canvas bounds across all 4 formats with Vietnamese diacritics', () => {
  const cover = { naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement;
  const session = makeCompSession(
    'canvas-drama-1',
    '2026-11-25',
    '2026-11-25T14:00:00Z',
    'g-ark',
    'Ark Nova',
    [
      { playerId: 'p1', playerName: 'Anh Huy', score: 42, isWinner: true, rank: 1 },
      { playerId: 'p2', playerName: 'Hằng Nguyễn', score: 31, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Bảo Lộc', score: 18, isWinner: false, rank: 3 },
      { playerId: 'p4', playerName: 'Heo', score: 12, isWinner: false, rank: 4 },
    ]
  );

  const formats: ShareCardFormat[] = ['broadsheet', 'cover_extra', 'gazette', 'almanac'];
  const vietDrama = "SNAPPED NGUYỄN TRẦN ĐỖ BẢO LỘC ẮẲẴẶ'S 12-WIN STREAK";

  for (const format of formats) {
    const boundsViolations: string[] = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        boundsViolations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect() {},
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * 0.52, actualBoundingBoxAscent: size * 0.78, actualBoundingBoxDescent: size * 0.22 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        const ax = tx + cx * sx, ay = ty + cy * sy, arx = rx * sx, ary = ry * sy;
        checkRect('ellipse', ax - arx, ay - ary, arx * 2, ary * 2);
      },
      drawImage(...args: unknown[]) {
        const [x, y, w, h] = args.length === 9 ? (args.slice(5, 9) as number[]) : (args.slice(1, 5) as number[]);
        checkRect('drawImage', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      fillText(text: string, x: number, baseline: number) {
        const m = this.measureText(text);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        const top = ty + (baseline - m.actualBoundingBoxAscent) * sy;
        const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy;
        checkRect(`text(${text.slice(0, 18)})`, left, top, w, h);
      },
    };
    const ctx = surface as unknown as CanvasRenderingContext2D;

    const card = {
      ...buildSessionShareCardData(session, { format }),
      historicalDrama: vietDrama,
    };
    if (format === 'broadsheet') drawBroadsheet(ctx, card, cover, false, H - 82, []);
    else drawFolio(ctx, card, cover, false, H - 82, []);
    assert.deepEqual(boundsViolations, [], `${format} with Vietnamese historicalDrama out of bounds`);
  }
});
