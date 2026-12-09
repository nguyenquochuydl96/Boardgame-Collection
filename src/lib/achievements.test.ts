import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, PlaySession, Player, PlayerScore } from '../types';
import { normalizeSessionResult } from './sessionResults';
import {
  SEEN_ACHIEVEMENTS_STORAGE_KEY,
  computeAchievementsSnapshot,
  detectAchievementChanges,
  filterUnseenAchievementEvents,
  markAchievementEventsSeen,
  seedSeenAchievementsIfNeeded,
  type AchievementsSnapshot,
  type GroupCrownId,
  type PlayerBadgeId,
  type StorageLike,
} from './achievements';

function makePlayer(id: string, name = id): Player {
  return {
    id,
    name,
    color: '#E5734F',
    createdAt: '2025-01-01T00:00:00Z',
  };
}

function makeGame(
  id: string,
  name: string,
  overrides: Partial<BoardGame> = {}
): BoardGame {
  return {
    id,
    name,
    thumbnail: '',
    image: '',
    description: '',
    minPlayers: 2,
    maxPlayers: 5,
    playingTime: 60,
    yearPublished: 2022,
    status: 'own',
    addedDate: '2025-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeScoredSession(
  id: string,
  datePlayed: string,
  game: BoardGame,
  scores: Array<[string, number]>,
  opts: {
    createdAt?: string;
    tieBreakerWinnerIds?: string[];
    lowestScoreWins?: boolean;
    status?: PlaySession['status'];
  } = {}
): PlaySession {
  const lowest =
    opts.lowestScoreWins !== undefined
      ? opts.lowestScoreWins
      : Boolean(game.lowestScoreWins);
  const rawPlayers: PlayerScore[] = scores.map(([playerId, score]) => ({
    playerId,
    playerName: playerId,
    score,
    isWinner: false,
  }));
  const normalized = normalizeSessionResult({
    mode: 'points',
    players: rawPlayers,
    lowestScoreWins: lowest,
    winnerIds: opts.tieBreakerWinnerIds,
  });

  return {
    id,
    status: opts.status ?? 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: '',
    datePlayed,
    players: normalized.players,
    winnerIds: normalized.winnerIds,
    winnerId: normalized.winnerId,
    lowestScoreWins: lowest,
    scoringMode: 'points',
    firstPlayerMethod: 'manual',
    createdAt: opts.createdAt ?? `${datePlayed.slice(0, 10)}T12:00:00Z`,
  };
}

function makeCoopSession(
  id: string,
  datePlayed: string,
  game: BoardGame,
  playerIds: string[],
  coopOutcome: 'won' | 'lost',
  createdAt?: string
): PlaySession {
  const normalized = normalizeSessionResult({
    mode: 'coop',
    players: playerIds.map((pid) => ({
      playerId: pid,
      playerName: pid,
      isWinner: false,
    })),
    coopOutcome,
  });

  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: '',
    datePlayed,
    players: normalized.players,
    winnerIds: normalized.winnerIds,
    scoringMode: 'coop',
    coopOutcome,
    firstPlayerMethod: 'manual',
    createdAt: createdAt ?? `${datePlayed.slice(0, 10)}T12:00:00Z`,
  };
}

function makeWinOnlySession(
  id: string,
  datePlayed: string,
  game: BoardGame,
  playerIds: string[],
  winnerIds: string[],
  createdAt?: string
): PlaySession {
  const normalized = normalizeSessionResult({
    mode: 'win_only',
    players: playerIds.map((pid) => ({
      playerId: pid,
      playerName: pid,
      isWinner: false,
    })),
    winnerIds,
  });

  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: '',
    datePlayed,
    players: normalized.players,
    winnerIds: normalized.winnerIds,
    winnerId: normalized.winnerId,
    scoringMode: 'win_only',
    firstPlayerMethod: 'manual',
    createdAt: createdAt ?? `${datePlayed.slice(0, 10)}T12:00:00Z`,
  };
}

function getCrown(snapshot: AchievementsSnapshot, id: GroupCrownId) {
  const crown = snapshot.crowns.find((c) => c.id === id);
  assert.ok(crown, `Missing crown ${id}`);
  return crown;
}

function getBadge(
  snapshot: AchievementsSnapshot,
  playerId: string,
  badgeId: PlayerBadgeId
) {
  const list = snapshot.byPlayer.get(playerId);
  assert.ok(list, `Missing badges for player ${playerId}`);
  const badge = list.find((b) => b.id === badgeId);
  assert.ok(badge, `Missing badge ${badgeId} for ${playerId}`);
  return badge;
}

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function addDays(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const gBrass = makeGame('g-brass', 'Brass: Birmingham', { scoringMode: 'points' });
const gWingspan = makeGame('g-wingspan', 'Wingspan', { scoringMode: 'points' });
const gDurian = makeGame('g-durian', 'Durian', {
  scoringMode: 'points',
  lowestScoreWins: true,
});
const gSpirit = makeGame('g-spirit', 'Spirit Island', { scoringMode: 'coop' });
const gSecret = makeGame('g-secret', 'Secret Hitler', { scoringMode: 'win_only' });

const pAlice = makePlayer('alice', 'Alice');
const pBob = makePlayer('bob', 'Bob');
const pCara = makePlayer('cara', 'Cara');
const pDan = makePlayer('dan', 'Dan');
const pGhost = makePlayer('ghost', 'Old Guest');

test('empty vault, drafts, in_progress, pending points, and 2p sessions are cleanly ignored', () => {
  const empty = computeAchievementsSnapshot([], [gBrass], [pAlice, pBob]);
  assert.equal(empty.referenceDate, null);
  assert.deepEqual(empty.activePlayerIds, []);
  assert.equal(empty.crowns.length, 5);
  assert.ok(empty.crowns.every((c) => c.holderIds.length === 0));
  assert.equal(empty.byPlayer.get('alice')?.length, 10);
  assert.ok(empty.byPlayer.get('alice')?.every((b) => !b.unlocked && b.current === 0));

  const pendingPoints: PlaySession = {
    id: 's-pending',
    status: 'completed',
    gameId: gBrass.id,
    gameName: gBrass.name,
    gameThumbnail: '',
    datePlayed: '2026-05-01',
    scoringMode: 'points',
    firstPlayerMethod: 'manual',
    createdAt: '2026-05-01T10:00:00Z',
    players: [
      { playerId: 'alice', playerName: 'Alice', isWinner: false },
      { playerId: 'bob', playerName: 'Bob', isWinner: false },
      { playerId: 'cara', playerName: 'Cara', isWinner: false },
    ],
  };

  const sessions: PlaySession[] = [
    makeScoredSession('s-draft', '2026-05-01', gBrass, [['alice', 101], ['bob', 100], ['cara', 80]], { status: 'draft' }),
    makeScoredSession('s-inprog', '2026-05-01', gBrass, [['alice', 101], ['bob', 100], ['cara', 80]], { status: 'in_progress' }),
    pendingPoints,
    // 5 two-player games where Alice dominates by 1 point -> must NEVER count toward group badges/crowns
    makeScoredSession('s-2p-1', '2026-05-02', gBrass, [['alice', 101], ['bob', 100]]),
    makeScoredSession('s-2p-2', '2026-05-02', gBrass, [['alice', 102], ['bob', 101]]),
    makeScoredSession('s-2p-3', '2026-05-02', gBrass, [['alice', 103], ['bob', 102]]),
    makeScoredSession('s-2p-4', '2026-05-02', gBrass, [['alice', 104], ['bob', 103]]),
    makeScoredSession('s-2p-5', '2026-05-02', gBrass, [['alice', 105], ['bob', 104]]),
  ];

  const snap = computeAchievementsSnapshot(sessions, [gBrass], [pAlice, pBob, pCara]);
  assert.equal(snap.referenceDate, '2026-05-02');
  assert.deepEqual(snap.activePlayerIds, []);
  assert.equal(getBadge(snap, 'alice', 'hot_streak').current, 0);
  assert.equal(getBadge(snap, 'alice', 'photo_finish').current, 0);
  assert.equal(getBadge(snap, 'alice', 'clean_sweep').current, 0);
  assert.equal(getBadge(snap, 'alice', 'above_par').current, 0);
  assert.equal(getBadge(snap, 'alice', 'survivor_streak').current, 0);
});

test('180-day active rule blocks retired guests from Crowns #2-#5 while preserving their personal badges', () => {
  const sessions: PlaySession[] = [];
  // Retired guest played 15 games over a year ago with separate old guests, dominating survivor, tie-breakers, and records
  for (let i = 0; i < 15; i += 1) {
    const day = addDays('2024-01-01', i);
    const isTb = i === 10 || i === 11;
    sessions.push(
      makeScoredSession(
        `old-${i}`,
        day,
        gBrass,
        isTb ? [['ghost', 300], ['oldA', 300], ['oldB', 90]] : [['ghost', 250 + i], ['oldA', 100], ['oldB', 80]],
        isTb ? { tieBreakerWinnerIds: ['ghost'] } : {}
      )
    );
  }
  // Active crew plays 10 games in May 2026 (more than 180 days after 2024-01-12)
  // Alice wins 4 in a row, then Bob cuts Alice's 4-win streak (Boss Hunter) and wins 1 tie-breaker
  for (let i = 0; i < 4; i += 1) {
    sessions.push(
      makeScoredSession(
        `act-a-${i}`,
        addDays('2026-05-01', i),
        gBrass,
        [['alice', 150], ['bob', 130], ['cara', 90]]
      )
    );
  }
  // Session 5: Bob breaks Alice's 4-game streak AND wins via tie-breaker against Cara
  sessions.push(
    makeScoredSession(
      'act-b-tb',
      '2026-05-05',
      gBrass,
      [['bob', 160], ['cara', 160], ['alice', 110]],
      { tieBreakerWinnerIds: ['bob'] }
    )
  );
  // 5 more games so Alice, Bob, Cara each have 10 plays within 180 days of referenceDate
  for (let i = 0; i < 5; i += 1) {
    sessions.push(
      makeScoredSession(
        `act-rest-${i}`,
        addDays('2026-05-06', i),
        gBrass,
        [['bob', 140], ['alice', 130], ['cara', 100]]
      )
    );
  }

  const snap = computeAchievementsSnapshot(
    sessions,
    [gBrass],
    [pAlice, pBob, pCara, pGhost]
  );

  assert.equal(snap.referenceDate, '2026-05-10');
  assert.deepEqual(snap.activePlayerIds, ['alice', 'bob', 'cara']);
  assert.equal(snap.activePlayerIds.includes('ghost'), false);

  // Retired guest STILL keeps their personal badges permanently
  assert.equal(getBadge(snap, 'ghost', 'hot_streak').current, 15);
  assert.equal(getBadge(snap, 'ghost', 'survivor_streak').current, 15);

  // Crown #2 Iron Survivor goes to Bob (10 non-last games among active), NOT retired ghost (15)
  const iron = getCrown(snap, 'iron_survivor');
  assert.deepEqual(iron.holderIds, ['bob']);
  assert.equal(iron.value, 10);
  assert.deepEqual(iron.runnerUp?.playerIds, ['alice']);
  assert.equal(iron.runnerUp?.value, 5);

  // Crown #3 Boss Hunter goes to Bob (cut Alice's 4-game streak)
  const boss = getCrown(snap, 'boss_hunter');
  assert.deepEqual(boss.holderIds, ['bob']);
  assert.equal(boss.value, 1);

  // Crown #4 Tie-Breaker King goes to Bob (active), NOT retired ghost
  const tb = getCrown(snap, 'tie_breaker_king');
  assert.deepEqual(tb.holderIds, ['bob']);
  assert.equal(tb.value, 1);

  // Crown #5 Record Sovereign: ghost still holds true all-time record 300 on gBrass,
  // so no active player holds gBrass's record -> unclaimed
  const sov = getCrown(snap, 'record_sovereign');
  assert.deepEqual(sov.holderIds, []);
  assert.equal(sov.value, 0);
});

test('Crown #1 Hot Form scopes strictly to last 10 play days, enforces >= 10 plays, and tracks runner-up & ties', () => {
  const sessions: PlaySession[] = [];
  // Day 0 (outside last 10 play days once Days 1..10 exist): Cara wins 10 times -> must be ignored!
  for (let k = 0; k < 10; k += 1) {
    sessions.push(
      makeScoredSession(
        `day0-${k}`,
        '2026-01-01',
        gBrass,
        [['cara', 150], ['alice', 100], ['bob', 90]],
        { createdAt: `2026-01-01T10:${String(k).padStart(2, '0')}:00Z` }
      )
    );
  }

  // Days 1..10 (10 distinct play days, 1 game per day = 10 games for Alice, Bob, Cara; Dan plays only 9 games and wins 9/9)
  // Wait: Dan plays on days 2..10 (9 plays, 9 wins = 100%) -> MUST NOT qualify (< 10 plays)!
  // Alice plays 10 games, wins 6 -> 60.0% (actually if Dan wins 9, let's put Dan in separate games on days 2..10!)
  for (let d = 1; d <= 10; d += 1) {
    const day = addDays('2026-02-01', d);
    // Main table: Alice wins 6 (days 1..6), Bob wins 4 (days 7..10), Cara wins 0
    const scores: Array<[string, number]> =
      d <= 6
        ? [['alice', 120], ['bob', 100], ['cara', 80]]
        : [['bob', 120], ['alice', 100], ['cara', 80]];
    sessions.push(
      makeScoredSession(`main-${d}`, day, gBrass, scores, {
        createdAt: `${day}T14:00:00Z`,
      })
    );
  }
  // Dan plays 9 games on days 2..10 with Bob & Cara and wins all 9 -> 9/9 = 100% but < 10 plays!
  // Let's keep Bob & Cara's main counts clean by using separate guest opponents for Dan's 9 plays:
  for (let d = 2; d <= 10; d += 1) {
    const day = addDays('2026-02-01', d);
    sessions.push(
      makeScoredSession(
        `dan-${d}`,
        day,
        gBrass,
        [['dan', 150], ['g1', 100], ['g2', 90]],
        { createdAt: `${day}T18:00:00Z` }
      )
    );
  }

  const snap = computeAchievementsSnapshot(
    sessions,
    [gBrass],
    [pAlice, pBob, pCara, pDan]
  );

  const hotForm = getCrown(snap, 'hot_form');
  assert.deepEqual(hotForm.holderIds, ['alice']);
  assert.equal(hotForm.value, 60);
  assert.equal(hotForm.valueLabel, '60.0%');
  assert.equal(hotForm.contextLabel, '6/10 wins · last 10 play days');
  assert.deepEqual(hotForm.runnerUp?.playerIds, ['bob']);
  assert.equal(hotForm.runnerUp?.value, 40);
  assert.equal(hotForm.runnerUp?.valueLabel, '40.0%');

  // If Bob wins 2 more games on day 10? Actually let's test tie on Hot Form:
  // Give Dan 1 more game (total 10 plays, 6 wins) -> Alice & Dan tie at 60.0%!
  const tiedSessions = [
    ...sessions.filter((s) => !s.id.startsWith('dan-')),
    ...Array.from({ length: 10 }, (_, idx) => {
      const day = addDays('2026-02-01', idx + 1);
      const danWins = idx < 6;
      return makeScoredSession(
        `dan-tie-${idx}`,
        day,
        gBrass,
        danWins ? [['dan', 140], ['g1', 100], ['g2', 90]] : [['g1', 140], ['dan', 100], ['g2', 90]],
        { createdAt: `${day}T18:00:00Z` }
      );
    }),
  ];
  const tiedSnap = computeAchievementsSnapshot(
    tiedSessions,
    [gBrass],
    [pAlice, pBob, pCara, pDan]
  );
  const tiedHotForm = getCrown(tiedSnap, 'hot_form');
  assert.deepEqual(tiedHotForm.holderIds, ['alice', 'dan']);
  assert.equal(tiedHotForm.value, 60);
  // Both Bob (4/10) and g1 (4/10) are tied at 40.0% as runner-up
  assert.deepEqual(tiedHotForm.runnerUp?.playerIds, ['bob', 'g1']);
  assert.equal(tiedHotForm.runnerUp?.value, 40);
});

test('Crown #5 Record Sovereign and Badge #9 Record Breaker respect >= 10 plays, lowestScoreWins, ties, and permanent credit', () => {
  const sessions: PlaySession[] = [];

  // 1. gBrass (highest wins): 10 baseline plays with high score 150 by Bob
  for (let i = 0; i < 10; i += 1) {
    sessions.push(
      makeScoredSession(
        `brass-${i}`,
        addDays('2026-03-01', i),
        gBrass,
        [['bob', i === 5 ? 150 : 120], ['alice', 110], ['cara', 90]]
      )
    );
  }
  // Play #11: Alice scores 150 (TIES all-time record -> NO Record Breaker, DOES share Record Sovereign)
  sessions.push(
    makeScoredSession('brass-tie', '2026-03-11', gBrass, [['alice', 150], ['bob', 120], ['cara', 100]])
  );
  // Play #12: Alice scores 175 (STRICTLY breaks 150 -> Alice +1 Record Breaker!)
  sessions.push(
    makeScoredSession('brass-break-1', '2026-03-12', gBrass, [['alice', 175], ['bob', 160], ['cara', 100]])
  );
  // Play #13: Bob scores 190 (breaks Alice's 175 -> Bob +1 Record Breaker, Alice KEEPS her permanent +1, Sovereign moves to Bob)
  sessions.push(
    makeScoredSession('brass-break-2', '2026-03-13', gBrass, [['bob', 190], ['alice', 140], ['cara', 100]])
  );

  // 2. gDurian (lowestScoreWins: true): 10 baseline plays with best (lowest) score 5 by Cara
  for (let i = 0; i < 10; i += 1) {
    sessions.push(
      makeScoredSession(
        `durian-${i}`,
        addDays('2026-04-01', i),
        gDurian,
        [['cara', i === 2 ? 5 : 10], ['alice', 12], ['bob', 15]]
      )
    );
  }
  // Play #11 on Durian: Alice scores 2 (< 5 -> breaks lowest-score record!)
  sessions.push(
    makeScoredSession('durian-break', '2026-04-11', gDurian, [['alice', 2], ['bob', 8], ['cara', 11]])
  );
  // Play #12 on Durian: Bob ties Alice's 2 -> shares Durian record with Alice (no Record Breaker credit for Bob)
  sessions.push(
    makeScoredSession('durian-tie', '2026-04-12', gDurian, [['bob', 2], ['alice', 9], ['cara', 14]])
  );

  // 3. gWingspan: only 9 scored plays -> must NOT qualify for either Record Sovereign or Record Breaker
  for (let i = 0; i < 9; i += 1) {
    sessions.push(
      makeScoredSession(
        `wing-${i}`,
        addDays('2026-04-15', i),
        gWingspan,
        [['cara', 90 + i * 5], ['alice', 80], ['bob', 70]]
      )
    );
  }

  const snap = computeAchievementsSnapshot(
    sessions,
    [gBrass, gDurian, gWingspan],
    [pAlice, pBob, pCara]
  );

  // Record Breaker: Alice broke gBrass (175) AND gDurian (2) = 2 permanent records (even though Bob later beat 175!)
  const aliceRb = getBadge(snap, 'alice', 'record_breaker');
  assert.equal(aliceRb.current, 2);
  assert.equal(aliceRb.tier, 1); // Bronze (1..2), next Silver (3)
  assert.equal(aliceRb.nextTarget, 3);

  // Bob broke gBrass (190) = 1 (tying Durian's 2 does NOT count as Record Breaker)
  const bobRb = getBadge(snap, 'bob', 'record_breaker');
  assert.equal(bobRb.current, 1);
  assert.equal(bobRb.tier, 1);

  // Cara broke nothing after play #10 (Wingspan only has 9 plays)
  assert.equal(getBadge(snap, 'cara', 'record_breaker').current, 0);

  // Record Sovereign: 2 qualified games (gBrass & gDurian)
  // Bob holds gBrass (190) AND co-holds gDurian (2) = 2 records
  // Alice co-holds gDurian (2) = 1 record
  const sov = getCrown(snap, 'record_sovereign');
  assert.deepEqual(sov.holderIds, ['bob']);
  assert.equal(sov.value, 2);
  assert.equal(sov.valueLabel, '2 records');
  assert.equal(sov.contextLabel, 'Across 2 qualified games');
  assert.deepEqual(sov.runnerUp?.playerIds, ['alice']);
  assert.equal(sov.runnerUp?.value, 1);
});

test('Live streak badges track Bronze/Silver/Gold tiers, liveStreak resets, 4p podiums, strict above-par, and Co-op isolation', () => {
  const sessions: PlaySession[] = [];

  // 8 competitive 4p games: Alice finishes 1st in games 1..5 (5 win streak, 5 podium, 5 above par),
  // 2nd in game 6 (breaks hot_streak, keeps survivor/podium/above_par alive!),
  // 4th (last) in game 7 (breaks survivor, podium, above_par),
  // 1st in game 8 (liveStreak = 1 for all 4!)
  for (let i = 1; i <= 5; i += 1) {
    sessions.push(
      makeScoredSession(
        `g4-${i}`,
        addDays('2026-05-01', i),
        gBrass,
        [['alice', 120], ['bob', 100], ['cara', 80], ['dan', 60]]
      )
    );
  }
  // Game 6: Alice finishes 2nd with score 110 > avg (100) -> hot_streak resets, survivor=6, podium=6, above_par=6
  sessions.push(
    makeScoredSession('g4-6', '2026-05-07', gBrass, [
      ['bob', 130],
      ['alice', 110],
      ['cara', 80],
      ['dan', 80],
    ])
  );
  // Insert a 3-player game where Alice finishes 3rd -> affects hot/survivor/above_par, MUST NOT touch 4p podium_streak!
  // Wait: let's test 3p game right before game 7 so we verify 3p does NOT increment or reset podium_streak!
  sessions.push(
    makeScoredSession('g3-skip-podium', '2026-05-08', gBrass, [
      ['bob', 120],
      ['cara', 100],
      ['alice', 80],
    ])
  );
  // Game 7 (4p): Alice finishes 2nd with score EQUAL to table average (avg = 100, scores 120, 100, 100, 80 -> tied 2nd)
  // Podium continues to 7! Above Par MUST reset (100 is NOT strictly > 100)!
  sessions.push(
    makeScoredSession('g4-7-eq-avg', '2026-05-09', gBrass, [
      ['bob', 120],
      ['alice', 100],
      ['cara', 100],
      ['dan', 80],
    ])
  );
  // Game 8 (4p): Alice finishes 1st -> hot live=1, survivor live=2, podium live=8 (Silver!), above_par live=1
  sessions.push(
    makeScoredSession('g4-8', '2026-05-10', gBrass, [
      ['alice', 130],
      ['bob', 100],
      ['cara', 90],
      ['dan', 80],
    ])
  );

  // Add a win_only 4p game where Alice loses -> must NOT inflate or break survivor_streak or podium_streak
  sessions.push(
    makeWinOnlySession('wo-1', '2026-05-11', gSecret, ['alice', 'bob', 'cara', 'dan'], ['bob'])
  );

  // Co-op sessions (scoringMode: 'coop'): 5 wins, 1 loss, 2 wins -> max=5 (Silver), live=2
  // Also must NOT interfere with Alice's competitive hot_streak!
  for (let i = 1; i <= 5; i += 1) {
    sessions.push(
      makeCoopSession(`coop-w-${i}`, addDays('2026-05-11', i), gSpirit, ['alice', 'bob'], 'won')
    );
  }
  sessions.push(makeCoopSession('coop-l', '2026-05-17', gSpirit, ['alice', 'bob'], 'lost'));
  sessions.push(makeCoopSession('coop-w-6', '2026-05-18', gSpirit, ['alice', 'bob'], 'won'));
  sessions.push(makeCoopSession('coop-w-7', '2026-05-19', gSpirit, ['alice', 'bob'], 'won'));

  const snap = computeAchievementsSnapshot(
    sessions,
    [gBrass, gSpirit, gSecret],
    [pAlice, pBob, pCara, pDan]
  );

  const hot = getBadge(snap, 'alice', 'hot_streak');
  assert.equal(hot.current, 5); // Silver
  assert.equal(hot.tier, 2);
  assert.equal(hot.nextTarget, 8);
  assert.equal(hot.liveStreak, 0); // Lost win_only competitive3p game wo-1!

  const surv = getBadge(snap, 'alice', 'survivor_streak');
  assert.equal(surv.current, 6); // Games 1..6 (3p game broke it, then g4-7 & g4-8 rebuilt to 2, wo-1 ignored)
  assert.equal(surv.tier, 1); // Bronze (5)
  assert.equal(surv.liveStreak, 2);

  const pod = getBadge(snap, 'alice', 'podium_streak');
  assert.equal(pod.current, 8); // All 8 4p games (including tied 2nd in g4-7; 3p game & win_only ignored!)
  assert.equal(pod.tier, 2); // Silver (8)
  assert.equal(pod.liveStreak, 8);

  const par = getBadge(snap, 'alice', 'above_par');
  assert.equal(par.current, 6); // Games 1..6 (3p game broke it, g4-7 equal to avg stayed 0, g4-8 = 1)
  assert.equal(par.tier, 1); // Bronze (4)
  assert.equal(par.liveStreak, 1);

  const coop = getBadge(snap, 'alice', 'coop_streak');
  assert.equal(coop.current, 5); // Silver (5)
  assert.equal(coop.tier, 2);
  assert.equal(coop.nextTarget, 7);
  assert.equal(coop.liveStreak, 2);
});

test('Clutch badges: Photo Finish, Zero to Hero, Clean Sweep (UTC+7 midnight), and Curse Breaker', () => {
  const sessions: PlaySession[] = [
    // --- Photo Finish ---
    // 1. Highest wins by exact 1 point -> counts for Alice
    makeScoredSession('pf-1', '2026-06-01', gBrass, [['alice', 101], ['bob', 100], ['cara', 80]]),
    // 2. Lowest wins by exact 1 point (Durian) -> counts for Alice
    makeScoredSession('pf-2', '2026-06-02', gDurian, [['alice', 4], ['bob', 5], ['cara', 9]]),
    // 3. Tied 1st (shared) -> does NOT count
    makeScoredSession('pf-tie', '2026-06-03', gBrass, [['alice', 100], ['bob', 100], ['cara', 99]]),
    // 4. Tie-breaker win (0-point margin) -> does NOT count
    makeScoredSession('pf-tb', '2026-06-04', gBrass, [['alice', 100], ['bob', 100], ['cara', 99]], {
      tieBreakerWinnerIds: ['alice'],
    }),
    // 5. 2-point margin -> does NOT count
    makeScoredSession('pf-2pt', '2026-06-05', gBrass, [['alice', 102], ['bob', 100], ['cara', 80]]),

    // --- Zero to Hero ---
    // Same day: Bob finishes tied last in z1, plays a 2p game in between (ignored), then wins z2 -> counts!
    makeScoredSession('z-1', '2026-06-10', gBrass, [['alice', 120], ['bob', 80], ['cara', 80]], {
      createdAt: '2026-06-10T10:00:00Z',
    }),
    makeScoredSession('z-2p-between', '2026-06-10', gBrass, [['alice', 100], ['bob', 90]], {
      createdAt: '2026-06-10T11:00:00Z',
    }),
    makeScoredSession('z-2', '2026-06-10', gBrass, [['bob', 130], ['alice', 110], ['cara', 90]], {
      createdAt: '2026-06-10T12:00:00Z',
    }),
    // Different day: Cara finished last on 2026-06-10 (z-2), wins first game on 2026-06-11 -> MUST NOT count!
    makeScoredSession('z-nextday', '2026-06-11', gBrass, [['cara', 140], ['alice', 110], ['bob', 90]], {
      createdAt: '2026-06-11T10:00:00Z',
    }),

    // --- Clean Sweep with explicit +07:00 timestamps across UTC midnight ---
    // All 4 timestamps are on local date 2026-06-20 (+07:00) even though 23:30+07:00 is 16:30Z
    // and 00:15+07:00 is 17:15Z of the previous UTC day!
    makeScoredSession('cs-1', '2026-06-20T00:15:00+07:00', gBrass, [['cara', 120], ['alice', 100], ['bob', 90]], {
      createdAt: '2026-06-19T17:15:00Z',
    }),
    makeScoredSession('cs-2', '2026-06-20T14:00:00+07:00', gBrass, [['cara', 125], ['alice', 100], ['bob', 90]], {
      createdAt: '2026-06-20T07:00:00Z',
    }),
    makeScoredSession('cs-3', '2026-06-20T21:00:00+07:00', gBrass, [['cara', 130], ['alice', 100], ['bob', 90]], {
      createdAt: '2026-06-20T14:00:00Z',
    }),
    makeScoredSession('cs-4', '2026-06-20T23:30:00+07:00', gBrass, [['cara', 135], ['alice', 100], ['bob', 90]], {
      createdAt: '2026-06-20T16:30:00Z',
    }),
    // Next local day 2026-06-21T00:10:00+07:00: Cara loses -> must NOT ruin 2026-06-20's Clean Sweep!
    makeScoredSession('cs-after-midnight', '2026-06-21T00:10:00+07:00', gBrass, [['alice', 140], ['bob', 110], ['cara', 90]], {
      createdAt: '2026-06-20T17:10:00Z',
    }),
  ];

  // --- Curse Breaker on gWingspan ---
  // Dan loses 10 straight on gWingspan, then wins game #11 -> Bronze (10)
  // Bob loses 12 straight on gWingspan and NEVER wins -> must remain 0!
  for (let i = 0; i < 10; i += 1) {
    sessions.push(
      makeScoredSession(
        `curse-loss-${i}`,
        addDays('2026-07-01', i),
        gWingspan,
        [['alice', 100], ['dan', 80], ['bob', 70]]
      )
    );
  }
  sessions.push(
    makeScoredSession('curse-win-dan', '2026-07-11', gWingspan, [
      ['dan', 115],
      ['alice', 100],
      ['bob', 75],
    ])
  );
  sessions.push(
    makeScoredSession('curse-still-losing-bob', '2026-07-12', gWingspan, [
      ['alice', 110],
      ['dan', 95],
      ['bob', 70],
    ])
  );

  const snap = computeAchievementsSnapshot(
    sessions,
    [gBrass, gDurian, gWingspan],
    [pAlice, pBob, pCara, pDan]
  );

  // Photo Finish
  const alicePf = getBadge(snap, 'alice', 'photo_finish');
  assert.equal(alicePf.current, 2);
  assert.equal(alicePf.tier, 1);

  // Zero to Hero
  assert.equal(getBadge(snap, 'bob', 'zero_to_hero').current, 1);
  assert.equal(getBadge(snap, 'bob', 'zero_to_hero').tier, 1);
  assert.equal(getBadge(snap, 'cara', 'zero_to_hero').current, 0);

  // Clean Sweep
  const caraCs = getBadge(snap, 'cara', 'clean_sweep');
  assert.equal(caraCs.unlocked, true);
  assert.equal(caraCs.tiered, false);
  assert.equal(caraCs.tier, 1);
  assert.equal(caraCs.current, 1);
  assert.equal(caraCs.nextTarget, null);
  assert.equal(caraCs.contextLabel, '4/4 wins · 2026-06-20');

  // Curse Breaker: Dan broke a 10-game Wingspan curse -> Bronze (10)
  const danCb = getBadge(snap, 'dan', 'curse_breaker');
  assert.equal(danCb.current, 10);
  assert.equal(danCb.tier, 1);
  assert.equal(danCb.contextLabel, 'Wingspan · 2026-07-11');

  // Bob's 12-game Wingspan losing streak is still UNBROKEN so it does NOT unlock Curse Breaker
  // (his max broken streak remains his earlier 3-game Brass slump, still locked at tier 0)
  const bobCb = getBadge(snap, 'bob', 'curse_breaker');
  assert.equal(bobCb.unlocked, false);
  assert.equal(bobCb.tier, 0);
  assert.ok(bobCb.current < 10);
});

test('detectAchievementChanges & localStorage anti-spam seeding handle unlocks, tier-ups, crown takeovers, and missing storage', () => {
  const baseSessions: PlaySession[] = [];
  // Establish 10 active plays so Alice holds Tie-Breaker King (1 win) and Hot Streak Bronze (2)
  for (let i = 0; i < 8; i += 1) {
    baseSessions.push(
      makeScoredSession(
        `base-${i}`,
        addDays('2026-08-01', i),
        gBrass,
        i % 2 === 0
          ? [['alice', 120], ['bob', 100], ['cara', 80]]
          : [['bob', 120], ['alice', 100], ['cara', 80]]
      )
    );
  }
  // Games 9 & 10: Alice wins 2 in a row (Hot Streak Bronze = 2), game 10 is a tie-breaker
  baseSessions.push(
    makeScoredSession('base-8', '2026-08-09', gBrass, [['alice', 130], ['bob', 110], ['cara', 90]])
  );
  baseSessions.push(
    makeScoredSession('base-9', '2026-08-10', gBrass, [['alice', 130], ['bob', 130], ['cara', 90]], {
      tieBreakerWinnerIds: ['alice'],
    })
  );

  const before = computeAchievementsSnapshot(
    baseSessions,
    [gBrass],
    [pAlice, pBob, pCara]
  );
  const storage = createMemoryStorage();

  // First launch seeding: silently records all existing unlocks & crowns
  assert.equal(seedSeenAchievementsIfNeeded(before, storage), true);
  assert.equal(seedSeenAchievementsIfNeeded(before, storage), false);
  assert.ok(storage.store.has(SEEN_ACHIEVEMENTS_STORAGE_KEY));

  // Even comparing empty -> before MUST yield 0 unseen events after initial seed!
  const emptySnap = computeAchievementsSnapshot([], [gBrass], [pAlice, pBob, pCara]);
  const historicalDiff = detectAchievementChanges(emptySnap, before);
  const afterSeedFiltered = filterUnseenAchievementEvents(historicalDiff, storage);
  assert.equal(afterSeedFiltered.newlyUnlockedBadges.length, 0);
  assert.equal(afterSeedFiltered.crownTakeovers.length, 0);

  // Now Bob wins 2 consecutive tie-breakers (one by 0 margin) + unlocks Hot Streak Bronze (2) AND takes Tie-Breaker King (2 > 1)!
  // Meanwhile Alice keeps playing and doesn't lose survivor on earlier games; focus on Bob & Alice & Cara.
  const nextSessions = [
    ...baseSessions,
    makeScoredSession('new-1', '2026-08-11', gBrass, [['bob', 140], ['alice', 140], ['cara', 90]], {
      tieBreakerWinnerIds: ['bob'],
    }),
    makeScoredSession('new-2', '2026-08-12', gBrass, [['bob', 145], ['cara', 145], ['alice', 100]], {
      tieBreakerWinnerIds: ['bob'],
    }),
  ];

  const after = computeAchievementsSnapshot(
    nextSessions,
    [gBrass],
    [pAlice, pBob, pCara]
  );

  const changes = detectAchievementChanges(before, after, ['alice', 'bob', 'cara']);
  const unseen = filterUnseenAchievementEvents(changes, storage);

  // Bob newly unlocked Hot Streak Bronze (0 -> 1)
  const bobHotEvent = unseen.newlyUnlockedBadges.find(
    (e) => e.playerId === 'bob' && e.badgeId === 'hot_streak'
  );
  assert.ok(bobHotEvent, 'Expected Bob Hot Streak unlock event');
  assert.equal(bobHotEvent.previousTier, 0);
  assert.equal(bobHotEvent.newTier, 1);

  // Bob took over Tie-Breaker King from Alice
  const tbTakeover = unseen.crownTakeovers.find((c) => c.crownId === 'tie_breaker_king');
  assert.ok(tbTakeover, 'Expected Tie-Breaker King takeover event');
  assert.deepEqual(tbTakeover.previousHolderIds, ['alice']);
  assert.deepEqual(tbTakeover.newHolderIds, ['bob']);
  assert.deepEqual(tbTakeover.holderIds, ['bob']);

  // Mark seen -> re-filtering must return empty
  assert.equal(markAchievementEventsSeen(unseen, storage), true);
  const afterMarking = filterUnseenAchievementEvents(changes, storage);
  assert.equal(afterMarking.newlyUnlockedBadges.length, 0);
  assert.equal(afterMarking.crownTakeovers.length, 0);

  // Tier upgrade detection (Bronze 1 -> Silver 2 on Hot Streak for Bob after 3 more wins)
  const tierUpSessions = [
    ...nextSessions,
    makeScoredSession('new-3', '2026-08-13', gBrass, [['bob', 150], ['alice', 110], ['cara', 90]]),
    makeScoredSession('new-4', '2026-08-14', gBrass, [['bob', 150], ['alice', 110], ['cara', 90]]),
    makeScoredSession('new-5', '2026-08-15', gBrass, [['bob', 150], ['alice', 110], ['cara', 90]]),
  ];
  const afterTierUp = computeAchievementsSnapshot(
    tierUpSessions,
    [gBrass],
    [pAlice, pBob, pCara]
  );
  const tierUpChanges = detectAchievementChanges(after, afterTierUp, ['bob']);
  const unseenTierUp = filterUnseenAchievementEvents(tierUpChanges, storage);
  const bobSilver = unseenTierUp.newlyUnlockedBadges.find(
    (e) => e.playerId === 'bob' && e.badgeId === 'hot_streak'
  );
  assert.ok(bobSilver, 'Expected Bob Hot Streak Silver upgrade event');
  assert.equal(bobSilver.previousTier, 1);
  assert.equal(bobSilver.newTier, 2);

  // Safe behavior when storage is null or throws
  assert.equal(seedSeenAchievementsIfNeeded(afterTierUp, null), false);
  assert.equal(markAchievementEventsSeen(tierUpChanges, null), false);
  assert.equal(
    filterUnseenAchievementEvents(tierUpChanges, null).newlyUnlockedBadges.length,
    tierUpChanges.newlyUnlockedBadges.length
  );
  const brokenStorage: StorageLike = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota exceeded');
    },
  };
  assert.equal(seedSeenAchievementsIfNeeded(afterTierUp, brokenStorage), false);
  assert.equal(markAchievementEventsSeen(tierUpChanges, brokenStorage), false);
});

test('Boss Hunter 3-vs-4 threshold, lowestScoreWins streaks, and input-order determinism', () => {
  const sessions: PlaySession[] = [];
  // Alice builds a 3-game streak (NOT 4!), then Cara beats her -> must NOT count for Boss Hunter
  for (let i = 0; i < 3; i += 1) {
    sessions.push(
      makeScoredSession(
        `bh-3-${i}`,
        addDays('2026-09-01', i),
        gDurian,
        [['alice', 2], ['bob', 5], ['cara', 8], ['dan', 11]]
      )
    );
  }
  sessions.push(
    makeScoredSession('bh-cut-3', '2026-09-04', gDurian, [
      ['cara', 1],
      ['alice', 6],
      ['bob', 9],
      ['dan', 12],
    ])
  );

  // Now Bob builds a 4-game streak AND Dan builds a 4-game streak in separate tables,
  // then Cara defeats BOTH Bob and Dan at the same table -> counts +1 (single session) for Boss Hunter!
  for (let i = 0; i < 4; i += 1) {
    const day = addDays('2026-09-05', i);
    sessions.push(
      makeScoredSession(`bob-s-${i}`, day, gDurian, [
        ['bob', 1],
        ['alice', 6],
        ['cara', 9],
        ['g1', 12],
      ], { createdAt: `${day}T10:00:00Z` })
    );
    sessions.push(
      makeScoredSession(`dan-s-${i}`, day, gDurian, [
        ['dan', 1],
        ['g2', 5],
        ['g3', 8],
        ['g4', 12],
      ], { createdAt: `${day}T11:00:00Z` })
    );
  }
  // Session 13: Cara defeats both 4-streak Bob and 4-streak Dan on a Durian tie-breaker!
  sessions.push(
    makeScoredSession(
      'bh-double-slay-tb',
      '2026-09-09',
      gDurian,
      [['cara', 2], ['alice', 2], ['bob', 8], ['dan', 12]],
      { tieBreakerWinnerIds: ['cara'] }
    )
  );
  // 1 more Durian game so Alice, Bob, Cara reach >= 10 active plays
  sessions.push(
    makeScoredSession('durian-10', '2026-09-10', gDurian, [
      ['alice', 2],
      ['cara', 3],
      ['bob', 9],
      ['dan', 12],
    ])
  );

  const forwardSnap = computeAchievementsSnapshot(
    sessions,
    [gDurian],
    [pAlice, pBob, pCara, pDan]
  );
  // Shuffled reverse input MUST yield identical snapshot (100% deterministic!)
  const reversedSnap = computeAchievementsSnapshot(
    [...sessions].reverse(),
    [gDurian],
    [pAlice, pBob, pCara, pDan]
  );

  const bossCrown = getCrown(forwardSnap, 'boss_hunter');
  assert.deepEqual(bossCrown.holderIds, ['cara']);
  assert.equal(bossCrown.value, 1);

  // Tie-breaker win on lowestScoreWins (Durian) credited to Cara
  const tbCrown = getCrown(forwardSnap, 'tie_breaker_king');
  assert.deepEqual(tbCrown.holderIds, ['cara']);
  assert.equal(tbCrown.value, 1);

  // Durian lowestScoreWins Above Par (strictly < table avg) and 4p Podium (rank <= 2) for Bob (4 straight wins!)
  assert.equal(getBadge(forwardSnap, 'bob', 'above_par').current, 4);
  assert.equal(getBadge(forwardSnap, 'bob', 'above_par').tier, 1);
  assert.equal(getBadge(forwardSnap, 'bob', 'podium_streak').current, 4);
  assert.equal(getBadge(forwardSnap, 'bob', 'podium_streak').tier, 1);

  // Determinism check: reversed input yields exact same crowns and badges
  assert.deepEqual(reversedSnap.crowns, forwardSnap.crowns);
  assert.deepEqual(
    reversedSnap.byPlayer.get('cara'),
    forwardSnap.byPlayer.get('cara')
  );
  assert.deepEqual(
    reversedSnap.byPlayer.get('bob'),
    forwardSnap.byPlayer.get('bob')
  );
});
