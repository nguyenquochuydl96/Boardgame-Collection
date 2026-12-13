import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, Player, PlaySession } from '../types';
import {
  computeYearRecap,
  getAvailableRecapYears,
  type RecapGameInput,
  type RecapPlayerInput,
  type RecapSessionInput,
} from './yearRecap';

function makeGame(overrides: Partial<BoardGame> & { id: string; name: string }): BoardGame {
  return {
    thumbnail: `https://example.invalid/${overrides.id}-thumb.jpg`,
    image: `https://example.invalid/${overrides.id}.jpg`,
    description: '',
    minPlayers: 2,
    maxPlayers: 4,
    playingTime: 60,
    yearPublished: 2023,
    status: 'own',
    addedDate: '2025-01-01',
    ...overrides,
  };
}

function makePlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    color: '#E5734F',
    avatar: '🎲',
    createdAt: '2025-01-01',
    ...overrides,
  };
}

function makeCompSession(
  id: string,
  game: BoardGame,
  players: Array<{ id: string; name?: string; score?: number; isWinner: boolean; rank?: number }>,
  overrides: Partial<PlaySession> = {}
): PlaySession {
  const winnerIds = players.filter((p) => p.isWinner).map((p) => p.id);
  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: game.thumbnail,
    datePlayed: '2026-03-15',
    durationMinutes: 60,
    scoringMode: 'points',
    lowestScoreWins: game.lowestScoreWins,
    players: players.map((p) => ({
      playerId: p.id,
      playerName: p.name ?? p.id,
      ...(typeof p.score === 'number' ? { score: p.score } : {}),
      ...(typeof p.rank === 'number' ? { rank: p.rank } : {}),
      isWinner: p.isWinner,
    })),
    winnerIds,
    winnerId: winnerIds[0],
    firstPlayerMethod: 'manual',
    createdAt: overrides.datePlayed || '2026-03-15T20:00:00+07:00',
    ...overrides,
  };
}

function makeCoopSession(
  id: string,
  game: BoardGame,
  players: Array<{ id: string; name?: string }>,
  won: boolean,
  overrides: Partial<PlaySession> = {}
): PlaySession {
  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: game.thumbnail,
    datePlayed: '2026-04-10',
    durationMinutes: 90,
    scoringMode: 'coop',
    isCoop: true,
    coopOutcome: won ? 'won' : 'lost',
    teamScore: won ? 105 : undefined,
    players: players.map((p) => ({
      playerId: p.id,
      playerName: p.name ?? p.id,
      isWinner: won,
    })),
    winnerIds: won ? players.map((p) => p.id) : [],
    firstPlayerMethod: 'manual',
    createdAt: overrides.datePlayed || '2026-04-10T20:00:00+07:00',
    ...overrides,
  };
}

test('1. filters drafts/in-progress/pending sessions, splits Co-op vs Competitive cleanly, and returns null for empty years', () => {
  const gComp = makeGame({ id: 'dune', name: 'Dune: Imperium' });
  const gCoop = makeGame({ id: 'spire', name: 'Slay the Spire', scoringMode: 'coop' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const huy = makePlayer({ id: 'huy', name: 'Anh Huy' });

  const sessions: PlaySession[] = [
    makeCompSession(
      'c-1',
      gComp,
      [
        { id: 'heo', name: 'Heo', score: 12, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 10, isWinner: false },
        { id: 'huy', name: 'Anh Huy', score: 8, isWinner: false },
      ],
      { datePlayed: '2026-02-10', durationMinutes: 75 }
    ),
    makeCoopSession(
      'coop-1',
      gCoop,
      [
        { id: 'heo', name: 'Heo' },
        { id: 'hang', name: 'Hằng' },
      ],
      true,
      { datePlayed: '2026-02-11', durationMinutes: 95 }
    ),
    // Draft (must be excluded)
    makeCompSession(
      'draft-1',
      gComp,
      [
        { id: 'heo', name: 'Heo', score: 99, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 1, isWinner: false },
      ],
      { status: 'draft', datePlayed: '2026-02-12', durationMinutes: 500 }
    ),
    // In progress (must be excluded)
    makeCompSession(
      'prog-1',
      gComp,
      [
        { id: 'heo', name: 'Heo', score: 15, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 5, isWinner: false },
      ],
      { status: 'in_progress', datePlayed: '2026-02-13' }
    ),
    // Pending blank points session (must be excluded by isCompletedResultSession)
    {
      id: 'pending-1',
      status: 'completed',
      gameId: gComp.id,
      gameName: gComp.name,
      gameThumbnail: gComp.thumbnail,
      datePlayed: '2026-02-14',
      scoringMode: 'points',
      players: [
        { playerId: 'heo', playerName: 'Heo', isWinner: false },
        { playerId: 'hang', playerName: 'Hằng', isWinner: false },
      ],
      firstPlayerMethod: 'manual',
      createdAt: '2026-02-14T20:00:00+07:00',
    },
    // Earlier year draft only (2024 should NOT appear in available years)
    makeCompSession(
      'draft-2024',
      gComp,
      [
        { id: 'heo', name: 'Heo', score: 10, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 9, isWinner: false },
      ],
      { status: 'draft', datePlayed: '2024-05-01' }
    ),
  ];

  assert.deepEqual(getAvailableRecapYears(sessions), [2026]);
  assert.equal(computeYearRecap({ sessions, games: [gComp, gCoop], players: [heo, hang, huy], year: 2024 }), null);
  assert.equal(computeYearRecap({ sessions, games: [gComp, gCoop], players: [heo, hang, huy], year: 2025 }), null);

  const recap = computeYearRecap({
    sessions,
    games: [gComp, gCoop],
    players: [heo, hang, huy],
    year: 2026,
    referenceDate: new Date('2026-12-11T12:00:00+07:00'),
  })!;

  assert.ok(recap);
  assert.equal(recap.hero.totalPlays, 2);
  assert.equal(recap.hero.competitivePlays, 1);
  assert.equal(recap.hero.coopPlays, 1);
  assert.equal(recap.hero.totalMinutes, 170);
  assert.equal(recap.hero.distinctPlayDays, 2);
  assert.equal(recap.meta.isCurrentCalendarYear, true);

  const heoRow = recap.players.find((p) => p.playerId === 'heo')!;
  assert.equal(heoRow.totalPlays, 2);
  assert.equal(heoRow.competitivePlays, 1);
  assert.equal(heoRow.coopPlays, 1);
  assert.equal(heoRow.wins, 1);
  assert.equal(heoRow.coopWins, 1);
  assert.equal(heoRow.winRate, 100);
});

test('2. handles New Year timezone boundary deterministically (2025-12-31 vs 2026-01-01)', () => {
  const game = makeGame({ id: 'faraway', name: 'Faraway' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });

  const sessions: PlaySession[] = [
    makeCompSession(
      'ny-1',
      game,
      [
        { id: 'heo', name: 'Heo', score: 65, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 50, isWinner: false },
      ],
      { datePlayed: '2025-12-31' }
    ),
    makeCompSession(
      'ny-2',
      game,
      [
        { id: 'heo', name: 'Heo', score: 70, isWinner: true },
        { id: 'hang', name: 'Hằng', score: 60, isWinner: false },
      ],
      { datePlayed: '2025-12-31T23:45:00+07:00' }
    ),
    makeCompSession(
      'ny-3',
      game,
      [
        { id: 'hang', name: 'Hằng', score: 80, isWinner: true },
        { id: 'heo', name: 'Heo', score: 55, isWinner: false },
      ],
      { datePlayed: '2026-01-01' }
    ),
    makeCompSession(
      'ny-4',
      game,
      [
        { id: 'hang', name: 'Hằng', score: 82, isWinner: true },
        { id: 'heo', name: 'Heo', score: 59, isWinner: false },
      ],
      { datePlayed: '2026-01-01T00:15:00+07:00' }
    ),
  ];

  assert.deepEqual(getAvailableRecapYears(sessions), [2026, 2025]);

  const recap2025 = computeYearRecap({ sessions, games: [game], players: [heo, hang], year: 2025 })!;
  const recap2026 = computeYearRecap({ sessions, games: [game], players: [heo, hang], year: 2026 })!;

  assert.equal(recap2025.hero.totalPlays, 2);
  assert.equal(recap2025.meta.lastSessionDate, '2025-12-31');
  assert.equal(recap2025.rhythm.monthly[11].plays, 2);

  assert.equal(recap2026.hero.totalPlays, 2);
  assert.equal(recap2026.meta.lastSessionDate, '2026-01-01');
  assert.equal(recap2026.rhythm.monthly[0].plays, 2);
});

test('3. applies standard 5% qualification threshold vs early-year fallback (min 3) vs null when too few plays', () => {
  const game = makeGame({ id: 'everdell', name: 'Everdell' });
  const a = makePlayer({ id: 'a', name: 'Alpha' });
  const b = makePlayer({ id: 'b', name: 'Beta' });
  const guest = makePlayer({ id: 'guest', name: 'Guest' });

  // Case A: 200 plays -> standard 5% = 10 plays; Guest has 8 plays with 100% win rate -> disqualified
  const largeSessions: PlaySession[] = [];
  for (let i = 0; i < 192; i += 1) {
    const bWins = i >= 92;
    largeSessions.push(
      makeCompSession(
        `l-${i}`,
        game,
        [
          { id: 'a', name: 'Alpha', score: bWins ? 50 : 70, isWinner: !bWins },
          { id: 'b', name: 'Beta', score: bWins ? 70 : 50, isWinner: bWins },
        ],
        { datePlayed: '2026-05-01' }
      )
    );
  }
  for (let i = 0; i < 8; i += 1) {
    largeSessions.push(
      makeCompSession(
        `g-${i}`,
        game,
        [
          { id: 'guest', name: 'Guest', score: 90, isWinner: true },
          { id: 'a', name: 'Alpha', score: 50, isWinner: false },
          { id: 'b', name: 'Beta', score: 40, isWinner: false },
        ],
        { datePlayed: '2026-05-02' }
      )
    );
  }

  const largeRecap = computeYearRecap({
    sessions: largeSessions,
    games: [game],
    players: [a, b, guest],
    year: 2026,
  })!;
  assert.equal(largeRecap.meta.qualification.minPlaysRequired, 10);
  assert.equal(largeRecap.meta.qualification.usedFallbackThreshold, false);
  assert.equal(largeRecap.meta.qualification.qualifiedPlayerCount, 2);
  assert.equal(largeRecap.awards.mvpTableRating?.playerId, 'b'); // Guest disqualified despite 100%
  assert.equal(largeRecap.awards.mvpTableRating?.winRate, 50);
  assert.equal(largeRecap.players.find((p) => p.playerId === 'guest')!.tableRatingRank, null);

  // Case B: Early-year scenario where 5% of total plays (5) exceeds every player's play count (4)
  const earlySessions: PlaySession[] = [];
  const fiftyPlayers = Array.from({ length: 50 }, (_, idx) =>
    makePlayer({ id: `fp-${idx}`, name: `P${String(idx).padStart(2, '0')}` })
  );
  let idxCounter = 0;
  for (let round = 0; round < 4; round += 1) {
    for (let i = 0; i < 50; i += 2) {
      const p1 = fiftyPlayers[i];
      const p2 = fiftyPlayers[(i + 1 + round * 2) % 50];
      const p1Wins = round < 3; // even-indexed players win more when paired
      earlySessions.push(
        makeCompSession(
          `e-${idxCounter++}`,
          game,
          [
            { id: p1.id, name: p1.name, score: p1Wins ? 60 : 40, isWinner: p1Wins },
            { id: p2.id, name: p2.name, score: p1Wins ? 40 : 60, isWinner: !p1Wins },
          ],
          { datePlayed: '2026-01-20' }
        )
      );
    }
  }

  const earlyRecap = computeYearRecap({
    sessions: earlySessions,
    games: [game],
    players: fiftyPlayers,
    year: 2026,
  })!;
  assert.equal(earlyRecap.hero.competitivePlays, 100);
  assert.equal(earlyRecap.meta.qualification.usedFallbackThreshold, true);
  assert.equal(earlyRecap.meta.qualification.minPlaysRequired, 3);
  assert.ok(earlyRecap.meta.qualification.qualifiedPlayerCount > 0);
  assert.ok(earlyRecap.awards.mvpTableRating !== null);

  // Case C: Too few plays per player (< 3) -> even fallback produces 0 qualified players -> awards return null
  const tinySessions: PlaySession[] = [
    makeCompSession(
      't-1',
      game,
      [
        { id: 'a', name: 'Alpha', score: 20, isWinner: true },
        { id: 'b', name: 'Beta', score: 10, isWinner: false },
      ],
      { datePlayed: '2026-01-05' }
    ),
    makeCompSession(
      't-2',
      game,
      [
        { id: 'b', name: 'Beta', score: 20, isWinner: true },
        { id: 'a', name: 'Alpha', score: 10, isWinner: false },
      ],
      { datePlayed: '2026-01-06' }
    ),
  ];

  const tinyRecap = computeYearRecap({
    sessions: tinySessions,
    games: [game],
    players: [a, b],
    year: 2026,
  })!;
  assert.equal(tinyRecap.meta.qualification.usedFallbackThreshold, true);
  assert.equal(tinyRecap.meta.qualification.minPlaysRequired, 3);
  assert.equal(tinyRecap.meta.qualification.qualifiedPlayerCount, 0);
  assert.equal(tinyRecap.awards.mvpTableRating, null);
  assert.equal(tinyRecap.awards.giantSlayer, null);
  assert.equal(tinyRecap.awards.gameSpecialist, null);
  assert.equal(tinyRecap.awards.risingStar, null);
  assert.equal(tinyRecap.awards.runnerUpRate, null);
});

test('4. breakoutNewGame excludes veteran games from prior years and requires debut in target year with >= 2 plays', () => {
  const veteran = makeGame({ id: 'vet', name: 'Everdell' });
  const newHit = makeGame({ id: 'new-hit', name: 'Flip 7: Vengeance' });
  const oneOffNew = makeGame({ id: 'one-off', name: 'One-Off 2026' });
  const a = makePlayer({ id: 'a', name: 'Alpha' });
  const b = makePlayer({ id: 'b', name: 'Beta' });

  const baseSessions: PlaySession[] = [
    // Veteran debuted in 2025
    makeCompSession(
      'v-2025',
      veteran,
      [
        { id: 'a', score: 60, isWinner: true },
        { id: 'b', score: 50, isWinner: false },
      ],
      { datePlayed: '2025-11-10' }
    ),
    // Played 6 times in 2026 (still NOT breakout!)
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `v-2026-${i}`,
        veteran,
        [
          { id: 'a', score: 60, isWinner: true },
          { id: 'b', score: 50, isWinner: false },
        ],
        { datePlayed: `2026-03-0${i + 1}` }
      )
    ),
  ];

  // If 2026 only has veteran + a 1-play new game, breakoutNewGame must be null
  const noBreakout = computeYearRecap({
    sessions: [
      ...baseSessions,
      makeCompSession(
        'o-1',
        oneOffNew,
        [
          { id: 'a', score: 20, isWinner: true },
          { id: 'b', score: 10, isWinner: false },
        ],
        { datePlayed: '2026-06-01' }
      ),
    ],
    games: [veteran, newHit, oneOffNew],
    players: [a, b],
    year: 2026,
  })!;
  assert.equal(noBreakout.gameSpotlight.gameOfTheYear.gameId, 'vet');
  assert.equal(noBreakout.gameSpotlight.breakoutNewGame, null);

  // Add 3 plays of newHit first appearing in 2026 -> breakoutNewGame picks newHit
  const withBreakout = computeYearRecap({
    sessions: [
      ...baseSessions,
      makeCompSession(
        'n-1',
        newHit,
        [
          { id: 'b', score: 200, isWinner: true },
          { id: 'a', score: 150, isWinner: false },
        ],
        { datePlayed: '2026-04-05' }
      ),
      makeCompSession(
        'n-2',
        newHit,
        [
          { id: 'a', score: 210, isWinner: true },
          { id: 'b', score: 180, isWinner: false },
        ],
        { datePlayed: '2026-04-12' }
      ),
      makeCompSession(
        'n-3',
        newHit,
        [
          { id: 'a', score: 205, isWinner: true },
          { id: 'b', score: 199, isWinner: false },
        ],
        { datePlayed: '2026-04-20' }
      ),
    ],
    games: [veteran, newHit, oneOffNew],
    players: [a, b],
    year: 2026,
  })!;

  assert.equal(withBreakout.gameSpotlight.gameOfTheYear.gameId, 'vet');
  assert.equal(withBreakout.gameSpotlight.breakoutNewGame?.gameId, 'new-hit');
  assert.equal(withBreakout.gameSpotlight.breakoutNewGame?.plays, 3);
  assert.equal(withBreakout.gameSpotlight.breakoutNewGame?.firstPlayedDate, '2026-04-05');
});

test('5. signatureGame & nemesisGame use dynamic yearly threshold (floor 3) and never duplicate the same game', () => {
  const gA = makeGame({ id: 'g-a', name: 'Cryptid' });
  const gB = makeGame({ id: 'g-b', name: 'Brass' });
  const gC = makeGame({ id: 'g-c', name: 'Natera' });
  const p = makePlayer({ id: 'p', name: 'Vũ' });
  const opp = makePlayer({ id: 'opp', name: 'Heo' });

  // Case A: p only has 1 game at >= 3 plays (Cryptid: 1 win / 4 plays = 25% <= 40%), plus 1 play of gB -> avg = round(5/2) = 3
  // signatureGame picks Cryptid, so nemesisGame MUST be null (never duplicate Cryptid)
  const dupGuardSessions: PlaySession[] = [
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `dup-a-${i}`,
        gA,
        [
          { id: 'p', score: i === 0 ? 10 : 5, isWinner: i === 0 },
          { id: 'opp', score: i === 0 ? 5 : 10, isWinner: i !== 0 },
        ],
        { datePlayed: `2026-02-0${i + 1}` }
      )
    ),
    makeCompSession(
      'dup-b-0',
      gB,
      [
        { id: 'p', score: 100, isWinner: true },
        { id: 'opp', score: 90, isWinner: false },
      ],
      { datePlayed: '2026-02-10' }
    ),
  ];

  const dupRecap = computeYearRecap({
    sessions: dupGuardSessions,
    games: [gA, gB, gC],
    players: [p, opp],
    year: 2026,
  })!;
  const pDupRow = dupRecap.players.find((row) => row.playerId === 'p')!;
  assert.equal(pDupRow.signatureGame?.gameId, 'g-a');
  assert.equal(pDupRow.signatureGame?.minPlaysUsed, 3);
  assert.equal(pDupRow.nemesisGame, null);

  // Case B: p plays 15 sessions across 3 games -> personal avg = 5 plays
  // gA: 6 plays, 5 wins (83%); gB: 6 plays, 1 win (17%); gC: 3 plays, 3 wins (100%, below personal avg 5)
  // Expect signatureGame = gA (respects personal avg 5 over 3-play 100% gC), nemesisGame = gB
  const avgSessions: PlaySession[] = [
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `avg-a-${i}`,
        gA,
        [
          { id: 'p', score: i < 5 ? 20 : 5, isWinner: i < 5 },
          { id: 'opp', score: i < 5 ? 5 : 20, isWinner: i >= 5 },
        ],
        { datePlayed: '2026-03-01' }
      )
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `avg-b-${i}`,
        gB,
        [
          { id: 'p', score: i === 0 ? 120 : 70, isWinner: i === 0 },
          { id: 'opp', score: i === 0 ? 70 : 120, isWinner: i !== 0 },
        ],
        { datePlayed: '2026-03-02' }
      )
    ),
    ...Array.from({ length: 3 }, (_, i) =>
      makeCompSession(
        `avg-c-${i}`,
        gC,
        [
          { id: 'p', score: 90, isWinner: true },
          { id: 'opp', score: 60, isWinner: false },
        ],
        { datePlayed: '2026-03-03' }
      )
    ),
  ];

  const avgRecap = computeYearRecap({
    sessions: avgSessions,
    games: [gA, gB, gC],
    players: [p, opp],
    year: 2026,
  })!;
  const pAvgRow = avgRecap.players.find((row) => row.playerId === 'p')!;
  assert.equal(pAvgRow.signatureGame?.gameId, 'g-a');
  assert.equal(pAvgRow.signatureGame?.minPlaysUsed, 5);
  assert.equal(pAvgRow.nemesisGame?.gameId, 'g-b');
  assert.equal(pAvgRow.nemesisGame?.minPlaysUsed, 5);
});

test('6. rivalryOfTheYear & personal opponent highlights enforce >= 5 meetings, 50-50 closeness, and h2hParam', () => {
  const game = makeGame({ id: 'wingspan', name: 'Wingspan' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const loc = makePlayer({ id: 'loc', name: 'Lộc' });

  // Under 5 meetings -> rivalryOfTheYear & opponent highlights must all be null
  const fourMeetings = Array.from({ length: 4 }, (_, i) =>
    makeCompSession(
      `m4-${i}`,
      game,
      [
        { id: 'heo', score: i < 2 ? 90 : 70, isWinner: i < 2 },
        { id: 'hang', score: i < 2 ? 70 : 90, isWinner: i >= 2 },
      ],
      { datePlayed: '2026-04-01' }
    )
  );
  const underRecap = computeYearRecap({
    sessions: fourMeetings,
    games: [game],
    players: [heo, hang, loc],
    year: 2026,
  })!;
  assert.equal(underRecap.rivalryOfTheYear, null);
  assert.equal(underRecap.players[0].favoriteOpponent, null);
  assert.equal(underRecap.players[0].nemesisOpponent, null);

  // Add close rivalry (Heo vs Hang: 3-2) and one-sided rivalry (Heo vs Loc: 5-0)
  const sessions: PlaySession[] = [
    ...fourMeetings,
    makeCompSession(
      'm5-hh',
      game,
      [
        { id: 'heo', score: 95, isWinner: true },
        { id: 'hang', score: 90, isWinner: false },
      ],
      { datePlayed: '2026-04-02' }
    ),
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `hl-${i}`,
        game,
        [
          { id: 'heo', score: 95, isWinner: true },
          { id: 'loc', score: 65, isWinner: false },
        ],
        { datePlayed: '2026-04-03' }
      )
    ),
  ];

  const recap = computeYearRecap({
    sessions,
    games: [game],
    players: [heo, hang, loc],
    year: 2026,
  })!;

  assert.ok(recap.rivalryOfTheYear);
  assert.equal(recap.rivalryOfTheYear.playerA.playerId, 'heo');
  assert.equal(recap.rivalryOfTheYear.playerB.playerId, 'hang');
  assert.equal(recap.rivalryOfTheYear.winsA, 3);
  assert.equal(recap.rivalryOfTheYear.winsB, 2);
  assert.equal(recap.rivalryOfTheYear.totalMeetings, 5);
  assert.equal(recap.rivalryOfTheYear.h2hParam, 'heo,hang');

  const heoRow = recap.players.find((p) => p.playerId === 'heo')!;
  assert.equal(heoRow.favoriteOpponent?.playerId, 'loc'); // 100% > 60%
  assert.equal(heoRow.nemesisOpponent, null); // Heo leads both

  const hangRow = recap.players.find((p) => p.playerId === 'hang')!;
  assert.equal(hangRow.nemesisOpponent?.playerId, 'heo'); // 40% < 50%
  assert.equal(hangRow.favoriteOpponent, null);
});

test('7 & 8. computes vsPreviousYear delta/percentChange and coopFront accurately (and nulls when absent)', () => {
  const gComp = makeGame({ id: 'catan', name: 'Catan' });
  const gCoop = makeGame({ id: 'spirit', name: 'Spirit Island', scoringMode: 'coop' });
  const a = makePlayer({ id: 'a', name: 'Alpha' });
  const b = makePlayer({ id: 'b', name: 'Beta' });

  const sessions2025: PlaySession[] = [
    makeCompSession(
      'p25-1',
      gComp,
      [
        { id: 'a', score: 10, isWinner: true },
        { id: 'b', score: 8, isWinner: false },
      ],
      { datePlayed: '2025-07-01', durationMinutes: 60 }
    ),
    makeCompSession(
      'p25-2',
      gComp,
      [
        { id: 'b', score: 10, isWinner: true },
        { id: 'a', score: 7, isWinner: false },
      ],
      { datePlayed: '2025-07-01', durationMinutes: 40 }
    ),
  ];

  // 2025 has no 2024 and no co-op -> vsPreviousYear === null and coopFront === null
  const recap2025 = computeYearRecap({
    sessions: sessions2025,
    games: [gComp, gCoop],
    players: [a, b],
    year: 2025,
  })!;
  assert.equal(recap2025.hero.vsPreviousYear, null);
  assert.equal(recap2025.gameSpotlight.coopFront, null);

  // 2026: 4 plays (2 comp + 2 co-op), 250 minutes, 3 distinct days vs 2025: 2 plays, 100 minutes, 1 day
  const sessionsAll: PlaySession[] = [
    ...sessions2025,
    makeCompSession(
      'p26-1',
      gComp,
      [
        { id: 'a', score: 10, isWinner: true },
        { id: 'b', score: 6, isWinner: false },
      ],
      { datePlayed: '2026-08-01', durationMinutes: 50 }
    ),
    makeCoopSession('p26-2', gCoop, [{ id: 'a' }, { id: 'b' }], true, {
      datePlayed: '2026-08-02',
      durationMinutes: 100,
    }),
    makeCoopSession('p26-3', gCoop, [{ id: 'a' }, { id: 'b' }], false, {
      datePlayed: '2026-08-03',
      durationMinutes: 100,
    }),
  ];

  const recap2026 = computeYearRecap({
    sessions: sessionsAll,
    games: [gComp, gCoop],
    players: [a, b],
    year: 2026,
  })!;

  assert.deepEqual(recap2026.hero.vsPreviousYear, {
    previousYear: 2025,
    plays: { previous: 2, delta: 1, percentChange: 50 },
    minutes: { previous: 100, delta: 150, percentChange: 150 },
    playDays: { previous: 1, delta: 2, percentChange: 200 },
  });

  assert.deepEqual(recap2026.gameSpotlight.coopFront, {
    totalPlays: 2,
    teamWins: 1,
    teamLosses: 1,
    winRate: 50,
    topCoopGame: {
      gameId: 'spirit',
      name: 'Spirit Island',
      thumbnail: 'https://example.invalid/spirit-thumb.jpg',
      image: 'https://example.invalid/spirit.jpg',
      plays: 2,
      teamWins: 1,
      winRate: 50,
    },
  });
});

test('9. resolves tied rhythm peaks, marathon days, runner-ups, and player awards deterministically', () => {
  const gA = makeGame({ id: 'g-a', name: 'Alpha Game' });
  const gB = makeGame({ id: 'g-b', name: 'Beta Game' });
  const alice = makePlayer({ id: 'p-a', name: 'An' });
  const binh = makePlayer({ id: 'p-b', name: 'Bình' });
  const chi = makePlayer({ id: 'p-c', name: 'Chi' });

  // Perfect symmetry between Alice and Binh in months 1 and 2, except month 2 has higher duration (120m vs 80m)
  // Both Alice and Binh get 2 runner-ups in 3p games and identical streaks & plays -> deterministic name/id tie-break picks 'An'
  const sessions: PlaySession[] = [
    makeCompSession(
      't-1',
      gA,
      [
        { id: 'p-a', name: 'An', score: 30, isWinner: true, rank: 1 },
        { id: 'p-b', name: 'Bình', score: 25, isWinner: false, rank: 2 },
        { id: 'p-c', name: 'Chi', score: 10, isWinner: false, rank: 3 },
      ],
      { datePlayed: '2026-01-10', durationMinutes: 40 }
    ),
    makeCompSession(
      't-2',
      gB,
      [
        { id: 'p-b', name: 'Bình', score: 30, isWinner: true, rank: 1 },
        { id: 'p-a', name: 'An', score: 25, isWinner: false, rank: 2 },
        { id: 'p-c', name: 'Chi', score: 10, isWinner: false, rank: 3 },
      ],
      { datePlayed: '2026-01-10', durationMinutes: 40 }
    ),
    makeCompSession(
      't-3',
      gA,
      [
        { id: 'p-a', name: 'An', score: 30, isWinner: true, rank: 1 },
        { id: 'p-b', name: 'Bình', score: 25, isWinner: false, rank: 2 },
        { id: 'p-c', name: 'Chi', score: 10, isWinner: false, rank: 3 },
      ],
      { datePlayed: '2026-02-20', durationMinutes: 60 }
    ),
    makeCompSession(
      't-4',
      gB,
      [
        { id: 'p-b', name: 'Bình', score: 30, isWinner: true, rank: 1 },
        { id: 'p-a', name: 'An', score: 25, isWinner: false, rank: 2 },
        { id: 'p-c', name: 'Chi', score: 10, isWinner: false, rank: 3 },
      ],
      { datePlayed: '2026-02-20', durationMinutes: 60 }
    ),
  ];

  const recap = computeYearRecap({
    sessions,
    games: [gA, gB],
    players: [chi, binh, alice],
    year: 2026,
  })!;

  assert.equal(recap.rhythm.monthly.length, 12);
  assert.equal(recap.rhythm.peakMonth.month, 2); // 2 plays, 120m > 80m
  assert.equal(recap.rhythm.monthly[1].isPeak, true);
  assert.equal(recap.rhythm.monthly[0].isPeak, false);
  assert.equal(recap.rhythm.marathonDay.date, '2026-02-20');
  assert.equal(recap.awards.runnerUpRate?.playerId, 'p-a');
  assert.equal(recap.awards.runnerUpRate?.runnerUpCount, 2);
  assert.equal(recap.awards.runnerUpRate?.runnerUpRate, 50);
  assert.equal(recap.awards.mvpTableRating?.playerId, 'p-a');
  assert.equal(recap.gameSpotlight.gameOfTheYear.gameId, 'g-a'); // both 2 plays, 100m -> Alpha Game < Beta Game
});

test('10. accepts minimalist PublicSnapshot-compatible fixtures without private Vault fields or type casts', () => {
  const publicGames: RecapGameInput[] = [
    { id: 'g-1', name: 'Ark Nova', thumbnail: 'https://example.invalid/ark.jpg' },
    { id: 'g-2', name: 'Cascadia', lowestScoreWins: false },
  ];

  const publicPlayers: RecapPlayerInput[] = [
    { id: 'u1', name: 'Heo', avatar: '🦊' },
    { id: 'u2', name: 'Hằng', avatar: '🦉' },
  ];

  const publicSessions: RecapSessionInput[] = [
    {
      id: 'pub-1',
      gameId: 'g-1',
      datePlayed: '2026-09-01',
      durationMinutes: 120,
      players: [
        { playerId: 'u1', playerName: 'Heo', score: 112, isWinner: true },
        { playerId: 'u2', playerName: 'Hằng', score: 104, isWinner: false },
      ],
    },
    {
      id: 'pub-2',
      gameId: 'g-1',
      datePlayed: '2026-09-02',
      durationMinutes: 110,
      players: [
        { playerId: 'u1', playerName: 'Heo', score: 98, isWinner: true },
        { playerId: 'u2', playerName: 'Hằng', score: 92, isWinner: false },
      ],
    },
    {
      id: 'pub-3',
      gameId: 'g-2',
      datePlayed: '2026-09-03',
      durationMinutes: 25,
      players: [
        { playerId: 'u1', playerName: 'Heo', score: 4, isWinner: true },
        { playerId: 'u2', playerName: 'Hằng', score: 2, isWinner: false },
      ],
    },
  ];

  const recap = computeYearRecap({
    sessions: publicSessions,
    games: publicGames,
    players: publicPlayers,
    year: 2026,
    referenceDate: new Date('2026-12-11T00:00:00+07:00'),
  })!;

  assert.ok(recap);
  assert.equal(recap.hero.totalPlays, 3);
  assert.equal(recap.hero.totalMinutes, 255);
  assert.equal(recap.players[0].longestWinStreak, 3);
  assert.equal(recap.awards.runnerUpRate?.playerId, 'u2');
  assert.equal(recap.awards.runnerUpRate?.runnerUpCount, 3);
  assert.equal(recap.awards.runnerUpRate?.runnerUpRate, 100);
  assert.equal(recap.gameSpotlight.breakoutNewGame?.gameId, 'g-1');
  assert.equal(recap.players[0].attendanceRate, 100);
});

test('11. computes Giant Slayer (H2H vs MVP >= 5) and Game Specialist (>= 5 plays) with clean null fallbacks', () => {
  const gAlpha = makeGame({ id: 'dune', name: 'Dune: Imperium' });
  const gBeta = makeGame({ id: 'ark', name: 'Ark Nova' });
  const gCoop = makeGame({ id: 'spire', name: 'Slay the Spire', scoringMode: 'coop' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const loc = makePlayer({ id: 'loc', name: 'Lộc' });
  const huy = makePlayer({ id: 'huy', name: 'Anh Huy' });

  // Under 5 meetings vs MVP and under 5 plays on any game -> giantSlayer & gameSpecialist must be null
  const sparseSessions: PlaySession[] = [
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `sp-${i}`,
        gAlpha,
        [
          { id: 'heo', name: 'Heo', score: i < 3 ? 12 : 9, isWinner: i < 3 },
          { id: 'loc', name: 'Lộc', score: i < 3 ? 10 : 12, isWinner: i >= 3 },
          { id: 'hang', name: 'Hằng', score: 8, isWinner: false },
        ],
        { datePlayed: '2026-03-01' }
      )
    ),
    // Co-op game with 6 wins MUST NOT count toward competitive Game Specialist
    ...Array.from({ length: 6 }, (_, i) =>
      makeCoopSession(`coop-sp-${i}`, gCoop, [{ id: 'loc' }, { id: 'hang' }], true, {
        datePlayed: '2026-03-02',
      })
    ),
  ];

  const sparseRecap = computeYearRecap({
    sessions: sparseSessions,
    games: [gAlpha, gBeta, gCoop],
    players: [heo, hang, loc, huy],
    year: 2026,
  })!;
  assert.equal(sparseRecap.awards.mvpTableRating?.playerId, 'heo');
  assert.equal(sparseRecap.awards.giantSlayer, null);
  assert.equal(sparseRecap.awards.gameSpecialist, null);

  // Full scenario:
  // - Heo dominates 12 3p Dune games against Loc & Huy -> establishes Heo cleanly as MVP (~2.00x+ Table Rating)
  // - Hang meets Heo 5 times on Ark Nova: wins 4, loses 1 (80% vs MVP) -> Giant Slayer
  // - Loc plays 5 2p Ark Nova games vs Huy and wins all 5 (100%) -> Game Specialist
  const fullSessions: PlaySession[] = [
    // Heo wins 10/12 3p Dune games against Loc and Huy (~1.69x > Hang's 1.60x) -> Heo is MVP without 100% game sweep
    ...Array.from({ length: 12 }, (_, i) => {
      const huyWins = i >= 10;
      return makeCompSession(
        `mvp-d-${i}`,
        gAlpha,
        [
          { id: 'heo', name: 'Heo', score: huyWins ? 11 : 15, isWinner: !huyWins },
          { id: 'loc', name: 'Lộc', score: 10, isWinner: false },
          { id: 'huy', name: 'Anh Huy', score: huyWins ? 16 : 8, isWinner: huyWins },
        ],
        { datePlayed: '2026-04-01' }
      );
    }),
    // Hang plays 5 2p Ark Nova games vs Heo: Hang wins 4, Heo wins 1 -> Hang 80% vs MVP!
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `gs-h-${i}`,
        gBeta,
        [
          { id: 'hang', name: 'Hằng', score: i < 4 ? 110 : 80, isWinner: i < 4 },
          { id: 'heo', name: 'Heo', score: i < 4 ? 85 : 105, isWinner: i >= 4 },
        ],
        { datePlayed: '2026-04-05' }
      )
    ),
    // Loc plays 5 2p Ark Nova games vs Huy and wins all 5 (100%) -> Game Specialist!
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `spec-l-${i}`,
        gBeta,
        [
          { id: 'loc', name: 'Lộc', score: 120, isWinner: true },
          { id: 'huy', name: 'Anh Huy', score: 90, isWinner: false },
        ],
        { datePlayed: '2026-04-10' }
      )
    ),
  ];

  const fullRecap = computeYearRecap({
    sessions: fullSessions,
    games: [gAlpha, gBeta, gCoop],
    players: [heo, hang, loc, huy],
    year: 2026,
  })!;

  assert.equal(fullRecap.awards.mvpTableRating?.playerId, 'heo');
  assert.equal(fullRecap.awards.giantSlayer?.playerId, 'hang');
  assert.equal(fullRecap.awards.giantSlayer?.mvpPlayerId, 'heo');
  assert.equal(fullRecap.awards.giantSlayer?.mvpName, 'Heo');
  assert.equal(fullRecap.awards.giantSlayer?.winsVsMvp, 4);
  assert.equal(fullRecap.awards.giantSlayer?.lossesVsMvp, 1);
  assert.equal(fullRecap.awards.giantSlayer?.tiesVsMvp, 0);
  assert.equal(fullRecap.awards.giantSlayer?.totalVsMvp, 5);
  assert.equal(fullRecap.awards.giantSlayer?.winRateVsMvp, 80);

  assert.equal(fullRecap.awards.gameSpecialist?.playerId, 'loc');
  assert.equal(fullRecap.awards.gameSpecialist?.gameId, 'ark');
  assert.equal(fullRecap.awards.gameSpecialist?.gameName, 'Ark Nova');
  assert.equal(fullRecap.awards.gameSpecialist?.thumbnail, 'https://example.invalid/ark-thumb.jpg');
  assert.equal(fullRecap.awards.gameSpecialist?.image, 'https://example.invalid/ark.jpg');
  assert.equal(fullRecap.awards.gameSpecialist?.wins, 5);
  assert.equal(fullRecap.awards.gameSpecialist?.plays, 5);
  assert.equal(fullRecap.awards.gameSpecialist?.winRate, 100);
});

test('12. computes Rising Star across year - 1 vs year and handles null when no prior year or no improvement', () => {
  const game = makeGame({ id: 'terra', name: 'Terraforming Mars' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const loc = makePlayer({ id: 'loc', name: 'Lộc' });
  const rook = makePlayer({ id: 'rook', name: 'Rookie' });

  // 2025: Heo wins 5/6 (strong), Loc wins 1/6 (low rating), Hang wins 0/6 (no wins in 2025), Rookie has 1 play (unqualified in 2025)
  const sessions2025: PlaySession[] = [
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `r25-h-${i}`,
        game,
        [
          { id: 'heo', score: 90, isWinner: true },
          { id: 'loc', score: 75, isWinner: false },
          { id: 'hang', score: 65, isWinner: false },
        ],
        { datePlayed: '2025-06-01' }
      )
    ),
    makeCompSession(
      'r25-l-0',
      game,
      [
        { id: 'loc', score: 95, isWinner: true },
        { id: 'heo', score: 85, isWinner: false },
        { id: 'hang', score: 70, isWinner: false },
      ],
      { datePlayed: '2025-06-02' }
    ),
    makeCompSession(
      'r25-rook-0',
      game,
      [
        { id: 'heo', score: 88, isWinner: true },
        { id: 'rook', score: 60, isWinner: false },
      ],
      { datePlayed: '2025-06-03' }
    ),
  ];

  // In 2025 (first year), risingStar MUST be null
  const recap2025 = computeYearRecap({
    sessions: sessions2025,
    games: [game],
    players: [heo, hang, loc, rook],
    year: 2025,
  })!;
  assert.equal(recap2025.awards.risingStar, null);

  // 2026: Rookie wins all 5/5 (would have huge delta if allowed, but was UNQUALIFIED in 2025!)
  // Loc improves from 1/6 (0.50x in 2025) to winning 4/6 in 2026 -> huge positive delta
  // Hang also wins 1/6 in 2026 (0 -> 0.50x)
  // Expect Loc vs Hang: Loc wins 4/6 -> rating 2.00 vs 0.50 = +1.50; Hang 1/6 -> 0.50 - 0 = +0.50
  const sessionsAll: PlaySession[] = [
    ...sessions2025,
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `r26-l-${i}`,
        game,
        [
          { id: 'loc', score: 99, isWinner: true },
          { id: 'heo', score: 80, isWinner: false },
          { id: 'hang', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-07-01' }
      )
    ),
    makeCompSession(
      'r26-h-0',
      game,
      [
        { id: 'heo', score: 99, isWinner: true },
        { id: 'loc', score: 80, isWinner: false },
        { id: 'hang', score: 70, isWinner: false },
      ],
      { datePlayed: '2026-07-02' }
    ),
    makeCompSession(
      'r26-g-0',
      game,
      [
        { id: 'hang', score: 99, isWinner: true },
        { id: 'heo', score: 80, isWinner: false },
        { id: 'loc', score: 70, isWinner: false },
      ],
      { datePlayed: '2026-07-03' }
    ),
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `r26-rook-${i}`,
        game,
        [
          { id: 'rook', score: 110, isWinner: true },
          { id: 'heo', score: 60, isWinner: false },
        ],
        { datePlayed: '2026-07-04' }
      )
    ),
  ];

  const recap2026 = computeYearRecap({
    sessions: sessionsAll,
    games: [game],
    players: [heo, hang, loc, rook],
    year: 2026,
  })!;

  assert.ok(recap2026.awards.risingStar);
  assert.equal(recap2026.awards.risingStar.playerId, 'loc'); // Rookie excluded for not qualifying in 2025
  assert.equal(recap2026.awards.risingStar.previousYear, 2025);
  assert.ok(recap2026.awards.risingStar.delta > 1);
  assert.equal(
    recap2026.awards.risingStar.value,
    recap2026.awards.risingStar.delta
  );
  assert.ok(recap2026.awards.risingStar.currentRating > recap2026.awards.risingStar.previousRating);

  // If 2026 had zero improvement for everyone vs 2025 (identical results), risingStar must be null
  const flatSessions: PlaySession[] = [
    ...sessions2025,
    ...sessions2025.map((s) => ({
      ...s,
      id: `flat-${s.id}`,
      datePlayed: s.datePlayed.replace('2025-', '2026-'),
    })),
  ];
  const flatRecap = computeYearRecap({
    sessions: flatSessions,
    games: [game],
    players: [heo, hang, loc, rook],
    year: 2026,
  })!;
  assert.equal(flatRecap.awards.risingStar, null);
});

test('13. runnerUpRate uses scoredCompetitivePlays (ignores win-only games) and qualifies strictly', () => {
  const scoredGame = makeGame({ id: 'scored', name: 'Wingspan' });
  const winOnlyGame = makeGame({ id: 'winonly', name: 'Secret Hitler', scoringMode: 'win_only' });
  const a = makePlayer({ id: 'a', name: 'Alpha' });
  const b = makePlayer({ id: 'b', name: 'Beta' });
  const c = makePlayer({ id: 'c', name: 'Gamma' });
  const guest = makePlayer({ id: 'guest', name: 'Guest' });

  // Build 40 sessions total -> minPlaysRequired = max(5, round(40*0.05)) = 5, except keep Guest at 2 plays (both 2nd place = 100%, must be disqualified!)
  // Alpha plays 10 scored games (gets 5 runner-ups = 50%) PLUS 10 win_only games (ignored in denominator -> still 50%, not 25%!)
  // Beta plays 10 scored games (gets 3 runner-ups = 30%)
  const sessions: PlaySession[] = [
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `sr-a2-${i}`,
        scoredGame,
        [
          { id: 'c', score: 100, isWinner: true },
          { id: 'a', score: 90, isWinner: false },
          { id: 'b', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-08-01' }
      )
    ),
    ...Array.from({ length: 3 }, (_, i) =>
      makeCompSession(
        `sr-b2-${i}`,
        scoredGame,
        [
          { id: 'a', score: 100, isWinner: true },
          { id: 'b', score: 90, isWinner: false },
          { id: 'c', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-08-02' }
      )
    ),
    ...Array.from({ length: 2 }, (_, i) =>
      makeCompSession(
        `sr-c2-${i}`,
        scoredGame,
        [
          { id: 'b', score: 100, isWinner: true },
          { id: 'c', score: 90, isWinner: false },
          { id: 'a', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-08-03' }
      )
    ),
    // 10 win-only games involving Alpha and Beta (win-only should NOT dilute scoredCompetitivePlays)
    ...Array.from({ length: 10 }, (_, i) =>
      makeCompSession(
        `wo-${i}`,
        winOnlyGame,
        [
          { id: 'c', isWinner: true },
          { id: 'a', isWinner: false },
          { id: 'b', isWinner: false },
        ],
        { scoringMode: 'win_only', datePlayed: '2026-08-04' }
      )
    ),
    // Guest gets 2/2 runner-ups (100%) across 2 plays -> disqualified (< 5)
    ...Array.from({ length: 2 }, (_, i) =>
      makeCompSession(
        `g-ru-${i}`,
        scoredGame,
        [
          { id: 'c', score: 100, isWinner: true },
          { id: 'guest', score: 90, isWinner: false },
        ],
        { datePlayed: '2026-08-05' }
      )
    ),
  ];

  const recap = computeYearRecap({
    sessions,
    games: [scoredGame, winOnlyGame],
    players: [a, b, c, guest],
    year: 2026,
  })!;

  assert.equal(recap.awards.runnerUpRate?.playerId, 'a');
  assert.equal(recap.awards.runnerUpRate?.runnerUpCount, 5);
  assert.equal(recap.awards.runnerUpRate?.plays, 10); // excludes the 10 win-only plays
  assert.equal(recap.awards.runnerUpRate?.runnerUpRate, 50);
  assert.equal(recap.awards.runnerUpRate?.value, 50);
});

test('14. computes dramaAwards (iceAge, cursedTitle tie-break, firstPlayerCurse) and returns nulls when absent', () => {
  const gA = makeGame({ id: 'cursed-a', name: 'Brass: Birmingham' });
  const gB = makeGame({ id: 'cursed-b', name: 'Scythe' });
  const gCoop = makeGame({ id: 'coop-g', name: 'Pandemic', scoringMode: 'coop' });
  const p1 = makePlayer({ id: 'p1', name: 'Huy' });
  const p2 = makePlayer({ id: 'p2', name: 'Hằng' });
  const p3 = makePlayer({ id: 'p3', name: 'Lộc' });

  // Under minimum thresholds (max winless streak = 2, max per-game plays = 4, no firstPlayerId)
  const tinySessions: PlaySession[] = [
    ...Array.from({ length: 2 }, (_, i) =>
      makeCompSession(
        `tiny-${i}`,
        gA,
        [
          { id: 'p1', score: 80, isWinner: true },
          { id: 'p2', score: 60, isWinner: false },
          { id: 'p3', score: 40, isWinner: false },
        ],
        { datePlayed: `2026-01-0${i + 1}` }
      )
    ),
    makeCoopSession('tiny-coop', gCoop, [{ id: 'p2' }, { id: 'p3' }], false, {
      datePlayed: '2026-01-05',
    }),
  ];
  const tinyRecap = computeYearRecap({
    sessions: tinySessions,
    games: [gA, gB, gCoop],
    players: [p1, p2, p3],
    year: 2026,
  })!;
  assert.equal(tinyRecap.dramaAwards.iceAge, null);
  assert.equal(tinyRecap.dramaAwards.cursedTitle, null);
  assert.equal(tinyRecap.dramaAwards.heartbreaker, null);
  assert.equal(tinyRecap.dramaAwards.firstPlayerCurse, null);
  assert.equal(tinyRecap.dramaAwards.woodenSpoon, null);

  // Full drama scenario:
  // - p3 has 0/11 on Brass (0%) and p2 has 0/5 on Scythe (0%) -> cursedTitle MUST pick p3 0/11 over p2 0/5!
  // - p3 loses 6 straight games from 2026-02-01..2026-02-11 (plus 5 more = 11 straight!) -> Ice Age
  // - Absent firstPlayerId when PublicSnapshot strips it vs present when provided:
  const dramaSessions: PlaySession[] = [
    // 6 Brass 3p plays: p1 starts first 6 times and loses 5 of them to p2 (so p1 has 5/6 = 83% loss when first!)
    // p3 loses all 6 (and 5 more against p2 = 0/11 on Brass!)
    ...Array.from({ length: 6 }, (_, i) => {
      const p1Wins = i === 5;
      return makeCompSession(
        `dr-b-${i}`,
        gA,
        [
          { id: 'p1', score: p1Wins ? 140 : 120, isWinner: p1Wins },
          { id: 'p2', score: p1Wins ? 110 : 135, isWinner: !p1Wins },
          { id: 'p3', score: 90, isWinner: false },
        ],
        {
          datePlayed: `2026-02-0${i + 1}`,
          firstPlayerId: 'p1',
        }
      );
    }),
    // 5 more 2p Brass plays where p1 beats p3 (gives p3 0/11 on Brass, and 11-game Ice Age!)
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `dr-b2-${i}`,
        gA,
        [
          { id: 'p1', score: 130, isWinner: true },
          { id: 'p3', score: 95, isWinner: false },
        ],
        {
          datePlayed: `2026-02-${String(10 + i).padStart(2, '0')}`,
          firstPlayerId: 'p3', // p3 goes first 5 times and loses all 5 -> 5/5 = 100% > p1's 5/6 (83%)!
        }
      )
    ),
    // p2 goes 0/5 on Scythe vs p1
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `dr-s-${i}`,
        gB,
        [
          { id: 'p1', score: 85, isWinner: true },
          { id: 'p2', score: 65, isWinner: false },
        ],
        {
          datePlayed: `2026-03-0${i + 1}`,
        }
      )
    ),
  ];

  const dramaRecap = computeYearRecap({
    sessions: dramaSessions,
    games: [gA, gB, gCoop],
    players: [p1, p2, p3],
    year: 2026,
  })!;

  assert.equal(dramaRecap.dramaAwards.iceAge?.playerId, 'p3');
  assert.equal(dramaRecap.dramaAwards.iceAge?.streakLength, 11);
  assert.equal(dramaRecap.dramaAwards.iceAge?.startDate, '2026-02-01');
  assert.equal(dramaRecap.dramaAwards.iceAge?.endDate, '2026-02-14');

  assert.equal(dramaRecap.dramaAwards.cursedTitle?.playerId, 'p3');
  assert.equal(dramaRecap.dramaAwards.cursedTitle?.gameId, 'cursed-a');
  assert.equal(dramaRecap.dramaAwards.cursedTitle?.wins, 0);
  assert.equal(dramaRecap.dramaAwards.cursedTitle?.plays, 11);
  assert.equal(dramaRecap.dramaAwards.cursedTitle?.winRate, 0);
  assert.equal(
    dramaRecap.dramaAwards.cursedTitle?.thumbnail,
    'https://example.invalid/cursed-a-thumb.jpg'
  );

  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.playerId, 'p3');
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.lossesWhenFirst, 5);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.firstPlayerStarts, 5);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.lossRate, 100);
});

test('15. computes heartbreaker (lowestScoreWins + 0-pt tie-break loss) and woodenSpoon (3+p only, skips all-tied & 2p)', () => {
  const highGame = makeGame({ id: 'high', name: 'Ark Nova', lowestScoreWins: false });
  const lowGame = makeGame({ id: 'low', name: 'Flip Golf', lowestScoreWins: true });
  const winOnlyGame = makeGame({ id: 'wo', name: 'Secret Hitler', scoringMode: 'win_only' });
  const p1 = makePlayer({ id: 'p1', name: 'An' });
  const p2 = makePlayer({ id: 'p2', name: 'Bình' });
  const p3 = makePlayer({ id: 'p3', name: 'Chi' });
  const guest = makePlayer({ id: 'guest', name: 'Guest' });

  const sessions: PlaySession[] = [
    // Five 3p scored games (plus 1 low-score + 1 all-tied 3p + 2p games + win-only):
    // 1) High-wins tie-break 0-pt loss: p1 wins 100, p2 loses tie-break with 100 (margin 0 -> heartbreak!), p3 is 70 (last)
    makeCompSession(
      'hb-1',
      highGame,
      [
        { id: 'p1', score: 100, isWinner: true },
        { id: 'p2', score: 100, isWinner: false },
        { id: 'p3', score: 70, isWinner: false },
      ],
      { datePlayed: '2026-05-01' }
    ),
    // 2) Low-wins narrow loss by 2 points: p1 wins with 10, p2 loses with 12 (margin = 2 -> heartbreak!), p3 is 25 (last!)
    makeCompSession(
      'hb-2',
      lowGame,
      [
        { id: 'p1', score: 10, isWinner: true },
        { id: 'p2', score: 12, isWinner: false },
        { id: 'p3', score: 25, isWinner: false },
      ],
      { datePlayed: '2026-05-02' }
    ),
    // 3) High-wins narrow loss by 1 point: p1 wins 95, p2 loses 94 (margin = 1 -> heartbreak on Ark Nova!), p3 is 60 (last!)
    makeCompSession(
      'hb-3',
      highGame,
      [
        { id: 'p1', score: 95, isWinner: true },
        { id: 'p2', score: 94, isWinner: false },
        { id: 'p3', score: 60, isWinner: false },
      ],
      { datePlayed: '2026-05-03' }
    ),
    // 4) Low-wins comfortable margin (5 pts): p2 wins 10, p1 is 15 (no heartbreak), p3 is 30 (last!)
    makeCompSession(
      'hb-4',
      lowGame,
      [
        { id: 'p2', score: 10, isWinner: true },
        { id: 'p1', score: 15, isWinner: false },
        { id: 'p3', score: 30, isWinner: false },
      ],
      { datePlayed: '2026-05-04' }
    ),
    // 5) 3p all-tied game (scores 50, 50, 50) -> MUST be skipped by woodenSpoon!
    makeCompSession(
      'hb-tie',
      highGame,
      [
        { id: 'p1', score: 50, isWinner: true },
        { id: 'p2', score: 50, isWinner: true },
        { id: 'p3', score: 50, isWinner: true },
      ],
      { datePlayed: '2026-05-05' }
    ),
    // 6) One more 3p scored game so p1, p2, p3 each have 5 non-all-tied 3+p plays (p3 finishes last 4/5!)
    makeCompSession(
      'hb-5',
      highGame,
      [
        { id: 'p3', score: 99, isWinner: true },
        { id: 'p1', score: 85, isWinner: false },
        { id: 'p2', score: 75, isWinner: false },
      ],
      { datePlayed: '2026-05-06' }
    ),
    // 7) 2p games where Guest loses last 3/3 times and by 1 point -> MUST NOT win heartbreaker or woodenSpoon (both unqualified AND 2p!)
    ...Array.from({ length: 3 }, (_, i) =>
      makeCompSession(
        `g-2p-${i}`,
        highGame,
        [
          { id: 'p1', score: 80, isWinner: true },
          { id: 'guest', score: 79, isWinner: false },
        ],
        { datePlayed: '2026-05-07' }
      )
    ),
    // 8) Win-only session MUST NOT count toward scoredPlays for heartbreaker or eligible3PlusPlays for woodenSpoon
    makeCompSession(
      'wo-1',
      winOnlyGame,
      [
        { id: 'p1', isWinner: true },
        { id: 'p2', isWinner: false },
        { id: 'p3', isWinner: false },
      ],
      { scoringMode: 'win_only', datePlayed: '2026-05-08' }
    ),
  ];

  const recap = computeYearRecap({
    sessions,
    games: [highGame, lowGame, winOnlyGame],
    players: [p1, p2, p3, guest],
    year: 2026,
  })!;

  // p2 played 5 eligible scored sessions (hb-tie has all winners, so 0 non-winners -> excluded from scoredPlays cleanly? Wait: winnerIds.size < uniqueSeats.length excludes hb-tie and wo-1!)
  // Wait: p2 had 3 heartbreaks (hb-1 margin 0, hb-2 margin 2, hb-3 margin 1) across 5 scored plays = 60%, mostPainfulGameName = 'Ark Nova' (2 on Ark Nova > 1 on Flip Golf)
  assert.equal(recap.dramaAwards.heartbreaker?.playerId, 'p2');
  assert.equal(recap.dramaAwards.heartbreaker?.heartbreakCount, 3);
  assert.equal(recap.dramaAwards.heartbreaker?.scoredPlays, 5);
  assert.equal(recap.dramaAwards.heartbreaker?.heartbreakRate, 60);
  assert.equal(recap.dramaAwards.heartbreaker?.mostPainfulGameName, 'Ark Nova');

  // p3 finished last in hb-1, hb-2, hb-3, hb-4 = 4 out of 5 non-all-tied 3+p plays = 80%
  assert.equal(recap.dramaAwards.woodenSpoon?.playerId, 'p3');
  assert.equal(recap.dramaAwards.woodenSpoon?.lastPlaceCount, 4);
  assert.equal(recap.dramaAwards.woodenSpoon?.eligible3PlusPlays, 5);
  assert.equal(recap.dramaAwards.woodenSpoon?.lastPlaceRate, 80);
});
