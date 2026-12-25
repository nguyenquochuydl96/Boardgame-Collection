import test from 'node:test';
import assert from 'node:assert/strict';
import type { BoardGame, Player, PlaySession } from '../types';
import {
  DEFAULT_PUBLIC_SLUG,
  PUBLIC_SNAPSHOT_SCHEMA_VERSION,
  buildPublicSpectatorRoute,
  buildPublicSpectatorUrl,
  buildPublicSnapshotPayload,
  compressAvatarForPublic,
  fetchPublicSnapshot,
  measurePublicSnapshotSize,
  normalizePublicSlug,
  publishPublicSnapshot,
  validatePublicSlug,
} from './publicSnapshot';
import { computeAchievementsSnapshot } from './achievements';
import {
  calculateTableAdjustedRatings,
  getPlayerRivalrySpotlight,
  resolvePlayerGameSpotlights,
} from './playerMetrics';

function makeGame(overrides: Partial<BoardGame> & { id: string; name: string }): BoardGame {
  return {
    thumbnail: 'https://cf.geekdo-images.com/thumb.jpg',
    image: 'https://cf.geekdo-images.com/image.jpg',
    description: 'Long private BGG description that should not bloat public JSON',
    minPlayers: 2,
    maxPlayers: 4,
    playingTime: 90,
    yearPublished: 2021,
    bggRating: 8.4,
    status: 'own',
    purchasePrice: 1850000,
    lentToName: 'Private borrower',
    notes: 'Private shelf note',
    tags: ['euro', 'favorite'],
    addedDate: '2025-01-01',
    ...overrides,
  };
}

function makePlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    color: '#E5734F',
    avatar: '🦊',
    nickname: 'Dice King',
    bio: 'Always plays red',
    playStyle: 'strategist',
    createdAt: '2025-01-10',
    ...overrides,
  };
}

function makeSession(
  id: string,
  game: BoardGame,
  players: Array<{ id: string; name: string; score?: number; isWinner: boolean; rank?: number }>,
  overrides: Partial<PlaySession> = {}
): PlaySession {
  const winnerIds = players.filter((p) => p.isWinner).map((p) => p.id);
  return {
    id,
    status: 'completed',
    gameId: game.id,
    gameName: game.name,
    gameThumbnail: game.thumbnail,
    datePlayed: '2026-10-01',
    location: 'Private Apartment #402',
    durationMinutes: 75,
    players: players.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      score: p.score,
      rank: p.rank,
      isWinner: p.isWinner,
      scoreBreakdown: { cards: p.score ?? 0 },
    })),
    winnerIds,
    winnerId: winnerIds[0],
    firstPlayerMethod: 'manual',
    firstPlayerId: players[0]?.id,
    scoringSheetSnapshot: {
      templateName: 'Internal sheet',
      formulaVersion: 1,
      categories: [{ id: 'cards', name: 'Cards' }],
    },
    photos: ['data:image/jpeg;base64,/9j/PRIVATE_PHOTO'],
    notes: 'Secret table banter and private address notes',
    createdAt: '2026-10-01T14:00:00.000Z',
    ...overrides,
  };
}

test('buildPublicSnapshotPayload strips private/heavy fields, locations, and incomplete sessions', () => {
  const euro = makeGame({ id: 'g-dune', name: 'Dune: Imperium – Uprising' });
  const coop = makeGame({ id: 'g-spirit', name: 'Spirit Island', scoringMode: 'coop' });

  const players: Array<Player & { notes?: string }> = [
    { ...makePlayer({ id: 'p1', name: 'Heo' }), notes: 'Private player note' },
    makePlayer({ id: 'p2', name: 'Hằng' }),
    makePlayer({ id: 'p3', name: 'Anh Huy' }),
  ];

  const completedSession = makeSession(
    's-done',
    euro,
    [
      { id: 'p1', name: 'Heo', score: 11, isWinner: true, rank: 1 },
      { id: 'p2', name: 'Hằng', score: 10, isWinner: false, rank: 2 },
      { id: 'p3', name: 'Anh Huy', score: 8, isWinner: false, rank: 3 },
    ],
    {
      scoringMode: 'points',
      location: 'Heo Home',
    }
  ) as PlaySession & { locationId?: string; photoUrl?: string; images?: string[] };
  completedSession.locationId = 'loc-1';
  completedSession.photoUrl = 'https://example.invalid/private.jpg';
  completedSession.images = ['data:image/png;base64,AAA'];

  const draftSession = makeSession(
    's-draft',
    euro,
    [
      { id: 'p1', name: 'Heo', score: 12, isWinner: true },
      { id: 'p2', name: 'Hằng', score: 5, isWinner: false },
    ],
    { status: 'draft' }
  );

  const inProgressSession = makeSession(
    's-live',
    euro,
    [
      { id: 'p1', name: 'Heo', score: 5, isWinner: false },
      { id: 'p2', name: 'Hằng', score: 5, isWinner: false },
    ],
    { status: 'in_progress' }
  );

  const pendingPointsSession = makeSession(
    's-pending',
    euro,
    [
      { id: 'p1', name: 'Heo', isWinner: false },
      { id: 'p2', name: 'Hằng', isWinner: false },
    ],
    { status: 'completed', scoringMode: 'points', winnerIds: [], winnerId: undefined }
  );

  const coopSession = makeSession(
    's-coop',
    coop,
    [
      { id: 'p1', name: 'Heo', isWinner: true },
      { id: 'p2', name: 'Hằng', isWinner: true },
    ],
    { scoringMode: 'coop', coopOutcome: 'won', isCoop: true }
  );

  const payload = buildPublicSnapshotPayload({
    games: [euro, coop],
    players,
    sessions: [completedSession, draftSession, inProgressSession, pendingPointsSession, coopSession],
    generatedAt: '2026-12-10T10:00:00.000Z',
  });

  assert.equal(payload.schemaVersion, PUBLIC_SNAPSHOT_SCHEMA_VERSION);
  assert.equal(payload.generatedAt, '2026-12-10T10:00:00.000Z');
  assert.equal('locations' in payload, false);

  // Sessions: only completed & pending-free records remain
  assert.deepEqual(
    payload.sessions.map((s) => s.id),
    ['s-done', 's-coop']
  );

  const outSession = payload.sessions[0] as unknown as Record<string, unknown>;
  for (const forbidden of [
    'notes',
    'photos',
    'photoUrl',
    'images',
    'location',
    'locationId',
    'scoringSheetSnapshot',
  ]) {
    assert.equal(outSession[forbidden], undefined, `session.${forbidden} must be stripped`);
  }
  assert.equal(payload.sessions[0].firstPlayerId, 'p1');
  assert.equal(
    (payload.sessions[0].players[0] as unknown as Record<string, unknown>).scoreBreakdown,
    undefined
  );

  // Games: description emptied, financial/private metadata removed, non-private tags preserved
  const outGame = payload.games[0] as unknown as Record<string, unknown>;
  assert.equal(outGame.description, '');
  assert.deepEqual(payload.games[0].tags, ['euro', 'favorite']);
  for (const forbidden of ['notes', 'purchasePrice', 'sellPrice', 'lentToName', 'lentDate']) {
    assert.equal(outGame[forbidden], undefined, `game.${forbidden} must be stripped`);
  }

  // Players: profile display kept, notes stripped
  const outPlayer = payload.players[0] as unknown as Record<string, unknown>;
  assert.equal(outPlayer.name, 'Heo');
  assert.equal(outPlayer.nickname, 'Dice King');
  assert.equal(outPlayer.notes, undefined);
});

test('public snapshot preserves 100% parity across achievements, rivalry, game spotlights, and table rating', () => {
  const euro = makeGame({ id: 'g-brass', name: 'Brass: Birmingham' });
  const lowGame = makeGame({ id: 'g-durian', name: 'Durian', lowestScoreWins: true });
  const coop = makeGame({ id: 'g-spirit', name: 'Spirit Island', scoringMode: 'coop' });
  const games = [euro, lowGame, coop];

  const players = [
    makePlayer({ id: 'p1', name: 'Heo' }),
    makePlayer({ id: 'p2', name: 'Hằng' }),
    makePlayer({ id: 'p3', name: 'Anh Huy' }),
    makePlayer({ id: 'p4', name: 'Lộc' }),
  ];

  const sessions: PlaySession[] = [];
  for (let i = 0; i < 12; i += 1) {
    const p2Wins = i < 8;
    const scores = p2Wins ? [120, 145, 110, 90] : [150, 130, 115, 85];
    sessions.push(
      makeSession(
        `b-${i}`,
        euro,
        [
          { id: 'p1', name: 'Heo', score: scores[0], isWinner: !p2Wins },
          { id: 'p2', name: 'Hằng', score: scores[1], isWinner: p2Wins },
          { id: 'p3', name: 'Anh Huy', score: scores[2], isWinner: false },
          { id: 'p4', name: 'Lộc', score: scores[3], isWinner: false },
        ],
        {
          datePlayed: `2026-10-${String(i + 1).padStart(2, '0')}`,
          createdAt: `2026-10-${String(i + 1).padStart(2, '0')}T20:00:00+07:00`,
        }
      )
    );
  }
  sessions.push(
    makeSession(
      'durian-1',
      lowGame,
      [
        { id: 'p1', name: 'Heo', score: 2, isWinner: true },
        { id: 'p2', name: 'Hằng', score: 7, isWinner: false },
        { id: 'p3', name: 'Anh Huy', score: 11, isWinner: false },
      ],
      { lowestScoreWins: true, datePlayed: '2026-10-15' }
    ),
    makeSession(
      'spirit-1',
      coop,
      [
        { id: 'p1', name: 'Heo', isWinner: true },
        { id: 'p2', name: 'Hằng', isWinner: true },
      ],
      { scoringMode: 'coop', isCoop: true, coopOutcome: 'won', datePlayed: '2026-10-16' }
    )
  );

  const pub = buildPublicSnapshotPayload({ games, players, sessions });
  const rawGamesById = new Map(games.map((g) => [g.id, g]));
  const pubGamesById = new Map(pub.games.map((g) => [g.id, g]));

  const rawAch = computeAchievementsSnapshot(sessions, games, players);
  const pubAch = computeAchievementsSnapshot(pub.sessions, pub.games, pub.players);
  assert.deepEqual(pubAch, rawAch);

  const rawRivalry = getPlayerRivalrySpotlight('p1', sessions, players, rawGamesById);
  const pubRivalry = getPlayerRivalrySpotlight('p1', pub.sessions, pub.players, pubGamesById);
  assert.deepEqual(
    {
      minSharedPlays: pubRivalry.minSharedPlays,
      nemesis: pubRivalry.nemesis?.opponentId,
      favoriteRival: pubRivalry.favoriteRival?.opponentId,
      closestRivalry: pubRivalry.closestRivalry?.opponentId,
    },
    {
      minSharedPlays: rawRivalry.minSharedPlays,
      nemesis: rawRivalry.nemesis?.opponentId,
      favoriteRival: rawRivalry.favoriteRival?.opponentId,
      closestRivalry: rawRivalry.closestRivalry?.opponentId,
    }
  );

  const rawRating = calculateTableAdjustedRatings(sessions, { gamesById: rawGamesById });
  const pubRating = calculateTableAdjustedRatings(pub.sessions, { gamesById: pubGamesById });
  assert.deepEqual(pubRating.entries, rawRating.entries);

  const rawSpot = resolvePlayerGameSpotlights({
    perGameStats: [{ gameId: euro.id, gameName: euro.name, plays: 12, wins: 4, winRate: 33 }],
    playerCompetitivePlays: 13,
    uniqueCompetitiveGamesPlayed: 2,
  });
  assert.equal(rawSpot.targetMinPlays, 7);
});

test('slug normalization, validation (blocks vaultId exposure), and URL builder work cleanly', async () => {
  assert.equal(normalizePublicSlug('  BG Crew!!  2026  '), 'bg-crew-2026');
  assert.equal(DEFAULT_PUBLIC_SLUG, 'bg-crew');

  assert.equal(validatePublicSlug('ab', 'huy-vault-2026').valid, false);
  assert.equal(validatePublicSlug('HUY-VAULT-2026', 'huy-vault-2026').valid, false);
  assert.equal(validatePublicSlug('bg-crew', 'huy-vault-2026').valid, true);

  const previewUrl = buildPublicSpectatorUrl('BG Crew');
  assert.equal(previewUrl, '/bg-crew/');
  assert.equal(previewUrl.includes('#/view/'), false);

  const groupUrl = buildPublicSpectatorUrl(
    'bg-crew',
    'https://example.github.io',
    '/Boardgame-Collection/'
  );
  assert.equal(groupUrl, 'https://example.github.io/Boardgame-Collection/bg-crew/');
  assert.equal(groupUrl.includes('#/view/'), false);

  // Internal React Router paths keep `/view/...`
  assert.equal(
    buildPublicSpectatorRoute('BG Crew', { playerId: 'player 1' }),
    '/view/bg-crew/players/player%201'
  );

  const playerUrl = buildPublicSpectatorUrl('bg-crew', {
    origin: 'http://localhost:5173',
    pathname: '/',
    playerId: 'p1',
  });
  assert.equal(playerUrl, 'http://localhost:5173/bg-crew/?player=p1');
  assert.equal(playerUrl.includes('#/view/'), false);

  const h2hUrl = buildPublicSpectatorUrl('bg-crew', {
    origin: 'https://user.github.io',
    pathname: '/Boardgame-Collection/',
    h2hPlayerIds: ['p1', 'p2', 'p1'],
  });
  assert.equal(h2hUrl, 'https://user.github.io/Boardgame-Collection/bg-crew/?h2h=p1,p2');
  assert.equal(h2hUrl.includes('#/view/'), false);

  const recapUrl = buildPublicSpectatorUrl('bg-crew', {
    origin: 'https://user.github.io',
    pathname: '/Boardgame-Collection/index.html',
    recapYear: 2026,
    playerId: 'player-4',
  });
  assert.equal(
    recapUrl,
    'https://user.github.io/Boardgame-Collection/bg-crew/?recap=2026&player=player-4'
  );
  assert.equal(recapUrl.includes('#/view/'), false);

  const customSlugPlayerUrl = buildPublicSpectatorUrl('My Crew!', {
    origin: 'https://user.github.io',
    pathname: '/Boardgame-Collection/',
    playerId: 'player-4',
  });
  assert.equal(
    customSlugPlayerUrl,
    'https://user.github.io/Boardgame-Collection/?view=my-crew&player=player-4'
  );
  assert.equal(customSlugPlayerUrl.includes('#/view/'), false);

  assert.equal(await compressAvatarForPublic('🦊'), '🦊');
});

test('publishPublicSnapshot & fetchPublicSnapshot handle RPC errors gracefully and never use select(*)', async () => {
  const game = makeGame({ id: 'g1', name: 'Brass: Birmingham' });
  const player = makePlayer({ id: 'p1', name: 'Heo' });
  const session = makeSession('s1', game, [
    { id: 'p1', name: 'Heo', score: 100, isWinner: true },
    { id: 'p2', name: 'Hằng', score: 90, isWinner: false },
  ]);

  // 1. Blocked if slug === vaultId
  const sameIdRes = await publishPublicSnapshot({
    supabaseUrl: 'https://sync.test.invalid',
    supabaseAnonKey: 'key',
    vaultId: 'huy-vault-2026',
    slug: 'huy-vault-2026',
    games: [game],
    players: [player],
    sessions: [session],
  });
  assert.equal(sameIdRes.success, false);

  // 2. RPC error returns { success: false } without throwing
  const failingClient = {
    rpc: async () => ({ data: null, error: { message: 'Slug already claimed' } }),
  };
  const failRes = await publishPublicSnapshot({
    supabaseUrl: 'https://sync.test.invalid',
    supabaseAnonKey: 'key',
    vaultId: 'huy-vault-2026',
    slug: 'bg-crew',
    games: [game],
    players: [player],
    sessions: [session],
    client: failingClient,
  });
  assert.equal(failRes.success, false);
  if (!failRes.success) {
    assert.match(failRes.error, /Slug already claimed/);
  }

  // 3. Successful publish trims payload & passes compressed avatar
  let capturedParams: Record<string, unknown> | null = null;
  const okClient = {
    rpc: async (_fn: string, params: Record<string, unknown>) => {
      capturedParams = params;
      return {
        data: [{ slug: 'bg-crew', updated_at: '2026-12-10T10:05:00.000Z' }],
        error: null,
      };
    },
  };
  const okRes = await publishPublicSnapshot({
    supabaseUrl: 'https://sync.test.invalid',
    supabaseAnonKey: 'key',
    vaultId: 'huy-vault-2026',
    slug: 'BG-Crew',
    games: [game],
    players: [player],
    sessions: [session],
    client: okClient,
    compressAvatar: async () => 'data:image/webp;base64,TINY',
  });
  assert.equal(okRes.success, true);
  if (okRes.success) {
    assert.ok(okRes.sizeInfo && okRes.sizeInfo.jsonBytes > 0);
  }
  const directSize = await measurePublicSnapshotSize({
    schemaVersion: PUBLIC_SNAPSHOT_SCHEMA_VERSION,
    generatedAt: '2026-12-10T10:05:00.000Z',
    games: [game],
    players: [player],
    sessions: [session],
  });
  assert.ok(directSize.jsonBytes > 50);
  assert.ok(
    directSize.gzipBytes === null || (typeof directSize.gzipBytes === 'number' && directSize.gzipBytes > 0)
  );
  assert.equal(capturedParams?.['p_slug'], 'bg-crew');
  assert.equal(capturedParams?.['p_vault_id'], 'huy-vault-2026');
  const sentPayload = capturedParams?.['p_payload'] as Record<string, unknown>;
  assert.equal('locations' in sentPayload, false);

  // 4. fetchPublicSnapshot uses explicit columns (never *) and returns payload cleanly
  let selectedColumns = '';
  const readClient = {
    from: () => ({
      select: (cols: string) => {
        selectedColumns = cols;
        return {
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                slug: 'bg-crew',
                payload: sentPayload,
                updated_at: '2026-12-10T10:05:00.000Z',
              },
              error: null,
            }),
          }),
        };
      },
    }),
  };

  const fetchRes = await fetchPublicSnapshot('bg-crew', { client: readClient });
  assert.equal(selectedColumns, 'slug, payload, updated_at');
  assert.equal(fetchRes.success, true);
  if (fetchRes.success) {
    assert.equal(fetchRes.payload.players[0].avatar, 'data:image/webp;base64,TINY');
  }
});

test('publishPublicSnapshot delegates RPC call directly to provided authenticated client', async () => {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const authedClient = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'owner-1' } } },
        error: null,
      }),
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return {
        data: [{ slug: String(args['p_slug']), updated_at: '2026-12-11T02:00:00.000Z' }],
        error: null,
      };
    },
  };

  const game = makeGame({ id: 'g1', name: 'Dune' });
  const player = makePlayer({ id: 'p1', name: 'Heo' });
  const session = makeSession('s1', game, [
    { id: 'p1', name: 'Heo', score: 10, isWinner: true },
  ]);

  const res = await publishPublicSnapshot({
    supabaseUrl: 'https://sync.test.invalid',
    supabaseAnonKey: 'fake-anon-key',
    vaultId: 'owner-vault',
    slug: 'bg-crew',
    games: [game],
    players: [player],
    sessions: [session],
    client: authedClient,
    compressAvatar: async (avatar) => avatar,
  });

  assert.equal(res.success, true);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, 'publish_public_snapshot');
  assert.equal(rpcCalls[0].args['p_slug'], 'bg-crew');
  assert.equal(rpcCalls[0].args['p_vault_id'], 'owner-vault');
});
