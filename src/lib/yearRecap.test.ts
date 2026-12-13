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
  assert.equal(tinyRecap.awards.risingStar, null);
  assert.equal(tinyRecap.awards.secretWeapon, null);
  assert.equal(tinyRecap.awards.bossHunter, null);
  assert.equal(tinyRecap.awards.bigTableAce, null);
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
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.playerId, 'p-a');
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpCount, 2);
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpRate, 50);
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
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.playerId, 'u2');
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpCount, 3);
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpRate, 100);
  assert.equal(recap.gameSpotlight.breakoutNewGame?.gameId, 'g-1');
  assert.equal(recap.players[0].attendanceRate, 100);
});

test('11. computes Secret Weapon (surgeRatio), Boss Hunter (chronological streak breaks), and Big-Table Ace (5+p rating) with clean null fallbacks', () => {
  const gAlpha = makeGame({ id: 'dune', name: 'Dune: Imperium' });
  const gBeta = makeGame({ id: 'ark', name: 'Ark Nova' });
  const gBig = makeGame({ id: 'hit', name: 'Secret Hitler' });
  const gCoop = makeGame({ id: 'spire', name: 'Slay the Spire', scoringMode: 'coop' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const loc = makePlayer({ id: 'loc', name: 'Lộc' });
  const huy = makePlayer({ id: 'huy', name: 'Anh Huy' });
  const quyen = makePlayer({ id: 'quyen', name: 'Chị Quyên' });

  // Under minimum thresholds: no >= 5 plays on any comp game, no >= 2 streaks ended, no 5p games
  const sparseSessions: PlaySession[] = [
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `sp-${i}`,
        gAlpha,
        [
          { id: 'heo', name: 'Heo', score: i < 2 ? 12 : 9, isWinner: i < 2 },
          { id: 'loc', name: 'Lộc', score: i >= 2 ? 12 : 9, isWinner: i >= 2 },
          { id: 'hang', name: 'Hằng', score: 8, isWinner: false },
        ],
        { datePlayed: `2026-03-0${i + 1}` }
      )
    ),
    // Co-op game with 6 wins MUST NOT count toward Secret Weapon or Boss Hunter
    ...Array.from({ length: 6 }, (_, i) =>
      makeCoopSession(`coop-sp-${i}`, gCoop, [{ id: 'loc' }, { id: 'hang' }], true, {
        datePlayed: '2026-03-06',
      })
    ),
  ];

  const sparseRecap = computeYearRecap({
    sessions: sparseSessions,
    games: [gAlpha, gBeta, gBig, gCoop],
    players: [heo, hang, loc, huy, quyen],
    year: 2026,
  })!;
  assert.equal(sparseRecap.awards.secretWeapon, null);
  // sp-2 broke Heo's 2-game win streak so Loc got 1 bossKill in 4 plays -> bossHunter works when qualified; bigTableAce is null
  assert.equal(sparseRecap.awards.bossHunter?.playerId, 'loc');
  assert.equal(sparseRecap.awards.bossHunter?.bossKills, 1);
  assert.equal(sparseRecap.awards.bigTableAce, null);

  // Full scenario:
  // 1) In 6 2p Dune games: Heo wins games 0,1 (gets streak=2), then Hang beats Heo in game 2 (+1 bossKill) and wins game 3 (streak=2),
  //    then Huy wins game 4 beating Hang (+1 bossKill) and beats Hang in game 5? Let's make multi-hot-loser table!
  // 2) Loc loses 10/10 on Dune against Hang (gives Loc low ownTableRating ~0.40x) BUT wins 4/5 2p Ark Nova games vs Huy (gameTableRating=1.60x -> surgeRatio ~4.0x!)
  // 3) In 5 5-player Secret Hitler games, Quyen wins 3/5 (5*3/5 = 3.00x bigTableRating!) while also being qualified overall
  const fullSessions: PlaySession[] = [
    // Heo wins 3 straight 2p Dune games vs Huy (dates 04-01..04-03) -> Heo activeWinStreak = 3
    ...Array.from({ length: 3 }, (_, i) =>
      makeCompSession(
        `bh-heo-${i}`,
        gAlpha,
        [
          { id: 'heo', score: 15, isWinner: true },
          { id: 'huy', score: 10, isWinner: false },
        ],
        { datePlayed: `2026-04-0${i + 1}` }
      )
    ),
    // Hang wins 2 straight 2p Dune games vs Huy (dates 04-04..04-05) -> Hang activeWinStreak = 2
    ...Array.from({ length: 2 }, (_, i) =>
      makeCompSession(
        `bh-hang-${i}`,
        gAlpha,
        [
          { id: 'hang', score: 16, isWinner: true },
          { id: 'huy', score: 9, isWinner: false },
        ],
        { datePlayed: `2026-04-0${4 + i}` }
      )
    ),
    // On 04-06, 3p game with BOTH Heo (streak=3) and Hang (streak=2) losing to Quyen -> Quyen snaps TWO >=2 streaks (+2 bossKills in 1 game!)
    makeCompSession(
      'bh-quyen-snaps-2',
      gAlpha,
      [
        { id: 'quyen', score: 20, isWinner: true },
        { id: 'heo', score: 14, isWinner: false },
        { id: 'hang', score: 12, isWinner: false },
      ],
      { datePlayed: '2026-04-06' }
    ),
    // Loc loses 10 2p Dune games to Hang (gives Loc low ownTableRating; gives Hang high rating -> MVP)
    ...Array.from({ length: 10 }, (_, i) =>
      makeCompSession(
        `sw-loss-${i}`,
        gAlpha,
        [
          { id: 'hang', score: 18, isWinner: true },
          { id: 'loc', score: 8, isWinner: false },
        ],
        { datePlayed: `2026-04-${String(10 + i).padStart(2, '0')}` }
      )
    ),
    // Loc wins 4/5 2p Ark Nova games vs Huy (Loc Ark Rating = 1.60x; own rating = (4*2)/15 = 0.53x -> surgeRatio = 3.00x!)
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `sw-ark-${i}`,
        gBeta,
        [
          { id: 'loc', score: i < 4 ? 120 : 80, isWinner: i < 4 },
          { id: 'huy', score: i < 4 ? 90 : 115, isWinner: i >= 4 },
        ],
        { datePlayed: `2026-05-0${i + 1}` }
      )
    ),
    // Five 5-player games where Quyen wins 3/5 and Heo wins 2/5 -> Quyen bigTableRating = 3.00x > Heo 2.00x
    // Also gives Quyen 6 total comp plays (> 5% of 26 = 2, floor 5 -> qualified!)
    ...Array.from({ length: 5 }, (_, i) => {
      const quyenWins = i < 3;
      return makeCompSession(
        `bt-${i}`,
        gBig,
        [
          { id: 'quyen', score: quyenWins ? 50 : 20, isWinner: quyenWins },
          { id: 'heo', score: quyenWins ? 30 : 55, isWinner: !quyenWins },
          { id: 'hang', score: 25, isWinner: false },
          { id: 'loc', score: 15, isWinner: false },
          { id: 'huy', score: 10, isWinner: false },
        ],
        { datePlayed: `2026-05-1${i}` }
      );
    }),
  ];

  const fullRecap = computeYearRecap({
    sessions: fullSessions,
    games: [gAlpha, gBeta, gBig, gCoop],
    players: [heo, hang, loc, huy, quyen],
    year: 2026,
  })!;

  // Secret Weapon: Loc on Ark Nova
  assert.equal(fullRecap.awards.secretWeapon?.playerId, 'loc');
  assert.equal(fullRecap.awards.secretWeapon?.gameId, 'ark');
  assert.equal(fullRecap.awards.secretWeapon?.gameName, 'Ark Nova');
  assert.equal(fullRecap.awards.secretWeapon?.thumbnail, 'https://example.invalid/ark-thumb.jpg');
  assert.equal(fullRecap.awards.secretWeapon?.image, 'https://example.invalid/ark.jpg');
  assert.equal(fullRecap.awards.secretWeapon?.wins, 4);
  assert.equal(fullRecap.awards.secretWeapon?.plays, 5);
  assert.equal(fullRecap.awards.secretWeapon?.winRate, 80);
  assert.ok((fullRecap.awards.secretWeapon?.surgeRatio ?? 0) >= 2.5);

  // Boss Hunter: Quyen got 3 kills (2 in bh-quyen-snaps-2 + Hang's 10-win streak in bt-0) across 6 plays (50%)
  assert.equal(fullRecap.awards.bossHunter?.playerId, 'quyen');
  assert.equal(fullRecap.awards.bossHunter?.bossKills, 3);
  assert.equal(fullRecap.awards.bossHunter?.plays, 6);
  assert.equal(fullRecap.awards.bossHunter?.killRate, 50);
  assert.equal(fullRecap.awards.bossHunter?.value, 50);

  // Big-Table Ace: Quyen 3/5 on 5p tables -> 3.00x
  assert.equal(fullRecap.awards.bigTableAce?.playerId, 'quyen');
  assert.equal(fullRecap.awards.bigTableAce?.wins, 3);
  assert.equal(fullRecap.awards.bigTableAce?.plays, 5);
  assert.equal(fullRecap.awards.bigTableAce?.winRate, 60);
  assert.equal(fullRecap.awards.bigTableAce?.bigTableRating, 3);
  assert.equal(fullRecap.awards.bigTableAce?.value, 3);
});

test('12. computes Rising Star by relative % gain across year - 1 vs year, excludes MVP, and handles nulls', () => {
  const game = makeGame({ id: 'terra', name: 'Terraforming Mars' });
  const heo = makePlayer({ id: 'heo', name: 'Heo' });
  const hang = makePlayer({ id: 'hang', name: 'Hằng' });
  const loc = makePlayer({ id: 'loc', name: 'Lộc' });
  const huy = makePlayer({ id: 'huy', name: 'Anh Huy' });
  const rook = makePlayer({ id: 'rook', name: 'Rookie' });

  // 2025: 10 3p/4p games
  // - Heo wins 5/10 (prevRating 1.50)
  // - Loc wins 4/10 (prevRating 1.20)
  // - Huy wins 1/10 (prevRating 0.30)
  // - Hang wins 0/10 (prevRating 0 -> excluded because previousRating <= 0)
  // - Rookie has 1 play (unqualified in 2025)
  const sessions2025: PlaySession[] = [
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `r25-heo-${i}`,
        game,
        [
          { id: 'heo', score: 90, isWinner: true },
          { id: 'loc', score: 75, isWinner: false },
          { id: 'huy', score: 70, isWinner: false },
          { id: 'hang', score: 65, isWinner: false },
        ],
        { datePlayed: '2025-06-01' }
      )
    ),
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `r25-loc-${i}`,
        game,
        [
          { id: 'loc', score: 95, isWinner: true },
          { id: 'heo', score: 85, isWinner: false },
          { id: 'huy', score: 75, isWinner: false },
          { id: 'hang', score: 70, isWinner: false },
        ],
        { datePlayed: '2025-06-02' }
      )
    ),
    makeCompSession(
      'r25-huy-0',
      game,
      [
        { id: 'huy', score: 95, isWinner: true },
        { id: 'heo', score: 85, isWinner: false },
        { id: 'loc', score: 80, isWinner: false },
        { id: 'hang', score: 70, isWinner: false },
      ],
      { datePlayed: '2025-06-03' }
    ),
    makeCompSession(
      'r25-rook-0',
      game,
      [
        { id: 'heo', score: 88, isWinner: true },
        { id: 'rook', score: 60, isWinner: false },
      ],
      { datePlayed: '2025-06-04' }
    ),
  ];

  // In 2025 (first year), risingStar MUST be null
  const recap2025 = computeYearRecap({
    sessions: sessions2025,
    games: [game],
    players: [heo, hang, loc, huy, rook],
    year: 2025,
  })!;
  assert.equal(recap2025.awards.risingStar, null);

  // 2026:
  // - Loc wins 6/10 (2.40x) -> BECOMES 2026 MVP! (+100% surge, even though largest, MUST be excluded from risingStar because Loc is MVP!)
  // - Huy wins 3/10 (1.20x vs 0.40x in 2025) -> +200% surge (qualified in both years) -> WINS Rising Star!
  // - Heo wins 1/10 (drops)
  // - Hang still 0 wins
  // - Rookie wins 5/5 2p games (unqualified in 2025 -> excluded!)
  const sessionsAll: PlaySession[] = [
    ...sessions2025,
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `r26-loc-${i}`,
        game,
        [
          { id: 'loc', score: 99, isWinner: true },
          { id: 'heo', score: 80, isWinner: false },
          { id: 'huy', score: 75, isWinner: false },
          { id: 'hang', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-07-01' }
      )
    ),
    ...Array.from({ length: 3 }, (_, i) =>
      makeCompSession(
        `r26-huy-${i}`,
        game,
        [
          { id: 'huy', score: 99, isWinner: true },
          { id: 'heo', score: 80, isWinner: false },
          { id: 'loc', score: 78, isWinner: false },
          { id: 'hang', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-07-02' }
      )
    ),
    makeCompSession(
      'r26-heo-0',
      game,
      [
        { id: 'heo', score: 99, isWinner: true },
        { id: 'loc', score: 80, isWinner: false },
        { id: 'huy', score: 75, isWinner: false },
        { id: 'hang', score: 70, isWinner: false },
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
    players: [heo, hang, loc, huy, rook],
    year: 2026,
  })!;

  assert.equal(recap2026.awards.mvpTableRating?.playerId, 'loc');
  assert.ok(recap2026.awards.risingStar);
  assert.equal(recap2026.awards.risingStar.playerId, 'huy'); // MVP Loc & 2025-unqualified Rookie & 0-rating Hang excluded
  assert.equal(recap2026.awards.risingStar.previousYear, 2025);
  assert.equal(recap2026.awards.risingStar.previousRating, 0.4);
  assert.equal(recap2026.awards.risingStar.currentRating, 1.2);
  assert.equal(recap2026.awards.risingStar.delta, 0.8);
  assert.equal(recap2026.awards.risingStar.percentGain, 200);
  assert.equal(recap2026.awards.risingStar.value, 200);

  // Identical results in 2026 vs 2025 -> risingStar must be null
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
    players: [heo, hang, loc, huy, rook],
    year: 2026,
  })!;
  assert.equal(flatRecap.awards.risingStar, null);
});

test('13. alwaysBridesmaid uses scoredCompetitivePlays (ignores win-only games) and qualifies strictly', () => {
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

  assert.equal(recap.dramaAwards.alwaysBridesmaid?.playerId, 'a');
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpCount, 5);
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.plays, 10); // excludes the 10 win-only plays
  assert.equal(recap.dramaAwards.alwaysBridesmaid?.runnerUpRate, 50);
});

test('14. computes dramaAwards (iceAge, kryptoniteTitle ratingDrop, firstPlayerCurse relative drop) & firstPlayerInsight', () => {
  const gA = makeGame({ id: 'cursed-a', name: 'Brass: Birmingham' });
  const gB = makeGame({ id: 'cursed-b', name: 'Scythe' });
  const gCoop = makeGame({ id: 'coop-g', name: 'Pandemic', scoringMode: 'coop' });
  const p1 = makePlayer({ id: 'p1', name: 'Huy' });
  const p2 = makePlayer({ id: 'p2', name: 'Hằng' });
  const p3 = makePlayer({ id: 'p3', name: 'Lộc' });

  // Under minimum thresholds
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
        { datePlayed: `2026-01-0${i + 1}`, firstPlayerId: 'p1' }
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
  assert.equal(tinyRecap.dramaAwards.kryptoniteTitle, null);
  assert.equal(tinyRecap.dramaAwards.heartbreaker, null);
  assert.equal(tinyRecap.dramaAwards.firstPlayerCurse, null);
  assert.equal(tinyRecap.dramaAwards.alwaysBridesmaid, null);
  assert.equal(tinyRecap.firstPlayerInsight, null); // < 10 tracked plays

  // Full scenario:
  // - p3 wins 6/6 on Scythe (ownTableRating = 12/19 expected? Let's make p2 ownTableRating HIGHER than p3!)
  //   Actually: p2 wins 10/10 2p Scythe vs p1 (p2 rating high ~1.33x) AND loses 0/5 2p Brass vs p1 (gameRating 0 -> ratingDrop = -1.33x)!
  //   Wait: p3 goes 0/8 on Brass vs p1, and wins 4/5 on Scythe -> p3 ownRating < p2 ownRating unless p2 wins more.
  //   Even better: p3 goes 0/8 on Brass (ownRating=0.67 -> ratingDrop=-0.67), while p2 goes 0/5 on Brass with ownRating=1.33 -> ratingDrop=-1.33!
  //   So ratingDrop measures slump vs OWN average (NOT raw 0/11 win rate)!
  // - First-Player Curse:
  //   p3 starts first 6 times on Scythe and wins 0/6 (firstPlayerRating = 0), while in 6 tracked Scythe games where p1 starts first, p3 wins 3/6 (nonFirstRating = 1.00) -> percentDrop = -100%!
  //   Meanwhile p1 wins more often going first -> NOT cursed!
  const dramaSessions: PlaySession[] = [
    // 6 Scythe 2p: p3 starts first and loses all 6 to p2 (p3 0/6 when first; p2 nonFirst gains rating)
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `fp-sc-1-${i}`,
        gB,
        [
          { id: 'p2', score: 90, isWinner: true },
          { id: 'p3', score: 60, isWinner: false },
        ],
        { datePlayed: `2026-02-0${i + 1}`, firstPlayerId: 'p3' }
      )
    ),
    // 6 Scythe 2p: p1 starts first (6 starts for p1), p3 goes later and wins 3, p1 wins 3 (p1 has >=5 starts; p3 >=5 nonFirst with nonFirstRating=1.0)
    ...Array.from({ length: 6 }, (_, i) => {
      const p3Wins = i < 3;
      return makeCompSession(
        `fp-sc-2-${i}`,
        gB,
        [
          { id: 'p1', score: p3Wins ? 70 : 95, isWinner: !p3Wins },
          { id: 'p3', score: p3Wins ? 95 : 70, isWinner: p3Wins },
        ],
        { datePlayed: `2026-02-${String(10 + i).padStart(2, '0')}`, firstPlayerId: 'p1' }
      );
    }),
    // 5 Scythe 2p: p2 starts first 5 times and wins all 5 (p2 boosts ownTableRating & has no curse going 1st!)
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `sc-p2-${i}`,
        gB,
        [
          { id: 'p2', score: 100, isWinner: true },
          { id: 'p1', score: 70, isWinner: false },
        ],
        { datePlayed: `2026-02-2${i}`, firstPlayerId: 'p2' }
      )
    ),
    // 5 Brass 2p: p2 loses 0/5 to p1 -> p2 has deep negative ratingDrop on Brass!
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `br-p2-${i}`,
        gA,
        [
          { id: 'p1', score: 140, isWinner: true },
          { id: 'p2', score: 90, isWinner: false },
        ],
        { datePlayed: `2026-03-0${i + 1}`, firstPlayerId: 'p1' }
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
  assert.equal(dramaRecap.dramaAwards.iceAge?.streakLength, 6);
  assert.equal(dramaRecap.dramaAwards.iceAge?.startDate, '2026-02-01');
  assert.equal(dramaRecap.dramaAwards.iceAge?.endDate, '2026-02-06');

  // p2: Scythe 11/11 (2.00x in 2p), Brass 0/5 (0.00x) -> ownRating = (22 / 8) = 2.75? No, 11/16*2 = 1.375 -> ratingDrop = -1.38x (deeper than p1/p3)
  assert.equal(dramaRecap.dramaAwards.kryptoniteTitle?.playerId, 'p2');
  assert.equal(dramaRecap.dramaAwards.kryptoniteTitle?.gameId, 'cursed-a');
  assert.equal(dramaRecap.dramaAwards.kryptoniteTitle?.wins, 0);
  assert.equal(dramaRecap.dramaAwards.kryptoniteTitle?.plays, 5);
  assert.ok((dramaRecap.dramaAwards.kryptoniteTitle?.ratingDrop ?? 0) < -1.0);
  assert.equal(
    dramaRecap.dramaAwards.kryptoniteTitle?.thumbnail,
    'https://example.invalid/cursed-a-thumb.jpg'
  );

  // p3: 0/6 going 1st (0.00x) vs 3/6 going later (1.00x) -> -100%
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.playerId, 'p3');
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.firstPlayerStarts, 6);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.winsWhenFirst, 0);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.lossesWhenFirst, 6);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.firstPlayerRating, 0);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.nonFirstRating, 1);
  assert.equal(dramaRecap.dramaAwards.firstPlayerCurse?.percentDrop, -100);

  // firstPlayerInsight across all 22 tracked 2p games:
  // wins when 1st: 0 (fp-sc-1) + 3 (fp-sc-2) + 5 (sc-p2) + 5 (br-p2) = 13 / 22 = 59% vs 50% expected (1.18x)
  assert.ok(dramaRecap.firstPlayerInsight);
  assert.equal(dramaRecap.firstPlayerInsight.trackedSessions, 22);
  assert.equal(dramaRecap.firstPlayerInsight.firstPlayerWins, 13);
  assert.equal(dramaRecap.firstPlayerInsight.firstPlayerWinRate, 59);
  assert.equal(dramaRecap.firstPlayerInsight.expectedWinRate, 50);
  assert.equal(dramaRecap.firstPlayerInsight.firstPlayerIndex, 1.18);
});

test('15. heartbreaker prefers >= 3 heartbreaks over >= 1 noise, falls back to >= 1, and computes closestRival on passport', () => {
  const highGame = makeGame({ id: 'high', name: 'Ark Nova', lowestScoreWins: false });
  const lowGame = makeGame({ id: 'low', name: 'Flip Golf', lowestScoreWins: true });
  const p1 = makePlayer({ id: 'p1', name: 'An' });
  const p2 = makePlayer({ id: 'p2', name: 'Bình' });
  const p3 = makePlayer({ id: 'p3', name: 'Chi' });

  // Case A: p3 has 1 heartbreak in 5 plays (20%) while p2 has 3 heartbreaks in 16 plays (18.8%)
  // -> >= 3 heartbreaks takes priority so p2 wins despite slightly lower % than 1/5 noise!
  // Also tests H2H closestRival for p1: vs p2 = 5/10 (50% dead even), vs p3 = 10/10 (100% favorite)!
  const sessions: PlaySession[] = [
    // 3 narrow losses for p2 (tie-break 0-pt loss, low-score 2-pt loss, high-score 1-pt loss)
    makeCompSession(
      'hb-1',
      highGame,
      [
        { id: 'p1', score: 100, isWinner: true },
        { id: 'p2', score: 100, isWinner: false },
      ],
      { datePlayed: '2026-05-01' }
    ),
    makeCompSession(
      'hb-2',
      lowGame,
      [
        { id: 'p1', score: 10, isWinner: true },
        { id: 'p2', score: 12, isWinner: false },
      ],
      { datePlayed: '2026-05-02' }
    ),
    makeCompSession(
      'hb-3',
      highGame,
      [
        { id: 'p1', score: 95, isWinner: true },
        { id: 'p2', score: 94, isWinner: false },
      ],
      { datePlayed: '2026-05-03' }
    ),
    // 2 comfortable wins for p1 over p2 (total 5) + 5 wins for p2 over p1 -> p1 vs p2 = 5-5 (50%!)
    ...Array.from({ length: 2 }, (_, i) =>
      makeCompSession(
        `hb-pad-1-${i}`,
        highGame,
        [
          { id: 'p1', score: 95, isWinner: true },
          { id: 'p2', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-05-04' }
      )
    ),
    ...Array.from({ length: 5 }, (_, i) =>
      makeCompSession(
        `hb-pad-2-${i}`,
        highGame,
        [
          { id: 'p2', score: 110, isWinner: true },
          { id: 'p1', score: 75, isWinner: false },
        ],
        { datePlayed: '2026-05-05' }
      )
    ),
    // 6 extra wide wins for p3 over p2 (so p2 has 3/16 = 18.8% heartbreaks; p3 only played 6 total)
    //Wait: give p3 1 heartbreak and 4 wins against p2 -> p3 has 1/6 (16.7%)? No, let's give p3 5 games vs p1: 4 comfortable + 1 heartbreak = 1/5 (20%)!
    makeCompSession(
      'hb-p3-noise',
      highGame,
      [
        { id: 'p1', score: 90, isWinner: true },
        { id: 'p3', score: 89, isWinner: false },
      ],
      { datePlayed: '2026-05-06' }
    ),
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `p1-p3-${i}`,
        highGame,
        [
          { id: 'p1', score: 100, isWinner: true },
          { id: 'p3', score: 65, isWinner: false },
        ],
        { datePlayed: '2026-05-07' }
      )
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      makeCompSession(
        `p2-pad3-${i}`,
        highGame,
        [
          { id: 'p2', score: 110, isWinner: true },
          { id: 'p1', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-05-08' }
      )
    ),
  ];

  const recap = computeYearRecap({
    sessions,
    games: [highGame, lowGame],
    players: [p1, p2, p3],
    year: 2026,
  })!;

  // p2: 3 heartbreaks out of 16 scored plays = 18.8%, beats p3's 1/5 (20%) because >= 3 is preferred!
  assert.equal(recap.dramaAwards.heartbreaker?.playerId, 'p2');
  assert.equal(recap.dramaAwards.heartbreaker?.heartbreakCount, 3);
  assert.equal(recap.dramaAwards.heartbreaker?.scoredPlays, 16);
  assert.equal(recap.dramaAwards.heartbreaker?.heartbreakRate, 18.8);
  assert.equal(recap.dramaAwards.heartbreaker?.mostPainfulGameName, 'Ark Nova');

  // Closest Rival on p1's Player Passport: p2 (5/16? Wait: 5 wins vs 11 losses = 31% vs p3's 5/5 = 100%! Still closer to 50% than p3!)
  const anPassport = recap.players.find((p) => p.playerId === 'p1')!;
  assert.equal(anPassport.favoriteOpponent?.playerId, 'p3');
  assert.equal(anPassport.nemesisOpponent?.playerId, 'p2');
  assert.equal(anPassport.closestRival?.playerId, 'p2'); // |0.3125 - 0.5| < |1.0 - 0.5|

  // Case B: Fallback to >= 1 when nobody has >= 3 heartbreaks
  const fallbackSessions: PlaySession[] = [
    makeCompSession(
      'fb-hb',
      lowGame,
      [
        { id: 'p1', score: 10, isWinner: true },
        { id: 'p2', score: 11, isWinner: false },
      ],
      { datePlayed: '2026-06-01' }
    ),
    ...Array.from({ length: 4 }, (_, i) =>
      makeCompSession(
        `fb-pad-${i}`,
        highGame,
        [
          { id: 'p1', score: 100, isWinner: true },
          { id: 'p2', score: 70, isWinner: false },
        ],
        { datePlayed: '2026-06-02' }
      )
    ),
  ];
  const fallbackRecap = computeYearRecap({
    sessions: fallbackSessions,
    games: [highGame, lowGame],
    players: [p1, p2],
    year: 2026,
  })!;
  assert.equal(fallbackRecap.dramaAwards.heartbreaker?.playerId, 'p2');
  assert.equal(fallbackRecap.dramaAwards.heartbreaker?.heartbreakCount, 1);
  assert.equal(fallbackRecap.dramaAwards.heartbreaker?.heartbreakRate, 20);
});
