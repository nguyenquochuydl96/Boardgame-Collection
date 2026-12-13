import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Swords, Trophy } from 'lucide-react';
import { Card } from '../ui/Card';
import { PlayerChip } from '../player/PlayerChip';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { PlayerLeaderboardSection } from '../dashboard/PlayerLeaderboardSection';
import { GroupCrownsSection } from '../achievements/GroupCrownsSection';
import { HeadToHeadFormStrip } from '../player/RivalrySpotlightSection';
import {
  calculateHeadToHead,
  DEFAULT_RECORD_SCOPE,
  filterSessionsByRecordScope,
  formatCount,
  formatNumber,
  pluralize,
} from '../../lib/utils';
import { getHeadToHeadPairRecord } from '../../lib/playerMetrics';
import { getCachedAchievementsSnapshot } from '../../lib/achievementsCache';
import {
  parseStatsPlayerIdsParam,
  resolveComparisonPlayerIds,
} from '../../lib/statsNavigation';
import { useGameStore } from '../../store/useGameStore';
import { BoardGame, PlaySession, Player } from '../../types';

interface StatsPlayersTabProps {
  sessions: PlaySession[];
  players: Player[];
  games?: BoardGame[];
  rawPlayersParam?: string | null;
  initialH2hPlayerIds?: string[];
  onSelectedPlayerIdsChange?: (ids: string[]) => void;
  getPlayerHref?: (playerId: string) => string;
  readOnly?: boolean;
}

export const StatsPlayersTab: React.FC<StatsPlayersTabProps> = React.memo(
  ({
    sessions,
    players,
    games: gamesProp,
    rawPlayersParam,
    initialH2hPlayerIds,
    onSelectedPlayerIdsChange,
    getPlayerHref,
    readOnly = false,
  }) => {
    const storeGames = useGameStore((s) => s.games);
    const games = gamesProp ?? storeGames;
    const effectiveRawPlayersParam =
      rawPlayersParam ??
      (initialH2hPlayerIds && initialH2hPlayerIds.length > 0
        ? initialH2hPlayerIds.join(',')
        : null);
    const gamesById = useMemo(
      () => new Map(games.map((g) => [g.id, g])),
      [games]
    );
    const playersById = useMemo(
      () => new Map(players.map((p) => [p.id, p])),
      [players]
    );

    // Sort roster by competitive play count descending (tie-break by name A-Z)
    // so core members always appear first in H2H chips and default selection
    const sortedPlayers = useMemo(() => {
      const compCounts = new Map<string, number>();
      const competitiveSessions = filterSessionsByRecordScope(
        sessions,
        DEFAULT_RECORD_SCOPE,
        gamesById
      );
      for (const s of competitiveSessions) {
        if (!Array.isArray(s.players)) continue;
        const seen = new Set<string>();
        for (const p of s.players) {
          if (!p?.playerId || seen.has(p.playerId)) continue;
          seen.add(p.playerId);
          compCounts.set(p.playerId, (compCounts.get(p.playerId) ?? 0) + 1);
        }
      }
      return [...players].sort((a, b) => {
        const diff = (compCounts.get(b.id) ?? 0) - (compCounts.get(a.id) ?? 0);
        if (diff !== 0) return diff;
        const nameCmp = a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
        if (nameCmp !== 0) return nameCmp;
        return a.id.localeCompare(b.id);
      });
    }, [players, sessions, gamesById]);

    const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(() =>
      resolveComparisonPlayerIds(effectiveRawPlayersParam, sortedPlayers).selectedIds
    );
    const hasAutoInitializedRef = useRef(sortedPlayers.length > 0);
    const hasAppliedSessionOrderDefaultRef = useRef(
      sortedPlayers.length > 0 && sessions.length > 0
    );
    const hasUserInteractedRef = useRef(false);
    const lastLocalSyncedParamRef = useRef<string | null>(null);
    const lastScrolledParamRef = useRef<string | null>(null);
    const h2hSectionRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      if (sortedPlayers.length === 0) return;

      const validIds = new Set(sortedPlayers.map((p) => p.id));
      const parsedFromUrl = parseStatsPlayerIdsParam(effectiveRawPlayersParam, validIds);
      const normalizedRaw = effectiveRawPlayersParam ?? '';

      if (parsedFromUrl.length > 0) {
        hasAutoInitializedRef.current = true;
        hasAppliedSessionOrderDefaultRef.current = true;
        setSelectedPlayerIds((prev) =>
          prev.length === parsedFromUrl.length &&
          prev.every((id, idx) => id === parsedFromUrl[idx])
            ? prev
            : parsedFromUrl
        );

        // Scroll H2H card into view when arriving from an external deep-link
        // (e.g., Player Detail "Compare H2H" or Rivalry Spotlight "H2H"),
        // without jumping when the user is clicking chips locally on this page.
        if (
          normalizedRaw !== lastLocalSyncedParamRef.current &&
          normalizedRaw !== lastScrolledParamRef.current
        ) {
          lastScrolledParamRef.current = normalizedRaw;
          requestAnimationFrame(() => {
            h2hSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
        return;
      }

      setSelectedPlayerIds((prev) => {
        const filtered = prev.filter((id) => validIds.has(id));
        if (!hasAutoInitializedRef.current) {
          hasAutoInitializedRef.current = true;
          if (sessions.length > 0) {
            hasAppliedSessionOrderDefaultRef.current = true;
          }
          return sortedPlayers.slice(0, 2).map((p) => p.id);
        }
        if (
          !hasUserInteractedRef.current &&
          !hasAppliedSessionOrderDefaultRef.current &&
          sessions.length > 0
        ) {
          hasAppliedSessionOrderDefaultRef.current = true;
          return sortedPlayers.slice(0, 2).map((p) => p.id);
        }
        if (filtered.length !== prev.length) {
          return filtered;
        }
        return prev;
      });
    }, [sortedPlayers, effectiveRawPlayersParam, sessions.length]);

    const togglePlayerSelection = (id: string) => {
      hasAutoInitializedRef.current = true;
      hasUserInteractedRef.current = true;
      const next = selectedPlayerIds.includes(id)
        ? selectedPlayerIds.filter((x) => x !== id)
        : [...selectedPlayerIds, id];
      lastLocalSyncedParamRef.current = next.join(',');
      setSelectedPlayerIds(next);
      onSelectedPlayerIdsChange?.(next);
    };

    const activeComparisonPlayers = useMemo(
      () =>
        selectedPlayerIds
          .map((id) => playersById.get(id))
          .filter((p): p is Player => Boolean(p)),
      [playersById, selectedPlayerIds]
    );

    const headToHead = useMemo(
      () => calculateHeadToHead(activeComparisonPlayers, sessions, DEFAULT_RECORD_SCOPE, gamesById),
      [activeComparisonPlayers, sessions, gamesById]
    );

    const directPairRecord = useMemo(() => {
      if (activeComparisonPlayers.length !== 2) return null;
      return getHeadToHeadPairRecord(
        activeComparisonPlayers[0].id,
        activeComparisonPlayers[1].id,
        sessions,
        players,
        gamesById
      );
    }, [activeComparisonPlayers, sessions, players, gamesById]);

    const achievementsSnapshot = useMemo(
      () => getCachedAchievementsSnapshot(sessions, games, players),
      [sessions, games, players]
    );

    return (
      <div className="space-y-6">
        {/* MULTI-DIMENSIONAL PLAYER LEADERBOARDS (POSITIVE & NEGATIVE) */}
        <PlayerLeaderboardSection
          players={players}
          sessions={sessions}
          games={games}
          getPlayerHref={getPlayerHref}
          readOnly={readOnly}
        />

        {/* REIGNING GROUP CROWNS (5 ACTIVE TITLES) */}
        <GroupCrownsSection
          crowns={achievementsSnapshot.crowns}
          players={players}
          getPlayerHref={getPlayerHref}
        />

        {/* HEAD-TO-HEAD COMPARISON SECTION */}
        <div id="h2h-comparison" ref={h2hSectionRef} className="scroll-mt-20">
        <Card className="p-6 space-y-6 bg-[var(--card)] border border-[var(--line)]">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Head-to-Head Comparison
              </h2>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Competitive sessions by default — select 2 or more players to compare shared-table records
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {sortedPlayers.map((p) => (
                <PlayerChip
                  key={p.id}
                  player={p}
                  selected={selectedPlayerIds.includes(p.id)}
                  onClick={() => togglePlayerSelection(p.id)}
                />
              ))}
            </div>
          </div>

          {activeComparisonPlayers.length < 2 ? (
            <div className="p-8 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] text-center">
              <p className="text-sm text-[var(--muted)]">
                Please select at least 2 players above to compare head-to-head records.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Swords className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span className="font-display font-bold text-sm text-[var(--ink)]">
                    Shared Sessions Played
                  </span>
                </div>
                <span className="font-mono font-black text-xl sm:text-2xl text-cyan-700 dark:text-cyan-400 tabular-nums whitespace-nowrap shrink-0">
                  {pluralize(headToHead.sharedSessionsCount, 'play')}
                </span>
              </div>

              {/* Direct 1v1 Head-to-Head Table Matchup & Last 5 Form */}
              {directPairRecord && activeComparisonPlayers.length === 2 && (
                <div className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                      Direct Table Matchup ({activeComparisonPlayers[0].name} vs {activeComparisonPlayers[1].name})
                    </div>
                    <div className="font-mono font-black text-base text-[var(--ink)] tabular-nums">
                      {formatNumber(directPairRecord.wins)} – {formatNumber(directPairRecord.losses)}
                      {directPairRecord.ties > 0 && (
                        <span className="text-xs font-semibold text-[var(--muted)] ml-1.5">
                          ({formatCount(directPairRecord.ties, 'tie')})
                        </span>
                      )}
                    </div>
                  </div>
                  <HeadToHeadFormStrip
                    form={directPairRecord.recentForm}
                    opponentName={activeComparisonPlayers[1].name}
                    compact
                  />
                </div>
              )}

              {/* Head-to-Head Summary Table */}
              <div className="overflow-x-auto rounded-2xl border border-[var(--line)]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--card-2)] text-xs text-[var(--muted)]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Player</th>
                      <th className="py-3 px-4 font-semibold text-right">Shared Wins</th>
                      <th className="py-3 px-4 font-semibold text-right">Win Rate (%)</th>
                      <th className="py-3 px-4 font-semibold text-right">High Score</th>
                      <th className="py-3 px-4 font-semibold text-right">Low Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)] bg-[var(--card)] tabular-nums">
                    {headToHead.playerStats.map((st) => (
                      <tr key={st.player.id}>
                        <td className="py-3 px-4 font-display font-bold text-[var(--ink)]">
                          <div className="flex items-center gap-2">
                            <PlayerAvatar player={st.player} size="sm" />
                            <span>{st.player.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                          {formatNumber(st.winsInShared)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[var(--good)]">
                          {st.winRateInShared}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--ink)]">
                          {st.highestScore !== null ? formatNumber(st.highestScore) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--muted)]">
                          {st.lowestScore !== null ? formatNumber(st.lowestScore) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Per-Game Win Breakdown */}
              {headToHead.perGameBreakdown.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Per-Game Shared Record
                  </h3>
                  <div className="overflow-x-auto rounded-2xl border border-[var(--line)] max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--card-2)] text-[var(--muted)] sticky top-0">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Board Game</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Shared Plays</th>
                          {activeComparisonPlayers.map((p) => (
                            <th key={p.id} className="py-2.5 px-3 font-semibold text-right">
                              {p.name} Wins
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)] bg-[var(--card)] tabular-nums">
                        {headToHead.perGameBreakdown.map((row) => (
                          <tr key={row.gameId}>
                            <td className="py-2.5 px-4 font-bold text-[var(--ink)]">{row.gameName}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-[var(--muted)]">
                              {formatNumber(row.plays)}
                            </td>
                            {activeComparisonPlayers.map((p) => {
                              const w = row.winsByPlayerId[p.id] || 0;
                              return (
                                <td key={p.id} className="py-2.5 px-3 text-right font-mono text-[var(--ink)]">
                                  {w > 0 ? (
                                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                                      <Trophy className="w-3 h-3" />
                                      {formatNumber(w)}
                                    </span>
                                  ) : (
                                    '0'
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
        </div>
      </div>
    );
  }
);
