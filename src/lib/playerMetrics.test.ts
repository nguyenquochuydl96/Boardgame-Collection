import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, PlaySession, Player, PlayerScore } from '../types';
import {
  calculateTableAdjustedRatings,
  compareHeadToHeadInSession,
  filterCompetitiveSessionsByWindow,
  formatTableRating,
  getAllHeadToHeadRecords,
  getPlayerRivalrySpotlight,
  getTableRatingMinPlays,
} from './playerMetrics';

function makePlayer(id: string, name: string): Player {
  return {
    id,
    name,
    color: '#E5734F',
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function makeGame(overrides: Partial<BoardGame> & { id: string; name: string }): BoardGame {
  return {
    thumbnail: '',
    image: '',
    description: '',
    minPlayers: 2,
    maxPlayers: 5,
    playingTime: 45,
    yearPublished: 2020,
    status: 'own',
    addedDate: '2025-01-01',
    ...overrides,
  };
}

function makeSession(
  id: string,
  players: Array<{ id: string; name?: string; score?: number; rank?: number; isWinner?: boolean }>,
  overrides: Partial<PlaySession> = {}
): PlaySession {
  const mapped: PlayerScore[] = players.map((p) => ({
    playerId: p.id,
    playerName: p.name ?? p.id.toUpperCase(),
    score: p.score,
    rank: p.rank,
    isWinner: Boolean(p.isWinner),
  }));
  const winnerIds =
    overrides.winnerIds ??
    mapped.filter((p) => p.isWinner).map((p) => p.playerId);

  return {
    id,
    status: 'completed',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-06-01',
    players: mapped,
    winnerIds,
    winnerId: winnerIds[0],
    firstPlayerMethod: 'manual',
    scoringMode: 'points',
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

test('conservation law: sum(actualWinShares) === sum(expectedWins) === 1.0 per table including tied 1st place (1/K)', () => {
  const sessions: PlaySession[] = [
    // 2p solo winner
    makeSession('s1', [
      { id: 'a', score: 20, isWinner: true },
      { id: 'b', score: 15 },
    ]),
    // 4p 2-way tie for 1st (K=2 -> 0.5 each)
    makeSession('s2', [
      { id: 'a', score: 50, isWinner: true },
      { id: 'b', score: 50, isWinner: true },
      { id: 'c', score: 40 },
      { id: 'd', score: 30 },
    ]),
    // 5p 3-way tie for 1st (K=3 -> 1/3 each)
    makeSession('s3', [
      { id: 'a', score: 100, isWinner: true },
      { id: 'b', score: 100, isWinner: true },
      { id: 'c', score: 100, isWinner: true },
      { id: 'd', score: 80 },
      { id: 'e', score: 70 },
    ]),
  ];

  // Check each individual table conserves 1.0
  for (const s of sessions) {
    const single = calculateTableAdjustedRatings([s]);
    const totalActual = single.entries.reduce((sum, e) => sum + e.actualWinShares, 0);
    const totalExpected = single.entries.reduce((sum, e) => sum + e.expectedWins, 0);
    assert.ok(Math.abs(totalActual - 1.0) < 1e-9, `actual sum for ${s.id} was ${totalActual}`);
    assert.ok(Math.abs(totalExpected - 1.0) < 1e-9, `expected sum for ${s.id} was ${totalExpected}`);
  }

  // Check aggregate conservation across all 3 sessions
  const agg = calculateTableAdjustedRatings(sessions);
  const totalActual = agg.entries.reduce((sum, e) => sum + e.actualWinShares, 0);
  const totalExpected = agg.entries.reduce((sum, e) => sum + e.expectedWins, 0);
  assert.equal(agg.countedSessionsCount, 3);
  assert.ok(Math.abs(totalActual - 3.0) < 1e-9);
  assert.ok(Math.abs(totalExpected - 3.0) < 1e-9);

  // Verify exact shares on the 3-way tie: a = 1 + 0.5 + 1/3
  const aEntry = agg.byPlayerId.get('a')!;
  assert.ok(Math.abs(aEntry.actualWinShares - (1 + 0.5 + 1 / 3)) < 1e-9);
  assert.ok(Math.abs(aEntry.expectedWins - (1 / 2 + 1 / 4 + 1 / 5)) < 1e-9);
});

test('table-size fairness: 50% win rate in 2p = 1.00x; 40% win rate in 5p = 2.00x', () => {
  const sessions: PlaySession[] = [];

  // 10 two-player games: p2 wins 5, opp2 wins 5 -> 50% at 2p => 1.00x
  for (let i = 0; i < 10; i += 1) {
    const p2Wins = i < 5;
    sessions.push(
      makeSession(`two-${i}`, [
        { id: 'p2', score: p2Wins ? 10 : 5, isWinner: p2Wins },
        { id: 'opp2', score: p2Wins ? 5 : 10, isWinner: !p2Wins },
      ])
    );
  }

  // 5 five-player games: p5 wins 2 (40%), others win 3 -> 40% at 5p => 2.00x
  for (let i = 0; i < 5; i += 1) {
    const p5Wins = i < 2;
    sessions.push(
      makeSession(`five-${i}`, [
        { id: 'p5', score: p5Wins ? 50 : 20, isWinner: p5Wins },
        { id: 'x1', score: p5Wins ? 40 : 60, isWinner: !p5Wins },
        { id: 'x2', score: 30 },
        { id: 'x3', score: 25 },
        { id: 'x4', score: 15 },
      ])
    );
  }

  const res = calculateTableAdjustedRatings(sessions);
  const p2 = res.byPlayerId.get('p2')!;
  const p5 = res.byPlayerId.get('p5')!;

  assert.ok(Math.abs(p2.rating - 1.0) < 1e-9);
  assert.equal(formatTableRating(p2.rating), '1.00x');
  assert.ok(Math.abs(p5.rating - 2.0) < 1e-9);
  assert.equal(formatTableRating(p5.rating), '2.00x');
});

test('rating qualification thresholds: >= 5 in all/year, >= 3 in recent20; unqualified lucky 5.00x sorts below qualified', () => {
  assert.equal(getTableRatingMinPlays('all'), 5);
  assert.equal(getTableRatingMinPlays('year'), 5);
  assert.equal(getTableRatingMinPlays('recent20'), 3);

  const sessions: PlaySession[] = [];
  // Steady players A and B play 5 two-player games (A wins 2 -> 0.80x, B wins 3 -> 1.20x)
  for (let i = 0; i < 5; i += 1) {
    const aWins = i < 2;
    sessions.push(
      makeSession(
        `ab-${i}`,
        [
          { id: 'a', score: aWins ? 30 : 20, isWinner: aWins },
          { id: 'b', score: aWins ? 20 : 30, isWinner: !aWins },
        ],
        { datePlayed: `2026-05-0${i + 1}` }
      )
    );
  }

  // Lucky newbie N plays 1 five-player game and wins -> raw rating 5.00x, plays = 1
  sessions.push(
    makeSession(
      'lucky-1',
      [
        { id: 'newbie', score: 99, isWinner: true },
        { id: 'c', score: 50 },
        { id: 'd', score: 40 },
        { id: 'e', score: 30 },
        { id: 'f', score: 20 },
      ],
      { datePlayed: '2026-05-10' }
    )
  );

  // Mid player M plays 3 two-player games (wins 2 -> 1.33x): unqualified in 'all', qualified in 'recent20'
  for (let i = 0; i < 3; i += 1) {
    const mWins = i < 2;
    sessions.push(
      makeSession(
        `m-${i}`,
        [
          { id: 'm', score: mWins ? 40 : 10, isWinner: mWins },
          { id: 'c', score: mWins ? 10 : 40, isWinner: !mWins },
        ],
        { datePlayed: `2026-05-1${i + 1}` }
      )
    );
  }

  const allRes = calculateTableAdjustedRatings(sessions, { window: 'all' });
  assert.equal(allRes.byPlayerId.get('b')!.isQualified, true);
  assert.equal(allRes.byPlayerId.get('a')!.isQualified, true);
  assert.equal(allRes.byPlayerId.get('m')!.isQualified, false);
  assert.equal(allRes.byPlayerId.get('newbie')!.isQualified, false);
  assert.equal(formatTableRating(allRes.byPlayerId.get('newbie')!.rating), '5.00x');

  // Qualified B (1.20x) and A (0.80x) MUST rank ahead of unqualified Newbie (5.00x)
  const idxB = allRes.entries.findIndex((e) => e.playerId === 'b');
  const idxA = allRes.entries.findIndex((e) => e.playerId === 'a');
  const idxNewbie = allRes.entries.findIndex((e) => e.playerId === 'newbie');
  assert.equal(idxB, 0);
  assert.equal(idxA, 1);
  assert.ok(idxNewbie > idxA);

  // In recent20, threshold drops to >= 3 so M (3 plays, 1.33x) is now qualified and ranks #1!
  const recentRes = calculateTableAdjustedRatings(sessions, { window: 'recent20' });
  assert.equal(recentRes.byPlayerId.get('m')!.isQualified, true);
  assert.equal(recentRes.byPlayerId.get('newbie')!.isQualified, false);
  assert.equal(recentRes.entries[0].playerId, 'm');
});

test('lowestScoreWins & tie-breaker rules match across Table Rating and Head-to-Head comparison', () => {
  const durian = makeGame({ id: 'g-durian', name: 'Durian', lowestScoreWins: true });
  const gamesById = new Map<string, BoardGame>([[durian.id, durian]]);

  // Lowest score wins: A=2 (1st), B=5 (2nd), C=12 (3rd)
  const lowSession = makeSession(
    'low-1',
    [
      { id: 'a', score: 2 },
      { id: 'b', score: 5 },
      { id: 'c', score: 12 },
    ],
    { gameId: durian.id, gameName: durian.name, lowestScoreWins: true, winnerIds: [] }
  );

  // Even without explicit winnerIds, getSessionWinners + rating credit A as sole winner
  const ratingRes = calculateTableAdjustedRatings([lowSession], { gamesById });
  assert.equal(ratingRes.byPlayerId.get('a')!.actualWinShares, 1);
  assert.equal(ratingRes.byPlayerId.get('b')!.actualWinShares, 0);
  assert.equal(ratingRes.byPlayerId.get('c')!.actualWinShares, 0);

  // Pairwise H2H respects lowestScoreWins even between 2nd and 3rd place
  assert.equal(compareHeadToHeadInSession(lowSession, 'a', 'b', durian), 'win');
  assert.equal(compareHeadToHeadInSession(lowSession, 'b', 'c', durian), 'win');
  assert.equal(compareHeadToHeadInSession(lowSession, 'c', 'a', durian), 'loss');

  // Tied leading score with tie-breaker winnerIds: A and B both score 50, A wins tie-breaker
  const tieBreakSession = makeSession(
    'tb-1',
    [
      { id: 'a', score: 50, rank: 1, isWinner: true },
      { id: 'b', score: 50, rank: 2, isWinner: false },
      { id: 'c', score: 40, rank: 3, isWinner: false },
    ],
    { winnerIds: ['a'], winnerId: 'a' }
  );

  const tbRating = calculateTableAdjustedRatings([tieBreakSession]);
  assert.equal(tbRating.byPlayerId.get('a')!.actualWinShares, 1);
  assert.equal(tbRating.byPlayerId.get('b')!.actualWinShares, 0);
  assert.equal(compareHeadToHeadInSession(tieBreakSession, 'a', 'b'), 'win');
  assert.equal(compareHeadToHeadInSession(tieBreakSession, 'b', 'a'), 'loss');

  // True tie (no tie-breaker): A and B both score 50, both win
  const trueTieSession = makeSession(
    'tie-1',
    [
      { id: 'a', score: 50, rank: 1, isWinner: true },
      { id: 'b', score: 50, rank: 1, isWinner: true },
      { id: 'c', score: 40, rank: 3, isWinner: false },
    ],
    { winnerIds: ['a', 'b'] }
  );
  assert.equal(compareHeadToHeadInSession(trueTieSession, 'a', 'b'), 'tie');
  assert.equal(compareHeadToHeadInSession(trueTieSession, 'b', 'c'), 'win');
});

test('window filtering: local timezone year boundary (UTC+7 safe), recent20 ordering, and exclusion of draft/in_progress/pending/coop/solo', () => {
  const coopGame = makeGame({ id: 'g-pandemic', name: 'Pandemic', scoringMode: 'coop' });
  const gamesById = new Map<string, BoardGame>([[coopGame.id, coopGame]]);

  const sessions: PlaySession[] = [
    // Explicit +07:00 offset: Dec 31 23:55 vs Jan 1 00:05
    makeSession('y2025-offset', [
      { id: 'a', score: 10, isWinner: true },
      { id: 'b', score: 5 },
    ], { datePlayed: '2025-12-31T23:55:00+07:00', createdAt: '2025-12-31T16:55:00.000Z' }),
    makeSession('y2026-offset', [
      { id: 'a', score: 10, isWinner: true },
      { id: 'b', score: 5 },
    ], { datePlayed: '2026-01-01T00:05:00+07:00', createdAt: '2025-12-31T17:05:00.000Z' }),
    // UTC Z timestamp right after UTC+7 midnight (2025-12-31T17:30:00.000Z = 2026-01-01 00:30 UTC+7)
    makeSession('utc-boundary-after-vn-midnight', [
      { id: 'a', score: 10, isWinner: true },
      { id: 'b', score: 5 },
    ], { datePlayed: '2025-12-31T17:30:00.000Z', createdAt: '2025-12-31T17:30:00.000Z' }),
    // UTC Z timestamp right before UTC+7 midnight (2025-12-31T16:30:00.000Z = 2025-12-31 23:30 UTC+7)
    makeSession('utc-boundary-before-vn-midnight', [
      { id: 'a', score: 10, isWinner: true },
      { id: 'b', score: 5 },
    ], { datePlayed: '2025-12-31T16:30:00.000Z', createdAt: '2025-12-31T16:30:00.000Z' }),
    // Ineligible records that MUST be excluded
    makeSession('draft-1', [
      { id: 'a', score: 99, isWinner: true },
      { id: 'b', score: 1 },
    ], { status: 'draft', datePlayed: '2026-11-20' }),
    makeSession('inprog-1', [
      { id: 'a', score: 99, isWinner: true },
      { id: 'b', score: 1 },
    ], { status: 'in_progress', datePlayed: '2026-11-21' }),
    makeSession('pending-1', [
      { id: 'a' },
      { id: 'b' },
    ], { status: 'completed', scoringMode: 'points', winnerIds: [], winnerId: undefined, datePlayed: '2026-11-22' }),
    makeSession('coop-1', [
      { id: 'a', isWinner: true },
      { id: 'b', isWinner: true },
    ], { gameId: coopGame.id, gameName: coopGame.name, scoringMode: 'coop', coopOutcome: 'won', datePlayed: '2026-11-23' }),
    makeSession('solo-1', [
      { id: 'a', score: 50, isWinner: true },
    ], { datePlayed: '2026-11-24' }),
  ];

  // Add 22 more completed competitive sessions in 2026 to test recent20 slicing & ordering
  for (let i = 1; i <= 22; i += 1) {
    const day = String(i).padStart(2, '0');
    sessions.push(
      makeSession(`m-${i}`, [
        { id: 'a', score: 20, isWinner: true },
        { id: 'b', score: 10 },
      ], {
        datePlayed: `2026-07-${day}`,
        createdAt: `2026-07-${day}T12:00:00.000Z`,
      })
    );
  }

  // Same-day createdAt tie-breaking test (newest createdAt must come first)
  sessions.push(
    makeSession('same-day-early', [
      { id: 'a', score: 20, isWinner: true },
      { id: 'b', score: 10 },
    ], { datePlayed: '2026-08-01', createdAt: '2026-08-01T08:00:00.000Z' }),
    makeSession('same-day-late', [
      { id: 'a', score: 20, isWinner: true },
      { id: 'b', score: 10 },
    ], { datePlayed: '2026-08-01', createdAt: '2026-08-01T21:00:00.000Z' })
  );

  // 1. Year filtering in 2026
  const ref2026 = new Date(2026, 6, 15, 12, 0, 0);
  const yearFiltered = filterCompetitiveSessionsByWindow(sessions, 'year', gamesById, ref2026);
  const yearIds = new Set(yearFiltered.map((s) => s.id));

  assert.equal(yearIds.has('y2025-offset'), false);
  assert.equal(yearIds.has('y2026-offset'), true);
  assert.equal(yearIds.has('utc-boundary-before-vn-midnight'), false);

  // Under TZ=Asia/Ho_Chi_Minh (UTC+7), 2025-12-31T17:30:00.000Z is 2026-01-01 00:30 local -> MUST be in 2026
  const expectedUtcBoundaryIn2026 = new Date('2025-12-31T17:30:00.000Z').getFullYear() === 2026;
  assert.equal(yearIds.has('utc-boundary-after-vn-midnight'), expectedUtcBoundaryIn2026);

  // Ineligible records never appear in any window
  for (const excludedId of ['draft-1', 'inprog-1', 'pending-1', 'coop-1', 'solo-1']) {
    assert.equal(yearIds.has(excludedId), false, `${excludedId} should be excluded`);
  }

  // 2. recent20 ordering: exactly 20 competitive completed sessions, newest first
  const recent20 = filterCompetitiveSessionsByWindow(sessions, 'recent20', gamesById, ref2026);
  assert.equal(recent20.length, 20);
  assert.equal(recent20[0].id, 'same-day-late');
  assert.equal(recent20[1].id, 'same-day-early');
  assert.equal(recent20[2].id, 'm-22');
  assert.equal(recent20[19].id, 'm-5');
});

test('Rivalry Spotlight: Nemesis, Favorite Rival, Closest Rivalry (>=10 preferred, >=5 fallback), and last 5 form oldest->newest', () => {
  const players = [
    makePlayer('me', 'Heo'),
    makePlayer('nem', 'An'),
    makePlayer('fav', 'Binh'),
    makePlayer('close10', 'Chi'),
    makePlayer('close5', 'Dung'),
    makePlayer('short4', 'Em'),
  ];

  const sessions: PlaySession[] = [];
  let seq = 1;
  const pushH2H = (
    oppId: string,
    outcome: 'win' | 'loss' | 'tie',
    datePlayed: string,
    createdAt?: string
  ) => {
    const myScore = outcome === 'win' ? 50 : outcome === 'loss' ? 30 : 40;
    const oppScore = outcome === 'win' ? 30 : outcome === 'loss' ? 50 : 40;
    sessions.push(
      makeSession(
        `r-${seq++}`,
        [
          { id: 'me', name: 'Heo', score: myScore, isWinner: outcome !== 'loss' },
          { id: oppId, name: oppId, score: oppScore, isWinner: outcome !== 'win' },
        ],
        {
          datePlayed,
          createdAt: createdAt ?? `${datePlayed}T12:00:00.000Z`,
          winnerIds: outcome === 'win' ? ['me'] : outcome === 'loss' ? [oppId] : ['me', oppId],
        }
      )
    );
  };

  // short4: 0W - 4L (below threshold of 5 -> must NOT become Nemesis!)
  for (let i = 1; i <= 4; i += 1) {
    pushH2H('short4', 'loss', `2026-01-0${i}`);
  }

  // nem: 1W - 5L (6 plays, 17% H2H -> Nemesis)
  pushH2H('nem', 'win', '2026-02-01');
  for (let i = 2; i <= 6; i += 1) {
    pushH2H('nem', 'loss', `2026-02-0${i}`);
  }

  // fav: 5W - 1L (6 plays, 83% H2H -> Favorite Rival)
  pushH2H('fav', 'loss', '2026-03-01');
  for (let i = 2; i <= 6; i += 1) {
    pushH2H('fav', 'win', `2026-03-0${i}`);
  }

  // close5: 3W - 3L (6 plays, diff=0 -> should NOT beat close10 because close10 has >= 10 plays)
  pushH2H('close5', 'win', '2026-04-01');
  pushH2H('close5', 'loss', '2026-04-02');
  pushH2H('close5', 'win', '2026-04-03');
  pushH2H('close5', 'loss', '2026-04-04');
  pushH2H('close5', 'win', '2026-04-05');
  pushH2H('close5', 'loss', '2026-04-06');

  // close10: 10 plays total -> 5W, 4L, 1T (diff=1).
  // Deliberately insert out-of-order dates so sorting oldest -> newest is tested!
  // Older 5 games: W, L, W, L, W (Jan/May)
  pushH2H('close10', 'win', '2026-05-01');
  pushH2H('close10', 'loss', '2026-05-02');
  pushH2H('close10', 'win', '2026-05-03');
  pushH2H('close10', 'loss', '2026-05-04');
  pushH2H('close10', 'win', '2026-05-05');
  // Last 5 games (inserted shuffled): expected oldest -> newest = ['loss', 'tie', 'win', 'loss', 'win']
  pushH2H('close10', 'win', '2026-05-15', '2026-05-15T20:00:00.000Z'); // #10 (newest)
  pushH2H('close10', 'tie', '2026-05-12', '2026-05-12T12:00:00.000Z'); // #7
  pushH2H('close10', 'loss', '2026-05-14', '2026-05-14T15:00:00.000Z'); // #9
  pushH2H('close10', 'loss', '2026-05-11', '2026-05-11T10:00:00.000Z'); // #6 (oldest of last 5)
  pushH2H('close10', 'win', '2026-05-13', '2026-05-13T18:00:00.000Z'); // #8

  const spotlight = getPlayerRivalrySpotlight('me', sessions, players);

  // Nemesis
  assert.ok(spotlight.nemesis);
  assert.equal(spotlight.nemesis.opponentId, 'nem');
  assert.equal(spotlight.nemesis.wins, 1);
  assert.equal(spotlight.nemesis.losses, 5);
  assert.equal(spotlight.nemesis.sharedPlays, 6);

  // Favorite Rival
  assert.ok(spotlight.favoriteRival);
  assert.equal(spotlight.favoriteRival.opponentId, 'fav');
  assert.equal(spotlight.favoriteRival.wins, 5);
  assert.equal(spotlight.favoriteRival.losses, 1);

  // Closest Rivalry prefers >= 10 plays over 6-play 3-3 tie
  assert.ok(spotlight.closestRivalry);
  assert.equal(spotlight.closestRivalry.opponentId, 'close10');
  assert.equal(spotlight.closestRivalry.usedFallbackThreshold, false);
  assert.equal(spotlight.closestRivalry.wins, 5);
  assert.equal(spotlight.closestRivalry.losses, 4);
  assert.equal(spotlight.closestRivalry.ties, 1);
  assert.deepEqual(
    spotlight.closestRivalry.recentForm.map((f) => f.outcome),
    ['loss', 'tie', 'win', 'loss', 'win']
  );

  // Fallback test: remove close10 sessions -> Closest Rivalry falls back to >= 5 plays and picks close5 (3-3)
  const withoutTen = sessions.filter((s) => !s.players.some((p) => p.playerId === 'close10'));
  const fallbackSpotlight = getPlayerRivalrySpotlight('me', withoutTen, players);
  assert.ok(fallbackSpotlight.closestRivalry);
  assert.equal(fallbackSpotlight.closestRivalry.opponentId, 'close5');
  assert.equal(fallbackSpotlight.closestRivalry.usedFallbackThreshold, true);
  assert.equal(fallbackSpotlight.closestRivalry.absDifferential, 0);

  // Empty state test: player with < 5 shared plays returns nulls without fabricating stats
  const sparseSpotlight = getPlayerRivalrySpotlight('short4', sessions, players);
  assert.equal(sparseSpotlight.nemesis, null);
  assert.equal(sparseSpotlight.favoriteRival, null);
  assert.equal(sparseSpotlight.closestRivalry, null);
  assert.equal(getAllHeadToHeadRecords('short4', sessions, players)[0].sharedPlays, 4);
});
