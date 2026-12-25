import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, Player, PlaySession } from '../types';
import {
  applySmartDefaultGates,
  buildCrewHabitProfile,
  buildWeightedVetoPool,
  computeCrewTasteProfile,
  computeGameMetrics,
  countDustyPlayedGames,
  countUnplayedGames,
  filterWhatToPlayGames,
  formatWhatToPlayShareText,
  getGameVibe,
  pickWeightedCandidate,
  scoreWhatToPlayCandidates,
} from './whatToPlay';
import { buildPublicSnapshotPayload } from './publicSnapshot';

function mkGame(overrides: Partial<BoardGame> & { id: string; name: string }): BoardGame {
  return {
    thumbnail: '',
    image: '',
    description: '',
    minPlayers: 2,
    maxPlayers: 4,
    playingTime: 60,
    yearPublished: 2022,
    bggRating: 7.8,
    status: 'own',
    addedDate: '2025-01-01',
    ...overrides,
  };
}

function mkPlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    color: '#D97757',
    createdAt: '2025-01-01',
    ...overrides,
  };
}

function mkSession(
  id: string,
  gameId: string,
  gameName: string,
  datePlayed: string,
  playerIds: string[],
  overrides: Partial<PlaySession> = {}
): PlaySession {
  return {
    id,
    status: 'completed',
    gameId,
    gameName,
    gameThumbnail: '',
    datePlayed,
    durationMinutes: 75,
    players: playerIds.map((pid, idx) => ({
      playerId: pid,
      playerName: pid,
      score: 100 - idx * 5,
      isWinner: idx === 0,
    })),
    winnerIds: playerIds.length > 0 ? [playerIds[0]] : [],
    firstPlayerMethod: 'manual',
    createdAt: `${datePlayed.slice(0, 10)}T12:00:00.000Z`,
    ...overrides,
  };
}

test('computeGameMetrics ignores draft/in_progress/pending sessions and calculates local calendar days accurately', () => {
  const brass = mkGame({ id: 'g-brass', name: 'Brass: Birmingham', playingTime: 120 });
  const parks = mkGame({ id: 'g-parks', name: 'Parks', playingTime: 50 });
  const unplayed = mkGame({ id: 'g-new', name: 'Everdell', playingTime: 60 });

  const sessions: PlaySession[] = [
    // Valid completed play 5 days before 2026-12-25
    mkSession('s1', 'g-brass', 'Brass: Birmingham', '2026-12-20', ['heo', 'hang'], {
      status: 'completed',
    }),
    // Valid completed play 20 days before 2026-12-25
    mkSession('s2', 'g-brass', 'Brass: Birmingham', '2026-12-05', ['heo', 'huy'], {
      status: 'completed',
    }),
    // Draft & in_progress sessions MUST be ignored
    mkSession('s-draft', 'g-brass', 'Brass: Birmingham', '2026-12-25', ['heo', 'hang'], {
      status: 'draft',
    }),
    mkSession('s-live', 'g-parks', 'Parks', '2026-12-25', ['heo', 'hang'], {
      status: 'in_progress',
    }),
    // Pending points result (no scores, no winners) MUST be ignored
    mkSession('s-pending', 'g-new', 'Everdell', '2026-12-25', ['heo', 'hang'], {
      status: 'completed',
      scoringMode: 'points',
      players: [
        { playerId: 'heo', playerName: 'Heo', isWinner: false },
        { playerId: 'hang', playerName: 'Hằng', isWinner: false },
      ],
      winnerIds: [],
      winnerId: undefined,
    }),
    // Completed play 75 days ago (dusty)
    mkSession('s3', 'g-parks', 'Parks', '2026-10-11', ['heo', 'hang'], {
      status: 'completed',
    }),
  ];

  const metrics = computeGameMetrics([brass, parks, unplayed], sessions, '2026-12-25');

  assert.equal(metrics['g-brass'].playCount, 2);
  assert.equal(metrics['g-brass'].lastPlayedDate, '2026-12-20');
  assert.equal(metrics['g-brass'].daysSinceLastPlayed, 5);
  assert.equal(metrics['g-brass'].recentPlays7d, 1);
  assert.equal(metrics['g-brass'].recentPlays14d, 1);
  assert.equal(metrics['g-brass'].recentPlays30d, 2);
  assert.equal(metrics['g-brass'].isDusty, false);
  assert.equal(metrics['g-brass'].sessionCountByPlayer.heo, 2);
  assert.equal(metrics['g-brass'].sessionCountByPlayer.hang, 1);

  assert.equal(metrics['g-parks'].playCount, 1);
  assert.equal(metrics['g-parks'].lastPlayedDate, '2026-10-11');
  assert.equal(metrics['g-parks'].daysSinceLastPlayed, 75);
  assert.equal(metrics['g-parks'].isDusty, true);

  assert.equal(metrics['g-new'].playCount, 0);
  assert.equal(metrics['g-new'].daysSinceLastPlayed, null);
  assert.equal(metrics['g-new'].isDusty, true);

  assert.equal(countUnplayedGames([brass, parks, unplayed], true, metrics), 1);
  assert.equal(countDustyPlayedGames([brass, parks, unplayed], true, metrics), 1);
});

test('Crew Taste strongly suppresses rarely played Light/Party fillers (Skull/Startups/Scout) for Mid/Heavy crews, while preserving them when Light filter is chosen', () => {
  const brass = mkGame({ id: 'g-brass', name: 'Brass: Birmingham', playingTime: 120, bggRating: 8.6 });
  const dune = mkGame({ id: 'g-dune', name: 'Dune: Imperium', playingTime: 110, bggRating: 8.4 });
  const arkNova = mkGame({ id: 'g-ark', name: 'Ark Nova', playingTime: 120, bggRating: 8.5 });
  const parks = mkGame({ id: 'g-parks', name: 'Parks', playingTime: 50, bggRating: 7.8 });
  const newEuro = mkGame({ id: 'g-barrage', name: 'Barrage', playingTime: 120, bggRating: 8.2 });

  const skull = mkGame({ id: 'g-skull', name: 'Skull', playingTime: 25, bggRating: 7.2 });
  const startups = mkGame({ id: 'g-startups', name: 'Startups', playingTime: 20, bggRating: 7.1 });
  const scout = mkGame({ id: 'g-scout', name: 'Scout', playingTime: 20, bggRating: 7.8 });

  const allGames = [brass, dune, arkNova, parks, newEuro, skull, startups, scout];
  const players = [
    mkPlayer({ id: 'heo', name: 'Heo' }),
    mkPlayer({ id: 'hang', name: 'Hằng' }),
    mkPlayer({ id: 'huy', name: 'Anh Huy' }),
  ];

  // Crew plays mostly Heavy/Mid Euro; Skull played once 90d ago, Startups & Scout unplayed
  const sessions: PlaySession[] = [
    mkSession('b1', 'g-brass', 'Brass: Birmingham', '2026-11-15', ['heo', 'hang', 'huy'], { durationMinutes: 120 }),
    mkSession('b2', 'g-brass', 'Brass: Birmingham', '2026-10-20', ['heo', 'hang', 'huy'], { durationMinutes: 120 }),
    mkSession('b3', 'g-brass', 'Brass: Birmingham', '2026-09-25', ['heo', 'hang', 'huy'], { durationMinutes: 115 }),
    mkSession('b4', 'g-brass', 'Brass: Birmingham', '2026-09-10', ['heo', 'hang', 'huy'], { durationMinutes: 125 }),
    mkSession('d1', 'g-dune', 'Dune: Imperium', '2026-11-10', ['heo', 'hang', 'huy'], { durationMinutes: 110 }),
    mkSession('d2', 'g-dune', 'Dune: Imperium', '2026-10-12', ['heo', 'hang', 'huy'], { durationMinutes: 105 }),
    mkSession('d3', 'g-dune', 'Dune: Imperium', '2026-09-18', ['heo', 'hang', 'huy'], { durationMinutes: 115 }),
    mkSession('a1', 'g-ark', 'Ark Nova', '2026-11-05', ['heo', 'hang', 'huy'], { durationMinutes: 130 }),
    mkSession('a2', 'g-ark', 'Ark Nova', '2026-10-02', ['heo', 'hang', 'huy'], { durationMinutes: 125 }),
    mkSession('p1', 'g-parks', 'Parks', '2026-11-18', ['heo', 'hang', 'huy'], { durationMinutes: 55 }),
    mkSession('p2', 'g-parks', 'Parks', '2026-10-18', ['heo', 'hang', 'huy'], { durationMinutes: 50 }),
    mkSession('p3', 'g-parks', 'Parks', '2026-09-22', ['heo', 'hang', 'huy'], { durationMinutes: 50 }),
    mkSession('sk1', 'g-skull', 'Skull', '2026-09-20', ['heo', 'hang', 'huy'], { durationMinutes: 15 }),
  ];

  const now = '2026-12-25';
  const metrics = computeGameMetrics(allGames, sessions, now);
  const profile = computeCrewTasteProfile(allGames, sessions);
  assert.ok(profile.vibeShare.light < 0.16, `expected light vibe share < 0.16, got ${profile.vibeShare.light}`);
  assert.ok(profile.vibeShare.heavy >= 0.5, `expected heavy vibe share >= 0.5, got ${profile.vibeShare.heavy}`);

  const scoredAll = scoreWhatToPlayCandidates(allGames, allGames, sessions, players, metrics, {
    vibeFilter: 'all',
    freshnessFilter: 'smart',
    nowDate: now,
    applySmartGates: false,
  });
  const byId = new Map(scoredAll.map((s) => [s.game.id, s]));

  // Brass (40d ago), Dune (45d ago), Parks (37d ago) MUST crush Skull, Startups, and Scout in soft weight
  assert.ok(byId.get('g-brass')!.weight > byId.get('g-skull')!.weight * 10);
  assert.ok(byId.get('g-parks')!.weight > byId.get('g-startups')!.weight * 10);
  assert.ok(byId.get('g-dune')!.weight > byId.get('g-scout')!.weight * 10);

  // Unplayed heavy Euro (Barrage) matches crew vibe so gets promoted way above unplayed Startups
  assert.ok(byId.get('g-barrage')!.weight > byId.get('g-startups')!.weight * 6);
  assert.equal(byId.get('g-barrage')!.reasonTag, 'Unplayed · Matches crew vibe');
  assert.equal(byId.get('g-startups')!.reasonTag, 'Shelf of Shame');

  // With default Smart Hard Gates ON, Skull/Startups/Scout are completely excluded (0% chance!)
  const gatedScored = scoreWhatToPlayCandidates(allGames, allGames, sessions, players, metrics, {
    vibeFilter: 'all',
    freshnessFilter: 'smart',
    nowDate: now,
  });
  const gatedIds = new Set(gatedScored.map((s) => s.game.id));
  assert.equal(gatedIds.has('g-skull'), false);
  assert.equal(gatedIds.has('g-startups'), false);
  assert.equal(gatedIds.has('g-scout'), false);
  assert.equal(gatedIds.has('g-brass'), true);
  assert.equal(gatedIds.has('g-barrage'), true);

  // When user explicitly picks vibeFilter = 'light', Skull/Startups/Scout are NOT suppressed and appear cleanly
  const lightFiltered = filterWhatToPlayGames(allGames, { shelfOnly: true, vibeFilter: 'light' });
  assert.deepEqual(
    lightFiltered.map((g) => g.id).sort(),
    ['g-scout', 'g-skull', 'g-startups']
  );
  const scoredLight = scoreWhatToPlayCandidates(lightFiltered, allGames, sessions, players, metrics, {
    vibeFilter: 'light',
    freshnessFilter: 'smart',
    nowDate: now,
  });
  assert.equal(scoredLight.length, 3);
  const skullUnpenalized = scoredLight.find((s) => s.game.id === 'g-skull')!;
  assert.ok(skullUnpenalized.weight > byId.get('g-skull')!.weight * 4);
});

test('Recent Fatigue Cooldown and Spam Decay heavily demote yesterday/spammed games below 30d-unplayed favorites', () => {
  const spammed = mkGame({ id: 'g-spammed', name: 'Ark Nova', playingTime: 120, bggRating: 8.5 });
  const rested = mkGame({ id: 'g-rested', name: 'Brass: Birmingham', playingTime: 120, bggRating: 8.5 });
  const allGames = [spammed, rested];

  const sessions: PlaySession[] = [
    // Ark Nova played 5 times in the last 14 days including yesterday
    mkSession('s1', 'g-spammed', 'Ark Nova', '2026-12-24', ['heo', 'hang']),
    mkSession('s2', 'g-spammed', 'Ark Nova', '2026-12-22', ['heo', 'hang']),
    mkSession('s3', 'g-spammed', 'Ark Nova', '2026-12-19', ['heo', 'hang']),
    mkSession('s4', 'g-spammed', 'Ark Nova', '2026-12-16', ['heo', 'hang']),
    mkSession('s5', 'g-spammed', 'Ark Nova', '2026-12-13', ['heo', 'hang']),
    // Brass played 5 times historically, last played 30 days ago
    mkSession('r1', 'g-rested', 'Brass: Birmingham', '2026-11-25', ['heo', 'hang']),
    mkSession('r2', 'g-rested', 'Brass: Birmingham', '2026-10-25', ['heo', 'hang']),
    mkSession('r3', 'g-rested', 'Brass: Birmingham', '2026-09-25', ['heo', 'hang']),
    mkSession('r4', 'g-rested', 'Brass: Birmingham', '2026-08-25', ['heo', 'hang']),
    mkSession('r5', 'g-rested', 'Brass: Birmingham', '2026-07-25', ['heo', 'hang']),
  ];

  const metrics = computeGameMetrics(allGames, sessions, '2026-12-25');
  const scored = scoreWhatToPlayCandidates(allGames, allGames, sessions, [], metrics, {
    nowDate: '2026-12-25',
  });

  const restedScore = scored.find((s) => s.game.id === 'g-rested')!;
  const spammedScore = scored.find((s) => s.game.id === 'g-spammed')!;

  assert.equal(scored[0].game.id, 'g-rested');
  assert.ok(spammedScore.cooldownMultiplier === 0.06);
  assert.ok(spammedScore.spamDecay < 0.25);
  assert.ok(restedScore.weight > spammedScore.weight * 50);
  assert.equal(restedScore.reasonTag, 'Crew favorite · 30d ago');
  assert.equal(spammedScore.reasonTag, 'Played yesterday');
});

test("Who's Playing boosts weight for selected members' favoriteGameId, specialtyGameId, and co-play history", () => {
  const gA = mkGame({ id: 'g-a', name: 'Everdell', playingTime: 60, bggRating: 8.0 });
  const gB = mkGame({ id: 'g-b', name: 'Cascadia', playingTime: 60, bggRating: 8.0 });
  const allGames = [gA, gB];

  const players = [
    mkPlayer({ id: 'hang', name: 'Hằng', favoriteGameId: 'g-a', specialtyGameId: 'g-a' }),
    mkPlayer({ id: 'loc', name: 'Lộc' }),
  ];

  // Equal global play counts & dates, but Hằng+Lộc co-played Everdell together
  const sessions: PlaySession[] = [
    mkSession('s1', 'g-a', 'Everdell', '2026-11-20', ['hang', 'loc']),
    mkSession('s2', 'g-a', 'Everdell', '2026-11-01', ['hang', 'loc']),
    mkSession('s3', 'g-b', 'Cascadia', '2026-11-20', ['other1', 'other2']),
    mkSession('s4', 'g-b', 'Cascadia', '2026-11-01', ['other1', 'other2']),
  ];

  const metrics = computeGameMetrics(allGames, sessions, '2026-12-25');
  const withoutCrew = scoreWhatToPlayCandidates(allGames, allGames, sessions, players, metrics);
  const withCrew = scoreWhatToPlayCandidates(allGames, allGames, sessions, players, metrics, {
    selectedPlayerIds: ['hang', 'loc'],
  });

  const aNoCrew = withoutCrew.find((s) => s.game.id === 'g-a')!;
  const bNoCrew = withoutCrew.find((s) => s.game.id === 'g-b')!;
  assert.ok(Math.abs(aNoCrew.weight - bNoCrew.weight) < 1e-6);

  const aCrew = withCrew.find((s) => s.game.id === 'g-a')!;
  const bCrew = withCrew.find((s) => s.game.id === 'g-b')!;
  assert.ok(aCrew.weight > bCrew.weight * 2);
  assert.equal(aCrew.reasonTag, "Crew favorite · Hằng's pick");
});

test('Shuffle Bag visits every candidate before repeating, and buildWeightedVetoPool avoids recentlyVetoedIds first', () => {
  const games = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map((id, i) =>
    mkGame({ id, name: `Game ${i + 1}`, playingTime: 60 })
  );
  const metrics = computeGameMetrics(games, [], '2026-12-25');
  const scored = scoreWhatToPlayCandidates(games, games, [], [], metrics);

  // Deterministic RNG sequence cycling through full bag without repeats
  const seen: string[] = [];
  for (let i = 0; i < scored.length; i += 1) {
    const pick = pickWeightedCandidate(scored, seen, () => 0.1);
    assert.ok(pick);
    assert.equal(seen.includes(pick.game.id), false, 'Shuffle Bag must not repeat before exhausting all items');
    seen.push(pick.game.id);
  }
  assert.equal(seen.length, scored.length);

  // Next pick after full cycle resets bag while still avoiding the immediately previous pick
  const nextCyclePick = pickWeightedCandidate(scored, seen, () => 0.99);
  assert.ok(nextCyclePick);
  assert.notEqual(nextCyclePick.game.id, seen[seen.length - 1]);

  // buildWeightedVetoPool avoids recentlyVetoedIds when enough fresh games exist
  const vetoed = ['g1', 'g2'];
  const pool = buildWeightedVetoPool(scored, 4, vetoed, () => 0.25);
  assert.equal(pool.length, 4);
  assert.equal(new Set(pool.map((p) => p.game.id)).size, 4);
  for (const item of pool) {
    assert.equal(vetoed.includes(item.game.id), false, 'must avoid recently vetoed games when fresh candidates exist');
  }

  // Backfills cleanly from recentlyVetoedIds when fresh pool is smaller than requested count
  const backfilled = buildWeightedVetoPool(scored, 5, ['g1', 'g2', 'g3', 'g4'], () => 0.25);
  assert.equal(backfilled.length, 5);
  const ids = backfilled.map((p) => p.game.id);
  assert.ok(ids.includes('g5') && ids.includes('g6'), 'must include all remaining non-vetoed items first');
});

test('Public Snapshot parity: getGameVibe classifies coop/light/heavy/mid without tags/description, sanitizeGameForPublic keeps safe tags, Solo/Freshness filters & share text work', () => {
  // Empty tags & empty description (older Public Snapshot payload compatibility)
  const coopNoTags = mkGame({ id: 'c1', name: 'Custom Co-op Engine', scoringMode: 'coop', playingTime: 60 });
  const lightNoTags = mkGame({ id: 'l1', name: 'Startups', playingTime: 40 });
  const heavyNoTags = mkGame({ id: 'h1', name: 'Dune: Imperium – Uprising', playingTime: 90 });
  const midNoTags = mkGame({ id: 'm1', name: 'Forest Shuffle', playingTime: 60, minPlayers: 2, maxPlayers: 5 });
  const soloGame = mkGame({ id: 's1', name: 'Cascadia', playingTime: 45, minPlayers: 1, maxPlayers: 4 });

  assert.equal(getGameVibe(coopNoTags), 'coop');
  assert.equal(getGameVibe(lightNoTags), 'light');
  assert.equal(getGameVibe(heavyNoTags), 'heavy');
  assert.equal(getGameVibe(midNoTags), 'mid');

  // Public Snapshot preserves clean tags while stripping description & financial/private fields
  const snap = buildPublicSnapshotPayload({
    games: [
      mkGame({
        id: 't1',
        name: 'Test Title',
        description: 'Huge private text',
        tags: ['  Euro  ', '', 'Co-op'],
        purchasePrice: 999000,
        notes: 'Private note',
      }),
    ],
    players: [],
    sessions: [],
  });
  assert.deepEqual(snap.games[0].tags, ['Euro', 'Co-op']);
  assert.equal(snap.games[0].description, '');
  assert.equal((snap.games[0] as unknown as Record<string, unknown>).notes, undefined);

  // Solo '1' filter & Freshness separation ('unplayed' vs 'dusty')
  const soloMatches = filterWhatToPlayGames([midNoTags, soloGame], {
    shelfOnly: true,
    playerCountFilter: '1',
  });
  assert.deepEqual(soloMatches.map((g) => g.id), ['s1']);

  const metrics = computeGameMetrics(
    [midNoTags, soloGame],
    [mkSession('old-1', 'm1', 'Forest Shuffle', '2026-09-01', ['heo', 'hang'])],
    '2026-12-25'
  );
  assert.deepEqual(
    filterWhatToPlayGames([midNoTags, soloGame], {
      shelfOnly: true,
      freshnessFilter: 'unplayed',
      gameMetricsMap: metrics,
    }).map((g) => g.id),
    ['s1']
  );
  assert.deepEqual(
    filterWhatToPlayGames([midNoTags, soloGame], {
      shelfOnly: true,
      freshnessFilter: 'dusty',
      gameMetricsMap: metrics,
    }).map((g) => g.id),
    ['m1']
  );

  // Share text formatting for Public Read-Only Copy Pick & Copy Consensus
  const scored = scoreWhatToPlayCandidates([midNoTags], [midNoTags], [], [], metrics);
  const pickText = formatWhatToPlayShareText(scored[0], { isConsensus: false });
  const consensusText = formatWhatToPlayShareText(scored[0], { isConsensus: true });
  assert.match(pickText, /^🎲 Tonight's pick: Forest Shuffle \(2–5p · 60m\)/);
  assert.match(consensusText, /^🏆 Table consensus: Forest Shuffle \(2–5p · 60m\)/);
});

test('Spirit Island always classifies as coop even without scoringMode or tags (Public Snapshot parity)', () => {
  const spiritEmpty = mkGame({
    id: 'g-spirit',
    name: 'Spirit Island',
    playingTime: 120,
    scoringMode: undefined,
    tags: undefined,
    description: '',
  });
  const sailEmpty = mkGame({
    id: 'g-sail',
    name: 'Sail',
    playingTime: 20,
    minPlayers: 2,
    maxPlayers: 2,
    scoringMode: undefined,
    tags: undefined,
  });
  const theCrewEmpty = mkGame({
    id: 'g-crew',
    name: 'The Crew: Mission Deep Sea',
    playingTime: 20,
    scoringMode: undefined,
    tags: ['Trick-Taking'],
  });
  assert.equal(getGameVibe(spiritEmpty), 'coop');
  assert.equal(getGameVibe(sailEmpty), 'coop');
  assert.equal(getGameVibe(theCrewEmpty), 'coop');
});

test('Smart Default Hard Gates: 3-4P/5P Mid-Heavy crew excludes 100% of 2P-only & light/small games by default, re-enables on explicit filters, respects 2P/party crews, and falls back safely', () => {
  const brass = mkGame({ id: 'g-brass', name: 'Brass: Birmingham', minPlayers: 2, maxPlayers: 4, playingTime: 120 });
  const dune = mkGame({ id: 'g-dune', name: 'Dune: Imperium', minPlayers: 1, maxPlayers: 4, playingTime: 110 });
  const forest = mkGame({ id: 'g-forest', name: 'Forest Shuffle', minPlayers: 2, maxPlayers: 5, playingTime: 60 });
  const everdellDuo = mkGame({ id: 'g-duo', name: 'Everdell Duo', minPlayers: 1, maxPlayers: 2, playingTime: 45 });
  const splendorDuel = mkGame({ id: 'g-splendor-duel', name: 'Splendor Duel', minPlayers: 2, maxPlayers: 2, playingTime: 30 });
  const compile = mkGame({ id: 'g-compile', name: 'Compile', minPlayers: 2, maxPlayers: 2, playingTime: 25 });
  const skull = mkGame({ id: 'g-skull', name: 'Skull', minPlayers: 3, maxPlayers: 6, playingTime: 20 });
  const startups = mkGame({ id: 'g-startups', name: 'Startups', minPlayers: 3, maxPlayers: 7, playingTime: 20 });
  const scout = mkGame({ id: 'g-scout', name: 'Scout', minPlayers: 2, maxPlayers: 5, playingTime: 20 });
  const flip7 = mkGame({ id: 'g-flip7', name: 'Flip 7', minPlayers: 3, maxPlayers: 8, playingTime: 20 });

  const catalog = [brass, dune, forest, everdellDuo, splendorDuel, compile, skull, startups, scout, flip7];
  const players = [
    mkPlayer({ id: 'p1', name: 'Heo' }),
    mkPlayer({ id: 'p2', name: 'Hằng' }),
    mkPlayer({ id: 'p3', name: 'Huy' }),
    mkPlayer({ id: 'p4', name: 'Lộc' }),
    mkPlayer({ id: 'p5', name: 'Quyên' }),
  ];

  // 1. Typical 3–4P (occasionally 5P) Mid/Heavy crew (10 sessions: 4x 3P, 4x 4P, 2x 5P; 1x 20m Flip 7)
  const crewSessions: PlaySession[] = [
    mkSession('c1', 'g-brass', 'Brass: Birmingham', '2026-11-01', ['p1', 'p2', 'p3'], { durationMinutes: 120 }),
    mkSession('c2', 'g-brass', 'Brass: Birmingham', '2026-11-05', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 130 }),
    mkSession('c3', 'g-dune', 'Dune: Imperium', '2026-11-10', ['p1', 'p2', 'p3'], { durationMinutes: 110 }),
    mkSession('c4', 'g-dune', 'Dune: Imperium', '2026-11-12', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 115 }),
    mkSession('c5', 'g-forest', 'Forest Shuffle', '2026-11-15', ['p1', 'p2', 'p3', 'p4', 'p5'], { durationMinutes: 60 }),
    mkSession('c6', 'g-forest', 'Forest Shuffle', '2026-11-18', ['p1', 'p2', 'p3'], { durationMinutes: 55 }),
    mkSession('c7', 'g-brass', 'Brass: Birmingham', '2026-11-20', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 120 }),
    mkSession('c8', 'g-dune', 'Dune: Imperium', '2026-11-22', ['p1', 'p2', 'p3'], { durationMinutes: 105 }),
    mkSession('c9', 'g-forest', 'Forest Shuffle', '2026-11-25', ['p1', 'p2', 'p3', 'p4', 'p5'], { durationMinutes: 65 }),
    mkSession('c10', 'g-flip7', 'Flip 7', '2026-11-26', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 20 }),
  ];

  const habit = buildCrewHabitProfile(catalog, crewSessions);
  assert.equal(habit.shouldExcludeTwoPlayerOnly, true);
  assert.equal(habit.shouldExcludeLightByDefault, true);
  assert.equal(habit.typicalRangeLabel, '3–5P');
  assert.ok(habit.lightTimeShare < 0.05);

  const metrics = computeGameMetrics(catalog, crewSessions, '2026-12-25');
  const defaultGated = applySmartDefaultGates(catalog, habit, {
    freshnessFilter: 'smart',
    playerCountFilter: 'any',
    durationFilter: 'any',
    vibeFilter: 'all',
  });
  assert.equal(defaultGated.appliedSmartGates.excludedTwoPlayerOnly, true);
  assert.equal(defaultGated.appliedSmartGates.excludedLightParty, true);
  assert.equal(defaultGated.appliedSmartGates.typicalRangeLabel, '3–5P');

  const defaultScored = scoreWhatToPlayCandidates(catalog, catalog, crewSessions, players, metrics, {
    freshnessFilter: 'smart',
    playerCountFilter: 'any',
    durationFilter: 'any',
    vibeFilter: 'all',
    nowDate: '2026-12-25',
  });
  const defaultIds = defaultScored.map((s) => s.game.id).sort();
  assert.deepEqual(defaultIds, ['g-brass', 'g-dune', 'g-forest']);
  for (const forbiddenId of ['g-duo', 'g-splendor-duel', 'g-compile', 'g-skull', 'g-startups', 'g-scout', 'g-flip7']) {
    assert.equal(defaultIds.includes(forbiddenId), false, `${forbiddenId} must have 0% appearance in Crew Mix default`);
  }

  // 2. Explicit filters immediately unlock 2P-only and Light/Quick games
  const explicit2P = scoreWhatToPlayCandidates(
    filterWhatToPlayGames(catalog, { shelfOnly: true, playerCountFilter: '2' }),
    catalog,
    crewSessions,
    players,
    metrics,
    { freshnessFilter: 'smart', playerCountFilter: '2', nowDate: '2026-12-25' }
  ).map((s) => s.game.id);
  assert.ok(explicit2P.includes('g-duo'), '2P filter must unlock Everdell Duo');
  assert.equal(explicit2P.includes('g-scout'), false, 'Light gate still active when only 2P is picked');

  const twoCrewSelected = applySmartDefaultGates(catalog, habit, {
    freshnessFilter: 'smart',
    playerCountFilter: 'any',
    selectedPlayerIds: ['p1', 'p2'],
  });
  assert.equal(twoCrewSelected.appliedSmartGates.excludedTwoPlayerOnly, false);
  assert.ok(twoCrewSelected.games.some((g) => g.id === 'g-duo'), "Who's Playing with 2 players unlocks 2P-only games");

  const explicitLight = scoreWhatToPlayCandidates(
    filterWhatToPlayGames(catalog, { shelfOnly: true, vibeFilter: 'light' }),
    catalog,
    crewSessions,
    players,
    metrics,
    { freshnessFilter: 'smart', vibeFilter: 'light', nowDate: '2026-12-25' }
  ).map((s) => s.game.id);
  assert.ok(explicitLight.includes('g-skull') && explicitLight.includes('g-startups') && explicitLight.includes('g-scout'));

  const explicitQuick = scoreWhatToPlayCandidates(
    filterWhatToPlayGames(catalog, { shelfOnly: true, durationFilter: 'quick' }),
    catalog,
    crewSessions,
    players,
    metrics,
    { freshnessFilter: 'smart', durationFilter: 'quick', nowDate: '2026-12-25' }
  ).map((s) => s.game.id);
  assert.ok(explicitQuick.includes('g-skull') && explicitQuick.includes('g-flip7'));

  // 3. Dedicated 2P / Party crew: gates MUST NOT mis-exclude their games
  const twoPlayerPartySessions: PlaySession[] = [
    mkSession('tp1', 'g-duo', 'Everdell Duo', '2026-11-01', ['p1', 'p2'], { durationMinutes: 45 }),
    mkSession('tp2', 'g-splendor-duel', 'Splendor Duel', '2026-11-05', ['p1', 'p2'], { durationMinutes: 30 }),
    mkSession('tp3', 'g-compile', 'Compile', '2026-11-10', ['p1', 'p2'], { durationMinutes: 25 }),
    mkSession('tp4', 'g-scout', 'Scout', '2026-11-12', ['p1', 'p2', 'p3'], { durationMinutes: 20 }),
    mkSession('tp5', 'g-skull', 'Skull', '2026-11-15', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 25 }),
    mkSession('tp6', 'g-flip7', 'Flip 7', '2026-11-18', ['p1', 'p2', 'p3'], { durationMinutes: 20 }),
  ];
  const partyHabit = buildCrewHabitProfile(catalog, twoPlayerPartySessions);
  assert.equal(partyHabit.shouldExcludeTwoPlayerOnly, false, '50% 2P crew must NOT exclude 2P-only games');
  assert.equal(partyHabit.shouldExcludeLightByDefault, false, 'majority light-time crew must NOT exclude light games');

  // 4. Safe fallback: shelf containing ONLY 2P/party games must never return empty
  const onlySmallAnd2P = [everdellDuo, splendorDuel, compile, skull];
  const fallbackSmall = applySmartDefaultGates(onlySmallAnd2P, habit, { freshnessFilter: 'smart' });
  assert.ok(fallbackSmall.games.length > 0, 'must relax Light gate to avoid empty pool');
  assert.equal(fallbackSmall.appliedSmartGates.excludedLightParty, false);
  assert.equal(fallbackSmall.appliedSmartGates.excludedTwoPlayerOnly, true);
  assert.deepEqual(fallbackSmall.games.map((g) => g.id), ['g-skull']);

  const only2P = [everdellDuo, splendorDuel, compile];
  const fallback2P = applySmartDefaultGates(only2P, habit, { freshnessFilter: 'smart' });
  assert.equal(fallback2P.games.length, 3, 'must relax both gates when shelf only has 2P-only games');
  assert.equal(fallback2P.appliedSmartGates.excludedTwoPlayerOnly, false);
  assert.equal(fallback2P.appliedSmartGates.excludedLightParty, false);
});

test('getGameVibe never demotes Card Game Euros/Mid games (Wingspan/Everdell/Ark Nova/Harmonies) to light and syncs all canonical Co-op presets', () => {
  const wingspan = mkGame({
    id: 'g-wingspan',
    name: 'Wingspan',
    playingTime: 70,
    tags: ['Animals', 'Card Game', 'Engine Building'],
  });
  const everdell = mkGame({
    id: 'g-everdell',
    name: 'Everdell',
    playingTime: 60,
    tags: ['Card Game', 'Worker Placement'],
  });
  const arkNova = mkGame({
    id: 'g-ark-card',
    name: 'Ark Nova',
    playingTime: 120,
    tags: ['Animals', 'Card Game', 'Economic'],
  });
  const harmonies = mkGame({
    id: 'g-harmonies',
    name: 'Harmonies',
    playingTime: 30,
    tags: ['Abstract', 'Animals', 'Tile Placement'],
  });
  const kinfire = mkGame({ id: 'g-kinfire', bggId: '406174', name: "Kinfire Delve: Callous' Lab", playingTime: 60 });
  const marvelUnited = mkGame({ id: 'g-mu', bggId: '298047', name: 'Marvel United', playingTime: 45 });
  const regicide = mkGame({ id: 'g-regicide', bggId: '307002', name: 'Regicide', playingTime: 20 });
  const semiCoop = mkGame({
    id: 'g-nemesis',
    name: 'Nemesis',
    playingTime: 120,
    tags: ['Semi-Cooperative', 'Sci-Fi'],
  });

  assert.equal(getGameVibe(wingspan), 'mid');
  assert.equal(getGameVibe(everdell), 'mid');
  assert.equal(getGameVibe(arkNova), 'heavy');
  assert.equal(getGameVibe(harmonies), 'mid');
  assert.equal(getGameVibe(kinfire), 'coop');
  assert.equal(getGameVibe(marvelUnited), 'coop');
  assert.equal(getGameVibe(regicide), 'coop');
  assert.notEqual(getGameVibe(semiCoop), 'coop');

  // Smart Gate 2 (excluding Light/Party) MUST keep Wingspan, Everdell, Ark Nova, Harmonies, and Regicide (Co-op)
  const skull = mkGame({ id: 'g-skull', name: 'Skull', playingTime: 20, minPlayers: 3, maxPlayers: 6 });
  const pool = [wingspan, everdell, arkNova, harmonies, kinfire, regicide, skull];
  const heavyHabit = buildCrewHabitProfile(pool, [
    mkSession('h1', 'g-ark-card', 'Ark Nova', '2026-11-01', ['p1', 'p2', 'p3'], { durationMinutes: 120 }),
    mkSession('h2', 'g-ark-card', 'Ark Nova', '2026-11-05', ['p1', 'p2', 'p3'], { durationMinutes: 120 }),
    mkSession('h3', 'g-wingspan', 'Wingspan', '2026-11-10', ['p1', 'p2', 'p3'], { durationMinutes: 70 }),
    mkSession('h4', 'g-everdell', 'Everdell', '2026-11-15', ['p1', 'p2', 'p3', 'p4'], { durationMinutes: 65 }),
    mkSession('h5', 'g-harmonies', 'Harmonies', '2026-11-20', ['p1', 'p2', 'p3'], { durationMinutes: 35 }),
  ]);
  assert.equal(heavyHabit.shouldExcludeLightByDefault, true);

  const gated = applySmartDefaultGates(pool, heavyHabit, { freshnessFilter: 'smart' });
  const ids = new Set(gated.games.map((g) => g.id));
  assert.equal(ids.has('g-wingspan'), true);
  assert.equal(ids.has('g-everdell'), true);
  assert.equal(ids.has('g-ark-card'), true);
  assert.equal(ids.has('g-harmonies'), true);
  assert.equal(ids.has('g-kinfire'), true);
  assert.equal(ids.has('g-regicide'), true);
  assert.equal(ids.has('g-skull'), false);
});
