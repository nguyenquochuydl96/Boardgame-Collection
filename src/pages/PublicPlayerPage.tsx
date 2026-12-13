import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  CloudRain,
  Flame,
  Heart,
  Quote,
  Skull,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { StreakDetailModal } from '../components/player/StreakDetailModal';
import { RivalrySpotlightSection } from '../components/player/RivalrySpotlightSection';
import { PlayerAchievementsSection } from '../components/achievements/PlayerAchievementsSection';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { useSpectatorSnapshot } from '../components/public/SpectatorShell';
import { buildPublicSpectatorRoute } from '../lib/publicSnapshot';
import {
  calculateCoopOutcomes,
  calculatePlayerStreaks,
  filterSessionsByRecordScope,
  formatCount,
  formatDate,
  formatNumber,
  getSessionWinners,
  isCompletedResultSession,
  toLocalCalendarDate,
  toLocalYearMonth,
} from '../lib/utils';
import { getAvailableRecapYears } from '../lib/yearRecap';
import {
  GAME_SPOTLIGHT_MIN_PLAYS,
  RIVALRY_MIN_SHARED_PLAYS,
  calculateTableAdjustedRatings,
  formatTableRating,
  getPlayerRivalrySpotlight,
  resolvePlayerGameSpotlights,
} from '../lib/playerMetrics';
import { getCachedAchievementsSnapshot } from '../lib/achievementsCache';
import { getPlayStyleInfo } from '../lib/boardgameAvatars';
import { cn } from '../components/ui/cn';

export const PublicPlayerPage: React.FC = () => {
  const { playerId } = useParams<{ playerId: string }>();
  const { slug, payload } = useSpectatorSnapshot();
  const [activeStreakType, setActiveStreakType] = useState<'win' | 'loss' | null>(null);

  const games = payload?.games ?? [];
  const allPlayers = payload?.players ?? [];
  const allSessions = payload?.sessions ?? [];

  const decodedPlayerId = playerId ? decodeURIComponent(playerId) : '';
  const player = useMemo(
    () => allPlayers.find((p) => p.id === decodedPlayerId),
    [allPlayers, decodedPlayerId]
  );

  const gamesById = useMemo(
    () => new Map(games.map((g) => [g.id, g])),
    [games]
  );
  const playersMap = useMemo(
    () => new Map(allPlayers.map((p) => [p.id, p])),
    [allPlayers]
  );

  const playerSessions = useMemo(() => {
    if (!player) return [];
    return allSessions
      .filter(
        (s) =>
          isCompletedResultSession(s) &&
          s.players?.some((p) => p.playerId === player.id)
      )
      .sort((a, b) => (b.datePlayed || '').localeCompare(a.datePlayed || ''));
  }, [allSessions, player]);

  const latestRecapYear = useMemo(
    () => getAvailableRecapYears(allSessions)[0],
    [allSessions]
  );

  const hasPlayedInLatestRecapYear = useMemo(() => {
    if (!player || latestRecapYear === undefined) return false;
    return playerSessions.some((s) => {
      const ym = toLocalYearMonth(s.datePlayed || s.createdAt);
      return ym !== null && Number(ym.year) === latestRecapYear;
    });
  }, [player, latestRecapYear, playerSessions]);

  const memberSinceDate = useMemo(() => {
    if (!player) return undefined;
    let earliestPlayedDate = '';
    for (const s of playerSessions) {
      const localDate = toLocalCalendarDate(s.datePlayed);
      if (localDate && (!earliestPlayedDate || localDate < earliestPlayedDate)) {
        earliestPlayedDate = localDate;
      }
    }
    const createdLocalDate = toLocalCalendarDate(player.createdAt);
    if (earliestPlayedDate && createdLocalDate) {
      return earliestPlayedDate < createdLocalDate ? earliestPlayedDate : createdLocalDate;
    }
    return earliestPlayedDate || createdLocalDate || player.createdAt;
  }, [player, playerSessions]);

  const competitivePlayerSessions = useMemo(
    () => filterSessionsByRecordScope(playerSessions, 'competitive', gamesById),
    [playerSessions, gamesById]
  );
  const coopPlayerSessions = useMemo(() => {
    const compIds = new Set(competitivePlayerSessions.map((c) => c.id));
    return playerSessions.filter((session) => !compIds.has(session.id));
  }, [playerSessions, competitivePlayerSessions]);

  const totalPlays = competitivePlayerSessions.length;
  const totalWins = useMemo(() => {
    if (!player) return 0;
    return competitivePlayerSessions.filter((s) =>
      getSessionWinners(s, gamesById.get(s.gameId)).some((w) => w.playerId === player.id)
    ).length;
  }, [competitivePlayerSessions, player, gamesById]);

  const overallWinRate = totalPlays > 0 ? Math.round((totalWins / totalPlays) * 100) : 0;

  const coopOutcomes = useMemo(
    () => calculateCoopOutcomes(coopPlayerSessions, gamesById),
    [coopPlayerSessions, gamesById]
  );

  const streaks = useMemo(() => {
    if (!player) {
      return {
        longestWinStreak: { count: 0, sessions: [] },
        longestLossStreak: { count: 0, sessions: [] },
        currentStreak: { type: 'none' as const, count: 0, sessions: [] },
      };
    }
    return calculatePlayerStreaks(player.id, competitivePlayerSessions, 'all', gamesById);
  }, [player, competitivePlayerSessions, gamesById]);

  const perGameStats = useMemo(() => {
    if (!player) return [];
    const gameMap = new Map<
      string,
      { gameId: string; gameName: string; thumbnail?: string; plays: number; wins: number }
    >();

    for (const s of competitivePlayerSessions) {
      const g = gamesById.get(s.gameId);
      const existing = gameMap.get(s.gameId) || {
        gameId: s.gameId,
        gameName: g?.name || s.gameName || 'Boardgame',
        thumbnail: g?.thumbnail || g?.image || s.gameThumbnail,
        plays: 0,
        wins: 0,
      };
      existing.plays += 1;
      if (getSessionWinners(s, g).some((w) => w.playerId === player.id)) {
        existing.wins += 1;
      }
      gameMap.set(s.gameId, existing);
    }

    return Array.from(gameMap.values()).map((g) => ({
      ...g,
      winRate: g.plays > 0 ? Math.round((g.wins / g.plays) * 100) : 0,
    }));
  }, [competitivePlayerSessions, player, gamesById]);

  const favoriteGame = useMemo(() => {
    if (!player) return null;
    if (player.favoriteGameId) {
      const stat = perGameStats.find((g) => g.gameId === player.favoriteGameId);
      const storeGame = gamesById.get(player.favoriteGameId);
      if (stat) return { ...stat, isPinned: true };
      if (storeGame) {
        return {
          gameId: storeGame.id,
          gameName: storeGame.name,
          thumbnail: storeGame.thumbnail || storeGame.image,
          plays: 0,
          wins: 0,
          winRate: 0,
          isPinned: true,
        };
      }
    }
    const sorted = [...perGameStats].sort((a, b) => b.plays - a.plays);
    return sorted[0] ? { ...sorted[0], isPinned: false } : null;
  }, [player, perGameStats, gamesById]);

  const gameSpotlights = useMemo(() => {
    if (!player) {
      return {
        signatureGame: null,
        nemesisGame: null,
        targetMinPlays: GAME_SPOTLIGHT_MIN_PLAYS,
        signatureMinPlays: GAME_SPOTLIGHT_MIN_PLAYS,
        signatureUsedAverage: false,
        nemesisMinPlays: GAME_SPOTLIGHT_MIN_PLAYS,
        nemesisUsedAverage: false,
      };
    }
    return resolvePlayerGameSpotlights({
      perGameStats,
      playerCompetitivePlays: totalPlays,
      uniqueCompetitiveGamesPlayed: perGameStats.length,
      pinnedSignatureGameId: player.specialtyGameId,
      pinnedNemesisGameId: player.weaknessGameId,
      gamesById,
    });
  }, [player, perGameStats, totalPlays, gamesById]);
  const { signatureGame, nemesisGame } = gameSpotlights;

  const rivalrySpotlight = useMemo(() => {
    if (!player) {
      return {
        nemesis: null,
        favoriteRival: null,
        closestRivalry: null,
        minSharedPlays: RIVALRY_MIN_SHARED_PLAYS,
      };
    }
    return getPlayerRivalrySpotlight(player.id, allSessions, allPlayers, gamesById);
  }, [player, allSessions, allPlayers, gamesById]);

  const playerTableRating = useMemo(() => {
    if (!player) return null;
    return (
      calculateTableAdjustedRatings(allSessions, {
        window: 'all',
        gamesById,
        playersById: playersMap,
      }).byPlayerId.get(player.id) ?? null
    );
  }, [player, allSessions, gamesById, playersMap]);

  const achievementsSnapshot = useMemo(
    () => getCachedAchievementsSnapshot(allSessions, games, allPlayers),
    [allSessions, games, allPlayers]
  );

  const playerBadges = useMemo(
    () => (player ? achievementsSnapshot.byPlayer.get(player.id) ?? [] : []),
    [achievementsSnapshot, player]
  );

  const playerCrowns = useMemo(
    () => (player ? achievementsSnapshot.crownsByPlayer.get(player.id) ?? [] : []),
    [achievementsSnapshot, player]
  );

  const otherPlayersSorted = useMemo(() => {
    if (!player) return allPlayers;
    const compCounts = new Map<string, number>();
    const allComp = filterSessionsByRecordScope(allSessions, 'competitive', gamesById);
    for (const s of allComp) {
      if (!Array.isArray(s.players)) continue;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (!p?.playerId || seen.has(p.playerId)) continue;
        seen.add(p.playerId);
        compCounts.set(p.playerId, (compCounts.get(p.playerId) ?? 0) + 1);
      }
    }
    return [...allPlayers]
      .filter((p) => p.id !== player.id)
      .sort((a, b) => {
        const diff = (compCounts.get(b.id) ?? 0) - (compCounts.get(a.id) ?? 0);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
      });
  }, [allPlayers, allSessions, gamesById, player]);

  if (!payload) return null;

  if (!player) {
    return (
      <PageTransition>
        <Card className="p-8 text-center space-y-4 max-w-md mx-auto my-8 bg-[var(--card)] border border-[var(--line)]">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-500 mx-auto flex items-center justify-center text-3xl">
            👤
          </div>
          <h1 className="font-display font-bold text-2xl text-[var(--ink)]">
            Player Not Found
          </h1>
          <p className="text-sm text-[var(--muted)]">
            This player is not included in the current public snapshot.
          </p>
          <Link to={buildPublicSpectatorRoute(slug)}>
            <Button variant="primary">Back to Group Board</Button>
          </Link>
        </Card>
      </PageTransition>
    );
  }

  const playStyleInfo = getPlayStyleInfo(player.playStyle);

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* HERO PROFILE CARD */}
        <Card className="p-5 sm:p-7 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative overflow-hidden bg-[var(--card)] border border-[var(--line)]">
          <div
            style={{
              background: `radial-gradient(circle at top left, ${player.color}20, transparent 70%)`,
            }}
            className="absolute inset-0 pointer-events-none -z-10"
          />

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
            <div className="relative">
              <PlayerAvatar player={player} size="xl" className="shadow-2xl border-4" />
              <div
                style={{ backgroundColor: player.color }}
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-[var(--bg-card)] flex items-center justify-center text-[10px] text-[#161311] font-bold"
              >
                ★
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--ink)]">
                  {player.name}
                </h1>
                {player.nickname && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    "{player.nickname}"
                  </span>
                )}
              </div>

              {playStyleInfo && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] shadow-sm">
                  <span className="text-base">{playStyleInfo.emoji}</span>
                  <span className="text-amber-700 dark:text-amber-300">{playStyleInfo.label}</span>
                  <span className="text-[var(--muted)] font-normal hidden sm:inline">
                    · {playStyleInfo.tagline}
                  </span>
                </div>
              )}

              {player.bio && (
                <p className="text-xs sm:text-sm text-[var(--muted)] italic flex items-center gap-1.5 max-w-md">
                  <Quote className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                  <span>"{player.bio}"</span>
                </p>
              )}

              <p className="text-xs text-[var(--muted)] inline-flex items-center gap-1.5 pt-0.5">
                <Calendar className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                Member since {formatDate(memberSinceDate)}
              </p>

              {latestRecapYear !== undefined && hasPlayedInLatestRecapYear && (
                <div className="pt-1.5">
                  <Link
                    to={`/view/${encodeURIComponent(slug)}/recap/${latestRecapYear}?player=${encodeURIComponent(player.id)}`}
                    className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-display font-bold transition-all active:scale-95 shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      View {player.name}&apos;s {latestRecapYear} Recap
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* 5 QUICK STAT BADGES */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 w-full lg:w-auto tabular-nums">
            <div className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center min-w-[95px]">
              <span className="text-[11px] text-[var(--muted)] block">Competitive Plays</span>
              <p className="font-display font-extrabold text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(totalPlays)}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center min-w-[95px]">
              <span className="text-[11px] text-[var(--muted)] block">Competitive Win Rate</span>
              <p className="font-display font-extrabold text-xl text-[var(--good)] mt-0.5">
                {overallWinRate}%
              </p>
              <span className="text-[10px] text-[var(--muted)]">
                ({formatNumber(totalWins)} wins)
              </span>
            </div>

            <div
              onClick={() => setActiveStreakType('win')}
              className="p-3 rounded-2xl bg-[var(--card-2)] border border-amber-500/30 hover:border-amber-400 text-center min-w-[105px] cursor-pointer transition-all select-none group"
              title="Click to inspect winning streak"
            >
              <div className="flex items-center justify-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-bold">
                <Flame className="w-3.5 h-3.5 fill-current text-orange-500 dark:text-orange-400" />
                <span>Win Streak</span>
              </div>
              <p className="font-display font-black text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(streaks.longestWinStreak.count)}W
              </p>
              <span className="text-[10px] text-amber-700 dark:text-amber-400/90 group-hover:underline flex items-center justify-center gap-0.5 mt-0.5 font-medium">
                Details <ChevronRight className="w-2.5 h-2.5" />
              </span>
            </div>

            <div
              onClick={() => setActiveStreakType('loss')}
              className="p-3 rounded-2xl bg-[var(--card-2)] border border-rose-500/30 hover:border-rose-400 text-center min-w-[105px] cursor-pointer transition-all select-none group"
              title="Click to inspect losing streak"
            >
              <div className="flex items-center justify-center gap-1 text-[11px] text-rose-700 dark:text-rose-400 font-bold">
                <CloudRain className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                <span>Loss Streak</span>
              </div>
              <p className="font-display font-black text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(streaks.longestLossStreak.count)}L
              </p>
              <span className="text-[10px] text-rose-700 dark:text-rose-400/90 group-hover:underline flex items-center justify-center gap-0.5 mt-0.5 font-medium">
                Details <ChevronRight className="w-2.5 h-2.5" />
              </span>
            </div>

            {playerTableRating && playerTableRating.plays > 0 ? (
              <div
                className={cn(
                  'col-span-2 sm:col-span-1 p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--accent)]/30 text-center min-w-[105px]',
                  !playerTableRating.isQualified && 'opacity-75'
                )}
                title="1.00x = expected average for table size"
              >
                <span className="text-[11px] text-[var(--accent-text)] font-bold block">
                  Table Rating
                </span>
                <p className="font-mono font-black text-xl text-[var(--ink)] mt-0.5">
                  {formatTableRating(playerTableRating.rating)}
                </p>
                <span className="text-[10px] text-[var(--muted)] font-mono">
                  {playerTableRating.isQualified
                    ? `avg ${playerTableRating.avgTableSize.toFixed(1)}p`
                    : `${formatNumber(playerTableRating.plays)}/${formatNumber(playerTableRating.minPlaysRequired)} plays`}
                </span>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center min-w-[95px]">
                <span className="text-[11px] text-[var(--muted)] block">Total Wins</span>
                <p className="font-display font-extrabold text-xl text-amber-700 dark:text-amber-400 mt-0.5">
                  {formatNumber(totalWins)}
                </p>
              </div>
            )}
          </div>
        </Card>

        {coopOutcomes.coopPlays > 0 && (
          <Card className="p-4 bg-[var(--good-soft)] border border-[var(--good)]/25">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[var(--ink)]">
                  Co-op Team Outcomes
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Separate from competitive wins, losses, and streaks.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right tabular-nums">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">
                    Co-op Plays
                  </span>
                  <strong className="text-base text-[var(--good)]">
                    {formatNumber(coopOutcomes.coopPlays)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">
                    Team Wins
                  </span>
                  <strong className="text-base text-[var(--good)]">
                    {formatNumber(coopOutcomes.teamWins)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">
                    Team Win Rate
                  </span>
                  <strong className="text-base text-[var(--good)]">
                    {formatNumber(coopOutcomes.teamWinRate)}%
                  </strong>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* PERSONAL TROPHY SHELF + ACTIVE GROUP CROWNS */}
        <PlayerAchievementsSection
          playerId={player.id}
          playerName={player.name}
          badges={playerBadges}
          crowns={playerCrowns}
          crownsHref={buildPublicSpectatorRoute(slug)}
        />

        {/* RIVALRY SPOTLIGHT */}
        <RivalrySpotlightSection
          spotlight={rivalrySpotlight}
          playerId={player.id}
          playerName={player.name}
          getPlayerHref={(oppId) => buildPublicSpectatorRoute(slug, { playerId: oppId })}
          getCompareHref={(pId, oppId) =>
            buildPublicSpectatorRoute(slug, { h2hPlayerIds: [pId, oppId] })
          }
        />

        {/* 3 GAME IDENTITIES: FAVORITE, SIGNATURE, NEMESIS (READ-ONLY) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. FAVORITE GAME */}
          <Card className="p-5 flex flex-col justify-between space-y-4 border border-amber-500/30 bg-gradient-to-b from-amber-500/10 via-[var(--card)] to-[var(--card)]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  <Heart className="w-4 h-4 fill-current" />
                  Favorite Game
                </span>
                {favoriteGame?.isPinned && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    Pinned
                  </span>
                )}
              </div>

              {favoriteGame ? (
                <div className="flex items-center gap-3">
                  <GameCoverImage
                    game={{ name: favoriteGame.gameName, thumbnail: favoriteGame.thumbnail }}
                    fit="contain"
                    backdropBlur
                    className="w-16 h-16 rounded-xl border border-amber-400/30 shrink-0 bg-black/5 dark:bg-black/30"
                    imgClassName="p-1"
                    fallbackIconSize="w-6 h-6"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-bold text-base text-[var(--ink)] truncate">
                      {favoriteGame.gameName}
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                      Played <strong className="text-[var(--ink)]">{formatCount(favoriteGame.plays, 'play')}</strong> · Won{' '}
                      <strong className="text-[var(--good)]">{favoriteGame.winRate}%</strong>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)] py-4">
                  No game plays logged yet to determine favorite game.
                </p>
              )}
            </div>

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5">
              <span>{favoriteGame?.isPinned ? 'Manually pinned favorite' : 'Most played game'}</span>
            </div>
          </Card>

          {/* 2. SIGNATURE GAME */}
          <Card className="p-5 flex flex-col justify-between space-y-4 border border-[var(--good)]/30 bg-[var(--card)]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--good)]">
                  <Trophy className="w-4 h-4" />
                  Signature Game
                </span>
                {signatureGame?.isPinned && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--good-soft)] text-[var(--good)] border border-[var(--good)]/30">
                    Pinned
                  </span>
                )}
              </div>

              {signatureGame ? (
                <div className="flex items-center gap-3">
                  <GameCoverImage
                    game={{ name: signatureGame.gameName, thumbnail: signatureGame.thumbnail }}
                    fit="contain"
                    backdropBlur
                    className="w-16 h-16 rounded-xl border border-[var(--good)]/30 shrink-0 bg-black/5 dark:bg-black/30"
                    imgClassName="p-1"
                    fallbackIconSize="w-6 h-6"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-bold text-base text-[var(--ink)] truncate">
                      {signatureGame.gameName}
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                      Win rate: <strong className="text-[var(--good)] font-bold">{signatureGame.winRate}%</strong>{' '}
                      ({formatNumber(signatureGame.wins)}/{formatNumber(signatureGame.plays)} plays)
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-4 px-3 text-center rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                  <p className="text-xs text-[var(--muted)] font-medium">
                    Not enough data yet (minimum 5 plays required)
                  </p>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5">
              <span>
                {signatureGame?.isPinned
                  ? 'Manually pinned specialty'
                  : gameSpotlights.signatureUsedAverage
                    ? `Highest win rate (≥ ${formatNumber(gameSpotlights.signatureMinPlays)} plays · your avg)`
                    : `Highest win rate (≥ ${formatNumber(gameSpotlights.signatureMinPlays)} plays)`}
              </span>
            </div>
          </Card>

          {/* 3. NEMESIS GAME */}
          <Card className="p-5 flex flex-col justify-between space-y-4 border border-rose-500/30 bg-gradient-to-b from-rose-500/10 via-[var(--card)] to-[var(--card)]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  <Skull className="w-4 h-4" />
                  Nemesis Game (Kryptonite)
                </span>
                {nemesisGame?.isPinned && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                    Pinned
                  </span>
                )}
              </div>

              {nemesisGame ? (
                <div className="flex items-center gap-3">
                  <GameCoverImage
                    game={{ name: nemesisGame.gameName, thumbnail: nemesisGame.thumbnail }}
                    fit="contain"
                    backdropBlur
                    className="w-16 h-16 rounded-xl border border-rose-400/30 shrink-0 bg-black/5 dark:bg-black/30"
                    imgClassName="p-1"
                    fallbackIconSize="w-6 h-6"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-bold text-base text-[var(--ink)] truncate">
                      {nemesisGame.gameName}
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                      Win rate: {nemesisGame.winRate}% ({formatNumber(nemesisGame.wins)}/{formatNumber(nemesisGame.plays)} plays)
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-4 px-3 text-center rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                  <p className="text-xs text-[var(--muted)] font-medium">
                    No nemesis game detected (≥ 5 plays)
                  </p>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5">
              <span>
                {nemesisGame?.isPinned
                  ? 'Manually pinned nemesis'
                  : gameSpotlights.nemesisUsedAverage
                    ? `Lowest win rate (≥ ${formatNumber(gameSpotlights.nemesisMinPlays)} plays · your avg)`
                    : `Lowest win rate (≥ ${formatNumber(gameSpotlights.nemesisMinPlays)} plays)`}
              </span>
            </div>
          </Card>
        </div>

        {/* BOTTOM NAVIGATION CTA + CREW SWITCHER */}
        <Card className="p-5 bg-[var(--card)] border border-[var(--line)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[var(--ink)]">
                Want to check the rest of the crew?
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Jump back to the full group leaderboard, 5 active crowns, and interactive H2H comparison.
              </p>
            </div>
            <Link to={buildPublicSpectatorRoute(slug)} className="shrink-0">
              <Button variant="primary" size="md" className="w-full sm:w-auto justify-center font-bold">
                <span>Explore Group Board &amp; H2H</span>
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </Link>
          </div>

          {otherPlayersSorted.length > 0 && (
            <div className="pt-3 border-t border-[var(--line)] flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
              {otherPlayersSorted.map((other) => (
                <Link
                  key={other.id}
                  replace
                  to={buildPublicSpectatorRoute(slug, { playerId: other.id })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] shrink-0 transition-colors"
                >
                  <PlayerAvatar player={other} size="sm" />
                  <span className="whitespace-nowrap">{other.name}</span>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Read-Only Streak Detail Modal */}
        <StreakDetailModal
          isOpen={activeStreakType !== null}
          onClose={() => setActiveStreakType(null)}
          player={player}
          type={activeStreakType || 'win'}
          streakData={
            activeStreakType === 'win'
              ? streaks.longestWinStreak
              : streaks.longestLossStreak
          }
          readOnly
        />
      </div>
    </PageTransition>
  );
};

export default PublicPlayerPage;
