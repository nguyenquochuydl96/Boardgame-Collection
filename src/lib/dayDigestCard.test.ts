import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardGame, PlaySession, Player } from '../types';
import {
  DAY_DIGEST_TEMPLATES,
  MAX_DAY_DIGEST_HEADLINE,
  MAX_DAY_DIGEST_LINEUP,
  MAX_DAY_DIGEST_NOTE,
  buildDayDigestData,
  groupSessionsByLocalDay,
  isEligibleDayDigestSession,
  listEligibleDayDigestDays,
  normalizeDayDigestStyle,
  type DayDigestStyle,
} from './dayDigestCard';
import { drawDayDigest, drawDayDigestByStyle } from './dayDigestRenderer';
import {
  GAME_MUSIC_OVERRIDES,
  GAME_THEME_MAP,
  THEME_MUSIC_POOLS,
  getAllCuratedMusic,
  musicTrackKey,
  type MusicEntry,
} from './shareCardMusic';
import { H, W, type Ink } from './shareCardPrint';
import { toLocalCalendarDate } from './utils';

const makeGame = (id: string, name: string, overrides: Partial<BoardGame> = {}): BoardGame => ({
  id,
  name,
  thumbnail: '',
  image: '',
  description: '',
  minPlayers: 2,
  maxPlayers: 5,
  playingTime: 60,
  yearPublished: 2024,
  status: 'own',
  addedDate: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const makeSession = (
  id: string,
  gameId: string,
  gameName: string,
  datePlayed: string,
  players: PlaySession['players'],
  overrides: Partial<PlaySession> = {}
): PlaySession => ({
  id,
  gameId,
  gameName,
  gameThumbnail: '',
  datePlayed,
  players,
  firstPlayerMethod: 'manual',
  createdAt: datePlayed,
  ...overrides,
});

const PLAYERS: Player[] = [
  { id: 'p1', name: 'Hằng', color: '#E5734F', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'p2', name: 'Huy', color: '#588157', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'p3', name: 'Minh Khôi', color: '#4A7C9D', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'p4', name: 'Phương Thảo', color: '#DDA15E', createdAt: '2026-01-01T00:00:00.000Z' },
];

test('dayDigest eligibility: requires >= 2 completed sessions and excludes drafts, in-progress, and pending results', () => {
  const sCompleted = makeSession('s1', 'g1', 'Ark Nova', '2026-12-07', [
    { playerId: 'p1', playerName: 'Hằng', score: 92, isWinner: true },
    { playerId: 'p2', playerName: 'Huy', score: 80, isWinner: false },
  ]);
  const sDraft = makeSession(
    's2',
    'g2',
    'Azul',
    '2026-12-07',
    [
      { playerId: 'p1', playerName: 'Hằng', score: 55, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 42, isWinner: false },
    ],
    { status: 'draft' as PlaySession['status'] }
  );
  const sInProgress = makeSession(
    's3',
    'g3',
    'Splendor',
    '2026-12-07',
    [
      { playerId: 'p1', playerName: 'Hằng', score: 15, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 12, isWinner: false },
    ],
    { status: 'in_progress' }
  );
  const sPending = makeSession('s4', 'g4', 'Cascadia', '2026-12-07', [
    { playerId: 'p1', playerName: 'Hằng', isWinner: false },
    { playerId: 'p2', playerName: 'Huy', isWinner: false },
  ]);

  assert.equal(isEligibleDayDigestSession(sCompleted), true);
  assert.equal(isEligibleDayDigestSession(sDraft), false);
  assert.equal(isEligibleDayDigestSession(sInProgress), false);
  assert.equal(isEligibleDayDigestSession(sPending), false);

  // Only 1 completed session + 3 non-completed -> must return null
  assert.equal(buildDayDigestData('2026-12-07', [sCompleted, sDraft, sInProgress, sPending]), null);
  assert.equal(buildDayDigestData('2026-12-07', [sCompleted]), null);
  assert.equal(buildDayDigestData('2026-12-07', []), null);
});

test('dayDigest local-calendar grouping respects local timezone (UTC+7 safe across midnight)', () => {
  // 2026-12-06T17:30:00.000Z is 2026-12-07 00:30 in Asia/Ho_Chi_Minh (UTC+7), but 2026-12-06 in UTC
  const lateUtc = makeSession('s1', 'g1', 'Cascadia', '2026-12-06T17:30:00.000Z', [
    { playerId: 'p1', playerName: 'Hằng', score: 85, isWinner: true },
    { playerId: 'p2', playerName: 'Huy', score: 78, isWinner: false },
  ]);
  const morningUtc = makeSession('s2', 'g2', 'Azul', '2026-12-07T02:15:00.000Z', [
    { playerId: 'p1', playerName: 'Hằng', score: 62, isWinner: false },
    { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: true },
  ]);

  const grouped = groupSessionsByLocalDay([morningUtc, lateUtc]);
  const key1 = toLocalCalendarDate(lateUtc.datePlayed);
  const key2 = toLocalCalendarDate(morningUtc.datePlayed);

  assert.ok(key1);
  assert.ok(key2);

  if (process.env.TZ === 'Asia/Ho_Chi_Minh') {
    assert.equal(key1, '2026-12-07');
    assert.equal(key2, '2026-12-07');
    assert.equal(grouped.get('2026-12-07')?.length, 2);
    const digest = buildDayDigestData('2026-12-07', [morningUtc, lateUtc]);
    assert.ok(digest);
    assert.equal(digest.dateKey, '2026-12-07');
    assert.equal(digest.totalGames, 2);
    // Chronological ascending order by createdAt
    assert.equal(digest.lineup[0].sessionId, 's1');
    assert.equal(digest.lineup[1].sessionId, 's2');
  } else if (key1 === key2) {
    assert.equal(grouped.get(key1)?.length, 2);
  } else {
    assert.equal(grouped.get(key1)?.length, 1);
    assert.equal(grouped.get(key2)?.length, 1);
    assert.equal(buildDayDigestData(key2, [morningUtc, lateUtc]), null);
  }
});

test('dayDigest MVP calculation covers single MVP (sweep), Co-MVPs, Shared Crown (3-way tie), and Co-op record', () => {
  // 1. Single MVP / Sweep (2 of 3 competitive games)
  const sweepSessions = [
    makeSession('s1', 'g1', 'Ark Nova', '2026-12-07', [
      { playerId: 'p1', playerName: 'Hằng', score: 110, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 85, isWinner: false },
    ], { createdAt: '2026-12-07T08:00:00Z' }),
    makeSession('s2', 'g2', 'Everdell', '2026-12-07', [
      { playerId: 'p1', playerName: 'Hằng', score: 74, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 52, isWinner: false },
    ], { createdAt: '2026-12-07T10:00:00Z' }),
    makeSession('s3', 'g3', 'Azul', '2026-12-07', [
      { playerId: 'p1', playerName: 'Hằng', score: 48, isWinner: false },
      { playerId: 'p2', playerName: 'Huy', score: 66, isWinner: true },
    ], { createdAt: '2026-12-07T12:00:00Z' }),
  ];
  const sweep = buildDayDigestData('2026-12-07', sweepSessions, { players: PLAYERS });
  assert.ok(sweep);
  assert.equal(sweep.archetype, 'sweep');
  assert.equal(sweep.mvpBox.label, 'MVP OF THE DAY');
  assert.equal(sweep.mvpBox.value, 'Hằng');
  assert.equal(sweep.mvpBox.subtext, '2 of 3 games');
  assert.equal(sweep.durationFormatted, undefined); // omitted when no duration recorded

  // 2. Co-MVPs (2-way tie)
  const coMvpSessions = [
    makeSession('c1', 'g1', 'Cascadia', '2026-12-08', [
      { playerId: 'p1', playerName: 'Hằng', score: 90, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
    ]),
    makeSession('c2', 'g2', 'Splendor', '2026-12-08', [
      { playerId: 'p1', playerName: 'Hằng', score: 12, isWinner: false },
      { playerId: 'p2', playerName: 'Huy', score: 17, isWinner: true },
    ]),
  ];
  const coMvp = buildDayDigestData('2026-12-08', coMvpSessions, { players: PLAYERS });
  assert.ok(coMvp);
  assert.equal(coMvp.archetype, 'split');
  assert.equal(coMvp.mvpBox.label, 'CO-MVPS');
  assert.equal(coMvp.mvpBox.value, 'Hằng & Huy');
  assert.equal(coMvp.mvpBox.subtext, '1 win each');

  // 3. Shared Crown (3-way tie)
  const threeWaySessions = [
    makeSession('t1', 'g1', 'Azul', '2026-12-09', [
      { playerId: 'p1', playerName: 'Hằng', score: 60, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 45, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 40, isWinner: false },
    ]),
    makeSession('t2', 'g1', 'Azul', '2026-12-09', [
      { playerId: 'p1', playerName: 'Hằng', score: 40, isWinner: false },
      { playerId: 'p2', playerName: 'Huy', score: 65, isWinner: true },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 45, isWinner: false },
    ]),
    makeSession('t3', 'g1', 'Azul', '2026-12-09', [
      { playerId: 'p1', playerName: 'Hằng', score: 42, isWinner: false },
      { playerId: 'p2', playerName: 'Huy', score: 44, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 70, isWinner: true },
    ]),
  ];
  const threeWay = buildDayDigestData('2026-12-09', threeWaySessions, { players: PLAYERS });
  assert.ok(threeWay);
  assert.equal(threeWay.mvpBox.label, 'SHARED CROWN');
  assert.equal(threeWay.mvpBox.value, '3-Way Tie');

  // 4. Co-op Only Day
  const coopGames = [
    makeGame('gc1', 'Spirit Island', { scoringMode: 'coop' }),
    makeGame('gc2', 'Pandemic', { scoringMode: 'coop' }),
  ];
  const coopSessions = [
    makeSession('co1', 'gc1', 'Spirit Island', '2026-12-10', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: true },
      { playerId: 'p2', playerName: 'Huy', isWinner: true },
    ], { isCoop: true, coopOutcome: 'won' }),
    makeSession('co2', 'gc2', 'Pandemic', '2026-12-10', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: false },
      { playerId: 'p2', playerName: 'Huy', isWinner: false },
    ], { isCoop: true, coopOutcome: 'lost' }),
  ];
  const coopDigest = buildDayDigestData('2026-12-10', coopSessions, { games: coopGames, players: PLAYERS });
  assert.ok(coopDigest);
  assert.equal(coopDigest.archetype, 'coop');
  assert.equal(coopDigest.mvpBox.label, 'CO-OP RECORD');
  assert.equal(coopDigest.mvpBox.value, '1/2 WON');
});

test('dayDigest highlight follows strict priority: Closest Finish > Longest Table >= 60m > Cellar Regular >= 2x > Shelf Variety / Rematch', () => {
  // Priority 1: Closest Finish wins even if there is also a 95m game and a 2x cellar regular
  const allSignals = [
    makeSession('h1', 'g1', 'Ark Nova', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', score: 100, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 98, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 45, isWinner: false },
    ], { durationMinutes: 95 }),
    makeSession('h2', 'g2', 'Wingspan', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', score: 88, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 40, isWinner: false },
    ], { durationMinutes: 65 }),
  ];
  const p1 = buildDayDigestData('2026-12-11', allSignals);
  assert.ok(p1);
  assert.equal(p1.highlightBox.label, 'CLOSEST FINISH');
  assert.equal(p1.highlightBox.value, 'Ark Nova');
  assert.equal(p1.highlightBox.subtext, 'Decided by 2 pts');

  // Priority 2: No close finish (big margins) -> Longest Table (>= 60m) beats Cellar Regular
  const noClose = [
    makeSession('h3', 'g1', 'Terraforming Mars', '2026-12-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 110, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 45, isWinner: false },
    ], { durationMinutes: 120 }),
    makeSession('h4', 'g2', 'Everdell', '2026-12-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 85, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 60, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 35, isWinner: false },
    ], { durationMinutes: 55 }),
  ];
  const p2 = buildDayDigestData('2026-12-12', noClose);
  assert.ok(p2);
  assert.equal(p2.highlightBox.label, 'LONGEST TABLE');
  assert.equal(p2.highlightBox.value, 'Terraforming Mars');

  // Priority 3: No close finish & all < 60m -> Cellar Regular (>= 2x on >= 3P tables)
  const cellarOnly = [
    makeSession('h5', 'g1', 'Azul', '2026-12-13', [
      { playerId: 'p1', playerName: 'Hằng', score: 85, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 62, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 30, isWinner: false },
    ], { durationMinutes: 35 }),
    makeSession('h6', 'g2', 'Splendor', '2026-12-13', [
      { playerId: 'p2', playerName: 'Huy', score: 21, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 15, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 7, isWinner: false },
    ], { durationMinutes: 30 }),
  ];
  const p3 = buildDayDigestData('2026-12-13', cellarOnly);
  assert.ok(p3);
  assert.equal(p3.highlightBox.label, 'CELLAR REGULAR');
  assert.equal(p3.highlightBox.value, 'Minh Khôi');

  // Priority 4a: Shelf Variety (2P games, big margins, < 60m, 2 distinct games)
  const varietyOnly = [
    makeSession('h7', 'g1', 'Patchwork', '2026-12-14', [
      { playerId: 'p1', playerName: 'Hằng', score: 35, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 10, isWinner: false },
    ], { durationMinutes: 25 }),
    makeSession('h8', 'g2', '7 Wonders Duel', '2026-12-14', [
      { playerId: 'p1', playerName: 'Hằng', score: 75, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 45, isWinner: false },
    ], { durationMinutes: 35 }),
  ];
  const p4a = buildDayDigestData('2026-12-14', varietyOnly);
  assert.ok(p4a);
  assert.equal(p4a.highlightBox.label, 'SHELF VARIETY');

  // Priority 4b: Rematch Run (same box repeated)
  const rematchOnly = [
    makeSession('h9', 'g1', '7 Wonders Duel', '2026-12-15', [
      { playerId: 'p1', playerName: 'Hằng', score: 80, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 50, isWinner: false },
    ], { durationMinutes: 30 }),
    makeSession('h10', 'g1', '7 Wonders Duel', '2026-12-15', [
      { playerId: 'p2', playerName: 'Huy', score: 82, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 51, isWinner: false },
    ], { durationMinutes: 30 }),
  ];
  const p4b = buildDayDigestData('2026-12-15', rematchOnly);
  assert.ok(p4b);
  assert.equal(p4b.highlightBox.label, 'REMATCH RUN');
});

test('dayDigest caps lineup at 5 rows and reports overflowCount for 6+ game marathon days', () => {
  const games = [
    makeGame('g1', 'Azul'),
    makeGame('g2', 'Cascadia'),
    makeGame('g3', 'Everdell'),
    makeGame('g4', 'Ark Nova'),
    makeGame('g5', 'Heat: Pedal to the Metal'),
    makeGame('g6', 'Scout'),
    makeGame('g7', 'Splendor'),
  ];
  const marathonSessions = games.map((g, i) =>
    makeSession(
      `m${i + 1}`,
      g.id,
      g.name,
      '2026-12-16',
      [
        { playerId: i % 2 === 0 ? 'p1' : 'p2', playerName: i % 2 === 0 ? 'Hằng' : 'Huy', score: 70 + i, isWinner: true },
        { playerId: i % 2 === 0 ? 'p2' : 'p1', playerName: i % 2 === 0 ? 'Huy' : 'Hằng', score: 50, isWinner: false },
      ],
      { durationMinutes: 40, createdAt: `2026-12-16T0${i + 1}:00:00Z` }
    )
  );

  const digest = buildDayDigestData('2026-12-16', marathonSessions, { games, players: PLAYERS });
  assert.ok(digest);
  assert.equal(digest.archetype, 'marathon');
  assert.equal(digest.totalGames, 7);
  assert.equal(digest.lineup.length, MAX_DAY_DIGEST_LINEUP);
  assert.equal(digest.overflowCount, 2);
  assert.equal(digest.durationFormatted, '4h 40m');
});

test('dayDigest editorial templates obey hygiene rules (zero gender pronouns, zero time-of-day words, clean placeholders)', () => {
  assert.ok(DAY_DIGEST_TEMPLATES.length >= 15);
  const pronounRegex = /\b(he|she|him|her|his|hers)\b/i;
  const timeOfDayRegex = /\b(tonight|last night|after dark|morning|afternoon|evening|midnight|\d+\s*(am|pm))\b/i;

  for (const tpl of DAY_DIGEST_TEMPLATES) {
    assert.equal(pronounRegex.test(tpl.headline), false, `Gender pronoun in headline: ${tpl.id}`);
    assert.equal(pronounRegex.test(tpl.commentary), false, `Gender pronoun in commentary: ${tpl.id}`);
    assert.equal(timeOfDayRegex.test(tpl.headline), false, `Time-of-day word in headline: ${tpl.id}`);
    assert.equal(timeOfDayRegex.test(tpl.commentary), false, `Time-of-day word in commentary: ${tpl.id}`);
  }
});

test('dayDigest ending soundtrack ONLY selects verified tracks from shareCardMusic.ts and supports cycling + showMusic toggle', () => {
  const verifiedKeys = new Set(getAllCuratedMusic().map((entry) => musicTrackKey(entry)));

  const coopLostGames = [makeGame('gl1', 'Spirit Island', { scoringMode: 'coop' })];
  const scenarios: Array<{ date: string; sessions: PlaySession[]; games?: BoardGame[] }> = [
    // sweep
    {
      date: '2026-12-01',
      sessions: [
        makeSession('a1', 'g1', 'Ark Nova', '2026-12-01', [
          { playerId: 'p1', playerName: 'Hằng', score: 110, isWinner: true },
          { playerId: 'p2', playerName: 'Huy', score: 75, isWinner: false },
        ]),
        makeSession('a2', 'g2', 'Everdell', '2026-12-01', [
          { playerId: 'p1', playerName: 'Hằng', score: 80, isWinner: true },
          { playerId: 'p2', playerName: 'Huy', score: 50, isWinner: false },
        ]),
      ],
    },
    // split
    {
      date: '2026-12-02',
      sessions: [
        makeSession('b1', 'g1', 'Cascadia', '2026-12-02', [
          { playerId: 'p1', playerName: 'Hằng', score: 85, isWinner: true },
          { playerId: 'p2', playerName: 'Huy', score: 82, isWinner: false },
        ]),
        makeSession('b2', 'g2', 'Azul', '2026-12-02', [
          { playerId: 'p2', playerName: 'Huy', score: 66, isWinner: true },
          { playerId: 'p1', playerName: 'Hằng', score: 64, isWinner: false },
        ]),
      ],
    },
    // coop lost all
    {
      date: '2026-12-03',
      games: coopLostGames,
      sessions: [
        makeSession('c1', 'gl1', 'Spirit Island', '2026-12-03', [
          { playerId: 'p1', playerName: 'Hằng', isWinner: false },
          { playerId: 'p2', playerName: 'Huy', isWinner: false },
        ], { isCoop: true, coopOutcome: 'lost' }),
        makeSession('c2', 'gl1', 'Spirit Island', '2026-12-03', [
          { playerId: 'p1', playerName: 'Hằng', isWinner: false },
          { playerId: 'p2', playerName: 'Huy', isWinner: false },
        ], { isCoop: true, coopOutcome: 'lost' }),
      ],
    },
  ];

  for (const sc of scenarios) {
    const seenForScenario = new Set<string>();
    for (let seed = 0; seed < 12; seed += 1) {
      const digest = buildDayDigestData(sc.date, sc.sessions, {
        games: sc.games,
        trackSeed: seed,
        storySeed: seed,
      });
      assert.ok(digest);
      assert.equal(
        verifiedKeys.has(digest.musicKey),
        true,
        `Track not found in shareCardMusic.ts: ${digest.musicKey}`
      );
      seenForScenario.add(digest.musicKey);
      assert.equal(/\{[^}]+\}/.test(digest.headline), false, `Uninterpolated placeholder: ${digest.headline}`);
      assert.equal(/\{[^}]+\}/.test(digest.commentary), false, `Uninterpolated placeholder: ${digest.commentary}`);
    }
    assert.ok(seenForScenario.size >= 2, `trackSeed should cycle through multiple curated tracks for ${sc.date}`);
  }

  // Music toggle & custom inputs clamping + Vietnamese preservation
  const customNote = 'Tối thứ 7 cháy hết mình, hẹn tuần sau phục thù! '.repeat(5);
  const customHeadline = 'Đêm Đại Chiến Nhà Heo '.repeat(10);
  const dCustom = buildDayDigestData(scenarios[0].date, scenarios[0].sessions, {
    showMusic: false,
    customHeadline,
    customClosingNote: customNote,
  });
  assert.ok(dCustom);
  assert.equal(dCustom.showMusic, false);
  assert.ok(Array.from(dCustom.headline).length <= MAX_DAY_DIGEST_HEADLINE);
  assert.ok(dCustom.headline.startsWith('Đêm Đại Chiến Nhà Heo'));
  assert.ok(dCustom.customClosingNote && Array.from(dCustom.customClosingNote).length <= MAX_DAY_DIGEST_NOTE);
  assert.ok(dCustom.customClosingNote?.startsWith('Tối thứ 7 cháy hết mình'));
});

function createInstrumentedCanvasContext() {
  const violations: string[] = [];
  const usedFonts: string[] = [];
  const drawImageCalls: Array<{ sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number }> = [];
  let currentFont = '400 24px Georgia';

  const parseFontSize = (f: string) => {
    const match = /(\d+(?:\.\d+)?)px/.exec(f);
    return match ? Number(match[1]) : 24;
  };

  const ctx = {
    canvas: { width: W, height: H },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    lineCap: 'butt' as CanvasLineCap,
    lineJoin: 'miter' as CanvasLineJoin,
    shadowColor: '',
    shadowBlur: 0,
    letterSpacing: '0px',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high' as ImageSmoothingQuality,
    get font() {
      return currentFont;
    },
    set font(v: string) {
      currentFont = v;
      usedFonts.push(v);
    },
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    clip() {},
    translate() {},
    rotate() {},
    scale() {},
    stroke() {},
    fill() {},
    setLineDash() {},
    createPattern() {
      return null;
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      const size = parseFontSize(currentFont);
      const isMast = currentFont.includes('Montserrat');
      const factor = isMast ? 0.85 : 0.56;
      const w = Array.from(text).length * size * factor;
      return {
        width: w,
        actualBoundingBoxAscent: isMast ? size * 0.72 : size * 0.78,
        actualBoundingBoxDescent: isMast ? size * 0.02 : size * 0.22,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: w,
      } as TextMetrics;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      if (w < 3 && h < 3) return; // skip 1-2px newsprint paper grain speckles
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        violations.push(`fillRect out of bounds: (${x}, ${y}, ${w}, ${h})`);
      }
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
        violations.push(`strokeRect out of bounds: (${x}, ${y}, ${w}, ${h})`);
      }
    },
    fillText(text: string, x: number, y: number) {
      const size = parseFontSize(currentFont);
      const textW = text.length * size * 0.56;
      let left = x;
      let right = x + textW;
      if (ctx.textAlign === 'center') {
        left = x - textW / 2;
        right = x + textW / 2;
      } else if (ctx.textAlign === 'right') {
        left = x - textW;
        right = x;
      }
      const top = y - size * 0.85;
      const bottom = y + size * 0.25;
      if (left < -4 || right > W + 4 || top < -2 || bottom > H + 2) {
        violations.push(`fillText "${text.slice(0, 32)}" out of bounds: [${left.toFixed(1)}..${right.toFixed(1)}, ${top.toFixed(1)}..${bottom.toFixed(1)}]`);
      }
    },
    drawImage(...args: unknown[]) {
      if (args.length === 9) {
        const [, sx, sy, sw, sh, dx, dy, dw, dh] = args as [unknown, number, number, number, number, number, number, number, number];
        drawImageCalls.push({ sx, sy, sw, sh, dx, dy, dw, dh });
        if (dx < 0 || dy < 0 || dx + dw > W || dy + dh > H) {
          violations.push(`drawImage(9) out of bounds: (${dx}, ${dy}, ${dw}, ${dh})`);
        }
      } else if (args.length === 5) {
        const [, dx, dy, dw, dh] = args as [unknown, number, number, number, number];
        if (dx < 0 || dy < 0 || dx + dw > W || dy + dh > H) {
          violations.push(`drawImage(5) out of bounds: (${dx}, ${dy}, ${dw}, ${dh})`);
        }
      }
    },
  };

  return { ctx: ctx as unknown as Ink, violations, usedFonts, drawImageCalls };
}

test('drawDayDigest keeps all text and shapes within 1080x1350 bounds on 2-game, 6-game marathon, and photo-crop days', () => {
  // Case A: 2-game day with offline fallback plaques (no images loaded)
  const twoGameDay = buildDayDigestData(
    '2026-12-07',
    [
      makeSession('s1', 'g1', 'Ark Nova', '2026-12-07', [
        { playerId: 'p1', playerName: 'Hằng', score: 108, isWinner: true },
        { playerId: 'p2', playerName: 'Huy', score: 106, isWinner: false },
      ], { durationMinutes: 115, location: 'Nhà Heo' }),
      makeSession('s2', 'g2', 'Everdell: Silverfrost', '2026-12-07', [
        { playerId: 'p2', playerName: 'Huy', score: 78, isWinner: true },
        { playerId: 'p1', playerName: 'Hằng', score: 72, isWinner: false },
      ], { durationMinutes: 75, location: 'Nhà Heo' }),
    ],
    { players: PLAYERS }
  );
  assert.ok(twoGameDay);

  const mockA = createInstrumentedCanvasContext();
  drawDayDigest(mockA.ctx, twoGameDay, { tablePhoto: null, covers: [] });
  assert.deepEqual(mockA.violations, []);

  // Case B: 6-game marathon with long Vietnamese names, custom closing note, and soundtrack
  const marathonSessions = Array.from({ length: 6 }, (_, i) =>
    makeSession(
      `mar-${i + 1}`,
      `gm-${i + 1}`,
      `Tựa Game Siêu Dài Số ${i + 1}: Cuộc Phiêu Lưu Xuyên Đại Dương`,
      '2026-12-18',
      [
        { playerId: 'p3', playerName: 'Nguyễn Minh Khôi Hoàng', score: 120 + i, isWinner: true },
        { playerId: 'p4', playerName: 'Đặng Thị Phương Thảo', score: 118 + i, isWinner: false },
        { playerId: 'p1', playerName: 'Hằng', score: 90, isWinner: false },
      ],
      { durationMinutes: 65, location: 'Quán Cà Phê Boardgame Quận 1', createdAt: `2026-12-18T0${i + 1}:00:00Z` }
    )
  );
  const sixGameDay = buildDayDigestData('2026-12-18', marathonSessions, {
    customClosingNote: 'Tối thứ 7 cháy hết mình với 6 kèo liên tiếp, hẹn tuần sau cả nhóm phục thù Ark Nova và Everdell!',
    showMusic: true,
  });
  assert.ok(sixGameDay);
  assert.equal(sixGameDay.lineup.length, 5);
  assert.equal(sixGameDay.overflowCount, 1);

  const mockB = createInstrumentedCanvasContext();
  drawDayDigest(mockB.ctx, sixGameDay, { tablePhoto: null, covers: [] });
  assert.deepEqual(mockB.violations, []);

  // Case C: Photo mode aspect-preserving central crop check (0% stretch distortion)
  const photoSessions = [
    makeSession('ph1', 'g1', 'Cascadia', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 94, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 88, isWinner: false },
    ], { photos: ['https://example.com/p1.jpg', 'https://example.com/p2.jpg'] }),
    makeSession('ph2', 'g2', 'Azul', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 71, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 69, isWinner: false },
    ]),
  ];
  const photoDay = buildDayDigestData('2026-12-19', photoSessions, { visualMode: 'photo', photoIndex: 1 });
  assert.ok(photoDay);
  assert.equal(photoDay.visualMode, 'photo');
  assert.equal(photoDay.selectedPhotoIndex, 1);

  const mockPhoto = { naturalWidth: 1600, naturalHeight: 1200 } as unknown as HTMLImageElement;
  const mockC = createInstrumentedCanvasContext();
  drawDayDigest(mockC.ctx, photoDay, { tablePhoto: mockPhoto, covers: [] });
  assert.deepEqual(mockC.violations, []);
  assert.equal(mockC.drawImageCalls.length, 1);
  const call = mockC.drawImageCalls[0];
  const srcRatio = call.sw / call.sh;
  const dstRatio = call.dw / call.dh;
  assert.ok(Math.abs(srcRatio - dstRatio) < 0.02, `Expected aspect-preserving crop, got src=${srcRatio} vs dst=${dstRatio}`);
});

test('listEligibleDayDigestDays filters >= 2 completed plays, sorts newest -> oldest, and resolves primary location', () => {
  const sessions: PlaySession[] = [
    // Eligible day 1 (older)
    makeSession('o1', 'g1', 'Ark Nova', '2026-10-05', [
      { playerId: 'p1', playerName: 'Hằng', score: 100, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 90, isWinner: false },
    ], { location: 'café heO' }),
    makeSession('o2', 'g2', 'Cascadia', '2026-10-05', [
      { playerId: 'p2', playerName: 'Huy', score: 85, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 82, isWinner: false },
    ], { location: 'Café Heo' }),

    // Non-eligible: only 1 completed + 1 draft
    makeSession('s1', 'g1', 'Azul', '2026-11-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 50, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 45, isWinner: false },
    ]),
    makeSession('s2', 'g2', 'Splendor', '2026-11-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 15, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 12, isWinner: false },
    ], { status: 'draft' as PlaySession['status'] }),

    // Eligible day 2 (newer, repeat title -> 3 plays, 2 unique boxes)
    makeSession('n1', 'g3', 'Everdell', '2026-12-09', [
      { playerId: 'p1', playerName: 'Hằng', score: 77, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
    ], { location: 'Nhà Heo' }),
    makeSession('n2', 'g3', 'Everdell', '2026-12-09', [
      { playerId: 'p1', playerName: 'Hằng', score: 81, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 74, isWinner: false },
    ], { location: 'Nhà Heo' }),
    makeSession('n3', 'g4', 'Scout', '2026-12-09', [
      { playerId: 'p2', playerName: 'Huy', score: 25, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 20, isWinner: false },
    ]),
  ];

  const days = listEligibleDayDigestDays(sessions, undefined, [
    { id: 'loc1', name: 'Café Heo', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'loc2', name: 'Nhà Heo', createdAt: '2026-01-01T00:00:00.000Z' },
  ]);

  assert.equal(days.length, 2);
  assert.deepEqual(days[0], {
    dateKey: '2026-12-09',
    dateFormatted: 'Dec 9, 2026',
    totalGames: 3,
    uniqueGamesCount: 2,
    primaryLocation: 'Nhà Heo',
  });
  assert.deepEqual(days[1], {
    dateKey: '2026-10-05',
    dateFormatted: 'Oct 5, 2026',
    totalGames: 2,
    uniqueGamesCount: 2,
    primaryLocation: 'Café Heo',
  });

  // Timezone safety: midnight rollover in UTC+7 merges onto same local day
  const utcRollover = listEligibleDayDigestDays([
    makeSession('t1', 'g1', 'Cascadia', '2026-12-06T17:30:00.000Z', [
      { playerId: 'p1', playerName: 'Hằng', score: 80, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
    ]),
    makeSession('t2', 'g2', 'Azul', '2026-12-07T02:00:00.000Z', [
      { playerId: 'p2', playerName: 'Huy', score: 65, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 60, isWinner: false },
    ]),
  ]);
  const k1 = toLocalCalendarDate('2026-12-06T17:30:00.000Z');
  const k2 = toLocalCalendarDate('2026-12-07T02:00:00.000Z');
  if (process.env.TZ === 'Asia/Ho_Chi_Minh') {
    assert.equal(utcRollover.length, 1);
    assert.equal(utcRollover[0].dateKey, '2026-12-07');
  } else if (k1 === k2) {
    assert.equal(utcRollover.length, 1);
    assert.equal(utcRollover[0].dateKey, k1);
  } else {
    assert.equal(utcRollover.length, 0);
  }
});

test('dayDigest resolves mvpHonourees for 1 MVP and 2 Co-MVPs, and leaves [] for 3+ Way Tie or Co-op', () => {
  const customPlayers: Player[] = [
    { id: 'p1', name: 'Hằng', color: '#E5734F', avatar: '🦊', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'p2', name: 'Minh Khôi', color: '#588157', avatar: '🎲', avatarIsDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'p3', name: 'Phương Thảo', color: '#4A7C9D', avatar: 'https://example.com/thao.png', createdAt: '2026-01-01T00:00:00.000Z' },
  ];

  // 1 MVP (avatar emoji preserved)
  const singleMvp = buildDayDigestData(
    '2026-12-01',
    [
      makeSession('m1', 'g1', 'Cascadia', '2026-12-01', [
        { playerId: 'p1', playerName: 'Hằng', score: 90, isWinner: true },
        { playerId: 'p2', playerName: 'Minh Khôi', score: 80, isWinner: false },
      ]),
      makeSession('m2', 'g2', 'Azul', '2026-12-01', [
        { playerId: 'p1', playerName: 'Hằng', score: 70, isWinner: true },
        { playerId: 'p2', playerName: 'Minh Khôi', score: 65, isWinner: false },
      ]),
    ],
    { players: customPlayers }
  );
  assert.ok(singleMvp);
  assert.equal(singleMvp.mvpHonourees.length, 1);
  assert.equal(singleMvp.mvpHonourees[0].avatarEmoji, '🦊');
  assert.equal(singleMvp.mvpHonourees[0].monogram, 'H');

  // 2 Co-MVPs (avatarIsDefault omits emoji and uses monogram; URL preserved)
  const coMvps = buildDayDigestData(
    '2026-12-02',
    [
      makeSession('c1', 'g1', 'Cascadia', '2026-12-02', [
        { playerId: 'p2', playerName: 'Minh Khôi', score: 90, isWinner: true },
        { playerId: 'p3', playerName: 'Phương Thảo', score: 80, isWinner: false },
      ]),
      makeSession('c2', 'g2', 'Azul', '2026-12-02', [
        { playerId: 'p3', playerName: 'Phương Thảo', score: 75, isWinner: true },
        { playerId: 'p2', playerName: 'Minh Khôi', score: 65, isWinner: false },
      ]),
    ],
    { players: customPlayers }
  );
  assert.ok(coMvps);
  assert.equal(coMvps.mvpHonourees.length, 2);
  assert.equal(coMvps.mvpHonourees[0].avatarEmoji, undefined);
  assert.equal(coMvps.mvpHonourees[0].monogram, 'MK');
  assert.equal(coMvps.mvpHonourees[1].avatarUrl, 'https://example.com/thao.png');

  // 3-Way Tie -> []
  const threeWay = buildDayDigestData(
    '2026-12-03',
    [
      makeSession('t1', 'g1', 'Game 1', '2026-12-03', [
        { playerId: 'p1', playerName: 'Hằng', isWinner: true },
        { playerId: 'p2', playerName: 'Minh Khôi', isWinner: false },
      ], { scoringMode: 'win_only' }),
      makeSession('t2', 'g2', 'Game 2', '2026-12-03', [
        { playerId: 'p2', playerName: 'Minh Khôi', isWinner: true },
        { playerId: 'p3', playerName: 'Phương Thảo', isWinner: false },
      ], { scoringMode: 'win_only' }),
      makeSession('t3', 'g3', 'Game 3', '2026-12-03', [
        { playerId: 'p3', playerName: 'Phương Thảo', isWinner: true },
        { playerId: 'p1', playerName: 'Hằng', isWinner: false },
      ], { scoringMode: 'win_only' }),
    ],
    { players: customPlayers }
  );
  assert.ok(threeWay);
  assert.deepEqual(threeWay.mvpHonourees, []);

  // All Co-op -> []
  const coopDay = buildDayDigestData(
    '2026-12-04',
    [
      makeSession('cp1', 'gc1', 'Spirit Island', '2026-12-04', [
        { playerId: 'p1', playerName: 'Hằng', isWinner: true },
        { playerId: 'p2', playerName: 'Minh Khôi', isWinner: true },
      ], { scoringMode: 'coop', coopOutcome: 'won' }),
      makeSession('cp2', 'gc2', 'Pandemic', '2026-12-04', [
        { playerId: 'p1', playerName: 'Hằng', isWinner: false },
        { playerId: 'p2', playerName: 'Minh Khôi', isWinner: false },
      ], { scoringMode: 'coop', coopOutcome: 'lost' }),
    ],
    { players: customPlayers }
  );
  assert.ok(coopDay);
  assert.deepEqual(coopDay.mvpHonourees, []);
});

test('Editorial Day Digest styles (Magazine, Poster, Blueprint) satisfy strict geometry and zero-overflow invariants across 11 scenarios', () => {
  const coverPortrait = { naturalWidth: 680, naturalHeight: 960 } as unknown as HTMLImageElement;
  const coverSquare = { naturalWidth: 800, naturalHeight: 800 } as unknown as HTMLImageElement;
  const photoWide = { naturalWidth: 1600, naturalHeight: 1100 } as unknown as HTMLImageElement;

  const makeMockCovers = (count: number) =>
    Array.from({ length: count }, (_, idx) => ({
      gameName: `Game ${idx + 1}`,
      image: idx % 2 === 0 ? coverPortrait : coverSquare,
    }));

  const styles: DayDigestStyle[] = ['magazine'];

  const twoRematch = [
    makeSession('r1', 'g1', 'Ark Nova', '2026-12-07', [
      { playerId: 'p1', playerName: 'Hằng', score: 112, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 109, isWinner: false },
    ], { durationMinutes: 115, location: 'Nhà Heo' }),
    makeSession('r2', 'g1', 'Ark Nova', '2026-12-07', [
      { playerId: 'p1', playerName: 'Hằng', score: 98, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 85, isWinner: false },
    ], { durationMinutes: 95, location: 'Nhà Heo' }),
  ];

  // Verify legacy poster/blueprint styles safely normalize to newspaper
  assert.equal(normalizeDayDigestStyle('poster'), 'newspaper');
  assert.equal(normalizeDayDigestStyle('blueprint'), 'newspaper');
  assert.equal(normalizeDayDigestStyle('unknown'), 'newspaper');
  assert.equal(normalizeDayDigestStyle('magazine'), 'magazine');
  const legacyCard = buildDayDigestData('2026-12-07', twoRematch, { players: PLAYERS, style: 'poster' });
  assert.equal(legacyCard?.style, 'newspaper');
  const legacyMetrics = drawDayDigestByStyle(createInstrumentedCanvasContext().ctx, legacyCard!, { tablePhoto: null, covers: [] });
  assert.ok(legacyMetrics);
  assert.equal(legacyMetrics.style, 'newspaper');
  assert.ok(legacyMetrics.bottomY <= 1340);

  const threeGames = [
    ...twoRematch,
    makeSession('r3', 'g2', 'Everdell: Collector Edition', '2026-12-07', [
      { playerId: 'p2', playerName: 'Huy', score: 82, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 79, isWinner: false },
    ], { durationMinutes: 75, location: 'Nhà Heo' }),
  ];

  const fiveGames = Array.from({ length: 5 }, (_, i) =>
    makeSession(`fg-${i}`, `g-${i}`, `Boardgame Title ${i + 1}`, '2026-12-08', [
      { playerId: i < 3 ? 'p1' : 'p2', playerName: i < 3 ? 'Hằng' : 'Huy', score: 90 + i, isWinner: true },
      { playerId: i < 3 ? 'p2' : 'p1', playerName: i < 3 ? 'Huy' : 'Hằng', score: 84 + i, isWinner: false },
    ], { durationMinutes: 60, location: 'Café Heo', createdAt: `2026-12-08T0${i + 1}:00:00Z` })
  );

  const eightGames = Array.from({ length: 8 }, (_, i) =>
    makeSession(`eg-${i}`, `gm-${i % 5}`, `Tựa Game Siêu Dài Số ${i + 1}: Kỷ Nguyên Mới`, '2026-12-10', [
      { playerId: 'p3', playerName: 'Nguyễn Minh Khôi Hoàng', score: 130 + i, isWinner: true },
      { playerId: 'p4', playerName: 'Đặng Thị Phương Thảo', score: 128 + i, isWinner: false },
      { playerId: 'p1', playerName: 'Hằng', score: 95, isWinner: false },
    ], { durationMinutes: 55, location: 'Quán Cà Phê Boardgame Quận 1', createdAt: `2026-12-10T0${i + 1}:00:00Z` })
  );

  const coopDay = [
    makeSession('co1', 'gc1', 'Spirit Island', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: true },
      { playerId: 'p2', playerName: 'Huy', isWinner: true },
    ], { scoringMode: 'coop', coopOutcome: 'won', durationMinutes: 110 }),
    makeSession('co2', 'gc2', 'Slay the Spire', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: true },
      { playerId: 'p2', playerName: 'Huy', isWinner: true },
    ], { scoringMode: 'coop', coopOutcome: 'won', durationMinutes: 95 }),
  ];

  const coMvpDay = [
    makeSession('cm1', 'g1', 'Cascadia', '2026-12-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 94, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 88, isWinner: false },
    ]),
    makeSession('cm2', 'g2', 'Azul', '2026-12-12', [
      { playerId: 'p2', playerName: 'Huy', score: 71, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 69, isWinner: false },
    ]),
  ];

  const threeWayTieDay = [
    makeSession('tw1', 'g1', 'Scout', '2026-12-13', [
      { playerId: 'p1', playerName: 'Hằng', score: 30, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 25, isWinner: false },
    ]),
    makeSession('tw2', 'g2', 'Sushi Go', '2026-12-13', [
      { playerId: 'p2', playerName: 'Huy', score: 42, isWinner: true },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 38, isWinner: false },
    ]),
    makeSession('tw3', 'g3', '6 Nimmt!', '2026-12-13', [
      { playerId: 'p3', playerName: 'Minh Khôi', score: 12, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 24, isWinner: false },
    ]),
  ];

  const photoSessions = [
    makeSession('ph1', 'g1', 'Dune: Imperium', '2026-12-14', [
      { playerId: 'p1', playerName: 'Hằng', score: 11, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 9, isWinner: false },
    ], { photos: ['https://example.com/table.jpg'], durationMinutes: 120 }),
    makeSession('ph2', 'g2', 'Lost Ruins of Arnak', '2026-12-14', [
      { playerId: 'p2', playerName: 'Huy', score: 78, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 76, isWinner: false },
    ], { durationMinutes: 90 }),
  ];

  const scenarios: Array<{
    name: string;
    date: string;
    sessions: PlaySession[];
    options?: Parameters<typeof buildDayDigestData>[2];
    assets: { tablePhoto: HTMLImageElement | null; covers: Array<{ gameName: string; image: HTMLImageElement | null }> };
    requireMinHeight?: boolean;
    expectInterlocking?: boolean;
    expectPhotoCrop?: boolean;
  }> = [
    { name: '2-game rematch (1 cover)', date: '2026-12-07', sessions: twoRematch, assets: { tablePhoto: null, covers: makeMockCovers(1) }, requireMinHeight: true, expectInterlocking: true },
    { name: '3-game day (2 covers)', date: '2026-12-07', sessions: threeGames, assets: { tablePhoto: null, covers: makeMockCovers(2) }, requireMinHeight: true },
    { name: '5-game day (4 covers)', date: '2026-12-08', sessions: fiveGames, assets: { tablePhoto: null, covers: makeMockCovers(4) }, requireMinHeight: true },
    { name: '8-game marathon + overflow + note', date: '2026-12-10', sessions: eightGames, options: { customClosingNote: 'Tối thứ 7 cháy hết mình với 8 kèo liên tiếp, hẹn tuần sau phục thù!' }, assets: { tablePhoto: null, covers: makeMockCovers(4) }, requireMinHeight: true },
    { name: 'all co-op day', date: '2026-12-11', sessions: coopDay, assets: { tablePhoto: null, covers: makeMockCovers(2) }, requireMinHeight: true },
    { name: '2 co-mvps day', date: '2026-12-12', sessions: coMvpDay, assets: { tablePhoto: null, covers: makeMockCovers(2) }, requireMinHeight: true },
    { name: '3-way tie day', date: '2026-12-13', sessions: threeWayTieDay, assets: { tablePhoto: null, covers: makeMockCovers(3) }, requireMinHeight: true },
    { name: 'table photo mode', date: '2026-12-14', sessions: photoSessions, options: { visualMode: 'photo' }, assets: { tablePhoto: photoWide, covers: makeMockCovers(2) }, requireMinHeight: true, expectPhotoCrop: true },
    { name: 'showMusic false', date: '2026-12-07', sessions: twoRematch, options: { showMusic: false }, assets: { tablePhoto: null, covers: makeMockCovers(1) }, requireMinHeight: true, expectInterlocking: true },
    { name: 'extreme stress (100ch headline + 140ch note + 8 games)', date: '2026-12-10', sessions: eightGames, options: { customHeadline: 'A'.repeat(100), customClosingNote: 'B'.repeat(140), showMusic: true }, assets: { tablePhoto: null, covers: makeMockCovers(4) } },
    { name: 'offline fallback (no covers/photos)', date: '2026-12-08', sessions: fiveGames, assets: { tablePhoto: null, covers: [] }, requireMinHeight: true },
  ];

  for (const style of styles) {
    for (const sc of scenarios) {
      const data = buildDayDigestData(sc.date, sc.sessions, { players: PLAYERS, style, ...sc.options });
      assert.ok(data, `${style}/${sc.name}: expected data`);

      const mock = createInstrumentedCanvasContext();
      const metrics = drawDayDigestByStyle(mock.ctx, data, sc.assets);
      assert.ok(metrics, `${style}/${sc.name}: expected metrics`);
      assert.deepEqual(mock.violations, [], `${style}/${sc.name} violations`);
      assert.ok(metrics.bottomY <= 1340, `${style}/${sc.name}: bottomY=${metrics.bottomY} > 1340`);
      if (style === 'magazine') {
        assert.ok((metrics.mastheadWidth ?? 0) >= 900 && (metrics.mastheadWidth ?? 0) <= 990, `${style}/${sc.name}: mastheadWidth=${metrics.mastheadWidth} out of 900..990`);
        assert.ok((metrics.mastheadFontSize ?? 0) >= 120, `${style}/${sc.name}: mastheadFontSize=${metrics.mastheadFontSize} < 120`);
        assert.ok((metrics.mastheadTrackingRatio ?? 1) <= 0.05, `${style}/${sc.name}: mastheadTrackingRatio=${metrics.mastheadTrackingRatio} > 0.05`);
        assert.equal(mock.usedFonts.some((f) => /JetBrains Mono|monospace/i.test(f)), false, `${style}/${sc.name}: Magazine must not use monospace fonts`);
        assert.ok((metrics.headerBottomY ?? 0) >= 215 && (metrics.headerBottomY ?? 0) <= 245, `${style}/${sc.name}: headerBottomY=${metrics.headerBottomY} out of 215..245`);
        if (metrics.coverAudit) {
          assert.equal(metrics.coverAudit.imageRect.y, metrics.headerBottomY, `${style}/${sc.name}: cover strip must start at headerBottomY`);
          assert.ok(metrics.coverAudit.imageRect.h >= 240, `${style}/${sc.name}: panoramic strip h=${metrics.coverAudit.imageRect.h} < 240`);
        }
      } else {
        assert.ok((metrics.mastheadWidth ?? 0) >= 880, `${style}/${sc.name}: mastheadWidth=${metrics.mastheadWidth} < 880`);
      }

      if (sc.expectInterlocking) {
        assert.ok(metrics.interlocking, `${style}/${sc.name}: expected interlocking coords`);
        assert.equal(metrics.interlocking.leftTop, metrics.interlocking.rightTop);
        assert.equal(metrics.interlocking.leftBottom, metrics.interlocking.rightBottom);
        assert.ok(metrics.coverAudit, `${style}/${sc.name}: expected coverAudit`);
      }

      if (sc.expectPhotoCrop) {
        assert.equal(metrics.visualLayout, 'photo');
        assert.ok(mock.drawImageCalls.length >= 1, `${style}/${sc.name}: expected 9-arg photo crop call`);
        for (const call of mock.drawImageCalls) {
          assert.ok(Math.abs(call.sw / call.sh - call.dw / call.dh) < 0.02);
        }
      }
    }
  }
});

test('Day Digest Magazine displays up to 8 lineup rows (7 with note) while keeping Newspaper capped at 5', () => {
  const mkDay = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      makeSession(`dl-${count}-${i}`, `gm-${i % 4}`, `Game Number ${i + 1}`, '2026-12-15', [
        { playerId: 'p1', playerName: 'Hằng', score: 100 + i, isWinner: true },
        { playerId: 'p2', playerName: 'Huy', score: 92 + i, isWinner: false },
      ], { durationMinutes: 45, location: 'Heo House', createdAt: `2026-12-15T0${Math.min(9, i + 1)}:00:00Z` })
    );

  const day8 = mkDay(8);
  const data8NoNote = buildDayDigestData('2026-12-15', day8, { players: PLAYERS, style: 'magazine' });
  assert.ok(data8NoNote);
  assert.equal(data8NoNote.lineup.length, 5);
  assert.equal(data8NoNote.overflowCount, 3);
  assert.equal(data8NoNote.fullLineup?.length, 8);

  const mock8 = createInstrumentedCanvasContext();
  const metrics8 = drawDayDigestByStyle(mock8.ctx, data8NoNote, { tablePhoto: null, covers: [] });
  assert.ok(metrics8);
  assert.deepEqual(mock8.violations, []);
  assert.equal(metrics8.displayedLineupCount, 8);
  assert.equal(metrics8.displayedOverflowCount, 0);
  assert.ok((metrics8.artBannerHeight ?? 0) >= 330, `8-game artBannerHeight=${metrics8.artBannerHeight} < 330`);
  assert.ok((metrics8.lineupToSoundtrackGap ?? 999) <= 36, `8-game lineupToSoundtrackGap=${metrics8.lineupToSoundtrackGap} > 36`);
  assert.ok(metrics8.bottomY <= 1340, `8-game bottomY=${metrics8.bottomY} > 1340`);

  const data8WithNote = buildDayDigestData('2026-12-15', day8, {
    players: PLAYERS,
    style: 'magazine',
    customClosingNote: 'Packed 8-session Saturday marathon!',
  });
  assert.ok(data8WithNote);
  const mock8Note = createInstrumentedCanvasContext();
  const metrics8Note = drawDayDigestByStyle(mock8Note.ctx, data8WithNote, { tablePhoto: null, covers: [] });
  assert.ok(metrics8Note);
  assert.deepEqual(mock8Note.violations, []);
  // Anti-"+1 more" rule: baseLimit with note is 7, and 8 === 7 + 1 -> display all 8!
  assert.equal(metrics8Note.displayedLineupCount, 8);
  assert.equal(metrics8Note.displayedOverflowCount, 0);
  assert.ok(metrics8Note.bottomY <= 1340, `8-game+note bottomY=${metrics8Note.bottomY} > 1340`);

  const day9 = mkDay(9);
  const data9NoNote = buildDayDigestData('2026-12-15', day9, { players: PLAYERS, style: 'magazine' });
  assert.ok(data9NoNote);
  const mock9 = createInstrumentedCanvasContext();
  const metrics9 = drawDayDigestByStyle(mock9.ctx, data9NoNote, { tablePhoto: null, covers: [] });
  assert.ok(metrics9);
  assert.deepEqual(mock9.violations, []);
  // Anti-"+1 more" rule: baseLimit without note is 8, and 9 === 8 + 1 -> display all 9!
  assert.equal(metrics9.displayedLineupCount, 9);
  assert.equal(metrics9.displayedOverflowCount, 0);
  assert.ok(metrics9.bottomY <= 1340, `9-game bottomY=${metrics9.bottomY} > 1340`);

  const data9WithNote = buildDayDigestData('2026-12-15', day9, {
    players: PLAYERS,
    style: 'magazine',
    customClosingNote: 'Nine plays, one epic table.',
  });
  assert.ok(data9WithNote);
  const mock9Note = createInstrumentedCanvasContext();
  const metrics9Note = drawDayDigestByStyle(mock9Note.ctx, data9WithNote, { tablePhoto: null, covers: [] });
  assert.ok(metrics9Note);
  assert.deepEqual(mock9Note.violations, []);
  assert.equal(metrics9Note.displayedLineupCount, 7);
  assert.equal(metrics9Note.displayedOverflowCount, 2);
  assert.ok(metrics9Note.bottomY <= 1340, `9-game+note bottomY=${metrics9Note.bottomY} > 1340`);

  const day10 = mkDay(10);
  const data10 = buildDayDigestData('2026-12-15', day10, { players: PLAYERS, style: 'magazine' });
  assert.ok(data10);
  assert.equal(data10.lineup.length, 5);
  assert.equal(data10.overflowCount, 5);
  assert.equal(data10.fullLineup?.length, 10);

  const mock10 = createInstrumentedCanvasContext();
  const metrics10 = drawDayDigestByStyle(mock10.ctx, data10, { tablePhoto: null, covers: [] });
  assert.ok(metrics10);
  assert.deepEqual(mock10.violations, []);
  assert.equal(metrics10.displayedLineupCount, 8);
  assert.equal(metrics10.displayedOverflowCount, 2);
  assert.ok(metrics10.bottomY <= 1340, `10-game bottomY=${metrics10.bottomY} > 1340`);
});

test('Day Digest lineup uniformly formats points as "<topScore> pts" even on 1-5pt narrow wins', () => {
  const closeSessions = [
    makeSession('c1', 'g1', 'Cascadia', '2026-12-16', [
      { playerId: 'p1', playerName: 'Hằng', score: 92, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 90, isWinner: false },
    ]),
    makeSession('c2', 'g2', 'Scout', '2026-12-16', [
      { playerId: 'p2', playerName: 'Huy', score: 34, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 33, isWinner: false },
    ]),
    makeSession('c3', 'g3', 'Dune: Imperium', '2026-12-16', [
      { playerId: 'p1', playerName: 'Hằng', score: 10, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 10, isWinner: false },
    ]),
  ];
  const data = buildDayDigestData('2026-12-16', closeSessions, { players: PLAYERS, style: 'magazine' });
  assert.ok(data);
  assert.deepEqual(
    data.lineup.map((item) => item.summaryLabel),
    ['92 pts', '34 pts', '10 pts']
  );
  assert.deepEqual(
    data.fullLineup?.map((item) => item.summaryLabel),
    ['92 pts', '34 pts', '10 pts']
  );
});

test('dayDigest Euro/Nature day prioritizes override/theme tracks at trackSeed=0 and never plays Poker Face', (t) => {
  const games: BoardGame[] = [
    makeGame('g-ark', 'Ark Nova', { bggId: '342942' }),
    makeGame('g-far', 'Faraway', { bggId: '385761' }),
    makeGame('g-brass', 'Brass: Birmingham', { bggId: '224517' }),
    makeGame('g-ever', 'Everdell', { bggId: '199792' }),
  ];
  const daySessions: PlaySession[] = [
    makeSession('e1', 'g-ark', 'Ark Nova', '2026-12-18', [
      { playerId: 'p1', playerName: 'Hằng', score: 104, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 91, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 80, isWinner: false },
    ], { durationMinutes: 120, createdAt: '2026-12-18T02:00:00Z' }),
    makeSession('e2', 'g-far', 'Faraway', '2026-12-18', [
      { playerId: 'p2', playerName: 'Huy', score: 66, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 60, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 54, isWinner: false },
    ], { durationMinutes: 30, createdAt: '2026-12-18T04:00:00Z' }),
    makeSession('e3', 'g-brass', 'Brass: Birmingham', '2026-12-18', [
      { playerId: 'p1', playerName: 'Hằng', score: 148, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 140, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 128, isWinner: false },
    ], { durationMinutes: 110, createdAt: '2026-12-18T06:00:00Z' }),
    makeSession('e4', 'g-ever', 'Everdell', '2026-12-18', [
      { playerId: 'p3', playerName: 'Minh Khôi', score: 78, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 74, isWinner: false },
      { playerId: 'p2', playerName: 'Huy', score: 70, isWinner: false },
    ], { durationMinutes: 80, createdAt: '2026-12-18T08:00:00Z' }),
  ];

  const expectedThemeKeys = new Set<string>();
  const collectTheme = (entry: MusicEntry) => {
    if (entry.mood !== 'loss') expectedThemeKeys.add(musicTrackKey(entry));
  };
  for (const slug of ['ark-nova', 'faraway', 'brass-birmingham', 'everdell']) {
    (GAME_MUSIC_OVERRIDES[slug] ?? []).forEach(collectTheme);
    for (const tag of GAME_THEME_MAP[slug] ?? []) {
      THEME_MUSIC_POOLS[tag].forEach(collectTheme);
    }
  }

  const opening = buildDayDigestData('2026-12-18', daySessions, { games, players: PLAYERS, trackSeed: 0 });
  assert.ok(opening);
  t.diagnostic(`Euro/Nature Day trackSeed=0 => ${opening.musicTitle} — ${opening.musicArtist}`);
  assert.ok(
    expectedThemeKeys.has(opening.musicKey),
    `Expected trackSeed=0 to pick override/theme track, got ${opening.musicTitle} (${opening.musicKey})`
  );

  const seen12 = new Set<string>();
  for (let trackSeed = 0; trackSeed < 12; trackSeed += 1) {
    const d = buildDayDigestData('2026-12-18', daySessions, { games, players: PLAYERS, trackSeed });
    assert.ok(d);
    assert.notEqual(d.musicTitle, 'Poker Face');
    seen12.add(d.musicKey);
  }
  assert.equal(seen12.size, 12);
});

test('Vintage Letterpress Broadsheet Day Digest Newspaper satisfies 100% font purity, anti-+1-more rule, and all edge cases', () => {
  const coverPortrait = { naturalWidth: 680, naturalHeight: 960 } as unknown as HTMLImageElement;
  const coverSquare = { naturalWidth: 800, naturalHeight: 800 } as unknown as HTMLImageElement;
  const photoWide = { naturalWidth: 1600, naturalHeight: 1100 } as unknown as HTMLImageElement;
  const makeMockCovers = (count: number) =>
    Array.from({ length: count }, (_, idx) => ({
      gameName: `Game ${idx + 1}`,
      image: idx % 2 === 0 ? coverPortrait : coverSquare,
    }));

  const mkDay = (count: number, opts: { date?: string; extra?: Partial<PlaySession> } = {}) =>
    Array.from({ length: count }, (_, i) =>
      makeSession(`nb-${count}-${i}`, `gm-${i % 5}`, `Boardgame Chronicle ${i + 1}`, opts.date ?? '2026-12-18', [
        { playerId: 'p1', playerName: 'Hằng', score: 100 + i, isWinner: true },
        { playerId: 'p2', playerName: 'Huy', score: 94 + i, isWinner: false },
      ], {
        durationMinutes: 50,
        location: 'Lafam Boardgame Café',
        createdAt: `${opts.date ?? '2026-12-18'}T${String(10 + i).padStart(2, '0')}:00:00Z`,
        ...opts.extra,
      })
    );

  const coMvpSessions = [
    makeSession('ncm1', 'g1', 'Cascadia', '2026-12-12', [
      { playerId: 'p1', playerName: 'Hằng', score: 94, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 88, isWinner: false },
    ]),
    makeSession('ncm2', 'g2', 'Azul', '2026-12-12', [
      { playerId: 'p2', playerName: 'Huy', score: 71, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 69, isWinner: false },
    ]),
  ];

  const threeWayTieSessions = [
    makeSession('ntw1', 'g1', 'Scout', '2026-12-13', [
      { playerId: 'p1', playerName: 'Hằng', score: 30, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 25, isWinner: false },
    ]),
    makeSession('ntw2', 'g2', 'Sushi Go', '2026-12-13', [
      { playerId: 'p2', playerName: 'Huy', score: 42, isWinner: true },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 38, isWinner: false },
    ]),
    makeSession('ntw3', 'g3', '6 Nimmt!', '2026-12-13', [
      { playerId: 'p3', playerName: 'Minh Khôi', score: 12, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 24, isWinner: false },
    ]),
  ];

  const coopSessions = [
    makeSession('nco1', 'gc1', 'Spirit Island', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: true },
      { playerId: 'p2', playerName: 'Huy', isWinner: true },
    ], { scoringMode: 'coop', coopOutcome: 'won', durationMinutes: 110 }),
    makeSession('nco2', 'gc2', 'Slay the Spire', '2026-12-11', [
      { playerId: 'p1', playerName: 'Hằng', isWinner: true },
      { playerId: 'p2', playerName: 'Huy', isWinner: true },
    ], { scoringMode: 'coop', coopOutcome: 'won', durationMinutes: 95 }),
  ];

  const photoSessions = [
    makeSession('nph1', 'g1', 'Dune: Imperium – Uprising', '2026-12-14', [
      { playerId: 'p1', playerName: 'Hằng', score: 11, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 9, isWinner: false },
    ], { photos: ['https://example.com/table.jpg'], durationMinutes: 120 }),
    makeSession('nph2', 'g2', 'Lost Ruins of Arnak', '2026-12-14', [
      { playerId: 'p2', playerName: 'Huy', score: 78, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 76, isWinner: false },
    ], { durationMinutes: 90 }),
  ];

  const scenarios: Array<{
    name: string;
    date: string;
    sessions: PlaySession[];
    options?: Parameters<typeof buildDayDigestData>[2];
    assets: { tablePhoto: HTMLImageElement | null; covers: Array<{ gameName: string; image: HTMLImageElement | null }> };
    expectDisplay?: [number, number];
  }> = [
    { name: '1 cover', date: '2026-12-18', sessions: mkDay(2), assets: { tablePhoto: null, covers: makeMockCovers(1) } },
    { name: '2 covers', date: '2026-12-18', sessions: mkDay(2), assets: { tablePhoto: null, covers: makeMockCovers(2) } },
    { name: '3 covers', date: '2026-12-18', sessions: mkDay(3), assets: { tablePhoto: null, covers: makeMockCovers(3) } },
    { name: '4 covers', date: '2026-12-18', sessions: mkDay(4), assets: { tablePhoto: null, covers: makeMockCovers(4) } },
    { name: '8-game day (8/0)', date: '2026-12-18', sessions: mkDay(8), assets: { tablePhoto: null, covers: makeMockCovers(4) }, expectDisplay: [8, 0] },
    { name: '9-game day anti-+1 more (9/0)', date: '2026-12-18', sessions: mkDay(9), assets: { tablePhoto: null, covers: makeMockCovers(4) }, expectDisplay: [9, 0] },
    { name: '8-game day with note anti-+1 more (8/0)', date: '2026-12-18', sessions: mkDay(8), options: { customClosingNote: 'Eight straight games at Lafam!' }, assets: { tablePhoto: null, covers: makeMockCovers(4) }, expectDisplay: [8, 0] },
    { name: '12-game marathon (8/4)', date: '2026-12-18', sessions: mkDay(12), assets: { tablePhoto: null, covers: makeMockCovers(4) }, expectDisplay: [8, 4] },
    { name: 'table photo mode', date: '2026-12-14', sessions: photoSessions, options: { visualMode: 'photo' }, assets: { tablePhoto: photoWide, covers: makeMockCovers(2) } },
    { name: 'showMusic false', date: '2026-12-18', sessions: mkDay(3), options: { showMusic: false }, assets: { tablePhoto: null, covers: makeMockCovers(3) } },
    { name: '140-char customClosingNote', date: '2026-12-18', sessions: mkDay(12), options: { customClosingNote: 'C'.repeat(140), showMusic: true }, assets: { tablePhoto: null, covers: makeMockCovers(4) }, expectDisplay: [7, 5] },
    { name: '2 co-mvps', date: '2026-12-12', sessions: coMvpSessions, assets: { tablePhoto: null, covers: makeMockCovers(2) } },
    { name: '3-way tie', date: '2026-12-13', sessions: threeWayTieSessions, assets: { tablePhoto: null, covers: makeMockCovers(3) } },
    { name: 'all co-op', date: '2026-12-11', sessions: coopSessions, assets: { tablePhoto: null, covers: makeMockCovers(2) } },
    { name: 'offline fallback', date: '2026-12-18', sessions: mkDay(5), assets: { tablePhoto: null, covers: [] } },
  ];

  for (const sc of scenarios) {
    const data = buildDayDigestData(sc.date, sc.sessions, { players: PLAYERS, style: 'newspaper', ...sc.options });
    assert.ok(data, `${sc.name}: expected data`);
    const mock = createInstrumentedCanvasContext();
    const metrics = drawDayDigest(mock.ctx, data, sc.assets);
    assert.deepEqual(mock.violations, [], `${sc.name}: violations`);
    assert.equal(metrics.style, 'newspaper');
    assert.ok(metrics.bottomY <= 1340, `${sc.name}: bottomY=${metrics.bottomY} > 1340`);
    const forbidden = mock.usedFonts.filter((f) => /UnifrakturMaguntia|EB Garamond|Playfair Display|Plus Jakarta Sans|Be Vietnam Pro|Montserrat|JetBrains Mono|monospace|sans-serif/i.test(f));
    assert.deepEqual(forbidden, [], `${sc.name}: Vintage Day Digest must use 0% UnifrakturMaguntia/EB Garamond/Playfair/sans/mono fonts`);
    const nonVintage = mock.usedFonts.filter((f) => !/IM Fell English SC|Newsreader/i.test(f));
    assert.deepEqual(nonVintage, [], `${sc.name}: every font run must be IM Fell English SC or Newsreader`);
    assert.ok((metrics.headerBottomY ?? 0) >= 170 && (metrics.headerBottomY ?? 0) <= 200, `${sc.name}: headerBottomY=${metrics.headerBottomY} out of 170..200`);
    if (sc.expectDisplay) {
      assert.equal(metrics.displayedLineupCount, sc.expectDisplay[0], `${sc.name}: displayedLineupCount`);
      assert.equal(metrics.displayedOverflowCount, sc.expectDisplay[1], `${sc.name}: displayedOverflowCount`);
    }
  }
});

test('Vintage Letterpress Broadsheet Day Digest uses IM Fell English SC + upright Newsreader, Justified Row Packing (3 covers), tight #E6DAC2 WINNERS TALLY', () => {
  const mkCapturingCtx = () => {
    const violations: string[] = [];
    const texts: Array<{ text: string; x: number; y: number; w: number; h: number; font: string }> = [];
    const fillColors: string[] = [];
    const fillRects: Array<{ color: string; x: number; y: number; w: number; h: number }> = [];
    const dotRadii: number[] = [];
    const drawImageCalls: Array<{ img: unknown; argsLen: number; sw: number; sh: number; dw: number; dh: number; dx: number; dy: number }> = [];
    const ctx = {
      font: '', letterSpacing: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, filter: 'none', globalCompositeOperation: 'source-over',
      textAlign: 'left' as CanvasTextAlign, textBaseline: 'alphabetic' as CanvasTextBaseline,
      save() {}, restore() {}, translate() {}, scale() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {},
      arc(_x: number, _y: number, r: number) { dotRadii.push(r); },
      ellipse() {},
      fillRect(x: number, y: number, w: number, h: number) {
        const col = String(this.fillStyle).toUpperCase();
        fillColors.push(col);
        fillRects.push({ color: col, x, y, w, h });
      },
      strokeRect(x: number, y: number, w: number, h: number) {
        if (x < -1 || y < -1 || x + w > W + 1 || y + h > H + 1) {
          violations.push(`strokeRect(${Math.round(x)},${Math.round(y)},${Math.round(w)}x${Math.round(h)})`);
        }
      },
      measureText(text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 20);
        return { width: Array.from(text).length * size * 0.48, actualBoundingBoxAscent: size * 0.72, actualBoundingBoxDescent: size * 0.20 };
      },
      fillText(text: string, x: number, baseline: number) {
        const m = this.measureText(text);
        const left = x - (this.textAlign === 'center' ? m.width / 2 : this.textAlign === 'right' ? m.width : 0);
        const top = baseline - m.actualBoundingBoxAscent;
        const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        texts.push({ text, x: left, y: top, w: m.width, h, font: this.font });
        if (left < -1 || top < -1 || left + m.width > W + 1 || top + h > H + 1) {
          violations.push(`text(${text.slice(0, 16)})`);
        }
      },
      drawImage(...args: unknown[]) {
        if (args.length === 9) {
          const [img, , , sw, sh, dx, dy, dw, dh] = args as [unknown, number, number, number, number, number, number, number, number];
          drawImageCalls.push({ img, argsLen: 9, sw, sh, dw, dh, dx, dy });
        } else {
          const [img, dx, dy, dw, dh] = args as [unknown, number, number, number, number];
          drawImageCalls.push({ img, argsLen: 5, sw: 0, sh: 0, dw, dh, dx, dy });
        }
      },
    };
    return { ctx: ctx as unknown as Ink, violations, texts, fillColors, fillRects, dotRadii, drawImageCalls };
  };

  const mkDay = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      makeSession(`fix-${count}-${i}`, `gm-${i % 4}`, `Game ${i + 1}`, '2026-12-19', [
        { playerId: i % 2 === 0 ? 'p1' : 'p2', playerName: i % 2 === 0 ? 'Hằng' : 'Huy', score: 100 + i, isWinner: true },
        { playerId: i % 2 === 0 ? 'p2' : 'p1', playerName: i % 2 === 0 ? 'Huy' : 'Hằng', score: 92 + i, isWinner: false },
      ], { durationMinutes: 55, location: 'Lafam Café', createdAt: `2026-12-19T${String(10 + i).padStart(2, '0')}:00:00Z` })
    );

  const flip7Img = { naturalWidth: 720, naturalHeight: 1000 } as unknown as HTMLImageElement;
  const dune1Img = { naturalWidth: 1000, naturalHeight: 1000 } as unknown as HTMLImageElement;
  const dune2Img = { naturalWidth: 1000, naturalHeight: 1000 } as unknown as HTMLImageElement;
  const forestImg = { naturalWidth: 680, naturalHeight: 960 } as unknown as HTMLImageElement;

  // 1. 5-game / 3-cover day (1:1, 1:1, 0.72): flush top/bottom, Drop Cap upright commentary, upright lineup,
  //    Justified Row Packing < 10% distortion, WINNERS TALLY + GAME BREAKDOWN flush to 1226
  const data5 = buildDayDigestData('2026-12-19', mkDay(5), { players: PLAYERS, style: 'newspaper' });
  assert.ok(data5);
  const c5 = mkCapturingCtx();
  const cover3Unsorted = [
    { gameName: 'Dune Top', image: dune1Img },
    { gameName: 'Dune Bottom', image: dune2Img },
    { gameName: 'Flip 7', image: flip7Img },
  ];
  const m5 = drawDayDigest(c5.ctx, data5, { tablePhoto: null, covers: cover3Unsorted });
  assert.deepEqual(c5.violations, [], '5-game/3-cover violations');
  assert.equal(c5.fillColors.includes('#EAE3D5'), false, 'must NOT paint #EAE3D5 matte');
  assert.equal(c5.fillColors.includes('#E2DACB'), false, 'must NOT paint #E2DACB progress bar fill');
  const mast5 = c5.texts.find((t) => t.text === 'The Table Chronicle');
  assert.ok(mast5, 'must render single-line The Table Chronicle masthead');
  assert.match(mast5.font, /IM Fell English SC/);
  assert.ok((m5.headerBottomY ?? 0) >= 170 && (m5.headerBottomY ?? 0) <= 200, `headerBottomY=${m5.headerBottomY}`);
  assert.ok(m5.bottomY <= 1340);

  // Body must start flush right below ribbon (colTopY - ribbonBottom <= 26) and finish flush near footer
  const ribbonSec = m5.sections.find((s) => s.name === 'ribbon');
  const bodySec = m5.sections.find((s) => s.name === 'body');
  assert.ok(ribbonSec && bodySec, 'expected ribbon and body sections');
  assert.ok(bodySec.top - ribbonSec.bottom <= 26, `expected colTopY - ribbonBottom <= 26, got ${bodySec.top - ribbonSec.bottom}`);
  assert.ok(1244 - bodySec.bottom <= 40, `expected body bottom flush near footer (bottom=${bodySec.bottom})`);

  // Solid 48x48 Drop Cap + upright Commentary & Lineup scores (no italic!)
  const dropCap5 = c5.fillRects.find((r) => r.color === '#221B15' && r.w === 48 && r.h === 48 && r.x < 100);
  assert.ok(dropCap5, '5-game day must render 48x48 solid #221B15 Drop Cap for commentary');
  const lineupHeader = c5.texts.find((t) => t.text === 'TABLE LINEUP');
  assert.ok(lineupHeader, 'expected TABLE LINEUP header');
  const commentaryTexts = c5.texts.filter((t) => t.x < 560 && t.y >= 400 && t.y < lineupHeader.y - 4);
  assert.ok(commentaryTexts.length > 0, 'expected commentary lines');
  assert.equal(commentaryTexts.some((t) => /\bitalic\b/i.test(t.font)), false, 'commentary must NOT be italic');

  const lineupRowTexts = c5.texts.filter((t) => t.x < 560 && t.y > lineupHeader.y + 10 && t.y < lineupHeader.y + 260 && /^(0[1-5]|Game |Hằng|Huy)/.test(t.text));
  assert.ok(lineupRowTexts.length >= 10, 'expected 5 lineup rows');
  assert.equal(lineupRowTexts.some((t) => /\bitalic\b/i.test(t.font)), false, 'lineup index/title/result must NOT be italic');

  // Justified Row Packing: bottom 2 tiles (1.0 & 0.72) must have equal height and < 10% aspect ratio deviation
  assert.equal(c5.drawImageCalls.length, 3);
  assert.equal(c5.drawImageCalls[0].img, dune1Img, '3-cover grid must place squarest cover on top');
  const bot1 = c5.drawImageCalls[1];
  const bot2 = c5.drawImageCalls[2];
  assert.equal(bot1.dh, bot2.dh, 'bottom 2 justified tiles must have equal height');
  const bot1Img = bot1.img as HTMLImageElement;
  const bot2Img = bot2.img as HTMLImageElement;
  const dev1 = Math.abs(bot1.dw / bot1.dh - bot1Img.naturalWidth / bot1Img.naturalHeight) / (bot1Img.naturalWidth / bot1Img.naturalHeight);
  const dev2 = Math.abs(bot2.dw / bot2.dh - bot2Img.naturalWidth / bot2Img.naturalHeight) / (bot2Img.naturalWidth / bot2Img.naturalHeight);
  assert.ok(dev1 < 0.10, `bottom tile 1 aspect deviation ${dev1} >= 10%`);
  assert.ok(dev2 < 0.10, `bottom tile 2 aspect deviation ${dev2} >= 10%`);
  for (const call of c5.drawImageCalls) {
    assert.equal(call.argsLen, 9, 'every cover tile must render via drawNewsprintTonedImage (9-arg crop)');
  }

  // WINNERS TALLY + GAME BREAKDOWN flush in left column
  const tallyHeader = c5.texts.find((t) => t.text === 'WINNERS TALLY');
  assert.ok(tallyHeader, '5-game day must render WINNERS TALLY inside left column');
  const tallyBox = c5.fillRects.find((r) => r.color === '#E6DAC2' && r.x < 100 && r.w >= 490);
  assert.ok(tallyBox, 'WINNERS TALLY must use #E6DAC2 honor box');
  assert.ok(c5.dotRadii.some((r) => Math.abs(r - 1.15) < 0.05), 'WINNERS TALLY must draw dotted leaders');
  const tallyRowTexts = c5.texts.filter((t) => t.y >= tallyHeader.y && t.y < tallyBox.y + tallyBox.h);
  const maxTallyX = Math.max(...tallyRowTexts.map((t) => t.x + t.w));
  assert.ok(maxTallyX <= 560, `left-column WINNERS TALLY exceeded column width (maxX=${Math.round(maxTallyX)})`);
  const lastLineupBottom = Math.max(...lineupRowTexts.map((t) => t.y + t.h));
  const boxGap = tallyBox.y - lastLineupBottom;
  assert.ok(boxGap >= 0 && boxGap <= 48, `expected WINNERS TALLY box within <= 48px of last lineup row, got ${Math.round(boxGap)}px`);
  const bdHeader5 = c5.texts.find((t) => t.text === 'GAME BREAKDOWN');
  assert.ok(bdHeader5 && bdHeader5.x < 100, '5-game day must render GAME BREAKDOWN below WINNERS TALLY');
  const bdBox5 = c5.fillRects.find((r) => r.color === '#EAE0CC' && r.x < 100 && r.w >= 490);
  assert.ok(bdBox5 && 1244 - (bdBox5.y + bdBox5.h) <= 40, 'GAME BREAKDOWN must finish flush near footer');

  // 1b. Sparse 2-game / 1-title day: WINNERS TALLY + GAME BREAKDOWN (SESSION SUMMARY) + ON THE RECORD
  const twoSameTitle = [
    makeSession('s1', 'g-same', 'Ark Nova', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 112, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 109, isWinner: false },
    ], { durationMinutes: 90, location: 'Lafam Café', createdAt: '2026-12-19T10:00:00Z' }),
    makeSession('s2', 'g-same', 'Ark Nova', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 98, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 94, isWinner: false },
    ], { durationMinutes: 85, location: 'Lafam Café', createdAt: '2026-12-19T12:00:00Z' }),
  ];
  const data2 = buildDayDigestData('2026-12-19', twoSameTitle, { players: PLAYERS, style: 'newspaper' });
  assert.ok(data2);
  const c2 = mkCapturingCtx();
  const m2 = drawDayDigest(c2.ctx, data2, { tablePhoto: null, covers: [{ gameName: 'Ark Nova', image: dune1Img }] });
  assert.deepEqual(c2.violations, [], '2-game/1-title violations');
  assert.ok(m2.bottomY <= 1340);
  assert.ok(c2.texts.some((t) => t.text === 'WINNERS TALLY'), '2-game day must render WINNERS TALLY');
  assert.ok(c2.texts.some((t) => t.text === 'GAME BREAKDOWN'), '2-game day must render GAME BREAKDOWN');
  assert.ok(c2.texts.some((t) => t.text === 'SESSION SUMMARY'), '1-title day must tag GAME BREAKDOWN as SESSION SUMMARY');
  assert.ok(c2.texts.some((t) => t.text === 'SESSION PACE'), '1-cover day must render non-repeating SESSION PACE box on right column');
  assert.equal(c2.texts.some((t) => t.text === 'ON THE RECORD'), false, 'must replace ON THE RECORD with SESSION PACE');
  for (const dupLabel of ['Location', 'Total Playtime', 'Unique Players']) {
    assert.equal(
      c2.texts.some((t) => t.text === dupLabel && t.x >= 580 && t.y >= 400),
      false,
      `right column must NOT repeat ${dupLabel}`
    );
  }
  const paceBox2 = c2.fillRects.find((r) => r.color === '#E6DAC2' && r.x >= 580 && r.w >= 430);
  assert.ok(paceBox2 && 1244 - (paceBox2.y + paceBox2.h) <= 40, 'SESSION PACE box must finish flush near footer');

  // 1c. 5-game / 2-title day (Parks & Brass, 475 mins total = 1h 35m avg pace, top score 155):
  //     GAME BREAKDOWN rows must anchor directly below the header divider (no ~90px void!)
  //     and fill remaining height >= 56px with the 3-cell bottom summary strip.
  const fiveTwoTitles = [
    makeSession('pb-1', 'g-parks', 'Parks', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 42, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 36, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T10:00:00Z' }),
    makeSession('pb-2', 'g-parks', 'Parks', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 48, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 39, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T11:30:00Z' }),
    makeSession('pb-3', 'g-parks', 'Parks', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 45, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 40, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T13:00:00Z' }),
    makeSession('pb-4', 'g-brass', 'Brass: Birmingham', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 155, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 141, isWinner: false },
    ], { durationMinutes: 125, location: 'Lafam Café', createdAt: '2026-12-19T15:00:00Z' }),
    makeSession('pb-5', 'g-brass', 'Brass: Birmingham', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 148, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 132, isWinner: false },
    ], { durationMinutes: 125, location: 'Lafam Café', createdAt: '2026-12-19T17:30:00Z' }),
  ];
  const data5x2 = buildDayDigestData('2026-12-19', fiveTwoTitles, { players: PLAYERS, style: 'newspaper' });
  assert.ok(data5x2);
  const c5x2 = mkCapturingCtx();
  const m5x2 = drawDayDigest(c5x2.ctx, data5x2, {
    tablePhoto: null,
    covers: [
      { gameName: 'Parks', image: dune1Img },
      { gameName: 'Brass: Birmingham', image: dune2Img },
    ],
  });
  assert.deepEqual(c5x2.violations, [], '5-game/2-title violations');
  assert.ok(m5x2.bottomY <= 1340, `5-game/2-title bottomY=${m5x2.bottomY} > 1340`);
  const bdBox5x2 = c5x2.fillRects.find((r) => r.color === '#EAE0CC' && r.x < 100 && r.w >= 490);
  assert.ok(bdBox5x2 && 1244 - (bdBox5x2.y + bdBox5x2.h) <= 40, '5-game/2-title GAME BREAKDOWN must finish flush near footer');
  const bdDividerY5x2 = bdBox5x2.y + 35;
  const bdGameRows5x2 = c5x2.texts
    .filter((t) => t.x < 548 && t.y > bdDividerY5x2 && t.y < bdBox5x2.y + bdBox5x2.h && /^(Parks|Brass: Birmingham)$/.test(t.text))
    .sort((a, b) => a.y - b.y);
  assert.equal(bdGameRows5x2.length, 2, '5-game/2-title GAME BREAKDOWN must show both titles');
  const firstRowGap = bdGameRows5x2[0].y - bdDividerY5x2;
  assert.ok(firstRowGap >= 10 && firstRowGap <= 26, `GAME BREAKDOWN first row gap=${Math.round(firstRowGap)}px must be 10..26px (no ~90px void)`);
  assert.ok(c5x2.texts.some((t) => t.text === 'AVG PACE' && t.y > bdGameRows5x2[1].y), 'expected AVG PACE summary cell');
  assert.ok(c5x2.texts.some((t) => t.text === '1h 35m' && t.y > bdGameRows5x2[1].y), 'expected 1h 35m avg pace value');
  assert.ok(c5x2.texts.some((t) => t.text === 'TOP SCORE' && t.y > bdGameRows5x2[1].y), 'expected TOP SCORE summary cell');
  assert.ok(c5x2.texts.some((t) => t.text === '155 pts' && t.y > bdGameRows5x2[1].y), 'expected 155 pts top score value');
  assert.ok(c5x2.texts.some((t) => t.text === 'MVP WIN RATE' && t.y > bdGameRows5x2[1].y), 'expected MVP WIN RATE summary cell');

  // 2. 9-game / 4-title day (mismatched cover aspects: 0.72, 0.95, 1.00, 1.05):
  //    - Uniform 2x2 crosshair grid (all 218px wide, equal height 228..256, aligned vertical seam)
  //    - WINNERS TALLY rendered flush at bottom of left column (<= 32px gap under row 09)
  //    - GAME BREAKDOWN rendered ONCE in right column with 3-cell summary strip (ZERO repeated Folio labels)
  const nineFourTitles = [
    makeSession('n9-1', 'g-far', 'Faraway', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 106, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 88, isWinner: false },
    ], { durationMinutes: 40, location: 'Lafam Café', createdAt: '2026-12-19T10:00:00Z' }),
    makeSession('n9-2', 'g-far', 'Faraway', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 94, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 79, isWinner: false },
    ], { durationMinutes: 40, location: 'Lafam Café', createdAt: '2026-12-19T10:45:00Z' }),
    makeSession('n9-3', 'g-far', 'Faraway', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 91, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 82, isWinner: false },
    ], { durationMinutes: 40, location: 'Lafam Café', createdAt: '2026-12-19T11:30:00Z' }),
    makeSession('n9-4', 'g-evd', "Everdell: Collector's Edition", '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 80, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 71, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T12:15:00Z' }),
    makeSession('n9-5', 'g-evd', "Everdell: Collector's Edition", '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 76, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 72, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T13:30:00Z' }),
    makeSession('n9-6', 'g-evd', "Everdell: Collector's Edition", '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 78, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 69, isWinner: false },
    ], { durationMinutes: 75, location: 'Lafam Café', createdAt: '2026-12-19T14:45:00Z' }),
    makeSession('n9-7', 'g-brs', 'Brass: Birmingham', '2026-12-19', [
      { playerId: 'p1', playerName: 'Hằng', score: 161, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 145, isWinner: false },
    ], { durationMinutes: 100, location: 'Lafam Café', createdAt: '2026-12-19T16:00:00Z' }),
    makeSession('n9-8', 'g-brs', 'Brass: Birmingham', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 152, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 138, isWinner: false },
    ], { durationMinutes: 100, location: 'Lafam Café', createdAt: '2026-12-19T17:45:00Z' }),
    makeSession('n9-9', 'g-ark', 'Ark Nova', '2026-12-19', [
      { playerId: 'p2', playerName: 'Huy', score: 32, isWinner: true },
      { playerId: 'p1', playerName: 'Hằng', score: 25, isWinner: false },
    ], { durationMinutes: 60, location: 'Lafam Café', createdAt: '2026-12-19T19:30:00Z' }),
  ];
  const cover4Mixed = [
    { gameName: 'Faraway', image: { naturalWidth: 720, naturalHeight: 1000 } as unknown as HTMLImageElement }, // 0.72
    { gameName: 'Everdell', image: { naturalWidth: 950, naturalHeight: 1000 } as unknown as HTMLImageElement }, // 0.95
    { gameName: 'Brass', image: { naturalWidth: 1000, naturalHeight: 1000 } as unknown as HTMLImageElement }, // 1.00
    { gameName: 'Ark Nova', image: { naturalWidth: 1050, naturalHeight: 1000 } as unknown as HTMLImageElement }, // 1.05
  ];
  const data9 = buildDayDigestData('2026-12-19', nineFourTitles, { players: PLAYERS, style: 'newspaper' });
  assert.ok(data9);
  const c9 = mkCapturingCtx();
  const m9 = drawDayDigest(c9.ctx, data9, { tablePhoto: null, covers: cover4Mixed });
  assert.deepEqual(c9.violations, [], '9-game/4-title violations');
  assert.equal(c9.fillColors.includes('#EAE3D5'), false);
  assert.ok(m9.bottomY <= 1340, `9-game/4-title bottomY=${m9.bottomY} > 1340`);
  assert.equal(m9.displayedLineupCount, 9);
  assert.equal(m9.displayedOverflowCount, 0);

  // Uniform 2x2 crosshair grid
  assert.equal(c9.drawImageCalls.length, 4, 'expected 4 cover tiles');
  for (const tile of c9.drawImageCalls) {
    assert.equal(tile.argsLen, 9, 'every 2x2 tile must use drawNewsprintTonedImage (9-arg crop)');
    assert.equal(tile.dw, 218, `expected tile width 218px, got ${tile.dw}`);
    assert.ok(tile.dh >= 228 && tile.dh <= 256, `expected tile height 228..256px, got ${tile.dh}`);
    assert.equal(tile.dh, c9.drawImageCalls[0].dh, 'all 4 tiles in 2x2 grid must share identical height');
  }
  assert.equal(c9.drawImageCalls[0].dx, c9.drawImageCalls[2].dx, 'left column tiles must share x');
  assert.equal(c9.drawImageCalls[1].dx, c9.drawImageCalls[3].dx, 'right column tiles must share x');

  // Left column WINNERS TALLY flush near footer, <= 32px below row 09
  const tallyHeader9 = c9.texts.find((t) => t.text === 'WINNERS TALLY');
  assert.ok(tallyHeader9 && tallyHeader9.x < 100, '9-game day must render WINNERS TALLY in left column');
  const tallyBox9 = c9.fillRects.find((r) => r.color === '#E6DAC2' && r.x < 100 && r.w >= 490);
  assert.ok(tallyBox9 && 1244 - (tallyBox9.y + tallyBox9.h) <= 40, '9-game WINNERS TALLY must finish flush near footer');
  const row08 = c9.texts.find((t) => t.text === '08' && t.x < 100);
  const row09 = c9.texts.find((t) => t.text === '09' && t.x < 100);
  assert.ok(row08 && row09, 'expected lineup rows 08 and 09');
  const row09SlotH = row09.y - row08.y;
  const row09SlotBottom = row09.y + row09.h / 2 + row09SlotH / 2;
  const gapAfterRow09 = tallyBox9.y - row09SlotBottom;
  assert.ok(gapAfterRow09 >= 14 && gapAfterRow09 <= 32, `slot gap below row 09 (${Math.round(gapAfterRow09)}px) must be 14..32px`);
  assert.ok(tallyBox9.y - (row09.y + row09.h) <= 44, `glyph gap below row 09 (${Math.round(tallyBox9.y - (row09.y + row09.h))}px) must stay tight`);

  // Right column GAME BREAKDOWN once + summary strip + zero Folio duplicates
  const bdHeaders9 = c9.texts.filter((t) => t.text === 'GAME BREAKDOWN');
  assert.equal(bdHeaders9.length, 1, 'GAME BREAKDOWN must render exactly once');
  assert.ok(bdHeaders9[0].x >= 580, '9-game/4-title GAME BREAKDOWN must sit in right column');
  const bdBox9 = c9.fillRects.find((r) => r.color === '#E6DAC2' && r.x >= 580 && r.w >= 430);
  assert.ok(bdBox9 && 1244 - (bdBox9.y + bdBox9.h) <= 40, 'right GAME BREAKDOWN must finish flush near footer');
  assert.ok(c9.texts.some((t) => t.text === 'AVG PACE' && t.x >= 580), 'expected AVG PACE in right GAME BREAKDOWN');
  assert.ok(c9.texts.some((t) => t.text === 'TOP SCORE' && t.x >= 580), 'expected TOP SCORE in right GAME BREAKDOWN');
  assert.ok(c9.texts.some((t) => t.text === '161 pts' && t.x >= 580), 'expected 161 pts top score in right GAME BREAKDOWN');
  assert.ok(c9.texts.some((t) => t.text === 'MVP RATE' && t.x >= 580), 'expected MVP RATE in right GAME BREAKDOWN');
  for (const dupLabel of ['Location', 'Total Playtime', 'Unique Players', 'ON THE RECORD']) {
    assert.equal(
      c9.texts.some((t) => t.text === dupLabel && t.x >= 580 && t.y >= 400),
      false,
      `9-game right column must NOT render duplicate label ${dupLabel}`
    );
  }

  // 3. 12-game / 4-cover day: 8/4, uniform 2x2 grid, WINNERS TALLY on left, GAME BREAKDOWN once on right, bottomY <= 1340
  const data12 = buildDayDigestData('2026-12-19', mkDay(12), { players: PLAYERS, style: 'newspaper' });
  assert.ok(data12);
  const c12 = mkCapturingCtx();
  const cover4 = [...cover3Unsorted, { gameName: 'Forest Shuffle', image: forestImg }];
  const m12 = drawDayDigest(c12.ctx, data12, { tablePhoto: null, covers: cover4 });
  assert.deepEqual(c12.violations, [], '12-game/4-cover violations');
  assert.equal(c12.fillColors.includes('#EAE3D5'), false);
  assert.ok(m12.bottomY <= 1340);
  assert.equal(m12.displayedLineupCount, 8);
  assert.equal(m12.displayedOverflowCount, 4);
  assert.ok(c12.texts.some((t) => t.text === 'WINNERS TALLY' && t.x < 100), '12-game day must render WINNERS TALLY on left');
  const bdHeaders12 = c12.texts.filter((t) => t.text === 'GAME BREAKDOWN');
  assert.equal(bdHeaders12.length, 1, '12-game day must render GAME BREAKDOWN exactly once');
  assert.ok(bdHeaders12[0].x >= 580, '12-game day GAME BREAKDOWN must sit on right column');
  for (const call of c12.drawImageCalls) {
    assert.equal(call.argsLen, 9);
    assert.equal(call.dw, 218);
    assert.equal(call.dh, c12.drawImageCalls[0].dh);
  }
});

test('dayDigest Wooden Spoon respects game.lowestScoreWins even when legacy session omits session.lowestScoreWins', () => {
  const durianGame = makeGame('g-durian', 'Durian', { bggId: '307963', lowestScoreWins: true });
  const legacyDurianSessions: PlaySession[] = [
    // Legacy Durian play #1: lowestScoreWins omitted on session; p1 (1 pt) WON, p3 (11 pts) came LAST
    makeSession('dur-1', 'g-durian', 'Durian', '2026-12-20', [
      { playerId: 'p1', playerName: 'Hằng', score: 1, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 5, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 11, isWinner: false },
    ], { durationMinutes: 20, createdAt: '2026-12-20T05:00:00Z' }),
    // Legacy Durian play #2: p1 (2 pts) WON, p3 (10 pts) came LAST again (2x Wooden Spoon)
    makeSession('dur-2', 'g-durian', 'Durian', '2026-12-20', [
      { playerId: 'p1', playerName: 'Hằng', score: 2, isWinner: true },
      { playerId: 'p2', playerName: 'Huy', score: 6, isWinner: false },
      { playerId: 'p3', playerName: 'Minh Khôi', score: 10, isWinner: false },
    ], { durationMinutes: 20, createdAt: '2026-12-20T06:00:00Z' }),
  ];

  const data = buildDayDigestData('2026-12-20', legacyDurianSessions, {
    games: [durianGame],
    players: PLAYERS,
  });
  assert.ok(data);
  assert.equal(data.highlightBox.label, 'CELLAR REGULAR');
  assert.equal(data.highlightBox.value, 'Minh Khôi');
  assert.notEqual(data.highlightBox.value, 'Hằng');
});
