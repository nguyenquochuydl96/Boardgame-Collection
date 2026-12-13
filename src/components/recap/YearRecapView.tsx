import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  Dices,
  Flame,
  Handshake,
  Link2,
  Medal,
  Shield,
  Skull,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  computeYearRecap,
  getAvailableRecapYears,
  type PlayerYearRecap,
  type RecapGameInput,
  type RecapPlayerInput,
  type RecapSessionInput,
  type YearRecapData,
  type YearRecapGameHighlight,
  type YearRecapMetricDelta,
  type YearRecapOpponentHighlight,
  type YearRecapPlayerAward,
} from '../../lib/yearRecap';
import { formatNumber } from '../../lib/utils';
import { formatTableRating } from '../../lib/playerMetrics';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { GameCoverImage } from '../game/GameCoverImage';
import { cn } from '../ui/cn';
import {
  copyTextSafely,
  formatRecapDate,
  formatRecapDuration,
  formatRecapMonthLabel,
  formatYoYDelta,
  isOddLeadFullWidth,
} from './recapFormatters';

export interface YearRecapViewProps {
  sessions: readonly RecapSessionInput[];
  games: readonly RecapGameInput[];
  players: readonly RecapPlayerInput[];
  year?: number;
  initialPlayerId?: string | null;
  mode: 'app' | 'spectator';
  publicSlug?: string | null;
  referenceDate?: Date;
  onBack: () => void;
  onSelectYear: (year: number) => void;
  onSelectPlayerChange: (playerId: string | null) => void;
  onOpenH2H: (h2hParam: string) => void;
  getShareUrl: (year: number, playerId: string | null) => string;
}

type RecapTab = 'group' | 'player';

interface AwardCardItem {
  key: string;
  title: string;
  subtitle: string;
  headlineValue: string;
  detailText: string;
  accentTone: 'terracotta' | 'good' | 'amber' | 'rose' | 'info';
  icon: React.ReactNode;
  award: YearRecapPlayerAward;
}

interface GameIdentityCardItem {
  key: 'signature' | 'nemesis';
  label: string;
  caption: string;
  tone: 'good' | 'rose';
  icon: React.ReactNode;
  highlight: YearRecapGameHighlight;
}

interface OpponentIdentityCardItem {
  key: 'favorite' | 'nemesis';
  label: string;
  caption: string;
  tone: 'good' | 'rose';
  icon: React.ReactNode;
  opponent: YearRecapOpponentHighlight;
}

const DeltaLine: React.FC<{
  delta: YearRecapMetricDelta | null | undefined;
  previousYear: number | null | undefined;
}> = ({ delta, previousYear }) => {
  if (!delta || !previousYear) return null;
  const formatted = formatYoYDelta(delta, previousYear);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums mt-1.5',
        formatted.direction === 'up' && 'text-[var(--good)]',
        formatted.direction === 'down' && 'text-[var(--bad)]',
        formatted.direction === 'flat' && 'text-[var(--muted)]'
      )}
    >
      {formatted.direction === 'up' && <TrendingUp className="w-3 h-3 shrink-0" />}
      {formatted.direction === 'down' && <TrendingDown className="w-3 h-3 shrink-0" />}
      <span>{formatted.label}</span>
    </span>
  );
};

const SectionHeading: React.FC<{
  chapter: string;
  title: string;
  subtitle?: string;
}> = ({ chapter, title, subtitle }) => (
  <div className="space-y-1">
    <p className="text-[11px] font-mono font-bold tracking-[0.14em] uppercase text-[var(--accent)]">
      {chapter}
    </p>
    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)] tracking-tight leading-snug">
      {title}
    </h2>
    {subtitle && (
      <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">{subtitle}</p>
    )}
  </div>
);

export const YearRecapView: React.FC<YearRecapViewProps> = ({
  sessions,
  games,
  players,
  year,
  initialPlayerId = null,
  mode,
  publicSlug: _publicSlug,
  referenceDate,
  onBack,
  onSelectYear,
  onSelectPlayerChange,
  onOpenH2H,
  getShareUrl,
}) => {
  const availableYears = useMemo(() => getAvailableRecapYears(sessions), [sessions]);

  const resolvedYear = useMemo(() => {
    if (typeof year === 'number' && Number.isInteger(year) && year > 0) {
      return year;
    }
    return availableYears[0];
  }, [year, availableYears]);

  const recap: YearRecapData | null = useMemo(() => {
    if (typeof resolvedYear !== 'number') return null;
    return computeYearRecap({
      sessions,
      games,
      players,
      year: resolvedYear,
      referenceDate,
    });
  }, [sessions, games, players, resolvedYear, referenceDate]);

  const playerColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of players) {
      if (p?.id && p.color) map.set(p.id, p.color);
    }
    return map;
  }, [players]);

  const [activeTab, setActiveTab] = useState<RecapTab>(() =>
    initialPlayerId ? 'player' : 'group'
  );
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(
    () => initialPlayerId ?? null
  );
  const [inspectedMonth, setInspectedMonth] = useState<number>(
    () => recap?.rhythm.peakMonth.month ?? 1
  );
  const [copiedTarget, setCopiedTarget] = useState<'topbar' | 'player' | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Sync external initialPlayerId prop changes (e.g. URL query navigation or browser history)
  useEffect(() => {
    if (initialPlayerId) {
      setActiveTab('player');
      setSelectedPlayerId(initialPlayerId);
    } else {
      setActiveTab('group');
    }
  }, [initialPlayerId]);

  // Reset inspected month to peakMonth whenever the displayed year changes
  useEffect(() => {
    if (recap) {
      setInspectedMonth(recap.rhythm.peakMonth.month);
    }
  }, [recap?.meta.year, recap?.rhythm.peakMonth.month]);

  const effectivePlayer: PlayerYearRecap | null = useMemo(() => {
    if (!recap || recap.players.length === 0) return null;
    if (selectedPlayerId) {
      const matched = recap.players.find((p) => p.playerId === selectedPlayerId);
      if (matched) return matched;
    }
    return recap.players[0];
  }, [recap, selectedPlayerId]);

  const effectivePlayerId = effectivePlayer?.playerId ?? null;

  const handleCopyLink = useCallback(
    async (target: 'topbar' | 'player', explicitPlayerId?: string | null) => {
      if (typeof resolvedYear !== 'number') return;
      const sharePlayerId =
        explicitPlayerId !== undefined
          ? explicitPlayerId
          : activeTab === 'player'
          ? effectivePlayerId
          : null;
      const url = getShareUrl(resolvedYear, sharePlayerId);
      const ok = await copyTextSafely(url);
      if (ok) {
        setCopiedTarget(target);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          setCopiedTarget(null);
        }, 2000);
      }
    },
    [activeTab, effectivePlayerId, getShareUrl, resolvedYear]
  );

  const handleTabSwitch = useCallback(
    (nextTab: RecapTab) => {
      setActiveTab(nextTab);
      if (nextTab === 'group') {
        onSelectPlayerChange(null);
      } else {
        const nextId = effectivePlayerId ?? recap?.players[0]?.playerId ?? null;
        if (nextId) {
          setSelectedPlayerId(nextId);
        }
        onSelectPlayerChange(nextId);
      }
    },
    [effectivePlayerId, onSelectPlayerChange, recap]
  );

  const handleSelectPlayer = useCallback(
    (playerId: string, scrollToTop = false) => {
      setSelectedPlayerId(playerId);
      setActiveTab('player');
      onSelectPlayerChange(playerId);
      if (scrollToTop && contentTopRef.current) {
        contentTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [onSelectPlayerChange]
  );

  // Build filtered Group Awards list (strictly omitting any null award)
  const awardCards: AwardCardItem[] = useMemo(() => {
    if (!recap) return [];
    const { awards } = recap;
    const list: AwardCardItem[] = [];

    if (awards.mvpTableRating) {
      list.push({
        key: 'mvpTableRating',
        title: 'MVP Table Rating',
        subtitle: 'Highest table-adjusted performance',
        headlineValue: formatTableRating(awards.mvpTableRating.value),
        detailText: `${formatNumber(awards.mvpTableRating.plays)} competitive ${
          awards.mvpTableRating.plays === 1 ? 'play' : 'plays'
        }${
          typeof awards.mvpTableRating.wins === 'number'
            ? ` · ${formatNumber(awards.mvpTableRating.wins)} ${
                awards.mvpTableRating.wins === 1 ? 'win' : 'wins'
              }`
            : ''
        }`,
        accentTone: 'terracotta',
        icon: <Crown className="w-4 h-4" />,
        award: awards.mvpTableRating,
      });
    }

    if (awards.winRateLeader) {
      list.push({
        key: 'winRateLeader',
        title: 'Win Rate Leader',
        subtitle: 'Sharpest closing rate at the table',
        headlineValue: `${formatNumber(awards.winRateLeader.value)}%`,
        detailText: `${formatNumber(awards.winRateLeader.wins ?? 0)}/${formatNumber(
          awards.winRateLeader.plays
        )} competitive wins`,
        accentTone: 'good',
        icon: <Trophy className="w-4 h-4" />,
        award: awards.winRateLeader,
      });
    }

    if (awards.mostActive) {
      list.push({
        key: 'mostActive',
        title: 'Most Active',
        subtitle: 'Most consistent presence at the table',
        headlineValue: `${formatNumber(awards.mostActive.value)} ${
          awards.mostActive.value === 1 ? 'play' : 'plays'
        }`,
        detailText: 'Total completed plays this year',
        accentTone: 'info',
        icon: <Zap className="w-4 h-4" />,
        award: awards.mostActive,
      });
    }

    if (awards.longestWinStreak) {
      list.push({
        key: 'longestWinStreak',
        title: 'Longest Win Streak',
        subtitle: 'Best unbroken competitive run',
        headlineValue: `${formatNumber(awards.longestWinStreak.value)} in a row`,
        detailText: `Across ${formatNumber(awards.longestWinStreak.plays)} competitive ${
          awards.longestWinStreak.plays === 1 ? 'play' : 'plays'
        }`,
        accentTone: 'amber',
        icon: <Flame className="w-4 h-4" />,
        award: awards.longestWinStreak,
      });
    }

    if (awards.runnerUpKing) {
      list.push({
        key: 'runnerUpKing',
        title: 'Runner-Up King',
        subtitle: 'Most second-place finishes',
        headlineValue: `${formatNumber(awards.runnerUpKing.value)} ${
          awards.runnerUpKing.value === 1 ? 'runner-up' : 'runner-ups'
        }`,
        detailText: `Across ${formatNumber(awards.runnerUpKing.plays)} scored ${
          awards.runnerUpKing.plays === 1 ? 'play' : 'plays'
        }`,
        accentTone: 'rose',
        icon: <Medal className="w-4 h-4" />,
        award: awards.runnerUpKing,
      });
    }

    if (awards.gameExplorer) {
      list.push({
        key: 'gameExplorer',
        title: 'Game Explorer',
        subtitle: 'Broadest variety of titles played',
        headlineValue: `${formatNumber(awards.gameExplorer.value)} ${
          awards.gameExplorer.value === 1 ? 'game' : 'games'
        }`,
        detailText: `Across ${formatNumber(awards.gameExplorer.plays)} total ${
          awards.gameExplorer.plays === 1 ? 'play' : 'plays'
        }`,
        accentTone: 'good',
        icon: <Compass className="w-4 h-4" />,
        award: awards.gameExplorer,
      });
    }

    return list;
  }, [recap]);

  // Build filtered Player Game Identity cards
  const playerGameIdentities: GameIdentityCardItem[] = useMemo(() => {
    if (!effectivePlayer) return [];
    const items: GameIdentityCardItem[] = [];
    if (effectivePlayer.signatureGame) {
      items.push({
        key: 'signature',
        label: 'Signature Game',
        caption: `Highest win rate (≥ ${formatNumber(
          effectivePlayer.signatureGame.minPlaysUsed
        )} plays)`,
        tone: 'good',
        icon: <Trophy className="w-4 h-4" />,
        highlight: effectivePlayer.signatureGame,
      });
    }
    if (effectivePlayer.nemesisGame) {
      items.push({
        key: 'nemesis',
        label: 'Nemesis Game',
        caption: `Toughest matchup this year (≥ ${formatNumber(
          effectivePlayer.nemesisGame.minPlaysUsed
        )} plays)`,
        tone: 'rose',
        icon: <Skull className="w-4 h-4" />,
        highlight: effectivePlayer.nemesisGame,
      });
    }
    return items;
  }, [effectivePlayer]);

  // Build filtered Player Opponent Identity cards
  const playerOpponentIdentities: OpponentIdentityCardItem[] = useMemo(() => {
    if (!effectivePlayer) return [];
    const items: OpponentIdentityCardItem[] = [];
    if (effectivePlayer.favoriteOpponent) {
      items.push({
        key: 'favorite',
        label: 'Favorite Rival',
        caption: 'Best head-to-head record this year',
        tone: 'good',
        icon: <Shield className="w-4 h-4" />,
        opponent: effectivePlayer.favoriteOpponent,
      });
    }
    if (effectivePlayer.nemesisOpponent) {
      items.push({
        key: 'nemesis',
        label: 'Nemesis Rival',
        caption: 'Toughest rival to beat this year',
        tone: 'rose',
        icon: <Swords className="w-4 h-4" />,
        opponent: effectivePlayer.nemesisOpponent,
      });
    }
    return items;
  }, [effectivePlayer]);

  const stickyTopClass = mode === 'spectator' ? 'top-14' : 'top-14 lg:top-0';

  const activeMonthPoint = useMemo(() => {
    if (!recap) return null;
    return (
      recap.rhythm.monthly.find((m) => m.month === inspectedMonth) ?? recap.rhythm.peakMonth
    );
  }, [recap, inspectedMonth]);

  const maxMonthlyPlays = useMemo(() => {
    if (!recap) return 1;
    return Math.max(1, ...recap.rhythm.monthly.map((m) => m.plays));
  }, [recap]);

  const maxTopGamePlays = useMemo(() => {
    if (!recap || recap.gameSpotlight.topGames.length === 0) return 1;
    return Math.max(1, recap.gameSpotlight.topGames[0].plays);
  }, [recap]);

  return (
    <div className="w-full max-w-4xl mx-auto pb-12" ref={contentTopRef}>
      {/* 1. STICKY TOP BAR */}
      <div
        className={cn(
          'sticky z-20 -mx-3.5 sm:-mx-6 lg:mx-0 px-3.5 sm:px-6 lg:px-0 py-2.5 mb-5 bg-[var(--bg)]/92 backdrop-blur-md border-b border-[var(--line)]',
          stickyTopClass
        )}
      >
        <div className="flex items-center justify-between gap-2">
          {/* Back button */}
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] text-xs sm:text-sm font-bold text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back</span>
          </button>

          {/* Year selector pills (only when >= 2 years available) */}
          {availableYears.length >= 2 && (
            <div
              role="group"
              aria-label="Select recap year"
              className="flex items-center gap-1 overflow-x-auto py-0.5 px-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] max-w-[46vw] sm:max-w-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {availableYears.map((yr) => {
                const isSelected = yr === resolvedYear;
                return (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectYear(yr)}
                    className={cn(
                      'min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums',
                      isSelected
                        ? 'bg-[var(--ink)] text-[var(--bg)] shadow-xs'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card)]'
                    )}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          )}

          {/* 1-tap Copy link button */}
          <button
            type="button"
            disabled={!recap}
            onClick={() => void handleCopyLink('topbar')}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 disabled:opacity-45 disabled:pointer-events-none',
              copiedTarget === 'topbar'
                ? 'bg-[var(--good-soft)] border-[var(--good)]/40 text-[var(--good)]'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] border-transparent text-[var(--accent-ink)] shadow-xs'
            )}
          >
            {copiedTarget === 'topbar' ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* EMPTY STATE */}
      {!recap ? (
        <section className="rounded-3xl p-8 sm:p-12 bg-[var(--card)] border border-[var(--line)] text-center space-y-5 my-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] mx-auto flex items-center justify-center text-[var(--accent)]">
            <Calendar className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              ANNUAL CHRONICLE
            </p>
            <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)]">
              {typeof resolvedYear === 'number'
                ? `No data recorded for ${resolvedYear}`
                : 'No completed plays yet'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
              {availableYears.length > 0
                ? 'No completed plays were recorded in the selected year. Pick another year below or head back.'
                : 'Log at least one completed session to unlock your group\'s Year-in-Review.'}
            </p>
          </div>

          {availableYears.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onSelectYear(yr)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] text-xs font-mono font-bold text-[var(--ink)] transition-colors cursor-pointer"
                >
                  View {yr}
                </button>
              ))}
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-bold transition-colors cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-6 sm:space-y-8">
          {/* 2. SEGMENTED CONTROL (2 TABS) */}
          <div
            role="tablist"
            aria-label="Year-in-Review view mode"
            className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'group'}
              onClick={() => handleTabSwitch('group')}
              className={cn(
                'min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap',
                activeTab === 'group'
                  ? 'bg-[var(--ink)] text-[var(--bg)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              )}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Group Edition</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'player'}
              disabled={recap.players.length === 0}
              onClick={() => handleTabSwitch('player')}
              className={cn(
                'min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-display font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none',
                activeTab === 'player'
                  ? 'bg-[var(--ink)] text-[var(--bg)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              )}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>Player Passport</span>
            </button>
          </div>

          {/* =====================================================================
              TAB 1: GROUP EDITION
             ===================================================================== */}
          {activeTab === 'group' && (
            <div role="tabpanel" aria-label="Group Edition Recap" className="space-y-7 sm:space-y-9">
              {/* 1. HERO EDITORIAL CARD */}
              <section className="rounded-3xl p-5 sm:p-8 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
                <div className="space-y-3 border-b border-[var(--line)] pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--muted)]">
                    <span className="font-bold tracking-[0.16em] uppercase text-[var(--accent)]">
                      ANNUAL CHRONICLE · GROUP EDITION
                    </span>
                    {recap.meta.isCurrentCalendarYear && recap.meta.lastSessionDate && (
                      <span className="font-semibold text-[var(--ink-2)] tabular-nums">
                        As of {formatRecapDate(recap.meta.lastSessionDate)}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h1
                      className="font-black text-4xl sm:text-5xl text-[var(--ink)] tracking-tight leading-[1.06] text-balance"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      {recap.meta.year} IN REVIEW
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                      A look back at a year around the table with{' '}
                      <strong className="text-[var(--ink)] font-bold tabular-nums">
                        {formatNumber(recap.hero.activePlayersCount)}{' '}
                        {recap.hero.activePlayersCount === 1 ? 'player' : 'players'}
                      </strong>{' '}
                      unboxing games and chasing scores.
                    </p>
                  </div>
                </div>

                {/* 2x2 KPI Grid */}
                <div className="grid grid-cols-2 gap-3 sm:gap-4 tabular-nums">
                  {/* KPI 1: Total Plays */}
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--tile-1)]/65 dark:bg-[var(--tile-1)] border border-[var(--line)] flex flex-col justify-between">
                    <span className="text-[11px] sm:text-xs font-semibold text-[var(--muted)]">
                      Total Plays
                    </span>
                    <div className="mt-2">
                      <p className="font-display font-black text-2xl sm:text-4xl text-[var(--ink)] leading-none">
                        {formatNumber(recap.hero.totalPlays)}
                      </p>
                      <DeltaLine
                        delta={recap.hero.vsPreviousYear?.plays}
                        previousYear={recap.hero.vsPreviousYear?.previousYear}
                      />
                    </div>
                  </div>

                  {/* KPI 2: Total Duration */}
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--tile-2)]/65 dark:bg-[var(--tile-2)] border border-[var(--line)] flex flex-col justify-between">
                    <span className="text-[11px] sm:text-xs font-semibold text-[var(--muted)]">
                      Table Time
                    </span>
                    <div className="mt-2">
                      <p className="font-display font-black text-2xl sm:text-4xl text-[var(--ink)] leading-none">
                        {formatRecapDuration(recap.hero.totalMinutes).primary}
                      </p>
                      {recap.hero.vsPreviousYear ? (
                        <DeltaLine
                          delta={recap.hero.vsPreviousYear.minutes}
                          previousYear={recap.hero.vsPreviousYear.previousYear}
                        />
                      ) : (
                        <span className="block text-[11px] font-mono text-[var(--muted)] mt-1.5">
                          {formatRecapDuration(recap.hero.totalMinutes).secondary}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* KPI 3: Distinct Play Days */}
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--tile-3)]/65 dark:bg-[var(--tile-3)] border border-[var(--line)] flex flex-col justify-between">
                    <span className="text-[11px] sm:text-xs font-semibold text-[var(--muted)]">
                      Play Days
                    </span>
                    <div className="mt-2">
                      <p className="font-display font-black text-2xl sm:text-4xl text-[var(--ink)] leading-none">
                        {formatNumber(recap.hero.distinctPlayDays)}
                      </p>
                      <DeltaLine
                        delta={recap.hero.vsPreviousYear?.playDays}
                        previousYear={recap.hero.vsPreviousYear?.previousYear}
                      />
                    </div>
                  </div>

                  {/* KPI 4: Unique Games Played */}
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--tile-4)]/65 dark:bg-[var(--tile-4)] border border-[var(--line)] flex flex-col justify-between">
                    <span className="text-[11px] sm:text-xs font-semibold text-[var(--muted)]">
                      Games Played
                    </span>
                    <div className="mt-2">
                      <p className="font-display font-black text-2xl sm:text-4xl text-[var(--ink)] leading-none">
                        {formatNumber(recap.hero.uniqueGamesPlayed)}
                      </p>
                      <span className="block text-[11px] text-[var(--muted)] mt-1.5">
                        {formatNumber(recap.hero.activePlayersCount)} active{' '}
                        {recap.hero.activePlayersCount === 1 ? 'player' : 'players'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quiet editorial breakdown line */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)] pt-1 tabular-nums">
                  <span>
                    Competitive:{' '}
                    <strong className="text-[var(--ink)] font-bold">
                      {formatNumber(recap.hero.competitivePlays)}
                    </strong>{' '}
                    {recap.hero.competitivePlays === 1 ? 'play' : 'plays'}
                  </span>
                  {recap.hero.coopPlays > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Co-op:{' '}
                        <strong className="text-[var(--good)] font-bold">
                          {formatNumber(recap.hero.coopPlays)}
                        </strong>{' '}
                        {recap.hero.coopPlays === 1 ? 'play' : 'plays'}
                      </span>
                    </>
                  )}
                </div>
              </section>

              {/* 2. THE RHYTHM */}
              <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                <SectionHeading
                  chapter="01 · THE RHYTHM"
                  title="12-Month Play Cadence"
                  subtitle="Tap or hover any month to inspect total plays and play days."
                />

                {/* Active month readout bar */}
                {activeMonthPoint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-xs tabular-nums">
                    <div className="flex items-center gap-2 font-display font-bold text-[var(--ink)]">
                      <span>{formatRecapMonthLabel(activeMonthPoint.month, 'full')}</span>
                      {activeMonthPoint.isPeak && (
                        <span className="text-[11px] font-mono font-bold text-[var(--accent)]">
                          · Peak Month
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 text-[var(--muted)] font-mono">
                      <span>
                        <strong className="text-[var(--ink)]">
                          {formatNumber(activeMonthPoint.plays)}
                        </strong>{' '}
                        {activeMonthPoint.plays === 1 ? 'play' : 'plays'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        <strong className="text-[var(--ink)]">
                          {formatNumber(activeMonthPoint.playDays)}
                        </strong>{' '}
                        {activeMonthPoint.playDays === 1 ? 'day' : 'days'}
                      </span>
                      {activeMonthPoint.minutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatRecapDuration(activeMonthPoint.minutes).primary}</span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Pure HTML/CSS 12-month bar chart */}
                <div
                  className="grid grid-cols-12 gap-1 sm:gap-2 items-end h-44 pt-6 pb-1 px-1"
                  role="group"
                  aria-label="Monthly plays chart across 12 months"
                >
                  {recap.rhythm.monthly.map((item) => {
                    const heightPct =
                      item.plays > 0 ? Math.max(10, Math.round((item.plays / maxMonthlyPlays) * 100)) : 4;
                    const isSelected = activeMonthPoint?.month === item.month;
                    return (
                      <button
                        key={item.month}
                        type="button"
                        onClick={() => setInspectedMonth(item.month)}
                        onMouseEnter={() => setInspectedMonth(item.month)}
                        onFocus={() => setInspectedMonth(item.month)}
                        aria-label={`${formatRecapMonthLabel(item.month, 'full')}: ${formatNumber(
                          item.plays
                        )} ${item.plays === 1 ? 'play' : 'plays'}, ${formatNumber(
                          item.playDays
                        )} play ${item.playDays === 1 ? 'day' : 'days'}`}
                        aria-pressed={isSelected}
                        className="group flex flex-col items-center justify-end h-full gap-1.5 cursor-pointer focus:outline-none"
                      >
                        <span
                          className={cn(
                            'text-[10px] font-mono font-bold tabular-nums transition-opacity leading-none',
                            isSelected || item.isPeak
                              ? 'opacity-100 text-[var(--ink)]'
                              : 'opacity-0 group-hover:opacity-100 text-[var(--muted)]'
                          )}
                        >
                          {item.plays > 0 ? formatNumber(item.plays) : ''}
                        </span>
                        <div className="w-full flex-1 flex items-end justify-center">
                          <span
                            style={{ height: `${heightPct}%` }}
                            className={cn(
                              'w-full max-w-[26px] rounded-t-lg transition-all duration-200 block',
                              item.isPeak
                                ? 'bg-[var(--accent)]'
                                : item.plays > 0
                                ? 'bg-[var(--ink)]/25 dark:bg-[var(--ink)]/30 group-hover:bg-[var(--ink)]/45'
                                : 'bg-[var(--line)]',
                              isSelected &&
                                'ring-2 ring-offset-2 ring-offset-[var(--card)] ring-[var(--accent)]'
                            )}
                          />
                        </div>
                        <span
                          className={cn(
                            'text-[10px] sm:text-[11px] font-mono tabular-nums leading-none',
                            isSelected || item.isPeak
                              ? 'font-bold text-[var(--ink)]'
                              : 'text-[var(--muted)]'
                          )}
                        >
                          <span className="sm:hidden">{item.month}</span>
                          <span className="hidden sm:inline">
                            {formatRecapMonthLabel(item.month, 'short')}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 2 Spotlight Cards: Peak Month + Marathon Day */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[var(--line)]">
                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      <Flame className="w-3.5 h-3.5 shrink-0" />
                      <span>Peak Month</span>
                    </div>
                    <p className="font-display font-extrabold text-xl text-[var(--ink)]">
                      {formatRecapMonthLabel(recap.rhythm.peakMonth.month, 'full')}
                    </p>
                    <p className="text-xs text-[var(--muted)] font-mono tabular-nums">
                      <strong className="text-[var(--ink)]">
                        {formatNumber(recap.rhythm.peakMonth.plays)}{' '}
                        {recap.rhythm.peakMonth.plays === 1 ? 'play' : 'plays'}
                      </strong>{' '}
                      · {formatNumber(recap.rhythm.peakMonth.playDays)}{' '}
                      {recap.rhythm.peakMonth.playDays === 1 ? 'day' : 'days'}
                      {recap.rhythm.peakMonth.minutes > 0
                        ? ` · ${formatRecapDuration(recap.rhythm.peakMonth.minutes).primary}`
                        : ''}
                    </p>
                  </div>

                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--warn)]">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Marathon Day</span>
                    </div>
                    <p className="font-display font-extrabold text-xl text-[var(--ink)] tabular-nums">
                      {formatRecapDate(recap.rhythm.marathonDay.date)}
                    </p>
                    <p className="text-xs text-[var(--muted)] font-mono tabular-nums">
                      <strong className="text-[var(--ink)]">
                        {formatNumber(recap.rhythm.marathonDay.plays)}{' '}
                        {recap.rhythm.marathonDay.plays === 1 ? 'play' : 'plays'}
                      </strong>{' '}
                      · {formatNumber(recap.rhythm.marathonDay.uniqueGames)}{' '}
                      {recap.rhythm.marathonDay.uniqueGames === 1 ? 'game' : 'games'}
                      {recap.rhythm.marathonDay.minutes > 0
                        ? ` · ${formatRecapDuration(recap.rhythm.marathonDay.minutes).primary}`
                        : ''}
                    </p>
                  </div>
                </div>
              </section>

              {/* 3. YEARLY AWARDS */}
              {awardCards.length > 0 && (
                <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                  <SectionHeading
                    chapter="02 · YEARLY AWARDS"
                    title="Standout Performers of the Year"
                    subtitle="Tap any award card to jump straight to that player's annual passport."
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {awardCards.map((item, idx) => {
                      const spanFull = isOddLeadFullWidth(idx, awardCards.length);
                      const toneIconClass =
                        item.accentTone === 'terracotta'
                          ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                          : item.accentTone === 'good'
                          ? 'text-[var(--good)] bg-[var(--good-soft)]'
                          : item.accentTone === 'amber'
                          ? 'text-[var(--warn)] bg-[var(--warn-soft)]'
                          : item.accentTone === 'rose'
                          ? 'text-[var(--bad)] bg-[var(--bad-soft)]'
                          : 'text-[var(--info)] bg-[var(--info-soft)]';

                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSelectPlayer(item.award.playerId, true)}
                          className={cn(
                            'text-left rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] hover:bg-[var(--card-3)]/70 border border-[var(--line)] hover:border-[var(--accent)]/45 transition-all cursor-pointer group flex flex-col justify-between gap-4 active:scale-[0.99]',
                            spanFull && 'sm:col-span-2'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={cn(
                                  'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                                  toneIconClass
                                )}
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <h3 className="font-display font-bold text-sm text-[var(--ink)] leading-tight truncate">
                                  {item.title}
                                </h3>
                                <p className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                                  {item.subtitle}
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                          </div>

                          <div
                            className={cn(
                              'flex items-center justify-between gap-3 pt-3 border-t border-[var(--line)]',
                              spanFull && 'sm:items-end'
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlayerAvatar
                                name={item.award.name}
                                avatar={item.award.avatar}
                                color={playerColorMap.get(item.award.playerId)}
                                size={spanFull ? 'lg' : 'md'}
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-display font-extrabold text-base text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate">
                                  {item.award.name}
                                </p>
                                <p className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                                  {item.detailText}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="font-mono font-black text-lg sm:text-xl text-[var(--ink)] tabular-nums block leading-tight">
                                {item.headlineValue}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Qualification threshold footnote */}
                  <p className="text-[11px] sm:text-xs text-[var(--muted)] leading-relaxed pt-2 border-t border-[var(--line)] tabular-nums">
                    {recap.meta.qualification.usedFallbackThreshold
                      ? `Qualification note: No player reached the 5% threshold yet this year, so a fallback minimum of ${formatNumber(
                          recap.meta.qualification.minPlaysRequired
                        )} competitive plays applies (${formatNumber(
                          recap.meta.qualification.qualifiedPlayerCount
                        )} qualified).`
                      : `Table Rating & Win Rate qualification: minimum ${formatNumber(
                          recap.meta.qualification.minPlaysRequired
                        )} competitive plays this year (${formatNumber(
                          recap.meta.qualification.qualifiedPlayerCount
                        )} qualified).`}
                  </p>
                </section>
              )}

              {/* 4. GAME SPOTLIGHT */}
              <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
                <SectionHeading
                  chapter="03 · GAME SPOTLIGHT"
                  title="Most Played Boxes on the Table"
                />

                {/* Game of the Year Hero Feature */}
                <div className="rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] border border-[var(--line)] space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--accent)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>Game of the Year · {recap.meta.year}</span>
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {formatNumber(recap.gameSpotlight.gameOfTheYear.sharePercent)}% of all plays
                    </span>
                  </div>

                  <div className="flex items-start gap-4">
                    <GameCoverImage
                      game={{
                        name: recap.gameSpotlight.gameOfTheYear.name,
                        image: recap.gameSpotlight.gameOfTheYear.image,
                        thumbnail: recap.gameSpotlight.gameOfTheYear.thumbnail,
                      }}
                      fit="contain"
                      backdropBlur
                      className="w-24 sm:w-28 aspect-[3/4] rounded-xl border border-[var(--line)] shrink-0 bg-black/5 dark:bg-black/30"
                      imgClassName="p-1.5 rounded-lg"
                      fallbackIconSize="w-7 h-7"
                    />

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <h3 className="font-display font-extrabold text-lg sm:text-2xl text-[var(--ink)] leading-snug">
                        {recap.gameSpotlight.gameOfTheYear.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[var(--muted)] font-mono tabular-nums">
                        <span>
                          <strong className="text-[var(--ink)] font-bold">
                            {formatNumber(recap.gameSpotlight.gameOfTheYear.plays)}
                          </strong>{' '}
                          {recap.gameSpotlight.gameOfTheYear.plays === 1 ? 'play' : 'plays'}
                        </span>
                        {recap.gameSpotlight.gameOfTheYear.minutes > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatRecapDuration(recap.gameSpotlight.gameOfTheYear.minutes).primary}
                            </span>
                          </>
                        )}
                      </div>

                      {recap.gameSpotlight.gameOfTheYear.topWinner && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectPlayer(
                              recap.gameSpotlight.gameOfTheYear.topWinner!.playerId,
                              true
                            )
                          }
                          className="w-full sm:w-auto inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--card)] hover:bg-[var(--card-3)]/70 border border-[var(--line)] transition-colors cursor-pointer group text-left"
                        >
                          <PlayerAvatar
                            name={recap.gameSpotlight.gameOfTheYear.topWinner.name}
                            avatar={recap.gameSpotlight.gameOfTheYear.topWinner.avatar}
                            color={playerColorMap.get(
                              recap.gameSpotlight.gameOfTheYear.topWinner.playerId
                            )}
                            size="sm"
                            className="shrink-0"
                          />
                          <div className="min-w-0 leading-tight">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)] block">
                              Table Ruler
                            </span>
                            <span className="text-xs font-display font-bold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate block">
                              {recap.gameSpotlight.gameOfTheYear.topWinner.name}{' '}
                              <span className="font-mono font-normal text-[var(--muted)] tabular-nums">
                                ({formatNumber(recap.gameSpotlight.gameOfTheYear.topWinner.wins)}/
                                {formatNumber(recap.gameSpotlight.gameOfTheYear.topWinner.plays)} ·{' '}
                                {formatNumber(recap.gameSpotlight.gameOfTheYear.topWinner.winRate)}%)
                              </span>
                            </span>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--muted)] group-hover:text-[var(--accent)] shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Breakout New Game (hidden completely when null) */}
                {recap.gameSpotlight.breakoutNewGame && (
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] border border-[var(--line)] flex items-center gap-4">
                    <GameCoverImage
                      game={{
                        name: recap.gameSpotlight.breakoutNewGame.name,
                        image: recap.gameSpotlight.breakoutNewGame.image,
                        thumbnail: recap.gameSpotlight.breakoutNewGame.thumbnail,
                      }}
                      fit="contain"
                      backdropBlur
                      className="w-16 sm:w-20 aspect-[3/4] rounded-xl border border-[var(--line)] shrink-0 bg-black/5 dark:bg-black/30"
                      imgClassName="p-1 rounded-lg"
                      fallbackIconSize="w-6 h-6"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--good)]">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Breakout New Game</span>
                      </span>
                      <h3 className="font-display font-bold text-base sm:text-lg text-[var(--ink)] truncate">
                        {recap.gameSpotlight.breakoutNewGame.name}
                      </h3>
                      <p className="text-xs text-[var(--muted)] font-mono tabular-nums">
                        <strong className="text-[var(--ink)]">
                          {formatNumber(recap.gameSpotlight.breakoutNewGame.plays)}{' '}
                          {recap.gameSpotlight.breakoutNewGame.plays === 1 ? 'play' : 'plays'}
                        </strong>
                        {recap.gameSpotlight.breakoutNewGame.minutes > 0
                          ? ` · ${formatRecapDuration(recap.gameSpotlight.breakoutNewGame.minutes).primary}`
                          : ''}
                        {recap.gameSpotlight.breakoutNewGame.firstPlayedDate
                          ? ` · Debuted ${formatRecapDate(
                              recap.gameSpotlight.breakoutNewGame.firstPlayedDate
                            )}`
                          : ''}
                      </p>
                    </div>
                  </div>
                )}

                {/* Top 5 Games with Ratio Bars */}
                {recap.gameSpotlight.topGames.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)]">
                      Top {formatNumber(recap.gameSpotlight.topGames.length)} Games of the Year
                    </h3>
                    <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)]">
                      {recap.gameSpotlight.topGames.map((g, idx) => {
                        const barWidth = Math.max(
                          6,
                          Math.round((g.plays / maxTopGamePlays) * 100)
                        );
                        return (
                          <div key={g.gameId} className="py-3 flex items-center gap-3">
                            <span
                              className={cn(
                                'w-6 font-mono font-black text-xs text-center tabular-nums shrink-0',
                                idx === 0 ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                              )}
                            >
                              #{idx + 1}
                            </span>

                            <GameCoverImage
                              game={{ name: g.name, image: g.image, thumbnail: g.thumbnail }}
                              fit="contain"
                              backdropBlur
                              className="w-10 h-10 rounded-lg border border-[var(--line)] shrink-0 bg-black/5 dark:bg-black/30"
                              imgClassName="p-0.5"
                              fallbackIconSize="w-4 h-4"
                            />

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-display font-bold text-xs sm:text-sm text-[var(--ink)] truncate">
                                  {g.name}
                                </span>
                                <span className="font-mono text-xs text-[var(--muted)] tabular-nums whitespace-nowrap shrink-0">
                                  <strong className="text-[var(--ink)]">
                                    {formatNumber(g.plays)}
                                  </strong>{' '}
                                  {g.plays === 1 ? 'play' : 'plays'} · {formatNumber(g.sharePercent)}%
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[var(--card-2)] overflow-hidden">
                                <div
                                  style={{ width: `${barWidth}%` }}
                                  className={cn(
                                    'h-full rounded-full transition-all duration-300',
                                    idx === 0 ? 'bg-[var(--accent)]' : 'bg-[var(--ink)]/35'
                                  )}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Co-op Front (hidden completely when null) */}
                {recap.gameSpotlight.coopFront && (
                  <div className="rounded-2xl p-4 sm:p-5 bg-[var(--good-soft)] border border-[var(--good)]/25 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Handshake className="w-4 h-4 text-[var(--good)] shrink-0" />
                        <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)]">
                          Co-op Front
                        </h3>
                      </div>
                      <span className="font-mono font-extrabold text-sm text-[var(--good)] tabular-nums">
                        {formatNumber(recap.gameSpotlight.coopFront.winRate)}% team win rate
                      </span>
                    </div>

                    {/* Co-op team win/loss bar */}
                    <div className="space-y-1.5">
                      <div className="h-2.5 rounded-full bg-[var(--bad)]/25 overflow-hidden flex">
                        <div
                          style={{ width: `${recap.gameSpotlight.coopFront.winRate}%` }}
                          className="h-full bg-[var(--good)] transition-all duration-300"
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono text-[var(--muted)] tabular-nums">
                        <span>
                          Wins:{' '}
                          <strong className="text-[var(--good)]">
                            {formatNumber(recap.gameSpotlight.coopFront.teamWins)}
                          </strong>
                        </span>
                        <span>
                          Total:{' '}
                          <strong className="text-[var(--ink)]">
                            {formatNumber(recap.gameSpotlight.coopFront.totalPlays)}{' '}
                            {recap.gameSpotlight.coopFront.totalPlays === 1 ? 'play' : 'plays'}
                          </strong>
                        </span>
                        <span>
                          Losses:{' '}
                          <strong className="text-[var(--bad)]">
                            {formatNumber(recap.gameSpotlight.coopFront.teamLosses)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {recap.gameSpotlight.coopFront.topCoopGame && (
                      <div className="flex items-center gap-3 pt-3 border-t border-[var(--good)]/20">
                        <GameCoverImage
                          game={{
                            name: recap.gameSpotlight.coopFront.topCoopGame.name,
                            image: recap.gameSpotlight.coopFront.topCoopGame.image,
                            thumbnail: recap.gameSpotlight.coopFront.topCoopGame.thumbnail,
                          }}
                          fit="contain"
                          backdropBlur
                          className="w-12 h-12 rounded-xl border border-[var(--good)]/30 shrink-0 bg-black/5 dark:bg-black/30"
                          imgClassName="p-1"
                          fallbackIconSize="w-5 h-5"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--good)] block">
                            Top Co-op Campaign
                          </span>
                          <p className="font-display font-bold text-sm text-[var(--ink)] truncate">
                            {recap.gameSpotlight.coopFront.topCoopGame.name}
                          </p>
                          <p className="text-xs font-mono text-[var(--muted)] tabular-nums">
                            {formatNumber(recap.gameSpotlight.coopFront.topCoopGame.teamWins)}/
                            {formatNumber(recap.gameSpotlight.coopFront.topCoopGame.plays)} wins (
                            {formatNumber(recap.gameSpotlight.coopFront.topCoopGame.winRate)}%)
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* 5. RIVALRY OF THE YEAR (hidden completely when null) */}
              {recap.rivalryOfTheYear && (() => {
                const riv = recap.rivalryOfTheYear;
                const totalDecided = Math.max(1, riv.winsA + riv.winsB + riv.ties);
                const pctA = Math.round(((riv.winsA + 0.5 * riv.ties) / totalDecided) * 100);
                const pctB = 100 - pctA;

                return (
                  <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                    <SectionHeading
                      chapter="04 · RIVALRY OF THE YEAR"
                      title="Closest Head-to-Head Matchup"
                      subtitle={`${formatNumber(
                        riv.totalMeetings
                      )} competitive meetings · ${formatNumber(
                        riv.closenessScore
                      )}% closeness`}
                    />

                    {/* Symmetrical VS Showcase */}
                    <div className="rounded-2xl p-4 sm:p-6 bg-[var(--card-2)] border border-[var(--line)] space-y-5">
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                        {/* Player A */}
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(riv.playerA.playerId, true)}
                          className="flex flex-col items-center text-center gap-2 min-w-0 cursor-pointer group"
                        >
                          <PlayerAvatar
                            name={riv.playerA.name}
                            avatar={riv.playerA.avatar}
                            color={playerColorMap.get(riv.playerA.playerId)}
                            size="lg"
                            className="ring-2 ring-[var(--accent)]/40 group-hover:scale-105 transition-transform"
                          />
                          <span className="font-display font-bold text-sm sm:text-base text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate max-w-full">
                            {riv.playerA.name}
                          </span>
                        </button>

                        {/* Big Scoreline */}
                        <div className="text-center px-1 sm:px-3 tabular-nums">
                          <div className="font-mono font-black text-3xl sm:text-4xl text-[var(--ink)] tracking-tight leading-none whitespace-nowrap">
                            <span className="text-[var(--accent)]">
                              {formatNumber(riv.winsA)}
                            </span>
                            <span className="text-[var(--muted)] mx-1.5 sm:mx-2 font-normal">
                              –
                            </span>
                            <span>{formatNumber(riv.winsB)}</span>
                          </div>
                          {riv.ties > 0 && (
                            <p className="text-[11px] font-mono text-[var(--muted)] mt-1.5">
                              {formatNumber(riv.ties)} {riv.ties === 1 ? 'tie' : 'ties'}
                            </p>
                          )}
                        </div>

                        {/* Player B */}
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(riv.playerB.playerId, true)}
                          className="flex flex-col items-center text-center gap-2 min-w-0 cursor-pointer group"
                        >
                          <PlayerAvatar
                            name={riv.playerB.name}
                            avatar={riv.playerB.avatar}
                            color={playerColorMap.get(riv.playerB.playerId)}
                            size="lg"
                            className="ring-2 ring-[var(--line-2)] group-hover:scale-105 transition-transform"
                          />
                          <span className="font-display font-bold text-sm sm:text-base text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate max-w-full">
                            {riv.playerB.name}
                          </span>
                        </button>
                      </div>

                      {/* Balance Bar */}
                      <div className="space-y-1.5">
                        <div className="h-2.5 rounded-full overflow-hidden bg-[var(--card-3)] flex">
                          <div
                            style={{ width: `${pctA}%` }}
                            className="h-full bg-[var(--accent)] transition-all duration-300"
                          />
                          <div
                            style={{ width: `${pctB}%` }}
                            className="h-full bg-[var(--ink)]/45 transition-all duration-300"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--muted)] tabular-nums">
                          <span>{formatNumber(pctA)}%</span>
                          <span>{formatNumber(riv.totalMeetings)} head-to-head plays</span>
                          <span>{formatNumber(pctB)}%</span>
                        </div>
                      </div>

                      <div className="pt-1 flex justify-center">
                        <button
                          type="button"
                          onClick={() => onOpenH2H(riv.h2hParam)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--ink)] hover:opacity-90 text-[var(--bg)] text-xs sm:text-sm font-display font-bold transition-all cursor-pointer active:scale-95"
                        >
                          <Swords className="w-4 h-4 shrink-0" />
                          <span>Compare H2H</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </section>
                );
              })()}
            </div>
          )}

          {/* =====================================================================
              TAB 2: PLAYER PASSPORT
             ===================================================================== */}
          {activeTab === 'player' && effectivePlayer && (
            <div role="tabpanel" aria-label="Player Passport Recap" className="space-y-6 sm:space-y-8">
              {/* 1. HORIZONTAL AVATAR STRIP */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span className="font-mono font-bold uppercase tracking-wider text-[11px]">
                    Select Member ({formatNumber(recap.players.length)})
                  </span>
                  <span className="text-[11px]">Swipe to switch</span>
                </div>

                <div
                  role="group"
                  aria-label="Players active this year"
                  className="flex items-center gap-2 overflow-x-auto pb-2 snap-x [scrollbar-width:thin]"
                >
                  {recap.players.map((p) => {
                    const isSelected = p.playerId === effectivePlayer.playerId;
                    return (
                      <button
                        key={p.playerId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectPlayer(p.playerId, false)}
                        className={cn(
                          'inline-flex items-center gap-2.5 min-h-[48px] px-3 py-2 rounded-2xl border transition-all shrink-0 snap-start cursor-pointer active:scale-95',
                          isSelected
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] shadow-xs'
                            : 'bg-[var(--card)] hover:bg-[var(--card-2)] text-[var(--ink)] border-[var(--line)]'
                        )}
                      >
                        <PlayerAvatar
                          name={p.name}
                          avatar={p.avatar}
                          color={p.color || playerColorMap.get(p.playerId)}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="text-left leading-tight">
                          <span className="font-display font-bold text-xs sm:text-sm block whitespace-nowrap">
                            {p.name}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-[10px] tabular-nums block whitespace-nowrap',
                              isSelected ? 'opacity-80' : 'text-[var(--muted)]'
                            )}
                          >
                            {formatNumber(p.totalPlays)} {p.totalPlays === 1 ? 'play' : 'plays'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. PLAYER PASSPORT CARD */}
              <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
                {/* Portrait Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--line)]">
                  <div className="flex items-center gap-4 min-w-0">
                    <PlayerAvatar
                      name={effectivePlayer.name}
                      avatar={effectivePlayer.avatar}
                      color={effectivePlayer.color || playerColorMap.get(effectivePlayer.playerId)}
                      size="xl"
                      className="shrink-0 shadow-sm"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
                        {recap.meta.year} PASSPORT
                      </p>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--ink)] leading-tight truncate">
                          {effectivePlayer.name}
                        </h1>
                        {effectivePlayer.nickname && (
                          <span className="text-xs sm:text-sm font-medium italic text-[var(--muted)]">
                            “{effectivePlayer.nickname}”
                          </span>
                        )}
                      </div>

                      {/* Rank badges (hidden whenever null) */}
                      {(effectivePlayer.tableRatingRank !== null ||
                        effectivePlayer.winRateRank !== null) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono font-bold pt-0.5 tabular-nums">
                          {effectivePlayer.tableRatingRank !== null && (
                            <span className="text-[var(--accent)]">
                              #{formatNumber(effectivePlayer.tableRatingRank)} Table Rating
                            </span>
                          )}
                          {effectivePlayer.tableRatingRank !== null &&
                            effectivePlayer.winRateRank !== null && (
                              <span className="text-[var(--muted)]" aria-hidden="true">
                                ·
                              </span>
                            )}
                          {effectivePlayer.winRateRank !== null && (
                            <span className="text-[var(--good)]">
                              #{formatNumber(effectivePlayer.winRateRank)} Win Rate
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Plays & Attendance summary */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 px-4 py-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] tabular-nums shrink-0">
                    <div className="sm:text-right">
                      <span className="text-[11px] text-[var(--muted)] block">Total Plays</span>
                      <strong className="font-display font-black text-xl text-[var(--ink)]">
                        {formatNumber(effectivePlayer.totalPlays)}{' '}
                        {effectivePlayer.totalPlays === 1 ? 'play' : 'plays'}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-[var(--muted)] block">Attendance</span>
                      <strong className="font-mono font-bold text-sm text-[var(--accent)]">
                        {formatNumber(effectivePlayer.attendanceRate)}%{' '}
                        <span className="text-[11px] font-normal text-[var(--muted)]">
                          ({formatNumber(effectivePlayer.playDaysAttended)}/
                          {formatNumber(recap.hero.distinctPlayDays)} days)
                        </span>
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 4 Core Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--muted)] block">
                      Win Rate
                    </span>
                    <p className="font-display font-black text-2xl text-[var(--good)] leading-tight">
                      {formatNumber(effectivePlayer.winRate)}%
                    </p>
                    <span className="text-[11px] font-mono text-[var(--muted)] block">
                      {formatNumber(effectivePlayer.wins)}/
                      {formatNumber(effectivePlayer.competitivePlays)} competitive
                    </span>
                  </div>

                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--muted)] block">
                      Table Rating
                    </span>
                    <p className="font-mono font-black text-2xl text-[var(--accent)] leading-tight">
                      {formatTableRating(effectivePlayer.tableRating)}
                    </p>
                    <span className="text-[11px] text-[var(--muted)] block">
                      {effectivePlayer.isQualified
                        ? 'Qualified for rankings'
                        : `Needs ${formatNumber(
                            recap.meta.qualification.minPlaysRequired
                          )} plays to qualify`}
                    </span>
                  </div>

                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--muted)] block">
                      Longest Streak
                    </span>
                    <p className="font-display font-black text-2xl text-[var(--ink)] leading-tight">
                      {formatNumber(effectivePlayer.longestWinStreak)}
                      <span className="text-sm font-mono font-bold text-[var(--muted)] ml-1">
                        {effectivePlayer.longestWinStreak === 1 ? 'win' : 'wins'}
                      </span>
                    </p>
                    <span className="text-[11px] text-[var(--muted)] block">
                      Consecutive competitive wins
                    </span>
                  </div>

                  <div className="rounded-2xl p-4 bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--muted)] block">
                      Games Played
                    </span>
                    <p className="font-display font-black text-2xl text-[var(--ink)] leading-tight">
                      {formatNumber(effectivePlayer.uniqueGamesPlayed)}
                    </p>
                    <span className="text-[11px] text-[var(--muted)] block">Distinct titles</span>
                  </div>
                </div>

                {/* Secondary Podium & Co-op Strip */}
                <div
                  className={cn(
                    'grid gap-3 pt-4 border-t border-[var(--line)] tabular-nums',
                    effectivePlayer.coopPlays > 0 ? 'grid-cols-3' : 'grid-cols-2'
                  )}
                >
                  <div className="rounded-xl px-3.5 py-2.5 bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--muted)]">Wins</span>
                    <strong className="font-mono font-extrabold text-sm sm:text-base text-[var(--ink)]">
                      {formatNumber(effectivePlayer.wins)}
                    </strong>
                  </div>

                  <div className="rounded-xl px-3.5 py-2.5 bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--muted)]">Runner-Ups</span>
                    <strong className="font-mono font-extrabold text-sm sm:text-base text-[var(--ink)]">
                      {formatNumber(effectivePlayer.runnerUps)}
                    </strong>
                  </div>

                  {effectivePlayer.coopPlays > 0 && (
                    <div className="rounded-xl px-3.5 py-2.5 bg-[var(--good-soft)] border border-[var(--good)]/25 flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--good)] font-semibold">Co-op Wins</span>
                      <strong className="font-mono font-extrabold text-sm sm:text-base text-[var(--good)]">
                        {formatNumber(effectivePlayer.coopWins)}/
                        {formatNumber(effectivePlayer.coopPlays)}
                      </strong>
                    </div>
                  )}
                </div>
              </section>

              {/* 3. GAME IDENTITIES (hidden completely if both null; full width if only 1) */}
              {playerGameIdentities.length > 0 && (
                <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-4">
                  <SectionHeading
                    chapter="GAME IDENTITIES"
                    title="Signature & Toughest Matchups"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {playerGameIdentities.map((item, idx) => {
                      const spanFull = isOddLeadFullWidth(idx, playerGameIdentities.length);
                      return (
                        <div
                          key={item.key}
                          className={cn(
                            'rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] border border-[var(--line)] flex flex-col justify-between gap-4',
                            spanFull && 'sm:col-span-2'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider',
                                item.tone === 'good' ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                              )}
                            >
                              {item.icon}
                              <span>{item.label}</span>
                            </span>
                            <span
                              className={cn(
                                'font-mono font-black text-lg tabular-nums',
                                item.tone === 'good' ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                              )}
                            >
                              {formatNumber(item.highlight.winRate)}%
                            </span>
                          </div>

                          <div className="flex items-center gap-3.5">
                            <GameCoverImage
                              game={{
                                name: item.highlight.name,
                                image: item.highlight.image,
                                thumbnail: item.highlight.thumbnail,
                              }}
                              fit="contain"
                              backdropBlur
                              className="w-16 h-20 rounded-xl border border-[var(--line)] shrink-0 bg-black/5 dark:bg-black/30"
                              imgClassName="p-1"
                              fallbackIconSize="w-6 h-6"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <h3 className="font-display font-bold text-base text-[var(--ink)] leading-snug line-clamp-2">
                                {item.highlight.name}
                              </h3>
                              <p className="text-xs font-mono text-[var(--muted)] tabular-nums">
                                Won{' '}
                                <strong className="text-[var(--ink)]">
                                  {formatNumber(item.highlight.wins)}
                                </strong>
                                /{formatNumber(item.highlight.plays)} competitive
                              </p>
                            </div>
                          </div>

                          <p className="text-[11px] text-[var(--muted)] pt-2.5 border-t border-[var(--line)]">
                            {item.caption}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. PERSONAL RIVALRIES (hidden completely if both null; full width if only 1) */}
              {playerOpponentIdentities.length > 0 && (
                <section className="rounded-3xl p-5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-4">
                  <SectionHeading
                    chapter="PERSONAL RIVALRIES"
                    title="Memorable Head-to-Head Matchups"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {playerOpponentIdentities.map((item, idx) => {
                      const spanFull = isOddLeadFullWidth(idx, playerOpponentIdentities.length);
                      const canJumpToOpponent = recap.players.some(
                        (p) => p.playerId === item.opponent.playerId
                      );

                      const cardInner = (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider',
                                item.tone === 'good' ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                              )}
                            >
                              {item.icon}
                              <span>{item.label}</span>
                            </span>
                            <span
                              className={cn(
                                'font-mono font-black text-lg tabular-nums',
                                item.tone === 'good' ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                              )}
                            >
                              {formatNumber(item.opponent.winRate)}%
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <PlayerAvatar
                                name={item.opponent.name}
                                avatar={item.opponent.avatar}
                                color={playerColorMap.get(item.opponent.playerId)}
                                size="md"
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <h3 className="font-display font-bold text-base text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate">
                                  {item.opponent.name}
                                </h3>
                                <p className="text-xs font-mono text-[var(--muted)] tabular-nums">
                                  {formatNumber(item.opponent.wins)}W –{' '}
                                  {formatNumber(item.opponent.losses)}L
                                  {item.opponent.ties > 0
                                    ? ` – ${formatNumber(item.opponent.ties)}T`
                                    : ''}{' '}
                                  · {formatNumber(item.opponent.totalMeetings)}{' '}
                                  {item.opponent.totalMeetings === 1 ? 'meeting' : 'meetings'}
                                </p>
                              </div>
                            </div>
                            {canJumpToOpponent && (
                              <ChevronRight className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--accent)] shrink-0" />
                            )}
                          </div>

                          <p className="text-[11px] text-[var(--muted)] pt-2.5 border-t border-[var(--line)]">
                            {item.caption}
                          </p>
                        </>
                      );

                      return canJumpToOpponent ? (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSelectPlayer(item.opponent.playerId, true)}
                          className={cn(
                            'text-left rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] hover:bg-[var(--card-3)]/70 border border-[var(--line)] hover:border-[var(--accent)]/45 transition-all flex flex-col justify-between gap-4 cursor-pointer group active:scale-[0.99]',
                            spanFull && 'sm:col-span-2'
                          )}
                        >
                          {cardInner}
                        </button>
                      ) : (
                        <div
                          key={item.key}
                          className={cn(
                            'rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] border border-[var(--line)] flex flex-col justify-between gap-4',
                            spanFull && 'sm:col-span-2'
                          )}
                        >
                          {cardInner}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 5. PLAYER SHARE CTA FOOTER */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyLink('player', effectivePlayer.playerId)}
                  className={cn(
                    'w-full min-h-[48px] px-5 py-3 rounded-2xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] border shadow-xs',
                    copiedTarget === 'player'
                      ? 'bg-[var(--good-soft)] border-[var(--good)]/40 text-[var(--good)]'
                      : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] border-transparent text-[var(--accent-ink)]'
                  )}
                >
                  {copiedTarget === 'player' ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Dices className="w-4 h-4 shrink-0" />
                      <span>
                        Copy {effectivePlayer.name}&apos;s {recap.meta.year} Recap Link
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default YearRecapView;
