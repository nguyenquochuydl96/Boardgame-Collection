import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SessionDetailPage } from '../pages/SessionDetailPage';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { correspondent, drawFolio, musicDesk } from './shareCardFolio';
import { drawMagazine } from './shareCardMagazine';
import { computeEditorialDensityTier, computeMatchVitals, fitCoverBox, partitionSharePlayers, resolveMagazineFocalY } from './shareCardEditorial';
import { DOT_RADIUS, leaders } from './shareCardLedger';
import { pressMasthead, TEXT, type, W, H } from './shareCardPrint';
import { buildCoverFallbackCandidates, loadFirstCanvasImageSafe } from './shareCardRenderer';
import { BoardGame, PlaySession, Player, GameLocation } from '../types';
import {
  resolveGameScoringMode,
  isCoopSession,
  isWinOnlySession,
  resolveLowestScoreWins,
} from './utils';
import { analyzeBottomTable, buildSessionShareCardData, buildProxiedImageUrl, getShareCardHonourees, resolveShareEditorialWords, interpolateShareEditorial, resolveActiveContextPools, MAX_CUSTOM_DISPATCH, normalizeShareCardStyle, type Newsroom, type SessionShareCardData, type ShareCardFormat } from './shareCard';
import { pushRecent } from './shareCardHistory';

const editorialFacts = (overrides: Partial<Newsroom> = {}): Newsroom => ({
  mode: 'points', desk: 'standard', gameTitle: 'Ark Nova', lowest: false,
  roster: [{ name: 'Hằng', score: 100, won: true }, { name: 'Huy', score: 90, won: false }],
  ...overrides,
});

test('editorial words rank 2/3/4/7 players without mutating facts; two-player roles coincide', () => {
  for (const size of [2, 3, 4, 7]) for (const lowest of [false, true]) {
    const roster = Array.from({ length: size }, (_, i) => ({ name: `Player ${i}`, score: lowest ? i * 10 : 100 - i * 10, won: i === 0 }));
    const facts = editorialFacts({ roster: [roster[0], ...roster.slice(1).reverse()], lowest });
    const before = structuredClone(facts), words = resolveShareEditorialWords(facts);
    assert.equal(words.winner, 'Player 0');
    assert.equal(words.runnerUp, 'Player 1');
    assert.equal(words.last, `Player ${size - 1}`);
    assert.equal(words.margin, '10');
    assert.equal(words.score, lowest ? '0' : '100');
    assert.equal(words.lastScore, String(lowest ? (size - 1) * 10 : 100 - (size - 1) * 10));
    if (size === 2) assert.equal(words.runnerUp, words.last);
    assert.deepEqual(facts, before);
  }
});

test('editorial words group tied runners and last places and retain every shared winner', () => {
  const roster = [
    { name: 'An', score: 100, won: true }, { name: 'Bình', score: 100, won: true },
    { name: 'Chi', score: 100, won: true }, { name: 'Dũng', score: 80, won: false },
    { name: 'Em', score: 80, won: false }, { name: 'Giang', score: 20, won: false },
    { name: 'Hà', score: 20, won: false },
  ];
  const words = resolveShareEditorialWords(editorialFacts({ roster }));
  assert.equal(words.winner, 'An & Bình & Chi');
  assert.equal(words.winner1, 'An'); assert.equal(words.winner2, 'Bình');
  assert.equal(words.runnerUp, 'Dũng & Em'); assert.equal(words.last, 'Giang & Hà');
  assert.equal(words.score, '100'); assert.equal(words.margin, 'n/a');
  const low = resolveShareEditorialWords(editorialFacts({ roster, lowest: true }));
  assert.equal(low.runnerUp, 'Giang & Hà'); assert.equal(low.last, 'Dũng & Em');
});

test('editorial words respect recorded wins and never invent missing or non-finite scalars', () => {
  const override = resolveShareEditorialWords(editorialFacts({ roster: [
    { name: 'Recorded', score: 3, won: true }, { name: 'High', score: 100, won: false },
    { name: 'Unknown', score: NaN, won: false }, { name: 'Infinite', score: Infinity, won: false },
  ] }));
  assert.equal(override.winner, 'Recorded'); assert.equal(override.score, '3');
  assert.equal(override.runnerUp, 'High'); assert.equal(override.last, 'High');
  assert.equal(override.margin, 'n/a');
  for (const score of [undefined, NaN, Infinity, -Infinity]) {
    const words = resolveShareEditorialWords(editorialFacts({ roster: [{ name: 'An', won: true, score }] }));
    assert.equal(words.score, 'unknown'); assert.equal(words.lastScore, 'unknown');
    assert.equal(words.margin, 'n/a');
    assert.ok(Object.values(words).every(value => value.length > 0));
  }
  const empty = resolveShareEditorialWords(editorialFacts({ roster: [] }));
  assert.ok(Object.values(empty).every(value => value.length > 0));
});

test('co-op uses group roles and only finite team scores including zero, never individual rankings', () => {
  for (const teamScore of [undefined, 0, 145, NaN, Infinity]) for (const desk of ['coopWon', 'coopLost'] as const) {
    const words = resolveShareEditorialWords(editorialFacts({ mode: 'coop', desk, teamScore }));
    for (const role of ['winner', 'winner1', 'winner2', 'runnerUp', 'last'] as const) assert.equal(words[role], 'the team');
    assert.equal(words.score, Number.isFinite(teamScore) ? String(teamScore) : 'unknown');
    assert.equal(words.lastScore, 'unknown'); assert.equal(words.margin, 'n/a');
  }
});

test('win-only ignores even stale numeric scores and exposes sole runner-up only in two-player duels', () => {
  const duel = resolveShareEditorialWords(editorialFacts({ mode: 'win_only' }));
  assert.equal(duel.winner, 'Hằng');
  assert.equal(duel.runnerUp, 'Huy'); assert.equal(duel.last, 'Huy');
  assert.equal(duel.score, 'unknown'); assert.equal(duel.lastScore, 'unknown');
  assert.equal(duel.margin, 'n/a');

  const multi = resolveShareEditorialWords(editorialFacts({ mode: 'win_only', roster: [
    { name: 'Hằng', score: 100, won: true }, { name: 'Huy', score: 90, won: false }, { name: 'Heo', score: 80, won: false },
  ] }));
  assert.equal(multi.runnerUp, 'the rest of the table'); assert.equal(multi.last, 'the rest of the table');
});

test('interpolation supports all English tokens, is single-pass and has safe unknown fallback', () => {
  const name = '$& $$ $1 {runnerUp}', gameTitle = 'Game {winner} $&';
  const words = resolveShareEditorialWords(editorialFacts({ gameTitle, durationMinutes: 137, winnerGameStreak: 3, roster: [
    { name, score: 1250, won: true }, { name: 'Other {score}', score: 1000, won: false },
  ] }));
  assert.equal(interpolateShareEditorial('{winner} / {game}', words), `${name} / ${gameTitle}`);
  assert.equal(interpolateShareEditorial('{runnerUp} / {last}', words), 'Other {score} / Other {score}');
  assert.equal(interpolateShareEditorial('{score}|{lastScore}|{margin}', words), '1,250|1,000|250');
  assert.equal(interpolateShareEditorial('{playerCount}|{duration}|{streak}', words), '2|2h 17m|3');
  assert.equal(interpolateShareEditorial('{unknown}|{constructor}|{toString}', words), 'unknown|unknown|unknown');
});

import {
  GAME_MUSIC_OVERRIDES,
  GAME_THEME_MAP,
  THEME_MUSIC_POOLS,
  bottomTableMusic,
  contextMusic,
  getAllCuratedMusic,
  musicBank,
  musicTrackKey,
} from './shareCardMusic';
import { getSoundtrackVi } from './shareCardSoundtrackVi';
import { contextEditions, editions, type Desk } from './shareCardEditions';
import { gameLoreProfiles, isGameLoreEditionId, resolveGameLoreProfile } from './shareCardGameLore';
import { analyzeShareCardBreakdown, breakdownEditions, isBreakdownEditionId, normalizeBreakdownLabel, resolveBreakdownEditions } from './shareCardBreakdown';
import { isSessionShareable, resolveShareResult } from './sessionShareEligibility';
import { drawBroadsheet, renderSessionShareCard } from './shareCardRenderer';
import { wrapLedgerName } from './shareCardLedger';

// ---------------------------------------------------------------------------
// SHARE ELIGIBILITY
// ---------------------------------------------------------------------------

test('isSessionShareable: excludes completed points sessions whose result ledger is still pending', () => {
  const pendingPoints = {
    id: 'pending-points', gameId: 'g-pending', gameName: 'Pending Game', gameThumbnail: '',
    status: 'completed', datePlayed: '2026-11-30', createdAt: '2026-11-30T10:00:00Z',
    firstPlayerMethod: 'manual', scoringMode: 'points',
    players: [
      { playerId: 'hang', playerName: 'Nguyễn Thị Hằng', isWinner: false },
      { playerId: 'loc', playerName: 'Trần Đỗ Bảo Lộc', isWinner: false },
    ],
  } as PlaySession;
  const completedPoints = {
    ...pendingPoints,
    players: [
      { playerId: 'hang', playerName: 'Nguyễn Thị Hằng', score: 108, isWinner: true },
      { playerId: 'loc', playerName: 'Trần Đỗ Bảo Lộc', score: 76, isWinner: false },
    ],
  } as PlaySession;

  assert.equal(isSessionShareable(pendingPoints), false);
  assert.equal(isSessionShareable(completedPoints), true);
  assert.equal(isSessionShareable(null), false);
  for (const status of ['draft', 'in_progress'] as const) {
    const unfinished = { ...completedPoints, status };
    assert.equal(isSessionShareable(unfinished), false);
    const card = buildSessionShareCardData(unfinished);
    assert.equal(card.resultStatus, 'pending');
    assert.ok(card.leaderboard?.every((p) => !p.isWinner));
  }
});

// ---------------------------------------------------------------------------
// SHARE CARD EDITORIAL INTEGRITY
// ---------------------------------------------------------------------------

test('Victorian broadsheet: Vietnamese monogram uses surname and given-name initials, not middle initials', () => {
  const session: PlaySession = {
    id: 'vi-name', gameId: 'g-brass', gameName: 'Brass: Birmingham', gameThumbnail: '',
    datePlayed: '2026-11-30', createdAt: '2026-11-30T10:00:00Z', firstPlayerMethod: 'manual',
    players: [
      { playerId: 'hang', playerName: 'Nguyễn Thị Hằng', score: 108, isWinner: true },
      { playerId: 'loc', playerName: 'Trần Đỗ Bảo Lộc', score: 76, isWinner: false },
    ],
  };
  const card = buildSessionShareCardData(session, { allSessions: [session] });
  assert.equal(card.leaderboard?.[0].monogram, 'NH');
  assert.equal(card.leaderboard?.[1].monogram, 'TL');
});

const arkShortNames: PlaySession = {
  id: 'ark-lafam', gameId: 'ark-nova', gameName: 'Ark Nova', gameThumbnail: '',
  datePlayed: '2026-11-30', createdAt: '2026-11-30T12:00:00Z', firstPlayerMethod: 'manual',
  location: 'Lafam', durationMinutes: 137, scoringMode: 'points', winnerIds: ['hang'],
  players: [
    { playerId: 'hang', playerName: 'Hằng', score: 32, isWinner: true },
    { playerId: 'huy', playerName: 'Anh Huy', score: 6, isWinner: false },
    { playerId: 'heo', playerName: 'Heo', score: 1, isWinner: false },
    { playerId: 'quyen', playerName: 'Chị Quyên', score: -23, isWinner: false },
  ],
};

test('Ark Nova at Lafam: print the recorded winner and signed scores, with a real or chosen portrait only', () => {
  const profile: Player = { id: 'hang', name: 'Hằng', color: '#654321', createdAt: '2026-11-01' };
  for (const avatar of ['idb://hang-photo', 'data:image/png;base64,AA==', 'https://example.test/hang.jpg', 'http://localhost/hang.jpg', '🦊', undefined, '   ', 'invalid legacy text']) {
    const d = buildSessionShareCardData(arkShortNames, { players: [{ ...profile, avatar }] });
    assert.deepEqual([d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted], ['Ark Nova', 'Lafam', '2h 17m', '4 players']);
    assert.deepEqual(d.leaderboard?.map(p => [p.scoreFormatted, p.gapFromLeaderText]),
      [['32', undefined], ['6', '-26'], ['1', '-31'], ['-23', '-55']]);
    const [winner, ...others] = getShareCardHonourees(d);
    assert.equal(others.length, 0); assert.equal(winner?.playerName, 'Hằng'); assert.equal(winner?.monogram, 'H');
    assert.equal(winner.avatarUrl, avatar?.includes(':') ? avatar : undefined);
    assert.equal(winner.avatarEmoji, avatar === '🦊' ? avatar : undefined);
  }
  const automatic = buildSessionShareCardData(arkShortNames, { players: [{ ...profile, avatar: '🦊', avatarIsDefault: true }] });
  assert.equal(getShareCardHonourees(automatic)[0].avatarEmoji, undefined);
  assert.equal(getShareCardHonourees(buildSessionShareCardData(arkShortNames))[0].avatarEmoji, undefined);
});

test('góc âm nhạc chỉ chọn tên bài hoặc lời ca và nghệ sĩ, không thêm lời dẫn', () => {
  const songs = Array.from({ length: 24 }, (_, shuffleSeed) => buildSessionShareCardData(arkShortNames, { shuffleSeed }));
  for (const song of songs) {
    assert.equal('musicQuip' in song, false);
    const allTracks = getAllCuratedMusic();
    assert.ok(allTracks.some(entry => entry.musicTitle === song.musicTitle));
    assert.equal(song.kicker, 'THE TABLE CHRONICLE');
  }
  assert.ok(songs.every(s => !s.musicQuote || s.musicQuote.trim().length >= 5));
});

test('an automatically assigned preset stays distinct from the same emoji chosen by a player', () => {
  const store = usePlayerStore.getState(), before = store.players;
  try {
    const auto = store.addPlayer({ name: 'Hằng', color: '#231b17' });
    const d = () => buildSessionShareCardData({ ...arkShortNames, winnerIds: [auto.id], players:
      arkShortNames.players.map(p => p.isWinner ? { ...p, playerId: auto.id } : p) }, { players: usePlayerStore.getState().players });
    assert.ok(auto.avatar); assert.equal(auto.avatarIsDefault, true);
    assert.equal(getShareCardHonourees(d())[0].avatarEmoji, undefined);
    store.updatePlayer(auto.id, { avatar: auto.avatar, avatarIsDefault: false });
    assert.equal(getShareCardHonourees(d())[0].avatarEmoji, auto.avatar);
  } finally { usePlayerStore.setState({ players: before }); }
});

test('equal honours: pair both portraits, never choose two favourites from a larger tie or a co-op', () => {
  const first = ['hang', 'huy'];
  const shared = { ...arkShortNames, winnerIds: first, players: arkShortNames.players.map(p =>
    first.includes(p.playerId) ? { ...p, score: 32, isWinner: true } : p) };
  for (const scoringMode of ['points', 'win_only'] as const) {
    const pair = buildSessionShareCardData({ ...shared, scoringMode });
    assert.deepEqual(new Set(getShareCardHonourees(pair).map(p => p.playerId)), new Set(first));
    const allWin = buildSessionShareCardData({ ...shared, scoringMode, winnerIds: shared.players.map(p => p.playerId),
      players: shared.players.map(p => ({ ...p, score: 32, isWinner: true })) });
    assert.deepEqual(getShareCardHonourees(allWin), []);
  }
  for (const coopOutcome of ['won', 'lost'] as const) {
    assert.deepEqual(getShareCardHonourees(buildSessionShareCardData({ ...shared, scoringMode: 'coop', coopOutcome })), []);
  }
  assert.deepEqual(getShareCardHonourees(buildSessionShareCardData({ ...shared, status: 'draft' })), []);
});

// Expected desk copy is a complete authored edition, with only the printed facts substituted.
const renderExpected = (text: string, session: PlaySession) => {
  const { mode, winnerIds } = resolveShareResult(session);
  return interpolateShareEditorial(text, resolveShareEditorialWords(editorialFacts({
    mode, gameTitle: session.gameName, lowest: !!session.lowestScoreWins, teamScore: session.teamScore,
    roster: session.players.map(p => ({ name: p.playerName, score: p.score, won: winnerIds.has(p.playerId) })),
  })));

};
const candidateTracks = (session: PlaySession, desk: Desk) => getSoundtrackVi({
  mode: session.scoringMode ?? 'points', desk, gameTitle: session.gameName, lowest: !!session.lowestScoreWins,
  roster: session.players.map(p => ({ name: p.playerName, score: p.score, won: (session.winnerIds ?? []).includes(p.playerId) || !!p.isWinner })),
  durationMinutes: session.durationMinutes, teamScore: session.teamScore,
});

test('Victorian broadsheet: every editorial desk produces twelve materially distinct shuffled editions', () => {
  const core = {
    gameId: 'g-editorial', gameName: 'The Journal', gameThumbnail: '', status: 'completed' as const,
    datePlayed: '2026-11-30', createdAt: '2026-11-30T10:00:00Z', firstPlayerMethod: 'manual' as const,
  };
  const player = (id: string, name: string, score?: number, isWinner = false) => ({ playerId: id, playerName: name, score, isWinner });
  const cases: (PlaySession & { id: Desk })[] = [
    { ...core, id: 'standard', scoringMode: 'points', players: [player('a', 'Anh Huy', 100, true), player('b', 'Bảo Lộc', 94), player('c', 'Heo', 90)] },
    { ...core, id: 'close', scoringMode: 'points', players: [player('a', 'Anh Huy', 10, true), player('b', 'Bảo Lộc', 9), player('c', 'Heo', 5)] },
    { ...core, id: 'blowout', scoringMode: 'points', players: [player('a', 'Nguyễn Thị Hằng', 108, true), player('b', 'Bảo Lộc', 76), player('c', 'Heo', 70)] },
    { ...core, id: 'lowest', scoringMode: 'points', lowestScoreWins: true, players: [player('a', 'Vũ Thảo Vy', 2, true), player('b', 'Heo', 9), player('c', 'Huy', 14)] },
    { ...core, id: 'tie', scoringMode: 'points', players: [player('a', 'Anh Huy', 10, true), player('b', 'Bảo Lộc', 10, true)] },
    { ...core, id: 'coopWon', scoringMode: 'coop', coopOutcome: 'won', players: [player('a', 'Anh Huy', undefined, true), player('b', 'Bảo Lộc', undefined, true)] },
    { ...core, id: 'coopLost', scoringMode: 'coop', coopOutcome: 'lost', players: [player('a', 'Anh Huy'), player('b', 'Bảo Lộc')] },
    { ...core, id: 'crowded', scoringMode: 'points', players: [player('a', 'Anh Huy', 100, true), player('b', 'Bảo Lộc', 90), player('c', 'Thảo Vy', 80), player('d', 'Hằng', 70), player('e', 'Heo', 60), player('f', 'Minh', 50), player('g', 'An', 40)] },
  ];

  const allowedDeskTracks = (session: PlaySession, desk: Desk) => {
    const base = candidateTracks(session, desk);
    if (desk === 'tie') {
      return [
        ...base,
        ...musicBank.coopWon,
        ...musicBank.standard.filter(m => m.mood !== 'loss' && m.musicTitle !== 'The Winner Takes It All'),
      ];
    }
    if (desk === 'lowest' || desk === 'coopWon' || desk === 'crowded') {
      return [...base, ...musicBank.standard.filter(m => m.mood !== 'loss')];
    }
    return base;
  };

  cases.forEach((session) => {
    const choices = editions[session.id];
    const selected = Array.from({ length: choices.length }, (_, shuffleSeed) => {
      const card = buildSessionShareCardData(session, { shuffleSeed });
      const edition = choices.find(e => (['headline', 'subhead', 'dispatch', 'footer'] as const)
        .every(k => renderExpected(e[k], session) === card[k]));
      assert.ok(edition, `seed ${shuffleSeed} must use one complete ${session.id} edition`);
      assert.ok(allowedDeskTracks(session, session.id).some((entry) => entry.musicTitle === card.musicTitle &&
        entry.musicArtist === card.musicArtist && entry.musicQuote === card.musicQuote),
      `unexpected track for ${session.id}: ${card.musicTitle}`);
      assert.deepEqual(buildSessionShareCardData(session, { shuffleSeed }), card);
      return edition;
    });
    assert.equal(new Set(selected.map((e) => JSON.stringify(e))).size, choices.length, `expected ${choices.length} distinct editions for ${session.id}`);
  });
});

// ---------------------------------------------------------------------------
// PART 0 TESTS: PRESET INTEGRITY & RESOLUTION PRIORITIES
// ---------------------------------------------------------------------------

test('Part 0: Faraway is high-score-wins, Durian and Rebel Princess are lowestScoreWins', () => {
  const farawayGame = {
    id: 'g-faraway',
    name: 'Faraway',
    bggId: '385761',
    status: 'own',
    minPlayers: 2,
    maxPlayers: 6,
  } as unknown as BoardGame;

  const durianGame = {
    id: 'g-durian',
    name: 'Durian',
    bggId: '307963',
    status: 'own',
    minPlayers: 2,
    maxPlayers: 7,
  } as unknown as BoardGame;

  const rebelPrincessGame = {
    id: 'g-rebel',
    name: 'Rebel Princess',
    bggId: '381249',
    status: 'own',
    minPlayers: 3,
    maxPlayers: 6,
  } as unknown as BoardGame;

  // Faraway must NOT be lowestScoreWins
  assert.equal(resolveLowestScoreWins(farawayGame), false);

  // Durian and Rebel Princess MUST be lowestScoreWins
  assert.equal(resolveLowestScoreWins(durianGame), true);
  assert.equal(resolveLowestScoreWins(rebelPrincessGame), true);
});

test('Part 0: Manual override game.scoringMode = points on a win_only game beats Preset table', () => {
  // Heat is win_only in canonical preset table
  const heatDefault = {
    id: 'g-heat',
    name: 'Heat: Pedal to the Metal',
    bggId: '366013',
    status: 'own',
  } as unknown as BoardGame;
  assert.equal(resolveGameScoringMode(heatDefault), 'win_only');

  // User manually changes scoringMode to 'points' in Edit Game
  const heatOverridden = {
    id: 'g-heat',
    name: 'Heat: Pedal to the Metal',
    bggId: '366013',
    status: 'own',
    scoringMode: 'points',
  } as unknown as BoardGame;

  // Tier 1 manual override must win!
  assert.equal(resolveGameScoringMode(heatOverridden), 'points');

  const session: PlaySession = {
    id: 's-heat-1',
    gameId: 'g-heat',
    gameName: 'Heat: Pedal to the Metal',
    gameThumbnail: '',
    datePlayed: '2026-05-20',
    createdAt: '2026-05-20T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 100, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 85, isWinner: false },
    ],
  };

  assert.equal(isCoopSession(session, heatOverridden), false);
  assert.equal(isWinOnlySession(session, heatOverridden), false);
});

// ---------------------------------------------------------------------------
// PROXIED IMAGE URL BUILDER TESTS
// ---------------------------------------------------------------------------

test('buildProxiedImageUrl proxies external images through wsrv.nl and keeps idb/data untouched', () => {
  const bggUrl = 'https://cf.geekdo-images.com/ABC123/original/img.jpg';
  const proxied = buildProxiedImageUrl(bggUrl, 800);
  assert.equal(
    proxied,
    `https://wsrv.nl/?url=${encodeURIComponent(bggUrl)}&w=800&output=png`
  );

  // Local & data URLs remain untouched
  assert.equal(buildProxiedImageUrl('idb://media-123'), 'idb://media-123');
  assert.equal(buildProxiedImageUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc');
  assert.equal(buildProxiedImageUrl('/assets/icon.png'), '/assets/icon.png');
  assert.equal(buildProxiedImageUrl(''), '');
});

// ---------------------------------------------------------------------------
// PART 1 & 2 TESTS: SESSION SHARE CARD DATA BUILDER
// ---------------------------------------------------------------------------

test('buildSessionShareCardData: points mode formats ranks, ties, comma scores, Play #N, micro-tag and avatars', () => {
  const game = {
    id: 'g-ark',
    name: 'Ark Nova',
    bggId: '342942',
    status: 'own',
  } as unknown as BoardGame;

  const oldSession: PlaySession = {
    id: 's-ark-1',
    gameId: 'g-ark',
    gameName: 'Ark Nova',
    gameThumbnail: '',
    datePlayed: '2026-05-01',
    createdAt: '2026-05-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 110, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 95, isWinner: false },
    ],
  };

  // First session alone: isNewRecord MUST be false (requires >= 2 points sessions)
  const data1 = buildSessionShareCardData(oldSession, {
    game,
    allSessions: [oldSession],
  });
  assert.equal(data1.mode, 'points');
  assert.equal(data1.playIndexFormatted, 'Play #1');
  assert.equal(data1.isNewRecord, false);

  // Second session where Heo scores 1,250 (beats previous best 110)
  const newSession: PlaySession = {
    id: 's-ark-2',
    gameId: 'g-ark',
    gameName: 'Ark Nova',
    gameThumbnail: '',
    location: 'Lafam  ',
    durationMinutes: 125,
    datePlayed: '2026-05-15',
    createdAt: '2026-05-15T15:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 1250, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 950, isWinner: false },
      { playerId: 'p3', playerName: 'A Kha', score: 950, isWinner: false }, // Tie
    ],
  };

  const locations: GameLocation[] = [
    { id: 'loc-1', name: 'Lafam', createdAt: '2026-01-01T00:00:00Z' },
  ];
  const players: Player[] = [
    {
      id: 'p1',
      name: 'Heo (Pro)',
      color: '#E5734F',
      avatar: 'idb://avatar-heo',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'p2',
      name: 'Hằng',
      color: '#588157',
      avatar: '👑',
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const data2 = buildSessionShareCardData(newSession, {
    game,
    allSessions: [oldSession, newSession],
    locations,
    players,
  });

  assert.equal(data2.mode, 'points');
  assert.equal(data2.playIndexFormatted, 'Play #2');
  assert.equal(data2.locationName, 'Lafam');
  assert.equal(data2.venueDateFormatted, 'Lafam · May 15, 2026');
  assert.equal(data2.durationFormatted, '2h 5m');
  assert.equal(data2.playerCountFormatted, '3 players');
  assert.equal(data2.isNewRecord, true); // 1,250 > 110 with >= 2 points sessions

  // Check leaderboard ranks, avatars & formatting
  const lb = data2.leaderboard!;
  assert.equal(lb.length, 3);
  assert.equal(lb[0].playerName, 'Heo (Pro)'); // Uses updated name from store
  assert.equal(lb[0].rank, 1);
  assert.equal(lb[0].scoreFormatted, '1,250');
  assert.equal(lb[0].isWinner, true);
  assert.equal(lb[0].scorePercentage, 100);
  assert.equal(lb[0].microTag, '+300 pts ahead');
  assert.equal(lb[0].avatarUrl, 'idb://avatar-heo');

  // Tied 2nd place (alphabetically A Kha then Hằng)
  assert.equal(lb[1].rank, 2);
  assert.equal(lb[1].playerName, 'A Kha');
  assert.equal(lb[1].scoreFormatted, '950');
  assert.equal(lb[1].monogram, 'AK');
  assert.equal(lb[1].scorePercentage, 76); // Math.round((950 / 1250) * 100) = 76

  assert.equal(lb[2].rank, 2);
  assert.equal(lb[2].playerName, 'Hằng');
  assert.equal(lb[2].scoreFormatted, '950');
  assert.equal(lb[2].avatarEmoji, '👑');
});

test('buildSessionShareCardData: detects Photo Finish and Shared Win correctly', () => {
  const game = { id: 'g-catan', name: 'Catan', status: 'own' } as unknown as BoardGame;

  // 1. Close call · +1 pts
  const closeSession1: PlaySession = {
    id: 's-close-1',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-18',
    createdAt: '2026-05-18T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 9, isWinner: false },
    ],
  };
  const dataClose1 = buildSessionShareCardData(closeSession1, { game });
  assert.equal(dataClose1.leaderboard?.[0].microTag, 'Close call · +1 pts');

  // 2. Close call · +2 pts
  const closeSession2: PlaySession = {
    id: 's-close-2',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-18',
    createdAt: '2026-05-18T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 8, isWinner: false },
    ],
  };
  const dataClose2 = buildSessionShareCardData(closeSession2, { game });
  assert.equal(dataClose2.leaderboard?.[0].microTag, 'Close call · +2 pts');

  // 3. Shared win
  const tiedSession: PlaySession = {
    id: 's-tie',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-18',
    createdAt: '2026-05-18T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 10, isWinner: true },
    ],
  };
  const dataTied = buildSessionShareCardData(tiedSession, { game });
  assert.equal(dataTied.leaderboard?.[0].microTag, 'Shared win');
  assert.equal(dataTied.leaderboard?.[1].microTag, 'Shared win');
});

test('buildSessionShareCardData: lowestScoreWins (Durian) ranks lowest score #1 and inverts score percentage', () => {
  const durianGame = {
    id: 'g-durian',
    name: 'Durian',
    bggId: '307963',
    status: 'own',
  } as unknown as BoardGame;

  const session1: PlaySession = {
    id: 's-dur-1',
    gameId: 'g-durian',
    gameName: 'Durian',
    gameThumbnail: '',
    datePlayed: '2026-04-10',
    createdAt: '2026-04-10T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 3, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 7, isWinner: false },
    ],
  };

  const session2: PlaySession = {
    id: 's-dur-2',
    gameId: 'g-durian',
    gameName: 'Durian',
    gameThumbnail: '',
    datePlayed: '2026-04-15',
    createdAt: '2026-04-15T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 1, isWinner: true }, // New lowest score!
      { playerId: 'p2', playerName: 'Huy', score: 5, isWinner: false },
    ],
  };

  const data = buildSessionShareCardData(session2, {
    game: durianGame,
    allSessions: [session1, session2],
  });

  assert.equal(data.mode, 'points');
  assert.equal(data.lowestScoreWins, true);
  assert.equal(data.isNewRecord, true); // 1 < 3

  const lb = data.leaderboard!;
  assert.equal(lb[0].playerName, 'Heo');
  assert.equal(lb[0].score, 1);
  assert.equal(lb[0].rank, 1);
  assert.equal(lb[0].scorePercentage, 100);

  assert.equal(lb[1].score, 5);
  assert.equal(lb[1].rank, 2);
  assert.equal(lb[1].scorePercentage, 20); // Math.round((1 / 5) * 100) = 20
});

test('buildSessionShareCardData: win_only (Mind MGMT with 3 Rogue Agents) separates winners, attaches avatars and hides 0 pts', () => {
  const mindGame = {
    id: 'g-mind',
    name: 'Mind MGMT: The Psychic Espionage “Game.”',
    bggId: '284653',
    status: 'own',
  } as unknown as BoardGame;

  const session: PlaySession = {
    id: 's-mind-1',
    gameId: 'g-mind',
    gameName: 'Mind MGMT: The Psychic Espionage “Game.”',
    gameThumbnail: '',
    datePlayed: '2026-05-17',
    createdAt: '2026-05-17T14:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Anh Huy', isWinner: true, score: 0 },
      { playerId: 'p2', playerName: 'Chị Quyên', isWinner: true, score: 0 },
      { playerId: 'p3', playerName: 'Heo', isWinner: true, score: 0 },
      { playerId: 'p4', playerName: 'Hằng', isWinner: false, score: 0 },
    ],
  };

  const data = buildSessionShareCardData(session, {
    game: mindGame,
    allSessions: [session],
  });

  assert.equal(data.mode, 'win_only');
  assert.equal(data.isNewRecord, false); // Always false in win_only
  assert.equal(data.winners?.length, 3);
  assert.deepEqual(
    data.winners?.map((w) => w.playerName),
    ['Anh Huy', 'Chị Quyên', 'Heo']
  );
  assert.equal(data.winners?.[0].monogram, 'AH');
  assert.equal(data.otherPlayers?.length, 1);
  assert.equal(data.otherPlayers?.[0].playerName, 'Hằng');
  assert.equal(data.otherPlayers?.[0].monogram, 'H');

  // Verify no score is exposed in data
  assert.equal(data.leaderboard, undefined);
  assert.equal(data.teamScoreFormatted, undefined);
});

test('buildSessionShareCardData: coop (Spirit Island) sets TEAM VICTORY/DEFEAT, attaches squad avatars and formats score', () => {
  const spiritGame = {
    id: 'g-spirit',
    name: 'Spirit Island',
    bggId: '162886',
    status: 'own',
  } as unknown as BoardGame;

  // 1. Victory without score
  const sessionWon: PlaySession = {
    id: 's-spirit-won',
    gameId: 'g-spirit',
    gameName: 'Spirit Island',
    gameThumbnail: '',
    datePlayed: '2026-05-20',
    createdAt: '2026-05-20T10:00:00Z',
    firstPlayerMethod: 'manual',
    scoringMode: 'coop',
    coopOutcome: 'won',
    players: [
      { playerId: 'p1', playerName: 'Huy', isWinner: true },
      { playerId: 'p2', playerName: 'Heo', isWinner: true },
    ],
  };

  const dataWon = buildSessionShareCardData(sessionWon, {
    game: spiritGame,
    allSessions: [sessionWon],
  });
  assert.equal(dataWon.mode, 'coop');
  assert.equal(dataWon.coopOutcome, 'won');
  assert.equal(dataWon.teamScoreFormatted, undefined); // No valid numeric score
  assert.equal(dataWon.isNewRecord, false);
  assert.equal(dataWon.teamPlayers?.length, 2);
  assert.equal(dataWon.teamPlayers?.[0].monogram, 'H');

  // 2. Victory with valid team score
  const sessionWithScore: any = {
    ...sessionWon,
    id: 's-spirit-score',
    coopScore: 145,
  };
  const dataWithScore = buildSessionShareCardData(sessionWithScore, {
    game: spiritGame,
    allSessions: [sessionWithScore],
  });
  assert.equal(dataWithScore.teamScoreFormatted, '145');

  // 3. Defeat
  const sessionLost: PlaySession = {
    id: 's-spirit-lost',
    gameId: 'g-spirit',
    gameName: 'Spirit Island',
    gameThumbnail: '',
    datePlayed: '2026-05-20',
    createdAt: '2026-05-20T12:00:00Z',
    firstPlayerMethod: 'manual',
    scoringMode: 'coop',
    coopOutcome: 'lost',
    players: [
      { playerId: 'p1', playerName: 'Huy', isWinner: false },
      { playerId: 'p2', playerName: 'Heo', isWinner: false },
    ],
  };
  const dataLost = buildSessionShareCardData(sessionLost, {
    game: spiritGame,
    allSessions: [sessionLost],
  });
  assert.equal(dataLost.mode, 'coop');
  assert.equal(dataLost.coopOutcome, 'lost');
});

test('buildSessionShareCardData: truncates smoothly for tables with > 8 players', () => {
  const game = {
    id: 'g-party',
    name: 'Just One',
    status: 'own',
  } as unknown as BoardGame;

  const players: Array<{ playerId: string; playerName: string; score: number }> = [];
  for (let i = 1; i <= 10; i++) {
    players.push({
      playerId: `p${i}`,
      playerName: `Player ${i}`,
      score: 100 - i * 5,
    });
  }

  const session: PlaySession = {
    id: 's-party-1',
    gameId: 'g-party',
    gameName: 'Just One',
    gameThumbnail: '',
    datePlayed: '2026-05-20',
    createdAt: '2026-05-20T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: players as any,
  };

  const data = buildSessionShareCardData(session, {
    game,
    allSessions: [session],
  });

  assert.equal(data.mode, 'points');
  assert.equal(data.leaderboard?.length, 7); // Top 7
  assert.equal(data.overflowPlayerCount, 3); // 10 - 7 = 3 more players
});

// ---------------------------------------------------------------------------
// DUAL DESIGNS & EXPANDED DATA TESTS (POSTER & TICKET)
// ---------------------------------------------------------------------------

test('buildSessionShareCardData: computes calloutBadge for BLOWOUT, PHOTO FINISH, NEW RECORD, ĐỒNG HẠNG NHẤT and WINNERS', () => {
  const game = {
    id: 'g-castle',
    name: 'Castle Combo',
    bggId: '420361',
    status: 'own',
  } as unknown as BoardGame;

  // 1. THẮNG ĐẬM · +32 (108 vs 76 -> margin 32 >= 15)
  const blowoutSession: PlaySession = {
    id: 's-castle-1',
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-11-22',
    createdAt: '2026-11-22T14:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 108, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 76, isWinner: false },
    ],
  };

  const dataBlowout = buildSessionShareCardData(blowoutSession, {
    game,
    allSessions: [blowoutSession],
  });
  assert.equal(dataBlowout.calloutBadge, 'BIG WIN · +32');
  assert.equal(dataBlowout.leaderboard?.[1].gapFromLeaderText, '-32');

  // 2. CLOSE CALL · +1 (10 vs 9 -> margin 1 <= 2)
  const photoSession: PlaySession = {
    id: 's-castle-2',
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-11-23',
    createdAt: '2026-11-23T14:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 9, isWinner: false },
    ],
  };
  const dataPhoto = buildSessionShareCardData(photoSession, {
    game,
    allSessions: [blowoutSession, photoSession],
  });
  assert.equal(dataPhoto.calloutBadge, 'CLOSE CALL · +1');
  assert.equal(dataPhoto.leaderboard?.[1].gapFromLeaderText, '-1');

  // 3. ★ NEW RECORD (150 beats 108 with >= 2 points sessions)
  const recordSession: PlaySession = {
    id: 's-castle-3',
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-11-24',
    createdAt: '2026-11-24T14:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 150, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 80, isWinner: false },
    ],
  };
  const dataRecord = buildSessionShareCardData(recordSession, {
    game,
    allSessions: [blowoutSession, photoSession, recordSession],
  });
  assert.equal(dataRecord.calloutBadge, '★ NEW RECORD');

  // 4. SHARED WIN (tie for rank 1)
  const tieSession: PlaySession = {
    id: 's-castle-4',
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-11-25',
    createdAt: '2026-11-25T14:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 90, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 90, isWinner: true },
    ],
  };
  const dataTie = buildSessionShareCardData(tieSession, {
    game,
    allSessions: [blowoutSession, photoSession, recordSession, tieSession],
  });
  assert.equal(dataTie.calloutBadge, 'SHARED WIN');
});

test('buildSessionShareCardData: computes winnerGameStreak accurately for consecutive game wins', () => {
  const game = {
    id: 'g-catan',
    name: 'Catan',
    status: 'own',
  } as unknown as BoardGame;

  // Session 1: Heo wins
  const s1: PlaySession = {
    id: 's1',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-01',
    createdAt: '2026-05-01T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p-heo', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p-huy', playerName: 'Huy', score: 8, isWinner: false },
    ],
  };

  // Session 2: Heo wins again (streak = 2)
  const s2: PlaySession = {
    id: 's2',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-02',
    createdAt: '2026-05-02T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p-heo', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p-huy', playerName: 'Huy', score: 7, isWinner: false },
    ],
  };

  // Session 3: Heo wins 3rd time (streak = 3)
  const s3: PlaySession = {
    id: 's3',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-03',
    createdAt: '2026-05-03T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p-heo', playerName: 'Heo', score: 10, isWinner: true },
      { playerId: 'p-huy', playerName: 'Huy', score: 6, isWinner: false },
    ],
  };

  // Session 4: Huy wins (streak breaks, returns undefined since 1 win < 2)
  const s4: PlaySession = {
    id: 's4',
    gameId: 'g-catan',
    gameName: 'Catan',
    gameThumbnail: '',
    datePlayed: '2026-05-04',
    createdAt: '2026-05-04T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p-huy', playerName: 'Huy', score: 10, isWinner: true },
      { playerId: 'p-heo', playerName: 'Heo', score: 9, isWinner: false },
    ],
  };

  const all = [s1, s2, s3, s4];

  // s1 alone: streak is 1, so winnerGameStreak is undefined (< 2)
  const data1 = buildSessionShareCardData(s1, { game, allSessions: [s1] });
  assert.equal(data1.winnerGameStreak, undefined);

  // s2: streak is 2
  const data2 = buildSessionShareCardData(s2, { game, allSessions: [s1, s2] });
  assert.equal(data2.winnerGameStreak, 2);

  // s3: streak is 3
  const data3 = buildSessionShareCardData(s3, { game, allSessions: all });
  assert.equal(data3.winnerGameStreak, 3);

  // s4: Huy won only 1 game, streak is undefined (< 2)
  const data4 = buildSessionShareCardData(s4, { game, allSessions: all });
  assert.equal(data4.winnerGameStreak, undefined);
});

test('buildSessionShareCardData: ticketSerial and ticketBarcode format correctly', () => {
  const game = {
    id: 'g-castle',
    name: 'Castle Combo',
    status: 'own',
  } as unknown as BoardGame;

  // Simulate play #41
  const fakeOldSessions: PlaySession[] = Array.from({ length: 40 }, (_, i) => ({
    id: `s-old-${i}`,
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-01-01',
    createdAt: `2026-01-01T${String(i % 24).padStart(2, '0')}:00:00Z`,
    firstPlayerMethod: 'manual',
    players: [{ playerId: 'p1', playerName: 'Heo', score: 10, isWinner: true }],
  }));

  const session41: PlaySession = {
    id: 's-castle-41',
    gameId: 'g-castle',
    gameName: 'Castle Combo',
    gameThumbnail: '',
    datePlayed: '2026-11-22',
    createdAt: '2026-11-22T15:30:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 108, isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', score: 76, isWinner: false },
    ],
  };

  const data = buildSessionShareCardData(session41, {
    game,
    allSessions: [...fakeOldSessions, session41],
  });

  assert.equal(data.playNumber, 41);
  assert.equal(data.playIndexFormatted, 'Play #41');
  assert.equal(data.ticketSerial, 'NO. 0041');
  assert.equal(data.ticketBarcode, 'HEO-41-20261122');
});

test('buildSessionShareCardData: lowestScoreWins formats gapFromLeaderText with positive sign', () => {
  const durianGame = {
    id: 'g-durian',
    name: 'Durian',
    bggId: '307963',
    status: 'own',
  } as unknown as BoardGame;

  const session: PlaySession = {
    id: 's-dur-1',
    gameId: 'g-durian',
    gameName: 'Durian',
    gameThumbnail: '',
    datePlayed: '2026-04-10',
    createdAt: '2026-04-10T10:00:00Z',
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p1', playerName: 'Heo', score: 3, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 7, isWinner: false },
    ],
  };

  const data = buildSessionShareCardData(session, {
    game: durianGame,
    allSessions: [session],
  });

  // Runner up has score 7, leader has 3. In lowestScoreWins, gap is +4!
  assert.equal(data.leaderboard?.[1].gapFromLeaderText, '+4');
});

const editionSession: PlaySession = {
  id: 'first-edition', gameId: 'g', gameName: 'Game Night', gameThumbnail: '',
  datePlayed: '2026-11-28', createdAt: '2026-11-28T20:00:00Z', firstPlayerMethod: 'manual',
  scoringMode: 'points',
  players: [
    { playerId: 'a', playerName: 'Hằng', score: 11, isWinner: true },
    { playerId: 'b', playerName: 'Lộc', score: 10, isWinner: false },
  ],
};

test('SessionDetailPage offers Share Card only for a completed result', () => {
  const fixtures: [PlaySession, string, boolean][] = [
    [editionSession, 'Completed', true],
    [{ ...editionSession, players: editionSession.players.map((p) => ({ ...p, score: undefined, isWinner: false })) }, 'pending points', false],
    [{ ...editionSession, players: [editionSession.players[0], { ...editionSession.players[1], score: undefined }] }, 'incomplete sheet', false],
    [{ ...editionSession, status: 'in_progress' }, 'In progress', false],
    [{ ...editionSession, status: 'draft' }, 'Draft', false],
  ];
  for (const [session, label, shareable] of fixtures) {
    // Zustand reads the initial snapshot, not setState(), during server rendering.
    const sessions = useSessionStore.getInitialState().sessions;
    sessions.push(session);
    try {
      const markup = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [`/sessions/${session.id}`] },
        createElement(Routes, {}, createElement(Route, { path: '/sessions/:id', element: createElement(SessionDetailPage) }))));
      assert.ok(markup.includes('Leaderboard &amp; Rankings'), 'session detail, not the missing-session screen');
      assert.equal(markup.includes('Share Card</button>'), shareable, label);
    } finally {
      sessions.pop();
    }
  }
});

test('crowded desk starts at five players for an ordinary points finish', () => {
  const players = Array.from({ length: 5 }, (_, i) => ({
    playerId: `p${i}`, playerName: `Player ${i}`, score: 100 - i * 5, isWinner: i === 0,
  }));
  const four = buildSessionShareCardData({ ...editionSession, players: players.slice(0, 4) });
  const five = buildSessionShareCardData({ ...editionSession, players });
  assert.ok(editions.standard.some((e) => renderExpected(e.headline, { ...editionSession, players: players.slice(0, 4) }) === four.headline));
  assert.ok(editions.crowded.some((e) => renderExpected(e.headline, { ...editionSession, players }) === five.headline));
});

test('Shuffle starts from the session and preserves an optional custom headline', () => {
  const first = buildSessionShareCardData(editionSession);
  assert.deepEqual(buildSessionShareCardData(editionSession, { shuffleSeed: 0 }), first);
  const openingHeadlines = new Set(Array.from({ length: 24 }, (_, i) =>
    buildSessionShareCardData({ ...editionSession, id: `play-${i}` }, { shuffleSeed: 0 }).headline));
  assert.ok(openingHeadlines.size > 1, 'distinct sessions should not all open on the same edition');

  for (const shuffleSeed of [0, 1, -1]) {
    const edition = buildSessionShareCardData(editionSession, { shuffleSeed });
    const custom = buildSessionShareCardData(editionSession, {
      shuffleSeed, customHeadline: '  Hằng   wins!  ', customCaption: 'Old caption',
    });
    assert.deepEqual(custom, { ...edition, customHeadline: 'Hằng wins!', customCaption: 'Hằng wins!', headline: 'Hằng wins!' });
  }
});

test('all authored tokens are supported and real cards resolve every field across 24 shuffles', () => {
  const supported = resolveShareEditorialWords(editorialFacts());
  const allPools = [...Object.values(editions).flat(), ...Object.values(contextEditions).flat()];
  assert.equal(new Set(allPools.map(e => e.id)).size, allPools.length, 'every edition id must be globally unique');
  for (const entry of allPools) {
    for (const text of [entry.headline, entry.subhead, entry.dispatch, entry.footer]) {
      for (const [, token] of text.matchAll(/\{([^{}]*)\}/g)) {
        assert.ok(Object.hasOwn(supported, token), `unsupported authored token: ${token}`);
      }
    }
  }
  for (const size of [2, 3, 4, 7]) {
    const players = Array.from({ length: size }, (_, i) => ({ playerId: `p${i}`, playerName: `Name ${i}`, score: 100 - i * 10, isWinner: i === 0 }));
    const base = { ...editionSession, players, winnerIds: ['p0'] };
    const sessions: PlaySession[] = [base,
      { ...base, lowestScoreWins: true, players: players.map((p, i) => ({ ...p, score: i * 10 })) },
      { ...base, players: players.map((p, i) => ({ ...p, score: i === 0 ? 100 : 90 })) },
      { ...base, winnerIds: players.slice(0, 3).map(p => p.playerId), players: players.map((p, i) => ({ ...p, score: i < 3 ? 100 : 90 })) },
      { ...base, winnerIds: ['p1'] }, // explicit lower-scoring winner overrides stale flags
      { ...base, scoringMode: 'win_only' },
      ...(['won', 'lost'] as const).flatMap(coopOutcome => [undefined, 0, 145].map(teamScore => ({
        ...base, scoringMode: 'coop' as const, coopOutcome, teamScore,
        players: players.map(p => ({ ...p, score: undefined })),
      }))),
    ];
    for (const session of sessions) for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
      const card = buildSessionShareCardData(session, { shuffleSeed });
      assert.equal(card.resultStatus, 'resolved');
      for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
        assert.ok(card[field].trim());
        assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
      }
      if (session.winnerIds?.[0] === 'p1') {
        const allowed = [...editions[size >= 5 ? 'crowded' : 'standard'], ...(size === 2 ? contextEditions.duel : [])];
        assert.ok(allowed.some(entry => (['headline', 'subhead', 'dispatch', 'footer'] as const)
          .every(field => renderExpected(entry[field], session) === card[field])));
      }
    }
  }
});

test('custom headlines keep literal tokens and dollars under the existing normalization and length policy', () => {
  const raw = '  {winner}   $& {unknown} e\u0301 ' + '🙂'.repeat(130);
  const expected = Array.from(raw.normalize('NFC').trim().replace(/\s+/g, ' ')).slice(0, 120).join('');
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    for (const options of [{ customHeadline: raw }, { customCaption: raw }]) {
      const card = buildSessionShareCardData(editionSession, { shuffleSeed, ...options });
      assert.equal(card.headline, expected); assert.equal(card.customHeadline, expected);
      assert.equal(card.customCaption, expected);
    }
  }
});

const formats: ShareCardFormat[] = ['broadsheet', 'cover_extra'];

test('each format can be proofed explicitly; auto cycles through 2 unlocked styles unless allowPhotoFormat=false; legacy poster/blueprint fallback to newspaper', () => {
  const blank = { ...editionSession, gameThumbnail: '  ', photos: [''] };
  for (const format of formats) {
    for (const shuffleSeed of [0, 1, 19]) {
      assert.equal(buildSessionShareCardData(blank, { format, shuffleSeed }).format, format);
    }
  }
  for (const legacy of ['gazette', 'almanac', 'poster', 'blueprint']) {
    const normalized = buildSessionShareCardData(blank, { format: legacy });
    assert.equal(normalized.format, 'broadsheet');
    assert.equal(normalized.style, 'newspaper');
    assert.equal(normalizeShareCardStyle(legacy), 'newspaper');
  }
  assert.equal(normalizeShareCardStyle('magazine'), 'magazine');
  for (const session of [blank, { ...blank, gameThumbnail: '/cover.jpg' }, { ...blank, photos: ['idb://photo'] }]) {
    const pool = formats;
    const actual = Array.from({ length: 2 * pool.length }, (_, shuffleSeed) =>
      buildSessionShareCardData(session, { shuffleSeed }).format);
    assert.deepEqual(new Set(actual.slice(0, pool.length)), new Set(pool));
    assert.deepEqual(actual.slice(0, pool.length), actual.slice(pool.length));
  }
  const lockedOut = Array.from({ length: 12 }, (_, shuffleSeed) =>
    buildSessionShareCardData(blank, { shuffleSeed, allowPhotoFormat: false }).format);
  assert.ok(!lockedOut.includes('cover_extra'));
  const openings = Array.from({ length: 64 }, (_, i) => buildSessionShareCardData({
    ...editionSession, id: `format-${i}`, gameThumbnail: '/cover.jpg',
  }).format);
  assert.deepEqual(new Set(openings), new Set(formats));
});

test('music desk prints the quote or title before the artist, at a larger, heavier size', () => {
  const data = buildSessionShareCardData(arkShortNames);
  for (const w of [486, 1004]) for (const variant of ['title', 'lyric', 'ignored-legacy-quip']) {
    const quote = variant === 'title' ? undefined : 'One last move before the bell';
    const quip = variant === 'ignored-legacy-quip' ? 'Còn một điểm nữa mới hòa.' : undefined;
    const ink: { text: string; font: string }[] = [];
    // Record type runs; native Chromium proofs cover glyph metrics, paths and pixels.
    const surface = { font: '', letterSpacing: '',
      measureText(s: string) { return { width: s.length * 8, actualBoundingBoxAscent: 16, actualBoundingBoxDescent: 4 }; },
      fillText(s: string) { ink.push({ text: s, font: this.font }); },
    };
    const ctx = new Proxy(surface, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
    const input = { ...data, musicTitle: 'Final Turn', musicArtist: 'Test Ensemble', musicQuote: quote, musicQuip: quip };
    musicDesk(ctx, input, w, 36).draw(38, 0);
    const index = (s: string) => ink.findIndex(r => r.text.includes(s));
    const title = index('Final Turn'), artist = index('Test Ensemble'), primary = quote ? index(quote) : title;
    if (quip) assert.equal(index(quip), -1, 'không in lời dẫn cũ kể cả đầu vào còn lưu');
    assert.ok(primary >= 0 && title >= 0 && artist > primary && title <= artist);
    assert.ok(ink.some(run => run.text.includes('“Final Turn”')));
    assert.ok(!ink.some(run => /Trình bày:/i.test(run.text)));
    if (variant === 'lyric' && title === artist) assert.ok(ink[artist].text.indexOf('Test Ensemble') < ink[artist].text.indexOf('Final Turn'));
    const px = (i: number) => Number(ink[i].font.match(/([\d.]+)px/)?.[1]);
    assert.ok(px(primary) > px(artist)); assert.match(ink[primary].font, /(?:bold|700|900)/);
  }
});

test('folio uses a filled crop for landscape table photos and preserves portrait covers', () => {
  const calls: unknown[][] = [];
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const surface = {
    font: '', letterSpacing: '', textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
    measureText(text: string) { const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20); return { width: Array.from(text).length * size * .48, actualBoundingBoxAscent: size * .72, actualBoundingBoxDescent: size * .20 }; },
    fillText() {}, drawImage(...args: unknown[]) { calls.push(args); },
  };
  const ctx = new Proxy(surface, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  const card = buildSessionShareCardData(arkShortNames, { format: 'cover_extra' });
  drawFolio(ctx, card, image(1600, 900), true, 1268);
  assert.ok(calls.some(args => args.length === 9), 'landscape photos draw from a cropped source rectangle');
  calls.length = 0;
  drawFolio(ctx, card, image(900, 1400), false, 1268);
  const cropCalls = calls.filter(args => args.length === 9) as number[][];
  assert.ok(cropCalls.length >= 1, 'portrait covers draw full-bleed with an aspect-preserving crop rectangle');
  assert.ok(
    cropCalls.every(([, , , sw, sh, , , dw, dh]) => Math.abs(sw / sh - dw / dh) < 0.02),
    'portrait full-bleed cover crop must preserve target aspect ratio without stretching'
  );
});

test('print uses the real 600 italic cut for small editorial copy', () => {
  const italic = type(30, 600, TEXT, true);
  assert.equal(italic.weight, 600);
  assert.equal(italic.italic, true);
});

test('ledger dots remain visible at phone-size reduction', () => {
  assert.ok(DOT_RADIUS >= 1.85 && DOT_RADIUS <= 2);
  const arcs: number[] = [];
  const ctx = new Proxy({ fillStyle: '', beginPath() {}, moveTo() {}, arc(_x: number, _y: number, radius: number) { arcs.push(radius); }, fill() {} }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  }) as unknown as CanvasRenderingContext2D;
  leaders(ctx, 20, 120, 42);
  assert.ok(arcs.length >= 4);
  assert.ok(arcs.every(radius => radius === DOT_RADIUS));
});

test('masthead centres the edition label and dateline by their measured ink', () => {
  const ink: { text: string; x: number; baseline: number }[] = [];
  const surface = {
    font: '', letterSpacing: '', textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
    measureText(text: string) {
      const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
      return { width: Array.from(text).length * size * .48, actualBoundingBoxAscent: size * .72, actualBoundingBoxDescent: size * .20 };
    },
    fillText(text: string, x: number, baseline: number) { ink.push({ text, x, baseline }); },
  };
  const ctx = new Proxy(surface, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  const card = buildSessionShareCardData(arkShortNames, { format: 'broadsheet' });
  pressMasthead(ctx, 'broadsheet', card);
  const edition = ink.find(run => run.text === 'Front Page')!;
  const dateline = ink.find(run => run.text.startsWith('Ark Nova · Lafam'))!;
  assert.ok(edition, 'edition label should be printed');
  assert.ok(dateline, 'dateline should be printed');
  const labelAscent = 23 * .72, labelDescent = 23 * .20;
  const labelCenter = edition.baseline - labelAscent + (labelAscent + labelDescent) / 2;
  assert.ok(labelCenter >= 32.5 && labelCenter <= 34.5, 'edition label centres on the 33.5 double-rule axis');
  assert.ok(edition.baseline - labelAscent >= 22, 'label stays clear of the paper edge');
  const dateAscent = 27 * .72, dateDescent = 27 * .20;
  const topGap = dateline.baseline - dateAscent - 127;
  const bottomGap = 168 - (dateline.baseline + dateDescent);
  assert.ok(topGap >= 4 && bottomGap >= 4, 'dateline leaves breathing room at both rules');
  assert.ok(Math.abs(topGap - bottomGap) <= 1, 'dateline is vertically centred by actual ink');
});

test('both chronicle formats enlarge winner portraits cleanly and keep every element inside page bounds', () => {
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const cover = image(900, 1200);
  const avatar = image(400, 400);
  const formatsToCheck: Array<{ format: ShareCardFormat; minHeight: number }> = [
    { format: 'broadsheet', minHeight: 90 },
    { format: 'cover_extra', minHeight: 100 },
  ];
  const makeSurface = () => {
    const ellipses: Array<{ cx: number; cy: number; rx: number; ry: number }> = [];
    const boundsViolations: string[] = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        boundsViolations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stateStack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stateStack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stateStack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect() {},
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * .48, actualBoundingBoxAscent: size * .72, actualBoundingBoxDescent: size * .20 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        const ax = tx + cx * sx, ay = ty + cy * sy, arx = rx * sx, ary = ry * sy;
        ellipses.push({ cx: ax, cy: ay, rx: arx, ry: ary });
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
        checkRect(`text(${text.slice(0, 16)})`, left, top, w, h);
      },
    };
    return { surface, ellipses, boundsViolations };
  };

  for (const { format, minHeight } of formatsToCheck) {
    const { surface, ellipses, boundsViolations } = makeSurface();
    const ctx = surface as unknown as CanvasRenderingContext2D;
    const card = buildSessionShareCardData(arkShortNames, { format, players: [{ id: 'hang', name: 'Hằng', color: '#654321', avatar: 'data:image/png;base64,AA==', createdAt: '2026-11-01' }] });
    const cameos = getShareCardHonourees(card).map(p => ({ playerId: p.playerId, monogram: p.monogram, avatarEmoji: p.avatarEmoji, image: avatar }));
    if (format === 'broadsheet') drawBroadsheet(ctx, card, cover, false, H - 82, cameos);
    else drawFolio(ctx, card, cover, false, H - 82, cameos);
    assert.deepEqual(boundsViolations, [], `${format} 1-winner out of bounds`);
    const cameoHeights = ellipses.map(e => (e.ry + 1.5) * 2);
    const maxCameoHeight = Math.max(0, ...cameoHeights);
    assert.ok(maxCameoHeight >= minHeight, `${format} cameo height ${maxCameoHeight} < ${minHeight}`);
  }

  // Stress bounds across 2-winner tie, 7-player crowded, and win-only
  const stressCases: PlaySession[] = [
    { ...arkShortNames, id: 'tie-2', winnerIds: ['hang', 'huy'], players: arkShortNames.players.map(p => (p.playerId === 'hang' || p.playerId === 'huy') ? { ...p, score: 32, isWinner: true } : p) },
    { ...arkShortNames, id: 'crowded-7', players: Array.from({ length: 7 }, (_, i) => ({ playerId: `p${i}`, playerName: `Player ${i}`, score: 100 - i * 8, isWinner: i === 0 })) },
    { ...arkShortNames, id: 'win-only', scoringMode: 'win_only', winnerIds: ['hang', 'huy'] },
  ];
  for (const session of stressCases) for (const { format } of formatsToCheck) {
    const { surface, boundsViolations } = makeSurface();
    const ctx = surface as unknown as CanvasRenderingContext2D;
    const card = buildSessionShareCardData(session, { format });
    const cameos = getShareCardHonourees(card).map(p => ({ playerId: p.playerId, monogram: p.monogram, avatarEmoji: '🦊', image: avatar }));
    if (format === 'broadsheet') drawBroadsheet(ctx, card, cover, false, H - 82, cameos);
    else drawFolio(ctx, card, cover, false, H - 82, cameos);
    assert.deepEqual(boundsViolations, [], `${session.id}/${format} out of bounds`);
  }
});

test('every desk keeps only its curated tracks with clean credits and verified short quotes', () => {
  assert.deepEqual(Object.keys(musicBank).sort(), Object.keys(editions).sort());
  assert.deepEqual(Object.keys(contextMusic).sort(), Object.keys(contextEditions).sort());
  assert.equal(bottomTableMusic.length, 10);
  const bottomKeys = new Set(bottomTableMusic.map(musicTrackKey));
  assert.equal(bottomKeys.size, bottomTableMusic.length, 'bottomTableMusic must contain unique tracks');
  assert.ok(bottomTableMusic.every(m => m.mood === 'loss'), 'bottomTableMusic must be strictly loss mood');
  assert.ok(bottomTableMusic.some(m => m.musicMarket === 'VN') && bottomTableMusic.some(m => m.musicMarket === 'INTL'));

  const fillerTitles = new Set([
    'Thanh Xuân', 'Bài Này Chill Phết', 'Đen Đá Không Đường', 'Gác Lại Âu Lo',
    'Cheap Thrills', 'See You Again', 'Hai Phút Hơn', 'Dynamite', 'Blinding Lights',
    'Chắc Ai Đó Sẽ Về', 'See Tình', 'Bùa Yêu', 'Happy', 'Umbrella', 'Bad Guy', 'Someone Like You',
  ]);

  const situationPairs = [...Object.entries(musicBank), ...Object.entries(contextMusic)];
  for (const [pool, entries] of situationPairs) {
    const isCore = pool in musicBank;
    const isBottomContext = pool === 'recordLow' || pool === 'cellarGap' || pool === 'negativeLast';
    const poolKeys = new Set<string>();
    assert.ok(entries.length >= 5, `${pool} needs >= 5 tracks, got ${entries.length}`);
    assert.ok(entries.some(m => m.musicMarket === 'VN'), `${pool} needs VN tracks`);
    assert.ok(entries.some(m => m.musicMarket === 'INTL'), `${pool} needs INTL tracks`);
    entries.forEach((m) => {
      assert.ok(m.musicTitle.trim() && m.musicArtist.trim());
      assert.ok(!fillerTitles.has(m.musicTitle), `filler track leaked into ${pool}: ${m.musicTitle}`);
      const key = musicTrackKey(m);
      assert.ok(!poolKeys.has(key), `repeated song in ${pool}: ${key}`);
      poolKeys.add(key);
      if (isCore && pool !== 'coopLost') {
        assert.ok(!bottomKeys.has(key), `winning/neutral core desk ${pool} leaks bottom-table track: ${key}`);
      } else if (isBottomContext) {
        assert.equal(m.mood, 'loss', `bottom context ${pool} must be mood=loss: ${key}`);
      } else if (pool !== 'coopLost' && pool !== 'marathon' && pool !== 'close') {
        assert.ok(!bottomKeys.has(key), `non-bottom context ${pool} leaks bottom-table track: ${key}`);
      }
      assert.doesNotMatch(`${m.musicTitle} ${m.musicArtist}`, /\bfeat(?:uring)?\.|\bft\.|\([^)]*\b(?:remix|version)\b[^)]*\)/iu);
      assert.ok(!m.musicArtist.includes(', ') || m.musicArtist === 'Earth, Wind & Fire', `use a short print credit: ${m.musicArtist}`);
    });
  }

  for (const [group, entries] of [...Object.entries(THEME_MUSIC_POOLS), ...Object.entries(GAME_MUSIC_OVERRIDES)]) {
    const poolKeys = new Set<string>();
    for (const m of entries) {
      const key = musicTrackKey(m);
      assert.ok(!poolKeys.has(key), `repeated song in ${group}: ${key}`);
      poolKeys.add(key);
    }
  }

  for (const m of getAllCuratedMusic()) {
    assert.doesNotMatch(`${m.musicTitle} ${m.musicArtist}`, /\bfeat(?:uring)?\.|\bft\.|\([^)]*\b(?:remix|version)\b[^)]*\)/iu);
    assert.ok(!m.musicArtist.includes(', ') || m.musicArtist === 'Earth, Wind & Fire', `use a short print credit: ${m.musicArtist}`);
    if (m.musicQuote) {
      const count = m.musicQuote.trim().split(/\s+/u).length;
      assert.ok(count >= 5 && count <= 12, `${count} words: ${m.musicTitle}`);
      assert.ok(Array.from(m.musicQuote).length <= 70, `quote too long (${m.musicQuote.length}): ${m.musicTitle}`);
      assert.ok(!m.musicQuote.includes('"'), `nested double quotes forbidden in Canvas quote: ${m.musicTitle}`);
    }
  }
  assert.ok(Object.values(musicBank).flat().some(m => m.musicQuote) && Object.values(musicBank).flat().some(m => !m.musicQuote));
  assert.ok(Object.values(contextMusic).flat().some(m => m.musicQuote) && Object.values(contextMusic).flat().some(m => !m.musicQuote));
});

test('a scored name yields its last word before a dotted leader shrinks to one dot', () => {
  const measure = (s: string) => Array.from(s.normalize('NFC')).length * 10;
  for (const name of ['Trần Đỗ Bảo Lộc', 'Nguyễn Thị Hằng', 'Đặng Minh']) {
    const narrow = wrapLedgerName(name.normalize('NFD'), measure(name) + 22, measure);
    assert.deepEqual(narrow.map(s => s.normalize('NFC')), [name.slice(0, name.lastIndexOf(' ')), name.split(' ').at(-1)]);
    assert.deepEqual(wrapLedgerName(name, measure(name) + 60, measure), [name]);
  }
  const token = 'Đỗ'.repeat(16);
  const rows = wrapLedgerName(token, 140, measure);
  assert.equal(rows.join(''), token);
  assert.ok(140 - measure(rows.at(-1)!) >= 46, 'reserve room for the leader and both clearances');
});

test('edition bank has 136 hand-written, distinct friend-table editions with zero template repetition', () => {
  let total = 0;
  const global5Grams = new Map<string, number>();
  const wordsOf = (str: string) => str.toLowerCase().replace(/\{[^}]+\}/g, '').match(/[a-z']+/g) ?? [];
  for (const [pool, items] of [...Object.entries(editions), ...Object.entries(contextEditions)]) {
    total += items.length;
    const expectedCount = pool in editions || pool === 'recordLow' || pool === 'cellarGap' ? 10 : 6;
    assert.equal(items.length, expectedCount, pool);
    if (pool === 'recordLow' || pool === 'cellarGap') {
      assert.equal(items.filter(item => item.scoring === 'high').length, 6, `${pool} high variants`);
      assert.equal(items.filter(item => item.scoring === 'low').length, 4, `${pool} low variants`);
    }
    for (const field of ['id', 'headline', 'subhead', 'dispatch', 'footer'] as const) assert.equal(new Set(items.map(item => item[field])).size, items.length, `${pool}/${field}`);
    for (const item of items) {
      const copy = [item.headline, item.subhead, item.dispatch, item.footer].join(' ');
      assert.doesNotMatch(copy, /\b(he|she|him|her|his|tonight|evening|midnight|golf|baseball)\b/i);
      if (pool === 'recordLow' || pool === 'cellarGap') {
        assert.doesNotMatch(copy, /\b\d+\s*(?:am|pm)\b/i, `${item.id} clock time forbidden`);
        assert.ok(copy.includes('{last}') && copy.includes('{lastScore}'), `${item.id} must call out {last} and {lastScore}`);
      }
      assert.ok(!(copy.includes('{runnerUp}') && copy.includes('{last}')), `${item.id} mixes runnerUp & last`);
      assert.ok(item.dispatch.length >= 110 && item.dispatch.length <= 180, `${item.id} dispatch length ${item.dispatch.length}`);
      assert.equal((item.dispatch.match(/[.!?](?:\s|$)/g) ?? []).length, 2, `${item.id} needs two sentences`);
      assert.doesNotMatch(copy, /[.!?]\s+[a-z]/, `${item.id} lowercase sentence`);
      for (const sentence of item.dispatch.split(/[.!?]/)) assert.ok((sentence.match(/, and\b/g) ?? []).length <= 1, `${item.id} chains clauses`);
      // Dispatch must never echo its own headline or subhead.
      const dWords = wordsOf(item.dispatch), hsWords = [...wordsOf(item.headline), ...wordsOf(item.subhead)];
      const hs4 = new Set<string>();
      for (let i = 0; i + 4 <= hsWords.length; i++) hs4.add(hsWords.slice(i, i + 4).join(' '));
      for (let i = 0; i + 4 <= dWords.length; i++) assert.ok(!hs4.has(dWords.slice(i, i + 4).join(' ')), `${item.id} echoes headline/subhead`);
      for (let i = 0; i + 5 <= dWords.length; i++) {
        const phrase = dWords.slice(i, i + 5).join(' ');
        global5Grams.set(phrase, (global5Grams.get(phrase) ?? 0) + 1);
      }
    }
  }
  const repeated = [...global5Grams.entries()].filter(([, count]) => count >= 3);
  assert.deepEqual(repeated, [], 'repeated 5-word boilerplate across editions');
  assert.equal(total, 136);
});

test('game-specific rulebook lore covers all 49 games cleanly without token bugs or boilerplate', () => {
  assert.equal(gameLoreProfiles.length, 49);
  const allLore = gameLoreProfiles.flatMap(p => p.editions);
  assert.ok(allLore.length >= 181);

  // Global ID uniqueness and zero 5-gram boilerplate across ALL lore + general editions
  const allGeneral = [...Object.values(editions).flat(), ...Object.values(contextEditions).flat()];
  const allCombined = [...allGeneral, ...allLore];
  assert.equal(new Set(allCombined.map(e => e.id)).size, allCombined.length, 'all edition IDs must be globally unique');

  const global5Grams = new Map<string, number>();
  const wordsOf = (str: string) => str.toLowerCase().replace(/\{[^}]+\}/g, '').match(/[a-z']+/g) ?? [];
  const supported = resolveShareEditorialWords(editorialFacts());
  const winOnlyTieSlugs = new Set(['mind-mgmt', 'codenames-pictures', 'love-letter', 'saboteur', 'secret-hitler']);

  for (const profile of gameLoreProfiles) {
    assert.ok(profile.editions.length >= 2, `${profile.slug} needs >= 2 editions`);
    for (const field of ['id', 'headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.equal(new Set(profile.editions.map(e => e[field])).size, profile.editions.length, `${profile.slug}/${field}`);
    }
    for (const item of profile.editions) {
      assert.ok(isGameLoreEditionId(item.id), `${item.id} must use lore- prefix`);
      const copy = [item.headline, item.subhead, item.dispatch, item.footer].join(' ');
      for (const [, token] of copy.matchAll(/\{([^{}]*)\}/g)) {
        assert.ok(Object.hasOwn(supported, token), `unsupported token in ${item.id}: ${token}`);
      }
      assert.doesNotMatch(copy, /\b(he|she|him|her|his|tonight|evening|midnight|golf|baseball)\b/i, `${item.id} banned word`);
      assert.doesNotMatch(copy, /\b\d+\s*(?:am|pm)\b/i, `${item.id} clock time forbidden`);
      assert.ok(!(copy.includes('{runnerUp}') && copy.includes('{last}')), `${item.id} mixes runnerUp & last`);
      assert.ok(item.dispatch.length >= 110 && item.dispatch.length <= 180, `${item.id} dispatch length ${item.dispatch.length}`);
      assert.equal((item.dispatch.match(/[.!?](?:\s|$)/g) ?? []).length, 2, `${item.id} needs two sentences`);
      assert.doesNotMatch(copy, /[.!?]\s+[a-z]/, `${item.id} lowercase sentence`);
      for (const sentence of item.dispatch.split(/[.!?]/)) {
        assert.ok((sentence.match(/, and\b/g) ?? []).length <= 1, `${item.id} chains clauses`);
      }
      // Outcome-specific token safety
      const outs = item.outcomes ?? ['win'];
      if (outs.includes('win')) {
        assert.doesNotMatch(copy, /\{(score|lastScore|margin|runnerUp|last)\}/, `${item.id} win edition leaks score/runner token`);
      }
      if (outs.includes('coopWon') || outs.includes('coopLost')) {
        assert.doesNotMatch(copy, /\{(winner|runnerUp|last|score|lastScore|margin)\}/, `${item.id} coop edition leaks player/score token`);
      }
      if (outs.includes('tie')) {
        assert.doesNotMatch(copy, /\{margin\}/, `${item.id} tie edition uses margin`);
        if (winOnlyTieSlugs.has(profile.slug)) {
          assert.doesNotMatch(copy, /\{(score|lastScore|margin|runnerUp|last)\}/, `${item.id} win_only tie leaks score token`);
        }
      }
      // Headline/subhead echo guard
      const dWords = wordsOf(item.dispatch), hsWords = [...wordsOf(item.headline), ...wordsOf(item.subhead)];
      const hs4 = new Set<string>();
      for (let i = 0; i + 4 <= hsWords.length; i++) hs4.add(hsWords.slice(i, i + 4).join(' '));
      for (let i = 0; i + 4 <= dWords.length; i++) {
        assert.ok(!hs4.has(dWords.slice(i, i + 4).join(' ')), `${item.id} echoes headline/subhead`);
      }
    }
  }
  for (const item of allCombined) {
    const dWords = wordsOf(item.dispatch);
    for (let i = 0; i + 5 <= dWords.length; i++) {
      const phrase = dWords.slice(i, i + 5).join(' ');
      global5Grams.set(phrase, (global5Grams.get(phrase) ?? 0) + 1);
    }
  }
  assert.deepEqual([...global5Grams.entries()].filter(([, count]) => count >= 3), [], 'repeated 5-word boilerplate across lore and general editions');

  // Exact resolution & distinctness across variants and Batch 1 aliases
  const everdell = resolveGameLoreProfile(undefined, 'Everdell');
  const everdellCe = resolveGameLoreProfile('319422', "Everdell: Collector's Edition");
  const everdellDuo = resolveGameLoreProfile(undefined, 'Everdell Duo');
  const everdellFrost = resolveGameLoreProfile(undefined, 'Everdell Silverfrost');
  assert.equal(everdell?.slug, 'everdell');
  assert.equal(everdellCe?.slug, 'everdell');
  assert.equal(everdellDuo?.slug, 'everdell-duo');
  assert.equal(everdellFrost?.slug, 'everdell-silverfrost');
  assert.equal(resolveGameLoreProfile(undefined, 'GWT')?.slug, 'great-western-trail');
  assert.equal(resolveGameLoreProfile(undefined, 'Mind MGMT')?.slug, 'mind-mgmt');
  assert.equal(resolveGameLoreProfile(undefined, 'Mind MGMT: The Psychic Espionage “Game.”')?.slug, 'mind-mgmt');
  assert.equal(resolveGameLoreProfile(undefined, 'The Old Kings Crown')?.slug, 'old-kings-crown');
  assert.equal(resolveGameLoreProfile(undefined, 'Compile')?.slug, 'compile-main-1');
  assert.equal(resolveGameLoreProfile(undefined, 'Sea Salt and Paper')?.slug, 'sea-salt-and-paper');
  assert.equal(resolveGameLoreProfile(undefined, 'Long Shot')?.slug, 'long-shot-the-dice-game');
  assert.equal(resolveGameLoreProfile(undefined, 'Scout')?.slug, 'scout');
  assert.equal(resolveGameLoreProfile(undefined, 'Splendor Duel')?.slug, 'splendor-duel');
  assert.equal(resolveGameLoreProfile(undefined, 'Dokojong')?.slug, 'dokojong');
  assert.equal(resolveGameLoreProfile(undefined, 'Codenames Pictures')?.slug, 'codenames-pictures');
  assert.equal(resolveGameLoreProfile('277085', 'Custom Title')?.slug, 'love-letter');
  assert.equal(resolveGameLoreProfile('129622', 'Custom Title'), undefined);
  assert.equal(resolveGameLoreProfile('266524', 'Custom Title'), undefined);
  assert.equal(resolveGameLoreProfile('420087', 'Other')?.slug, 'flip-7');
  assert.equal(resolveGameLoreProfile(undefined, 'Flip 7')?.slug, 'flip-7');
  assert.equal(resolveGameLoreProfile('463441', 'Other')?.slug, 'flip-7-vengeance');
  assert.equal(resolveGameLoreProfile(undefined, 'Flip 7: With A Vengeance')?.slug, 'flip-7-vengeance');
  const flip7BaseProfile = gameLoreProfiles.find(p => p.slug === 'flip-7');
  assert.ok(flip7BaseProfile);
  for (const item of flip7BaseProfile.editions) {
    const copy = [item.headline, item.subhead, item.dispatch, item.footer].join(' ');
    assert.doesNotMatch(copy, /Just One More|Flip Four|Unlucky 7|Lucky 13|Steal|Swap|÷2|Brutal Mode/i, `${item.id} leaks Vengeance mechanics`);
  }
  assert.equal(resolveGameLoreProfile(undefined, 'Phase 10')?.slug, 'phase-10');
  assert.equal(resolveGameLoreProfile(undefined, 'Saboteur')?.slug, 'saboteur');
  assert.equal(resolveGameLoreProfile(undefined, 'Secret Hitler')?.slug, 'secret-hitler');
  assert.equal(resolveGameLoreProfile(undefined, 'Skull')?.slug, 'skull');

  // Durian lowestScoreWins session resolves onto lore-durian-* cleanly across 24 shuffles
  const durianLowSession: PlaySession = {
    ...arkShortNames,
    id: 'lore-durian-low-wins',
    gameId: '307963',
    gameName: 'Durian',
    lowestScoreWins: true,
    winnerIds: ['hang'],
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 1, isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', score: 4, isWinner: false },
      { playerId: 'heo', playerName: 'Heo', score: 8, isWinner: false },
    ],
  };
  const durianOpening = buildSessionShareCardData(durianLowSession, { shuffleSeed: 0, game: { id: '307963', bggId: '307963', name: 'Durian' } as BoardGame });
  assert.ok(durianOpening.editionId?.startsWith('lore-durian-'), `expected Durian lore edition, got ${durianOpening.editionId}`);
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const card = buildSessionShareCardData(durianLowSession, { shuffleSeed, game: { id: '307963', bggId: '307963', name: 'Durian' } as BoardGame });
    for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
    }
  }

  // Mind MGMT Rogue Agents multi-winner (3 winners, win_only) resolves onto tie-team lore cleanly
  const mindMgmtAgents: PlaySession = {
    ...arkShortNames,
    id: 'lore-mind-mgmt-rogue-agents',
    gameId: '284653',
    gameName: 'Mind MGMT: The Psychic Espionage “Game.”',
    scoringMode: 'win_only',
    winnerIds: ['hang', 'huy', 'loc'],
    players: [
      { playerId: 'hang', playerName: 'Hằng', isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', isWinner: true },
      { playerId: 'loc', playerName: 'Lộc', isWinner: true },
      { playerId: 'heo', playerName: 'Heo', isWinner: false },
    ],
  };
  const rogueOpening = buildSessionShareCardData(mindMgmtAgents, { shuffleSeed: 0, game: { id: '284653', bggId: '284653', name: 'Mind MGMT' } as BoardGame });
  assert.ok(['lore-mind-mgmt-03', 'lore-mind-mgmt-04'].includes(rogueOpening.editionId ?? ''), `expected Rogue Agents lore edition, got ${rogueOpening.editionId}`);
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const card = buildSessionShareCardData(mindMgmtAgents, { shuffleSeed, game: { id: '284653', bggId: '284653', name: 'Mind MGMT' } as BoardGame });
    for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
    }
  }

  // Batch 3 multi-winner win_only (2-3 winners) games open cleanly on tie-team lore without score tokens
  for (const spec of [
    { slug: 'codenames-pictures', bggId: '198773', name: 'Codenames: Pictures', ids: ['lore-codenames-pictures-03', 'lore-codenames-pictures-04'] },
    { slug: 'love-letter', bggId: '277085', name: 'Love Letter', ids: ['lore-love-letter-03'] },
    { slug: 'saboteur', bggId: '9220', name: 'Saboteur', ids: ['lore-saboteur-03', 'lore-saboteur-04'] },
    { slug: 'secret-hitler', bggId: '188834', name: 'Secret Hitler', ids: ['lore-secret-hitler-03', 'lore-secret-hitler-04'] },
  ]) {
    const teamSession: PlaySession = {
      ...mindMgmtAgents,
      id: `lore-${spec.slug}-team-win`,
      gameId: spec.bggId,
      gameName: spec.name,
      winnerIds: ['hang', 'huy'],
      players: mindMgmtAgents.players.map(p => ({ ...p, isWinner: p.playerId === 'hang' || p.playerId === 'huy' })),
    };
    const teamOpen = buildSessionShareCardData(teamSession, { shuffleSeed: 0, game: { id: spec.bggId, bggId: spec.bggId, name: spec.name } as BoardGame });
    assert.ok(spec.ids.includes(teamOpen.editionId ?? ''), `expected tie-team edition for ${spec.slug}, got ${teamOpen.editionId}`);
    for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
      const card = buildSessionShareCardData(teamSession, { shuffleSeed, game: { id: spec.bggId, bggId: spec.bggId, name: spec.name } as BoardGame });
      for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
        assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
      }
    }
  }

  // Every profile resolves by bggId and gameName, opens on lore-* at shuffle 0, and stays clean for 24 shuffles
  const coopSlugs = new Set(['stardew-valley', 'slay-the-spire', 'spirit-island', 'keep-the-heroes-out', 'sail']);
  const lowScoreSlugs = new Set(['durian']);
  for (const profile of gameLoreProfiles) {
    const bggId = profile.bggIds[0];
    const name = profile.names[0];
    assert.equal(resolveGameLoreProfile(bggId, 'Different Name')?.slug, profile.slug);
    assert.equal(resolveGameLoreProfile(undefined, name)?.slug, profile.slug);

    const isCoop = coopSlugs.has(profile.slug);
    const isLow = lowScoreSlugs.has(profile.slug);
    const sessions: PlaySession[] = isCoop
      ? [
          { ...arkShortNames, id: `lore-${profile.slug}-won`, gameId: bggId, gameName: name, scoringMode: 'coop', coopOutcome: 'won', winnerIds: ['hang', 'huy'], players: arkShortNames.players.map(p => ({ ...p, score: undefined, isWinner: true })) },
          { ...arkShortNames, id: `lore-${profile.slug}-lost`, gameId: bggId, gameName: name, scoringMode: 'coop', coopOutcome: 'lost', winnerIds: [], players: arkShortNames.players.map(p => ({ ...p, score: undefined, isWinner: false })) },
        ]
      : [
          {
            ...arkShortNames,
            id: `lore-${profile.slug}-pts`,
            gameId: bggId,
            gameName: name,
            lowestScoreWins: isLow,
            players: isLow
              ? [{ playerId: 'hang', playerName: 'Hằng', score: 1, isWinner: true }, { playerId: 'huy', playerName: 'Huy', score: 4, isWinner: false }, { playerId: 'heo', playerName: 'Heo', score: 8, isWinner: false }]
              : [{ playerId: 'hang', playerName: 'Hằng', score: 112, isWinner: true }, { playerId: 'huy', playerName: 'Huy', score: 90, isWinner: false }, { playerId: 'heo', playerName: 'Heo', score: 85, isWinner: false }],
          },
          { ...arkShortNames, id: `lore-${profile.slug}-winonly`, gameId: bggId, gameName: name, scoringMode: 'win_only', winnerIds: ['hang'], players: arkShortNames.players.map(p => ({ ...p, score: undefined })) },
        ];

    for (const s of sessions) {
      const opening = buildSessionShareCardData(s, { shuffleSeed: 0, game: { id: bggId, bggId, name } as BoardGame });
      assert.ok(isGameLoreEditionId(opening.editionId), `${profile.slug} (${s.scoringMode ?? 'points'}) should open on lore-* edition, got ${opening.editionId}`);
      for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
        const card = buildSessionShareCardData(s, { shuffleSeed, game: { id: bggId, bggId, name } as BoardGame });
        for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
          assert.ok(card[field].trim());
          assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
        }
      }
    }
  }
});

test('breakdown templates pass all quality guards and maintain global 343-edition integrity', () => {
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownCarry' && e.variant === 'high').length >= 5);
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownCarry' && e.variant === 'low').length >= 4);
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownSwing').length >= 5);
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownDrag' && e.variant === 'high_penalty').length >= 4);
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownDrag' && e.variant === 'high_deficit').length >= 4);
  assert.ok(breakdownEditions.filter(e => e.signal === 'breakdownDrag' && e.variant === 'low').length >= 4);

  const allCombined = [
    ...Object.values(editions).flat(),
    ...Object.values(contextEditions).flat(),
    ...gameLoreProfiles.flatMap(p => p.editions),
    ...breakdownEditions,
  ];
  assert.equal(new Set(allCombined.map(e => e.id)).size, allCombined.length, 'all 343 edition IDs must be globally unique');

  const supported = resolveShareEditorialWords(editorialFacts());
  const wordsOf = (str: string) => str.toLowerCase().replace(/\{[^}]+\}/g, '').match(/[a-z']+/g) ?? [];
  for (const field of ['id', 'headline', 'subhead', 'dispatch', 'footer'] as const) {
    assert.equal(new Set(breakdownEditions.map(e => e[field])).size, breakdownEditions.length, `breakdown/${field}`);
  }
  for (const item of breakdownEditions) {
    assert.ok(isBreakdownEditionId(item.id), `${item.id} must use bd- prefix`);
    const copy = [item.headline, item.subhead, item.dispatch, item.footer].join(' ');
    for (const [, token] of copy.matchAll(/\{([^{}]*)\}/g)) {
      assert.ok(Object.hasOwn(supported, token), `unsupported breakdown token in ${item.id}: ${token}`);
    }
    assert.doesNotMatch(copy, /\b(he|she|him|her|his|tonight|evening|midnight|golf|baseball)\b/i, `${item.id} banned word`);
    assert.doesNotMatch(copy, /\b\d+\s*(?:am|pm)\b/i, `${item.id} clock time forbidden`);
    assert.doesNotMatch(copy, /\b(low-wins|low wins|skinny|rematch one|staying invisible)\b/i, `${item.id} awkward phrasing`);
    assert.ok(!(copy.includes('{runnerUp}') && copy.includes('{last}')), `${item.id} mixes runnerUp & last`);
    assert.ok(item.dispatch.length >= 110 && item.dispatch.length <= 180, `${item.id} dispatch length ${item.dispatch.length}`);
    assert.equal((item.dispatch.match(/[.!?](?:\s|$)/g) ?? []).length, 2, `${item.id} needs two sentences`);
    assert.doesNotMatch(copy, /[.!?]\s+[a-z]/, `${item.id} lowercase sentence`);
    for (const sentence of item.dispatch.split(/[.!?]/)) {
      assert.ok((sentence.match(/, and\b/g) ?? []).length <= 1, `${item.id} chains clauses`);
    }
    if (item.signal === 'breakdownCarry') {
      assert.doesNotMatch(copy, /\{(last|lastScore|swingCategory|swingGap|dragCategory|dragScore|dragGap)\}/, `${item.id} invalid carry token`);
    } else if (item.signal === 'breakdownSwing') {
      assert.doesNotMatch(copy, /\{(last|lastScore|carryCategory|carryScore|carryGap|dragCategory|dragScore|dragGap)\}/, `${item.id} invalid swing token`);
    } else {
      assert.doesNotMatch(copy, /\{(runnerUp|carryCategory|carryScore|carryGap|swingCategory|swingGap)\}/, `${item.id} invalid drag token`);
    }
    const dWords = wordsOf(item.dispatch), hsWords = [...wordsOf(item.headline), ...wordsOf(item.subhead)];
    const hs4 = new Set<string>();
    for (let i = 0; i + 4 <= hsWords.length; i++) hs4.add(hsWords.slice(i, i + 4).join(' '));
    for (let i = 0; i + 4 <= dWords.length; i++) {
      assert.ok(!hs4.has(dWords.slice(i, i + 4).join(' ')), `${item.id} echoes headline/subhead`);
    }
  }

  const global5Grams = new Map<string, number>();
  for (const item of allCombined) {
    const dWords = wordsOf(item.dispatch);
    for (let i = 0; i + 5 <= dWords.length; i++) {
      const phrase = dWords.slice(i, i + 5).join(' ');
      global5Grams.set(phrase, (global5Grams.get(phrase) ?? 0) + 1);
    }
  }
  assert.deepEqual([...global5Grams.entries()].filter(([, count]) => count >= 3), [], 'repeated 5-word boilerplate across all 343 editions');
});

test('shareCardBreakdown detects carry, swing, drag, lowestScoreWins, Ark Nova math, and ignores ties/coop/flat', () => {
  // 1. High-wins carry + negative drag (Wondrous Creatures)
  const carryDrag = analyzeShareCardBreakdown({
    desk: 'blowout', mode: 'points', gameTitle: 'Wondrous Creatures', lowest: false,
    roster: [
      { name: 'Hằng', score: 92, won: true, scoreBreakdown: { creatures: 54, crew: 12, trophies: 10, eggs: 8, bonus: 8 } },
      { name: 'Anh Huy', score: 66, won: false, scoreBreakdown: { creatures: 24, crew: 14, trophies: 12, eggs: 8, bonus: 8 } },
      { name: 'Heo', score: 44, won: false, scoreBreakdown: { creatures: 22, crew: 12, trophies: 10, bonus: 10, penalties: -10 } },
    ],
  });
  assert.equal(carryDrag?.carry?.categoryId, 'creatures');
  assert.equal(carryDrag?.carry?.categoryLabel, 'Creature Cards');
  assert.equal(carryDrag?.carry?.primaryValue, 54);
  assert.equal(carryDrag?.carry?.gap, 30);
  assert.equal(carryDrag?.drag?.categoryId, 'penalties');
  assert.equal(carryDrag?.drag?.primaryValue, -10);
  const penDragEditions = resolveBreakdownEditions(carryDrag).filter(e => e.signal === 'breakdownDrag');
  assert.ok(penDragEditions.length >= 4 && penDragEditions.every(e => e.variant === 'high_penalty'), 'dragScore < 0 must select ONLY high_penalty templates');

  // 1b. High-wins positive deficit drag (dragScore >= 0 -> strictly high_deficit, never penalty/skip templates)
  const posDeficitDrag = analyzeShareCardBreakdown({
    desk: 'standard', mode: 'points', gameTitle: 'Natera: New Beginning', lowest: false,
    roster: [
      { name: 'Hằng', score: 66, won: true, scoreBreakdown: { claim_tokens: 20, settlements: 18, science_board: 28 } },
      { name: 'Anh Huy', score: 60, won: false, scoreBreakdown: { claim_tokens: 18, settlements: 18, science_board: 24 } },
      { name: 'Heo', score: 40, won: false, scoreBreakdown: { claim_tokens: 18, settlements: 18, science_board: 4 } },
    ],
  });
  assert.equal(posDeficitDrag?.drag?.categoryId, 'science_board');
  assert.equal(posDeficitDrag?.drag?.primaryValue, 4);
  const gapDragEditions = resolveBreakdownEditions(posDeficitDrag).filter(e => e.signal === 'breakdownDrag');
  assert.ok(gapDragEditions.length >= 4 && gapDragEditions.every(e => e.variant === 'high_deficit'), 'dragScore >= 0 must select ONLY high_deficit templates');

  // 2. Close 1-2 pt swing (Forest Shuffle)
  const swingClose = analyzeShareCardBreakdown({
    desk: 'close', mode: 'points', gameTitle: 'Forest Shuffle', lowest: false,
    roster: [
      { name: 'Hằng', score: 152, won: true, scoreBreakdown: { trees: 40, top_bottom: 42, sides: 58, caves_bonus: 12 } },
      { name: 'Lộc', score: 150, won: false, scoreBreakdown: { trees: 44, top_bottom: 48, sides: 44, caves_bonus: 14 } },
    ],
  });
  assert.equal(swingClose?.primary.kind, 'breakdownSwing');
  assert.equal(swingClose?.swing?.categoryLabel, 'Forest Dwellers');
  assert.equal(swingClose?.swing?.gap, 14);

  // 3. LowestScoreWins carry & trap drag (Castle Combo with custom low penalty)
  const lowWins = analyzeShareCardBreakdown({
    desk: 'standard', mode: 'points', gameTitle: 'Durian', lowest: true,
    roster: [
      { name: 'Hằng', score: 4, won: true, scoreBreakdown: { base: 2, bonus: 2, empty_spaces: 0 } },
      { name: 'Huy', score: 12, won: false, scoreBreakdown: { base: 3, bonus: 2, empty_spaces: 7 } },
      { name: 'Heo', score: 20, won: false, scoreBreakdown: { base: 3, bonus: 3, empty_spaces: 14 } },
    ],
  });
  assert.equal(lowWins?.carry?.lowest, true);
  assert.equal(lowWins?.carry?.categoryId, 'empty_spaces');
  assert.equal(lowWins?.drag?.lowest, true);
  assert.equal(lowWins?.drag?.categoryLabel, 'Empty Spaces');

  // 4. Ark Nova effective Conservation VP calculation (multiplier curve)
  const arkEffective = analyzeShareCardBreakdown({
    desk: 'blowout', mode: 'points', gameTitle: 'Ark Nova', lowest: false,
    roster: [
      { name: 'Hằng', score: 28, won: true, scoreBreakdown: { appeal: 90, conservation: 12, final_scoring: 12 } }, // conv eff = 26
      { name: 'Anh Huy', score: 4, won: false, scoreBreakdown: { appeal: 82, conservation: 6, final_scoring: 10 } }, // conv eff = 12 -> gap 14
    ],
  });
  assert.equal(arkEffective?.carry?.categoryId, 'conservation');
  assert.equal(arkEffective?.carry?.primaryValue, 26);
  assert.equal(arkEffective?.carry?.gap, 14);

  // 5. Rejections: tie, coop, win_only, missing / sparse / even breakdowns
  assert.equal(analyzeShareCardBreakdown({
    desk: 'tie', mode: 'points', gameTitle: 'Faraway', lowest: false,
    roster: [
      { name: 'A', score: 80, won: true, scoreBreakdown: { region_8_7: 60, sanctuaries: 20 } },
      { name: 'B', score: 80, won: true, scoreBreakdown: { region_8_7: 50, sanctuaries: 30 } },
      { name: 'C', score: 20, won: false, scoreBreakdown: { region_8_7: 10, sanctuaries: 10 } },
    ],
  }), null);
  assert.equal(analyzeShareCardBreakdown({
    desk: 'coopWon', mode: 'coop', gameTitle: 'Spirit Island', lowest: false,
    roster: [{ name: 'A', won: true, scoreBreakdown: { a: 50, b: 10 } }],
  }), null);
  assert.equal(analyzeShareCardBreakdown({
    desk: 'standard', mode: 'win_only', gameTitle: 'Heat', lowest: false,
    roster: [{ name: 'A', won: true, scoreBreakdown: { a: 50, b: 10 } }, { name: 'B', won: false, scoreBreakdown: { a: 10, b: 10 } }],
  }), null);
  assert.equal(analyzeShareCardBreakdown({
    desk: 'standard', mode: 'points', gameTitle: 'Standard', lowest: false,
    roster: [
      { name: 'A', score: 50, won: true, scoreBreakdown: { base: 50 } }, // < 2 non-zero categories
      { name: 'B', score: 40, won: false, scoreBreakdown: { base: 40, bonus: 0 } },
    ],
  }), null);
  assert.equal(analyzeShareCardBreakdown({
    desk: 'standard', mode: 'points', gameTitle: 'Harmonies', lowest: false,
    roster: [
      { name: 'A', score: 62, won: true, scoreBreakdown: { animals: 16, trees: 16, mountains: 15, rivers: 15 } },
      { name: 'B', score: 56, won: false, scoreBreakdown: { animals: 14, trees: 14, mountains: 14, rivers: 14 } },
    ],
  }), null);

  // 6. Label normalization: preset strip + ASCII limit + Vietnamese safe fallback
  assert.equal(normalizeBreakdownLabel('claim_tokens', 'Natera: New Beginning'), 'Claim Tokens');
  assert.equal(normalizeBreakdownLabel('custom_1', 'Test', {
    formulaVersion: 1,
    categories: [{ id: 'custom_1', name: 'Secret Guild Bonus (Round 5 only)', multiplier: 1 }],
  }), 'Secret Guild Bonus');
  assert.equal(normalizeBreakdownLabel('custom_vi', 'Test', {
    formulaVersion: 1,
    categories: [{ id: 'custom_vi', name: 'Điểm mở rộng thêm', multiplier: 1 }],
  }), 'Bonus Points');
  assert.equal(normalizeBreakdownLabel('custom_pen', 'Test', {
    formulaVersion: 1,
    categories: [{ id: 'custom_pen', name: 'Điểm trừ cuối ván', multiplier: -1 }],
  }, true), 'Penalties');
});

test('buildSessionShareCardData prioritizes standout breakdown editions on shuffle 0 and honors anti-repeat', () => {
  const session: PlaySession = {
    id: 's-bd-ark', gameId: 'ark-nova', gameName: 'Ark Nova', gameThumbnail: '',
    datePlayed: '2026-12-01', createdAt: '2026-12-01T14:00:00Z', firstPlayerMethod: 'manual',
    scoringMode: 'points', winnerIds: ['hang'],
    scoringSheetSnapshot: {
      formulaVersion: 1,
      categories: [
        { id: 'appeal', name: 'Appeal Track', multiplier: 1 },
        { id: 'conservation', name: 'Conservation Projects', multiplier: 1 },
        { id: 'final_scoring', name: 'Final Scoring Cards', multiplier: 1 },
        { id: 'penalties', name: 'Penalties', multiplier: -1 },
      ],
    },
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 34, isWinner: true, scoreBreakdown: { appeal: 88, conservation: 14, final_scoring: 14, penalties: 0 } },
      { playerId: 'huy', playerName: 'Anh Huy', score: 4, isWinner: false, scoreBreakdown: { appeal: 80, conservation: 6, final_scoring: 10, penalties: 0 } },
      { playerId: 'heo', playerName: 'Heo', score: -12, isWinner: false, scoreBreakdown: { appeal: 72, conservation: 4, final_scoring: 4, penalties: 12 } },
    ],
  };

  const first = buildSessionShareCardData(session, { shuffleSeed: 0, game: { id: 'ark-nova', bggId: '342942', name: 'Ark Nova' } as BoardGame });
  assert.ok(isBreakdownEditionId(first.editionId), `expected breakdown edition at shuffle 0, got ${first.editionId}`);
  const earlyShuffles = Array.from({ length: 8 }, (_, shuffleSeed) =>
    buildSessionShareCardData(session, { shuffleSeed, game: { id: 'ark-nova', bggId: '342942', name: 'Ark Nova' } as BoardGame }).editionId,
  );
  assert.ok(earlyShuffles.some(isGameLoreEditionId), 'Shuffle rotates promptly into Ark Nova rulebook lore alongside breakdown');
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const card = buildSessionShareCardData(session, { shuffleSeed, game: { id: 'ark-nova', bggId: '342942', name: 'Ark Nova' } as BoardGame });
    for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
    }
  }

  // Evenly balanced scoreBreakdown on a Top-23 game falls back to rulebook lore at shuffle 0
  const evenSession: PlaySession = {
    ...session, id: 's-even-wondrous', gameId: 'wondrous-creatures', gameName: 'Wondrous Creatures',
    winnerIds: ['hang'],
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 62, isWinner: true, scoreBreakdown: { creatures: 16, crew: 16, trophies: 15, eggs: 15 } },
      { playerId: 'huy', playerName: 'Anh Huy', score: 56, isWinner: false, scoreBreakdown: { creatures: 14, crew: 14, trophies: 14, eggs: 14 } },
    ],
  };
  const evenCard = buildSessionShareCardData(evenSession, { shuffleSeed: 0, game: { id: 'wondrous-creatures', bggId: '400366', name: 'Wondrous Creatures' } as BoardGame });
  assert.ok(isGameLoreEditionId(evenCard.editionId), `balanced breakdown should open on game lore, got ${evenCard.editionId}`);

  // Once all breakdown editions are seen, anti-repeat advances cleanly to game lore
  const allBdIds = breakdownEditions.map(e => e.id);
  const afterBd = buildSessionShareCardData(session, { shuffleSeed: 0, game: { id: 'ark-nova', bggId: '342942', name: 'Ark Nova' } as BoardGame, seenEditionIds: allBdIds });
  assert.ok(isGameLoreEditionId(afterBd.editionId), `expected lore edition after seeing breakdown, got ${afterBd.editionId}`);
});

test('curation keeps Vietnamese and international songs across all 8 desks without misfits', () => {
  const all = Object.values(musicBank).flat();
  assert.ok(all.length >= 50);
  assert.deepEqual(new Set(all.map(t => t.musicMarket)), new Set(['VN', 'INTL']));
  for (const banned of [
    'Hãy Trao Cho Anh', 'Phút Giây Tỏa Sáng', 'Sống Đơn Giản Thôi', 'Cho Bạn Cho Tôi',
    'Nối Vòng Tay Lớn', 'Niềm Tin Chiến Thắng', 'Việt Nam Vô Địch', 'Một Con Vịt',
    'Seven Nation Army', 'The Distance', 'Tubthumping', 'The Chain', 'Too Fast for Love',
    'Speed of Sound', 'The Gambler', 'Less Than Zero', 'A Little Less Conversation', 'Bigcityboi',
  ]) {
    assert.ok(!all.some(t => t.musicTitle === banned), `banned track present: ${banned}`);
  }
  assert.ok(!musicBank.tie.some(t => t.musicTitle === 'The Winner Takes It All'));
  assert.ok(!musicBank.blowout.some(t => t.musicTitle === 'Đi Về Nhà'));
  assert.ok(musicBank.coopLost.some(t => t.musicTitle === 'Đi Về Nhà'));
  assert.ok(musicBank.crowded.some(t => t.musicMarket === 'VN'));
  assert.deepEqual(getSoundtrackVi(editorialFacts({ durationMinutes: 150, roster: [{ name: 'An', won: false }] }), 'marathon'), []);
});

test('Shuffle visits every article/music pairing before repeating, rotating format and issue without losing the headline', () => {
  // 3-player close session has only core close pool (14 editions), isolating core pairing coverage.
  const session = { ...editionSession, gameThumbnail: '/cover.jpg', players: [
    ...editionSession.players, { playerId: 'c', playerName: 'Heo', score: 5, isWinner: false },
  ] };
  const articleCount = editions.close.length;
  const trackCount = candidateTracks(session, 'close').length;
  const seen = new Set<string>();
  let last = buildSessionShareCardData(session, { shuffleSeed: -1, customHeadline: 'Hằng holds page one' });
  for (let shuffleSeed = 0; shuffleSeed < articleCount * trackCount; shuffleSeed++) {
    const card = buildSessionShareCardData(session, { shuffleSeed, customHeadline: 'Hằng holds page one' });
    assert.equal(card.headline, 'Hằng holds page one');
    assert.notEqual(card.dispatch, last.dispatch);
    assert.notEqual(card.musicTitle, last.musicTitle);
    assert.notEqual(card.format, last.format);
    assert.notEqual(card.issueLabel, last.issueLabel);
    assert.equal(card.playNumber, last.playNumber, 'a new issue is not a new play');
    const key = JSON.stringify([card.editionId, card.musicTitle]);
    assert.ok(!seen.has(key), `early repeat on shuffle ${shuffleSeed}`);
    seen.add(key);
    last = card;
  }
});

test('every article/song pairing eventually prints in each available format', () => {
  const base = { ...editionSession, players: [...editionSession.players, { playerId: 'c', playerName: 'Heo', score: 5, isWinner: false }] };
  for (const gameThumbnail of ['/cover.jpg', '']) {
    const session = { ...base, gameThumbnail };
    const seen = new Set<string>();
    const runs = 2 * editions.close.length * candidateTracks(session, 'close').length;
    for (let shuffleSeed = 0; shuffleSeed < runs; shuffleSeed++) {
      const { editionId, musicTitle, format } = buildSessionShareCardData(session, { shuffleSeed });
      seen.add(JSON.stringify([editionId, musicTitle, format]));
    }
    assert.equal(seen.size, runs);
  }
});

test('context pools match negativeLast, streak, record, marathon, blitz, and duel accurately', () => {
  assert.deepEqual(resolveActiveContextPools(editorialFacts({
    durationMinutes: 137, winnerGameStreak: 2, isNewRecord: true,
    roster: [{ name: 'Hằng', score: 32, won: true }, { name: 'Chị Quyên', score: -23, won: false }],
  })), ['negativeLast', 'streak', 'record', 'marathon', 'duel']);
  // Negative scores do not trigger negativeLast when lowestScoreWins is active
  assert.deepEqual(resolveActiveContextPools(editorialFacts({
    lowest: true, durationMinutes: 15,
    roster: [{ name: 'Hằng', score: -5, won: true }, { name: 'Huy', score: -1, won: false }, { name: 'Heo', score: 4, won: false }],
  })), ['blitz']);
  assert.deepEqual(resolveActiveContextPools(editorialFacts({ mode: 'win_only' })), ['duel']);
  assert.deepEqual(resolveActiveContextPools(editorialFacts({ mode: 'coop', durationMinutes: 180, winnerGameStreak: 4, isNewRecord: true })), []);
});

test('anti-repeat history avoids previously seen editions and tracks until pool exhaustion, then wraps cleanly', () => {
  const session = arkShortNames;
  const firstRun = Array.from({ length: 12 }, (_, shuffleSeed) => buildSessionShareCardData(session, { shuffleSeed }));
  const seenEditionIds = firstRun.map(c => c.editionId!).filter(Boolean);
  const seenMusicKeys = [firstRun[0].musicKey!];
  const next = buildSessionShareCardData(session, { shuffleSeed: 0, seenEditionIds, seenMusicKeys });
  assert.ok(next.editionId && !seenEditionIds.includes(next.editionId));
  assert.ok(next.musicKey && !seenMusicKeys.includes(next.musicKey));

  // Exhaust entire edition & music pool -> still deterministically produces a valid card
  const allEdIds = [
    ...Object.values(editions).flat(),
    ...Object.values(contextEditions).flat(),
    ...gameLoreProfiles.flatMap(p => p.editions),
    ...breakdownEditions,
  ].map(x => x.id);
  const allMusicKeys = musicBank.blowout.map(musicTrackKey);
  const wrapped = buildSessionShareCardData(session, { shuffleSeed: 0, seenEditionIds: allEdIds, seenMusicKeys: allMusicKeys });
  assert.equal(wrapped.resultStatus, 'resolved');
  assert.ok(wrapped.headline && wrapped.musicTitle);

  assert.deepEqual(pushRecent(['b', 'c', 'a'], 'a', 3), ['a', 'b', 'c']);
  assert.deepEqual(pushRecent(['b', 'c', 'd'], 'e', 3), ['e', 'b', 'c']);
});

test('customDispatch overrides dispatch safely, preserves other editorial fields, and ignores whitespace', () => {
  const baseline = buildSessionShareCardData(arkShortNames, { shuffleSeed: 1 });
  const blank = buildSessionShareCardData(arkShortNames, { shuffleSeed: 1, customDispatch: '   \n\t  ' });
  assert.deepEqual(blank, baseline);

  const longNote = '  Custom   banter\nwith   ' + 'A'.repeat(300);
  const edited = buildSessionShareCardData(arkShortNames, { shuffleSeed: 1, customDispatch: longNote });
  assert.equal(edited.headline, baseline.headline);
  assert.equal(edited.subhead, baseline.subhead);
  assert.equal(edited.footer, baseline.footer);
  assert.equal(edited.musicTitle, baseline.musicTitle);
  assert.equal(Array.from(edited.dispatch).length, MAX_CUSTOM_DISPATCH);
  assert.ok(edited.dispatch.startsWith('Custom banter with '));
  assert.equal(edited.customDispatch, edited.dispatch);
});

test('format overrides never turn a pending score sheet into an edition', async () => {
  const session = { ...editionSession, players: editionSession.players.map((p) => ({ ...p, score: undefined, isWinner: false })) };
  assert.equal(isSessionShareable(session), false);
  for (const format of formats) {
    const card = buildSessionShareCardData(session, { format, shuffleSeed: 7 });
    assert.equal(card.resultStatus, 'pending');
    assert.equal(card.musicTitle, '');
    assert.equal(card.musicQuote, undefined);
    await assert.rejects(renderSessionShareCard(card), /no completed result/i);
  }
});

test('incomplete points, missing win-only winners and unknown co-op outcomes are not publishable', () => {
  const partial = { ...editionSession, winnerIds: ['a'], players: [editionSession.players[0],
    { ...editionSession.players[1], score: undefined }] };
  const pending = [partial, { ...partial, players: [{ ...partial.players[1], score: NaN }] },
    { ...editionSession, scoringMode: 'win_only' as const, winnerIds: [] },
    { ...editionSession, scoringMode: 'coop' as const, players: [editionSession.players[1]] }];
  for (const session of pending) {
    assert.equal(isSessionShareable(session), false);
    const card = buildSessionShareCardData(session, { customHeadline: '  Waiting for Lộc  ' });
    assert.equal(card.resultStatus, 'pending');
    assert.equal(card.headline, 'Waiting for Lộc');
    assert.equal(card.calloutBadge, 'RESULT PENDING');
    assert.equal(card.isNewRecord, false);
    assert.equal(card.winnerGameStreak, undefined);
    assert.ok(!card.leaderboard?.some((p) => p.isWinner || p.microTag));
    assert.ok(!card.winners?.length);
    assert.equal(card.coopOutcome, undefined);
  }
});

test('legacy winnerId and canonical tied winnerIds take precedence over score inference', () => {
  const players = editionSession.players.map((p) => ({ ...p, score: 10, isWinner: false }));
  const legacy = buildSessionShareCardData({ ...editionSession, winnerId: 'b', players });
  assert.deepEqual(legacy.leaderboard?.filter((p) => p.isWinner).map((p) => p.playerId), ['b']);
  const tie = buildSessionShareCardData({ ...editionSession, winnerId: 'a', winnerIds: ['a', 'b'], players });
  assert.deepEqual(tie.leaderboard?.map((p) => [p.playerId, p.rank, p.isWinner]), [['a', 1, true], ['b', 1, true]]);
  assert.ok(editions.tie.some((e) => renderExpected(e.headline, { ...editionSession, players, winnerIds: ['a','b'] }) === tie.headline));
});

test('all roster sizes from two to eight survive in each scoring mode', () => {
  for (let size = 2; size <= 8; size++) {
    const players = Array.from({ length: size }, (_, i) => ({ playerId: `p${i}`, playerName: `Player ${i}`, score: i, isWinner: false }));
    const ids = players.map((p) => p.playerId);
    const session = { ...editionSession, players };
    const points = buildSessionShareCardData(session);
    assert.deepEqual(points.leaderboard?.map((p) => p.playerId), [...ids].reverse());
    assert.equal(points.leaderboard?.[0].isWinner, true);
    assert.equal(points.overflowPlayerCount, undefined);

    const winOnly = buildSessionShareCardData({ ...session, scoringMode: 'win_only', winnerIds: ids.slice(-2),
      players: players.map((p) => ({ ...p, isWinner: true, score: undefined })) });
    assert.deepEqual(winOnly.winners?.map((p) => p.playerId), ids.slice(-2));
    assert.deepEqual(winOnly.otherPlayers?.map((p) => p.playerId), ids.slice(0, -2));
    assert.equal(winOnly.leaderboard, undefined);

    const coop = buildSessionShareCardData({ ...session, scoringMode: 'coop', coopOutcome: 'lost', teamScore: 0,
      players: players.map((p) => ({ ...p, isWinner: true })) });
    assert.equal(coop.coopOutcome, 'lost');
    assert.equal(coop.teamScoreFormatted, '0');
    assert.deepEqual(coop.teamPlayers?.map((p) => p.playerId), ids);
  }
});

test('overflow counts include every omitted player, even when all win-only players won', () => {
  const players = Array.from({ length: 10 }, (_, i) => ({ playerId: `p${i}`, playerName: `Player ${i}`, isWinner: true }));
  const winOnly = buildSessionShareCardData({ ...editionSession, players, scoringMode: 'win_only' });
  assert.equal(winOnly.winners?.length, 7);
  assert.equal(winOnly.otherPlayers?.length, 0);
  assert.equal(winOnly.overflowOtherCount, 3);
  assert.equal(winOnly.calloutBadge, '10 WINNERS');
  const coop = buildSessionShareCardData({ ...editionSession, players, scoringMode: 'coop', coopOutcome: 'won' });
  assert.equal(coop.teamPlayers?.length, 7);
  assert.equal(coop.overflowTeamCount, 3);
});

test('buildSessionShareCardData: strips raw ISO timestamps from barcode, colophon, and filenameDate', () => {
  const session: PlaySession = {
    id: 's-iso-1',
    gameId: 'g-wingspan',
    gameName: 'Wingspan',
    gameThumbnail: '',
    datePlayed: '2026-11-24T13:07:47.708Z',
    createdAt: '2026-11-24T13:07:47.708Z',
    firstPlayerMethod: 'manual',
    location: 'Quán Cà Phê Đá',
    players: [
      { playerId: 'p-1', playerName: 'Hằng', score: 94, isWinner: true },
      { playerId: 'p-2', playerName: 'Lộc', score: 88, isWinner: false },
    ],
  };

  const data = buildSessionShareCardData(session, { allSessions: [session] });
  assert.equal(data.filenameDate, '2026-11-24');
  assert.equal(data.ticketBarcode, 'HEO-1-20261124');
  assert.ok(!data.ticketBarcode.includes('T'));
  assert.ok(!data.colophonText.includes('T13:07'));
  assert.ok(data.colophonText.includes('PLAY #1'));
  assert.equal(data.locationName, 'Quán Cà Phê Đá');
});

test('Brass Birmingham 4-player (146, 142, 133, 86 at Play #24) triggers recordLow & cellarGap in first 3 shuffles', () => {
  const brassGame = {
    id: 'g-brass',
    bggId: '224517',
    name: 'Brass: Birmingham',
    status: 'own',
  } as unknown as BoardGame;

  const priorSessions: PlaySession[] = Array.from({ length: 23 }, (_, i) => ({
    id: `s-brass-${i + 1}`,
    gameId: 'g-brass',
    gameName: 'Brass: Birmingham',
    gameThumbnail: '',
    status: 'completed',
    datePlayed: `2026-01-${String(i + 1).padStart(2, '0')}`,
    createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 155, isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', score: 138, isWinner: false },
      { playerId: 'heo', playerName: 'Heo', score: 120, isWinner: false },
      { playerId: 'loc', playerName: 'Lộc', score: i === 5 ? 95 : 102 + (i % 10), isWinner: false },
    ],
  }));

  const play24: PlaySession = {
    id: 's-brass-24',
    gameId: 'g-brass',
    gameName: 'Brass: Birmingham',
    gameThumbnail: '',
    status: 'completed',
    datePlayed: '2026-02-01',
    createdAt: '2026-02-01T14:00:00Z',
    firstPlayerMethod: 'manual',
    winnerIds: ['hang'],
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 146, isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', score: 142, isWinner: false },
      { playerId: 'heo', playerName: 'Heo', score: 133, isWinner: false },
      { playerId: 'loc', playerName: 'Lộc', score: 86, isWinner: false },
    ],
  };

  const allSessions = [...priorSessions, play24];
  const cards = [0, 1, 2, 3].map((shuffleSeed) =>
    buildSessionShareCardData(play24, { game: brassGame, allSessions, shuffleSeed }),
  );

  assert.equal(cards[0].playNumber, 24);
  assert.equal(cards[0].isNewRecordLow, true);
  assert.equal(cards[0].hasCellarGap, true);
  assert.ok(cards[0].editionId?.startsWith('rec-low-') && !cards[0].editionId.includes('worst'), `seed 0 expected rec-low-* (high), got ${cards[0].editionId}`);
  assert.ok(cards[1].editionId?.startsWith('cellar-') && !cards[1].editionId.startsWith('cellar-low-'), `seed 1 expected cellar-* (high), got ${cards[1].editionId}`);
  assert.ok(cards[2].editionId?.startsWith('lore-brass-birmingham-'), `seed 2 expected brass lore, got ${cards[2].editionId}`);
  assert.ok(cards[3].editionId?.startsWith('rec-low-') && cards[3].editionId !== cards[0].editionId, `seed 3 expected distinct rec-low-*, got ${cards[3].editionId}`);

  const s0Copy = [cards[0].headline, cards[0].subhead, cards[0].dispatch, cards[0].footer].join(' ');
  const s1Copy = [cards[1].headline, cards[1].subhead, cards[1].dispatch, cards[1].footer].join(' ');
  assert.ok(s0Copy.includes('Lộc') && s0Copy.includes('86'), 'recordLow card must call out Lộc and 86');
  assert.ok(s1Copy.includes('Lộc') && s1Copy.includes('86') && s1Copy.includes('47'), 'cellarGap card must call out Lộc, 86, and 47-pt cellar gap');

  // 24 shuffles never leak unresolved tokens
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const card = buildSessionShareCardData(play24, { game: brassGame, allSessions, shuffleSeed });
    for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.doesNotMatch(card[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
    }
  }

  // With a dominant breakdown signal: seed 0 = bd-*, seed 1 = rec-low-*, seed 2 = cellar-*
  const play24WithBd: PlaySession = {
    ...play24,
    id: 's-brass-24-bd',
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 146, isWinner: true, scoreBreakdown: { canal_links: 24, canal_industries: 28, rail_links: 34, rail_industries: 60 } },
      { playerId: 'huy', playerName: 'Anh Huy', score: 142, isWinner: false, scoreBreakdown: { canal_links: 36, canal_industries: 34, rail_links: 42, rail_industries: 30 } },
      { playerId: 'heo', playerName: 'Heo', score: 133, isWinner: false, scoreBreakdown: { canal_links: 33, canal_industries: 35, rail_links: 35, rail_industries: 30 } },
      { playerId: 'loc', playerName: 'Lộc', score: 86, isWinner: false, scoreBreakdown: { canal_links: 20, canal_industries: 22, rail_links: 22, rail_industries: 22 } },
    ],
  };
  const bdCards = [0, 1, 2].map((shuffleSeed) =>
    buildSessionShareCardData(play24WithBd, { game: brassGame, allSessions: [...priorSessions, play24WithBd], shuffleSeed }),
  );
  assert.ok(isBreakdownEditionId(bdCards[0].editionId), `with breakdown: seed 0 expected bd-*, got ${bdCards[0].editionId}`);
  assert.ok(bdCards[1].editionId?.startsWith('rec-low-'), `with breakdown: seed 1 expected rec-low-*, got ${bdCards[1].editionId}`);
  assert.ok(bdCards[2].editionId?.startsWith('cellar-'), `with breakdown: seed 2 expected cellar-*, got ${bdCards[2].editionId}`);

  // Anti-repeat: seenEditionIds pushes each bucket smoothly to its next unseen edition
  const seen = [cards[0].editionId!, cards[1].editionId!, cards[2].editionId!];
  const nextOpening = [0, 1, 2].map((shuffleSeed) =>
    buildSessionShareCardData(play24, { game: brassGame, allSessions, shuffleSeed, seenEditionIds: seen }),
  );
  assert.ok(nextOpening[0].editionId?.startsWith('rec-low-') && !seen.includes(nextOpening[0].editionId));
  assert.ok(nextOpening[1].editionId?.startsWith('cellar-') && !seen.includes(nextOpening[1].editionId));
  assert.ok(nextOpening[2].editionId?.startsWith('lore-brass-birmingham-') && !seen.includes(nextOpening[2].editionId));
});

test('recordLow and cellarGap honor minimum history, lowestScoreWins, ties, win_only, coop, and draft/pending filters', () => {
  const brassGame = { id: 'g-brass', bggId: '224517', name: 'Brass: Birmingham', status: 'own' } as unknown as BoardGame;
  const makePrior = (id: string, scores: number[], overrides: Partial<PlaySession> = {}): PlaySession => ({
    id,
    gameId: 'g-brass',
    gameName: 'Brass: Birmingham',
    gameThumbnail: '',
    status: 'completed',
    datePlayed: '2026-01-10',
    createdAt: `2026-01-10T${id.slice(-2).padStart(2, '0')}:00:00Z`,
    firstPlayerMethod: 'manual',
    players: scores.map((score, idx) => ({
      playerId: `p${idx}`,
      playerName: `P${idx}`,
      score,
      isWinner: idx === 0,
    })),
    ...overrides,
  });

  const currentBrass: PlaySession = {
    id: 's-cur',
    gameId: 'g-brass',
    gameName: 'Brass: Birmingham',
    gameThumbnail: '',
    status: 'completed',
    datePlayed: '2026-02-01',
    createdAt: '2026-02-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 146, isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', score: 142, isWinner: false },
      { playerId: 'p2', playerName: 'Heo', score: 133, isWinner: false },
      { playerId: 'p3', playerName: 'Lộc', score: 86, isWinner: false },
    ],
  };

  // 1. Only 4 valid prior games + draft/in_progress/pending/1-player malformed sessions -> isNewRecordLow MUST stay false,
  //    invalid sessions must not corrupt previousWorst; meanwhile cellarGap still fires at seed 1!
  const sparseHistory: PlaySession[] = [
    makePrior('01', [140, 120, 100]),
    makePrior('02', [145, 125, 105]),
    makePrior('03', [138, 122, 95]),
    makePrior('04', [150, 130, 110]),
    makePrior('05', [140, 120, 30], { status: 'draft' }),
    makePrior('06', [140, 120, 20], { status: 'in_progress' }),
    makePrior('07', [140, 120, 10], { status: 'pending' as PlaySession['status'] }),
    { ...makePrior('08', [140, 120, 5]), players: [{ playerId: 'p0', playerName: 'P0', score: 140, isWinner: true }, { playerId: 'p1', playerName: 'P1', score: undefined, isWinner: false }] },
    makePrior('09', [10]), // 1-player malformed points sheet
  ];
  const sparseCard0 = buildSessionShareCardData(currentBrass, { game: brassGame, allSessions: [...sparseHistory, currentBrass], shuffleSeed: 0 });
  const sparseCard1 = buildSessionShareCardData(currentBrass, { game: brassGame, allSessions: [...sparseHistory, currentBrass], shuffleSeed: 1 });
  assert.equal(sparseCard0.isNewRecordLow, false);
  assert.equal(sparseCard0.hasCellarGap, true);
  assert.ok(sparseCard0.editionId?.startsWith('lore-brass-birmingham-'), `cellarGap-only should open on lore, got ${sparseCard0.editionId}`);
  assert.ok(sparseCard1.editionId?.startsWith('cellar-'), `cellarGap-only should place cellar-* at seed 1, got ${sparseCard1.editionId}`);

  // Once a 5th valid prior game arrives (even with previousWorst = 95 still untouched by draft/pending/malformed sessions), recordLow activates!
  const fiveValid = [...sparseHistory, makePrior('10', [141, 130, 99])];
  const activeCard = buildSessionShareCardData(currentBrass, { game: brassGame, allSessions: [...fiveValid, currentBrass], shuffleSeed: 0 });
  assert.equal(activeCard.isNewRecordLow, true);
  assert.equal(analyzeBottomTable({
    desk: 'standard', mode: 'points', gameTitle: 'Brass', lowest: false,
    isNewRecordLow: true, previousWorstScore: 95,
    roster: currentBrass.players.map(p => ({ name: p.playerName, score: p.score, won: !!p.isWinner })),
  }).recordLowGap, 9);

  // 2. Tying previousWorst (86) or scoring higher than previousWorst (90) does NOT trigger recordLow
  const tiedPrevWorst = buildSessionShareCardData(
    { ...currentBrass, players: currentBrass.players.map(p => p.playerId === 'p3' ? { ...p, score: 95 } : p) },
    { game: brassGame, allSessions: fiveValid },
  );
  assert.equal(tiedPrevWorst.isNewRecordLow, false);

  // 3. Balanced / close / linear / 2-player tables do NOT trigger cellarGap
  for (const scores of [
    [146, 142, 136, 130],
    [146, 145, 144, 128],
    [100, 80, 60],
    [146, 86],
  ]) {
    const balanced: PlaySession = {
      ...currentBrass,
      id: `bal-${scores.join('-')}`,
      players: scores.map((score, i) => ({ playerId: `p${i}`, playerName: `P${i}`, score, isWinner: i === 0 })),
    };
    assert.equal(buildSessionShareCardData(balanced, { game: brassGame }).hasCellarGap, false, `scores ${scores.join(',')} should not trigger cellarGap`);
  }

  // 4. Tied last place disables BOTH recordLow and cellarGap cleanly
  const tiedLast: PlaySession = {
    ...currentBrass,
    id: 's-tied-last',
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 146, isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', score: 142, isWinner: false },
      { playerId: 'p2', playerName: 'Heo', score: 86, isWinner: false },
      { playerId: 'p3', playerName: 'Lộc', score: 86, isWinner: false },
    ],
  };
  const tiedLastCard = buildSessionShareCardData(tiedLast, { game: brassGame, allSessions: [...fiveValid, tiedLast] });
  assert.equal(tiedLastCard.isNewRecordLow, false);
  assert.equal(tiedLastCard.hasCellarGap, false);

  // 5. lowestScoreWins (Durian 4p: 2, 4, 6, 19 at Play #6, prior worst 15) -> uses low-scoring variants only
  const durianGame = { id: 'g-durian', bggId: '307963', name: 'Durian', status: 'own' } as unknown as BoardGame;
  const durianPrior: PlaySession[] = Array.from({ length: 5 }, (_, i) => ({
    id: `s-dur-${i + 1}`,
    gameId: 'g-durian',
    gameName: 'Durian',
    gameThumbnail: '',
    status: 'completed',
    lowestScoreWins: true,
    datePlayed: `2026-01-${String(i + 1).padStart(2, '0')}`,
    createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 2, isWinner: true },
      { playerId: 'p1', playerName: 'Huy', score: 6, isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', score: i === 2 ? 15 : 10 + i, isWinner: false },
    ],
  }));
  const durianPlay6: PlaySession = {
    id: 's-dur-6',
    gameId: 'g-durian',
    gameName: 'Durian',
    gameThumbnail: '',
    status: 'completed',
    lowestScoreWins: true,
    datePlayed: '2026-02-01',
    createdAt: '2026-02-01T12:00:00Z',
    firstPlayerMethod: 'manual',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 2, isWinner: true },
      { playerId: 'p1', playerName: 'Huy', score: 4, isWinner: false },
      { playerId: 'p2', playerName: 'Heo', score: 6, isWinner: false },
      { playerId: 'p3', playerName: 'Lộc', score: 19, isWinner: false },
    ],
  };
  const durianCard0 = buildSessionShareCardData(durianPlay6, { game: durianGame, allSessions: [...durianPrior, durianPlay6], shuffleSeed: 0 });
  const durianCard1 = buildSessionShareCardData(durianPlay6, { game: durianGame, allSessions: [...durianPrior, durianPlay6], shuffleSeed: 1 });
  assert.equal(durianCard0.isNewRecordLow, true);
  assert.equal(durianCard0.hasCellarGap, true);
  assert.ok(durianCard0.editionId?.startsWith('rec-low-worst-'), `lowestScoreWins expected rec-low-worst-*, got ${durianCard0.editionId}`);
  assert.ok(durianCard1.editionId?.startsWith('cellar-low-'), `lowestScoreWins expected cellar-low-*, got ${durianCard1.editionId}`);
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const c = buildSessionShareCardData(durianPlay6, { game: durianGame, allSessions: [...durianPrior, durianPlay6], shuffleSeed });
    for (const field of ['headline', 'subhead', 'dispatch', 'footer'] as const) {
      assert.doesNotMatch(c[field], /\{[^{}]*\}|\bundefined\b|\bNaN\b|\bInfinity\b|\bunknown\b|\bn\/a\b/);
    }
  }

  // 6. win_only and coop ignore recordLow and cellarGap completely even with >= 5 prior games
  const winOnlyCard = buildSessionShareCardData(
    { ...currentBrass, id: 's-wo', scoringMode: 'win_only' },
    { game: brassGame, allSessions: fiveValid },
  );
  const coopWonCard = buildSessionShareCardData(
    { ...currentBrass, id: 's-cw', scoringMode: 'coop', coopOutcome: 'won' },
    { game: brassGame, allSessions: fiveValid },
  );
  const coopLostCard = buildSessionShareCardData(
    { ...currentBrass, id: 's-cl', scoringMode: 'coop', coopOutcome: 'lost', winnerIds: [] },
    { game: brassGame, allSessions: fiveValid },
  );
  for (const card of [winOnlyCard, coopWonCard, coopLostCard]) {
    assert.equal(card.isNewRecordLow, false);
    assert.equal(card.hasCellarGap, false);
  }
});

test('Shuffle avoids repeating songs and lyrics across 9-10 turns and locks bottom-table tracks to bottom-table articles', () => {
  const bottomKeys = new Set(bottomTableMusic.map(musicTrackKey));

  // 1. Ordinary 3-player standard game: 8 consecutive Shuffles produce 8 distinct songs and distinct non-empty quotes
  const stdSession: PlaySession = {
    id: 's-std-music', gameId: 'g-std-music', gameName: 'Standard Test Game', gameThumbnail: '',
    status: 'completed', datePlayed: '2026-12-01', createdAt: '2026-12-01T12:00:00Z', firstPlayerMethod: 'manual',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 100, isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', score: 94, isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', score: 89, isWinner: false },
    ],
  };
  const stdCards = Array.from({ length: 8 }, (_, shuffleSeed) => buildSessionShareCardData(stdSession, { shuffleSeed }));
  assert.equal(new Set(stdCards.map(c => c.musicKey)).size, 8, 'standard 8-shuffle streak must have 8 distinct tracks');
  const stdQuotes = stdCards.map(c => c.musicQuote).filter((q): q is string => Boolean(q));
  assert.equal(new Set(stdQuotes).size, stdQuotes.length, 'standard 8-shuffle streak must not repeat quotes');

  // 2. Brass: Birmingham 4-player (146, 142, 133, 86 at Play #24): 10 consecutive Shuffles have 10 distinct tracks + strict bottom lock
  const brassGame = { id: 'g-brass', bggId: '224517', name: 'Brass: Birmingham', status: 'own' } as unknown as BoardGame;
  const brassPrior: PlaySession[] = Array.from({ length: 23 }, (_, i) => ({
    id: `s-bm-${i + 1}`, gameId: 'g-brass', gameName: 'Brass: Birmingham', gameThumbnail: '', status: 'completed',
    datePlayed: `2026-01-${String(i + 1).padStart(2, '0')}`, createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    firstPlayerMethod: 'manual',
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 155, isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', score: 138, isWinner: false },
      { playerId: 'heo', playerName: 'Heo', score: 120, isWinner: false },
      { playerId: 'loc', playerName: 'Lộc', score: i === 5 ? 95 : 102 + (i % 10), isWinner: false },
    ],
  }));
  const brass24: PlaySession = {
    id: 's-bm-24', gameId: 'g-brass', gameName: 'Brass: Birmingham', gameThumbnail: '', status: 'completed',
    datePlayed: '2026-02-01', createdAt: '2026-02-01T14:00:00Z', firstPlayerMethod: 'manual', winnerIds: ['hang'],
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 146, isWinner: true },
      { playerId: 'huy', playerName: 'Anh Huy', score: 142, isWinner: false },
      { playerId: 'heo', playerName: 'Heo', score: 133, isWinner: false },
      { playerId: 'loc', playerName: 'Lộc', score: 86, isWinner: false },
    ],
  };
  const brassCards = Array.from({ length: 10 }, (_, shuffleSeed) =>
    buildSessionShareCardData(brass24, { game: brassGame, allSessions: [...brassPrior, brass24], shuffleSeed }),
  );
  assert.equal(new Set(brassCards.map(c => c.musicKey)).size, 10, 'Brass 10-shuffle streak must produce 10 unique tracks');
  const brassQuotes = brassCards.map(c => c.musicQuote).filter((q): q is string => Boolean(q));
  assert.equal(new Set(brassQuotes).size, brassQuotes.length, 'Brass 10-shuffle streak must not repeat quotes');

  const bottomPrefixes = ['rec-low-', 'cellar-', 'neg-', 'bd-drag-'];
  const lossKeys = new Set(getAllCuratedMusic().filter(m => m.mood === 'loss').map(musicTrackKey));
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const c = buildSessionShareCardData(brass24, { game: brassGame, allSessions: [...brassPrior, brass24], shuffleSeed });
    if (bottomPrefixes.some(p => c.editionId?.startsWith(p))) {
      assert.ok(lossKeys.has(c.musicKey!), `bottom edition ${c.editionId} must strictly use mood=loss music, got ${c.musicKey}`);
    }
  }
  assert.equal(brassCards[0].musicTitle, 'Bad Day');
  assert.equal(brassCards[0].musicQuote, 'You stand in the line just to hit a new low');

  // 3. Ark Nova breakdownDrag & negativeLast lock onto mood=loss music, while breakdownCarry uses winning Ark Nova/blowout music
  const arkDragSession: PlaySession = {
    ...arkShortNames,
    id: 's-ark-drag-lock',
    players: [
      { playerId: 'hang', playerName: 'Hằng', score: 34, isWinner: true, scoreBreakdown: { appeal: 88, conservation: 14, final_scoring: 14, penalties: 0 } },
      { playerId: 'huy', playerName: 'Anh Huy', score: 4, isWinner: false, scoreBreakdown: { appeal: 80, conservation: 6, final_scoring: 10, penalties: 0 } },
      { playerId: 'quyen', playerName: 'Chị Quyên', score: -12, isWinner: false, scoreBreakdown: { appeal: 72, conservation: 4, final_scoring: 4, penalties: 12 } },
    ],
  };
  const arkCarryKeys = new Set([
    ...musicBank.blowout,
    ...(GAME_MUSIC_OVERRIDES['ark-nova'] ?? []),
    ...THEME_MUSIC_POOLS.nature_build.filter(m => m.mood === 'win'),
  ].map(musicTrackKey));
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const c = buildSessionShareCardData(arkDragSession, { game: { id: 'ark-nova', bggId: '342942', name: 'Ark Nova' } as BoardGame, shuffleSeed });
    if (bottomPrefixes.some(p => c.editionId?.startsWith(p))) {
      assert.ok(lossKeys.has(c.musicKey!), `Ark ${c.editionId} must use mood=loss music, got ${c.musicKey}`);
    } else if (c.editionId?.startsWith('bd-carry-')) {
      assert.ok(arkCarryKeys.has(c.musicKey!), `Ark carry ${c.editionId} must use Ark win/blowout music, got ${c.musicKey}`);
    }
  }
  void bottomKeys;

  // 4. Canvas 1080x1350 bounds safety with longest bottom-table musicQuote across all 4 formats
  const longestQuote = bottomTableMusic
    .map(m => m.musicQuote || '')
    .sort((a, b) => Array.from(b).length - Array.from(a).length)[0];
  assert.ok(longestQuote.length > 30);
  const cover = { naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement;
  for (const format of formats) {
    const boundsViolations: string[] = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) boundsViolations.push(`${kind}(${Math.round(x)},${Math.round(y)})`);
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
      fillRect() {}, ellipse() {}, drawImage() {},
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * .48, actualBoundingBoxAscent: size * .72, actualBoundingBoxDescent: size * .20 };
      },
      fillText(text: string, x: number, baseline: number) {
        const m = this.measureText(text);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        checkRect(`text(${text.slice(0, 12)})`, left, ty + (baseline - m.actualBoundingBoxAscent) * sy, w, (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy);
      },
    };
    const card = { ...brassCards[0], format, musicQuote: longestQuote, musicTitle: 'Cắt Đôi Nỗi Sầu', musicArtist: 'Tăng Duy Tân' };
    if (format === 'broadsheet') drawBroadsheet(surface as unknown as CanvasRenderingContext2D, card, cover, false, H - 82, []);
    else drawFolio(surface as unknown as CanvasRenderingContext2D, card, cover, false, H - 82, []);
    assert.deepEqual(boundsViolations, [], `${format} longest bottom-table quote out of bounds`);
  }
});

test('2-axis soundtrack covers all 49 games cleanly, blocks override leaks, and delivers iconic pairings', () => {
  // 1. 100% coverage of all 49 gameLoreProfiles (either THEME_MUSIC_POOLS or GAME_MUSIC_OVERRIDES)
  const loreSlugs = new Set(gameLoreProfiles.map(p => p.slug));
  assert.equal(loreSlugs.size, 49);
  for (const slug of loreSlugs) {
    const themeCount = GAME_THEME_MAP[slug]?.length ?? 0;
    const overrideCount = GAME_MUSIC_OVERRIDES[slug]?.length ?? 0;
    assert.ok(themeCount + overrideCount >= 1, `missing theme/override mapping for ${slug}`);
  }
  for (const slug of Object.keys(GAME_THEME_MAP)) assert.ok(loreSlugs.has(slug), `stale GAME_THEME_MAP slug: ${slug}`);
  for (const slug of Object.keys(GAME_MUSIC_OVERRIDES)) assert.ok(loreSlugs.has(slug), `stale GAME_MUSIC_OVERRIDES slug: ${slug}`);

  // 2. Zero override leak across non-target games and outcome restrictions
  const baseSession: PlaySession = {
    id: 's-leak-check', gameId: 'g-leak', gameName: 'Test', gameThumbnail: '', status: 'completed',
    datePlayed: '2026-12-01', createdAt: '2026-12-01T12:00:00Z', firstPlayerMethod: 'manual',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 82, isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', score: 75, isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', score: 68, isWinner: false },
    ],
  };

  for (const spec of [
    { bggId: '414317', name: 'Harmonies' },
    { bggId: '342942', name: 'Ark Nova' },
    { bggId: '391163', name: 'Forest Shuffle' },
    { bggId: '265736', name: 'Tiny Towns' },
  ]) {
    const cards24 = Array.from({ length: 24 }, (_, shuffleSeed) =>
      buildSessionShareCardData({ ...baseSession, gameId: spec.bggId, gameName: spec.name },
        { game: { id: spec.bggId, bggId: spec.bggId, name: spec.name } as BoardGame, shuffleSeed }),
    );
    assert.ok(!cards24.some(c => c.musicTitle === 'Nấu Ăn Cho Em'), `${spec.name} must never receive Nấu Ăn Cho Em`);
  }

  for (const spec of [
    { bggId: '393429', name: 'Critter Kitchen' },
    { bggId: '265736', name: 'Tiny Towns' },
  ]) {
    const cards24 = Array.from({ length: 24 }, (_, shuffleSeed) =>
      buildSessionShareCardData({ ...baseSession, gameId: spec.bggId, gameName: spec.name },
        { game: { id: spec.bggId, bggId: spec.bggId, name: spec.name } as BoardGame, shuffleSeed }),
    );
    assert.ok(!cards24.some(c => c.musicTitle === 'What a Wonderful World'), `${spec.name} must never leak nature forest song`);
  }
  const critterFirst = buildSessionShareCardData(
    { ...baseSession, gameId: '393429', gameName: 'Critter Kitchen' },
    { game: { id: '393429', bggId: '393429', name: 'Critter Kitchen' } as BoardGame, shuffleSeed: 0 },
  );
  assert.equal(critterFirst.musicTitle, 'Nấu Ăn Cho Em');

  // Frozen overrides stay isolated to Everdell Silverfrost
  const everdellCards = Array.from({ length: 24 }, (_, shuffleSeed) =>
    buildSessionShareCardData({ ...baseSession, gameId: '199792', gameName: 'Everdell' },
      { game: { id: '199792', bggId: '199792', name: 'Everdell' } as BoardGame, shuffleSeed }),
  );
  assert.ok(!everdellCards.some(c => c.musicTitle === 'Let It Go' || c.musicTitle === 'Mình Cùng Nhau Đóng Băng'));
  const silverCards = Array.from({ length: 6 }, (_, shuffleSeed) =>
    buildSessionShareCardData({ ...baseSession, gameId: '436821', gameName: 'Everdell Silverfrost' },
      { game: { id: '436821', bggId: '436821', name: 'Everdell Silverfrost' } as BoardGame, shuffleSeed }),
  );
  assert.ok(silverCards.some(c => c.musicTitle === 'Let It Go'));
  assert.ok(silverCards.some(c => c.musicTitle === 'Mình Cùng Nhau Đóng Băng'));

  // 3. Mind MGMT: win (Recruiter) gets Đưa Nhau Đi Trốn, Trốn Tìm & Every Breath You Take; tie (Agents) blocks Đưa Nhau Đi Trốn & Every Breath You Take
  const mindGame = { id: '284653', bggId: '284653', name: 'Mind MGMT' } as BoardGame;
  const mindWin: PlaySession = {
    ...baseSession, id: 's-mind-recruiter', gameId: '284653', gameName: 'Mind MGMT', scoringMode: 'win_only', winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', isWinner: false },
      { playerId: 'p3', playerName: 'Heo', isWinner: false },
    ],
  };
  const mindWinCards = Array.from({ length: 6 }, (_, shuffleSeed) => buildSessionShareCardData(mindWin, { game: mindGame, shuffleSeed }));
  assert.equal(new Set(mindWinCards.map(c => c.musicKey)).size, 6, 'Mind MGMT 6 shuffles must have 6 distinct tracks');
  assert.ok(mindWinCards.some(c => c.musicTitle === 'Đưa Nhau Đi Trốn'));
  assert.ok(mindWinCards.some(c => c.musicTitle === 'Trốn Tìm'));

  const mindTie: PlaySession = {
    ...mindWin, id: 's-mind-agents', winnerIds: ['p0', 'p1', 'p2'],
    players: mindWin.players.map((p, i) => ({ ...p, isWinner: i < 3 })),
  };
  const mindTieCards = Array.from({ length: 12 }, (_, shuffleSeed) => buildSessionShareCardData(mindTie, { game: mindGame, shuffleSeed }));
  assert.ok(!mindTieCards.some(c => c.musicTitle === 'Đưa Nhau Đi Trốn' || c.musicTitle === 'Every Breath You Take'));

  // 4. The Old King's Crown gets Viva La Vida L8 without nested double quotes
  const kingCard0 = buildSessionShareCardData(
    { ...baseSession, id: 's-okc', gameId: '357873', gameName: "The Old King's Crown" },
    { game: { id: '357873', bggId: '357873', name: "The Old King's Crown" } as BoardGame, shuffleSeed: 0 },
  );
  assert.equal(kingCard0.musicTitle, 'Viva La Vida');
  assert.equal(kingCard0.musicQuote, 'Now the old king is dead, long live the king');

  // 5. Deep Sea Adventure with cellarGap keeps loss mood & hits Chìm Sâu / My Heart Will Go On
  const dsaGame = { id: '169654', bggId: '169654', name: 'Deep Sea Adventure' } as BoardGame;
  const dsaCellar: PlaySession = {
    ...baseSession, id: 's-dsa-cellar', gameId: '169654', gameName: 'Deep Sea Adventure', winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 28, isWinner: true },
      { playerId: 'p1', playerName: 'Anh Huy', score: 25, isWinner: false },
      { playerId: 'p2', playerName: 'Heo', score: 22, isWinner: false },
      { playerId: 'p3', playerName: 'Lộc', score: 4, isWinner: false },
    ],
  };
  const dsaCards = Array.from({ length: 6 }, (_, shuffleSeed) => buildSessionShareCardData(dsaCellar, { game: dsaGame, shuffleSeed }));
  assert.equal(new Set(dsaCards.map(c => c.musicKey)).size, 6, 'DSA 6 shuffles must have 6 distinct tracks');
  const lossKeySet = new Set(getAllCuratedMusic().filter(m => m.mood === 'loss').map(musicTrackKey));
  for (const c of dsaCards) {
    if (c.editionId?.startsWith('cellar-')) {
      assert.ok(lossKeySet.has(c.musicKey!), `DSA ${c.editionId} must stay mood=loss, got ${c.musicKey}`);
    }
  }
  assert.ok(dsaCards.some(c => c.editionId?.startsWith('cellar-') && (c.musicTitle === 'Chìm Sâu' || c.musicTitle === 'My Heart Will Go On')));

  // 6. Compact desks (tie, lowest, crowded, coopWon) still reach >= 8 unique songs cleanly, and coopLost stays strictly loss-mood
  const compactSessions: PlaySession[] = [
    { ...baseSession, id: 's-compact-tie', winnerIds: ['p0', 'p1'], players: baseSession.players.map((p, i) => ({ ...p, score: i < 2 ? 80 : 60, isWinner: i < 2 })) },
    { ...baseSession, id: 's-compact-low', lowestScoreWins: true, winnerIds: ['p0'], players: [{ playerId: 'p0', playerName: 'A', score: 2, isWinner: true }, { playerId: 'p1', playerName: 'B', score: 8, isWinner: false }] },
    { ...baseSession, id: 's-compact-crowd', winnerIds: ['c0'], players: Array.from({ length: 6 }, (_, i) => ({ playerId: `c${i}`, playerName: `P${i}`, score: 100 - i * 4, isWinner: i === 0 })) },
    { ...baseSession, id: 's-compact-coopw', scoringMode: 'coop', coopOutcome: 'won', winnerIds: ['p0', 'p1', 'p2'] },
    { ...baseSession, id: 's-compact-coopl', scoringMode: 'coop', coopOutcome: 'lost', winnerIds: [] },
  ];
  for (const s of compactSessions) {
    const eight = Array.from({ length: 8 }, (_, shuffleSeed) => buildSessionShareCardData(s, { shuffleSeed }));
    assert.equal(new Set(eight.map(c => c.musicKey)).size, 8, `${s.id} must yield 8 unique tracks`);
    if (s.id === 's-compact-coopl') {
      for (const c of eight) assert.ok(lossKeySet.has(c.musicKey!), `coopLost must stay mood=loss, got ${c.musicKey}`);
    }
  }

  // 7. Close 1-2 pt margin surfaces Một Bước Yêu Vạn Dặm Đau
  const closeSession: PlaySession = {
    ...baseSession, id: 's-close-mby', winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Hằng', score: 91, isWinner: true },
      { playerId: 'p1', playerName: 'Lộc', score: 90, isWinner: false },
      { playerId: 'p2', playerName: 'Heo', score: 86, isWinner: false },
    ],
  };
  const closeCards = Array.from({ length: 9 }, (_, shuffleSeed) => buildSessionShareCardData(closeSession, { shuffleSeed }));
  assert.ok(closeCards.some(c => c.musicTitle === 'Một Bước Yêu Vạn Dặm Đau' && c.musicQuote === 'Chỉ còn vài gang tấc nhưng lại xa xôi'));
});

test('4 distinct share card styles isolate palettes, omit duplicated hero winners, and handle 3-9p, ties, win_only, coop, and img=null cleanly', () => {
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const cover = image(900, 1200);
  const avatar = image(400, 400);

  const createTrackingSurface = () => {
    const boundsViolations: string[] = [];
    const fillRectCalls: Array<{ fillStyle: string; x: number; y: number; w: number; h: number }> = [];
    const textCalls: Array<{ text: string; x: number; y: number; baseline: number; color: string }> = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        boundsViolations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stateStack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      shadowColor: '', shadowBlur: 0,
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stateStack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stateStack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) {
        checkRect('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy);
        fillRectCalls.push({ fillStyle: String(this.fillStyle), x: tx + x * sx, y: ty + y * sy, w: w * sx, h: h * sy });
      },
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        const isMast = this.font.includes('Montserrat');
        const factor = isMast ? 0.85 : 0.48;
        return { width: Array.from(text).length * size * factor, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.20 };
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
        checkRect(`text(${text.slice(0, 16)})`, left, top, w, h);
        textCalls.push({ text, x: left, y: top, baseline, color: String(this.fillStyle) });
      },
    };
    return { surface, boundsViolations, fillRectCalls, textCalls };
  };

  // 1. Distinct background palettes for the 3 new styles + Newspaper baseline (#F1E9D6)
  const threePlayer = buildSessionShareCardData({
    ...arkShortNames,
    id: 'style-3p',
    winnerIds: ['hang'],
    players: [
      { playerId: 'hang', playerName: 'Hằng Nguyễn', score: 212, isWinner: true, rank: 1 },
      { playerId: 'huy', playerName: 'Anh Huy', score: 203, isWinner: false, rank: 2 },
      { playerId: 'loc', playerName: 'Bảo Lộc', score: 185, isWinner: false, rank: 3 },
    ],
  });
  const styleBgExpectations: Array<[ShareCardFormat, string]> = [
    ['cover_extra', '#FAF9F6'],
  ];
  for (const [format, expectedBg] of styleBgExpectations) {
    const { surface, boundsViolations, fillRectCalls, textCalls } = createTrackingSurface();
    const ctx = surface as unknown as CanvasRenderingContext2D;
    const card = { ...threePlayer, format };
    const cameos = getShareCardHonourees(card).map((p) => ({ playerId: p.playerId, monogram: p.monogram, avatarEmoji: p.avatarEmoji, image: avatar }));
    drawFolio(ctx, card, cover, false, H - 82, cameos);
    assert.deepEqual(boundsViolations, [], `${format} 3p bounds violation`);
    assert.ok(
      fillRectCalls.some((r) => r.w === W && r.h === H && r.fillStyle.toUpperCase() === expectedBg),
      `${format} must fill 1080x1350 background with ${expectedBg}`
    );
    // Zero winner duplication: Hero renders exact player name once, never repeated in the scoreboard
    assert.equal(
      textCalls.filter((t) => t.text === 'Hằng Nguyễn').length,
      1,
      `${format} must render hero winner Hằng Nguyễn exactly once (zero scoreboard duplication)`
    );
    assert.ok(textCalls.some((t) => t.text === 'Anh Huy'), `${format} scoreboard must show runner-up Anh Huy`);
    assert.ok(textCalls.some((t) => t.text === 'Bảo Lộc'), `${format} scoreboard must show Bảo Lộc`);
  }

  // 2. Scenario matrix across all 4 styles & img=null: 6p, 9p overflow, 2-way tie, 3-way tie, win_only, coop (won/lost, with/without score)
  const scenarios: PlaySession[] = [
    {
      ...arkShortNames,
      id: 'sc-6p',
      winnerIds: ['p0'],
      players: Array.from({ length: 6 }, (_, i) => ({
        playerId: `p${i}`,
        playerName: `Người Chơi ${i + 1}`,
        score: 120 - i * 7,
        isWinner: i === 0,
      })),
    },
    {
      ...arkShortNames,
      id: 'sc-9p',
      winnerIds: ['p0'],
      players: Array.from({ length: 9 }, (_, i) => ({
        playerId: `p${i}`,
        playerName: `Player Ắ${i + 1}`,
        score: 150 - i * 9,
        isWinner: i === 0,
      })),
    },
    {
      ...arkShortNames,
      id: 'sc-tie2',
      winnerIds: ['p0', 'p1'],
      players: [
        { playerId: 'p0', playerName: 'Hằng', score: 95, isWinner: true },
        { playerId: 'p1', playerName: 'Anh Huy', score: 95, isWinner: true },
        { playerId: 'p2', playerName: 'Lộc', score: 88, isWinner: false },
        { playerId: 'p3', playerName: 'Heo', score: 80, isWinner: false },
      ],
    },
    {
      ...arkShortNames,
      id: 'sc-tie3',
      winnerIds: ['p0', 'p1', 'p2'],
      players: [
        { playerId: 'p0', playerName: 'Hằng', score: 95, isWinner: true },
        { playerId: 'p1', playerName: 'Anh Huy', score: 95, isWinner: true },
        { playerId: 'p2', playerName: 'Lộc', score: 95, isWinner: true },
        { playerId: 'p3', playerName: 'Heo', score: 80, isWinner: false },
      ],
    },
    {
      ...arkShortNames,
      id: 'sc-winonly',
      scoringMode: 'win_only',
      winnerIds: ['p0'],
      players: [
        { playerId: 'p0', playerName: 'Hằng', isWinner: true },
        { playerId: 'p1', playerName: 'Anh Huy', isWinner: false },
        { playerId: 'p2', playerName: 'Lộc', isWinner: false },
      ],
    },
    {
      ...arkShortNames,
      id: 'sc-coop-won',
      scoringMode: 'coop',
      coopOutcome: 'won',
      teamScore: 145,
      players: Array.from({ length: 5 }, (_, i) => ({
        playerId: `p${i}`,
        playerName: `Squad ${i + 1}`,
        isWinner: true,
      })),
    },
    {
      ...arkShortNames,
      id: 'sc-coop-lost',
      scoringMode: 'coop',
      coopOutcome: 'lost',
      winnerIds: [],
      players: Array.from({ length: 3 }, (_, i) => ({
        playerId: `p${i}`,
        playerName: `Hero ${i + 1}`,
        isWinner: false,
      })),
    },
  ];

  for (const session of scenarios) {
    for (const format of formats) {
      for (const plateImg of [cover, null]) {
        const { surface, boundsViolations, textCalls } = createTrackingSurface();
        const ctx = surface as unknown as CanvasRenderingContext2D;
        const card = buildSessionShareCardData(session, { format });
        const cameos = getShareCardHonourees(card).map((p) => ({
          playerId: p.playerId,
          monogram: p.monogram,
          avatarEmoji: p.avatarEmoji,
          image: plateImg ? avatar : null,
        }));
        if (format === 'broadsheet') drawBroadsheet(ctx, card, plateImg, false, H - 82, cameos);
        else drawFolio(ctx, card, plateImg, false, H - 82, cameos);
        assert.deepEqual(boundsViolations, [], `${session.id}/${format}/img=${Boolean(plateImg)} out of bounds`);

        if (format !== 'broadsheet' && session.id === 'sc-tie2') {
          assert.equal(textCalls.filter((t) => t.text === 'Hằng').length, 1, `${format} tie2 must not repeat co-winner Hằng`);
          assert.equal(textCalls.filter((t) => t.text === 'Anh Huy').length, 1, `${format} tie2 must not repeat co-winner Anh Huy`);
        }
        if (format !== 'broadsheet' && session.id === 'sc-tie3') {
          assert.equal(textCalls.filter((t) => t.text === 'Hằng').length, 1, `${format} tie3 lists Hằng once in standings`);
        }
        if (format !== 'broadsheet' && session.id === 'sc-9p') {
          assert.ok(textCalls.some((t) => t.text.toLowerCase().includes('+2 more')), `${format} 9p must show +2 more overflow`);
        }
      }
    }
  }
});

test('2-pass adaptive layout eliminates dead gaps (<= 52px) across 2p-8p and scales Hero/Typography cleanly', () => {
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const cover = image(900, 1200);
  const avatar = image(400, 400);

  const createMockCtx = () => {
    const violations: string[] = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        violations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stateStack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      shadowColor: '', shadowBlur: 0,
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stateStack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stateStack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) { checkRect('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        const isMast = this.font.includes('Montserrat');
        const factor = isMast ? 0.85 : 0.48;
        return { width: Array.from(text).length * size * factor, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.20 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        checkRect('ellipse', tx + (cx - rx) * sx, ty + (cy - ry) * sy, rx * 2 * sx, ry * 2 * sy);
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
        checkRect(`text(${text.slice(0, 14)})`, left, top, w, h);
      },
    };
    return { ctx: surface as unknown as CanvasRenderingContext2D, violations };
  };

  const drawers = [
    { name: 'Magazine', format: 'cover_extra' as ShareCardFormat, draw: drawMagazine },
  ];

  const heroHeightsByCount: Record<string, { p3: number; p6: number }> = {
    Magazine: { p3: 0, p6: 0 },
  };

  for (const playerCount of [2, 3, 4, 5, 6, 8]) {
    const session: PlaySession = {
      ...arkShortNames,
      id: `adaptive-${playerCount}p`,
      winnerIds: ['p0'],
      players: Array.from({ length: playerCount }, (_, i) => ({
        playerId: `p${i}`,
        playerName: i === 0 ? 'Heo' : `Player ${i + 1}`,
        score: 212 - i * 9,
        isWinner: i === 0,
        rank: i + 1,
      })),
    };

    for (const { name, format, draw } of drawers) {
      for (const plateImg of [cover, null]) {
        const { ctx, violations } = createMockCtx();
        const card = buildSessionShareCardData(session, { format });
        const cameos = getShareCardHonourees(card).map((p) => ({
          playerId: p.playerId,
          monogram: p.monogram,
          avatarEmoji: p.avatarEmoji,
          image: plateImg ? avatar : null,
        }));
        const metrics = draw(ctx, card, plateImg, false, cameos);
        assert.deepEqual(violations, [], `${name} ${playerCount}p img=${Boolean(plateImg)} overflowed canvas bounds`);
        assert.ok(metrics.bottomY <= 1340, `${name} ${playerCount}p bottomY ${metrics.bottomY} exceeds 1340`);
        assert.ok((metrics.mastheadWidth ?? 0) >= 900 && (metrics.mastheadWidth ?? 0) <= 990, `${name} ${playerCount}p mastheadWidth=${metrics.mastheadWidth} out of 900..990`);
        assert.ok((metrics.mastheadFontSize ?? 0) >= 120, `${name} ${playerCount}p mastheadFontSize=${metrics.mastheadFontSize} < 120`);
        assert.ok((metrics.mastheadTrackingRatio ?? 1) <= 0.05, `${name} ${playerCount}p mastheadTrackingRatio=${metrics.mastheadTrackingRatio} > 0.05`);
        assert.ok((metrics.headerBottomY ?? 0) >= 215 && (metrics.headerBottomY ?? 0) <= 245, `${name} ${playerCount}p headerBottomY=${metrics.headerBottomY} out of 215..245`);

        const hero = metrics.sections.find((s) => s.name === 'emeraldHero');
        assert.ok(hero && hero.height >= 680 && hero.height <= 970, `Magazine ${playerCount}p emeraldHero=${hero?.height} out of 680..970`);

        if (plateImg && (playerCount === 3 || playerCount === 6)) {
          if (playerCount === 3) heroHeightsByCount[name].p3 = hero!.height;
          else heroHeightsByCount[name].p6 = hero!.height;
        }
      }
    }
  }

  assert.ok(
    heroHeightsByCount.Magazine.p3 >= heroHeightsByCount.Magazine.p6,
    `Magazine 3p hero (${heroHeightsByCount.Magazine.p3}) should be >= 6p hero (${heroHeightsByCount.Magazine.p6})`
  );
});

test('fitCoverBox preserves exact aspect ratio across portrait, square, and landscape inputs with zero offset', () => {
  // Portrait 3:4 in 400x500 box -> fits height 500 -> w=375, right-top aligned at (100, 50)
  const p = fitCoverBox({ naturalWidth: 900, naturalHeight: 1200 }, 100, 50, 400, 500, { x: 'right', y: 'top' });
  assert.deepEqual(p, { x: 125, y: 50, w: 375, h: 500 });

  // Square 1:1 in 380x500 box -> fits width 380 -> h=380, centered vertically
  const sq = fitCoverBox({ naturalWidth: 800, naturalHeight: 800 }, 40, 20, 380, 500, { x: 'left', y: 'center' });
  assert.deepEqual(sq, { x: 40, y: 80, w: 380, h: 380 });

  // Landscape 16:9 in 360x400 box -> fits width 360 -> h=203, bottom-right aligned
  const ls = fitCoverBox({ naturalWidth: 1600, naturalHeight: 900 }, 0, 0, 360, 400, { x: 'right', y: 'bottom' });
  assert.deepEqual(ls, { x: 0, y: 197, w: 360, h: 203 });
});

test('Magazine rebuilt 55/45 layout locks wide TABLETOP masthead, floating winner card, sidebar vitals, and lore', () => {
  const cover = { naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement;
  const avatar = { naturalWidth: 400, naturalHeight: 400 } as HTMLImageElement;
  const texts: string[] = [];
  const usedFonts: string[] = [];
  const drawImages: number[][] = [];
  const mastChars: Array<{ ch: string; font: string }> = [];

  const ctx = {
    font: '',
    letterSpacing: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    arc() {},
    clip() {},
    fillRect() {},
    strokeRect() {},
    fill() {},
    stroke() {},
    ellipse() {},
    drawImage(...args: unknown[]) {
      if (args.length === 9) drawImages.push(args.slice(1).map(Number));
    },
    measureText(text: string) {
      const size = Number(ctx.font.match(/([\d.]+)px/)?.[1] ?? 20);
      const isMast = ctx.font.includes('Montserrat');
      const factor = isMast ? 0.85 : 0.48;
      return { width: Array.from(text).length * size * factor, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.2 };
    },
    fillText(text: string) {
      texts.push(text);
      usedFonts.push(ctx.font);
      if (ctx.font.includes('Montserrat')) mastChars.push({ ch: text, font: ctx.font });
    },
  };

  const session: PlaySession = {
    ...arkShortNames,
    id: 'mag-lock-3p',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 212, isWinner: true, rank: 1 },
      { playerId: 'p1', playerName: 'Hằng', score: 203, isWinner: false, rank: 2 },
      { playerId: 'p2', playerName: 'Anh Huy', score: 194, isWinner: false, rank: 3 },
    ],
  };

  const card = buildSessionShareCardData(session, { format: 'cover_extra' });
  const cameos = getShareCardHonourees(card).map((p) => ({ ...p, image: avatar }));
  const runnerAvatars = new Map<string, HTMLImageElement | null>([
    ['p1', avatar],
    ['p2', null],
  ]);
  const metrics = drawMagazine(ctx as unknown as CanvasRenderingContext2D, card, cover, false, cameos, runnerAvatars);

  assert.equal(mastChars.map((m) => m.ch).join(''), 'TABLETOP', 'Magazine must render TABLETOP masthead with Montserrat');
  assert.match(mastChars[0].font, /\b800\b/, 'TABLETOP must use weight 800');
  assert.ok((metrics.mastheadFontSize ?? 0) >= 120, `Magazine mastheadFontSize=${metrics.mastheadFontSize} < 120`);
  assert.ok((metrics.mastheadTrackingRatio ?? 1) <= 0.05, `Magazine mastheadTrackingRatio=${metrics.mastheadTrackingRatio} > 0.05`);
  assert.ok((metrics.mastheadWidth ?? 0) >= 900 && (metrics.mastheadWidth ?? 0) <= 990, `Magazine mastheadWidth=${metrics.mastheadWidth} out of 900..990`);
  assert.ok((metrics.headerBottomY ?? 0) >= 215 && (metrics.headerBottomY ?? 0) <= 245, `Magazine headerBottomY=${metrics.headerBottomY} out of 215..245`);
  assert.equal(usedFonts.some((f) => /JetBrains Mono|monospace/i.test(f)), false, 'Magazine must not use monospace fonts');
  assert.equal(metrics.coverAudit?.imageRect.y, metrics.headerBottomY, 'Magazine cover must start cleanly below breathable masthead');
  const heroCrop = drawImages.find(([, , , , , , dw]) => dw === W);
  assert.ok(heroCrop && heroCrop[3] <= cover.naturalHeight * 0.47 + 1, `Portrait cover must cap srcH <= 47% (got ${heroCrop?.[3]})`);
  assert.ok(heroCrop && heroCrop[1] >= cover.naturalHeight * 0.45, `Portrait cover must shift crop down past box logo (sy=${heroCrop?.[1]})`);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement, 'session', false), 0.98);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement, 'digest', false), 0.9);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 1000, naturalHeight: 1000 } as HTMLImageElement, 'session', false), 0.62);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 1000, naturalHeight: 1000 } as HTMLImageElement, 'digest', false), 0.58);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 1600, naturalHeight: 900 } as HTMLImageElement, 'session', false), 0.5);
  assert.equal(resolveMagazineFocalY({ naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement, 'session', true), 0.5);
  assert.ok(texts.some((t) => t.includes('AVG') && t.includes('SPREAD')), 'Magazine sidebar must render PLAY # · AVG · SPREAD');
  assert.ok(metrics.winnerCenterDelta !== undefined && metrics.winnerCenterDelta <= 2);
  assert.ok(metrics.bottomY <= 1340, `Magazine 3p bottomY=${metrics.bottomY} > 1340`);
});

test('computeEditorialDensityTier classifies rich, balanced, and compact tiers deterministically', () => {
  const shortCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'tier-3p',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 120, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 110, isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', score: 100, isWinner: false },
    ],
  }, { customDispatch: 'Short crisp dispatch.', format: 'cover_extra' });
  assert.equal(computeEditorialDensityTier(shortCard, 2), 'rich');

  const longMidCard = { ...shortCard, customDispatch: 'A'.repeat(205), historicalDrama: undefined };
  assert.equal(computeEditorialDensityTier(longMidCard, 2), 'balanced');

  assert.equal(computeEditorialDensityTier(shortCard, 4), 'balanced');
  assert.equal(computeEditorialDensityTier(shortCard, 5), 'compact');

  const maxCard = { ...shortCard, customDispatch: 'B'.repeat(260), historicalDrama: 'NEW RECORD BY +12' };
  assert.equal(computeEditorialDensityTier(maxCard, 2), 'compact');
  assert.equal(computeEditorialDensityTier({ ...shortCard, historicalDrama: 'CLOSE CALL' }, 4), 'compact');
});

test('computeMatchVitals calculates real points stats and provides NaN-free coop/win_only fallbacks', () => {
  const ptsCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'vitals-pts',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 212, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 203, isWinner: false },
      { playerId: 'p2', playerName: 'Lộc', score: 203, isWinner: false },
    ],
  });
  const ptsVitals = computeMatchVitals(ptsCard);
  assert.equal(ptsVitals.tableAvg, 206);
  assert.equal(ptsVitals.spread, 9);
  assert.equal(ptsVitals.marginText, '+9');
  assert.equal(ptsVitals.winModeLabel, 'HIGH WINS');
  assert.deepEqual(ptsVitals.magazineItems.map((i) => i.value), ['#1', '206', '9 PTS']);

  const lowWinsCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'vitals-low',
    lowestScoreWins: true,
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 12, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 19, isWinner: false },
    ],
  });
  const lowVitals = computeMatchVitals(lowWinsCard);
  assert.equal(lowVitals.winModeLabel, 'LOW WINS');
  assert.equal(lowVitals.marginText, '-7');

  const winOnlyCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'vitals-wo',
    scoringMode: 'win_only',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', isWinner: false },
    ],
  });
  const woVitals = computeMatchVitals(winOnlyCard);
  assert.equal(woVitals.winModeLabel, 'WIN / LOSS');
  assert.ok(woVitals.magazineItems.every((i) => i.value && !i.value.includes('NaN')));

  const coopCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'vitals-coop',
    scoringMode: 'coop',
    isCoop: true,
    coopOutcome: 'lost',
    teamScore: 74,
    players: [
      { playerId: 'p0', playerName: 'Heo', isWinner: false },
      { playerId: 'p1', playerName: 'Hằng', isWinner: false },
    ],
  });
  const coopVitals = computeMatchVitals(coopCard);
  assert.equal(coopVitals.winModeLabel, 'CO-OP');
  assert.ok(coopVitals.magazineItems.some((i) => i.value === 'CO-OP LOST'));
});

test('3-tier adaptive density handles 2p/3p/5p/8p/9p/ties/win_only/coop/260-char dispatch/null cover/null runnerAvatars cleanly', () => {
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const cover = image(900, 1200);
  const avatar = image(400, 400);

  const createCtx = () => {
    const violations: string[] = [];
    const texts: string[] = [];
    const check = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        violations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      shadowColor: '', shadowBlur: 0, textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { check('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) { check('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      measureText(t: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        const isMast = this.font.includes('Montserrat');
        const factor = isMast ? 0.85 : 0.48;
        return { width: Array.from(t).length * size * factor, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.2 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        check('ellipse', tx + (cx - rx) * sx, ty + (cy - ry) * sy, rx * 2 * sx, ry * 2 * sy);
      },
      drawImage(...args: unknown[]) {
        const [x, y, w, h] = args.length === 9 ? (args.slice(5, 9) as number[]) : (args.slice(1, 5) as number[]);
        check('drawImage', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      fillText(t: string, x: number, baseline: number) {
        texts.push(t);
        const m = this.measureText(t);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        const top = ty + (baseline - m.actualBoundingBoxAscent) * sy;
        const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy;
        check(`text(${t.slice(0, 12)})`, left, top, w, h);
      },
    };
    return { ctx: surface as unknown as CanvasRenderingContext2D, violations, texts };
  };

  const mkPlayers = (n: number, winners = 1) =>
    Array.from({ length: n }, (_, i) => ({
      playerId: `p${i}`,
      playerName: i === 0 ? 'Heo' : `Player ${i + 1}`,
      score: 212 - (i < winners ? 0 : i * 9),
      isWinner: i < winners,
      rank: i < winners ? 1 : i + 1,
    }));

  const matrix: Array<{ label: string; session: PlaySession; customDispatch?: string; useCover: boolean; nullAvatars: boolean }> = [
    { label: '2p', session: { ...arkShortNames, id: 'm-2p', winnerIds: ['p0'], players: mkPlayers(2) }, useCover: true, nullAvatars: false },
    { label: '3p', session: { ...arkShortNames, id: 'm-3p', winnerIds: ['p0'], players: mkPlayers(3) }, useCover: true, nullAvatars: false },
    { label: '5p', session: { ...arkShortNames, id: 'm-5p', winnerIds: ['p0'], players: mkPlayers(5) }, useCover: true, nullAvatars: true },
    { label: '8p-260', session: { ...arkShortNames, id: 'm-8p', winnerIds: ['p0'], players: mkPlayers(8) }, customDispatch: 'M'.repeat(260), useCover: true, nullAvatars: true },
    { label: '9p', session: { ...arkShortNames, id: 'm-9p', winnerIds: ['p0'], players: mkPlayers(9) }, useCover: false, nullAvatars: true },
    { label: 'tie2', session: { ...arkShortNames, id: 'm-tie2', winnerIds: ['p0', 'p1'], players: mkPlayers(4, 2) }, useCover: true, nullAvatars: false },
    { label: 'tie3', session: { ...arkShortNames, id: 'm-tie3', winnerIds: ['p0', 'p1', 'p2'], players: mkPlayers(4, 3) }, useCover: false, nullAvatars: true },
    { label: 'win_only', session: { ...arkShortNames, id: 'm-wo', scoringMode: 'win_only', winnerIds: ['p0'], players: mkPlayers(4).map(({ playerId, playerName, isWinner }) => ({ playerId, playerName, isWinner })) }, useCover: true, nullAvatars: true },
    { label: 'coop', session: { ...arkShortNames, id: 'm-coop', scoringMode: 'coop', isCoop: true, coopOutcome: 'won', teamScore: 88, players: mkPlayers(4).map(({ playerId, playerName }) => ({ playerId, playerName, isWinner: true })) }, useCover: true, nullAvatars: true },
  ];

  const drawers = [
    { name: 'Magazine', format: 'cover_extra' as ShareCardFormat, draw: drawMagazine },
  ];

  for (const item of matrix) {
    for (const { name, format, draw } of drawers) {
      const { ctx, violations, texts } = createCtx();
      const card = buildSessionShareCardData(item.session, { format, customDispatch: item.customDispatch });
      const cameos = getShareCardHonourees(card).map((p) => ({ ...p, image: item.nullAvatars ? null : avatar }));
      const runnerAvatars = new Map<string, HTMLImageElement | null>(
        item.session.players.map((p, idx) => [p.playerId, item.nullAvatars || idx % 2 === 1 ? null : avatar])
      );
      const metrics = draw(ctx, card, item.useCover ? cover : null, false, cameos, runnerAvatars);

      assert.deepEqual(violations, [], `${name} [${item.label}] overflowed bounds: ${violations.join(', ')}`);
      assert.ok(metrics.bottomY <= 1340, `${name} [${item.label}] bottomY=${metrics.bottomY} > 1340`);
      assert.ok((metrics.mastheadWidth ?? 0) >= 900 && (metrics.mastheadWidth ?? 0) <= 990, `${name} [${item.label}] mastheadWidth=${metrics.mastheadWidth} out of 900..990`);
      assert.ok((metrics.mastheadFontSize ?? 0) >= 120, `${name} [${item.label}] mastheadFontSize=${metrics.mastheadFontSize} < 120`);
      assert.ok((metrics.mastheadTrackingRatio ?? 1) <= 0.05, `${name} [${item.label}] mastheadTrackingRatio=${metrics.mastheadTrackingRatio} > 0.05`);
      assert.ok(texts.join('').includes('TABLETOP'), `${name} [${item.label}] must draw TABLETOP`);
    }
  }
});

test('Rebuilt Magazine layout passes full stress matrix (2p-9p, ties, win_only, coop, long names, 4-digit/negative scores)', () => {
  const image = (width: number, height: number) => ({ naturalWidth: width, naturalHeight: height } as HTMLImageElement);
  const cover = image(900, 1200);
  const avatar = image(400, 400);

  const createCtx = () => {
    const violations: string[] = [];
    const check = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        violations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      shadowColor: '', shadowBlur: 0, textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
      strokeRect(x: number, y: number, w: number, h: number) { check('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) { check('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      measureText(t: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        const isMast = this.font.includes('Montserrat');
        const factor = isMast ? 0.85 : 0.48;
        return { width: Array.from(t).length * size * factor, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.2 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        check('ellipse', tx + (cx - rx) * sx, ty + (cy - ry) * sy, rx * 2 * sx, ry * 2 * sy);
      },
      drawImage(...args: unknown[]) {
        const [x, y, w, h] = args.length === 9 ? (args.slice(5, 9) as number[]) : (args.slice(1, 5) as number[]);
        check('drawImage', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      fillText(t: string, x: number, baseline: number) {
        const m = this.measureText(t);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        const top = ty + (baseline - m.actualBoundingBoxAscent) * sy;
        const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy;
        check(`text(${t.slice(0, 12)})`, left, top, w, h);
      },
    };
    return { ctx: surface as unknown as CanvasRenderingContext2D, violations };
  };

  const mkPlayers = (n: number, winners = 1, topName = 'Heo', topScore = 212) =>
    Array.from({ length: n }, (_, i) => ({
      playerId: `p${i}`,
      playerName: i === 0 ? topName : `Player ${i + 1}`,
      score: topScore - (i < winners ? 0 : i * 9),
      isWinner: i < winners,
      rank: i < winners ? 1 : i + 1,
    }));

  const stressCases: Array<{
    label: string;
    session: PlaySession;
    customDispatch?: string;
    historicalDrama?: string;
    useCover: boolean;
    nullAvatars: boolean;
    emptyQuote?: boolean;
  }> = [
    { label: '2p', session: { ...arkShortNames, id: 'st-2p', winnerIds: ['p0'], players: mkPlayers(2) }, useCover: true, nullAvatars: false },
    { label: '3p', session: { ...arkShortNames, id: 'st-3p', winnerIds: ['p0'], players: mkPlayers(3) }, useCover: true, nullAvatars: false },
    { label: '4p', session: { ...arkShortNames, id: 'st-4p', winnerIds: ['p0'], players: mkPlayers(4) }, useCover: true, nullAvatars: false },
    { label: '5p', session: { ...arkShortNames, id: 'st-5p', winnerIds: ['p0'], players: mkPlayers(5) }, useCover: true, nullAvatars: false },
    { label: '6p', session: { ...arkShortNames, id: 'st-6p', winnerIds: ['p0'], players: mkPlayers(6) }, useCover: true, nullAvatars: false },
    { label: '8p', session: { ...arkShortNames, id: 'st-8p', winnerIds: ['p0'], players: mkPlayers(8) }, useCover: true, nullAvatars: true },
    { label: '9p', session: { ...arkShortNames, id: 'st-9p', winnerIds: ['p0'], players: mkPlayers(9) }, useCover: false, nullAvatars: true },
    { label: 'long-winner-name', session: { ...arkShortNames, id: 'st-lname', winnerIds: ['p0'], players: mkPlayers(3, 1, 'Nguyễn Hoàng Gia Bảo', 212) }, useCover: true, nullAvatars: false },
    { label: '4-digit-score', session: { ...arkShortNames, id: 'st-1245', winnerIds: ['p0'], players: mkPlayers(3, 1, 'Heo', 1245) }, useCover: true, nullAvatars: false },
    { label: 'negative-score', session: { ...arkShortNames, id: 'st-neg', lowestScoreWins: true, winnerIds: ['p0'], players: [{ playerId: 'p0', playerName: 'Heo', score: -12, isWinner: true, rank: 1 }, { playerId: 'p1', playerName: 'Hằng', score: -4, isWinner: false, rank: 2 }, { playerId: 'p2', playerName: 'Lộc', score: 3, isWinner: false, rank: 3 }] }, useCover: true, nullAvatars: false },
    { label: 'tie2', session: { ...arkShortNames, id: 'st-tie2', winnerIds: ['p0', 'p1'], players: mkPlayers(4, 2) }, useCover: true, nullAvatars: false },
    { label: 'tie3', session: { ...arkShortNames, id: 'st-tie3', winnerIds: ['p0', 'p1', 'p2'], players: mkPlayers(5, 3) }, useCover: false, nullAvatars: true },
    { label: 'win_only', session: { ...arkShortNames, id: 'st-wo', scoringMode: 'win_only', winnerIds: ['p0'], players: mkPlayers(4).map(({ playerId, playerName, isWinner }) => ({ playerId, playerName, isWinner })) }, useCover: true, nullAvatars: false },
    { label: 'coop-won', session: { ...arkShortNames, id: 'st-cw', scoringMode: 'coop', isCoop: true, coopOutcome: 'won', teamScore: 104, players: mkPlayers(4).map(({ playerId, playerName }) => ({ playerId, playerName, isWinner: true })) }, useCover: true, nullAvatars: false },
    { label: 'coop-lost', session: { ...arkShortNames, id: 'st-cl', scoringMode: 'coop', isCoop: true, coopOutcome: 'lost', teamScore: 68, players: mkPlayers(4).map(({ playerId, playerName }) => ({ playerId, playerName, isWinner: false })) }, useCover: true, nullAvatars: true },
    { label: '40ch', session: { ...arkShortNames, id: 'st-40ch', winnerIds: ['p0'], players: mkPlayers(3) }, customDispatch: 'Heo closed out the table in 3 tight turns', useCover: true, nullAvatars: false },
    { label: '260ch+drama', session: { ...arkShortNames, id: 'st-260', winnerIds: ['p0'], players: mkPlayers(8) }, customDispatch: 'W'.repeat(260), historicalDrama: 'ALL-TIME RECORD BY +18 PTS', useCover: true, nullAvatars: true },
    { label: 'null-cover', session: { ...arkShortNames, id: 'st-ncov', winnerIds: ['p0'], players: mkPlayers(3) }, useCover: false, nullAvatars: false },
    { label: 'empty-quote', session: { ...arkShortNames, id: 'st-nq', winnerIds: ['p0'], players: mkPlayers(3) }, useCover: true, nullAvatars: false, emptyQuote: true },
  ];

  for (const item of stressCases) {
    const { ctx, violations } = createCtx();
    const card = buildSessionShareCardData(item.session, { format: 'cover_extra', customDispatch: item.customDispatch });
    if (item.historicalDrama) card.historicalDrama = item.historicalDrama;
    if (item.emptyQuote) card.musicQuote = '';
    const cameos = getShareCardHonourees(card).map((p) => ({ ...p, image: item.nullAvatars ? null : avatar }));
    const runnerAvatars = new Map<string, HTMLImageElement | null>(
      item.session.players.map((p) => [p.playerId, item.nullAvatars ? null : avatar])
    );
    const metrics = drawMagazine(ctx, card, item.useCover ? cover : null, false, cameos, runnerAvatars);

    assert.deepEqual(violations, [], `Magazine [${item.label}] out of bounds: ${violations.join(', ')}`);
    assert.ok(metrics.bottomY <= 1340, `Magazine [${item.label}] bottomY=${metrics.bottomY} > 1340`);
    assert.ok((metrics.mastheadWidth ?? 0) >= 900 && (metrics.mastheadWidth ?? 0) <= 990, `Magazine [${item.label}] mastheadWidth=${metrics.mastheadWidth} out of 900..990`);
    assert.ok((metrics.mastheadFontSize ?? 0) >= 120, `Magazine [${item.label}] mastheadFontSize=${metrics.mastheadFontSize} < 120`);
    assert.ok((metrics.mastheadTrackingRatio ?? 1) <= 0.05, `Magazine [${item.label}] mastheadTrackingRatio=${metrics.mastheadTrackingRatio} > 0.05`);
    assert.ok((metrics.heroBottomY ?? 0) >= 710 && (metrics.heroBottomY ?? 0) <= 970, `Magazine [${item.label}] heroBottomY=${metrics.heroBottomY} out of 710..970`);
    assert.ok(metrics.winnerCenterDelta !== undefined && metrics.winnerCenterDelta <= 2, `Magazine [${item.label}] winnerCenterDelta=${metrics.winnerCenterDelta} > 2`);
  }
});

test('partitionSharePlayers assigns standard competition ranks starting at 02 across tie-breaker & tied runners-up', () => {
  // Dune tie-breaker scenario: Winner 10pts (via tie-breaker), 2nd 10pts, 3rd 5pts, 4th 4pts
  const duneCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'rank-dune-tiebreak',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 10, isWinner: true, rank: 1 },
      { playerId: 'p1', playerName: 'Hằng', score: 10, isWinner: false, rank: 1 },
      { playerId: 'p2', playerName: 'Anh Huy', score: 5, isWinner: false, rank: 3 },
      { playerId: 'p3', playerName: 'Lộc', score: 4, isWinner: false, rank: 4 },
    ],
  }, { format: 'cover_extra' });
  const dunePart = partitionSharePlayers(duneCard, []);
  assert.deepEqual(
    dunePart.boardRows.map((r) => r.rankText),
    ['02', '03', '04']
  );

  // Tied 2nd place scenario: Winner 212pts, tied 2nd 203/203pts, 4th 190pts
  const forestCard = buildSessionShareCardData({
    ...arkShortNames,
    id: 'rank-tied-runners',
    winnerIds: ['p0'],
    players: [
      { playerId: 'p0', playerName: 'Heo', score: 212, isWinner: true, rank: 1 },
      { playerId: 'p1', playerName: 'Anh Huy', score: 203, isWinner: false, rank: 2 },
      { playerId: 'p2', playerName: 'Hằng', score: 203, isWinner: false, rank: 2 },
      { playerId: 'p3', playerName: 'Lộc', score: 190, isWinner: false, rank: 4 },
    ],
  }, { format: 'cover_extra' });
  const forestPart = partitionSharePlayers(forestCard, []);
  assert.deepEqual(
    forestPart.boardRows.map((r) => r.rankText),
    ['02', '02', '04']
  );
});

test('standard & duel pools stay free of off-theme bluff/chase tracks and Forest Shuffle prioritizes nature_build', (t) => {
  const stdTitles = musicBank.standard.map((m) => m.musicTitle);
  assert.equal(new Set(stdTitles).size, 8);
  for (const bannedStd of ['Poker Face', 'Chạy Ngay Đi', 'Kẻ Cắp Gặp Bà Già', 'Mang Tiền Về Cho Mẹ', 'Get Lucky']) {
    assert.ok(!stdTitles.includes(bannedStd), `standard desk must not contain ${bannedStd}`);
  }

  const duelTitles = contextMusic.duel.map((m) => m.musicTitle);
  assert.ok(!duelTitles.includes('Poker Face'), 'contextMusic.duel must not contain Poker Face');
  assert.ok(duelTitles.includes('Believer'), 'contextMusic.duel must include Believer');

  assert.equal(THEME_MUSIC_POOLS.nature_build.length, 6);
  for (const expectedNature of ['Here Comes the Sun', 'Walking on Sunshine', 'Trời Hôm Nay Nhiều Mây Cực']) {
    assert.ok(
      THEME_MUSIC_POOLS.nature_build.some((m) => m.musicTitle === expectedNature),
      `nature_build missing ${expectedNature}`
    );
  }

  const forestGame = { id: '391163', bggId: '391163', name: 'Forest Shuffle', status: 'own' } as BoardGame;
  const forestSession: PlaySession = {
    id: 'forest-std-9pt',
    gameId: '391163',
    gameName: 'Forest Shuffle',
    gameThumbnail: '',
    status: 'completed',
    datePlayed: '2026-12-18',
    createdAt: '2026-12-18T14:00:00Z',
    firstPlayerMethod: 'manual',
    winnerIds: ['heo'],
    players: [
      { playerId: 'heo', playerName: 'Heo', score: 212, isWinner: true },
      { playerId: 'hang', playerName: 'Hằng', score: 203, isWinner: false },
      { playerId: 'huy', playerName: 'Anh Huy', score: 194, isWinner: false },
    ],
  };

  const natureKeys = new Set(THEME_MUSIC_POOLS.nature_build.map(musicTrackKey));
  for (let shuffleSeed = 0; shuffleSeed < 5; shuffleSeed++) {
    const card = buildSessionShareCardData(forestSession, { game: forestGame, shuffleSeed });
    if (shuffleSeed === 0) t.diagnostic(`Forest Shuffle shuffleSeed=0 => ${card.musicTitle} — ${card.musicArtist}`);
    assert.ok(
      card.musicKey && natureKeys.has(card.musicKey),
      `Forest Shuffle shuffleSeed=${shuffleSeed} must pick nature_build track, got ${card.musicTitle}`
    );
    assert.notEqual(card.musicTitle, 'Poker Face');
  }
  for (let shuffleSeed = 0; shuffleSeed < 24; shuffleSeed++) {
    const card = buildSessionShareCardData(forestSession, { game: forestGame, shuffleSeed });
    assert.notEqual(card.musicTitle, 'Poker Face');
  }
});

test('Vintage Letterpress Broadsheet Session Newspaper satisfies 100% font purity, tie-breaker ranks, dotted leaders, and edge-case invariants', () => {
  const mkSurface = () => {
    const boundsViolations: string[] = [];
    const usedFonts: string[] = [];
    const drawnTexts: Array<{ text: string; x: number; y: number; w: number; align: CanvasTextAlign; font: string }> = [];
    const dotRadii: number[] = [];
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
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {},
      arc(_x: number, _y: number, r: number) { dotRadii.push(r); },
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) { checkRect('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * 0.48, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: size * 0.20 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        checkRect('ellipse', tx + (cx - rx) * sx, ty + (cy - ry) * sy, rx * 2 * sx, ry * 2 * sy);
      },
      drawImage(...args: unknown[]) {
        const [x, y, w, h] = args.length === 9 ? (args.slice(5, 9) as number[]) : (args.slice(1, 5) as number[]);
        checkRect('drawImage', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      fillText(text: string, x: number, baseline: number) {
        usedFonts.push(this.font);
        const m = this.measureText(text);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        const top = ty + (baseline - m.actualBoundingBoxAscent) * sy;
        const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy;
        drawnTexts.push({ text, x: left, y: top, w, align: this.textAlign, font: this.font });
        checkRect(`text(${text.slice(0, 16)})`, left, top, w, h);
      },
    };
    return { ctx: surface as unknown as CanvasRenderingContext2D, boundsViolations, usedFonts, drawnTexts, dotRadii };
  };

  const portraitCover = { naturalWidth: 680, naturalHeight: 960 } as HTMLImageElement;
  const squareCover = { naturalWidth: 800, naturalHeight: 800 } as HTMLImageElement;
  const avatarImg = { naturalWidth: 320, naturalHeight: 320 } as HTMLImageElement;

  const mkPlayers = (scores: Array<{ id: string; name: string; score: number; win: boolean; rank?: number }>) =>
    scores.map((s) => ({ playerId: s.id, playerName: s.name, score: s.score, isWinner: s.win, rank: s.rank }));

  const scenarios: Array<{
    name: string;
    card: SessionShareCardData;
    image: HTMLImageElement | null;
    photo?: boolean;
    expectRanks?: string[];
  }> = [
    {
      name: '2-player duel (portrait cover, 40-char dispatch)',
      card: {
        ...buildSessionShareCardData({
          ...arkShortNames,
          id: 'mb-2p',
          winnerIds: ['heo'],
          players: mkPlayers([
            { id: 'heo', name: 'Heo', score: 212, win: true },
            { id: 'hang', name: 'Hằng', score: 203, win: false },
          ]),
        }, { format: 'broadsheet' }),
        customDispatch: 'A razor-sharp duel decided on the turn.',
      },
      image: portraitCover,
      expectRanks: ['02'],
    },
    {
      name: '3-player table (square cover)',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-3p',
        winnerIds: ['heo'],
        players: mkPlayers([
          { id: 'heo', name: 'Heo', score: 190, win: true },
          { id: 'huy', name: 'Anh Huy', score: 175, win: false },
          { id: 'loc', name: 'Lộc', score: 162, win: false },
        ]),
      }, { format: 'broadsheet' }),
      image: squareCover,
      expectRanks: ['02', '03'],
    },
    {
      name: '5-player table (tie-breaker ranks 02,03,04)',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-5p-tb',
        winnerIds: ['p0'],
        players: mkPlayers([
          { id: 'p0', name: 'Heo', score: 120, win: true, rank: 1 },
          { id: 'p1', name: 'Anh Huy', score: 112, win: false, rank: 2 },
          { id: 'p2', name: 'Hằng', score: 108, win: false, rank: 3 },
          { id: 'p3', name: 'Lộc', score: 95, win: false, rank: 4 },
          { id: 'p4', name: 'Quyên', score: 88, win: false, rank: 5 },
        ]),
      }, { format: 'broadsheet' }),
      image: portraitCover,
      expectRanks: ['02', '03', '04', '05'],
    },
    {
      name: '4-player tied runners-up (02,02,04)',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-tied-r',
        winnerIds: ['p0'],
        players: mkPlayers([
          { id: 'p0', name: 'Heo', score: 212, win: true, rank: 1 },
          { id: 'p1', name: 'Anh Huy', score: 203, win: false, rank: 2 },
          { id: 'p2', name: 'Hằng', score: 203, win: false, rank: 2 },
          { id: 'p3', name: 'Lộc', score: 190, win: false, rank: 4 },
        ]),
      }, { format: 'broadsheet' }),
      image: portraitCover,
      expectRanks: ['02', '02', '04'],
    },
    {
      name: '8-player crowded + overflow',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-8p',
        winnerIds: ['p0'],
        players: Array.from({ length: 8 }, (_, i) => ({
          playerId: `p${i}`,
          playerName: `Thành Viên ${i + 1}`,
          score: 140 - i * 9,
          isWinner: i === 0,
        })),
      }, { format: 'broadsheet' }),
      image: portraitCover,
    },
    {
      name: '2 co-winners',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-co2',
        winnerIds: ['p0', 'p1'],
        players: mkPlayers([
          { id: 'p0', name: 'Heo', score: 112, win: true },
          { id: 'p1', name: 'Hằng', score: 112, win: true },
          { id: 'p2', name: 'Lộc', score: 99, win: false },
        ]),
      }, { format: 'broadsheet' }),
      image: portraitCover,
      expectRanks: ['03'],
    },
    {
      name: '3-way tie',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-tie3',
        winnerIds: ['p0', 'p1', 'p2'],
        players: mkPlayers([
          { id: 'p0', name: 'Heo', score: 90, win: true },
          { id: 'p1', name: 'Hằng', score: 90, win: true },
          { id: 'p2', name: 'Lộc', score: 90, win: true },
          { id: 'p3', name: 'Quyên', score: 75, win: false },
        ]),
      }, { format: 'broadsheet' }),
      image: portraitCover,
    },
    {
      name: 'win_only mode',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-winonly',
        scoringMode: 'win_only',
        winnerIds: ['hang'],
        players: [
          { playerId: 'hang', playerName: 'Hằng', isWinner: true },
          { playerId: 'huy', playerName: 'Anh Huy', isWinner: false },
          { playerId: 'loc', playerName: 'Lộc', isWinner: false },
        ],
      }, { format: 'broadsheet' }),
      image: portraitCover,
    },
    {
      name: 'coop won mode',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-coop-won',
        scoringMode: 'coop',
        coopOutcome: 'won',
        players: [
          { playerId: 'hang', playerName: 'Hằng', isWinner: true },
          { playerId: 'huy', playerName: 'Anh Huy', isWinner: true },
        ],
      }, { format: 'broadsheet' }),
      image: portraitCover,
    },
    {
      name: 'coop lost mode',
      card: buildSessionShareCardData({
        ...arkShortNames,
        id: 'mb-coop-lost',
        scoringMode: 'coop',
        coopOutcome: 'lost',
        players: [
          { playerId: 'hang', playerName: 'Hằng', isWinner: false },
          { playerId: 'huy', playerName: 'Anh Huy', isWinner: false },
        ],
      }, { format: 'broadsheet' }),
      image: portraitCover,
    },
    {
      name: '260-char dispatch + offline null image',
      card: {
        ...buildSessionShareCardData({
          ...arkShortNames,
          id: 'mb-long-offline',
          winnerIds: ['heo'],
          players: mkPlayers([
            { id: 'heo', name: 'Heo', score: 212, win: true },
            { id: 'hang', name: 'Hằng', score: 203, win: false },
            { id: 'huy', name: 'Anh Huy', score: 194, win: false },
          ]),
        }, { format: 'broadsheet' }),
        customDispatch: 'Trận đấu kéo dài suốt hai tiếng đồng hồ đầy căng thẳng với những cú lật kèo ngoạn mục ở vòng cuối cùng khi cả ba thành viên liên tục bám đuổi sát nút từng điểm một và tung ra chuỗi combo hoàn hảo khiến cả bàn phải vỗ tay tán thưởng nhiệt liệt sau khi tổng kết!!',
      },
      image: null,
    },
  ];

  for (const sc of scenarios) {
    const { ctx, boundsViolations, usedFonts, drawnTexts, dotRadii } = mkSurface();
    const cameos = getShareCardHonourees(sc.card).map((p) => ({
      playerId: p.playerId,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      image: avatarImg,
    }));
    const metrics = drawBroadsheet(ctx, sc.card, sc.image, Boolean(sc.photo), H - 82, cameos);
    assert.deepEqual(boundsViolations, [], `${sc.name}: bounds violations`);
    assert.ok(metrics.bottomY <= 1340, `${sc.name}: bottomY=${metrics.bottomY} > 1340`);
    const forbidden = usedFonts.filter((f) => /UnifrakturMaguntia|EB Garamond|Playfair Display|Plus Jakarta Sans|Be Vietnam Pro|Montserrat|JetBrains Mono|monospace|sans-serif/i.test(f));
    assert.deepEqual(forbidden, [], `${sc.name}: Vintage Newspaper must use 0% UnifrakturMaguntia/EB Garamond/Playfair/sans/mono fonts`);
    const nonVintage = usedFonts.filter((f) => !/IM Fell English SC|Newsreader/i.test(f));
    assert.deepEqual(nonVintage, [], `${sc.name}: every font run must be IM Fell English SC or Newsreader`);
    const mast = drawnTexts.find((t) => t.text === 'The Table Chronicle');
    assert.ok(mast, `${sc.name}: must render single-line 'The Table Chronicle' IM Fell English SC masthead`);
    assert.match(mast.font, /IM Fell English SC/, `${sc.name}: masthead must use IM Fell English SC`);
    assert.ok((metrics.headerBottomY ?? 0) >= 170 && (metrics.headerBottomY ?? 0) <= 200, `${sc.name}: headerBottomY=${metrics.headerBottomY} out of 170..200`);
    if (sc.expectRanks) {
      const runnersHeader = drawnTexts.find((t) => t.text === 'RUNNERS-UP');
      assert.ok(runnersHeader, `${sc.name}: expected RUNNERS-UP header`);
      const boardRanks = drawnTexts
        .filter((t) => t.x >= runnersHeader.x && t.y > runnersHeader.y && t.y < runnersHeader.y + 260 && /^\d{2}$/.test(t.text))
        .map((t) => t.text);
      assert.deepEqual(boardRanks, sc.expectRanks, `${sc.name}: unexpected RUNNERS-UP ranks`);
      assert.equal(boardRanks.includes('01'), false, `${sc.name}: RUNNERS-UP must never print rank 01`);
      assert.ok(dotRadii.some((r) => Math.abs(r - 1.15) < 0.05), `${sc.name}: RUNNERS-UP must draw dotted leaders`);
    }
  }
});

test('Vintage Letterpress Broadsheet Session Newspaper enforces flush top-to-bottom 2-branch layout (sparse 2p + dense 5p/8p), no duplicate margin, and toned covers', () => {
  const mkSurface = () => {
    const boundsViolations: string[] = [];
    const fillColors: string[] = [];
    const fillRects: Array<{ color: string; x: number; y: number; w: number; h: number }> = [];
    const drawImageCalls: unknown[][] = [];
    const dotRadii: number[] = [];
    const drawnTexts: Array<{ text: string; x: number; y: number; w: number; h: number; align: CanvasTextAlign; font: string }> = [];
    const checkRect = (kind: string, x: number, y: number, w: number, h: number) => {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        boundsViolations.push(`${kind}(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
      }
    };
    let tx = 0, ty = 0, sx = 1, sy = 1;
    const stack: Array<[number, number, number, number]> = [];
    const surface = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, filter: 'none', globalCompositeOperation: 'source-over',
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() { stack.push([tx, ty, sx, sy]); },
      restore() { [tx, ty, sx, sy] = stack.pop() ?? [0, 0, 1, 1]; },
      translate(dx: number, dy: number) { tx += dx * sx; ty += dy * sy; },
      scale(fx: number, fy: number) { sx *= fx; sy *= fy; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {},
      arc(_x: number, _y: number, r: number) { dotRadii.push(r); },
      strokeRect(x: number, y: number, w: number, h: number) { checkRect('strokeRect', tx + x * sx, ty + y * sy, w * sx, h * sy); },
      fillRect(x: number, y: number, w: number, h: number) {
        const col = String(this.fillStyle).toUpperCase();
        fillColors.push(col);
        fillRects.push({ color: col, x: tx + x * sx, y: ty + y * sy, w: w * sx, h: h * sy });
        checkRect('fillRect', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * 0.48, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: size * 0.20 };
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        checkRect('ellipse', tx + (cx - rx) * sx, ty + (cy - ry) * sy, rx * 2 * sx, ry * 2 * sy);
      },
      drawImage(...args: unknown[]) {
        drawImageCalls.push(args);
        const [x, y, w, h] = args.length === 9 ? (args.slice(5, 9) as number[]) : (args.slice(1, 5) as number[]);
        checkRect('drawImage', tx + x * sx, ty + y * sy, w * sx, h * sy);
      },
      fillText(text: string, x: number, baseline: number) {
        const m = this.measureText(text);
        const w = m.width * sx;
        const left = tx + x * sx - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0);
        const top = ty + (baseline - m.actualBoundingBoxAscent) * sy;
        const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * sy;
        drawnTexts.push({ text, x: left, y: top, w, h, align: this.textAlign, font: this.font });
        checkRect(`text(${text.slice(0, 16)})`, left, top, w, h);
      },
    };
    return { ctx: surface as unknown as CanvasRenderingContext2D, boundsViolations, fillColors, fillRects, drawImageCalls, drawnTexts, dotRadii };
  };

  const covers = [
    { label: 'portrait 0.70', img: { naturalWidth: 700, naturalHeight: 1000 } as HTMLImageElement },
    { label: 'square 1.00', img: { naturalWidth: 1000, naturalHeight: 1000 } as HTMLImageElement },
    { label: 'landscape 1.25', img: { naturalWidth: 1250, naturalHeight: 1000 } as HTMLImageElement },
  ];
  const playerCounts = [2, 5, 8];

  for (const cover of covers) {
    for (const count of playerCounts) {
      const { ctx, boundsViolations, fillColors, fillRects, drawImageCalls, drawnTexts, dotRadii } = mkSurface();
      const card = {
        ...buildSessionShareCardData({
          ...arkShortNames,
          id: `sf-${cover.label}-${count}`,
          winnerIds: ['p0'],
          players: Array.from({ length: count }, (_, i) => ({
            playerId: `p${i}`,
            playerName: `Player ${i + 1}`,
            score: 150 - i * 7,
            isWinner: i === 0,
          })),
        }, { format: 'broadsheet' }),
        customHeadline: 'Heo wins with 206!!',
      };
      const metrics = drawBroadsheet(ctx, card, cover.img, false, H - 82, []);
      assert.deepEqual(boundsViolations, [], `${cover.label}/${count}p: bounds violations`);
      assert.ok(metrics.bottomY <= 1340, `${cover.label}/${count}p: bottomY=${metrics.bottomY} > 1340`);
      assert.ok((metrics.headerBottomY ?? 0) >= 170 && (metrics.headerBottomY ?? 0) <= 200, `${cover.label}/${count}p: headerBottomY=${metrics.headerBottomY}`);
      assert.equal(fillColors.includes('#EAE3D5'), false, `${cover.label}/${count}p: must NOT paint #EAE3D5 matte`);
      assert.equal(fillColors.includes('#EDE7DA'), false, `${cover.label}/${count}p: must NOT paint #EDE7DA box`);
      assert.ok(drawnTexts.filter((t) => /PLAY\s*#/i.test(t.text)).length <= 1, `${cover.label}/${count}p: must NOT duplicate PLAY #`);
      assert.equal(drawnTexts.some((t) => t.text.includes('!!')), false, `${cover.label}/${count}p: headline must collapse trailing !!`);
      const headNode = drawnTexts.find((t) => t.text.includes('206!'));
      assert.ok(headNode, `${cover.label}/${count}p: headline should keep single !`);
      assert.equal(headNode.align, 'center', `${cover.label}/${count}p: headline must be centered`);

      // Cover must start flush near body top (NO vertical centering float!)
      const headlineSec = metrics.sections.find((s) => s.name === 'headline');
      assert.ok(metrics.coverAudit && headlineSec, `${cover.label}/${count}p: expected coverAudit and headline section`);
      assert.ok(metrics.coverAudit.frameRect.x < 100, `${cover.label}/${count}p: cover must be on LEFT (x=${metrics.coverAudit.frameRect.x})`);
      const bodyRuleY = headlineSec.bottom + 16;
      const topGap = metrics.coverAudit.frameRect.y - bodyRuleY;
      assert.ok(topGap >= 14 && topGap <= 28, `${cover.label}/${count}p: body topGap=${topGap} must be flush (<= 28px)`);
      assert.ok(1244 - (metrics.heroBottomY ?? 0) <= 24, `${cover.label}/${count}p: bodyBottomY=${metrics.heroBottomY} too far above footer`);
      assert.ok(drawImageCalls.length >= 1 && drawImageCalls[0].length === 9, `${cover.label}/${count}p: expected newsprint-toned 9-arg cover drawImage`);
      assert.ok(dotRadii.some((r) => Math.abs(r - 1.15) < 0.05), `${cover.label}/${count}p: expected dotted leaders`);

      // 2-part WINNER panel (#E6DAC2) with NO duplicate margin text
      const winnerPanel = fillRects.find((r) => r.color === '#E6DAC2' && r.x >= 510 && r.w >= 500 && r.h >= 140);
      assert.ok(winnerPanel, `${cover.label}/${count}p: expected 2-part #E6DAC2 WINNER panel`);
      const winnerLabel = drawnTexts.find((t) => t.text === 'WINNER');
      assert.ok(winnerLabel && winnerLabel.x >= 514 && winnerLabel.x < 824, `${cover.label}/${count}p: WINNER label must sit in left pane`);
      const bigScore = drawnTexts.find((t) => t.text === '150' && t.x >= 824);
      assert.ok(bigScore, `${cover.label}/${count}p: WINNER score must sit in right pane (>= 824)`);
      const winnerLeftMarginDup = drawnTexts.filter((t) => t.x >= 514 && t.x < 824 && t.y >= winnerPanel.y && t.y <= winnerPanel.y + winnerPanel.h && /pts ahead|pts lower/i.test(t.text));
      assert.equal(winnerLeftMarginDup.length, 0, `${cover.label}/${count}p: WINNER left pane must NOT duplicate margin`);

      // Solid 54x54 Drop Cap check
      const dropCap = fillRects.find((r) => r.color === '#221B15' && r.w === 54 && r.h === 54 && r.x >= 510);
      assert.ok(dropCap, `${cover.label}/${count}p: expected solid #221B15 54x54 drop cap`);
      assert.ok(dropCap.y - (winnerPanel.y + winnerPanel.h) <= 28, `${cover.label}/${count}p: winner->dispatch gap too large`);

      if (count <= 3) {
        // BRANCH 2 (Sparse Table): RUNNERS-UP inside right col, MATCH REPORT inside left col, SCORE SHARE flush to 1226
        const runnersLabel = drawnTexts.find((t) => t.text === 'RUNNERS-UP');
        assert.ok(runnersLabel && runnersLabel.x >= 514, `${cover.label}/${count}p: sparse RUNNERS-UP must sit inside right column`);
        const matchReport = drawnTexts.find((t) => t.text === 'MATCH REPORT');
        assert.ok(matchReport && matchReport.x < 200, `${cover.label}/${count}p: sparse left col must render MATCH REPORT`);
        const reportBox = fillRects.find((r) => r.color === '#E6DAC2' && r.x < 100 && r.w >= 400);
        assert.ok(reportBox && 1244 - (reportBox.y + reportBox.h) <= 40, `${cover.label}/${count}p: MATCH REPORT must finish flush near footer`);
        const scoreShare = drawnTexts.find((t) => t.text === 'SCORE SHARE');
        assert.ok(scoreShare && scoreShare.x >= 514, `${cover.label}/${count}p: sparse right col should render SCORE SHARE`);
      } else {
        // BRANCH 1 (Dense Table): Full-width RUNNERS-UP at bottom + MATCH LEDGER flush to runnersTopY
        const runnersLabel = drawnTexts.find((t) => t.text === 'RUNNERS-UP');
        assert.ok(runnersLabel && runnersLabel.x < 100, `${cover.label}/${count}p: dense RUNNERS-UP must be full-width left-anchored`);
        assert.equal(drawnTexts.filter((t) => t.text === 'TABLE AVG').length, 1, `${cover.label}/${count}p: expected TABLE AVG cell`);
        assert.equal(drawnTexts.filter((t) => t.text === 'SPREAD').length, 1, `${cover.label}/${count}p: expected SPREAD cell`);
        assert.equal(drawnTexts.filter((t) => t.text === 'PLAY').length, 1, `${cover.label}/${count}p: expected PLAY cell`);
        if (cover.img.naturalWidth >= cover.img.naturalHeight) {
          const editionDetails = drawnTexts.find((t) => t.text === 'EDITION DETAILS');
          assert.ok(editionDetails && editionDetails.x < 200, `${cover.label}/${count}p: square/landscape cover must render EDITION DETAILS on left`);
        }
        const ledgerDurationDup = drawnTexts.filter(
          (t) => t.text === 'DURATION' && t.x >= 510 && t.y >= winnerPanel.y + winnerPanel.h && t.y <= runnersLabel.y
        );
        assert.equal(ledgerDurationDup.length, 0, `${cover.label}/${count}p: MATCH LEDGER must NOT repeat DURATION`);
        if (count === 5) {
          const lowScoreCell = drawnTexts.find(
            (t) => t.text === 'LOW SCORE' && t.x >= 510 && t.y >= winnerPanel.y + winnerPanel.h && t.y <= runnersLabel.y
          );
          assert.ok(lowScoreCell, `${cover.label}/${count}p: 5p points MATCH LEDGER must render LOW SCORE`);
        }
        if (count >= 6) {
          const rankNodes = drawnTexts.filter((t) => t.y >= 960 && /^\d{2}$/.test(t.text));
          assert.ok(rankNodes.some((n) => n.x < 540), `${cover.label}/${count}p: expected left runner column`);
          assert.ok(rankNodes.some((n) => n.x >= 540), `${cover.label}/${count}p: expected right runner column`);
        }
      }
    }
  }
});

test('buildCoverFallbackCandidates & loadFirstCanvasImageSafe deduplicate and fall back from failed game.image to thumbnail', async () => {
  const candidates = buildCoverFallbackCandidates('  https://cf.geekdo-images.com/parks-full.jpg  ', [
    'https://cf.geekdo-images.com/parks-full.jpg',
    '',
    null,
    '  https://cf.geekdo-images.com/parks-thumb.jpg ',
    'https://cf.geekdo-images.com/parks-session-thumb.jpg',
    'https://cf.geekdo-images.com/parks-thumb.jpg',
  ]);
  assert.deepEqual(candidates, [
    'https://cf.geekdo-images.com/parks-full.jpg',
    'https://cf.geekdo-images.com/parks-thumb.jpg',
    'https://cf.geekdo-images.com/parks-session-thumb.jpg',
  ]);

  const attempted: string[] = [];
  const fakeThumb = { naturalWidth: 300, naturalHeight: 300 } as HTMLImageElement;
  const loaded = await loadFirstCanvasImageSafe(candidates, 5000, {}, async (url) => {
    attempted.push(url ?? '');
    return url === 'https://cf.geekdo-images.com/parks-thumb.jpg' ? fakeThumb : null;
  });
  assert.equal(loaded, fakeThumb);
  assert.deepEqual(attempted, [
    'https://cf.geekdo-images.com/parks-full.jpg',
    'https://cf.geekdo-images.com/parks-thumb.jpg',
  ]);

  const miss = await loadFirstCanvasImageSafe(['', null, 'https://broken.example/a.jpg'], 5000, {}, async () => null);
  assert.equal(miss, null);
});

test('Newspaper Share Card renders winner name(s) and VICTORY/WIN for win_only (1, 2, 3 winners) and unlocks lowestScoreWins Durian close/blowout lore', async () => {
  const { drawModernBroadsheet } = await import('./shareCardPrint');
  const { resolveGameLoreEditions } = await import('./shareCardGameLore');

  const mkCtx = () => {
    const texts: string[] = [];
    const ctx = {
      font: '400 20px "Newsreader"',
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      ellipse() {},
      rect() {},
      quadraticCurveTo() {},
      clip() {},
      fill() {},
      stroke() {},
      fillRect() {},
      strokeRect() {},
      clearRect() {},
      setLineDash() {},
      translate() {},
      rotate() {},
      scale() {},
      drawImage() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText(str: string) {
        const m = /(\d+(?:\.\d+)?)px/.exec(this.font);
        const px = m ? Number(m[1]) : 20;
        return {
          width: str.length * px * 0.52,
          actualBoundingBoxAscent: px * 0.78,
          actualBoundingBoxDescent: px * 0.22,
        };
      },
      fillText(str: string) {
        texts.push(String(str));
      },
      strokeText() {},
    };
    return { ctx: ctx as unknown as Parameters<typeof drawModernBroadsheet>[0], texts };
  };

  // 1. Single win_only winner (Skull)
  const winOnly1Session: PlaySession = {
    id: 'wo-1',
    status: 'completed',
    gameId: 'g-skull',
    gameName: 'Skull',
    gameThumbnail: '',
    scoringMode: 'win_only',
    datePlayed: '2026-12-25',
    createdAt: '2026-12-25T12:00:00Z',
    firstPlayerMethod: 'manual',
    winnerIds: ['p1'],
    winnerId: 'p1',
    players: [
      { playerId: 'p1', playerName: 'Heo', isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', isWinner: false },
      { playerId: 'p3', playerName: 'Anh Huy', isWinner: false },
    ],
  };
  const data1 = buildSessionShareCardData(winOnly1Session, { allSessions: [winOnly1Session], format: 'broadsheet' });
  const c1 = mkCtx();
  drawModernBroadsheet(c1.ctx, data1, null, false, []);
  assert.ok(c1.texts.includes('Heo'), '1-winner win_only Newspaper must render winner name Heo');
  assert.ok(c1.texts.includes('VICTORY'), '1-winner win_only Newspaper must render VICTORY');
  assert.equal(c1.texts.includes('TIE'), false, '1-winner win_only Newspaper must NEVER print TIE');
  assert.equal(c1.texts.includes('★'), false, '1-winner win_only Newspaper must NOT fall back to ★ badge');

  // 2. Two win_only co-winners (Secret Hitler / team win)
  const winOnly2Session: PlaySession = {
    ...winOnly1Session,
    id: 'wo-2',
    gameId: 'g-sh',
    gameName: 'Secret Hitler',
    winnerIds: ['p1', 'p2'],
    winnerId: 'p1',
    players: [
      { playerId: 'p1', playerName: 'Heo', isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', isWinner: true },
      { playerId: 'p3', playerName: 'Anh Huy', isWinner: false },
      { playerId: 'p4', playerName: 'Lộc', isWinner: false },
    ],
  };
  const data2 = buildSessionShareCardData(winOnly2Session, { allSessions: [winOnly2Session], format: 'broadsheet' });
  const c2 = mkCtx();
  drawModernBroadsheet(c2.ctx, data2, null, false, []);
  assert.ok(c2.texts.includes('Heo') && c2.texts.includes('Hằng'), '2-winner win_only Newspaper must render both winner names');
  assert.ok(c2.texts.includes('WIN'), '2-winner win_only Newspaper must render WIN');
  assert.equal(c2.texts.includes('TIE'), false, '2-winner win_only Newspaper must NEVER print TIE');

  // 3. Three win_only co-winners must show names in subtitle and WIN (not TIE)
  const winOnly3Session: PlaySession = {
    ...winOnly2Session,
    id: 'wo-3',
    winnerIds: ['p1', 'p2', 'p3'],
    players: [
      { playerId: 'p1', playerName: 'Heo', isWinner: true },
      { playerId: 'p2', playerName: 'Hằng', isWinner: true },
      { playerId: 'p3', playerName: 'Anh Huy', isWinner: true },
      { playerId: 'p4', playerName: 'Lộc', isWinner: false },
    ],
  };
  const data3 = buildSessionShareCardData(winOnly3Session, { allSessions: [winOnly3Session], format: 'broadsheet' });
  const c3 = mkCtx();
  drawModernBroadsheet(c3.ctx, data3, null, false, []);
  assert.ok(c3.texts.some((t) => t.includes('Heo') && t.includes('Hằng')), '3-winner win_only Newspaper must list winner names');
  assert.ok(c3.texts.includes('WIN'), '3-winner win_only Newspaper must render WIN');
  assert.equal(c3.texts.includes('TIE'), false, '3-winner win_only Newspaper must NEVER print TIE');

  // 4. Durian lowestScoreWins unlocks close & blowout game lore even when desk === 'lowest'
  const durianClose = resolveGameLoreEditions({
    gameBggId: '307963',
    gameTitle: 'Durian',
    desk: 'lowest',
    mode: 'points',
    winnersCount: 1,
    activeContexts: [],
    isClose: true,
    isBlowout: false,
  });
  assert.equal(durianClose[0]?.id, 'lore-durian-03');

  const durianBlowout = resolveGameLoreEditions({
    gameBggId: '307963',
    gameTitle: 'Durian',
    desk: 'lowest',
    mode: 'points',
    winnersCount: 1,
    activeContexts: [],
    isClose: false,
    isBlowout: true,
  });
  assert.equal(durianBlowout[0]?.id, 'lore-durian-02');
});
