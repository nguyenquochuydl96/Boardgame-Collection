import React, { Suspense, lazy, useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Calendar,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Users,
  User,
  X,
  Check,
  RotateCcw,
  Sparkles,
  Play,
  Newspaper,
} from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { SessionCard } from '../components/session/SessionCard';
import { DraftSessionCard } from '../components/session/DraftSessionCard';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PlayerAvatar } from '../components/player/PlayerAvatar';
import { GameCoverImage } from '../components/game/GameCoverImage';
import { useSessionStore } from '../store/useSessionStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useGameStore } from '../store/useGameStore';
import {
  formatMonthYear,
  isDraftMatchingCompletedSession,
  formatNumber,
  toLocalCalendarDate,
  toLocalYearMonth,
} from '../lib/utils';
import { formatCalendarDateLabel, groupSessionsByLocalDay } from '../lib/dayDigestCard';
import { DRAFT_STORAGE_KEY, parseSessionDraft, removeDraftIfUnchanged } from '../lib/draftSafety';
import { PlaySession, SessionDraft, BoardGame } from '../types';
import { cn } from '../components/ui/cn';

const DayDigestShareModal = lazy(() => import('../components/session/DayDigestShareModal'));

const PAGE_SIZE = 30;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SessionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessions = useSessionStore((s) => s.sessions);
  const players = usePlayerStore((s) => s.players);
  const games = useGameStore((s) => s.games);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [playerMatchMode, setPlayerMatchMode] = useState<'or' | 'and'>('or');
  const [selectedGameIds, setSelectedGameIds] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<string[]>([]);
  const [selectedMonths, setSelectedMonths] = useState<number[]>([]);

  // Panel & UI States
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [activeFilterTab, setActiveFilterTab] = useState<'players' | 'games' | 'time'>('players');
  const [playerFilterSearch, setPlayerFilterSearch] = useState('');
  const [gameFilterSearch, setGameFilterSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [activeDraft, setActiveDraft] = useState<SessionDraft | null>(null);
  const [digestDateKey, setDigestDateKey] = useState<string | null>(null);

  const loadDraft = () => {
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

  useEffect(() => {
    loadDraft();
    window.addEventListener('storage', loadDraft);
    window.addEventListener('boardgame_draft_updated', loadDraft);
    return () => {
      window.removeEventListener('storage', loadDraft);
      window.removeEventListener('boardgame_draft_updated', loadDraft);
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

  // Sync from URL params on load (e.g. ?gameId=..., ?playerId=..., ?search=...)
  useEffect(() => {
    const urlSearch = searchParams.get('search');
    if (urlSearch && urlSearch !== searchQuery) {
      setSearchQuery(urlSearch);
    }

    const urlGameId = searchParams.get('gameId');
    if (urlGameId && !selectedGameIds.includes(urlGameId)) {
      setSelectedGameIds([urlGameId]);
      setIsFilterPanelOpen(true);
      setActiveFilterTab('games');
    }

    const urlPlayerId = searchParams.get('playerId');
    if (urlPlayerId && !selectedPlayerIds.includes(urlPlayerId)) {
      setSelectedPlayerIds([urlPlayerId]);
      setIsFilterPanelOpen(true);
      setActiveFilterTab('players');
    }
  }, [searchParams]);

  const playersById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  // Available games derived from sessions with play count and thumbnail
  const gamesWithPlays = useMemo(() => {
    const counts = new Map<string, { count: number; name: string; thumbnail?: string }>();
    const gameMap = new Map(games.map((g) => [g.id, g]));

    for (const s of sessions) {
      if (!s.gameId) continue;
      const existing = counts.get(s.gameId);
      if (existing) {
        existing.count++;
      } else {
        const storeGame = gameMap.get(s.gameId);
        counts.set(s.gameId, {
          count: 1,
          name: s.gameName || storeGame?.name || 'Boardgame',
          thumbnail: storeGame?.thumbnail,
        });
      }
    }

    return Array.from(counts.entries())
      .map(([id, info]) => ({
        id,
        name: info.name,
        plays: info.count,
        thumbnail: info.thumbnail,
      }))
      .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
  }, [sessions, games]);

  const gamesById = useMemo(() => {
    const map = new Map<string, BoardGame>();
    for (const g of games) {
      if (g.id) map.set(g.id, g);
    }
    return map;
  }, [games]);

  // Available years from session history (local timezone aware)
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const s of sessions) {
      const ym = toLocalYearMonth(s.datePlayed);
      if (ym) years.add(ym.year);
    }
    return Array.from(years).sort().reverse();
  }, [sessions]);

  // Filtered & Sorted Sessions (zero Date allocation sort & filter)
  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...sessions]
      .filter((s) => {
        // 1. Search Query (gameName, notes, location, playerName)
        if (query) {
          const matchGame = s.gameName?.toLowerCase().includes(query);
          const matchNotes = s.notes?.toLowerCase().includes(query);
          const matchLocation = s.location?.toLowerCase().includes(query);
          const matchPlayer = s.players?.some((p) =>
            p.playerName?.toLowerCase().includes(query)
          );
          if (!matchGame && !matchNotes && !matchLocation && !matchPlayer) {
            return false;
          }
        }

        // 2. Multi-Player Filter
        if (selectedPlayerIds.length > 0) {
          const sessionPlayerIds = s.players?.map((p) => p.playerId) || [];
          if (playerMatchMode === 'and') {
            const hasAll = selectedPlayerIds.every((pid) => sessionPlayerIds.includes(pid));
            if (!hasAll) return false;
          } else {
            const hasAny = selectedPlayerIds.some((pid) => sessionPlayerIds.includes(pid));
            if (!hasAny) return false;
          }
        }

        // 3. Multi-Game Filter
        if (selectedGameIds.length > 0) {
          if (!selectedGameIds.includes(s.gameId)) {
            return false;
          }
        }

        // 4. Multi-Year Filter (local timezone aware)
        if (selectedYears.length > 0) {
          const ym = toLocalYearMonth(s.datePlayed);
          if (!ym || !selectedYears.includes(ym.year)) {
            return false;
          }
        }

        // 5. Multi-Month Filter (1 to 12, local timezone aware)
        if (selectedMonths.length > 0) {
          const ym = toLocalYearMonth(s.datePlayed);
          if (!ym || !selectedMonths.includes(ym.month)) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => (b.datePlayed || '').localeCompare(a.datePlayed || ''));
  }, [
    sessions,
    searchQuery,
    selectedPlayerIds,
    playerMatchMode,
    selectedGameIds,
    selectedYears,
    selectedMonths,
  ]);

  // Windowed visible slice for 60 FPS performance
  const visibleSessions = useMemo(() => {
    return filteredSessions.slice(0, visibleCount);
  }, [filteredSessions, visibleCount]);

  const completedSessionsByDay = useMemo(
    () => groupSessionsByLocalDay(sessions, gamesById),
    [sessions, gamesById]
  );

  // Group visible sessions by Month, then sub-group by local calendar day for Play-Day Digest triggers
  const groupedByMonth = useMemo(() => {
    const groups: Array<{
      monthLabel: string;
      items: PlaySession[];
      dayBuckets: Array<{ dayKey: string; items: PlaySession[] }>;
    }> = [];
    for (const s of visibleSessions) {
      const label = formatMonthYear(s.datePlayed);
      const dayKey = toLocalCalendarDate(s.datePlayed) || 'unknown';
      let lastGroup = groups[groups.length - 1];
      if (!lastGroup || lastGroup.monthLabel !== label) {
        lastGroup = { monthLabel: label, items: [], dayBuckets: [] };
        groups.push(lastGroup);
      }
      lastGroup.items.push(s);
      const lastDay = lastGroup.dayBuckets[lastGroup.dayBuckets.length - 1];
      if (!lastDay || lastDay.dayKey !== dayKey) {
        lastGroup.dayBuckets.push({ dayKey, items: [s] });
      } else {
        lastDay.items.push(s);
      }
    }
    return groups;
  }, [visibleSessions]);

  const hasMore = visibleCount < filteredSessions.length;

  const handleLoadMore = () => {
    setVisibleCount((prev) => prev + PAGE_SIZE);
  };

  const activeFiltersCount =
    selectedPlayerIds.length +
    selectedGameIds.length +
    selectedYears.length +
    selectedMonths.length;

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedPlayerIds([]);
    setPlayerMatchMode('or');
    setSelectedGameIds([]);
    setSelectedYears([]);
    setSelectedMonths([]);
    setVisibleCount(PAGE_SIZE);
    searchParams.delete('gameId');
    searchParams.delete('playerId');
    searchParams.delete('search');
    setSearchParams(searchParams, { replace: true });
  };

  // Toggle Handlers
  const togglePlayer = (id: string) => {
    setSelectedPlayerIds((prev) => {
      const next = prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
      if (searchParams.get('playerId') === id) {
        searchParams.delete('playerId');
        setSearchParams(searchParams, { replace: true });
      }
      return next;
    });
    setVisibleCount(PAGE_SIZE);
  };

  const toggleGame = (id: string) => {
    setSelectedGameIds((prev) => {
      const next = prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id];
      if (searchParams.get('gameId') === id) {
        searchParams.delete('gameId');
        setSearchParams(searchParams, { replace: true });
      }
      return next;
    });
    setVisibleCount(PAGE_SIZE);
  };

  const toggleYear = (yr: string) => {
    setSelectedYears((prev) =>
      prev.includes(yr) ? prev.filter((y) => y !== yr) : [...prev, yr]
    );
    setVisibleCount(PAGE_SIZE);
  };

  const toggleMonth = (m: number) => {
    setSelectedMonths((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
    setVisibleCount(PAGE_SIZE);
  };

  // Filtered lists inside picker panels
  const filteredPlayersList = useMemo(() => {
    if (!playerFilterSearch.trim()) return players;
    const q = playerFilterSearch.toLowerCase();
    return players.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, playerFilterSearch]);

  const filteredGamesList = useMemo(() => {
    if (!gameFilterSearch.trim()) return gamesWithPlays;
    const q = gameFilterSearch.toLowerCase();
    return gamesWithPlays.filter((g) => g.name.toLowerCase().includes(q));
  }, [gamesWithPlays, gameFilterSearch]);

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--text-primary)]">
              Play Sessions History
            </h1>
            <p className="text-sm text-[var(--text-secondary)] tabular-nums">
              {formatNumber(sessions.length)} tabletop sessions logged with friends
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link to="/sessions/new">
              <Button variant="primary">
                <Plus className="w-4 h-4 mr-1.5" />
                New Session
              </Button>
            </Link>
          </div>
        </div>

        {/* Active Session in Progress / Draft Session Card */}
        {activeDraft && (
          <DraftSessionCard
            draft={activeDraft}
            onDiscard={handleDiscardDraft}
          />
        )}

        {/* Filter & Search Bar */}
        <div className="p-4 rounded-2xl bg-[var(--bg-card)]/90 border border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Search Input */}
            <div className="flex-1">
              <Input
                placeholder="Search by game, player, venue, notes..."
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  setVisibleCount(PAGE_SIZE);
                  if (!val && searchParams.has('search')) {
                    searchParams.delete('search');
                    setSearchParams(searchParams, { replace: true });
                  }
                }}
                leftIcon={<Search className="w-4 h-4 text-[var(--text-secondary)]" />}
              />
            </div>

            {/* Quick Trigger Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setIsFilterPanelOpen(true);
                  setActiveFilterTab('players');
                }}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border select-none',
                  selectedPlayerIds.length > 0
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-300'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Players</span>
                {selectedPlayerIds.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-[#161311] font-mono font-bold">
                    {formatNumber(selectedPlayerIds.length)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsFilterPanelOpen(true);
                  setActiveFilterTab('games');
                }}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border select-none',
                  selectedGameIds.length > 0
                    ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40 text-[var(--accent)]'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Games</span>
                {selectedGameIds.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-mono font-bold">
                    {formatNumber(selectedGameIds.length)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsFilterPanelOpen(true);
                  setActiveFilterTab('time');
                }}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border select-none',
                  selectedYears.length > 0 || selectedMonths.length > 0
                    ? 'bg-sky-500/20 border-sky-500/50 text-sky-700 dark:text-sky-300'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Date &amp; Time</span>
                {selectedYears.length + selectedMonths.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-sky-500 text-[#161311] font-mono font-bold">
                    {formatNumber(selectedYears.length + selectedMonths.length)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border select-none',
                  isFilterPanelOpen
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-transparent'
                    : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
                title="Toggle advanced filter drawer"
              >
                <Filter className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Filters</span>
                {isFilterPanelOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* EXPANDABLE MULTI-SELECT FILTER DRAWER */}
          {isFilterPanelOpen && (
            <div className="pt-3 border-t border-[var(--line)] space-y-4 animate-in fade-in duration-200">
              {/* Tab Navigation */}
              <div className="flex p-1 rounded-xl bg-[var(--card-2)] border border-[var(--line)] gap-1">
                <button
                  type="button"
                  onClick={() => setActiveFilterTab('players')}
                  className={cn(
                    'flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 select-none',
                    activeFilterTab === 'players'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-md'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  )}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>👥 Players ({formatNumber(selectedPlayerIds.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilterTab('games')}
                  className={cn(
                    'flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 select-none',
                    activeFilterTab === 'games'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-md'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  )}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>🎲 Games ({formatNumber(selectedGameIds.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilterTab('time')}
                  className={cn(
                    'flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 select-none',
                    activeFilterTab === 'time'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-md'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  )}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>📅 Period ({formatNumber(selectedYears.length + selectedMonths.length)})</span>
                </button>
              </div>

              {/* TAB 1: MULTI-PLAYER FILTER */}
              {activeFilterTab === 'players' && (
                <div className="space-y-3 bg-[var(--card)] p-3.5 rounded-xl border border-[var(--line)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    {/* Match Mode Toggle */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--muted)] font-medium">Match mode:</span>
                      <div className="flex p-0.5 rounded-lg bg-[var(--card-2)] border border-[var(--line)]">
                        <button
                          type="button"
                          onClick={() => setPlayerMatchMode('or')}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer',
                            playerMatchMode === 'or'
                              ? 'bg-amber-500 text-[#161311] shadow-sm'
                              : 'text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                          title="Sessions with any of the selected players"
                        >
                          Any (OR)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlayerMatchMode('and')}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer',
                            playerMatchMode === 'and'
                              ? 'bg-amber-500 text-[#161311] shadow-sm'
                              : 'text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                          title="Sessions where all selected players played together"
                        >
                          Together (AND)
                        </button>
                      </div>
                    </div>

                    {/* Quick Selection Actions */}
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerIds(players.map((p) => p.id))}
                        className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
                      >
                        Select All ({formatNumber(players.length)})
                      </button>
                      <span className="text-[var(--muted)]">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerIds([])}
                        className="text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {/* Player Search Input */}
                  <Input
                    placeholder="Search player name..."
                    value={playerFilterSearch}
                    onChange={(e) => setPlayerFilterSearch(e.target.value)}
                    className="text-xs py-1"
                  />

                  {/* Players Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                    {filteredPlayersList.map((p) => {
                      const isSelected = selectedPlayerIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          onClick={() => togglePlayer(p.id)}
                          className={cn(
                            'p-2 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer select-none text-left',
                            isSelected
                              ? 'bg-amber-500/15 border-amber-500/50 text-[var(--ink)] shadow-sm'
                              : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--line-2)]'
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PlayerAvatar player={p} size="sm" />
                            <span className="text-xs font-bold truncate text-[var(--ink)]">{p.name}</span>
                          </div>
                          <div
                            className={cn(
                              'w-4 h-4 rounded-md flex items-center justify-center shrink-0 text-[10px] font-bold',
                              isSelected
                                ? 'bg-amber-500 text-[#161311]'
                                : 'border border-[var(--line)]'
                            )}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: MULTI-GAME FILTER */}
              {activeFilterTab === 'games' && (
                <div className="space-y-3 bg-[var(--card)] p-3.5 rounded-xl border border-[var(--line)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs text-[var(--muted)]">
                      Select one or more played games:
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedGameIds(gamesWithPlays.slice(0, 10).map((g) => g.id))}
                        className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
                      >
                        Top 10 Popular
                      </button>
                      <span className="text-[var(--muted)]">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedGameIds(gamesWithPlays.map((g) => g.id))}
                        className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
                      >
                        Select All ({formatNumber(gamesWithPlays.length)})
                      </button>
                      <span className="text-[var(--muted)]">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedGameIds([])}
                        className="text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {/* Game Search Input */}
                  <Input
                    placeholder="Search game title..."
                    value={gameFilterSearch}
                    onChange={(e) => setGameFilterSearch(e.target.value)}
                    className="text-xs py-1"
                  />

                  {/* Games Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                    {filteredGamesList.map((g) => {
                      const isSelected = selectedGameIds.includes(g.id);
                      return (
                        <div
                          key={g.id}
                          onClick={() => toggleGame(g.id)}
                          className={cn(
                            'p-2 rounded-xl border flex items-center justify-between gap-2.5 transition-all cursor-pointer select-none text-left',
                            isSelected
                              ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40 text-[var(--ink)] shadow-xs'
                              : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--line-2)]'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <GameCoverImage
                              game={{ name: g.name, thumbnail: g.thumbnail }}
                              className="w-8 h-8 rounded-lg shrink-0 border border-[var(--line)]"
                              fallbackIconSize="text-sm"
                            />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold truncate text-[var(--ink)]">{g.name}</h4>
                              <p className="text-[10px] text-[var(--muted)] tabular-nums">
                                {formatNumber(g.plays)} {g.plays === 1 ? 'play' : 'plays'}
                              </p>
                            </div>
                          </div>
                          <div
                            className={cn(
                              'w-4 h-4 rounded-md flex items-center justify-center shrink-0 text-[10px] font-bold',
                              isSelected
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'border border-[var(--line)]'
                            )}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: MULTI-YEAR & MULTI-MONTH FILTER */}
              {activeFilterTab === 'time' && (
                <div className="space-y-4 bg-[var(--card)] p-3.5 rounded-xl border border-[var(--line)]">
                  {/* Years Section */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--ink)]">Filter by Year:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedYears([...availableYears])}
                          className="text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer"
                        >
                          All Years
                        </button>
                        <span className="text-[var(--muted)]">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedYears([])}
                          className="text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                        >
                          Clear Years
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {availableYears.map((yr) => {
                        const isSelected = selectedYears.includes(yr);
                        return (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => toggleYear(yr)}
                            className={cn(
                              'px-3 py-1.5 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer border select-none',
                              isSelected
                                ? 'bg-sky-500 text-[#161311] border-sky-400 shadow-sm'
                                : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                            )}
                          >
                            Year {yr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Months Section */}
                  <div className="space-y-2 pt-3 border-t border-[var(--line)]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--ink)]">Filter by Month:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}
                          className="text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer"
                        >
                          All 12 Months
                        </button>
                        <span className="text-[var(--muted)]">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedMonths([])}
                          className="text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                        >
                          Clear Months
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {MONTH_NAMES.map((mName, index) => {
                        const mNum = index + 1;
                        const isSelected = selectedMonths.includes(mNum);
                        return (
                          <button
                            key={mNum}
                            type="button"
                            onClick={() => toggleMonth(mNum)}
                            className={cn(
                              'py-1.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border select-none text-center',
                              isSelected
                                ? 'bg-sky-500 text-[#161311] border-sky-400 font-bold shadow-sm'
                                : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                            )}
                          >
                            {mName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ACTIVE FILTER CHIPS & SUMMARY BAR */}
          {(searchQuery || activeFiltersCount > 0) && (
            <div className="pt-2 border-t border-[var(--line)] space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--muted)] mr-1">
                  Filtering:
                </span>

                {/* Match Mode Pill */}
                {selectedPlayerIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPlayerMatchMode((m) => (m === 'or' ? 'and' : 'or'))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 cursor-pointer"
                    title="Toggle between Together (AND) and Any (OR)"
                  >
                    <span>Match: {playerMatchMode === 'and' ? 'Together (AND)' : 'Any (OR)'}</span>
                    <RotateCcw className="w-2.5 h-2.5 ml-0.5" />
                  </button>
                )}

                {/* Search Query Chip */}
                {searchQuery && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                    <span>🔍 "{searchQuery}"</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        if (searchParams.has('search')) {
                          searchParams.delete('search');
                          setSearchParams(searchParams, { replace: true });
                        }
                      }}
                      className="hover:text-[var(--ink)] ml-0.5 cursor-pointer"
                      title="Clear search filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {/* Player Chips */}
                {selectedPlayerIds.map((pid) => {
                  const p = playersById[pid];
                  return (
                    <span
                      key={pid}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                    >
                      <span>👥 {p ? p.name : 'Player'}</span>
                      <button
                        type="button"
                        onClick={() => togglePlayer(pid)}
                        className="hover:text-[var(--ink)] ml-0.5 cursor-pointer"
                        title="Remove player filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}

                {/* Game Chips */}
                {selectedGameIds.map((gid) => {
                  const g = gamesWithPlays.find((item) => item.id === gid);
                  return (
                    <span
                      key={gid}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30"
                    >
                      <span>🎲 {g ? g.name : 'Game'}</span>
                      <button
                        type="button"
                        onClick={() => toggleGame(gid)}
                        className="hover:text-[var(--ink)] ml-0.5 cursor-pointer"
                        title="Remove game filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}

                {/* Year Chips */}
                {selectedYears.map((yr) => (
                  <span
                    key={yr}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30"
                  >
                    <span>📅 {yr}</span>
                    <button
                      type="button"
                      onClick={() => toggleYear(yr)}
                      className="hover:text-[var(--ink)] ml-0.5 cursor-pointer"
                      title="Remove year filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

                {/* Month Chips */}
                {selectedMonths.map((mNum) => (
                  <span
                    key={mNum}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30"
                  >
                    <span>🗓️ {MONTH_NAMES[mNum - 1]}</span>
                    <button
                      type="button"
                      onClick={() => toggleMonth(mNum)}
                      className="hover:text-[var(--ink)] ml-0.5 cursor-pointer"
                      title="Remove month filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

                {/* Clear All Button */}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:text-rose-500 hover:underline cursor-pointer ml-auto"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear all filters</span>
                </button>
              </div>

              <div className="text-xs text-[var(--muted)]">
                Showing <strong className="text-[var(--ink)] font-bold">{formatNumber(filteredSessions.length)}</strong> of {formatNumber(sessions.length)} sessions
              </div>
            </div>
          )}
        </div>

        {/* Sessions List */}
        {groupedByMonth.length > 0 ? (
          <div className="space-y-8">
            {groupedByMonth.map((group) => (
              <section key={group.monthLabel} className="space-y-3">
                <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] lg:top-16 z-20 py-2 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--line)] inline-flex items-center gap-2 shadow-sm">
                  <Calendar className="w-4 h-4 text-[var(--accent)]" />
                  <h2 className="font-display font-bold text-sm text-[var(--ink)]">
                    {group.monthLabel}
                  </h2>
                  <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                    ({formatNumber(group.items.length)})
                  </span>
                </div>

                <div className="space-y-4">
                  {group.dayBuckets.map((dayBucket) => {
                    const eligibleCount =
                      dayBucket.dayKey !== 'unknown'
                        ? (completedSessionsByDay.get(dayBucket.dayKey)?.length ?? 0)
                        : 0;
                    const showDigestButton = eligibleCount >= 2;
                    return (
                      <div key={dayBucket.dayKey} className="space-y-2.5">
                        {showDigestButton && (
                          <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)] truncate">
                                {formatCalendarDateLabel(dayBucket.dayKey)}
                              </span>
                              <span className="text-[11px] font-mono text-[var(--muted)]/80 tabular-nums shrink-0">
                                · {formatNumber(eligibleCount)} plays
                              </span>
                            </div>
                            <button
                              type="button"
                              data-testid="day-digest-trigger"
                              data-date={dayBucket.dayKey}
                              onClick={() => setDigestDateKey(dayBucket.dayKey)}
                              className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                              title={`Create Play-Day Digest newspaper for ${formatCalendarDateLabel(dayBucket.dayKey)}`}
                            >
                              <Newspaper className="w-3.5 h-3.5 shrink-0" />
                              <span>Day Digest</span>
                            </button>
                          </div>
                        )}
                        <div className="space-y-3">
                          {dayBucket.items.map((session) => (
                            <SessionCard
                              key={session.id}
                              session={session}
                              playersById={playersById}
                              game={gamesById.get(session.gameId)}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Progressive Loading Controls */}
            {hasMore ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-card)]/80 border border-[var(--border-subtle)] text-center space-y-3">
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Showing {formatNumber(visibleSessions.length)} of {formatNumber(filteredSessions.length)} sessions
                </p>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleLoadMore}
                  className="mx-auto"
                >
                  <ChevronDown className="w-4 h-4 mr-1.5" />
                  Load 30 More Sessions
                </Button>
              </div>
            ) : (
              filteredSessions.length > PAGE_SIZE && (
                <p className="text-center text-xs text-[var(--text-muted)] py-4">
                  All {formatNumber(filteredSessions.length)} sessions displayed
                </p>
              )
            )}
          </div>
        ) : (
          /* Empty State */
          <div className="py-16 px-4 text-center rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] max-w-lg mx-auto space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-[image:var(--gradient-hero)] flex items-center justify-center text-3xl mx-auto shadow-xl shadow-[var(--accent-glow)]">
              🎲
            </div>
            <div className="space-y-1">
              <h2 className="font-display font-bold text-xl text-[var(--text-primary)]">
                No sessions found
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {searchQuery || activeFiltersCount > 0
                  ? 'No play sessions match your current filters.'
                  : 'No play sessions recorded yet. Start logging your first tabletop game night!'}
              </p>
            </div>
            {searchQuery || activeFiltersCount > 0 ? (
              <Button variant="secondary" onClick={handleResetFilters}>
                Reset Filters
              </Button>
            ) : (
              <p className="text-xs font-semibold text-[var(--text-muted)]">
                Use New Session to record your first game night.
              </p>
            )}
          </div>
        )}

        {/* Floating Action Button (FAB) */}
        <Link
          to="/sessions/new"
          aria-label="New Session"
          className="fixed right-5 bottom-20 lg:bottom-8 z-30 min-h-[52px] px-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] font-display font-extrabold text-sm shadow-xl shadow-[var(--accent)]/20 inline-flex items-center gap-2 hover:scale-105 active:scale-95 transition-transform"
        >
          <Plus className="w-5 h-5" />
          <span>New Session</span>
        </Link>

        {digestDateKey && (
          <Suspense fallback={null}>
            <DayDigestShareModal
              isOpen={true}
              dateKey={digestDateKey}
              onClose={() => setDigestDateKey(null)}
            />
          </Suspense>
        )}
      </div>
    </PageTransition>
  );
};

export default SessionsPage;
