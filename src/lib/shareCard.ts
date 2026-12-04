import { BoardGame, GameLocation, PlaySession, Player } from '../types';
import { getDeterministicAvatar } from './boardgameAvatars';
import {
  normalizeLocationKey,
  resolveAvatarImage,
} from './utils';
import { resolveSessionLowestScoreWins, resolveSessionTeamScore } from './sessionResults';
import { resolveShareResult } from './sessionShareEligibility';
import { editions, type Desk } from './shareCardEditions';
import { getSoundtrackVi } from './shareCardSoundtrackVi';

const numberVi = new Intl.NumberFormat('vi-VN');
const formatNumber = (n: number) => numberVi.format(n);

export type ShareCardMode = 'points' | 'win_only' | 'coop';
export type ShareCardResultStatus = 'resolved' | 'pending';

const formats = ['broadsheet', 'cover_extra', 'gazette', 'almanac'] as const;
export type ShareCardFormat = typeof formats[number];
const formatsWithoutPlate = formats.filter((f) => f !== 'cover_extra');

export interface ShareCardPresentationOptions {
  /** Fixed format for proofing; by default the edition rotates with Shuffle. */
  format?: ShareCardFormat;
  shuffleSeed?: number;
  customHeadline?: string;
  /** @deprecated Use customHeadline. Kept while existing callers migrate. */
  customCaption?: string;
}

export interface ShareCardPlayerAvatar {
  avatarUrl?: string;
  avatarEmoji?: string;
  color: string;
  monogram: string;
}

export interface ShareCardPointsPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  rank: number;
  playerName: string;
  score: number;
  scoreFormatted: string;
  isWinner: boolean;
  scorePercentage: number; // 0 to 100
  microTag?: string; // e.g. "+32 điểm cách biệt", "Sát nút · +1 pt", "Đồng hạng nhất"
  gapFromLeaderText?: string; // e.g. "-32" or "+4"
}

export interface ShareCardWinnerPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface ShareCardOtherPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface ShareCardTeamPlayer extends ShareCardPlayerAvatar {
  playerId: string;
  playerName: string;
}

export interface SessionShareCardData {
  mode: ShareCardMode;
  format?: ShareCardFormat;
  issueLabel: string;
  gameTitle: string;
  coverUrl?: string;
  tablePhotoUrl?: string;
  dateFormatted: string;
  filenameDate: string; // clean YYYY-MM-DD for file exports (never raw ISO timestamp)
  colophonText: string; // e.g. "PLAY #41 · NOV 22, 2026"
  locationName?: string;
  venueDateFormatted: string;
  durationFormatted?: string;
  playerCountFormatted: string;
  playIndexFormatted: string; // e.g. "Play #42"
  playNumber: number;
  isNewRecord: boolean;
  lowestScoreWins: boolean;
  calloutBadge: string; // e.g. "★ KỶ LỤC MỚI", "THẮNG ĐẬM · +32", "SÁT NÚT · +1", "3 NGƯỜI CÙNG THẮNG"
  winnerGameStreak?: number; // e.g. 3 for 3-win streak on this specific game
  ticketSerial: string; // e.g. "NO. 0041"
  ticketBarcode: string; // e.g. "HEO-41-20261122"
  resultStatus: ShareCardResultStatus;
  shuffleSeed: number;
  kicker: string;
  headline: string;
  subhead: string;
  dispatch: string;
  musicTitle: string;
  musicArtist: string;
  musicQuote?: string;
  footer: string;
  stamp: string;
  customHeadline?: string;
  /** @deprecated Alias retained for legacy callers. */
  customCaption?: string;

  // Points mode
  leaderboard?: ShareCardPointsPlayer[];
  overflowPlayerCount?: number;

  // Win-only mode
  winners?: ShareCardWinnerPlayer[];
  otherPlayers?: ShareCardOtherPlayer[];
  overflowOtherCount?: number;

  // Co-op mode
  coopOutcome?: 'won' | 'lost';
  teamScoreFormatted?: string;
  teamPlayers?: ShareCardTeamPlayer[];
  overflowTeamCount?: number;
}

export interface BuildShareCardContext extends ShareCardPresentationOptions {
  game?: BoardGame | null;
  allSessions?: PlaySession[];
  players?: Player[];
  locations?: GameLocation[];
  useTablePhoto?: boolean;
}

/**
 * Extracts a clean calendar date string (YYYY-MM-DD) from date-only or ISO timestamp inputs.
 * Prevents raw ISO timestamps (e.g. "2026-11-22T13:07:47.708Z") from leaking into barcodes or filenames.
 */
export function extractCalendarDate(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const isoPrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoPrefixMatch) return isoPrefixMatch[1];

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

/**
 * Builds a CORS-proxy URL (via wsrv.nl) for external images (e.g. BGG CDN),
 * while preserving idb://, data:, blob:, and relative URLs unchanged.
 */
export function buildProxiedImageUrl(url?: string | null, width = 800): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('idb://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=${width}&output=png`;
  }
  return trimmed;
}

/** A shared win has either one/two equal cameos or none. Never single out two
 * people from a larger group, and never fetch personal photos for an open result. */
export function getShareCardHonourees(card: SessionShareCardData): ShareCardWinnerPlayer[] {
  if (card.resultStatus !== 'resolved' || card.mode === 'coop') return [];
  const group = card.mode === 'points' ? card.leaderboard?.filter(p => p.isWinner) : card.winners;
  return group && group.length <= 2 ? group : [];
}

/** A generated app avatar is not a personal portrait. Keep the monogram for print. */
function resolvePlayerAvatar(
  player: Player | undefined,
  name: string
): ShareCardPlayerAvatar {
  const defaultBg = getDeterministicAvatar(name);
  const rawAvatar = player?.avatar?.trim();
  const color = player?.color || defaultBg.color;
  const avatarImageUrl = resolveAvatarImage(rawAvatar);
  const automatic = player?.avatarIsDefault ?? (player?.isGuest && rawAvatar === '🎲');
  const avatarEmoji = !avatarImageUrl && !automatic && rawAvatar && rawAvatar.length <= 32 &&
    /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(rawAvatar) && !/\s/u.test(rawAvatar)
    ? rawAvatar : undefined;

  const words = name.normalize('NFC').trim().split(/\s+/);
  const initials = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const monogram = initials.map((word) => Array.from(word)[0]).join('').toUpperCase() || 'P';

  return {
    avatarUrl: avatarImageUrl || undefined,
    avatarEmoji,
    color,
    monogram,
  };
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function cleanCustomHeadline(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const compact = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  return Array.from(compact).slice(0, 120).join('') || undefined;
}

function modulo(n: number, size: number) {
  return ((n % size) + size) % size;
}

function selectFormat(sessionKey: number, shuffle: number, hasImage: boolean, pairingCount: number) {
  const pool = hasImage ? formats : formatsWithoutPlate;
  // After the last article/song pairing, print the next run on the next layout.
  // Otherwise (e.g. 12 articles × 18 tracks) a pairing always has the same format.
  const run = Math.floor(shuffle / pairingCount);
  return pool[modulo(stableHash(`format:${sessionKey}`) % pool.length + modulo(shuffle, pool.length) + run, pool.length)];
}

export type Newsroom = Parameters<typeof getSoundtrackVi>[0];

/** Resolve facts once, independently of copy. Recorded wins outrank score inference. */
export function resolveShareEditorialWords(facts: Newsroom) {
  const missing = 'chưa ghi', notApplicable = 'không áp dụng';
  const group = 'cả bàn', remaining = 'những người còn lại';
  const name = (player: Newsroom['roster'][number]) => player.name.trim() ? player.name : 'Người chơi';
  const names = (players: Newsroom['roster']) => players.map(name).join(' và ');
  const winners = facts.roster.filter(player => player.won);
  const coop = facts.mode === 'coop', points = facts.mode === 'points';
  const winner = coop ? group : names(winners) || 'người thắng chưa ghi';
  const rankedOthers = points ? facts.roster.filter(player => !player.won && Number.isFinite(player.score))
    .sort((a, b) => facts.lowest ? a.score! - b.score! : b.score! - a.score!) : [];
  const runnerScore = rankedOthers[0]?.score, lastScore = rankedOthers.at(-1)?.score;
  // A shared score is printable only if every recorded winner actually has it.
  const winnerScore = points && winners.length && Number.isFinite(winners[0].score) &&
    winners.every(player => player.score === winners[0].score) ? winners[0].score : undefined;
  const score = coop ? facts.teamScore : winnerScore;
  const rawMargin = points && winners.length === 1 && winnerScore !== undefined && runnerScore !== undefined
    ? (facts.lowest ? runnerScore - winnerScore : winnerScore - runnerScore) : undefined;
  const words = {
    winner,
    winner1: coop ? group : winners[0] ? name(winners[0]) : winner,
    winner2: coop ? group : winners[1] ? name(winners[1]) : winner,
    runnerUp: coop ? group : names(rankedOthers.filter(player => player.score === runnerScore)) || remaining,
    last: coop ? group : names(rankedOthers.filter(player => player.score === lastScore)) || remaining,
    margin: rawMargin !== undefined && Number.isFinite(rawMargin) && rawMargin >= 0 ? formatNumber(rawMargin) : notApplicable,
    score: Number.isFinite(score) ? formatNumber(score!) : missing,
    lastScore: Number.isFinite(lastScore) ? formatNumber(lastScore!) : missing,
    game: facts.gameTitle.trim() ? facts.gameTitle : 'Trò chơi chưa rõ tên',
    soNguoi: String(facts.roster.length),
  };
  return { ...words, nhat: words.winner, nhi: words.runnerUp, cach: words.margin, diemNhat: words.score, van: words.game };
}

export type ShareEditorialWords = ReturnType<typeof resolveShareEditorialWords>;

/** Single-pass callback preserves literal dollars/braces in names. Unknown copy
 * tokens degrade safely in production; authored-token coverage lives in tests. */
export function interpolateShareEditorial(copy: string, words: ShareEditorialWords): string {
  return copy.replace(/\{([^{}]*)\}/g, (_, token: string) =>
    Object.prototype.hasOwnProperty.call(words, token) ? words[token as keyof ShareEditorialWords] : 'chưa ghi');
}

function selectEdition(facts: Newsroom, sessionKey: number, shuffle: number, customHeadline?: string) {
  const articles = editions[facts.desk], tracks = getSoundtrackVi(facts);
  // A historical sheet can refer to an absent winner. Print the issue without
  // a dedication rather than inventing a recipient or wrapping a zero-length list.
  const a = articles.length, m = Math.max(1, tracks.length);
  // Visit every issue once per 12 shuffles, and every feasible article/song
  // pair before repeating. Advance one article when both wheels realign.
  let gcd = a, n = m;
  while (n) [gcd, n] = [n, gcd % n];
  const lap = Math.floor(modulo(shuffle, a * m) / (a * m / gcd));
  // A two-lap cycle uses three places instead of one so its wrap does not
  // repeat the last headline. Three is odd, hence still visits both residues.
  const phase = lap * (gcd === 2 ? 3 : 1);
  const article = articles[modulo(sessionKey % a + modulo(shuffle, a) + phase, a)];
  const track = tracks[modulo(shuffle, m)]; // best match opens the issue; Shuffle cycles only through valid alternatives
  const words = resolveShareEditorialWords(facts);
  const fill = (copy: string) => interpolateShareEditorial(copy, words);
  return { ...(track ?? { musicTitle: '', musicArtist: '' }), headline: customHeadline ?? fill(article.headline), subhead: fill(article.subhead),
    dispatch: fill(article.dispatch), footer: fill(article.footer), pairCount: a * m };
}

/** The eighth row becomes an overflow notice only when the roster exceeds eight. */
function visibleRoster<T>(rows: T[]) {
  return rows.length <= 8 ? { rows, overflow: undefined } : { rows: rows.slice(0, 7), overflow: rows.length - 7 };
}

/**
 * Pure data builder preparing display payload for the Session Share Card.
 * Fully decoupled from DOM/Canvas to enable deterministic unit testing.
 */
export function buildSessionShareCardData(
  session: PlaySession,
  context: BuildShareCardContext = {}
): SessionShareCardData {
  const {
    game,
    allSessions = [],
    players = [],
    locations = [],
    shuffleSeed,
    customHeadline,
    customCaption,
  } = context;
  const resolvedShuffleSeed = Number.isFinite(shuffleSeed) ? Math.trunc(shuffleSeed!) : 0;
  const sessionKey = stableHash(`${session.id}|${session.createdAt}|${session.gameId}`);
  const resolvedCustomHeadline = cleanCustomHeadline(customHeadline ?? customCaption);
  const { mode, resolved, winnerIds, coopOutcome } = resolveShareResult(session, game);

  // 2. Resolve common metadata
  const gameTitle = (game?.name || session.gameName || 'Trò chơi chưa rõ tên').trim();
  const coverUrl = game?.image?.trim() || game?.thumbnail?.trim() || session.gameThumbnail?.trim() || '';
  const tablePhotoUrl = Array.isArray(session.photos)
    ? session.photos.find((photo) => typeof photo === 'string' && photo.trim())?.trim() : undefined;
  const hasPlate = Boolean(coverUrl || tablePhotoUrl);
  const calendarDate = extractCalendarDate(session.datePlayed);
  const dateFormatted = calendarDate ? calendarDate.split('-').reverse().join('/') : 'Chưa rõ ngày';
  const filenameDate = calendarDate || 'play';

  // Canonical venue lookup
  let locationName: string | undefined;
  if (session.location && session.location.trim()) {
    const rawLoc = session.location.trim();
    const locKey = normalizeLocationKey(rawLoc);
    const matched = locations.find((l) => normalizeLocationKey(l.name) === locKey);
    locationName = matched ? matched.name : rawLoc;
  }

  const venueDateFormatted = locationName
    ? `${locationName} · ${dateFormatted}`
    : dateFormatted;

  // Duration
  let durationFormatted: string | undefined;
  if (typeof session.durationMinutes === 'number' && Number.isFinite(session.durationMinutes) && session.durationMinutes > 0) {
    const minutes = Math.round(session.durationMinutes), hours = Math.floor(minutes / 60);
    durationFormatted = [hours && `${hours} giờ`, minutes % 60 && `${minutes % 60} phút`].filter(Boolean).join(' ') || undefined;
  }

  // Player count
  const rawPlayers = Array.isArray(session.players) ? session.players : [];
  const playerCountFormatted = `${rawPlayers.length} người`;

  // Player map lookup
  const playerStoreMap = new Map<string, Player>();
  for (const p of players) {
    if (p.id) {
      playerStoreMap.set(p.id, p);
    }
  }

  const getPlayerDetails = (p: { playerId: string; playerName?: string }) => {
    const storePlayer = playerStoreMap.get(p.playerId);
    const resolvedName = (storePlayer?.name || p.playerName || 'Người chơi').trim();
    const avatar = resolvePlayerAvatar(storePlayer, resolvedName);
    return { playerId: p.playerId, playerName: resolvedName, ...avatar };
  };

  // Play #N calculation
  const targetGameId = session.gameId;
  const gameSessions = allSessions.filter((s) => {
    if (targetGameId && s.gameId) {
      return s.gameId === targetGameId;
    }
    return s.gameName?.toLowerCase() === session.gameName?.toLowerCase();
  });

  const hasCurrentSession = gameSessions.some((s) => s.id === session.id);
  const orderedSessions = hasCurrentSession ? [...gameSessions] : [...gameSessions, session];

  orderedSessions.sort((a, b) => {
    const dComp = (a.datePlayed || '').localeCompare(b.datePlayed || '');
    if (dComp !== 0) return dComp;
    const cComp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (cComp !== 0) return cComp;
    return (a.id || '').localeCompare(b.id || '');
  });

  const sessionIndex = orderedSessions.findIndex((s) => s.id === session.id);
  const playNumber = sessionIndex >= 0 ? sessionIndex + 1 : orderedSessions.length;
  const playIndexFormatted = `Ván số ${formatNumber(playNumber)}`;

  // Clean print serial, barcode, and colophon (never raw ISO timestamp)
  const ticketSerial = `SỐ ${String(playNumber).padStart(4, '0')}`;
  const dateCompact = (calendarDate || '').replace(/-/g, '') || '20261124';
  const ticketBarcode = `HEO-${playNumber}-${dateCompact}`;
  const colophonText = `${playIndexFormatted.toUpperCase()} · ${dateFormatted.toUpperCase()}`;

  const resultStatus: ShareCardResultStatus = resolved ? 'resolved' : 'pending';
  const base = {
    mode, gameTitle, coverUrl, tablePhotoUrl, dateFormatted, filenameDate, colophonText,
    issueLabel: `Số ${playNumber}${resolvedShuffleSeed ? `.${Math.abs(resolvedShuffleSeed) + 1}` : ''}`,
    locationName, venueDateFormatted, durationFormatted, playerCountFormatted, playIndexFormatted,
    playNumber, ticketSerial, ticketBarcode,
    resultStatus,
    isNewRecord: false, lowestScoreWins: false,
    shuffleSeed: resolvedShuffleSeed, customHeadline: resolvedCustomHeadline, customCaption: resolvedCustomHeadline,
  };
  const presentation = (desk: Desk, calloutBadge: string) => {
    if (!resolved) return { format: context.format, kicker: 'TIN BÀN ĐẤU', stamp: 'CHƯA CHỐT',
      calloutBadge: 'CHƯA CHỐT KẾT QUẢ', headline: resolvedCustomHeadline ?? 'Chưa chốt kết quả',
      subhead: 'Ván này chưa có kết quả cuối cùng.', dispatch: '', musicTitle: '', musicArtist: '', footer: '' };
    const { pairCount, ...copy } = selectEdition({ desk, mode, gameTitle,
      roster: rawPlayers.map(p => ({ name: getPlayerDetails(p).playerName, score: Number.isFinite(p.score) ? p.score : undefined, won: winnerIds.has(p.playerId) })),
      lowest: mode === 'points' && resolveSessionLowestScoreWins(session, game),
      durationMinutes: session.durationMinutes, teamScore: mode === 'coop' ? resolveSessionTeamScore(session) : undefined,
    }, sessionKey, resolvedShuffleSeed, resolvedCustomHeadline);
    return { ...copy, format: context.format ?? selectFormat(sessionKey, resolvedShuffleSeed, hasPlate, pairCount),
      kicker: 'THE TABLE CHRONICLE', stamp: calloutBadge, calloutBadge };
  };
  const tableDesk = rawPlayers.length >= 5 ? 'crowded' : 'standard';

  if (mode === 'coop') {
    const teamScore = resolveSessionTeamScore(session);
    const team = visibleRoster(rawPlayers.map(getPlayerDetails));
    return {
      ...base, ...presentation(coopOutcome === 'won' ? 'coopWon' : 'coopLost', coopOutcome === 'won' ? 'CẢ BÀN THẮNG' : 'CẢ BÀN THUA'),
      coopOutcome, teamScoreFormatted: teamScore === undefined ? undefined : formatNumber(teamScore),
      teamPlayers: team.rows, overflowTeamCount: team.overflow,
    };
  }

  let winnerGameStreak: number | undefined;
  if (winnerIds.size === 1) {
    const [winnerId] = winnerIds;
    let streak = 1;
    for (let i = sessionIndex - 1; i >= 0; i--) {
      if (!resolveShareResult(orderedSessions[i], game).winnerIds.has(winnerId)) break;
      streak++;
    }
    if (streak > 1) winnerGameStreak = streak;
  }

  if (mode === 'win_only') {
    // A shared win (e.g. a hidden-role team) isn't necessarily a score tie.
    const winners = rawPlayers.filter((p) => winnerIds.has(p.playerId));
    const others = rawPlayers.filter((p) => !winnerIds.has(p.playerId));
    const visible = visibleRoster([...winners, ...others]);
    const rows = visible.rows.map(getPlayerDetails);
    return {
      ...base, ...presentation(tableDesk, winners.length > 1 ? `${formatNumber(winners.length)} NGƯỜI CÙNG THẮNG` : 'VỀ NHẤT'),
      winnerGameStreak, winners: rows.slice(0, winners.length), otherPlayers: rows.slice(winners.length),
      overflowOtherCount: visible.overflow,
    };
  }

  const lowestScoreWins = resolveSessionLowestScoreWins(session, game);
  // Recorded results can break a points tie; don't give the lead row to a
  // non-winner merely because their name sorts ahead of the actual winner.
  const sorted = [...rawPlayers].sort((a, b) => {
    const winnerOrder = Number(winnerIds.has(b.playerId)) - Number(winnerIds.has(a.playerId));
    if (winnerOrder) return winnerOrder;
    if (Number.isFinite(a.score) && Number.isFinite(b.score) && a.score !== b.score) {
      return lowestScoreWins ? a.score! - b.score! : b.score! - a.score!;
    }
    if (Number.isFinite(a.score) !== Number.isFinite(b.score)) return Number.isFinite(a.score) ? -1 : 1;
    return (a.rank ?? Infinity) - (b.rank ?? Infinity) || (a.playerName || '').localeCompare(b.playerName || '');
  });
  const topScore = sorted[0]?.score;
  const runnerScore = sorted[1]?.score;
  const scoreMargin = resolved && winnerIds.size === 1 && topScore !== undefined && runnerScore !== undefined
    ? (lowestScoreWins ? runnerScore - topScore : topScore - runnerScore) : undefined;
  // If an imported manual winner did not win on points, don't claim a margin.
  const margin = scoreMargin !== undefined && scoreMargin >= 0 ? scoreMargin : undefined;
  const close = margin !== undefined && margin > 0 && margin <= 2;
  const blowout = margin !== undefined && !close &&
    (margin >= 15 || (runnerScore !== undefined && runnerScore > 0 && margin / runnerScore >= 0.25));
  const shared = winnerIds.size > 1;
  const desk: Desk = shared ? 'tie' : lowestScoreWins ? 'lowest' : close ? 'close' : blowout ? 'blowout' : tableDesk;

  // Compare only settled, earlier points results for this game.
  let previousBest: number | undefined;
  if (resolved) {
    for (const previous of orderedSessions.slice(0, sessionIndex)) {
      const result = resolveShareResult(previous, game);
      if (!result.resolved || result.mode !== 'points') continue;
      for (const { score } of previous.players) {
        if (previousBest === undefined || (lowestScoreWins ? score! < previousBest : score! > previousBest)) previousBest = score!;
      }
    }
  }
  const isNewRecord = previousBest !== undefined && topScore !== undefined && (lowestScoreWins ? topScore < previousBest : topScore > previousBest);
  const calloutBadge = isNewRecord ? '★ KỶ LỤC MỚI' : shared ? 'ĐỒNG HẠNG NHẤT'
    : close ? `SÁT NÚT · +${formatNumber(margin)}` : blowout ? `THẮNG ĐẬM · +${formatNumber(margin)}`
    : margin === 0 ? 'PHÂN ĐỊNH HÒA' : margin !== undefined ? `+${formatNumber(margin)} ĐIỂM CÁCH BIỆT` : 'VỀ NHẤT';
  const microTag = shared ? 'Đồng hạng nhất' : close ? `Sát nút · +${formatNumber(margin)} điểm`
    : margin === 0 ? 'Phân định hòa' : margin !== undefined ? `+${formatNumber(margin)} điểm cách biệt` : undefined;
  let rank = 1;
  const leaderboard = visibleRoster(sorted.map((p, i): ShareCardPointsPlayer => {
    const isWinner = winnerIds.has(p.playerId);
    if (i && (p.score !== sorted[i - 1].score || isWinner !== winnerIds.has(sorted[i - 1].playerId))) rank = i + 1;
    const score = Number.isFinite(p.score) ? p.score! : 0;
    const ratio = !resolved ? 0 : lowestScoreWins ? Math.max(1, topScore ?? 0) / Math.max(1, score)
      : topScore && topScore > 0 ? Math.max(0, score) / topScore : 1;
    return {
      ...getPlayerDetails(p), rank: resolved ? p.rank ?? rank : 0, score,
      scoreFormatted: Number.isFinite(p.score) ? formatNumber(score) : '—', isWinner,
      scorePercentage: resolved ? Math.max(15, Math.min(100, Math.round(ratio * 100))) : 0,
      microTag: isWinner ? microTag : undefined,
      gapFromLeaderText: resolved && !isWinner && topScore !== undefined && score !== topScore
        ? `${score > topScore ? '+' : '-'}${formatNumber(Math.abs(score - topScore))}` : undefined,
    };
  }));
  return {
    ...base, ...presentation(desk, calloutBadge), lowestScoreWins, isNewRecord, winnerGameStreak,
    leaderboard: leaderboard.rows, overflowPlayerCount: leaderboard.overflow,
  };
}