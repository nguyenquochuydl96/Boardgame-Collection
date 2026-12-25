import React, { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Clock, Dices, Sparkles, Swords, Trophy, Users } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { StatsPlayersTab } from '../components/stats/StatsPlayersTab';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { cn } from '../components/ui/cn';
import { useSpectatorSnapshot } from '../components/public/SpectatorShell';
import { buildPublicSpectatorRoute } from '../lib/publicSnapshot';
import {
  DEFAULT_RECORD_SCOPE,
  filterSessionsByRecordScope,
  formatNumber,
  getTotalPlayHours,
  isCompletedResultSession,
  pluralize,
} from '../lib/utils';
import { getAvailableRecapYears } from '../lib/yearRecap';
import { PageTransition } from '../components/layout/PageTransition';

export const PublicGroupPage: React.FC = () => {
  const { slug, payload, openWhatToPlay } = useSpectatorSnapshot();
  const [searchParams, setSearchParams] = useSearchParams();

  const games = payload?.games ?? [];
  const players = payload?.players ?? [];
  const sessions = payload?.sessions ?? [];

  const gamesById = useMemo(
    () => new Map(games.map((g) => [g.id, g])),
    [games]
  );

  const completedSessions = useMemo(
    () => sessions.filter(isCompletedResultSession),
    [sessions]
  );

  const latestRecapYear = useMemo(
    () => getAvailableRecapYears(sessions)[0],
    [sessions]
  );

  const competitiveSessions = useMemo(
    () => filterSessionsByRecordScope(completedSessions, DEFAULT_RECORD_SCOPE, gamesById),
    [completedSessions, gamesById]
  );

  const summary = useMemo(() => {
    const coopCount = Math.max(0, completedSessions.length - competitiveSessions.length);
    const totalHours = getTotalPlayHours(completedSessions);
    return {
      totalPlays: completedSessions.length,
      competitivePlays: competitiveSessions.length,
      coopPlays: coopCount,
      totalHours,
      playersCount: players.length,
    };
  }, [completedSessions, competitiveSessions, players.length]);

  const sortedPlayersByCompPlays = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of competitiveSessions) {
      if (!Array.isArray(s.players)) continue;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (!p?.playerId || seen.has(p.playerId)) continue;
        seen.add(p.playerId);
        counts.set(p.playerId, (counts.get(p.playerId) ?? 0) + 1);
      }
    }
    return [...players]
      .map((player) => ({ player, compPlays: counts.get(player.id) ?? 0 }))
      .sort((a, b) => {
        if (b.compPlays !== a.compPlays) return b.compPlays - a.compPlays;
        const nameCmp = a.player.name.localeCompare(b.player.name, 'vi', { sensitivity: 'base' });
        if (nameCmp !== 0) return nameCmp;
        return a.player.id.localeCompare(b.player.id);
      });
  }, [players, competitiveSessions]);

  const topGames = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; image?: string; thumbnail?: string; count: number }
    >();
    for (const s of completedSessions) {
      const storeGame = gamesById.get(s.gameId);
      const entry = map.get(s.gameId) || {
        id: s.gameId,
        name: storeGame?.name || s.gameName || 'Board Game',
        image: storeGame?.image,
        thumbnail: storeGame?.thumbnail || s.gameThumbnail,
        count: 0,
      };
      entry.count += 1;
      map.set(s.gameId, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [completedSessions, gamesById]);

  const h2hParam = searchParams.get('h2h');
  const initialH2hPlayerIds = useMemo(() => {
    if (!h2hParam) return undefined;
    const ids = h2hParam
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    return ids.length > 0 ? ids : undefined;
  }, [h2hParam]);

  const handleH2hChange = useCallback(
    (ids: string[]) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (ids.length > 0) {
            next.set('h2h', ids.join(','));
          } else {
            next.delete('h2h');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  if (!payload) return null;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Compact Hero Summary Strip */}
        <Card className="p-4 sm:p-5 bg-[var(--card)] border border-[var(--line)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)]">
                Group Tabletop Chronicle
              </h1>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Live read-only leaderboard, group crowns, head-to-head rivalries, and personal profiles.
              </p>
            </div>

            {games.length > 0 && (
              <button
                type="button"
                onClick={openWhatToPlay}
                className="self-start sm:self-auto min-h-[44px] px-4 py-2.5 rounded-full bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] border border-[var(--line-2)] hover:border-[var(--accent)]/50 font-bold text-xs sm:text-sm inline-flex items-center gap-2 active:scale-95 transition-all cursor-pointer shadow-xs shrink-0 touch-manipulation"
              >
                <Dices className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>What to Play</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <span className="text-[11px] text-[var(--muted)] inline-flex items-center gap-1">
                <Dices className="w-3.5 h-3.5 text-[var(--accent)]" />
                Total Plays
              </span>
              <p className="font-display font-black text-lg sm:text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(summary.totalPlays)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <span className="text-[11px] text-[var(--muted)] inline-flex items-center gap-1">
                <Swords className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                Comp / Co-op
              </span>
              <p className="font-display font-bold text-sm sm:text-base text-[var(--ink)] mt-1">
                <span>{formatNumber(summary.competitivePlays)}</span>
                <span className="text-[var(--muted)] font-normal"> · </span>
                <span className="text-[var(--good)]">{formatNumber(summary.coopPlays)} co-op</span>
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <span className="text-[11px] text-[var(--muted)] inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                Crew Members
              </span>
              <p className="font-display font-black text-lg sm:text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(summary.playersCount)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)]">
              <span className="text-[11px] text-[var(--muted)] inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[var(--muted)]" />
                Table Hours
              </span>
              <p className="font-display font-black text-lg sm:text-xl text-[var(--ink)] mt-0.5">
                {formatNumber(summary.totalHours)}h
              </p>
            </div>
          </div>

          {/* View Personal Profile Strip */}
          {sortedPlayersByCompPlays.length > 0 && (
            <div className="pt-3 border-t border-[var(--line)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  View Personal Profile
                </span>
                <span className="text-[11px] text-[var(--muted)]">
                  Tap any member for badges &amp; rivalries
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                {sortedPlayersByCompPlays.map(({ player, compPlays }) => (
                  <Link
                    key={player.id}
                    to={buildPublicSpectatorRoute(slug, { playerId: player.id })}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] hover:border-[var(--accent)]/50 transition-colors shrink-0 group"
                  >
                    <PlayerAvatar player={player} size="sm" />
                    <div className="min-w-0 leading-tight">
                      <span className="font-display font-bold text-xs text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors block whitespace-nowrap">
                        {player.name}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--muted)] tabular-nums block whitespace-nowrap">
                        {formatNumber(compPlays)}p
                      </span>
                    </div>
                    <ArrowUpRight className="w-3 h-3 text-[var(--muted)] group-hover:text-[var(--accent)] shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Editorial Year-in-Review Banner */}
        {latestRecapYear !== undefined && (
          <Link
            to={`/view/${encodeURIComponent(slug)}/recap/${latestRecapYear}`}
            className="group block rounded-3xl p-5 sm:p-6 bg-[var(--card)] hover:bg-[var(--card-2)]/75 border border-[var(--line)] hover:border-[var(--accent)]/50 shadow-xs transition-all"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>ANNUAL CHRONICLE · {latestRecapYear}</span>
                </p>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)] tracking-tight leading-snug group-hover:text-[var(--accent)] transition-colors lining-nums tabular-nums">
                  {latestRecapYear} in Review
                </h2>
                <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  Explore the 12-month rhythm, yearly awards, top rivalries, and player passports.
                </p>
              </div>
              <span className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] group-hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs sm:text-sm font-display font-bold whitespace-nowrap shrink-0 transition-colors shadow-xs">
                <span>View {latestRecapYear} Recap</span>
                <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </Link>
        )}

        {/* Leaderboard + 5 Group Crowns + H2H Comparison */}
        <StatsPlayersTab
          sessions={completedSessions}
          players={players}
          games={games}
          rawPlayersParam={h2hParam}
          initialH2hPlayerIds={initialH2hPlayerIds}
          onSelectedPlayerIdsChange={handleH2hChange}
          getPlayerHref={(playerId) => buildPublicSpectatorRoute(slug, { playerId })}
          readOnly
        />

        {/* Top Played Board Games (All-Time Top 5, Read-Only) */}
        {topGames.length > 0 && (
          <Card className="p-5 sm:p-6 space-y-4 bg-[var(--card)] border border-[var(--line)]">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[var(--ink)] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Top Played Board Games (All-Time)</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
              {topGames.map((g, idx) => (
                <div
                  key={g.id}
                  className="p-3 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex flex-col justify-between gap-2.5 h-full min-w-0 group"
                >
                  <GameCoverImage
                    game={{ name: g.name, image: g.image, thumbnail: g.thumbnail }}
                    fit="contain"
                    backdropBlur
                    className="w-full aspect-square rounded-xl border border-[var(--line)] bg-black/5 dark:bg-black/30"
                    imgClassName="p-2 rounded-lg drop-shadow-md transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackIconSize="w-8 h-8"
                  >
                    <span
                      className={cn(
                        'absolute top-2 left-2 z-10 pointer-events-none min-w-[26px] h-6 px-1.5 rounded-lg bg-black/75 backdrop-blur-sm border font-mono font-black text-[11px] leading-none inline-flex items-center justify-center shadow-sm tabular-nums',
                        idx < 3
                          ? 'border-amber-400/60 text-amber-300'
                          : 'border-white/25 text-slate-200'
                      )}
                    >
                      #{idx + 1}
                    </span>
                  </GameCoverImage>
                  <div className="min-w-0 flex flex-col justify-between flex-1 gap-1.5">
                    <h3
                      title={g.name}
                      className="font-display font-bold text-xs text-[var(--ink)] leading-snug line-clamp-2 min-h-[2rem]"
                    >
                      {g.name}
                    </h3>
                    <p className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {pluralize(g.count, 'play')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </PageTransition>
  );
};

export default PublicGroupPage;
