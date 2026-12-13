import type {
  BoardGame,
  FirstPlayerMethod,
  GameScoringMode,
  GameStatus,
  Player,
  PlayerScore,
  PlaySession,
} from '../types';
import {
  getSessionWinners,
  isCompletedResultSession,
  isCoopSession,
  isWinOnlySession,
  toLocalCalendarDate,
  toLocalYearMonth,
} from './utils';
import { resolveSessionLowestScoreWins } from './sessionResults';
import {
  calculateTableAdjustedRatings,
  compareHeadToHeadInSession,
  compareSessionsChronologicallyAsc,
  getGroupLeaderboardMinPlays,
} from './playerMetrics';

/**
 * Lightweight player score entry accepted by Year-in-Review (compatible with both full Vault and PublicSnapshot).
 */
export interface RecapPlayerScoreInput {
  playerId: string;
  playerName: string;
  score?: number;
  rank?: number;
  isWinner: boolean;
}

/**
 * Lightweight session shape accepted by Year-in-Review (requires zero private fields like notes, photos, or locations).
 */
export interface RecapSessionInput {
  id: string;
  status?: 'completed' | 'in_progress' | 'draft';
  gameId: string;
  gameName?: string;
  gameThumbnail?: string;
  datePlayed: string;
  durationMinutes?: number;
  players: readonly RecapPlayerScoreInput[];
  winnerIds?: readonly string[];
  winnerId?: string;
  lowestScoreWins?: boolean;
  teamScore?: number;
  isCoop?: boolean;
  scoringMode?: GameScoringMode;
  coopOutcome?: 'won' | 'lost';
  firstPlayerMethod?: FirstPlayerMethod;
  firstPlayerId?: string;
  createdAt?: string;
}

/**
 * Lightweight board game shape accepted by Year-in-Review (compatible with both BoardGame and PublicSnapshot).
 */
export interface RecapGameInput {
  id: string;
  bggId?: string;
  name: string;
  thumbnail?: string;
  image?: string;
  minPlayers?: number;
  maxPlayers?: number;
  playingTime?: number;
  yearPublished?: number;
  bggRating?: number;
  status?: GameStatus;
  scoringMode?: GameScoringMode;
  lowestScoreWins?: boolean;
  isCooperative?: boolean;
  addedDate?: string;
}

/**
 * Lightweight player shape accepted by Year-in-Review (compatible with both Player and PublicSnapshot).
 */
export interface RecapPlayerInput {
  id: string;
  name: string;
  nickname?: string;
  avatar?: string;
  avatarIsDefault?: boolean;
  color?: string;
  createdAt?: string;
}

/**
 * Input parameters for {@link computeYearRecap}.
 */
export interface ComputeYearRecapInput {
  /** All recorded sessions across history (completed + drafts; used to filter the target year and detect Breakout New Games). */
  sessions: readonly RecapSessionInput[];
  /** Game catalog entries for resolving names, cover art, and cooperative/scoring rules. */
  games: readonly RecapGameInput[];
  /** Registered crew members for resolving display names and avatars. */
  players: readonly RecapPlayerInput[];
  /** Target calendar year (e.g. 2026). */
  year: number;
  /** Optional clock override for deterministic `isCurrentCalendarYear` evaluation in tests. */
  referenceDate?: Date;
}

/**
 * Yearly leaderboard qualification rules and fallback state.
 */
export interface YearRecapQualification {
  /** Minimum competitive plays in the target year needed for qualified rankings & awards. */
  minPlaysRequired: number;
  /** True when nobody met the standard 5% threshold and the floor fell back to 3 competitive plays. */
  usedFallbackThreshold: boolean;
  /** Number of players meeting `minPlaysRequired` in the target year. */
  qualifiedPlayerCount: number;
}

/**
 * Top-level metadata for the computed Year-in-Review snapshot.
 */
export interface YearRecapMeta {
  /** Target recap year. */
  year: number;
  /** All years that have at least 1 completed session, ordered descending (newest first). */
  availableYears: number[];
  /** Latest local calendar date (`YYYY-MM-DD`) played within `year`. */
  lastSessionDate: string;
  /** True when `year` matches `referenceDate.getFullYear()`. */
  isCurrentCalendarYear: boolean;
  /** Yearly leaderboard qualification summary. */
  qualification: YearRecapQualification;
}

/**
 * Difference and percentage delta for a single KPI vs the previous year.
 */
export interface YearRecapMetricDelta {
  /** Previous year's value. */
  previous: number;
  /** Signed difference (`current - previous`). */
  delta: number;
  /** Rounded percentage change vs previous year, or `null` when previous value was `0`. */
  percentChange: number | null;
}

/**
 * Year-over-year comparison against `year - 1`.
 */
export interface YearRecapComparison {
  /** Calendar year compared against (`year - 1`). */
  previousYear: number;
  /** Completed sessions delta. */
  plays: YearRecapMetricDelta;
  /** Total play duration (minutes) delta. */
  minutes: YearRecapMetricDelta;
  /** Distinct play days delta. */
  playDays: YearRecapMetricDelta;
}

/**
 * Hero summary metrics across all completed sessions in the target year.
 */
export interface YearRecapHero {
  /** Total completed sessions (competitive + co-op). */
  totalPlays: number;
  /** Completed competitive sessions. */
  competitivePlays: number;
  /** Completed cooperative sessions. */
  coopPlays: number;
  /** Total duration across completed sessions in minutes. */
  totalMinutes: number;
  /** Number of distinct calendar dates (`YYYY-MM-DD`) with at least 1 completed session. */
  distinctPlayDays: number;
  /** Number of distinct board game IDs played in completed sessions. */
  uniqueGamesPlayed: number;
  /** Number of distinct players with at least 1 completed session in the year. */
  activePlayersCount: number;
  /** Comparison with `year - 1`, or `null` when the previous year had 0 completed sessions. */
  vsPreviousYear: YearRecapComparison | null;
}

/**
 * Monthly activity data point (1..12) for the yearly rhythm chart.
 */
export interface YearRecapMonthPoint {
  /** 1-based calendar month (`1` = Jan .. `12` = Dec). */
  month: number;
  /** Completed sessions played in this month. */
  plays: number;
  /** Total duration (minutes) played in this month. */
  minutes: number;
  /** Distinct calendar play days in this month. */
  playDays: number;
  /** True only for the single winning `peakMonth` of the year. */
  isPeak: boolean;
}

/**
 * Single highest-volume play day in the target year.
 */
export interface YearRecapMarathonDay {
  /** Local calendar date (`YYYY-MM-DD`). */
  date: string;
  /** Completed sessions played on this day. */
  plays: number;
  /** Total duration (minutes) logged on this day. */
  minutes: number;
  /** Distinct board games played on this day. */
  uniqueGames: number;
}

/**
 * Yearly cadence: 12-month breakdown, peak month, and marathon play day.
 */
export interface YearRecapRhythm {
  /** Exactly 12 monthly entries ordered from month `1` to `12`. */
  monthly: YearRecapMonthPoint[];
  /** Month with the highest completed play count (tie-break: minutes desc, then latest month). */
  peakMonth: YearRecapMonthPoint;
  /** Calendar day with the highest completed play count (tie-break: minutes desc, then latest date). */
  marathonDay: YearRecapMarathonDay;
}

/**
 * Compact player identity reference used in awards and rivalries.
 */
export interface YearRecapPlayerRef {
  playerId: string;
  name: string;
  avatar?: string;
}

/**
 * Headline MVP award payload (Table-Adjusted Rating + Win Rate context).
 */
export interface YearRecapMvpAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Primary headline metric: Table-Adjusted Rating (rounded to 2 decimals). */
  value: number;
  /** Competitive plays in the target year. */
  plays: number;
  /** Competitive wins in the target year. */
  wins: number;
  /** Rounded competitive win percentage (`0..100`). */
  winRate: number;
  /** Raw Table-Adjusted Rating in the target year. */
  tableRating: number;
}

/**
 * Rising Star award payload: largest relative year-over-year Table Rating surge among non-MVP players qualified in both years.
 */
export interface YearRecapRisingStarAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Primary headline metric: relative Table Rating gain (%) vs previous year (1 decimal). */
  value: number;
  plays: number;
  previousYear: number;
  previousRating: number;
  currentRating: number;
  delta: number;
  percentGain: number;
}

/**
 * Secret Weapon award payload: qualified player/game pair with largest Table Rating surge over own yearly average.
 */
export interface YearRecapSecretWeaponAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Primary headline metric: surge ratio (`gameTableRating / ownTableRating`, 2 decimals). */
  value: number;
  gameId: string;
  gameName: string;
  thumbnail?: string;
  image?: string;
  wins: number;
  plays: number;
  winRate: number;
  gameTableRating: number;
  ownTableRating: number;
  surgeRatio: number;
}

/**
 * Boss Hunter award payload: qualified player with highest win-streak-break rate (`bossKills / competitivePlays`).
 */
export interface YearRecapBossHunterAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Primary headline metric: streak-break rate (%) per competitive play (1 decimal). */
  value: number;
  bossKills: number;
  plays: number;
  killRate: number;
}

/**
 * Big-Table Ace award payload: qualified player with highest Table-Adjusted Rating on 5+ player tables.
 */
export interface YearRecapBigTableAceAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Primary headline metric: 5+ player Table-Adjusted Rating (2 decimals). */
  value: number;
  bigTableRating: number;
  wins: number;
  plays: number;
  winRate: number;
}

/**
 * 5 Balanced Standout Performers awards (`1 MVP Spotlight + 2x2`).
 * Each field is nullable when qualification or minimum sample criteria are not met.
 */
export interface YearRecapAwards {
  /** Highest Table-Adjusted Rating among qualified players in the target year (includes Win Rate context). */
  mvpTableRating: YearRecapMvpAward | null;
  /** Non-MVP qualified player in both `year` and `year - 1` with highest relative Table Rating % gain. */
  risingStar: YearRecapRisingStarAward | null;
  /** Qualified player/game pair with highest surgeRatio (`gameTableRating / ownTableRating`, >= 5 plays, >= 2 wins, >= 1.0x). */
  secretWeapon: YearRecapSecretWeaponAward | null;
  /** Qualified player with highest rate of snapping opponents' >= 2-game win streaks (`bossKills / plays`). */
  bossHunter: YearRecapBossHunterAward | null;
  /** Qualified player with highest Table-Adjusted Rating across 5+ player competitive tables (>= 5 plays, >= 1 win). */
  bigTableAce: YearRecapBigTableAceAward | null;
}

/**
 * Top individual winner for a highlighted competitive board game in the target year.
 */
export interface YearRecapGameWinner {
  playerId: string;
  name: string;
  avatar?: string;
  wins: number;
  plays: number;
  winRate: number;
}

/**
 * Most-played board game of the target year.
 */
export interface YearRecapGameOfTheYear {
  gameId: string;
  name: string;
  thumbnail?: string;
  image?: string;
  plays: number;
  minutes: number;
  /** Rounded share (%) of total completed plays in the target year. */
  sharePercent: number;
  /** Top competitive winner of this game in the target year, or `null` if co-op or winless. */
  topWinner: YearRecapGameWinner | null;
}

/**
 * Top newly introduced game whose first recorded play in full vault history fell within the target year.
 */
export interface YearRecapBreakoutGame {
  gameId: string;
  name: string;
  thumbnail?: string;
  image?: string;
  plays: number;
  minutes: number;
  /** Local calendar date (`YYYY-MM-DD`) of this game's very first historical play. */
  firstPlayedDate: string;
}

/**
 * Ranked game summary row for the Top 5 games of the year.
 */
export interface YearRecapTopGame {
  gameId: string;
  name: string;
  thumbnail?: string;
  image?: string;
  plays: number;
  minutes: number;
  sharePercent: number;
}

/**
 * Top co-op game summary inside {@link YearRecapCoopFront}.
 */
export interface YearRecapCoopGameSummary {
  gameId: string;
  name: string;
  thumbnail?: string;
  image?: string;
  plays: number;
  teamWins: number;
  winRate: number;
}

/**
 * Cooperative campaign / team play summary for the target year (`null` when 0 co-op sessions occurred).
 */
export interface YearRecapCoopFront {
  totalPlays: number;
  teamWins: number;
  teamLosses: number;
  winRate: number;
  topCoopGame: YearRecapCoopGameSummary | null;
}

/**
 * Featured games and co-op section of the Year-in-Review.
 */
export interface YearRecapGameSpotlight {
  gameOfTheYear: YearRecapGameOfTheYear;
  /** Most played game that debuted historically in `year` with >= 2 plays, or `null` if none qualify. */
  breakoutNewGame: YearRecapBreakoutGame | null;
  /** Top 5 most played games in `year` (competitive + co-op). */
  topGames: YearRecapTopGame[];
  /** Co-op front summary, or `null` when `hero.coopPlays === 0`. */
  coopFront: YearRecapCoopFront | null;
}

/**
 * Closest competitive head-to-head rivalry of the target year (>= 5 shared plays).
 */
export interface YearRecapRivalry {
  playerA: YearRecapPlayerRef;
  playerB: YearRecapPlayerRef;
  winsA: number;
  winsB: number;
  ties: number;
  totalMeetings: number;
  /** Proximity to a 50-50 split on a 0..100 scale (`100` = dead even). */
  closenessScore: number;
  /** Comma-separated ID pair `"playerAId,playerBId"` ready for `?h2h=` links. */
  h2hParam: string;
}

/**
 * Per-player game highlight (Signature or Nemesis game) scoped to the target year.
 */
export interface YearRecapGameHighlight {
  gameId: string;
  name: string;
  thumbnail?: string;
  image?: string;
  plays: number;
  wins: number;
  winRate: number;
  /** Qualification threshold applied when selecting this highlight (`>= 3`). */
  minPlaysUsed: number;
}

/**
 * Per-player opponent highlight (Favorite Opponent or Nemesis Opponent) scoped to the target year.
 */
export interface YearRecapOpponentHighlight {
  playerId: string;
  name: string;
  avatar?: string;
  wins: number;
  losses: number;
  ties: number;
  totalMeetings: number;
  winRate: number;
}

/**
 * Complete Year-in-Review breakdown for a single player who participated in >= 1 completed session in `year`.
 */
export interface PlayerYearRecap {
  playerId: string;
  name: string;
  nickname?: string;
  avatar?: string;
  color?: string;
  totalPlays: number;
  competitivePlays: number;
  coopPlays: number;
  playDaysAttended: number;
  /** Rounded percentage (`0..100`) of `hero.distinctPlayDays` attended. */
  attendanceRate: number;
  wins: number;
  runnerUps: number;
  coopWins: number;
  winRate: number;
  tableRating: number;
  isQualified: boolean;
  /** 1-based rank among qualified players by Table Rating, or `null` if unqualified. */
  tableRatingRank: number | null;
  /** 1-based rank among qualified players by Win Rate, or `null` if unqualified. */
  winRateRank: number | null;
  longestWinStreak: number;
  uniqueGamesPlayed: number;
  signatureGame: YearRecapGameHighlight | null;
  nemesisGame: YearRecapGameHighlight | null;
  favoriteOpponent: YearRecapOpponentHighlight | null;
  nemesisOpponent: YearRecapOpponentHighlight | null;
  closestRival: YearRecapOpponentHighlight | null;
}

/**
 * Ice Age drama award payload: longest consecutive competitive winless streak (>= 3 games).
 */
export interface YearRecapIceAgeAward {
  playerId: string;
  name: string;
  avatar?: string;
  /** Consecutive competitive games without a win. */
  streakLength: number;
  /** Total competitive plays in the target year. */
  plays: number;
  /** Local calendar date (`YYYY-MM-DD`) when the streak began. */
  startDate: string;
  /** Local calendar date (`YYYY-MM-DD`) when the streak reached its final loss. */
  endDate: string;
}

/**
 * Kryptonite Title drama award payload: deepest negative Table Rating gap on a single title vs own average.
 */
export interface YearRecapKryptoniteTitleAward {
  playerId: string;
  name: string;
  avatar?: string;
  gameId: string;
  gameName: string;
  thumbnail?: string;
  image?: string;
  wins: number;
  plays: number;
  winRate: number;
  gameTableRating: number;
  ownTableRating: number;
  ratingDrop: number;
}

/**
 * Heartbreaker drama award payload: highest rate of narrow defeats (0 <= margin <= 2 pts) in scored competitive plays.
 */
export interface YearRecapHeartbreakerAward {
  playerId: string;
  name: string;
  avatar?: string;
  heartbreakRate: number;
  heartbreakCount: number;
  scoredPlays: number;
  mostPainfulGameName?: string;
}

/**
 * First-Player Curse drama award payload: deepest relative rating drop when starting first vs going later.
 */
export interface YearRecapFirstPlayerCurseAward {
  playerId: string;
  name: string;
  avatar?: string;
  firstPlayerStarts: number;
  winsWhenFirst: number;
  lossesWhenFirst: number;
  firstPlayerRating: number;
  nonFirstRating: number;
  percentDrop: number;
}

/**
 * Always the Bridesmaid drama award payload: highest 2nd-place finish rate among qualified players (>= 2 runner-ups).
 */
export interface YearRecapAlwaysBridesmaidAward {
  playerId: string;
  name: string;
  avatar?: string;
  runnerUpRate: number;
  runnerUpCount: number;
  plays: number;
}

/**
 * 5 Balanced Drama & Plot Twist awards (`1 Featured Spotlight + 2x2`).
 * Each field is nullable when qualification or minimum sample criteria are not met.
 */
export interface YearRecapDramaAwards {
  /** Longest consecutive competitive winless streak in the target year (>= 3 games). */
  iceAge: YearRecapIceAgeAward | null;
  /** Qualified player/game pair with deepest negative ratingDrop (`gameTableRating - ownTableRating`, >= 5 plays, wins < plays). */
  kryptoniteTitle: YearRecapKryptoniteTitleAward | null;
  /** Qualified player with highest narrow-loss rate (0 <= margin <= 2 pts, >= 5 scored plays, prefers >= 3 heartbreaks). */
  heartbreaker: YearRecapHeartbreakerAward | null;
  /** Qualified player with deepest relative rating drop when going 1st vs going later (>= 5 starts & >= 5 later seats). */
  firstPlayerCurse: YearRecapFirstPlayerCurseAward | null;
  /** Qualified player (>= 2 runner-ups) with highest 2nd-place finish rate across scored competitive plays. */
  alwaysBridesmaid: YearRecapAlwaysBridesmaidAward | null;
}

/**
 * Group-wide First-Player Reality Check summary (`null` when < 10 competitive sessions record a valid `firstPlayerId`).
 */
export interface YearRecapFirstPlayerInsight {
  trackedSessions: number;
  firstPlayerWins: number;
  firstPlayerWinRate: number;
  expectedWinRate: number;
  firstPlayerIndex: number;
}

/**
 * Complete computed payload for the BoardGame Vault Year-in-Review feature.
 */
export interface YearRecapData {
  meta: YearRecapMeta;
  hero: YearRecapHero;
  rhythm: YearRecapRhythm;
  awards: YearRecapAwards;
  dramaAwards: YearRecapDramaAwards;
  firstPlayerInsight: YearRecapFirstPlayerInsight | null;
  gameSpotlight: YearRecapGameSpotlight;
  rivalryOfTheYear: YearRecapRivalry | null;
  players: PlayerYearRecap[];
}

const YEAR_FALLBACK_MIN_PLAYS = 3;
const YEAR_RIVALRY_MIN_MEETINGS = 5;
const YEAR_RIVALRY_PREFERRED_MEETINGS = 10;
const YEAR_GAME_HIGHLIGHT_MIN_PLAYS = 3;
const YEAR_NEMESIS_MAX_WIN_RATE = 40;
const YEAR_SECRET_WEAPON_MIN_PLAYS = 5;
const YEAR_SECRET_WEAPON_MIN_WINS = 2;
const YEAR_SECRET_WEAPON_MIN_RATING = 1.0;
const YEAR_BIG_TABLE_MIN_PLAYERS = 5;
const YEAR_BIG_TABLE_MIN_PLAYS = 5;
const YEAR_RISING_STAR_MIN_DELTA = 0.01;
const YEAR_RUNNER_UP_MIN_COUNT = 2;
const YEAR_ICE_AGE_MIN_STREAK = 3;
const YEAR_DRAMA_MIN_SAMPLE = 5;
const YEAR_HEARTBREAK_MAX_MARGIN = 2;
const YEAR_HEARTBREAK_PREFERRED_COUNT = 3;
const YEAR_FIRST_PLAYER_INSIGHT_MIN_PLAYS = 10;
const DEFAULT_GAME_THUMBNAIL = '';

function adaptGame(game: RecapGameInput): BoardGame {
  const adapted: BoardGame & { isCooperative?: boolean } = {
    id: game.id,
    ...(game.bggId ? { bggId: game.bggId } : {}),
    name: game.name || 'Board Game',
    thumbnail: game.thumbnail || '',
    image: game.image || game.thumbnail || '',
    description: '',
    minPlayers: game.minPlayers ?? 1,
    maxPlayers: game.maxPlayers ?? 4,
    playingTime: game.playingTime ?? 0,
    yearPublished: game.yearPublished ?? 0,
    ...(typeof game.bggRating === 'number' ? { bggRating: game.bggRating } : {}),
    status: game.status ?? 'own',
    ...(game.scoringMode ? { scoringMode: game.scoringMode } : {}),
    ...(typeof game.lowestScoreWins === 'boolean'
      ? { lowestScoreWins: game.lowestScoreWins }
      : {}),
    addedDate: game.addedDate ?? '',
  };
  if (typeof game.isCooperative === 'boolean') {
    adapted.isCooperative = game.isCooperative;
  }
  return adapted;
}

function adaptPlayer(player: RecapPlayerInput): Player {
  return {
    id: player.id,
    name: player.name || 'Player',
    ...(player.nickname ? { nickname: player.nickname } : {}),
    ...(player.avatar !== undefined ? { avatar: player.avatar } : {}),
    ...(typeof player.avatarIsDefault === 'boolean'
      ? { avatarIsDefault: player.avatarIsDefault }
      : {}),
    color: player.color || '#E5734F',
    createdAt: player.createdAt ?? '',
  };
}

function adaptSession(session: RecapSessionInput): PlaySession {
  const players: PlayerScore[] = Array.isArray(session.players)
    ? session.players.map((p) => ({
        playerId: p.playerId,
        playerName: p.playerName || 'Player',
        ...(typeof p.score === 'number' && Number.isFinite(p.score) ? { score: p.score } : {}),
        ...(typeof p.rank === 'number' && Number.isFinite(p.rank) ? { rank: p.rank } : {}),
        isWinner: Boolean(p.isWinner),
      }))
    : [];

  return {
    id: session.id,
    ...(session.status ? { status: session.status } : {}),
    gameId: session.gameId,
    gameName: session.gameName || 'Board Game',
    gameThumbnail: session.gameThumbnail || DEFAULT_GAME_THUMBNAIL,
    datePlayed: session.datePlayed,
    ...(typeof session.durationMinutes === 'number' && Number.isFinite(session.durationMinutes)
      ? { durationMinutes: session.durationMinutes }
      : {}),
    players,
    ...(Array.isArray(session.winnerIds) ? { winnerIds: [...session.winnerIds] } : {}),
    ...(session.winnerId ? { winnerId: session.winnerId } : {}),
    ...(typeof session.lowestScoreWins === 'boolean'
      ? { lowestScoreWins: session.lowestScoreWins }
      : {}),
    ...(typeof session.teamScore === 'number' && Number.isFinite(session.teamScore)
      ? { teamScore: session.teamScore }
      : {}),
    ...(typeof session.isCoop === 'boolean' ? { isCoop: session.isCoop } : {}),
    ...(session.scoringMode ? { scoringMode: session.scoringMode } : {}),
    ...(session.coopOutcome ? { coopOutcome: session.coopOutcome } : {}),
    firstPlayerMethod: session.firstPlayerMethod ?? 'manual',
    ...(session.firstPlayerId ? { firstPlayerId: session.firstPlayerId } : {}),
    createdAt: session.createdAt ?? session.datePlayed ?? '',
  };
}

function getUniqueSeatPlayers(session: PlaySession): PlayerScore[] {
  const raw = Array.isArray(session.players) ? session.players : [];
  if (raw.length === 0) return [];
  const seen = new Set<string>();
  const unique: PlayerScore[] = [];
  for (const entry of raw) {
    if (!entry?.playerId || seen.has(entry.playerId)) continue;
    seen.add(entry.playerId);
    unique.push(entry);
  }
  return unique;
}

function getSessionDuration(session: PlaySession): number {
  return typeof session.durationMinutes === 'number' &&
    Number.isFinite(session.durationMinutes) &&
    session.durationMinutes > 0
    ? Math.round(session.durationMinutes)
    : 0;
}

function compareNames(aName: string, aId: string, bName: string, bId: string): number {
  const cmp = aName.localeCompare(bName, 'vi', { sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return aId.localeCompare(bId);
}

function buildMetricDelta(current: number, previous: number): YearRecapMetricDelta {
  const delta = current - previous;
  const percentChange = previous > 0 ? Math.round((delta / previous) * 100) : null;
  return { previous, delta, percentChange };
}

function isScoredCompetitiveSession(session: PlaySession, game?: BoardGame): boolean {
  const uniquePlayers = getUniqueSeatPlayers(session);
  if (uniquePlayers.length < 2) return false;
  if (isWinOnlySession(session, game)) return false;

  const rankedPlayers = uniquePlayers.filter(
    (p) => typeof p.rank === 'number' && Number.isFinite(p.rank) && p.rank > 0
  );
  if (rankedPlayers.length === uniquePlayers.length) {
    return true;
  }

  const scoredPlayers = uniquePlayers.filter(
    (p) => typeof p.score === 'number' && Number.isFinite(p.score)
  );
  return scoredPlayers.length === uniquePlayers.length;
}

function getRunnerUpPlayerIds(session: PlaySession, game?: BoardGame): Set<string> {
  const uniquePlayers = getUniqueSeatPlayers(session);
  if (uniquePlayers.length < 2) return new Set();
  if (isWinOnlySession(session, game)) return new Set();

  const winnerIds = new Set(getSessionWinners(session, game).map((w) => w.playerId));
  if (winnerIds.size === 0 || winnerIds.size >= uniquePlayers.length) {
    return new Set();
  }

  // Prefer explicit rank === 2 when every player carries a valid positive rank
  const rankedPlayers = uniquePlayers.filter(
    (p) => typeof p.rank === 'number' && Number.isFinite(p.rank) && p.rank > 0
  );
  if (rankedPlayers.length === uniquePlayers.length) {
    return new Set(
      rankedPlayers
        .filter((p) => p.rank === 2 && !winnerIds.has(p.playerId))
        .map((p) => p.playerId)
    );
  }

  // If 2+ players tied for 1st place, there is no 2nd place (next rank is 3rd)
  if (winnerIds.size >= 2) {
    return new Set();
  }

  // Single winner: inspect finite scores among non-winners
  const scoredPlayers = uniquePlayers.filter(
    (p) => typeof p.score === 'number' && Number.isFinite(p.score)
  );
  if (scoredPlayers.length !== uniquePlayers.length) {
    return new Set();
  }

  const lowestWins = resolveSessionLowestScoreWins(session, game);
  const nonWinners = scoredPlayers.filter((p) => !winnerIds.has(p.playerId));
  if (nonWinners.length === 0) return new Set();

  let bestRunnerUpScore = nonWinners[0].score as number;
  for (let i = 1; i < nonWinners.length; i += 1) {
    const score = nonWinners[i].score as number;
    if (lowestWins ? score < bestRunnerUpScore : score > bestRunnerUpScore) {
      bestRunnerUpScore = score;
    }
  }

  return new Set(
    nonWinners
      .filter((p) => p.score === bestRunnerUpScore)
      .map((p) => p.playerId)
  );
}

/**
 * Returns all distinct calendar years containing at least 1 completed session, sorted descending (newest first).
 */
export function getAvailableRecapYears(sessions: readonly RecapSessionInput[]): number[] {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];
  const years = new Set<number>();

  for (const rawSession of sessions) {
    const session = adaptSession(rawSession);
    if (!isCompletedResultSession(session)) continue;
    const ym = toLocalYearMonth(session.datePlayed || session.createdAt);
    if (!ym) continue;
    const yr = Number(ym.year);
    if (Number.isInteger(yr) && yr > 0) {
      years.add(yr);
    }
  }

  return Array.from(years).sort((a, b) => b - a);
}

interface ParsedCompletedSession {
  session: PlaySession;
  localDate: string;
  year: number;
  month: number;
  duration: number;
}

interface PlayerAccumulator {
  playerId: string;
  name: string;
  nickname?: string;
  avatar?: string;
  color?: string;
  totalPlays: number;
  competitivePlays: number;
  scoredCompetitivePlays: number;
  coopPlays: number;
  playDays: Set<string>;
  wins: number;
  runnerUps: number;
  coopWins: number;
  uniqueGames: Set<string>;
  perGameComp: Map<
    string,
    { gameId: string; plays: number; wins: number; actualWinShares: number; expectedWins: number }
  >;
}

/**
 * Computes the complete Year-in-Review analytics payload for a target calendar year.
 * Returns `null` when the target year has 0 completed sessions.
 */
export function computeYearRecap({
  sessions,
  games,
  players,
  year,
  referenceDate = new Date(),
}: ComputeYearRecapInput): YearRecapData | null {
  if (!Array.isArray(sessions) || sessions.length === 0 || !Number.isInteger(year)) {
    return null;
  }

  const gamesById = new Map<string, BoardGame>();
  for (const g of games || []) {
    if (g?.id) gamesById.set(g.id, adaptGame(g));
  }

  const playersById = new Map<string, Player>();
  for (const p of players || []) {
    if (p?.id) playersById.set(p.id, adaptPlayer(p));
  }

  // Single O(N) pass across full vault history to partition years, historical game debuts, and available years
  const availableYearSet = new Set<number>();
  const historicalFirstYearByGame = new Map<string, { year: number; firstDate: string }>();
  const targetYearParsed: ParsedCompletedSession[] = [];
  const prevYearParsed: ParsedCompletedSession[] = [];

  for (const rawSession of sessions) {
    const session = adaptSession(rawSession);
    if (!isCompletedResultSession(session)) continue;

    const dateAnchor = session.datePlayed || session.createdAt;
    const localDate = toLocalCalendarDate(dateAnchor);
    const ym = toLocalYearMonth(dateAnchor);
    if (!localDate || !ym) continue;

    const sessionYear = Number(ym.year);
    if (!Number.isInteger(sessionYear) || sessionYear <= 0) continue;

    availableYearSet.add(sessionYear);

    const existingFirst = historicalFirstYearByGame.get(session.gameId);
    if (
      !existingFirst ||
      sessionYear < existingFirst.year ||
      (sessionYear === existingFirst.year && localDate < existingFirst.firstDate)
    ) {
      historicalFirstYearByGame.set(session.gameId, { year: sessionYear, firstDate: localDate });
    }

    const parsed: ParsedCompletedSession = {
      session,
      localDate,
      year: sessionYear,
      month: ym.month,
      duration: getSessionDuration(session),
    };

    if (sessionYear === year) {
      targetYearParsed.push(parsed);
    } else if (sessionYear === year - 1) {
      prevYearParsed.push(parsed);
    }
  }

  if (targetYearParsed.length === 0) {
    return null;
  }

  const availableYears = Array.from(availableYearSet).sort((a, b) => b - a);

  // Partition target year into competitive vs co-op using Set O(N)
  const coopSessionIds = new Set<string>();
  const yearSessions: PlaySession[] = [];
  const yearCompetitiveSessions: PlaySession[] = [];
  const yearCoopSessions: PlaySession[] = [];

  for (const entry of targetYearParsed) {
    const { session } = entry;
    yearSessions.push(session);
    const game = gamesById.get(session.gameId);
    if (isCoopSession(session, game)) {
      coopSessionIds.add(session.id);
      yearCoopSessions.push(session);
    } else {
      yearCompetitiveSessions.push(session);
    }
  }

  // Hero & Rhythm & Game Spotlight accumulators
  let totalMinutes = 0;
  let lastSessionDate = '';
  const distinctPlayDaysSet = new Set<string>();
  const uniqueGamesSet = new Set<string>();
  const activePlayerIdsSet = new Set<string>();

  const monthlyMap = new Map<number, { plays: number; minutes: number; days: Set<string> }>();
  for (let m = 1; m <= 12; m += 1) {
    monthlyMap.set(m, { plays: 0, minutes: 0, days: new Set() });
  }

  const dayMap = new Map<string, { plays: number; minutes: number; games: Set<string> }>();

  const gameAggMap = new Map<
    string,
    {
      gameId: string;
      name: string;
      thumbnail?: string;
      image?: string;
      plays: number;
      minutes: number;
      compWinnerMap: Map<string, { wins: number; plays: number }>;
      coopPlays: number;
      coopTeamWins: number;
    }
  >();

  const playerAccMap = new Map<string, PlayerAccumulator>();
  const ensurePlayerAcc = (playerId: string, fallbackName?: string): PlayerAccumulator => {
    const existing = playerAccMap.get(playerId);
    const storePlayer = playersById.get(playerId);
    if (existing) {
      if (storePlayer) {
        existing.name = storePlayer.name;
        existing.nickname = storePlayer.nickname;
        existing.avatar = storePlayer.avatar;
        existing.color = storePlayer.color;
      }
      return existing;
    }
    const created: PlayerAccumulator = {
      playerId,
      name: storePlayer?.name || fallbackName || 'Player',
      nickname: storePlayer?.nickname,
      avatar: storePlayer?.avatar,
      color: storePlayer?.color,
      totalPlays: 0,
      competitivePlays: 0,
      scoredCompetitivePlays: 0,
      coopPlays: 0,
      playDays: new Set(),
      wins: 0,
      runnerUps: 0,
      coopWins: 0,
      uniqueGames: new Set(),
      perGameComp: new Map(),
    };
    playerAccMap.set(playerId, created);
    return created;
  };

  let coopTeamWinsTotal = 0;

  for (const entry of targetYearParsed) {
    const { session, localDate, month, duration } = entry;
    const game = gamesById.get(session.gameId);
    const isCoop = coopSessionIds.has(session.id);

    totalMinutes += duration;
    if (!lastSessionDate || localDate > lastSessionDate) {
      lastSessionDate = localDate;
    }
    distinctPlayDaysSet.add(localDate);
    uniqueGamesSet.add(session.gameId);

    const monthBucket = monthlyMap.get(month)!;
    monthBucket.plays += 1;
    monthBucket.minutes += duration;
    monthBucket.days.add(localDate);

    const dayBucket = dayMap.get(localDate) || { plays: 0, minutes: 0, games: new Set() };
    dayBucket.plays += 1;
    dayBucket.minutes += duration;
    dayBucket.games.add(session.gameId);
    dayMap.set(localDate, dayBucket);

    const gameAgg = gameAggMap.get(session.gameId) || {
      gameId: session.gameId,
      name: game?.name || session.gameName || 'Board Game',
      thumbnail: game?.thumbnail || session.gameThumbnail || undefined,
      image: game?.image || game?.thumbnail || session.gameThumbnail || undefined,
      plays: 0,
      minutes: 0,
      compWinnerMap: new Map(),
      coopPlays: 0,
      coopTeamWins: 0,
    };
    gameAgg.plays += 1;
    gameAgg.minutes += duration;

    const uniqueSeats = getUniqueSeatPlayers(session);

    if (isCoop) {
      const coopWon =
        session.coopOutcome === 'won' ||
        (session.coopOutcome === undefined && getSessionWinners(session, game).length > 0);
      gameAgg.coopPlays += 1;
      if (coopWon) {
        coopTeamWinsTotal += 1;
        gameAgg.coopTeamWins += 1;
      }

      for (const seat of uniqueSeats) {
        activePlayerIdsSet.add(seat.playerId);
        const acc = ensurePlayerAcc(seat.playerId, seat.playerName);
        acc.totalPlays += 1;
        acc.coopPlays += 1;
        acc.playDays.add(localDate);
        acc.uniqueGames.add(session.gameId);
        if (coopWon) acc.coopWins += 1;
      }
    } else {
      const seatIds = new Set(uniqueSeats.map((s) => s.playerId));
      const rawWinners = getSessionWinners(session, game);
      const winnerIds = new Set<string>();
      for (const w of rawWinners) {
        if (w?.playerId && seatIds.has(w.playerId)) {
          winnerIds.add(w.playerId);
        }
      }
      const isScoredSession = isScoredCompetitiveSession(session, game);
      const runnerUpIds = isScoredSession ? getRunnerUpPlayerIds(session, game) : new Set<string>();
      const canShare = uniqueSeats.length >= 2 && winnerIds.size > 0;
      const expectedShare = canShare ? 1 / uniqueSeats.length : 0;
      const winShare = canShare ? 1 / winnerIds.size : 0;

      for (const seat of uniqueSeats) {
        activePlayerIdsSet.add(seat.playerId);
        const acc = ensurePlayerAcc(seat.playerId, seat.playerName);
        acc.totalPlays += 1;
        acc.competitivePlays += 1;
        if (isScoredSession) acc.scoredCompetitivePlays += 1;
        acc.playDays.add(localDate);
        acc.uniqueGames.add(session.gameId);

        const won = winnerIds.has(seat.playerId);
        if (won) acc.wins += 1;
        if (runnerUpIds.has(seat.playerId)) acc.runnerUps += 1;

        const perGame = acc.perGameComp.get(session.gameId) || {
          gameId: session.gameId,
          plays: 0,
          wins: 0,
          actualWinShares: 0,
          expectedWins: 0,
        };
        perGame.plays += 1;
        if (won) perGame.wins += 1;
        if (canShare) {
          perGame.expectedWins += expectedShare;
          if (won) perGame.actualWinShares += winShare;
        }
        acc.perGameComp.set(session.gameId, perGame);

        const gPlayer = gameAgg.compWinnerMap.get(seat.playerId) || { wins: 0, plays: 0 };
        gPlayer.plays += 1;
        if (won) gPlayer.wins += 1;
        gameAgg.compWinnerMap.set(seat.playerId, gPlayer);
      }
    }

    gameAggMap.set(session.gameId, gameAgg);
  }

  // Previous year comparison
  let vsPreviousYear: YearRecapComparison | null = null;
  if (prevYearParsed.length > 0) {
    let prevMinutes = 0;
    const prevDays = new Set<string>();
    for (const item of prevYearParsed) {
      prevMinutes += item.duration;
      prevDays.add(item.localDate);
    }
    vsPreviousYear = {
      previousYear: year - 1,
      plays: buildMetricDelta(yearSessions.length, prevYearParsed.length),
      minutes: buildMetricDelta(totalMinutes, prevMinutes),
      playDays: buildMetricDelta(distinctPlayDaysSet.size, prevDays.size),
    };
  }

  // Rhythm: 12 monthly points + peakMonth + marathonDay
  const monthlyRaw: YearRecapMonthPoint[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const bucket = monthlyMap.get(m)!;
    monthlyRaw.push({
      month: m,
      plays: bucket.plays,
      minutes: bucket.minutes,
      playDays: bucket.days.size,
      isPeak: false,
    });
  }

  const peakMonthBase = [...monthlyRaw].sort(
    (a, b) => b.plays - a.plays || b.minutes - a.minutes || b.month - a.month
  )[0];
  const monthly = monthlyRaw.map((item) => ({
    ...item,
    isPeak: item.month === peakMonthBase.month,
  }));
  const peakMonth = monthly.find((item) => item.month === peakMonthBase.month)!;

  const marathonDayList: YearRecapMarathonDay[] = Array.from(dayMap.entries()).map(
    ([date, bucket]) => ({
      date,
      plays: bucket.plays,
      minutes: bucket.minutes,
      uniqueGames: bucket.games.size,
    })
  );
  const marathonDay = [...marathonDayList].sort(
    (a, b) =>
      b.plays - a.plays ||
      b.minutes - a.minutes ||
      b.uniqueGames - a.uniqueGames ||
      b.date.localeCompare(a.date)
  )[0];

  // Competitive Table-Adjusted Rating for target year
  const tableRatingSummary = calculateTableAdjustedRatings(yearCompetitiveSessions, {
    window: 'all',
    gamesById,
    playersById,
  });

  // Yearly qualification threshold (standard 5%, falling back to 3 early in the year if 0 qualify)
  const standardMinPlays = getGroupLeaderboardMinPlays(yearCompetitiveSessions.length, 5);
  const playerAccList = Array.from(playerAccMap.values());
  const standardQualifiedCount = playerAccList.filter(
    (acc) => acc.competitivePlays >= standardMinPlays
  ).length;
  const usedFallbackThreshold = standardQualifiedCount === 0;
  const minPlaysRequired = usedFallbackThreshold ? YEAR_FALLBACK_MIN_PLAYS : standardMinPlays;
  const qualifiedPlayerCount = usedFallbackThreshold
    ? playerAccList.filter((acc) => acc.competitivePlays >= minPlaysRequired).length
    : standardQualifiedCount;

  // Competitive win streaks scoped strictly to `year`
  const sortedYearCompAsc = [...yearCompetitiveSessions].sort(compareSessionsChronologicallyAsc);
  const longestWinStreakByPlayer = new Map<string, number>();
  const currentWinStreakByPlayer = new Map<string, number>();

  for (const session of sortedYearCompAsc) {
    const game = gamesById.get(session.gameId);
    const uniqueSeats = getUniqueSeatPlayers(session);
    if (uniqueSeats.length < 2) continue;
    const winnerIds = new Set(getSessionWinners(session, game).map((w) => w.playerId));
    for (const seat of uniqueSeats) {
      if (winnerIds.has(seat.playerId)) {
        const nextStreak = (currentWinStreakByPlayer.get(seat.playerId) ?? 0) + 1;
        currentWinStreakByPlayer.set(seat.playerId, nextStreak);
        if (nextStreak > (longestWinStreakByPlayer.get(seat.playerId) ?? 0)) {
          longestWinStreakByPlayer.set(seat.playerId, nextStreak);
        }
      } else {
        currentWinStreakByPlayer.set(seat.playerId, 0);
      }
    }
  }

  // Pairwise head-to-head accumulators across all competitive sessions in `year`
  interface PairAcc {
    id1: string;
    id2: string;
    wins1: number;
    wins2: number;
    ties: number;
    totalMeetings: number;
  }
  const pairAccMap = new Map<string, PairAcc>();
  const perPlayerH2H = new Map<
    string,
    Map<string, { opponentId: string; wins: number; losses: number; ties: number; totalMeetings: number }>
  >();

  for (const session of yearCompetitiveSessions) {
    const game = gamesById.get(session.gameId);
    const uniqueSeats = getUniqueSeatPlayers(session);
    if (uniqueSeats.length < 2) continue;

    for (let i = 0; i < uniqueSeats.length; i += 1) {
      for (let j = i + 1; j < uniqueSeats.length; j += 1) {
        const seatA = uniqueSeats[i];
        const seatB = uniqueSeats[j];
        const outcome = compareHeadToHeadInSession(session, seatA.playerId, seatB.playerId, game);
        if (!outcome) continue;

        const [id1, id2] =
          seatA.playerId < seatB.playerId
            ? [seatA.playerId, seatB.playerId]
            : [seatB.playerId, seatA.playerId];
        const flippedOutcome =
          seatA.playerId < seatB.playerId
            ? outcome
            : outcome === 'win'
            ? 'loss'
            : outcome === 'loss'
            ? 'win'
            : 'tie';

        const pairKey = `${id1}::${id2}`;
        const pair = pairAccMap.get(pairKey) || {
          id1,
          id2,
          wins1: 0,
          wins2: 0,
          ties: 0,
          totalMeetings: 0,
        };
        pair.totalMeetings += 1;
        if (flippedOutcome === 'win') pair.wins1 += 1;
        else if (flippedOutcome === 'loss') pair.wins2 += 1;
        else pair.ties += 1;
        pairAccMap.set(pairKey, pair);

        // Directional per-player maps
        const updateDirectional = (pId: string, oppId: string, dirOutcome: 'win' | 'loss' | 'tie') => {
          let oppMap = perPlayerH2H.get(pId);
          if (!oppMap) {
            oppMap = new Map();
            perPlayerH2H.set(pId, oppMap);
          }
          const rec = oppMap.get(oppId) || {
            opponentId: oppId,
            wins: 0,
            losses: 0,
            ties: 0,
            totalMeetings: 0,
          };
          rec.totalMeetings += 1;
          if (dirOutcome === 'win') rec.wins += 1;
          else if (dirOutcome === 'loss') rec.losses += 1;
          else rec.ties += 1;
          oppMap.set(oppId, rec);
        };

        updateDirectional(seatA.playerId, seatB.playerId, outcome);
        updateDirectional(
          seatB.playerId,
          seatA.playerId,
          outcome === 'win' ? 'loss' : outcome === 'loss' ? 'win' : 'tie'
        );
      }
    }
  }

  // Rivalry of the Year (>= 5 meetings; prefer >= 10 meetings when available)
  let rivalryOfTheYear: YearRecapRivalry | null = null;
  const allQualifyingPairs = Array.from(pairAccMap.values()).filter(
    (p) => p.totalMeetings >= YEAR_RIVALRY_MIN_MEETINGS
  );
  if (allQualifyingPairs.length > 0) {
    const preferredPairs = allQualifyingPairs.filter(
      (p) => p.totalMeetings >= YEAR_RIVALRY_PREFERRED_MEETINGS
    );
    const rivalryPool = preferredPairs.length > 0 ? preferredPairs : allQualifyingPairs;

    const scoredPairs = rivalryPool.map((pair) => {
      const p1 = ensurePlayerAcc(pair.id1);
      const p2 = ensurePlayerAcc(pair.id2);
      const rate1 = (pair.wins1 + 0.5 * pair.ties) / pair.totalMeetings;
      const distFromEven = Math.abs(rate1 - 0.5);

      // Present leader first (or alphabetical if completely even)
      let firstIs1 = pair.wins1 > pair.wins2;
      if (pair.wins1 === pair.wins2) {
        firstIs1 = compareNames(p1.name, p1.playerId, p2.name, p2.playerId) <= 0;
      }

      const playerA = firstIs1 ? p1 : p2;
      const playerB = firstIs1 ? p2 : p1;
      const winsA = firstIs1 ? pair.wins1 : pair.wins2;
      const winsB = firstIs1 ? pair.wins2 : pair.wins1;

      return {
        playerA,
        playerB,
        winsA,
        winsB,
        ties: pair.ties,
        totalMeetings: pair.totalMeetings,
        distFromEven,
        absDiff: Math.abs(winsA - winsB),
      };
    });

    scoredPairs.sort((a, b) => {
      if (Math.abs(a.distFromEven - b.distFromEven) > 1e-9) {
        return a.distFromEven - b.distFromEven;
      }
      if (b.totalMeetings !== a.totalMeetings) {
        return b.totalMeetings - a.totalMeetings;
      }
      if (a.absDiff !== b.absDiff) {
        return a.absDiff - b.absDiff;
      }
      const cmpA = compareNames(a.playerA.name, a.playerA.playerId, b.playerA.name, b.playerA.playerId);
      if (cmpA !== 0) return cmpA;
      return compareNames(a.playerB.name, a.playerB.playerId, b.playerB.name, b.playerB.playerId);
    });

    const winner = scoredPairs[0];
    rivalryOfTheYear = {
      playerA: {
        playerId: winner.playerA.playerId,
        name: winner.playerA.name,
        ...(winner.playerA.avatar ? { avatar: winner.playerA.avatar } : {}),
      },
      playerB: {
        playerId: winner.playerB.playerId,
        name: winner.playerB.name,
        ...(winner.playerB.avatar ? { avatar: winner.playerB.avatar } : {}),
      },
      winsA: winner.winsA,
      winsB: winner.winsB,
      ties: winner.ties,
      totalMeetings: winner.totalMeetings,
      closenessScore: Math.max(0, Math.min(100, Math.round((1 - winner.distFromEven * 2) * 100))),
      h2hParam: `${winner.playerA.playerId},${winner.playerB.playerId}`,
    };
  }

  // Build individual PlayerYearRecap rows
  const totalDistinctPlayDays = distinctPlayDaysSet.size;
  const playersPreRank: PlayerYearRecap[] = playerAccList.map((acc) => {
    const trEntry = tableRatingSummary.byPlayerId.get(acc.playerId);
    const tableRating = trEntry?.rating ?? 0;
    const isQualified = acc.competitivePlays >= minPlaysRequired;
    const winRate =
      acc.competitivePlays > 0 ? Math.round((acc.wins / acc.competitivePlays) * 100) : 0;
    const attendanceRate =
      totalDistinctPlayDays > 0
        ? Math.round((acc.playDays.size / totalDistinctPlayDays) * 100)
        : 0;

    // Signature & Nemesis game in year: dynamic personal average with floor 3, strict non-overlap
    const uniqueCompGamesCount = acc.perGameComp.size;
    const targetHighlightMin =
      uniqueCompGamesCount > 0 && acc.competitivePlays > 0
        ? Math.max(
            YEAR_GAME_HIGHLIGHT_MIN_PLAYS,
            Math.round(acc.competitivePlays / uniqueCompGamesCount)
          )
        : YEAR_GAME_HIGHLIGHT_MIN_PLAYS;

    const perGameList = Array.from(acc.perGameComp.values()).map((gItem) => {
      const gMeta = gamesById.get(gItem.gameId);
      const aggMeta = gameAggMap.get(gItem.gameId);
      const exactWinRate = gItem.plays > 0 ? gItem.wins / gItem.plays : 0;
      return {
        gameId: gItem.gameId,
        name: gMeta?.name || aggMeta?.name || 'Board Game',
        thumbnail: gMeta?.thumbnail || aggMeta?.thumbnail,
        image: gMeta?.image || aggMeta?.image,
        plays: gItem.plays,
        wins: gItem.wins,
        exactWinRate,
        winRate: Math.round(exactWinRate * 100),
      };
    });

    let signatureGame: YearRecapGameHighlight | null = null;
    const sigTargetCandidates = perGameList.filter((g) => g.plays >= targetHighlightMin);
    const sigFloorCandidates = perGameList.filter((g) => g.plays >= YEAR_GAME_HIGHLIGHT_MIN_PLAYS);
    const sigPool = sigTargetCandidates.length > 0 ? sigTargetCandidates : sigFloorCandidates;
    const sigMinUsed = sigTargetCandidates.length > 0 ? targetHighlightMin : YEAR_GAME_HIGHLIGHT_MIN_PLAYS;

    if (sigPool.length > 0) {
      const topSig = [...sigPool].sort((a, b) => {
        if (Math.abs(b.exactWinRate - a.exactWinRate) > 1e-9) {
          return b.exactWinRate - a.exactWinRate;
        }
        if (b.plays !== a.plays) return b.plays - a.plays;
        return compareNames(a.name, a.gameId, b.name, b.gameId);
      })[0];

      signatureGame = {
        gameId: topSig.gameId,
        name: topSig.name,
        ...(topSig.thumbnail ? { thumbnail: topSig.thumbnail } : {}),
        ...(topSig.image ? { image: topSig.image } : {}),
        plays: topSig.plays,
        wins: topSig.wins,
        winRate: topSig.winRate,
        minPlaysUsed: sigMinUsed,
      };
    }

    let nemesisGame: YearRecapGameHighlight | null = null;
    const nemCandidatesBase = perGameList.filter(
      (g) => g.gameId !== signatureGame?.gameId && g.winRate <= YEAR_NEMESIS_MAX_WIN_RATE
    );
    const nemTargetCandidates = nemCandidatesBase.filter((g) => g.plays >= targetHighlightMin);
    const nemFloorCandidates = nemCandidatesBase.filter(
      (g) => g.plays >= YEAR_GAME_HIGHLIGHT_MIN_PLAYS
    );
    const nemPool = nemTargetCandidates.length > 0 ? nemTargetCandidates : nemFloorCandidates;
    const nemMinUsed = nemTargetCandidates.length > 0 ? targetHighlightMin : YEAR_GAME_HIGHLIGHT_MIN_PLAYS;

    if (nemPool.length > 0) {
      const topNem = [...nemPool].sort((a, b) => {
        if (Math.abs(a.exactWinRate - b.exactWinRate) > 1e-9) {
          return a.exactWinRate - b.exactWinRate;
        }
        if (b.plays !== a.plays) return b.plays - a.plays;
        return compareNames(a.name, a.gameId, b.name, b.gameId);
      })[0];

      nemesisGame = {
        gameId: topNem.gameId,
        name: topNem.name,
        ...(topNem.thumbnail ? { thumbnail: topNem.thumbnail } : {}),
        ...(topNem.image ? { image: topNem.image } : {}),
        plays: topNem.plays,
        wins: topNem.wins,
        winRate: topNem.winRate,
        minPlaysUsed: nemMinUsed,
      };
    }

    // Per-player Favorite & Nemesis Opponents in year (>= 5 meetings, strict >50% / <50%, no overlap)
    const oppRecords = Array.from(perPlayerH2H.get(acc.playerId)?.values() ?? []).filter(
      (r) => r.totalMeetings >= YEAR_RIVALRY_MIN_MEETINGS
    );

    const favOppCandidates = oppRecords
      .map((r) => {
        const opp = ensurePlayerAcc(r.opponentId);
        const scoreRate = (r.wins + 0.5 * r.ties) / r.totalMeetings;
        return { ...r, name: opp.name, avatar: opp.avatar, scoreRate };
      })
      .filter((r) => r.scoreRate > 0.5)
      .sort((a, b) => {
        if (Math.abs(b.scoreRate - a.scoreRate) > 1e-9) return b.scoreRate - a.scoreRate;
        const marginDiff = (b.wins - b.losses) - (a.wins - a.losses);
        if (marginDiff !== 0) return marginDiff;
        if (b.totalMeetings !== a.totalMeetings) return b.totalMeetings - a.totalMeetings;
        return compareNames(a.name, a.opponentId, b.name, b.opponentId);
      });

    const favoriteOpponent: YearRecapOpponentHighlight | null = favOppCandidates[0]
      ? {
          playerId: favOppCandidates[0].opponentId,
          name: favOppCandidates[0].name,
          ...(favOppCandidates[0].avatar ? { avatar: favOppCandidates[0].avatar } : {}),
          wins: favOppCandidates[0].wins,
          losses: favOppCandidates[0].losses,
          ties: favOppCandidates[0].ties,
          totalMeetings: favOppCandidates[0].totalMeetings,
          winRate: Math.round(favOppCandidates[0].scoreRate * 100),
        }
      : null;

    const nemOppCandidates = oppRecords
      .filter((r) => r.opponentId !== favoriteOpponent?.playerId)
      .map((r) => {
        const opp = ensurePlayerAcc(r.opponentId);
        const scoreRate = (r.wins + 0.5 * r.ties) / r.totalMeetings;
        return { ...r, name: opp.name, avatar: opp.avatar, scoreRate };
      })
      .filter((r) => r.scoreRate < 0.5)
      .sort((a, b) => {
        if (Math.abs(a.scoreRate - b.scoreRate) > 1e-9) return a.scoreRate - b.scoreRate;
        const deficitDiff = (b.losses - b.wins) - (a.losses - a.wins);
        if (deficitDiff !== 0) return deficitDiff;
        if (b.totalMeetings !== a.totalMeetings) return b.totalMeetings - a.totalMeetings;
        return compareNames(a.name, a.opponentId, b.name, b.opponentId);
      });

    const nemesisOpponent: YearRecapOpponentHighlight | null = nemOppCandidates[0]
      ? {
          playerId: nemOppCandidates[0].opponentId,
          name: nemOppCandidates[0].name,
          ...(nemOppCandidates[0].avatar ? { avatar: nemOppCandidates[0].avatar } : {}),
          wins: nemOppCandidates[0].wins,
          losses: nemOppCandidates[0].losses,
          ties: nemOppCandidates[0].ties,
          totalMeetings: nemOppCandidates[0].totalMeetings,
          winRate: Math.round(nemOppCandidates[0].scoreRate * 100),
        }
      : null;

    const closestOppCandidates = oppRecords
      .map((r) => {
        const opp = ensurePlayerAcc(r.opponentId);
        const scoreRate = (r.wins + 0.5 * r.ties) / r.totalMeetings;
        return {
          ...r,
          name: opp.name,
          avatar: opp.avatar,
          scoreRate,
          distFromEven: Math.abs(scoreRate - 0.5),
        };
      })
      .sort((a, b) => {
        if (Math.abs(a.distFromEven - b.distFromEven) > 1e-9) {
          return a.distFromEven - b.distFromEven;
        }
        if (b.totalMeetings !== a.totalMeetings) return b.totalMeetings - a.totalMeetings;
        return compareNames(a.name, a.opponentId, b.name, b.opponentId);
      });

    const closestRival: YearRecapOpponentHighlight | null = closestOppCandidates[0]
      ? {
          playerId: closestOppCandidates[0].opponentId,
          name: closestOppCandidates[0].name,
          ...(closestOppCandidates[0].avatar ? { avatar: closestOppCandidates[0].avatar } : {}),
          wins: closestOppCandidates[0].wins,
          losses: closestOppCandidates[0].losses,
          ties: closestOppCandidates[0].ties,
          totalMeetings: closestOppCandidates[0].totalMeetings,
          winRate: Math.round(closestOppCandidates[0].scoreRate * 100),
        }
      : null;

    return {
      playerId: acc.playerId,
      name: acc.name,
      ...(acc.nickname ? { nickname: acc.nickname } : {}),
      ...(acc.avatar ? { avatar: acc.avatar } : {}),
      ...(acc.color ? { color: acc.color } : {}),
      totalPlays: acc.totalPlays,
      competitivePlays: acc.competitivePlays,
      coopPlays: acc.coopPlays,
      playDaysAttended: acc.playDays.size,
      attendanceRate,
      wins: acc.wins,
      runnerUps: acc.runnerUps,
      coopWins: acc.coopWins,
      winRate,
      tableRating,
      isQualified,
      tableRatingRank: null,
      winRateRank: null,
      longestWinStreak: longestWinStreakByPlayer.get(acc.playerId) ?? 0,
      uniqueGamesPlayed: acc.uniqueGames.size,
      signatureGame,
      nemesisGame,
      favoriteOpponent,
      nemesisOpponent,
      closestRival,
    };
  });

  // Assign qualified ranks deterministically
  const qualifiedPlayers = playersPreRank.filter((p) => p.isQualified);

  const byTableRating = [...qualifiedPlayers].sort((a, b) => {
    if (Math.abs(b.tableRating - a.tableRating) > 1e-9) return b.tableRating - a.tableRating;
    if (b.competitivePlays !== a.competitivePlays) return b.competitivePlays - a.competitivePlays;
    const sharesA = tableRatingSummary.byPlayerId.get(a.playerId)?.actualWinShares ?? 0;
    const sharesB = tableRatingSummary.byPlayerId.get(b.playerId)?.actualWinShares ?? 0;
    if (Math.abs(sharesB - sharesA) > 1e-9) return sharesB - sharesA;
    return compareNames(a.name, a.playerId, b.name, b.playerId);
  });
  const tableRatingRankMap = new Map<string, number>();
  byTableRating.forEach((p, idx) => tableRatingRankMap.set(p.playerId, idx + 1));

  const exactWinRate = (p: PlayerYearRecap) =>
    p.competitivePlays > 0 ? p.wins / p.competitivePlays : 0;

  const byWinRate = [...qualifiedPlayers].sort((a, b) => {
    const rateDiff = exactWinRate(b) - exactWinRate(a);
    if (Math.abs(rateDiff) > 1e-9) return rateDiff;
    if (b.competitivePlays !== a.competitivePlays) return b.competitivePlays - a.competitivePlays;
    if (Math.abs(b.tableRating - a.tableRating) > 1e-9) return b.tableRating - a.tableRating;
    return compareNames(a.name, a.playerId, b.name, b.playerId);
  });
  const winRateRankMap = new Map<string, number>();
  byWinRate.forEach((p, idx) => winRateRankMap.set(p.playerId, idx + 1));

  const finalPlayers = playersPreRank
    .map((p) => ({
      ...p,
      tableRatingRank: tableRatingRankMap.get(p.playerId) ?? null,
      winRateRank: winRateRankMap.get(p.playerId) ?? null,
    }))
    .sort((a, b) => {
      if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
      if (Math.abs(b.tableRating - a.tableRating) > 1e-9) return b.tableRating - a.tableRating;
      if (b.competitivePlays !== a.competitivePlays) return b.competitivePlays - a.competitivePlays;
      return compareNames(a.name, a.playerId, b.name, b.playerId);
    });

  // 5 Balanced Standout Performers awards (1 MVP Spotlight + 2x2)
  const qualifiedPlayerIdSet = new Set(qualifiedPlayers.map((p) => p.playerId));
  const ownRatingByPlayerId = new Map<string, number>();
  for (const p of playersPreRank) {
    ownRatingByPlayerId.set(p.playerId, p.tableRating);
  }

  const mvpPlayer = byTableRating[0] ?? null;
  const mvpTableRating: YearRecapMvpAward | null = mvpPlayer
    ? {
        playerId: mvpPlayer.playerId,
        name: mvpPlayer.name,
        ...(mvpPlayer.avatar ? { avatar: mvpPlayer.avatar } : {}),
        value: Number(mvpPlayer.tableRating.toFixed(2)),
        plays: mvpPlayer.competitivePlays,
        wins: mvpPlayer.wins,
        winRate: mvpPlayer.winRate,
        tableRating: mvpPlayer.tableRating,
      }
    : null;

  // 2) Rising Star: excludes MVP, relative Table Rating surge (%) vs previous year
  let risingStar: YearRecapRisingStarAward | null = null;
  if (prevYearParsed.length > 0) {
    const prevYearCompetitiveSessions = prevYearParsed
      .filter((entry) => !isCoopSession(entry.session, gamesById.get(entry.session.gameId)))
      .map((entry) => entry.session);

    if (prevYearCompetitiveSessions.length > 0) {
      const prevCompPlaysByPlayer = new Map<string, number>();
      for (const session of prevYearCompetitiveSessions) {
        for (const seat of getUniqueSeatPlayers(session)) {
          prevCompPlaysByPlayer.set(seat.playerId, (prevCompPlaysByPlayer.get(seat.playerId) ?? 0) + 1);
        }
      }

      const prevStandardMinPlays = getGroupLeaderboardMinPlays(prevYearCompetitiveSessions.length, 5);
      let prevStandardQualifiedCount = 0;
      for (const count of prevCompPlaysByPlayer.values()) {
        if (count >= prevStandardMinPlays) prevStandardQualifiedCount += 1;
      }
      const prevMinPlaysRequired =
        prevStandardQualifiedCount === 0 ? YEAR_FALLBACK_MIN_PLAYS : prevStandardMinPlays;

      const prevTableRatingSummary = calculateTableAdjustedRatings(prevYearCompetitiveSessions, {
        window: 'all',
        gamesById,
        playersById,
      });

      const risingCandidates = qualifiedPlayers
        .filter((p) => p.playerId !== mvpTableRating?.playerId)
        .map((p) => {
          const prevPlays = prevCompPlaysByPlayer.get(p.playerId) ?? 0;
          if (prevPlays < prevMinPlaysRequired) return null;
          const prevEntry = prevTableRatingSummary.byPlayerId.get(p.playerId);
          if (!prevEntry || prevEntry.rating <= 0) return null;
          const delta = p.tableRating - prevEntry.rating;
          if (delta < YEAR_RISING_STAR_MIN_DELTA - 1e-9) return null;
          const percentGain = ((p.tableRating - prevEntry.rating) / prevEntry.rating) * 100;
          return {
            player: p,
            previousRating: prevEntry.rating,
            currentRating: p.tableRating,
            delta,
            percentGain,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => {
          if (Math.abs(b.percentGain - a.percentGain) > 1e-9) {
            return b.percentGain - a.percentGain;
          }
          if (Math.abs(b.delta - a.delta) > 1e-9) return b.delta - a.delta;
          if (Math.abs(b.currentRating - a.currentRating) > 1e-9) {
            return b.currentRating - a.currentRating;
          }
          if (b.player.competitivePlays !== a.player.competitivePlays) {
            return b.player.competitivePlays - a.player.competitivePlays;
          }
          return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
        });

      if (risingCandidates[0]) {
        const top = risingCandidates[0];
        const roundedPct = Number(top.percentGain.toFixed(1));
        risingStar = {
          playerId: top.player.playerId,
          name: top.player.name,
          ...(top.player.avatar ? { avatar: top.player.avatar } : {}),
          value: roundedPct,
          plays: top.player.competitivePlays,
          previousYear: year - 1,
          previousRating: Number(top.previousRating.toFixed(2)),
          currentRating: Number(top.currentRating.toFixed(2)),
          delta: Number(top.delta.toFixed(2)),
          percentGain: roundedPct,
        };
      }
    }
  }

  // 3) Secret Weapon: highest surgeRatio = gameTableRating / ownTableRating (>= 5 plays, >= 2 wins, gameRating >= 1.0)
  const secretWeaponCandidates = playerAccList
    .filter((acc) => qualifiedPlayerIdSet.has(acc.playerId))
    .flatMap((acc) => {
      const ownRating = ownRatingByPlayerId.get(acc.playerId) ?? 0;
      if (ownRating <= 0) return [];
      return Array.from(acc.perGameComp.values())
        .filter(
          (g) =>
            g.plays >= YEAR_SECRET_WEAPON_MIN_PLAYS &&
            g.wins >= YEAR_SECRET_WEAPON_MIN_WINS &&
            g.expectedWins > 0
        )
        .map((g) => {
          const gameRating = g.actualWinShares / g.expectedWins;
          if (gameRating < YEAR_SECRET_WEAPON_MIN_RATING - 1e-9) return null;
          const surgeRatio = gameRating / ownRating;
          const gameMeta = gamesById.get(g.gameId);
          const gameAgg = gameAggMap.get(g.gameId);
          const gameName = gameMeta?.name || gameAgg?.name || 'Board Game';
          return {
            acc,
            gameId: g.gameId,
            gameName,
            thumbnail: gameMeta?.thumbnail || gameAgg?.thumbnail,
            image: gameMeta?.image || gameAgg?.image,
            wins: g.wins,
            plays: g.plays,
            winRate: Math.round((g.wins / g.plays) * 100),
            gameRating,
            ownRating,
            surgeRatio,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    })
    .sort((a, b) => {
      if (Math.abs(b.surgeRatio - a.surgeRatio) > 1e-9) return b.surgeRatio - a.surgeRatio;
      if (Math.abs(b.gameRating - a.gameRating) > 1e-9) return b.gameRating - a.gameRating;
      if (b.plays !== a.plays) return b.plays - a.plays;
      if (b.wins !== a.wins) return b.wins - a.wins;
      const gameCmp = compareNames(a.gameName, a.gameId, b.gameName, b.gameId);
      if (gameCmp !== 0) return gameCmp;
      return compareNames(a.acc.name, a.acc.playerId, b.acc.name, b.acc.playerId);
    });

  const secretWeapon: YearRecapSecretWeaponAward | null = secretWeaponCandidates[0]
    ? {
        playerId: secretWeaponCandidates[0].acc.playerId,
        name: secretWeaponCandidates[0].acc.name,
        ...(secretWeaponCandidates[0].acc.avatar ? { avatar: secretWeaponCandidates[0].acc.avatar } : {}),
        value: Number(secretWeaponCandidates[0].surgeRatio.toFixed(2)),
        gameId: secretWeaponCandidates[0].gameId,
        gameName: secretWeaponCandidates[0].gameName,
        ...(secretWeaponCandidates[0].thumbnail ? { thumbnail: secretWeaponCandidates[0].thumbnail } : {}),
        ...(secretWeaponCandidates[0].image ? { image: secretWeaponCandidates[0].image } : {}),
        wins: secretWeaponCandidates[0].wins,
        plays: secretWeaponCandidates[0].plays,
        winRate: secretWeaponCandidates[0].winRate,
        gameTableRating: Number(secretWeaponCandidates[0].gameRating.toFixed(2)),
        ownTableRating: Number(secretWeaponCandidates[0].ownRating.toFixed(2)),
        surgeRatio: Number(secretWeaponCandidates[0].surgeRatio.toFixed(2)),
      }
    : null;

  // Chronological pass across sortedYearCompAsc for Boss Hunter, Big-Table Ace, Ice Age, Heartbreaker, First-Player Curse & Reality Check
  const bhActiveStreak = new Map<string, number>();
  const bossKillsByPlayer = new Map<string, number>();
  const bigTableStats = new Map<
    string,
    { plays: number; wins: number; actualWinShares: number; expectedWins: number }
  >();
  const iceAgeCurr = new Map<string, { length: number; startDate: string; endDate: string }>();
  const iceAgeBest = new Map<string, { length: number; startDate: string; endDate: string }>();
  const heartbreakStats = new Map<
    string,
    { scoredPlays: number; heartbreakCount: number; byGame: Map<string, { name: string; count: number }> }
  >();
  const fpComparisonStats = new Map<
    string,
    {
      starts: number;
      winsWhenFirst: number;
      lossesWhenFirst: number;
      firstWinShares: number;
      firstExpected: number;
      nonFirstPlays: number;
      nonFirstWinShares: number;
      nonFirstExpected: number;
    }
  >();
  let insightTrackedSessions = 0;
  let insightFirstWins = 0;
  let insightActualWinShares = 0;
  let insightExpectedWins = 0;

  for (const session of sortedYearCompAsc) {
    const game = gamesById.get(session.gameId);
    const uniqueSeats = getUniqueSeatPlayers(session);
    if (uniqueSeats.length < 2) continue;

    const sessionLocalDate = toLocalCalendarDate(session.datePlayed || session.createdAt) || '';
    const seatIds = new Set(uniqueSeats.map((s) => s.playerId));
    const rawWinners = getSessionWinners(session, game);
    const winnerIds = new Set<string>();
    for (const w of rawWinners) {
      if (w?.playerId && seatIds.has(w.playerId)) {
        winnerIds.add(w.playerId);
      }
    }
    const lowestWins = resolveSessionLowestScoreWins(session, game);
    const isWinOnly = isWinOnlySession(session, game);
    const canShare = winnerIds.size > 0;
    const expectedShare = canShare ? 1 / uniqueSeats.length : 0;
    const winShare = canShare ? 1 / winnerIds.size : 0;

    // Boss Hunter streak breaks
    if (canShare) {
      let hotLosersCount = 0;
      for (const seat of uniqueSeats) {
        if (!winnerIds.has(seat.playerId) && (bhActiveStreak.get(seat.playerId) ?? 0) >= 2) {
          hotLosersCount += 1;
        }
      }
      if (hotLosersCount > 0) {
        for (const seat of uniqueSeats) {
          if (winnerIds.has(seat.playerId)) {
            bossKillsByPlayer.set(
              seat.playerId,
              (bossKillsByPlayer.get(seat.playerId) ?? 0) + hotLosersCount
            );
          }
        }
      }
    }
    for (const seat of uniqueSeats) {
      if (winnerIds.has(seat.playerId)) {
        bhActiveStreak.set(seat.playerId, (bhActiveStreak.get(seat.playerId) ?? 0) + 1);
      } else {
        bhActiveStreak.set(seat.playerId, 0);
      }
    }

    // Big-Table Ace tracking (5+ players)
    if (uniqueSeats.length >= YEAR_BIG_TABLE_MIN_PLAYERS && canShare) {
      for (const seat of uniqueSeats) {
        const bt = bigTableStats.get(seat.playerId) || {
          plays: 0,
          wins: 0,
          actualWinShares: 0,
          expectedWins: 0,
        };
        bt.plays += 1;
        bt.expectedWins += expectedShare;
        if (winnerIds.has(seat.playerId)) {
          bt.wins += 1;
          bt.actualWinShares += winShare;
        }
        bigTableStats.set(seat.playerId, bt);
      }
    }

    // Ice Age tracking
    for (const seat of uniqueSeats) {
      if (winnerIds.has(seat.playerId)) {
        iceAgeCurr.set(seat.playerId, { length: 0, startDate: '', endDate: '' });
      } else {
        const prev = iceAgeCurr.get(seat.playerId);
        const nextLen = (prev?.length ?? 0) + 1;
        const startDate = prev && prev.length > 0 && prev.startDate ? prev.startDate : sessionLocalDate;
        const endDate = sessionLocalDate || prev?.endDate || startDate;
        const nextRun = { length: nextLen, startDate, endDate };
        iceAgeCurr.set(seat.playerId, nextRun);

        const existingBest = iceAgeBest.get(seat.playerId);
        if (!existingBest || nextLen > existingBest.length) {
          iceAgeBest.set(seat.playerId, nextRun);
        }
      }
    }

    // First-Player Curse & Reality Check (only when firstPlayerId matches a seated player and table has winner(s))
    if (canShare && session.firstPlayerId) {
      const leadSeat = uniqueSeats.find((s) => s.playerId === session.firstPlayerId);
      if (leadSeat) {
        const firstWon = winnerIds.has(leadSeat.playerId);
        insightTrackedSessions += 1;
        if (firstWon) insightFirstWins += 1;
        insightActualWinShares += firstWon ? winShare : 0;
        insightExpectedWins += expectedShare;

        for (const seat of uniqueSeats) {
          const fp = fpComparisonStats.get(seat.playerId) || {
            starts: 0,
            winsWhenFirst: 0,
            lossesWhenFirst: 0,
            firstWinShares: 0,
            firstExpected: 0,
            nonFirstPlays: 0,
            nonFirstWinShares: 0,
            nonFirstExpected: 0,
          };
          const seatWon = winnerIds.has(seat.playerId);
          if (seat.playerId === leadSeat.playerId) {
            fp.starts += 1;
            if (seatWon) fp.winsWhenFirst += 1;
            else fp.lossesWhenFirst += 1;
            fp.firstExpected += expectedShare;
            if (seatWon) fp.firstWinShares += winShare;
          } else {
            fp.nonFirstPlays += 1;
            fp.nonFirstExpected += expectedShare;
            if (seatWon) fp.nonFirstWinShares += winShare;
          }
          fpComparisonStats.set(seat.playerId, fp);
        }
      }
    }

    // Heartbreaker tracking (scored competitive non-win-only sessions with finite score for every seat)
    if (!isWinOnly && canShare && winnerIds.size < uniqueSeats.length) {
      const allSeatsScored = uniqueSeats.every(
        (s) => typeof s.score === 'number' && Number.isFinite(s.score)
      );
      if (allSeatsScored) {
        const winnerScores = uniqueSeats
          .filter((s) => winnerIds.has(s.playerId))
          .map((s) => s.score as number);
        const winningScore = lowestWins
          ? Math.min(...winnerScores)
          : Math.max(...winnerScores);
        const resolvedGameName =
          game?.name || gameAggMap.get(session.gameId)?.name || session.gameName || 'Board Game';

        for (const seat of uniqueSeats) {
          const hb = heartbreakStats.get(seat.playerId) || {
            scoredPlays: 0,
            heartbreakCount: 0,
            byGame: new Map(),
          };
          hb.scoredPlays += 1;

          if (!winnerIds.has(seat.playerId)) {
            const seatScore = seat.score as number;
            const margin = lowestWins ? seatScore - winningScore : winningScore - seatScore;
            if (margin >= 0 && margin <= YEAR_HEARTBREAK_MAX_MARGIN) {
              hb.heartbreakCount += 1;
              const gameEntry = hb.byGame.get(session.gameId) || {
                name: resolvedGameName,
                count: 0,
              };
              gameEntry.count += 1;
              hb.byGame.set(session.gameId, gameEntry);
            }
          }
          heartbreakStats.set(seat.playerId, hb);
        }
      }
    }
  }

  // 4) Boss Hunter: qualified player with highest killRate = (bossKills / competitivePlays) * 100
  const bossHunterCandidates = qualifiedPlayers
    .map((p) => {
      const bossKills = bossKillsByPlayer.get(p.playerId) ?? 0;
      if (bossKills < 1 || p.competitivePlays <= 0) return null;
      const exactRate = (bossKills / p.competitivePlays) * 100;
      return {
        player: p,
        bossKills,
        exactRate,
        killRate: Number(exactRate.toFixed(1)),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (Math.abs(b.exactRate - a.exactRate) > 1e-9) return b.exactRate - a.exactRate;
      if (b.bossKills !== a.bossKills) return b.bossKills - a.bossKills;
      if (b.player.competitivePlays !== a.player.competitivePlays) {
        return b.player.competitivePlays - a.player.competitivePlays;
      }
      return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
    });

  const bossHunter: YearRecapBossHunterAward | null = bossHunterCandidates[0]
    ? {
        playerId: bossHunterCandidates[0].player.playerId,
        name: bossHunterCandidates[0].player.name,
        ...(bossHunterCandidates[0].player.avatar ? { avatar: bossHunterCandidates[0].player.avatar } : {}),
        value: bossHunterCandidates[0].killRate,
        bossKills: bossHunterCandidates[0].bossKills,
        plays: bossHunterCandidates[0].player.competitivePlays,
        killRate: bossHunterCandidates[0].killRate,
      }
    : null;

  // 5) Big-Table Ace: qualified player with highest 5+ player Table Rating (>= 5 plays, >= 1 win)
  const bigTableCandidates = qualifiedPlayers
    .map((p) => {
      const bt = bigTableStats.get(p.playerId);
      if (!bt || bt.plays < YEAR_BIG_TABLE_MIN_PLAYS || bt.wins < 1 || bt.expectedWins <= 0) {
        return null;
      }
      const bigTableRating = bt.actualWinShares / bt.expectedWins;
      return {
        player: p,
        plays: bt.plays,
        wins: bt.wins,
        winRate: Math.round((bt.wins / bt.plays) * 100),
        bigTableRating,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (Math.abs(b.bigTableRating - a.bigTableRating) > 1e-9) {
        return b.bigTableRating - a.bigTableRating;
      }
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.plays !== a.plays) return b.plays - a.plays;
      if (Math.abs(b.player.tableRating - a.player.tableRating) > 1e-9) {
        return b.player.tableRating - a.player.tableRating;
      }
      return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
    });

  const bigTableAce: YearRecapBigTableAceAward | null = bigTableCandidates[0]
    ? {
        playerId: bigTableCandidates[0].player.playerId,
        name: bigTableCandidates[0].player.name,
        ...(bigTableCandidates[0].player.avatar ? { avatar: bigTableCandidates[0].player.avatar } : {}),
        value: Number(bigTableCandidates[0].bigTableRating.toFixed(2)),
        bigTableRating: Number(bigTableCandidates[0].bigTableRating.toFixed(2)),
        wins: bigTableCandidates[0].wins,
        plays: bigTableCandidates[0].plays,
        winRate: bigTableCandidates[0].winRate,
      }
    : null;

  // 5 Balanced Drama & Plot Twist awards (Ice Age, Kryptonite Title, Heartbreaker, First-Player Curse, Always the Bridesmaid)

  // 1) Ice Age
  const iceAgeCandidates = finalPlayers
    .map((p) => {
      const best = iceAgeBest.get(p.playerId);
      if (!best || best.length < YEAR_ICE_AGE_MIN_STREAK) return null;
      return { player: p, ...best };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (b.length !== a.length) return b.length - a.length;
      if (b.player.competitivePlays !== a.player.competitivePlays) {
        return b.player.competitivePlays - a.player.competitivePlays;
      }
      return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
    });

  const iceAge: YearRecapIceAgeAward | null = iceAgeCandidates[0]
    ? {
        playerId: iceAgeCandidates[0].player.playerId,
        name: iceAgeCandidates[0].player.name,
        ...(iceAgeCandidates[0].player.avatar ? { avatar: iceAgeCandidates[0].player.avatar } : {}),
        streakLength: iceAgeCandidates[0].length,
        plays: iceAgeCandidates[0].player.competitivePlays,
        startDate: iceAgeCandidates[0].startDate,
        endDate: iceAgeCandidates[0].endDate,
      }
    : null;

  // 2) Kryptonite Title: deepest negative ratingDrop = gameTableRating - ownTableRating (qualified players, >= 5 plays, wins < plays)
  const kryptoniteCandidates = playerAccList
    .filter((acc) => qualifiedPlayerIdSet.has(acc.playerId))
    .flatMap((acc) => {
      const ownRating = ownRatingByPlayerId.get(acc.playerId) ?? 0;
      return Array.from(acc.perGameComp.values())
        .filter((g) => g.plays >= YEAR_DRAMA_MIN_SAMPLE && g.wins < g.plays && g.expectedWins > 0)
        .map((g) => {
          const gameRating = g.actualWinShares / g.expectedWins;
          const ratingDrop = gameRating - ownRating;
          if (ratingDrop >= -1e-9) return null;
          const gameMeta = gamesById.get(g.gameId);
          const gameAgg = gameAggMap.get(g.gameId);
          const gameName = gameMeta?.name || gameAgg?.name || 'Board Game';
          return {
            acc,
            gameId: g.gameId,
            gameName,
            thumbnail: gameMeta?.thumbnail || gameAgg?.thumbnail,
            image: gameMeta?.image || gameAgg?.image,
            wins: g.wins,
            plays: g.plays,
            losses: g.plays - g.wins,
            winRate: Math.round((g.wins / g.plays) * 100),
            gameRating,
            ownRating,
            ratingDrop,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    })
    .sort((a, b) => {
      if (Math.abs(a.ratingDrop - b.ratingDrop) > 1e-9) return a.ratingDrop - b.ratingDrop;
      if (b.plays !== a.plays) return b.plays - a.plays;
      if (b.losses !== a.losses) return b.losses - a.losses;
      const gameCmp = compareNames(a.gameName, a.gameId, b.gameName, b.gameId);
      if (gameCmp !== 0) return gameCmp;
      return compareNames(a.acc.name, a.acc.playerId, b.acc.name, b.acc.playerId);
    });

  const kryptoniteTitle: YearRecapKryptoniteTitleAward | null = kryptoniteCandidates[0]
    ? {
        playerId: kryptoniteCandidates[0].acc.playerId,
        name: kryptoniteCandidates[0].acc.name,
        ...(kryptoniteCandidates[0].acc.avatar ? { avatar: kryptoniteCandidates[0].acc.avatar } : {}),
        gameId: kryptoniteCandidates[0].gameId,
        gameName: kryptoniteCandidates[0].gameName,
        ...(kryptoniteCandidates[0].thumbnail ? { thumbnail: kryptoniteCandidates[0].thumbnail } : {}),
        ...(kryptoniteCandidates[0].image ? { image: kryptoniteCandidates[0].image } : {}),
        wins: kryptoniteCandidates[0].wins,
        plays: kryptoniteCandidates[0].plays,
        winRate: kryptoniteCandidates[0].winRate,
        gameTableRating: Number(kryptoniteCandidates[0].gameRating.toFixed(2)),
        ownTableRating: Number(kryptoniteCandidates[0].ownRating.toFixed(2)),
        ratingDrop: Number(kryptoniteCandidates[0].ratingDrop.toFixed(2)),
      }
    : null;

  // 3) Heartbreaker: qualified player with highest narrow-loss rate (prefers >= 3 heartbreaks; falls back to >= 1)
  const heartbreakerRaw = finalPlayers
    .filter((p) => qualifiedPlayerIdSet.has(p.playerId))
    .map((p) => {
      const hb = heartbreakStats.get(p.playerId);
      if (!hb || hb.scoredPlays < YEAR_DRAMA_MIN_SAMPLE || hb.heartbreakCount < 1) return null;
      const exactRate = hb.heartbreakCount / hb.scoredPlays;
      const topGame = Array.from(hb.byGame.entries()).sort((a, b) => {
        if (b[1].count !== a[1].count) return b[1].count - a[1].count;
        return compareNames(a[1].name, a[0], b[1].name, b[0]);
      })[0]?.[1];
      return {
        player: p,
        scoredPlays: hb.scoredPlays,
        heartbreakCount: hb.heartbreakCount,
        exactRate,
        heartbreakRate: Number((exactRate * 100).toFixed(1)),
        mostPainfulGameName: topGame?.name,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const preferredHeartbreakers = heartbreakerRaw.filter(
    (item) => item.heartbreakCount >= YEAR_HEARTBREAK_PREFERRED_COUNT
  );
  const heartbreakerPool =
    preferredHeartbreakers.length > 0 ? preferredHeartbreakers : heartbreakerRaw;

  const heartbreakerCandidates = [...heartbreakerPool].sort((a, b) => {
    if (Math.abs(b.exactRate - a.exactRate) > 1e-9) return b.exactRate - a.exactRate;
    if (b.heartbreakCount !== a.heartbreakCount) return b.heartbreakCount - a.heartbreakCount;
    if (b.scoredPlays !== a.scoredPlays) return b.scoredPlays - a.scoredPlays;
    return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
  });

  const heartbreaker: YearRecapHeartbreakerAward | null = heartbreakerCandidates[0]
    ? {
        playerId: heartbreakerCandidates[0].player.playerId,
        name: heartbreakerCandidates[0].player.name,
        ...(heartbreakerCandidates[0].player.avatar
          ? { avatar: heartbreakerCandidates[0].player.avatar }
          : {}),
        heartbreakRate: heartbreakerCandidates[0].heartbreakRate,
        heartbreakCount: heartbreakerCandidates[0].heartbreakCount,
        scoredPlays: heartbreakerCandidates[0].scoredPlays,
        ...(heartbreakerCandidates[0].mostPainfulGameName
          ? { mostPainfulGameName: heartbreakerCandidates[0].mostPainfulGameName }
          : {}),
      }
    : null;

  // 4) First-Player Curse: qualified player with deepest relative rating drop when starting first vs going later
  const firstPlayerCandidates = qualifiedPlayers
    .map((p) => {
      const fp = fpComparisonStats.get(p.playerId);
      if (
        !fp ||
        fp.starts < YEAR_DRAMA_MIN_SAMPLE ||
        fp.nonFirstPlays < YEAR_DRAMA_MIN_SAMPLE ||
        fp.firstExpected <= 0 ||
        fp.nonFirstExpected <= 0
      ) {
        return null;
      }
      const firstPlayerRating = fp.firstWinShares / fp.firstExpected;
      const nonFirstRating = fp.nonFirstWinShares / fp.nonFirstExpected;
      if (nonFirstRating <= 0) return null;
      const percentDrop = ((firstPlayerRating - nonFirstRating) / nonFirstRating) * 100;
      if (percentDrop >= -1e-9) return null;
      return {
        player: p,
        firstPlayerStarts: fp.starts,
        winsWhenFirst: fp.winsWhenFirst,
        lossesWhenFirst: fp.lossesWhenFirst,
        firstPlayerRating,
        nonFirstRating,
        ratingDiff: firstPlayerRating - nonFirstRating,
        percentDrop,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (Math.abs(a.percentDrop - b.percentDrop) > 1e-9) return a.percentDrop - b.percentDrop;
      if (Math.abs(a.ratingDiff - b.ratingDiff) > 1e-9) return a.ratingDiff - b.ratingDiff;
      if (b.firstPlayerStarts !== a.firstPlayerStarts) return b.firstPlayerStarts - a.firstPlayerStarts;
      if (b.lossesWhenFirst !== a.lossesWhenFirst) return b.lossesWhenFirst - a.lossesWhenFirst;
      return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
    });

  const firstPlayerCurse: YearRecapFirstPlayerCurseAward | null = firstPlayerCandidates[0]
    ? {
        playerId: firstPlayerCandidates[0].player.playerId,
        name: firstPlayerCandidates[0].player.name,
        ...(firstPlayerCandidates[0].player.avatar
          ? { avatar: firstPlayerCandidates[0].player.avatar }
          : {}),
        firstPlayerStarts: firstPlayerCandidates[0].firstPlayerStarts,
        winsWhenFirst: firstPlayerCandidates[0].winsWhenFirst,
        lossesWhenFirst: firstPlayerCandidates[0].lossesWhenFirst,
        firstPlayerRating: Number(firstPlayerCandidates[0].firstPlayerRating.toFixed(2)),
        nonFirstRating: Number(firstPlayerCandidates[0].nonFirstRating.toFixed(2)),
        percentDrop: Number(firstPlayerCandidates[0].percentDrop.toFixed(1)),
      }
    : null;

  // 5) Always the Bridesmaid: qualified player (>= 2 runner-ups) with highest 2nd-place finish rate
  const alwaysBridesmaidCandidates = qualifiedPlayers
    .map((p) => {
      const scoredPlays = playerAccMap.get(p.playerId)?.scoredCompetitivePlays ?? 0;
      if (p.runnerUps < YEAR_RUNNER_UP_MIN_COUNT || scoredPlays <= 0) return null;
      const exactRate = p.runnerUps / scoredPlays;
      return {
        player: p,
        scoredPlays,
        exactRate,
        runnerUpRate: Math.round(exactRate * 100),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (Math.abs(b.exactRate - a.exactRate) > 1e-9) return b.exactRate - a.exactRate;
      if (b.player.runnerUps !== a.player.runnerUps) return b.player.runnerUps - a.player.runnerUps;
      if (b.scoredPlays !== a.scoredPlays) return b.scoredPlays - a.scoredPlays;
      if (b.player.competitivePlays !== a.player.competitivePlays) {
        return b.player.competitivePlays - a.player.competitivePlays;
      }
      return compareNames(a.player.name, a.player.playerId, b.player.name, b.player.playerId);
    });

  const alwaysBridesmaid: YearRecapAlwaysBridesmaidAward | null = alwaysBridesmaidCandidates[0]
    ? {
        playerId: alwaysBridesmaidCandidates[0].player.playerId,
        name: alwaysBridesmaidCandidates[0].player.name,
        ...(alwaysBridesmaidCandidates[0].player.avatar
          ? { avatar: alwaysBridesmaidCandidates[0].player.avatar }
          : {}),
        runnerUpRate: alwaysBridesmaidCandidates[0].runnerUpRate,
        runnerUpCount: alwaysBridesmaidCandidates[0].player.runnerUps,
        plays: alwaysBridesmaidCandidates[0].scoredPlays,
      }
    : null;

  // Group-wide First-Player Reality Check (>= 10 tracked competitive sessions)
  const firstPlayerInsight: YearRecapFirstPlayerInsight | null =
    insightTrackedSessions >= YEAR_FIRST_PLAYER_INSIGHT_MIN_PLAYS && insightExpectedWins > 0
      ? {
          trackedSessions: insightTrackedSessions,
          firstPlayerWins: insightFirstWins,
          firstPlayerWinRate: Math.round((insightFirstWins / insightTrackedSessions) * 100),
          expectedWinRate: Math.round((insightExpectedWins / insightTrackedSessions) * 100),
          firstPlayerIndex: Number((insightActualWinShares / insightExpectedWins).toFixed(2)),
        }
      : null;

  // Game Spotlight: Top Games, Game of the Year, Breakout New Game, Co-op Front
  const sortedGames = Array.from(gameAggMap.values()).sort((a, b) => {
    if (b.plays !== a.plays) return b.plays - a.plays;
    if (b.minutes !== a.minutes) return b.minutes - a.minutes;
    return compareNames(a.name, a.gameId, b.name, b.gameId);
  });

  const totalYearPlays = yearSessions.length;
  const topGames: YearRecapTopGame[] = sortedGames.slice(0, 5).map((g) => ({
    gameId: g.gameId,
    name: g.name,
    ...(g.thumbnail ? { thumbnail: g.thumbnail } : {}),
    ...(g.image ? { image: g.image } : {}),
    plays: g.plays,
    minutes: g.minutes,
    sharePercent: totalYearPlays > 0 ? Math.round((g.plays / totalYearPlays) * 100) : 0,
  }));

  const gotyRaw = sortedGames[0];
  let gotyTopWinner: YearRecapGameWinner | null = null;
  if (gotyRaw.compWinnerMap.size > 0) {
    const winnerCandidates = Array.from(gotyRaw.compWinnerMap.entries())
      .filter(([, rec]) => rec.wins > 0)
      .map(([playerId, rec]) => {
        const p = ensurePlayerAcc(playerId);
        return {
          playerId,
          name: p.name,
          avatar: p.avatar,
          wins: rec.wins,
          plays: rec.plays,
          winRate: rec.plays > 0 ? Math.round((rec.wins / rec.plays) * 100) : 0,
        };
      })
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.winRate !== a.winRate) return b.winRate - a.winRate;
        if (b.plays !== a.plays) return b.plays - a.plays;
        return compareNames(a.name, a.playerId, b.name, b.playerId);
      });
    if (winnerCandidates[0]) {
      gotyTopWinner = {
        playerId: winnerCandidates[0].playerId,
        name: winnerCandidates[0].name,
        ...(winnerCandidates[0].avatar ? { avatar: winnerCandidates[0].avatar } : {}),
        wins: winnerCandidates[0].wins,
        plays: winnerCandidates[0].plays,
        winRate: winnerCandidates[0].winRate,
      };
    }
  }

  const gameOfTheYear: YearRecapGameOfTheYear = {
    gameId: gotyRaw.gameId,
    name: gotyRaw.name,
    ...(gotyRaw.thumbnail ? { thumbnail: gotyRaw.thumbnail } : {}),
    ...(gotyRaw.image ? { image: gotyRaw.image } : {}),
    plays: gotyRaw.plays,
    minutes: gotyRaw.minutes,
    sharePercent: totalYearPlays > 0 ? Math.round((gotyRaw.plays / totalYearPlays) * 100) : 0,
    topWinner: gotyTopWinner,
  };

  // Breakout New Game: debuted historically in `year` across ALL completed sessions AND >= 2 plays in `year`
  const breakoutCandidates = sortedGames
    .filter((g) => {
      const debut = historicalFirstYearByGame.get(g.gameId);
      return debut?.year === year && g.plays >= 2;
    })
    .map((g) => ({
      game: g,
      firstPlayedDate: historicalFirstYearByGame.get(g.gameId)!.firstDate,
    }))
    .sort((a, b) => {
      if (b.game.plays !== a.game.plays) return b.game.plays - a.game.plays;
      if (b.game.minutes !== a.game.minutes) return b.game.minutes - a.game.minutes;
      if (a.firstPlayedDate !== b.firstPlayedDate) {
        return a.firstPlayedDate.localeCompare(b.firstPlayedDate);
      }
      return compareNames(a.game.name, a.game.gameId, b.game.name, b.game.gameId);
    });

  const breakoutNewGame: YearRecapBreakoutGame | null = breakoutCandidates[0]
    ? {
        gameId: breakoutCandidates[0].game.gameId,
        name: breakoutCandidates[0].game.name,
        ...(breakoutCandidates[0].game.thumbnail
          ? { thumbnail: breakoutCandidates[0].game.thumbnail }
          : {}),
        ...(breakoutCandidates[0].game.image
          ? { image: breakoutCandidates[0].game.image }
          : {}),
        plays: breakoutCandidates[0].game.plays,
        minutes: breakoutCandidates[0].game.minutes,
        firstPlayedDate: breakoutCandidates[0].firstPlayedDate,
      }
    : null;

  let coopFront: YearRecapCoopFront | null = null;
  if (yearCoopSessions.length > 0) {
    const coopGamesSorted = sortedGames
      .filter((g) => g.coopPlays > 0)
      .sort((a, b) => {
        if (b.coopPlays !== a.coopPlays) return b.coopPlays - a.coopPlays;
        if (b.coopTeamWins !== a.coopTeamWins) return b.coopTeamWins - a.coopTeamWins;
        return compareNames(a.name, a.gameId, b.name, b.gameId);
      });
    const topCoopRaw = coopGamesSorted[0];
    const coopTotal = yearCoopSessions.length;
    coopFront = {
      totalPlays: coopTotal,
      teamWins: coopTeamWinsTotal,
      teamLosses: coopTotal - coopTeamWinsTotal,
      winRate: Math.round((coopTeamWinsTotal / coopTotal) * 100),
      topCoopGame: topCoopRaw
        ? {
            gameId: topCoopRaw.gameId,
            name: topCoopRaw.name,
            ...(topCoopRaw.thumbnail ? { thumbnail: topCoopRaw.thumbnail } : {}),
            ...(topCoopRaw.image ? { image: topCoopRaw.image } : {}),
            plays: topCoopRaw.coopPlays,
            teamWins: topCoopRaw.coopTeamWins,
            winRate: Math.round((topCoopRaw.coopTeamWins / topCoopRaw.coopPlays) * 100),
          }
        : null,
    };
  }

  return {
    meta: {
      year,
      availableYears,
      lastSessionDate,
      isCurrentCalendarYear: referenceDate.getFullYear() === year,
      qualification: {
        minPlaysRequired,
        usedFallbackThreshold,
        qualifiedPlayerCount,
      },
    },
    hero: {
      totalPlays: totalYearPlays,
      competitivePlays: yearCompetitiveSessions.length,
      coopPlays: yearCoopSessions.length,
      totalMinutes,
      distinctPlayDays: totalDistinctPlayDays,
      uniqueGamesPlayed: uniqueGamesSet.size,
      activePlayersCount: activePlayerIdsSet.size,
      vsPreviousYear,
    },
    rhythm: {
      monthly,
      peakMonth,
      marathonDay,
    },
    awards: {
      mvpTableRating,
      risingStar,
      secretWeapon,
      bossHunter,
      bigTableAce,
    },
    dramaAwards: {
      iceAge,
      kryptoniteTitle,
      heartbreaker,
      firstPlayerCurse,
      alwaysBridesmaid,
    },
    firstPlayerInsight,
    gameSpotlight: {
      gameOfTheYear,
      breakoutNewGame,
      topGames,
      coopFront,
    },
    rivalryOfTheYear,
    players: finalPlayers,
  };
}
