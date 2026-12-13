import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Crown,
  Flame,
  Gamepad2,
  Medal,
  Frown,
  Snowflake,
  HeartCrack,
  Scale,
} from 'lucide-react';
import { BoardGame, Player, PlaySession } from '../../types';
import {
  formatNumber,
  formatCount,
  isWinOnlySession,
  isCompletedResultSession,
  getWoodenSpoonPlayerIds,
  getSessionWinners,
  calculatePlayerStreaks,
  calculateCoopOutcomes,
  filterSessionsByRecordScope,
  DEFAULT_RECORD_SCOPE,
  StreakData,
} from '../../lib/utils';
import {
  LeaderboardWindow,
  calculateTableAdjustedRatings,
  compareSessionsChronologicallyAsc,
  filterSessionsByWindow,
  formatTableRating,
  getWindowLeaderboardMinPlays,
} from '../../lib/playerMetrics';
import { useGameStore } from '../../store/useGameStore';
import { StreakDetailModal } from '../player/StreakDetailModal';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { Card } from '../ui/Card';
import { cn } from '../ui/cn';

export type LeaderboardCriterion =
  // Positive / Hall of Fame
  | 'win_rate'
  | 'table_rating'
  | 'total_wins'
  | 'win_streak'
  | 'game_variety'
  // Negative & Spicy / Fun
  | 'runner_up'
  | 'wooden_spoon'
  | 'cold_streak'
  | 'heartbreak';

export type LeaderboardGroup = 'all' | 'positive' | 'negative';

const LEADERBOARD_WINDOW_OPTIONS: ReadonlyArray<{ id: LeaderboardWindow; label: string }> = [
  { id: 'all', label: 'All-time' },
  { id: 'year', label: 'This Year' },
  { id: 'recent20', label: 'Last 20' },
];

export interface PlayerComprehensiveStats {
  player: Player;
  plays: number;
  wins: number;
  winRate: number;
  tableRating: number;
  tableRatingPlays: number;
  actualWinShares: number;
  expectedWins: number;
  avgTableSize: number;
  tableRatingQualified: boolean;
  secondPlaces: number;
  secondRate: number;
  lastPlaces: number;
  lastRate: number;
  maxWinStreak: number;
  currentWinStreak: number;
  maxColdStreak: number;
  currentColdStreak: number;
  closeLosses: number;
  uniqueGamesCount: number;
}

interface CriterionConfig {
  id: LeaderboardCriterion;
  label: string;
  shortLabel: string;
  group: 'positive' | 'negative';
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badgeBg: string;
  badgeText: string;
  tagline: string;
  description: string;
  metricHeader: string;
  contextHeader: string;
  getPrimaryMetric: (st: PlayerComprehensiveStats) => string | number;
  getSecondaryMetric: (st: PlayerComprehensiveStats) => string;
  sortFn: (a: PlayerComprehensiveStats, b: PlayerComprehensiveStats) => number;
  filterFn?: (st: PlayerComprehensiveStats) => boolean;
  topRankIcon?: string;
  topRankLabel?: string;
  topBadgeLabel?: string;
}

const CRITERIA_CONFIG: CriterionConfig[] = [
  // POSITIVE
  {
    id: 'win_rate',
    label: 'Win Rate (%)',
    shortLabel: 'Win Rate',
    group: 'positive',
    icon: Trophy,
    iconColor: 'text-amber-500 dark:text-amber-400',
    badgeBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300',
    badgeText: '🏆 Hall of Fame',
    tagline: 'Highest Victory Percentage',
    description: 'Ranked by highest victory percentage across all tabletop sessions.',
    metricHeader: 'Win Rate',
    contextHeader: 'Match Record',
    getPrimaryMetric: (st) => `${st.winRate}%`,
    getSecondaryMetric: (st) => `${formatCount(st.wins, 'win')} / ${formatCount(st.plays, 'play')}`,
    sortFn: (a, b) => b.winRate - a.winRate || b.wins - a.wins,
  },
  {
    id: 'table_rating',
    label: 'Table Rating',
    shortLabel: 'Table Rating',
    group: 'positive',
    icon: Scale,
    iconColor: 'text-[var(--accent)]',
    badgeBg: 'bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-text)]',
    badgeText: '⚖️ Table-Adjusted',
    tagline: 'Win Shares vs Expected',
    description: 'Actual win shares divided by expected wins (1/N per seat; 1/K on ties).',
    metricHeader: 'Table Rating',
    contextHeader: 'Actual / Expected',
    getPrimaryMetric: (st) => formatTableRating(st.tableRating),
    getSecondaryMetric: (st) =>
      `${st.actualWinShares.toFixed(1)} / ${st.expectedWins.toFixed(1)} exp · ${formatCount(st.tableRatingPlays, 'play')}`,
    sortFn: (a, b) => {
      if (a.tableRatingQualified !== b.tableRatingQualified) {
        return a.tableRatingQualified ? -1 : 1;
      }
      if (Math.abs(b.tableRating - a.tableRating) > 1e-9) {
        return b.tableRating - a.tableRating;
      }
      if (Math.abs(b.actualWinShares - a.actualWinShares) > 1e-9) {
        return b.actualWinShares - a.actualWinShares;
      }
      return b.tableRatingPlays - a.tableRatingPlays;
    },
    filterFn: (st) => st.tableRatingPlays > 0,
  },
  {
    id: 'total_wins',
    label: 'Total Victories (Total Wins)',
    shortLabel: 'Total Wins',
    group: 'positive',
    icon: Crown,
    iconColor: 'text-amber-500',
    badgeBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-400',
    badgeText: '👑 Champion',
    tagline: 'Most Trophies Collected',
    description: 'Total absolute match victories accumulated across all tabletop sessions.',
    metricHeader: 'Total Wins',
    contextHeader: 'Win Rate & Plays',
    getPrimaryMetric: (st) => formatCount(st.wins, 'win'),
    getSecondaryMetric: (st) => `Win rate: ${st.winRate}% (across ${formatCount(st.plays, 'play')})`,
    sortFn: (a, b) => b.wins - a.wins || b.winRate - a.winRate,
    filterFn: (st) => st.wins > 0,
  },
  {
    id: 'win_streak',
    label: 'Record Win Streak',
    shortLabel: 'Win Streak',
    group: 'positive',
    icon: Flame,
    iconColor: 'text-orange-500 dark:text-orange-400',
    badgeBg: 'bg-orange-500/15 border-orange-500/30 text-orange-700 dark:text-orange-300',
    badgeText: '🔥 On Fire',
    tagline: 'Unstoppable Winning Streak',
    description: 'Longest consecutive match winning streak ever achieved by a player.',
    metricHeader: 'Record Streak',
    contextHeader: 'Current Streak Status',
    getPrimaryMetric: (st) => formatCount(st.maxWinStreak, 'game'),
    getSecondaryMetric: (st) => `Current streak: ${formatCount(st.currentWinStreak, 'consecutive win')}`,
    sortFn: (a, b) => b.maxWinStreak - a.maxWinStreak || b.wins - a.wins,
    filterFn: (st) => st.maxWinStreak > 0,
  },
  {
    id: 'game_variety',
    label: 'Game Explorer (Variety)',
    shortLabel: 'Variety',
    group: 'positive',
    icon: Gamepad2,
    iconColor: 'text-indigo-500 dark:text-indigo-400',
    badgeBg: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-700 dark:text-indigo-300',
    badgeText: '🎮 Explorer',
    tagline: 'Conquering Diverse Board Games',
    description: 'Number of unique tabletop games played across the collection.',
    metricHeader: 'Games Played',
    contextHeader: 'Total Plays Logged',
    getPrimaryMetric: (st) => formatCount(st.uniqueGamesCount, 'game'),
    getSecondaryMetric: (st) => `${formatCount(st.plays, 'total play')} logged`,
    sortFn: (a, b) => b.uniqueGamesCount - a.uniqueGamesCount || b.plays - a.plays,
    filterFn: (st) => st.uniqueGamesCount > 0,
  },

  // NEGATIVE & SPICY / FUN
  {
    id: 'runner_up',
    label: 'Silver Collector (Runner-Up Rate)',
    shortLabel: 'Runner-Up',
    group: 'negative',
    icon: Medal,
    iconColor: 'text-slate-400 dark:text-slate-300',
    badgeBg: 'bg-slate-500/15 border-slate-500/30 text-slate-700 dark:text-slate-300',
    badgeText: '🥈 Runner-Up King',
    tagline: 'Highest 2nd-Place Rate',
    description: 'Ranked by highest 2nd-place finish rate (silver medals).',
    metricHeader: 'Runner-Up Rate',
    contextHeader: '2nd Places / Total Plays',
    getPrimaryMetric: (st) => `${st.secondRate}%`,
    getSecondaryMetric: (st) => `${formatCount(st.secondPlaces, 'time')} / ${formatCount(st.plays, 'play')}`,
    sortFn: (a, b) => b.secondRate - a.secondRate || b.secondPlaces - a.secondPlaces || b.plays - a.plays,
    filterFn: (st) => st.secondPlaces > 0,
    topRankIcon: '🥈',
    topRankLabel: '🥈 #1 SILVER',
    topBadgeLabel: '🥈 Forever Second',
  },
  {
    id: 'wooden_spoon',
    label: 'The Wooden Spoon (Last Place Rate)',
    shortLabel: 'Wooden Spoon',
    group: 'negative',
    icon: Frown,
    iconColor: 'text-rose-500 dark:text-rose-400',
    badgeBg: 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300',
    badgeText: '🥄 Wooden Spoon',
    tagline: 'Highest Last-Place Rate',
    description: 'Ranked by highest last-place finish rate in 3+ player games (including ties for last).',
    metricHeader: 'Last Place Rate',
    contextHeader: 'Last Places / Total Plays',
    getPrimaryMetric: (st) => `${st.lastRate}%`,
    getSecondaryMetric: (st) => `${formatCount(st.lastPlaces, 'time')} / ${formatCount(st.plays, 'play')}`,
    sortFn: (a, b) => b.lastRate - a.lastRate || b.lastPlaces - a.lastPlaces || b.plays - a.plays,
    filterFn: (st) => st.lastPlaces > 0,
    topRankIcon: '🥄',
    topRankLabel: '🥄 #1 ANCHOR',
    topBadgeLabel: '🥄 Chief Anchor',
  },
  {
    id: 'cold_streak',
    label: 'Victory Drought (Cold Streak)',
    shortLabel: 'Cold Streak',
    group: 'negative',
    icon: Snowflake,
    iconColor: 'text-sky-500 dark:text-sky-400',
    badgeBg: 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300',
    badgeText: '❄️ Deep Freeze',
    tagline: 'Longest Thirst for Victory',
    description: 'Longest consecutive match drought without a single victory.',
    metricHeader: 'Longest Drought',
    contextHeader: 'Current Drought Status',
    getPrimaryMetric: (st) => formatCount(st.maxColdStreak, 'game'),
    getSecondaryMetric: (st) => `Current drought: ${formatCount(st.currentColdStreak, 'game')} without a win`,
    sortFn: (a, b) => b.maxColdStreak - a.maxColdStreak || b.plays - a.plays,
    filterFn: (st) => st.maxColdStreak > 0,
    topRankIcon: '❄️',
    topRankLabel: '❄️ #1 COLD',
    topBadgeLabel: '❄️ Frost King',
  },
  {
    id: 'heartbreak',
    label: 'Heartbreak Loss (Defeat by ≤ 2 pts)',
    shortLabel: 'Heartbreak Loss',
    group: 'negative',
    icon: HeartCrack,
    iconColor: 'text-pink-500 dark:text-pink-400',
    badgeBg: 'bg-pink-500/15 border-pink-500/30 text-pink-700 dark:text-pink-300',
    badgeText: '💔 Narrow Defeat',
    tagline: 'Fell Short at Heaven’s Gate',
    description: 'Finished 2nd place by an agonizing margin of just 1 or 2 points behind the winner!',
    metricHeader: 'Narrow Losses (≤ 2 pts)',
    contextHeader: 'Of All 2nd Places',
    getPrimaryMetric: (st) => formatCount(st.closeLosses, 'game'),
    getSecondaryMetric: (st) => `${(st.secondPlaces > 0 ? Math.round((st.closeLosses / st.secondPlaces) * 100) : 0)}% of 2nd places (${formatCount(st.secondPlaces, 'time')})`,
    sortFn: (a, b) => b.closeLosses - a.closeLosses || b.secondPlaces - a.secondPlaces,
    filterFn: (st) => st.closeLosses > 0,
    topRankIcon: '💔',
    topRankLabel: '💔 #1 HEARTBREAK',
    topBadgeLabel: '💔 Heartbreak Magnet',
  },
];

export interface PlayerLeaderboardSectionProps {
  players: Player[];
  sessions: PlaySession[];
  games?: BoardGame[];
  getPlayerHref?: (playerId: string) => string;
  readOnly?: boolean;
}

export const PlayerLeaderboardSection: React.FC<PlayerLeaderboardSectionProps> = React.memo(
  ({ players, sessions, games: gamesProp, getPlayerHref, readOnly = false }) => {
    const [activeGroup, setActiveGroup] = useState<LeaderboardGroup>('all');
    const [activeCriterionId, setActiveCriterionId] = useState<LeaderboardCriterion>('win_rate');
    const [timeWindow, setTimeWindow] = useState<LeaderboardWindow>('all');
    const [showAllPlayers, setShowAllPlayers] = useState(false);
    const [sessionScope, setSessionScope] = useState<'competitive' | 'all'>(DEFAULT_RECORD_SCOPE);

    const storeGames = useGameStore((s) => s.games);
    const games = gamesProp ?? storeGames;
    const gamesById = useMemo(() => {
      const map = new Map<string, typeof games[0]>();
      for (const g of games) {
        if (g.id) map.set(g.id, g);
      }
      return map;
    }, [games]);

    const playersById = useMemo(() => {
      const map = new Map<string, Player>();
      for (const p of players) {
        if (p.id) map.set(p.id, p);
      }
      return map;
    }, [players]);

    // Modal state for streak inspection
    const [selectedStreakPlayer, setSelectedStreakPlayer] = useState<Player | null>(null);
    const [selectedStreakType, setSelectedStreakType] = useState<'win' | 'loss'>('win');
    const [selectedStreakData, setSelectedStreakData] = useState<StreakData | null>(null);
    const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);

    const completedSessions = useMemo(
      () => sessions.filter(isCompletedResultSession),
      [sessions]
    );

    // Individual wins, losses and streaks default to competitive-only; callers can
    // explicitly include Co-op with the existing scope switch.
    const scopedSessions = useMemo(
      () => filterSessionsByRecordScope(completedSessions, sessionScope, gamesById),
      [completedSessions, sessionScope, gamesById]
    );

    const activeSessions = useMemo(
      () => filterSessionsByWindow(scopedSessions, timeWindow),
      [scopedSessions, timeWindow]
    );

    const tableRatingSummary = useMemo(
      () =>
        calculateTableAdjustedRatings(completedSessions, {
          window: timeWindow,
          gamesById,
          playersById,
        }),
      [completedSessions, timeWindow, gamesById, playersById]
    );

    const tableRatingMinPlays = tableRatingSummary.minPlaysRequired;

    const coopOutcomes = useMemo(
      () => calculateCoopOutcomes(filterSessionsByWindow(completedSessions, timeWindow), gamesById),
      [completedSessions, timeWindow, gamesById]
    );

    // Unified dynamic qualification threshold across Table Rating, Win Rate & all leaderboard criteria
    const minRequiredPlays = useMemo(
      () =>
        sessionScope === 'competitive'
          ? tableRatingSummary.minPlaysRequired
          : getWindowLeaderboardMinPlays(timeWindow, activeSessions.length),
      [sessionScope, tableRatingSummary.minPlaysRequired, timeWindow, activeSessions.length]
    );
    const effectiveMinPlays = showAllPlayers ? 1 : minRequiredPlays;

    // 1. Compute comprehensive stats for all players from windowed session history
    const allStats = useMemo(() => {
      // Sort sessions chronologically for accurate streak calculations
      const chrono = [...activeSessions].sort(compareSessionsChronologicallyAsc);

      const statsMap = new Map<string, PlayerComprehensiveStats>();

      players.forEach((p) => {
        const tr = tableRatingSummary.byPlayerId.get(p.id);
        statsMap.set(p.id, {
          player: p,
          plays: 0,
          wins: 0,
          winRate: 0,
          tableRating: tr?.rating ?? 0,
          tableRatingPlays: tr?.plays ?? 0,
          actualWinShares: tr?.actualWinShares ?? 0,
          expectedWins: tr?.expectedWins ?? 0,
          avgTableSize: tr?.avgTableSize ?? 0,
          tableRatingQualified: tr?.isQualified ?? false,
          secondPlaces: 0,
          secondRate: 0,
          lastPlaces: 0,
          lastRate: 0,
          maxWinStreak: 0,
          currentWinStreak: 0,
          maxColdStreak: 0,
          currentColdStreak: 0,
          closeLosses: 0,
          uniqueGamesCount: 0,
        });
      });

      const uniqueGamesMap = new Map<string, Set<string>>();
      players.forEach((p) => uniqueGamesMap.set(p.id, new Set<string>()));

      chrono.forEach((s) => {
        const game = gamesById.get(s.gameId);
        const winners = getSessionWinners(s, game);
        const woodenSpoonIds = getWoodenSpoonPlayerIds(s, game);
        const winnerScore =
          typeof winners[0]?.score === 'number' ? winners[0].score : undefined;

        s.players.forEach((ps) => {
          const st = statsMap.get(ps.playerId);
          if (!st) return;

          st.plays += 1;
          uniqueGamesMap.get(ps.playerId)?.add(s.gameId || s.gameName);

          const isWin = winners.some((w) => w.playerId === ps.playerId);
          if (isWin) {
            st.wins += 1;
            st.currentWinStreak += 1;
            if (st.currentWinStreak > st.maxWinStreak) {
              st.maxWinStreak = st.currentWinStreak;
            }
            st.currentColdStreak = 0;
          } else {
            st.currentColdStreak += 1;
            if (st.currentColdStreak > st.maxColdStreak) {
              st.maxColdStreak = st.currentColdStreak;
            }
            st.currentWinStreak = 0;

            if (!isWinOnlySession(s, game)) {
              if (ps.rank === 2) {
                st.secondPlaces += 1;
                if (
                  typeof ps.score === 'number' &&
                  winnerScore !== undefined &&
                  Math.abs(winnerScore - ps.score) <= 2 &&
                  Math.abs(winnerScore - ps.score) > 0
                ) {
                  st.closeLosses += 1;
                }
              }

              if (woodenSpoonIds.has(ps.playerId)) {
                st.lastPlaces += 1;
              }
            }
          }
        });
      });

      // Calculate percentages & unique counts
      players.forEach((p) => {
        const st = statsMap.get(p.id);
        if (!st) return;
        if (st.plays > 0) {
          st.winRate = Math.round((st.wins / st.plays) * 100);
          st.secondRate = Math.round((st.secondPlaces / st.plays) * 100);
          st.lastRate = Math.round((st.lastPlaces / st.plays) * 100);
        }
        st.uniqueGamesCount = uniqueGamesMap.get(p.id)?.size || 0;
      });

      return Array.from(statsMap.values()).filter(
        (st) => st.plays > 0 || st.tableRatingPlays > 0
      );
    }, [players, activeSessions, gamesById, tableRatingSummary]);

    // 2. Filter criteria options by group (All, Positive, Negative)
    const availableCriteria = useMemo(() => {
      if (activeGroup === 'all') return CRITERIA_CONFIG;
      return CRITERIA_CONFIG.filter((c) => c.group === activeGroup);
    }, [activeGroup]);

    // 3. Active criterion configuration
    const activeCriterion = useMemo(() => {
      const match = availableCriteria.find((c) => c.id === activeCriterionId);
      return match || availableCriteria[0] || CRITERIA_CONFIG[0];
    }, [availableCriteria, activeCriterionId]);

    const isTableRatingMode = activeCriterion.id === 'table_rating';

    const positiveCount = useMemo(
      () => CRITERIA_CONFIG.filter((c) => c.group === 'positive').length,
      []
    );
    const negativeCount = useMemo(
      () => CRITERIA_CONFIG.filter((c) => c.group === 'negative').length,
      []
    );

    // 4. Sorted ranking list for the active criterion
    const rankedStats = useMemo(() => {
      if (isTableRatingMode) {
        return allStats
          .filter((st) => st.tableRatingPlays > 0 && st.tableRatingQualified)
          .sort(activeCriterion.sortFn);
      }

      // Base qualification: player must have played at least effectiveMinPlays in the active window
      let list = allStats.filter((st) => st.plays >= effectiveMinPlays);
      if (activeCriterion.filterFn) {
        list = list.filter(activeCriterion.filterFn);
      }
      return [...list].sort(activeCriterion.sortFn);
    }, [allStats, effectiveMinPlays, activeCriterion, isTableRatingMode]);

    // Unqualified players in Table Rating mode appear dimmed at the bottom with progress labels
    const unqualifiedTableRatingStats = useMemo(() => {
      if (!isTableRatingMode) return [];
      return allStats
        .filter((st) => st.tableRatingPlays > 0 && !st.tableRatingQualified)
        .sort(
          (a, b) =>
            b.tableRatingPlays - a.tableRatingPlays ||
            b.tableRating - a.tableRating ||
            a.player.name.localeCompare(b.player.name, 'vi', { sensitivity: 'base' })
        );
    }, [allStats, isTableRatingMode]);

    const isStreakCriterion = activeCriterion.id === 'win_streak' || activeCriterion.id === 'cold_streak';
    const currentStreakType: 'win' | 'loss' = activeCriterion.id === 'cold_streak' ? 'loss' : 'win';

    const handleStreakClick = (player: Player) => {
      const streaks = calculatePlayerStreaks(player.id, activeSessions, 'all', gamesById);
      setSelectedStreakPlayer(player);
      setSelectedStreakType(currentStreakType);
      setSelectedStreakData(
        currentStreakType === 'win' ? streaks.longestWinStreak : streaks.longestLossStreak
      );
      setIsStreakModalOpen(true);
    };

    const IconComponent = activeCriterion.icon;
    const top1 = rankedStats[0];
    const top2 = rankedStats[1];
    const top3 = rankedStats[2];

    return (
      <Card className="p-4 sm:p-6 space-y-6 bg-[var(--card)] border border-[var(--line)]">
        {/* HEADER - TIER 1: TITLE, TIME WINDOW SWITCH & SUBTITLE */}
        <div className="space-y-2 pb-4 border-b border-[var(--line)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[var(--ink)] flex items-center gap-2.5">
              <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
              <span>Multi-Dimensional Leaderboards</span>
            </h2>

            {/* COMPACT LEADERBOARD WINDOW TOGGLE (fits cleanly on 390px mobile) */}
            <div
              role="group"
              aria-label="Leaderboard time window"
              className="inline-flex items-center p-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] self-start sm:self-auto max-w-full"
            >
              {LEADERBOARD_WINDOW_OPTIONS.map((opt) => {
                const isActive = timeWindow === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setTimeWindow(opt.id)}
                    className={cn(
                      'px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[32px] inline-flex items-center',
                      isActive
                        ? 'bg-[var(--ink)] text-[var(--bg)] shadow-xs'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isTableRatingMode ? (
            <p className="text-xs sm:text-sm text-[var(--muted)] font-medium">
              1.00x = expected average for table size ·{' '}
              <span>
                Qualification: ≥ {formatCount(tableRatingMinPlays, 'competitive play')}
                {timeWindow !== 'recent20' && tableRatingSummary.countedSessionsCount > 0
                  ? ` (5% of ${formatNumber(tableRatingSummary.countedSessionsCount)})`
                  : ''}
              </span>
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-[var(--muted)] font-medium">
              Competitive record by default · use the scope switch to include Co-op ·{' '}
              {showAllPlayers ? (
                <span className="text-amber-500 font-semibold">All Players view (≥ 1 play)</span>
              ) : (
                <span>
                  Qualification: ≥ {formatCount(minRequiredPlays, 'play')}
                  {timeWindow !== 'recent20' && activeSessions.length > 0
                    ? ` (5% of ${formatNumber(activeSessions.length)})`
                    : ''}
                </span>
              )}
            </p>
          )}
        </div>

        {coopOutcomes.coopPlays > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs tabular-nums">
            <div className="p-3 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/25">
              <span className="block text-[var(--muted)] font-semibold">Co-op Plays</span>
              <strong className="text-base text-[var(--good)]">{formatCount(coopOutcomes.coopPlays, 'play')}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/25">
              <span className="block text-[var(--muted)] font-semibold">Team Wins</span>
              <strong className="text-base text-[var(--good)]">{formatCount(coopOutcomes.teamWins, 'win')}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/25">
              <span className="block text-[var(--muted)] font-semibold">Team Win Rate</span>
              <strong className="text-base text-[var(--good)]">{formatNumber(coopOutcomes.teamWinRate)}%</strong>
            </div>
          </div>
        )}

        {/* CONTROLS TOOLBAR - TIER 2: STABLE DEDICATED TOOLBAR */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-0">
          {/* GROUP FILTER TABS */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] self-start sm:self-auto overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveGroup('all')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[34px] inline-flex items-center',
                activeGroup === 'all'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              )}
            >
              🌟 All ({CRITERIA_CONFIG.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveGroup('positive');
                const first = CRITERIA_CONFIG.find((c) => c.group === 'positive');
                if (first && !CRITERIA_CONFIG.filter((c) => c.group === 'positive').some((c) => c.id === activeCriterionId)) {
                  setActiveCriterionId(first.id);
                }
              }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[34px] inline-flex items-center',
                activeGroup === 'positive'
                  ? 'bg-[var(--accent)] text-white shadow-xs'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              )}
            >
              🏆 Hall of Fame ({positiveCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveGroup('negative');
                const first = CRITERIA_CONFIG.find((c) => c.group === 'negative');
                if (first && !CRITERIA_CONFIG.filter((c) => c.group === 'negative').some((c) => c.id === activeCriterionId)) {
                  setActiveCriterionId(first.id);
                }
              }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[34px] inline-flex items-center',
                activeGroup === 'negative'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              )}
            >
              😈 Spicy &amp; Fun ({negativeCount})
            </button>
          </div>

          {/* SCOPE & QUALIFICATION CONTROLS */}
          {!isTableRatingMode && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Competitive Only vs All (incl. Co-op) Scope Toggle */}
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setSessionScope('competitive')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[34px] inline-flex items-center',
                    sessionScope === 'competitive'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  )}
                  title="Exclude cooperative games from all leaderboard calculations"
                >
                  Competitive Only
                </button>
                <button
                  type="button"
                  onClick={() => setSessionScope('all')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap min-h-[34px] inline-flex items-center',
                    sessionScope === 'all'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-xs'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  )}
                  title="Include both competitive and cooperative sessions"
                >
                  All (incl. Co-op)
                </button>
              </div>

              {/* Qualified vs All Players Toggle */}
              <button
                type="button"
                onClick={() => setShowAllPlayers((prev) => !prev)}
                className={cn(
                  'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer select-none inline-flex items-center gap-1.5 border min-h-[34px] whitespace-nowrap',
                  showAllPlayers
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400 shadow-xs'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                )}
                title={
                  showAllPlayers
                    ? 'Showing all players with at least 1 play'
                    : `Filter by qualified (≥ ${formatCount(minRequiredPlays, 'play')})`
                }
              >
                <span>{showAllPlayers ? '👥 All Players' : `🏆 Qualified (≥ ${formatNumber(minRequiredPlays)})`}</span>
              </button>
            </div>
          )}
        </div>

        {/* HORIZONTAL CRITERIA SUB-TAB PILLS */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar scroll-smooth">
          {availableCriteria.map((crit) => {
            const CritIcon = crit.icon;
            const isSelected = crit.id === activeCriterionId;
            const isNegative = crit.group === 'negative';

            return (
              <button
                key={crit.id}
                type="button"
                onClick={() => setActiveCriterionId(crit.id)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer select-none border',
                  isSelected
                    ? isNegative
                      ? 'bg-rose-600 text-white border-rose-500 shadow-md scale-102'
                      : 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-md scale-102'
                    : 'bg-[var(--card-2)] text-[var(--ink-2)] border-[var(--line)] hover:bg-[var(--card-3)] hover:text-[var(--ink)]'
                )}
              >
                <CritIcon
                  className={cn(
                    'w-3.5 h-3.5 shrink-0',
                    isSelected ? 'text-current' : crit.iconColor
                  )}
                />
                <span>{crit.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* ACTIVE LEADERBOARD BANNER / DESCRIPTION */}
        <div className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={cn('p-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] shrink-0', activeCriterion.iconColor)}>
              <IconComponent className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display font-bold text-base text-[var(--ink)]">
                  {activeCriterion.label}
                </h3>
                <span className={cn('text-[10px] px-2 py-0.5 rounded-full border font-bold', activeCriterion.badgeBg)}>
                  {activeCriterion.badgeText}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)] mt-1 font-medium">
                {activeCriterion.description}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] block">
              {activeCriterion.tagline}
            </span>
            <div className="flex items-center sm:justify-end gap-1.5 mt-0.5">
              <span className="text-xs font-semibold text-[var(--ink-2)]">
                {formatCount(rankedStats.length, 'qualified player')}
              </span>
              <span className="text-[11px] text-[var(--muted)] font-mono">
                {isTableRatingMode
                  ? timeWindow === 'recent20'
                    ? `(min ${formatCount(tableRatingMinPlays, 'competitive play')})`
                    : `(≥ 5% · min ${formatCount(tableRatingMinPlays, 'competitive play')})`
                  : showAllPlayers
                  ? '(≥ 1 play)'
                  : timeWindow === 'recent20'
                  ? `(min ${formatCount(minRequiredPlays, 'play')})`
                  : `(≥ 5% · min ${formatCount(minRequiredPlays, 'play')})`}
              </span>
            </div>
          </div>
        </div>

        {/* PODIUM SHOWCASE (TOP 3 HIGHLIGHT) */}
        {rankedStats.length >= 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {/* 1st Place */}
            {top1 && (
              <div
                onClick={isStreakCriterion ? () => handleStreakClick(top1.player) : undefined}
                className={cn(
                  'order-1 sm:order-2 p-4 rounded-2xl shadow-lg relative flex flex-col items-center text-center',
                  activeCriterion.group === 'negative'
                    ? 'bg-gradient-to-b from-rose-500/12 via-[var(--card-2)] to-[var(--card)] border-2 border-rose-500/40'
                    : 'bg-gradient-to-b from-amber-500/15 via-[var(--card-2)] to-[var(--card)] border-2 border-amber-500/50',
                  isStreakCriterion && 'cursor-pointer hover:shadow-xl transition-all'
                )}
                title={isStreakCriterion ? 'Click to inspect streak match history' : undefined}
              >
                <span
                  className={cn(
                    'absolute -top-3 px-3 py-0.5 rounded-full font-black text-[11px] shadow',
                    activeCriterion.group === 'negative'
                      ? 'bg-rose-600 text-white'
                      : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-stone-900'
                  )}
                >
                  {activeCriterion.group === 'negative'
                    ? activeCriterion.topRankLabel || '#1'
                    : '🥇 TOP 1'}
                </span>
                <div className="relative mt-2">
                  <PlayerAvatar player={top1.player} size="lg" />
                  {activeCriterion.group === 'positive' && (
                    <Crown className="w-5 h-5 text-amber-400 absolute -top-2.5 -right-2 drop-shadow" />
                  )}
                </div>
                <h4 className="font-display font-bold text-base text-[var(--ink)] mt-2">
                  {top1.player.name}
                </h4>
                <div
                  className={cn(
                    'text-2xl font-black font-mono mt-1',
                    activeCriterion.group === 'negative'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-500 dark:text-amber-400'
                  )}
                >
                  {activeCriterion.getPrimaryMetric(top1)}
                </div>
                <p className="text-[11px] text-[var(--muted)] mt-1 font-medium line-clamp-1">
                  {activeCriterion.getSecondaryMetric(top1)}
                </p>
              </div>
            )}

            {/* 2nd Place */}
            {top2 && (
              <div
                onClick={isStreakCriterion ? () => handleStreakClick(top2.player) : undefined}
                className={cn(
                  'order-2 sm:order-1 p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] shadow relative flex flex-col items-center text-center sm:mt-4',
                  isStreakCriterion && 'cursor-pointer hover:border-[var(--accent)] hover:shadow-lg transition-all'
                )}
                title={isStreakCriterion ? 'Click to inspect streak match history' : undefined}
              >
                <span className="absolute -top-3 px-2.5 py-0.5 rounded-full bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[10px] border border-slate-400/40">
                  {activeCriterion.group === 'negative' ? '#2' : '🥈 TOP 2'}
                </span>
                <div className="mt-2">
                  <PlayerAvatar player={top2.player} size="md" />
                </div>
                <h4 className="font-display font-bold text-sm text-[var(--ink)] mt-2">
                  {top2.player.name}
                </h4>
                <div className="text-xl font-black font-mono text-[var(--ink)] mt-1">
                  {activeCriterion.getPrimaryMetric(top2)}
                </div>
                <p className="text-[11px] text-[var(--muted)] mt-1 font-medium line-clamp-1">
                  {activeCriterion.getSecondaryMetric(top2)}
                </p>
              </div>
            )}

            {/* 3rd Place */}
            {top3 && (
              <div
                onClick={isStreakCriterion ? () => handleStreakClick(top3.player) : undefined}
                className={cn(
                  'order-3 p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] shadow relative flex flex-col items-center text-center sm:mt-6',
                  isStreakCriterion && 'cursor-pointer hover:border-amber-600/60 hover:shadow-lg transition-all'
                )}
                title={isStreakCriterion ? 'Click to inspect streak match history' : undefined}
              >
                <span className="absolute -top-3 px-2.5 py-0.5 rounded-full bg-amber-800/30 text-amber-600 dark:text-amber-400 font-bold text-[10px] border border-amber-600/40">
                  {activeCriterion.group === 'negative' ? '#3' : '🥉 TOP 3'}
                </span>
                <div className="mt-2">
                  <PlayerAvatar player={top3.player} size="md" />
                </div>
                <h4 className="font-display font-bold text-sm text-[var(--ink)] mt-2">
                  {top3.player.name}
                </h4>
                <div className="text-xl font-black font-mono text-[var(--ink)] mt-1">
                  {activeCriterion.getPrimaryMetric(top3)}
                </div>
                <p className="text-[11px] text-[var(--muted)] mt-1 font-medium line-clamp-1">
                  {activeCriterion.getSecondaryMetric(top3)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* FULL LEADERBOARD TABLE */}
        <div className="overflow-x-auto rounded-2xl border border-[var(--line)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--card-2)] border-b border-[var(--line)] text-[var(--muted)]">
              <tr>
                <th className="py-3 px-4 font-bold w-16">Rank</th>
                <th className="py-3 px-4 font-bold">Player</th>
                <th className="py-3 px-4 font-bold text-right">{activeCriterion.metricHeader}</th>
                <th className="py-3 px-4 font-bold text-right">{activeCriterion.contextHeader}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] tabular-nums bg-[var(--card)]">
              {rankedStats.length === 0 && unqualifiedTableRatingStats.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-[var(--muted)]">
                    {isTableRatingMode
                      ? timeWindow === 'recent20'
                        ? `No competitive sessions found in this window (min ${formatCount(tableRatingMinPlays, 'competitive play')} to qualify).`
                        : `No competitive sessions found in this window (requires ≥ 5% of competitive plays: min ${formatCount(tableRatingMinPlays, 'competitive play')}).`
                      : timeWindow === 'recent20'
                      ? `No players qualified for this leaderboard yet (min ${formatCount(minRequiredPlays, 'play')}).`
                      : `No players qualified for this leaderboard yet (requires ≥ 5% of sessions: min ${formatCount(minRequiredPlays, 'play')}).`}
                  </td>
                </tr>
              ) : (
                <>
                  {rankedStats.map((st, idx) => {
                    const isTop1 = idx === 0;
                    const isTop2 = idx === 1;
                    const isTop3 = idx === 2;

                    return (
                      <tr
                        key={st.player.id}
                        onClick={isStreakCriterion ? () => handleStreakClick(st.player) : undefined}
                        className={cn(
                          'transition-colors hover:bg-[var(--card-2)]/50',
                          isTop1 && 'bg-amber-500/5',
                          isStreakCriterion && 'cursor-pointer hover:bg-[var(--card-2)]'
                        )}
                        title={isStreakCriterion ? 'Click to inspect streak match history' : undefined}
                      >
                        {/* RANK */}
                        <td className="py-3.5 px-4 font-mono font-bold text-[var(--muted)]">
                          {activeCriterion.group === 'negative' ? (
                            isTop1 ? (
                              <span className="text-base">{activeCriterion.topRankIcon || '#1'}</span>
                            ) : (
                              `#${idx + 1}`
                            )
                          ) : isTop1 ? (
                            <span className="text-base">🥇</span>
                          ) : isTop2 ? (
                            <span className="text-base">🥈</span>
                          ) : isTop3 ? (
                            <span className="text-base">🥉</span>
                          ) : (
                            `#${idx + 1}`
                          )}
                        </td>

                        {/* PLAYER */}
                        <td className="py-3.5 px-4 font-display font-bold text-[var(--ink)]">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar player={st.player} size="sm" />
                            {getPlayerHref ? (
                              <Link
                                to={getPlayerHref(st.player.id)}
                                onClick={(e) => e.stopPropagation()}
                                className="text-sm hover:text-[var(--accent)] hover:underline transition-colors"
                              >
                                {st.player.name}
                              </Link>
                            ) : (
                              <span className="text-sm">{st.player.name}</span>
                            )}
                            {isTop1 && (
                              activeCriterion.group === 'negative' ? (
                                <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-bold border', activeCriterion.badgeBg)}>
                                  {activeCriterion.topBadgeLabel || activeCriterion.badgeText}
                                </span>
                              ) : (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/30">
                                  👑 Champion
                                </span>
                              )
                            )}
                          </div>
                        </td>

                        {/* PRIMARY METRIC */}
                        <td className="py-3.5 px-4 text-right font-mono font-black text-sm text-[var(--ink)]">
                          <span
                            className={cn(
                              isTop1 && 'text-amber-600 dark:text-amber-400 font-extrabold text-base',
                              activeCriterion.group === 'negative' && isTop1 && 'text-rose-500'
                            )}
                          >
                            {activeCriterion.getPrimaryMetric(st)}
                          </span>
                        </td>

                        {/* SECONDARY / CONTEXT */}
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[var(--muted)]">
                          {activeCriterion.getSecondaryMetric(st)}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Unqualified players in Table Rating mode: dimmed at bottom with progress badge */}
                  {isTableRatingMode &&
                    unqualifiedTableRatingStats.map((st) => (
                      <tr
                        key={`unqualified-${st.player.id}`}
                        className="opacity-60 bg-[var(--card-2)]/30"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-[var(--muted)]">—</td>
                        <td className="py-3 px-4 font-display font-semibold text-[var(--ink-2)]">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <PlayerAvatar player={st.player} size="sm" />
                            {getPlayerHref ? (
                              <Link
                                to={getPlayerHref(st.player.id)}
                                className="text-sm hover:text-[var(--accent)] hover:underline transition-colors"
                              >
                                {st.player.name}
                              </Link>
                            ) : (
                              <span className="text-sm">{st.player.name}</span>
                            )}
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--card-2)] border border-[var(--line)] text-[var(--muted)]">
                              {formatNumber(st.tableRatingPlays)}/{formatNumber(tableRatingMinPlays)} plays
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-sm text-[var(--muted)]">
                          {activeCriterion.getPrimaryMetric(st)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[var(--muted)]">
                          {activeCriterion.getSecondaryMetric(st)}
                        </td>
                      </tr>
                    ))}
                </>
              )}
            </tbody>
          </table>
        </div>

        {/* STREAK DETAIL MODAL */}
        {isStreakModalOpen && selectedStreakPlayer && (
          <StreakDetailModal
            isOpen={isStreakModalOpen}
            onClose={() => {
              setIsStreakModalOpen(false);
              setSelectedStreakPlayer(null);
            }}
            player={selectedStreakPlayer}
            type={selectedStreakType}
            streakData={selectedStreakData}
            readOnly={readOnly}
          />
        )}
      </Card>
    );
  }
);
PlayerLeaderboardSection.displayName = 'PlayerLeaderboardSection';
