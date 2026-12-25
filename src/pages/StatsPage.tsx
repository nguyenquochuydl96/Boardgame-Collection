import React, { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Dices,
  Users,
  MapPin,
  Calendar,
  Share2,
  Check,
  Sparkles,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { cn } from '../components/ui/cn';
import { useGameStore } from '../store/useGameStore';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSyncStore } from '../store/useSyncStore';
import {
  DEFAULT_PUBLIC_SLUG,
  buildPublicSpectatorUrl,
} from '../lib/publicSnapshot';
import { getTotalPlayHours, formatNumber, isCompletedResultSession, toLocalYearMonth } from '../lib/utils';
import {
  parseStatsTabParam,
  serializeStatsTabParam,
  type StatsTab,
} from '../lib/statsNavigation';
import { getAvailableRecapYears } from '../lib/yearRecap';

import { StatsOverviewTab } from '../components/stats/StatsOverviewTab';
import { StatsYearsTab } from '../components/stats/StatsYearsTab';
import { StatsLocationsTab } from '../components/stats/StatsLocationsTab';
import { StatsPlayersTab } from '../components/stats/StatsPlayersTab';
import { StatsByGameTab } from '../components/stats/StatsByGameTab';

export const StatsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const games = useGameStore((s) => s.games);
  const sessions = useSessionStore((s) => s.sessions);
  const players = usePlayerStore((s) => s.players);
  const publicSlug = useSyncStore((s) => s.publicSlug);
  const [copiedGroupShareLink, setCopiedGroupShareLink] = useState(false);

  const activeTab = useMemo<StatsTab>(
    () => parseStatsTabParam(searchParams.get('tab')),
    [searchParams]
  );
  const rawPlayersParam = searchParams.get('players');

  const handleTabChange = useCallback(
    (nextTab: StatsTab) => {
      const nextParams = new URLSearchParams(searchParams);
      if (nextTab === 'overview') {
        nextParams.delete('tab');
      } else {
        nextParams.set('tab', serializeStatsTabParam(nextTab));
      }
      if (nextTab !== 'by_player') {
        nextParams.delete('players');
      }
      setSearchParams(nextParams);
    },
    [searchParams, setSearchParams]
  );

  const handleComparisonPlayersChange = useCallback(
    (ids: string[]) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', serializeStatsTabParam('by_player'));
          if (ids.length > 0) {
            next.set('players', ids.join(','));
          } else {
            next.delete('players');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const completedSessions = useMemo(
    () => sessions.filter((s) => isCompletedResultSession(s)),
    [sessions]
  );

  // Available unique years from completed sessions (local timezone aware, matches Public View)
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    completedSessions.forEach((s) => {
      const ym = toLocalYearMonth(s.datePlayed);
      if (ym) set.add(ym.year);
    });
    return Array.from(set).sort().reverse();
  }, [completedSessions]);

  const latestRecapYear = useMemo(
    () => getAvailableRecapYears(completedSessions)[0],
    [completedSessions]
  );

  // Total play time in hours across completed sessions (unified with HomePage & Public View)
  const totalHoursPlayed = useMemo(() => getTotalPlayHours(completedSessions), [completedSessions]);

  return (
    <PageTransition>
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Page Title & Subtitle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--ink)] flex items-center gap-2.5">
              <span>📈</span>
              Advanced Statistics &amp; Insights
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
              Comprehensive breakdown of H-Index, game records, favorite venues, and player rivalries
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="text-xs font-mono px-3 py-1.5 rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-[var(--accent)] font-semibold w-fit">
              Total: <strong>{formatNumber(completedSessions.length)}</strong> {completedSessions.length === 1 ? 'session' : 'sessions'} · <strong>{formatNumber(totalHoursPlayed)}h</strong> played
            </div>

            {latestRecapYear !== undefined && (
              <Link
                to={`/recap/${latestRecapYear}`}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-bold transition-all active:scale-95 shadow-xs whitespace-nowrap"
                title={`Open ${latestRecapYear} Year-in-Review`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{latestRecapYear} Recap</span>
              </Link>
            )}

            <button
              type="button"
              onClick={async () => {
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
                const url = buildPublicSpectatorUrl(publicSlug || DEFAULT_PUBLIC_SLUG, {
                  origin,
                  pathname,
                });
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedGroupShareLink(true);
                  setTimeout(() => setCopiedGroupShareLink(false), 2500);
                } catch {}
              }}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] border border-[var(--line)] text-xs font-bold transition-all active:scale-95 shadow-xs cursor-pointer"
              title="Copy read-only public group board link"
            >
              {copiedGroupShareLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--good)] shrink-0" />
                  <span className="text-[var(--good)]">Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span>Share Group Board</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile uses a full-width selector so no tab label is cropped; desktop keeps direct tabs. */}
        <label className="sm:hidden block">
          <span className="sr-only">Statistics section</span>
          <select
            value={activeTab}
            onChange={(event) => handleTabChange(event.target.value as StatsTab)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-sm font-bold text-[var(--ink)]"
          >
            <option value="overview">Overview & H-Index</option>
            <option value="years">Years & Trends</option>
            <option value="locations">Venues & Locations</option>
            <option value="by_player">Leaderboard & Rivalries</option>
            <option value="by_game">Game Breakdown</option>
          </select>
        </label>
        <div
          role="tablist"
          className="hidden sm:flex p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] max-w-full overflow-x-auto gap-1 snap-x snap-mandatory [scrollbar-width:thin]"
        >
          {[
            { id: 'overview', label: 'Overview & H-Index', icon: BarChart3, iconColor: 'text-[var(--accent)]' },
            { id: 'years', label: 'Years & Trends', icon: Calendar, iconColor: 'text-amber-500' },
            { id: 'locations', label: 'Venues & Locations', icon: MapPin, iconColor: 'text-rose-500' },
            { id: 'by_player', label: 'Leaderboard & Rivalries', icon: Users, iconColor: 'text-cyan-600 dark:text-cyan-400' },
            { id: 'by_game', label: 'Game Breakdown', icon: Dices, iconColor: 'text-[var(--accent)]' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.id as StatsTab)}
                className={cn(
                  'min-h-[40px] px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 snap-start select-none active:scale-95',
                  isActive
                    ? 'bg-[#231F1D] text-white dark:bg-[#F4EFE6] dark:text-[#161311] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-2)]'
                )}
              >
                <Icon className={cn('w-4 h-4 shrink-0', isActive ? 'text-current' : tab.iconColor)} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Lazy-mounted tab contents: Only compute & render when active */}
        {activeTab === 'overview' && (
          <StatsOverviewTab
            sessions={completedSessions}
            games={games}
            players={players}
          />
        )}

        {activeTab === 'years' && (
          <StatsYearsTab
            sessions={completedSessions}
            availableYears={availableYears}
          />
        )}

        {activeTab === 'locations' && (
          <StatsLocationsTab
            sessions={completedSessions}
            players={players}
          />
        )}

        {activeTab === 'by_player' && (
          <StatsPlayersTab
            sessions={completedSessions}
            players={players}
            rawPlayersParam={rawPlayersParam}
            onSelectedPlayerIdsChange={handleComparisonPlayersChange}
          />
        )}

        {activeTab === 'by_game' && (
          <StatsByGameTab
            sessions={completedSessions}
            games={games}
            initialGameId={games[0]?.id}
          />
        )}
      </div>
    </PageTransition>
  );
};

export default StatsPage;
