import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Dices,
  Gamepad2,
  Clock,
  Play,
  Crown,
  ArrowRight,
  Calendar,
  Sparkles,
  Flame,
  Users,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { StatCard } from '../components/dashboard/StatCard';
import { MiniBarChart } from '../components/dashboard/MiniBarChart';
import { DraftSessionCard } from '../components/session/DraftSessionCard';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useGameStore } from '../store/useGameStore';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import {
  formatDate,
  formatDuration,
  formatNumber,
  formatCount,
  getCollectionTotalValue,
  getTotalPlayDurationMinutes,
  getTotalPlayHours,
  isDraftMatchingCompletedSession,
  calculatePlayerStreaks,
  filterSessionsByRecordScope,
  pluralize,
  isCoopSession,
  isWinOnlySession,
  getSessionWinners,
  formatWinnerBadgeText,
} from '../lib/utils';
import { DRAFT_STORAGE_KEY, parseSessionDraft, removeDraftIfUnchanged } from '../lib/draftSafety';
import { calculateTableAdjustedRatings, formatTableRating } from '../lib/playerMetrics';
import { buildStatsPlayersUrl } from '../lib/statsNavigation';
import { getAvailableRecapYears } from '../lib/yearRecap';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { SessionDraft } from '../types';

const WhatToPlayModal = React.lazy(() =>
  import('../components/game/WhatToPlayModal').then((m) => ({ default: m.WhatToPlayModal }))
);

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const games = useGameStore((s) => s.games);
  const sessions = useSessionStore((s) => s.sessions);
  const players = usePlayerStore((s) => s.players);

  const gamesById = useMemo(() => {
    const map = new Map<string, typeof games[0]>();
    for (const g of games) {
      if (g.id) map.set(g.id, g);
    }
    return map;
  }, [games]);

  const [isWhatToPlayOpen, setIsWhatToPlayOpen] = useState(false);

  const playersById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );
  const playersMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Active Draft Session detection (synced with draftSafety & ResumeSessionBanner)
  const [activeDraft, setActiveDraft] = useState<SessionDraft | null>(null);

  useEffect(() => {
    const syncDraft = () => {
      try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        const parsed = parseSessionDraft(raw, Date.now());
        if (parsed) {
          if (isDraftMatchingCompletedSession(parsed, sessions)) {
            removeDraftIfUnchanged(localStorage, raw);
            window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));
            setActiveDraft(null);
            return;
          }
          setActiveDraft(parsed);
          return;
        }
        setActiveDraft(null);
      } catch {
        setActiveDraft(null);
      }
    };

    syncDraft();
    window.addEventListener('storage', syncDraft);
    window.addEventListener('boardgame_draft_updated', syncDraft);
    return () => {
      window.removeEventListener('storage', syncDraft);
      window.removeEventListener('boardgame_draft_updated', syncDraft);
    };
  }, [sessions]);

  const handleDiscardDraft = () => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      removeDraftIfUnchanged(localStorage, raw);
      window.dispatchEvent(new CustomEvent('boardgame_draft_updated'));
    } catch {}
    setActiveDraft(null);
  };

  // Greeting based on time of day
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning, Heo';
    if (hour < 18) return 'Good afternoon, Heo';
    return 'Good evening, Heo';
  }, []);

  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());
  }, []);

  // Primary user streak defaults to competitive sessions; team outcomes stay separate.
  const competitiveSessions = useMemo(
    () => filterSessionsByRecordScope(sessions, 'competitive', gamesById),
    [sessions, gamesById]
  );
  const heoStreak = useMemo(() => {
    const heo = players.find((p) => p.name.toLowerCase() === 'heo') || players[0];
    if (!heo) return null;
    return calculatePlayerStreaks(heo.id, competitiveSessions, 'all', gamesById);
  }, [players, competitiveSessions, gamesById]);

  // High-performance memoized calculations across all games and sessions
  const {
    ownedGamesCount,
    totalSessionsCount,
    totalMinutesPlayed,
    totalHoursPlayed,
    totalCollectionValue,
    recentSessions,
    topPlayedGames,
    statusCounts,
  } = useMemo(() => {
    let ownCount = 0;
    const statusMap: Record<string, number> = {
      own: 0,
      rented: 0,
      lent_out: 0,
      borrowed: 0,
      sold: 0,
      wishlist: 0,
      previously_owned: 0,
    };
    for (const g of games) {
      if (statusMap[g.status] !== undefined) statusMap[g.status]++;
      if (g.status === 'own' || g.status === 'lent_out') ownCount++;
    }

    const totalMinutes = getTotalPlayDurationMinutes(sessions);
    const playMap = new Map<string, { id: string; label: string; value: number }>();
    for (const s of sessions) {
      const storeGame = gamesById.get(s.gameId);
      const existing = playMap.get(s.gameId) || {
        id: s.gameId,
        label: storeGame?.name || s.gameName,
        value: 0,
      };
      existing.value += 1;
      playMap.set(s.gameId, existing);
    }

    const recent = [...sessions]
      .sort((a, b) => (b.datePlayed || '').localeCompare(a.datePlayed || ''))
      .slice(0, 5);

    const top = Array.from(playMap.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((item) => ({
        ...item,
        href: `/collection/${item.id}`,
      }));

    return {
      ownedGamesCount: ownCount,
      totalSessionsCount: sessions.length,
      totalMinutesPlayed: totalMinutes,
      totalHoursPlayed: getTotalPlayHours(sessions),
      totalCollectionValue: getCollectionTotalValue(games),
      recentSessions: recent,
      topPlayedGames: top,
      statusCounts: statusMap,
    };
  }, [games, sessions]);

  const lastSession = recentSessions[0];

  // Compact top-3 Table Rating leaders (prefer recent 20 competitive plays, fall back to all-time)
  const topFormSnapshot = useMemo(() => {
    const recent = calculateTableAdjustedRatings(sessions, {
      window: 'recent20',
      gamesById,
      playersById: playersMap,
    });
    const recentQualified = recent.entries.filter((e) => e.isQualified);
    if (recentQualified.length > 0) {
      return {
        label: 'Last 20 competitive plays',
        entries: recentQualified.slice(0, 3),
      };
    }

    const allTime = calculateTableAdjustedRatings(sessions, {
      window: 'all',
      gamesById,
      playersById: playersMap,
    });
    const allQualified = allTime.entries.filter((e) => e.isQualified);
    return {
      label: 'All-time Table Rating',
      entries: allQualified.slice(0, 3),
    };
  }, [sessions, gamesById, playersMap]);

  const latestRecapYear = useMemo(
    () => getAvailableRecapYears(sessions)[0],
    [sessions]
  );

  return (
    <PageTransition>
      <div className="space-y-8">
        {/* Editorial Greeting Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[var(--line)] pb-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              {todayFormatted}
            </p>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)] tracking-tight">
              {greeting}
            </h1>
          </div>
          <div className="text-xs sm:text-sm text-[var(--muted)] font-medium">
            <span className="font-bold text-[var(--ink)]">{formatNumber(ownedGamesCount)}</span>{' '}
            {ownedGamesCount === 1 ? 'game' : 'games'} in collection ·{' '}
            <span className="font-bold text-[var(--ink)]">{formatNumber(totalSessionsCount)}</span>{' '}
            {totalSessionsCount === 1 ? 'play' : 'plays'} logged
          </div>
        </section>

        {/* Active Draft Session In Progress Notification */}
        {activeDraft && (
          <section>
            <DraftSessionCard draft={activeDraft} onDiscard={handleDiscardDraft} />
          </section>
        )}

        {/* Bento Grid Upper Row: Left Peach Hero Tile + Right 2x2 Pastel KPI Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Hero Card (Peach / Terracotta Editorial Accent) */}
          <div className="lg:col-span-7 rounded-3xl p-6 sm:p-8 bg-[#FADAD0] text-[#231F1D] dark:bg-[#2A201D] dark:text-[#F4EFE6] border border-[var(--line)] shadow-xs flex flex-col justify-between relative overflow-hidden group">
            {/* Soft decorative background shape */}
            <div
              className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/30 dark:bg-white/5 pointer-events-none transition-transform duration-500 group-hover:scale-110"
              aria-hidden="true"
            />

            <div className="relative z-10 space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/10 dark:bg-white/10 text-xs font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-[#E5734F]" />
                Tabletop Collection
              </div>
              <h2 className="font-display font-black text-2xl sm:text-3xl lg:text-4xl leading-tight tracking-tight">
                Ready for game night?
              </h2>
              <p className="text-xs sm:text-sm opacity-80 leading-relaxed font-medium">
                {lastSession ? (
                  <>
                    Last game on the table was{' '}
                    <strong className="font-bold text-[var(--accent)]">{gamesById.get(lastSession.gameId)?.name || lastSession.gameName}</strong> ({formatDate(lastSession.datePlayed)}). Start a new play or roll for what to play next.
                  </>
                ) : (
                  'Explore your collection, pick what to play tonight, or log your scores in seconds.'
                )}
              </p>
            </div>

            {/* Pill Action Buttons */}
            <div className="relative z-10 mt-6 pt-4 flex items-center gap-3 flex-wrap">
              <Link to="/sessions/new">
                <button
                  type="button"
                  className="px-6 py-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-sm inline-flex items-center gap-2 shadow-md shadow-[var(--accent)]/25 active:scale-95 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>New Session</span>
                </button>
              </Link>

              <button
                type="button"
                onClick={() => setIsWhatToPlayOpen(true)}
                className="px-5 py-3 rounded-full bg-white/90 hover:bg-white text-[#231F1D] dark:bg-white/10 dark:hover:bg-white/20 dark:text-[#F4EFE6] border border-black/10 dark:border-white/15 font-bold text-sm inline-flex items-center gap-2 active:scale-95 transition-all cursor-pointer shadow-xs"
              >
                <Dices className="w-4 h-4 text-[var(--accent)]" />
                <span>What to Play</span>
              </button>
            </div>
          </div>

          {/* Right 2x2 Grid of 4 Pastel KPI Cards */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            <StatCard
              label="Games Owned"
              value={ownedGamesCount}
              icon={<Dices className="w-5 h-5" />}
              subtitle={`${formatNumber(games.length)} total in collection`}
              href="/collection?status=own"
              tileIndex={1}
            />
            <StatCard
              label="Sessions Played"
              value={totalSessionsCount}
              icon={<Gamepad2 className="w-5 h-5" />}
              subtitle="All-time plays"
              href="/sessions"
              tileIndex={2}
            />
            <StatCard
              label="Hours Played"
              value={totalHoursPlayed}
              suffix="h"
              icon={<Clock className="w-5 h-5" />}
              subtitle={`${formatNumber(totalMinutesPlayed)}m at the table`}
              href="/stats"
              tileIndex={3}
            />
            {heoStreak && heoStreak.currentStreak && heoStreak.currentStreak.count > 0 ? (
              <StatCard
                label="Current Streak"
                value={heoStreak.currentStreak.count}
                suffix={heoStreak.currentStreak.type === 'win' ? ' Win' : ' Loss'}
                icon={<Flame className="w-5 h-5" />}
                subtitle={heoStreak.currentStreak.type === 'win' ? 'Consecutive competitive wins' : 'Current competitive streak'}
                href="/players"
                tileIndex={4}
              />
            ) : (
              <StatCard
                label="Active Rivals"
                value={players.length}
                icon={<Users className="w-5 h-5" />}
                subtitle={`${pluralize(players.length, 'player')} logged`}
                href="/players"
                tileIndex={4}
              />
            )}
          </div>
        </section>

        {/* Editorial Year-in-Review Banner (visible only when year data exists) */}
        {latestRecapYear !== undefined && (
          <section>
            <Link
              to={`/recap/${latestRecapYear}`}
              className="group rounded-3xl p-5 sm:p-6 bg-[var(--card)] hover:bg-[var(--card-2)]/70 border border-[var(--line)] hover:border-[var(--accent)]/45 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all"
            >
              <div className="space-y-1 min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Year in Review · {latestRecapYear}</span>
                </p>
                <h2
                  className="font-black text-xl sm:text-2xl text-[var(--ink)] tracking-tight leading-snug group-hover:text-[var(--accent)] transition-colors"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  {latestRecapYear} IN REVIEW — Tổng kết năm bàn chơi
                </h2>
                <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  Nhịp điệu 12 tháng, Bảng vàng giải thưởng, Game Quốc Dân và Hộ chiếu từng thành viên.
                </p>
              </div>
              <span className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-xs sm:text-sm font-display font-bold whitespace-nowrap shrink-0 group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-ink)] transition-colors">
                <span>Xem Tổng kết {latestRecapYear}</span>
                <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          </section>
        )}

        {/* Lower Row: Recent Sessions + Top Played Games */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Recent Sessions List */}
          <div className="lg:col-span-7 rounded-3xl p-6 bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                  Recent Sessions
                </h2>
                <p className="text-xs text-[var(--muted)] font-medium">
                  Your last 5 tabletop game nights
                </p>
              </div>
              <Link
                to="/sessions"
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)] hover:underline transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-2.5">
              {recentSessions.length > 0 ? (
                recentSessions.map((session, index) => {
                  const game = gamesById.get(session.gameId);
                  const displayGameName = game?.name || session.gameName;
                  const displayGameCover = game
                    ? { ...game, name: displayGameName, thumbnail: game.thumbnail || session.gameThumbnail }
                    : { name: session.gameName, thumbnail: session.gameThumbnail };
                  const isCoop = isCoopSession(session, game);
                  const isWinOnly = isWinOnlySession(session, game);
                  const winners = getSessionWinners(session, game);
                  const resolvedWinners = winners.map((w) => ({
                    ...w,
                    playerName: playersById[w.playerId]?.name || w.playerName,
                  }));
                  const winnerBadge = formatWinnerBadgeText(resolvedWinners);
                  const scoreSuffix =
                    !isWinOnly &&
                    winners.length > 0 &&
                    typeof winners[0].score === 'number' &&
                    winners.every((w) => w.score === winners[0].score)
                      ? ` · ${formatNumber(winners[0].score)}p`
                      : '';
                  const canQuickRematch = index === 0 && Boolean(game);

                  return (
                    <div
                      key={session.id}
                      className="flex items-center gap-2 rounded-2xl bg-[var(--card-2)] hover:bg-[var(--line)]/40 transition-colors group pr-2"
                    >
                      <Link
                        to={`/sessions/${session.id}`}
                        className="flex-1 min-w-0 flex items-center justify-between gap-3 p-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <GameCoverImage
                            game={displayGameCover}
                            className="w-12 h-12 rounded-xl shrink-0 border border-[var(--line)] shadow-xs"
                            imgClassName="group-hover:scale-105 transition-transform duration-200"
                            fallbackIconSize="text-lg"
                          />

                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-sm text-[var(--ink)] truncate group-hover:text-[var(--accent)] transition-colors">
                              {displayGameName}
                            </h3>
                            <p className="text-xs text-[var(--muted)] inline-flex items-center gap-1 tabular-nums font-medium mt-0.5">
                              <Calendar className="w-3 h-3 text-[var(--accent)]" />
                              {formatDate(session.datePlayed)}
                              {session.durationMinutes ? ` · ${formatDuration(session.durationMinutes)}` : ''}
                            </p>
                          </div>
                        </div>

                        {isCoop && (session.coopOutcome === 'won' || winners.length > 0) ? (
                          <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--good-soft)] text-[var(--good)] text-xs font-bold">
                            <span>🤝</span>
                            <span>Team Win</span>
                          </div>
                        ) : isCoop ? (
                          <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-xs font-bold">
                            <span>💀</span>
                            <span>Team Defeat</span>
                          </div>
                        ) : winners.length > 0 ? (
                          <div
                            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5734F]/15 text-[#E5734F] text-xs font-bold max-w-[130px] sm:max-w-[180px]"
                            title={winnerBadge.fullTitle}
                          >
                            <Crown className="w-3.5 h-3.5 fill-[#E5734F] text-[#E5734F] shrink-0" />
                            <span className="truncate">{winnerBadge.label}</span>
                            {scoreSuffix && (
                              <span className="font-mono tabular-nums shrink-0 ml-0.5">
                                {scoreSuffix}
                              </span>
                            )}
                          </div>
                        ) : null}
                      </Link>

                      {canQuickRematch && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate('/sessions/new', {
                              state: { rematchSession: session },
                            })
                          }
                          title={`Rematch ${displayGameName} directly at Step 5`}
                          aria-label={`Rematch ${displayGameName}`}
                          className="shrink-0 inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--accent)]/35 hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] text-[var(--accent)] text-xs font-bold transition-colors cursor-pointer active:scale-95"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Rematch</span>
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-[var(--muted)] font-medium">
                  No plays logged yet. Start your first session!
                </div>
              )}
            </div>
          </div>

          {/* Most Played Games Chart & Shelf Summary */}
          <div className="lg:col-span-5 rounded-3xl p-6 bg-[var(--card)] border border-[var(--line)] shadow-xs flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                  Most Played Games
                </h2>
                <p className="text-xs text-[var(--muted)] font-medium">
                  Top board games hitting the table
                </p>
              </div>
              <Link
                to="/stats"
                className="text-xs font-bold text-[var(--accent)] hover:underline transition-colors"
              >
                Analytics →
              </Link>
            </div>

            <MiniBarChart items={topPlayedGames} unit="plays" />

            {/* Shelf Status Quick Chips */}
            <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2 text-xs flex-wrap">
              <Link
                to="/collection?status=own"
                className="px-3 py-1.5 rounded-full bg-[var(--card-2)] hover:bg-[var(--line)]/50 text-[var(--ink)] font-semibold transition-colors flex items-center gap-1.5"
              >
                <span>Owned</span>
                <span className="font-mono font-bold text-[var(--accent)]">{formatNumber(statusCounts.own)}</span>
              </Link>
              <Link
                to="/collection?status=borrowed"
                className="px-3 py-1.5 rounded-full bg-[var(--card-2)] hover:bg-[var(--line)]/50 text-[var(--ink)] font-semibold transition-colors flex items-center gap-1.5"
              >
                <span>Borrowed</span>
                <span className="font-mono font-bold">{formatNumber(statusCounts.borrowed)}</span>
              </Link>
              <Link
                to="/collection?status=wishlist"
                className="px-3 py-1.5 rounded-full bg-[var(--card-2)] hover:bg-[var(--line)]/50 text-[var(--ink)] font-semibold transition-colors flex items-center gap-1.5"
              >
                <span>Wishlist</span>
                <span className="font-mono font-bold">{formatNumber(statusCounts.wishlist)}</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Compact Group Form Snapshot -> Full Leaderboard in Stats */}
        <section className="rounded-3xl p-5 sm:p-6 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-4">
          <div className="space-y-1 pb-3 border-b border-[var(--line)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Trophy className="w-3.5 h-3.5" />
                </div>
                <h2 className="font-display font-bold text-lg text-[var(--ink)] leading-tight truncate">
                  Top Table Form
                </h2>
              </div>

              <Link
                to={buildStatsPlayersUrl()}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)] hover:underline transition-colors shrink-0 whitespace-nowrap"
              >
                <span>Full Leaderboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <p className="text-xs text-[var(--muted)] font-medium">
              {topFormSnapshot.label} · Table-adjusted rating (1.00x avg)
            </p>
          </div>

          {topFormSnapshot.entries.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {topFormSnapshot.entries.map((entry, idx) => {
                const rosterPlayer = playersMap.get(entry.playerId);
                const winRate = entry.plays > 0 ? Math.round((entry.wins / entry.plays) * 100) : 0;
                const avatarPlayer = rosterPlayer ?? {
                  id: entry.playerId,
                  name: entry.playerName,
                  avatar: '🎲',
                  color: '#E5734F',
                  createdAt: '',
                };
                const content = (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          idx === 0
                            ? 'w-6 h-6 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-mono font-black flex items-center justify-center shrink-0'
                            : 'w-6 h-6 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--muted)] text-xs font-mono font-bold flex items-center justify-center shrink-0'
                        }
                      >
                        #{idx + 1}
                      </span>
                      <PlayerAvatar player={avatarPlayer} size="sm" className="shrink-0" />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-[var(--ink)] truncate group-hover:text-[var(--accent)] transition-colors">
                          {entry.playerName}
                        </div>
                        <div className="text-[11px] text-[var(--muted)] tabular-nums">
                          {formatCount(entry.plays, 'play')} · {winRate}% win
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-mono font-black text-base text-[var(--accent)] leading-tight">
                        {formatTableRating(entry.rating)}
                      </div>
                      <div className="text-[10px] text-[var(--muted)] font-mono">
                        avg {entry.avgTableSize.toFixed(1)}p
                      </div>
                    </div>
                  </>
                );

                return rosterPlayer ? (
                  <Link
                    key={entry.playerId}
                    to={`/players/${entry.playerId}`}
                    className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-[var(--card-2)] hover:bg-[var(--line)]/40 border border-[var(--line)] transition-colors group"
                  >
                    {content}
                  </Link>
                ) : (
                  <div
                    key={entry.playerId}
                    className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)]"
                  >
                    {content}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-4 px-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center text-xs text-[var(--muted)]">
              Log at least 3 competitive sessions to unlock Top Table Form rankings.
            </div>
          )}
        </section>

        {/* On-demand What to Play Modal */}
        {isWhatToPlayOpen && (
          <Suspense fallback={null}>
            <WhatToPlayModal
              isOpen={isWhatToPlayOpen}
              onClose={() => setIsWhatToPlayOpen(false)}
            />
          </Suspense>
        )}
      </div>
    </PageTransition>
  );
};

export default HomePage;
