import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Trophy,
  Gamepad2,
  Sparkles,
  Trash2,
  Edit3,
  Heart,
  Skull,
  Search,
  Quote,
  Flame,
  CloudRain,
  ArrowRight,
  ChevronRight,
  Swords,
  Share2,
  Check,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { PlayerFormModal } from '../components/player/PlayerFormModal';
import { StreakDetailModal } from '../components/player/StreakDetailModal';
import { RivalrySpotlightSection } from '../components/player/RivalrySpotlightSection';
import { PlayerAchievementsSection } from '../components/achievements/PlayerAchievementsSection';
import { SessionCard } from '../components/session/SessionCard';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSessionStore } from '../store/useSessionStore';
import { useGameStore } from '../store/useGameStore';
import { useSyncStore } from '../store/useSyncStore';
import {
  DEFAULT_PUBLIC_SLUG,
  buildPublicSpectatorUrl,
} from '../lib/publicSnapshot';
import {
  calculateCoopOutcomes,
  calculatePlayerStreaks,
  filterSessionsByRecordScope,
  formatDate,
  formatNumber,
  formatCount,
  getSessionWinners,
  isCompletedResultSession,
  toLocalCalendarDate,
} from '../lib/utils';
import {
  GAME_SPOTLIGHT_MIN_PLAYS,
  RIVALRY_MIN_SHARED_PLAYS,
  calculateTableAdjustedRatings,
  formatTableRating,
  getPlayerRivalrySpotlight,
  resolvePlayerGameSpotlights,
} from '../lib/playerMetrics';
import { buildStatsPlayersUrl } from '../lib/statsNavigation';
import { useSmartBack } from '../hooks/useSmartBack';
import { getCachedAchievementsSnapshot } from '../lib/achievementsCache';
import { getPlayStyleInfo } from '../lib/boardgameAvatars';
import { cn } from '../components/ui/cn';

export const PlayerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { goBack, canGoBack } = useSmartBack();

  const player = usePlayerStore((s) => s.players.find((p) => p.id === id));
  const allPlayers = usePlayerStore((s) => s.players);
  const deletePlayer = usePlayerStore((s) => s.deletePlayer);
  const allSessions = useSessionStore((s) => s.sessions);
  const games = useGameStore((s) => s.games);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [activeStreakType, setActiveStreakType] = useState<'win' | 'loss' | null>(null);
  const [breakdownSearch, setBreakdownSearch] = useState('');
  const [breakdownSort, setBreakdownSort] = useState<'plays' | 'winRate' | 'wins' | 'name'>('plays');
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const publicSlug = useSyncStore((s) => s.publicSlug);

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => Object.fromEntries(allPlayers.map((p) => [p.id, p])), [allPlayers]);

  // All completed sessions this player participated in (Safe calculation before early return)
  const playerSessions = useMemo(() => {
    if (!player) return [];
    return allSessions
      .filter(
        (s) =>
          isCompletedResultSession(s) &&
          s.players?.some((p) => p.playerId === player.id)
      )
      .sort((a, b) => (b.datePlayed || '').localeCompare(a.datePlayed || ''));
  }, [allSessions, player?.id]);

  // Effective "Member since" date: earlier of player.createdAt and earliest completed session datePlayed (both competitive & co-op)
  const memberSinceDate = useMemo(() => {
    if (!player) return undefined;
    let earliestPlayedDate = '';
    for (const s of playerSessions) {
      if (s.status === 'draft' || s.status === 'in_progress') continue;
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

  // Individual record defaults to competitive sessions. Co-op participation is a
  // separate team outcome, not an individual win/loss or streak event.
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
  }, [competitivePlayerSessions, player?.id, gamesById]);
  const coopOutcomes = useMemo(
    () => calculateCoopOutcomes(coopPlayerSessions, gamesById),
    [coopPlayerSessions, gamesById]
  );

  const overallWinRate =
    totalPlays > 0 ? Math.round((totalWins / totalPlays) * 100) : 0;

  // Complete streaks details (win streak & loss streak with full session list)
  const streaks = useMemo(() => {
    if (!player) {
      return {
        longestWinStreak: { count: 0, sessions: [] },
        longestLossStreak: { count: 0, sessions: [] },
        currentStreak: { type: 'none' as const, count: 0, sessions: [] },
      };
    }
    return calculatePlayerStreaks(player.id, competitivePlayerSessions, 'all', gamesById);
  }, [player?.id, competitivePlayerSessions, gamesById]);

  // Per-game breakdown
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
        gameName: s.gameName || g?.name || 'Boardgame',
        thumbnail: g?.thumbnail,
        plays: 0,
        wins: 0,
      };
      existing.plays += 1;
      const isWin = getSessionWinners(s, gamesById.get(s.gameId)).some((w) => w.playerId === player.id);
      if (isWin) {
        existing.wins += 1;
      }
      gameMap.set(s.gameId, existing);
    }

    return Array.from(gameMap.values()).map((g) => ({
      ...g,
      winRate: g.plays > 0 ? Math.round((g.wins / g.plays) * 100) : 0,
    }));
  }, [competitivePlayerSessions, player?.id, gamesById]);

  // Favorite Game: Pinned or Highest Plays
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
          thumbnail: storeGame.thumbnail,
          plays: 0,
          wins: 0,
          winRate: 0,
          isPinned: true,
        };
      }
    }
    // Fallback: highest plays
    const sorted = [...perGameStats].sort((a, b) => b.plays - a.plays);
    return sorted[0] ? { ...sorted[0], isPinned: false } : null;
  }, [player?.favoriteGameId, perGameStats, gamesById]);

  // Signature & Nemesis Games scaled by personal average plays per competitive game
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
  }, [
    player,
    perGameStats,
    totalPlays,
    gamesById,
  ]);
  const { signatureGame, nemesisGame } = gameSpotlights;

  // Rivalry Spotlight (Nemesis, Favorite Rival, Closest Rivalry with last 5 H2H form)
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
  }, [player?.id, allSessions, allPlayers, gamesById]);

  const playersMap = useMemo(
    () => new Map(allPlayers.map((p) => [p.id, p])),
    [allPlayers]
  );

  // Table-Adjusted Rating (all-time competitive N >= 2)
  const playerTableRating = useMemo(() => {
    if (!player) return null;
    return (
      calculateTableAdjustedRatings(allSessions, {
        window: 'all',
        gamesById,
        playersById: playersMap,
      }).byPlayerId.get(player.id) ?? null
    );
  }, [player?.id, allSessions, gamesById, playersMap]);

  // Personal Achievements & Active Group Crowns (cached across pages & store updates)
  const achievementsSnapshot = useMemo(
    () => getCachedAchievementsSnapshot(allSessions, games, allPlayers),
    [allSessions, games, allPlayers]
  );

  const playerBadges = useMemo(
    () => (player ? (achievementsSnapshot.byPlayer.get(player.id) ?? []) : []),
    [achievementsSnapshot, player?.id]
  );

  const playerCrowns = useMemo(
    () => (player ? (achievementsSnapshot.crownsByPlayer.get(player.id) ?? []) : []),
    [achievementsSnapshot, player?.id]
  );

  // Filtered & Sorted breakdown list
  const filteredBreakdown = useMemo(() => {
    return perGameStats
      .filter((item) => {
        if (!breakdownSearch.trim()) return true;
        return item.gameName.toLowerCase().includes(breakdownSearch.toLowerCase());
      })
      .sort((a, b) => {
        if (breakdownSort === 'winRate') return b.winRate - a.winRate || b.plays - a.plays;
        if (breakdownSort === 'wins') return b.wins - a.wins || b.plays - a.plays;
        if (breakdownSort === 'name') return a.gameName.localeCompare(b.gameName);
        return b.plays - a.plays || b.wins - a.wins;
      });
  }, [perGameStats, breakdownSearch, breakdownSort]);

  const handleConfirmDelete = () => {
    if (!player) return;
    const playerId = player.id;
    navigate('/players', { replace: true });
    setTimeout(() => {
      deletePlayer(playerId);
    }, 50);
  };

  const playStyleInfo = getPlayStyleInfo(player?.playStyle);

  // Early return safely placed after all hooks have been invoked
  if (!player) {
    return (
      <PageTransition>
        <Card className="p-8 text-center space-y-4 max-w-md mx-auto my-12">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-400 mx-auto flex items-center justify-center text-3xl">
            👤
          </div>
          <h1 className="font-display font-bold text-2xl text-[var(--ink)]">
            Player Not Found
          </h1>
          <p className="text-sm text-[var(--muted)]">
            This player profile does not exist or has been deleted.
          </p>
          <Link to="/players">
            <Button variant="primary">Back to Players List</Button>
          </Link>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Navigation & Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => goBack('/players')}
            className="inline-flex items-center gap-2 min-h-[36px] text-xs sm:text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{canGoBack ? 'Back' : 'Players Roster'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
                const url = buildPublicSpectatorUrl(publicSlug || DEFAULT_PUBLIC_SLUG, {
                  origin,
                  pathname,
                  playerId: player.id,
                });
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedShareLink(true);
                  setTimeout(() => setCopiedShareLink(false), 2500);
                } catch {}
              }}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] border border-[var(--line)] text-xs font-bold transition-all active:scale-95 shadow-xs cursor-pointer"
              title="Copy read-only public profile link"
            >
              {copiedShareLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--good)] shrink-0" />
                  <span className="text-[var(--good)]">Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span>Share Profile</span>
                </>
              )}
            </button>

            <Link
              to={buildStatsPlayersUrl([player.id])}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] border border-[var(--line)] text-xs font-bold transition-all active:scale-95 shadow-xs"
            >
              <Swords className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>Compare H2H</span>
            </Link>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsEditModalOpen(true)}
              className="border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 shadow-sm"
            >
              <Edit3 className="w-4 h-4 mr-1.5" />
              Edit Profile
            </Button>

            <Button variant="danger" size="sm" onClick={() => setIsDeleteConfirmOpen(true)} title="Delete this player">
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* HERO PROFILE CARD */}
        <Card className="p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative overflow-hidden bg-[var(--card)] border border-[var(--line)]">
          {/* Subtle signature color background glow */}
          <div
            style={{
              background: `radial-gradient(circle at top left, ${player.color}20, transparent 70%)`,
            }}
            className="absolute inset-0 pointer-events-none -z-10"
          />

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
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

              {/* Play Style Badge */}
              {playStyleInfo && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] shadow-sm">
                  <span className="text-base">{playStyleInfo.emoji}</span>
                  <span className="text-amber-700 dark:text-amber-300">{playStyleInfo.label}</span>
                  <span className="text-[var(--muted)] font-normal hidden sm:inline">
                    · {playStyleInfo.tagline}
                  </span>
                </div>
              )}

              {/* Bio / Quote */}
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
            </div>
          </div>

          {/* 5 INTERACTIVE QUICK STAT BADGES */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 w-full lg:w-auto tabular-nums">
            {/* 1. Competitive Plays */}
            <div className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center min-w-[95px]">
              <span className="text-[11px] text-[var(--muted)] block">Competitive Plays</span>
              <p className="font-display font-extrabold text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(totalPlays)}
              </p>
            </div>

            {/* 2. Competitive Win Rate */}
            <div className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center min-w-[95px]">
              <span className="text-[11px] text-[var(--muted)] block">Competitive Win Rate</span>
              <p className="font-display font-extrabold text-xl text-[var(--good)] mt-0.5">
                {overallWinRate}%
              </p>
              <span className="text-[10px] text-[var(--muted)]">({formatNumber(totalWins)} wins)</span>
            </div>

            {/* 3. Win Streak (Clickable) */}
            <div
              onClick={() => setActiveStreakType('win')}
              className="p-3 rounded-2xl bg-[var(--card-2)] border border-amber-500/30 hover:border-amber-400 hover:shadow-lg hover:shadow-amber-500/15 text-center min-w-[105px] cursor-pointer transition-all select-none group"
              title="Click to view winning streak history"
            >
              <div className="flex items-center justify-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-bold group-hover:text-amber-600 dark:group-hover:text-amber-300">
                <Flame className="w-3.5 h-3.5 fill-current text-orange-500 dark:text-orange-400" />
                <span>Win Streak</span>
              </div>
              <p className="font-display font-black text-xl text-[var(--ink)] mt-0.5 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                {formatNumber(streaks.longestWinStreak.count)}W
              </p>
              <span className="text-[10px] text-amber-700 dark:text-amber-400/90 group-hover:underline flex items-center justify-center gap-0.5 mt-0.5 font-medium">
                Details <ChevronRight className="w-2.5 h-2.5" />
              </span>
            </div>

            {/* 4. Loss Streak (Clickable) */}
            <div
              onClick={() => setActiveStreakType('loss')}
              className="p-3 rounded-2xl bg-[var(--card-2)] border border-rose-500/30 hover:border-rose-400 hover:shadow-lg hover:shadow-rose-500/15 text-center min-w-[105px] cursor-pointer transition-all select-none group"
              title="Click to view losing streak history"
            >
              <div className="flex items-center justify-center gap-1 text-[11px] text-rose-700 dark:text-rose-400 font-bold group-hover:text-rose-600 dark:group-hover:text-rose-300">
                <CloudRain className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                <span>Loss Streak</span>
              </div>
              <p className="font-display font-black text-xl text-[var(--ink)] mt-0.5 group-hover:text-rose-600 dark:group-hover:text-rose-300 transition-colors">
                {formatNumber(streaks.longestLossStreak.count)}L
              </p>
              <span className="text-[10px] text-rose-700 dark:text-rose-400/90 group-hover:underline flex items-center justify-center gap-0.5 mt-0.5 font-medium">
                Details <ChevronRight className="w-2.5 h-2.5" />
              </span>
            </div>

            {/* 5. Table Rating / Total Wins */}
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
                <h2 className="font-display font-bold text-base text-[var(--ink)]">Co-op Team Outcomes</h2>
                <p className="text-xs text-[var(--muted)]">Separate from competitive wins, losses, and streaks.</p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right tabular-nums">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">Co-op Plays</span>
                  <strong className="text-base text-[var(--good)]">{formatNumber(coopOutcomes.coopPlays)}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">Team Wins</span>
                  <strong className="text-base text-[var(--good)]">{formatNumber(coopOutcomes.teamWins)}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[var(--muted)]">Team Win Rate</span>
                  <strong className="text-base text-[var(--good)]">{formatNumber(coopOutcomes.teamWinRate)}%</strong>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* RIVALRY SPOTLIGHT: NEMESIS · FAVORITE RIVAL · CLOSEST RIVALRY */}
        <RivalrySpotlightSection
          spotlight={rivalrySpotlight}
          playerId={player.id}
          playerName={player.name}
        />

        {/* ACTIVE GROUP CROWNS & PERSONAL TROPHY SHELF (10 BADGES) */}
        <PlayerAchievementsSection
          playerId={player.id}
          playerName={player.name}
          badges={playerBadges}
          crowns={playerCrowns}
        />

        {/* 3 GAME IDENTITIES: FAVORITE, SIGNATURE, NEMESIS */}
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
                    className="w-14 h-16 rounded-xl border border-amber-400/30 shrink-0"
                    fallbackIconSize="text-2xl"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/collection/${favoriteGame.gameId}`}
                      className="font-display font-bold text-base text-[var(--ink)] hover:text-amber-600 dark:hover:text-amber-300 transition-colors truncate block"
                    >
                      {favoriteGame.gameName}
                    </Link>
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

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5 flex items-center justify-between">
              <span>{favoriteGame?.isPinned ? 'Manually pinned favorite' : 'Most played game'}</span>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-amber-700 dark:text-amber-400 font-bold hover:underline cursor-pointer"
              >
                Change game →
              </button>
            </div>
          </Card>

          {/* 2. SIGNATURE / STRONGEST GAME */}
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
                    className="w-14 h-16 rounded-xl border border-[var(--good)]/30 shrink-0"
                    fallbackIconSize="text-2xl"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/collection/${signatureGame.gameId}`}
                      className="font-display font-bold text-base text-[var(--ink)] hover:text-[var(--accent)] transition-colors truncate block"
                    >
                      {signatureGame.gameName}
                    </Link>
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
                  <p className="text-[11px] text-[var(--muted)]">
                    Requires at least 5 sessions to avoid playtest bias, or you can manually pin your specialty game.
                  </p>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5 flex items-center justify-between">
              <span>
                {signatureGame?.isPinned
                  ? 'Manually pinned specialty'
                  : gameSpotlights.signatureUsedAverage
                    ? `Highest win rate (≥ ${formatNumber(gameSpotlights.signatureMinPlays)} plays · your avg)`
                    : `Highest win rate (≥ ${formatNumber(gameSpotlights.signatureMinPlays)} plays)`}
              </span>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
              >
                Pin specialty →
              </button>
            </div>
          </Card>

          {/* 3. NEMESIS / WEAKNESS GAME */}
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
                    className="w-14 h-16 rounded-xl border border-rose-400/30 shrink-0"
                    fallbackIconSize="text-2xl"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/collection/${nemesisGame.gameId}`}
                      className="font-display font-bold text-base text-[var(--ink)] hover:text-rose-600 dark:hover:text-rose-300 transition-colors truncate block"
                    >
                      {nemesisGame.gameName}
                    </Link>
                    <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                      Win rate: {nemesisGame.winRate}% ({formatNumber(nemesisGame.wins)}/{formatNumber(nemesisGame.plays)} plays) · Time for revenge!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-4 px-3 text-center rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                  <p className="text-xs text-[var(--muted)] font-medium">
                    No nemesis game detected (≥ 5 plays)
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">
                    No game played 5+ times has a low win rate (≤ 40%), or you can manually pin your toughest game.
                  </p>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2.5 flex items-center justify-between">
              <span>
                {nemesisGame?.isPinned
                  ? 'Manually pinned nemesis'
                  : gameSpotlights.nemesisUsedAverage
                    ? `Lowest win rate (≥ ${formatNumber(gameSpotlights.nemesisMinPlays)} plays · your avg)`
                    : `Lowest win rate (≥ ${formatNumber(gameSpotlights.nemesisMinPlays)} plays)`}
              </span>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="text-rose-700 dark:text-rose-400 font-bold hover:underline cursor-pointer"
              >
                Pin nemesis →
              </button>
            </div>
          </Card>
        </div>

        {/* PER-GAME BREAKDOWN TABLE WITH SEARCH & SORT */}
        <Card className="p-6 space-y-4 bg-[var(--card)] border border-[var(--line)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-[var(--ink)]">
                Detailed Competitive Performance
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Competed across {formatNumber(perGameStats.length)} different boardgame titles
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Input
                placeholder="Search played games..."
                value={breakdownSearch}
                onChange={(e) => setBreakdownSearch(e.target.value)}
                leftIcon={<Search className="w-3.5 h-3.5 text-[var(--muted)]" />}
                className="text-xs py-1.5 w-44 sm:w-56"
              />

              <select
                aria-label="Sort games list"
                value={breakdownSort}
                onChange={(e) => setBreakdownSort(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-xs text-[var(--ink)] cursor-pointer focus:outline-none"
              >
                <option value="plays">Most Plays</option>
                <option value="winRate">Highest Win Rate</option>
                <option value="wins">Most Wins</option>
                <option value="name">Name A-Z</option>
              </select>
            </div>
          </div>

          {filteredBreakdown.length > 0 ? (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {filteredBreakdown.map((item) => (
                <div
                  key={item.gameId}
                  className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] hover:border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors group"
                >
                  <Link
                    to={`/collection/${item.gameId}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <GameCoverImage
                      game={{ name: item.gameName, thumbnail: item.thumbnail }}
                      className="w-10 h-10 rounded-lg border border-[var(--line)] shrink-0"
                      fallbackIconSize="text-lg"
                    />

                    <div className="min-w-0">
                      <h4 className="font-display font-bold text-sm text-[var(--ink)] group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors truncate">
                        {item.gameName}
                      </h4>
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">
                        {formatCount(item.plays, 'play')} · {formatCount(item.wins, 'win')}
                      </p>
                    </div>
                  </Link>

                  {/* Win Rate Progress Bar */}
                  <div className="flex items-center gap-3 sm:w-48 shrink-0">
                    <div className="flex-1">
                      <div className="w-full h-2 rounded-full bg-[var(--card-3)] overflow-hidden">
                        <div
                          style={{ width: `${item.winRate}%` }}
                          className={cn(
                            'h-full rounded-full transition-all duration-500',
                            item.winRate >= 50
                              ? 'bg-[var(--good)]'
                              : item.winRate >= 30
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          )}
                        />
                      </div>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-mono font-bold w-12 text-right',
                        item.winRate >= 50
                          ? 'text-[var(--good)]'
                          : item.winRate >= 30
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                      )}
                    >
                      {item.winRate}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-[var(--muted)]">
              No games match your search query.
            </div>
          )}
        </Card>

        {/* RECENT SESSIONS */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">
              Recent Sessions (Last 5 Plays)
            </h2>
            <Link
              to={`/sessions?playerId=${player.id}`}
              className="text-xs font-bold text-[var(--accent)] hover:underline flex items-center gap-1"
            >
              View all {formatNumber(playerSessions.length)} sessions <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {playerSessions.length > 0 ? (
            <div className="space-y-3">
              {playerSessions.slice(0, 5).map((session) => (
                <SessionCard
                  key={session.id}
                  session={session}
                  playersById={playersById}
                  game={gamesById.get(session.gameId)}
                />
              ))}
            </div>
          ) : (
            <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
              No game sessions recorded for this player yet.
            </Card>
          )}
        </div>

        {/* EDIT PLAYER MODAL */}
        <PlayerFormModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          player={player}
        />

        {/* STREAK DETAIL MODAL (WIN & LOSS STREAKS DRILLDOWN) */}
        <StreakDetailModal
          isOpen={activeStreakType !== null}
          onClose={() => setActiveStreakType(null)}
          player={player}
          type={activeStreakType || 'win'}
          streakData={
            activeStreakType === 'loss'
              ? streaks.longestLossStreak
              : streaks.longestWinStreak
          }
        />

        <ConfirmModal
          isOpen={isDeleteConfirmOpen}
          onClose={() => setIsDeleteConfirmOpen(false)}
          onConfirm={handleConfirmDelete}
          title={`Delete "${player.name}"?`}
          message={`Remove "${player.name}" from your players roster? Existing play sessions will retain their historical name.`}
          confirmLabel="Delete Player"
          cancelLabel="Cancel"
          variant="danger"
        />
      </div>
    </PageTransition>
  );
};

export default PlayerDetailPage;
