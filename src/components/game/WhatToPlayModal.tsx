import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Ban,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Flame,
  Package,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trophy,
  Undo2,
  Users,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { useGameStore } from '../../store/useGameStore';
import { useSessionStore } from '../../store/useSessionStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { BoardGame, Player, PlaySession } from '../../types';
import { formatPlayerRange, formatNumber } from '../../lib/utils';
import { playTickSound, playFanfareSound, triggerConfetti } from '../../lib/soundEffects';
import {
  VIBE_CONFIG,
  applySmartDefaultGates,
  buildCrewHabitProfile,
  buildWeightedVetoPool,
  computeCrewTasteProfile,
  computeGameMetrics,
  countDustyGames,
  countDustyPlayedGames,
  countUnplayedGames,
  filterWhatToPlayGames,
  formatPlayHistoryBadge,
  formatWhatToPlayShareText,
  getCompletedWhatToPlaySessions,
  getGameVibe,
  pickWeightedCandidate,
  scoreWhatToPlayCandidates,
  type AppliedSmartGates,
  type CrewHabitProfile,
  type DurationFilter,
  type FreshnessFilter,
  type GamePlayMetrics,
  type GameVibe,
  type PickerFlowMode,
  type PlayerCountFilter,
  type ScoredGameCandidate,
  type VibeFilter,
} from '../../lib/whatToPlay';
import { GameCoverImage } from './GameCoverImage';
import { cn } from '../ui/cn';

// Re-export pure helpers/types for backwards compatibility with any existing imports
export {
  VIBE_CONFIG,
  applySmartDefaultGates,
  buildCrewHabitProfile,
  buildWeightedVetoPool,
  computeCrewTasteProfile,
  computeGameMetrics,
  countDustyGames,
  countDustyPlayedGames,
  countUnplayedGames,
  filterWhatToPlayGames,
  formatPlayHistoryBadge,
  formatWhatToPlayShareText,
  getGameVibe,
  pickWeightedCandidate,
  scoreWhatToPlayCandidates,
};
export type {
  AppliedSmartGates,
  CrewHabitProfile,
  DurationFilter,
  FreshnessFilter,
  GamePlayMetrics,
  GameVibe,
  PickerFlowMode,
  PlayerCountFilter,
  ScoredGameCandidate,
  VibeFilter,
};

export interface WhatToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  games?: BoardGame[];
  sessions?: PlaySession[];
  players?: Player[];
  readOnly?: boolean;
  groupName?: string;
}

const DURATION_OPTIONS: ReadonlyArray<{ id: DurationFilter; label: string; shortLabel: string }> = [
  { id: 'any', label: 'Any', shortLabel: 'Any' },
  { id: 'quick', label: '< 30m', shortLabel: '<30m' },
  { id: 'medium', label: '30–60m', shortLabel: '30–60m' },
  { id: 'long', label: '1–2h', shortLabel: '1–2h' },
  { id: 'epic', label: '2h+', shortLabel: '2h+' },
];

const PLAYER_COUNT_OPTIONS: ReadonlyArray<{ id: PlayerCountFilter; label: string }> = [
  { id: 'any', label: 'Any' },
  { id: '1', label: '1P' },
  { id: '2', label: '2P' },
  { id: '3', label: '3P' },
  { id: '4', label: '4P' },
  { id: '5+', label: '5+' },
];

const VIBE_OPTIONS: ReadonlyArray<{ id: VibeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'light', label: 'Light' },
  { id: 'mid', label: 'Mid' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'coop', label: 'Co-op' },
];

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea fallback
  }

  try {
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    }
  } catch {
    return false;
  }
  return false;
}

function playerCountForCrewSize(size: number): PlayerCountFilter {
  if (size <= 0) return 'any';
  if (size === 1) return '1';
  if (size === 2) return '2';
  if (size === 3) return '3';
  if (size === 4) return '4';
  return '5+';
}

interface InnerProps {
  isOpen: boolean;
  onClose: () => void;
  games: BoardGame[];
  sessions: PlaySession[];
  players: Player[];
  readOnly: boolean;
  groupName?: string;
}

const WhatToPlayModalInner: React.FC<InnerProps> = ({
  isOpen,
  onClose,
  games,
  sessions,
  players,
  readOnly,
  groupName,
}) => {
  const navigate = useNavigate();

  // Mode & Collapsible Filter Drawer (default closed for instant mobile visibility)
  const [mode, setMode] = useState<PickerFlowMode>('quick');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Filters
  const [shelfOnly, setShelfOnly] = useState(true);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [playerCountFilter, setPlayerCountFilter] = useState<PlayerCountFilter>('any');
  const [playerCountLockedByUser, setPlayerCountLockedByUser] = useState(false);
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('any');
  const [vibeFilter, setVibeFilter] = useState<VibeFilter>('all');
  const [freshnessFilter, setFreshnessFilter] = useState<FreshnessFilter>('smart');

  // Quick Pick (Shuffle Bag) & Table Veto states
  const [quickPickId, setQuickPickId] = useState<string | null>(null);
  const [seenQuickIds, setSeenQuickIds] = useState<string[]>([]);
  const [vetoPoolIds, setVetoPoolIds] = useState<string[]>([]);
  const [vetoedIds, setVetoedIds] = useState<string[]>([]);
  const [recentlyVetoedIds, setRecentlyVetoedIds] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const prevIsOpenRef = useRef(false);
  const lastQuickSigRef = useRef('');
  const lastVetoSigRef = useRef('');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Memoized analytics pipeline (0 lag on 1,400+ sessions)
  const completedSessions = useMemo(
    () => getCompletedWhatToPlaySessions(sessions),
    [sessions]
  );

  const metricsMap = useMemo(
    () => computeGameMetrics(games, completedSessions),
    [games, completedSessions]
  );

  const vibeMap = useMemo(() => {
    const map: Record<string, GameVibe> = {};
    for (let i = 0; i < games.length; i += 1) {
      map[games[i].id] = getGameVibe(games[i]);
    }
    return map;
  }, [games]);

  const topPlayers = useMemo(() => {
    if (players.length === 0) return [];
    const playCounts = new Map<string, number>();
    for (const s of completedSessions) {
      if (!Array.isArray(s.players)) continue;
      const seen = new Set<string>();
      for (const p of s.players) {
        if (!p?.playerId || seen.has(p.playerId)) continue;
        seen.add(p.playerId);
        playCounts.set(p.playerId, (playCounts.get(p.playerId) ?? 0) + 1);
      }
    }
    return [...players]
      .sort((a, b) => {
        const diff = (playCounts.get(b.id) ?? 0) - (playCounts.get(a.id) ?? 0);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
      })
      .slice(0, 10);
  }, [players, completedSessions]);

  const unplayedCount = useMemo(
    () => countUnplayedGames(games, shelfOnly, metricsMap),
    [games, shelfOnly, metricsMap]
  );

  const dustyCount = useMemo(
    () => countDustyPlayedGames(games, shelfOnly, metricsMap),
    [games, shelfOnly, metricsMap]
  );

  const filteredGames = useMemo(
    () =>
      filterWhatToPlayGames(games, {
        shelfOnly,
        playerCountFilter,
        durationFilter,
        vibeFilter,
        freshnessFilter,
        gameMetricsMap: metricsMap,
        vibeMap,
      }),
    [games, shelfOnly, playerCountFilter, durationFilter, vibeFilter, freshnessFilter, metricsMap, vibeMap]
  );

  const habitProfile = useMemo(
    () => buildCrewHabitProfile(games, completedSessions, vibeMap, selectedPlayerIds),
    [games, completedSessions, vibeMap, selectedPlayerIds]
  );

  const { games: gatedGames, appliedSmartGates } = useMemo(
    () =>
      applySmartDefaultGates(filteredGames, habitProfile, {
        freshnessFilter,
        playerCountFilter,
        durationFilter,
        vibeFilter,
        selectedPlayerIds,
        vibeMap,
      }),
    [
      filteredGames,
      habitProfile,
      freshnessFilter,
      playerCountFilter,
      durationFilter,
      vibeFilter,
      selectedPlayerIds,
      vibeMap,
    ]
  );

  const tasteProfile = useMemo(
    () => computeCrewTasteProfile(games, completedSessions, selectedPlayerIds, vibeMap),
    [games, completedSessions, selectedPlayerIds, vibeMap]
  );

  const scoredCandidates = useMemo(
    () =>
      scoreWhatToPlayCandidates(
        gatedGames,
        games,
        completedSessions,
        players,
        metricsMap,
        {
          selectedPlayerIds,
          playerCountFilter,
          durationFilter,
          vibeFilter,
          freshnessFilter,
          vibeMap,
          tasteProfile,
          habitProfile,
          applySmartGates: false,
        }
      ),
    [
      gatedGames,
      games,
      completedSessions,
      players,
      metricsMap,
      selectedPlayerIds,
      playerCountFilter,
      durationFilter,
      vibeFilter,
      freshnessFilter,
      vibeMap,
      tasteProfile,
      habitProfile,
    ]
  );

  const scoredById = useMemo(
    () => new Map(scoredCandidates.map((c) => [c.game.id, c])),
    [scoredCandidates]
  );

  // Stable signature locks Veto & Quick Pick against background Cloud Sync array reference churn
  const filterSignature = useMemo(() => {
    const ids = scoredCandidates
      .map((c) => c.game.id)
      .sort()
      .join(',');
    const crewKey = [...selectedPlayerIds].sort().join(',');
    return `${shelfOnly}|${playerCountFilter}|${durationFilter}|${vibeFilter}|${freshnessFilter}|${crewKey}|${ids}`;
  }, [
    scoredCandidates,
    shelfOnly,
    playerCountFilter,
    durationFilter,
    vibeFilter,
    freshnessFilter,
    selectedPlayerIds,
  ]);

  const seedQuickPick = useCallback((list: ScoredGameCandidate[]) => {
    const first = pickWeightedCandidate(list, []);
    if (!first) {
      setQuickPickId(null);
      setSeenQuickIds([]);
      return;
    }
    setQuickPickId(first.game.id);
    setSeenQuickIds([first.game.id]);
  }, []);

  const seedVetoPool = useCallback(
    (list: ScoredGameCandidate[], avoidIds: readonly string[] = []) => {
      if (list.length < 2) {
        setVetoPoolIds(list.map((c) => c.game.id));
        setVetoedIds([]);
        return;
      }
      const poolSize = Math.min(5, Math.max(2, list.length));
      const picked = buildWeightedVetoPool(list, poolSize, avoidIds);
      setVetoPoolIds(picked.map((c) => c.game.id));
      setVetoedIds([]);
    },
    []
  );

  // Sync only when modal freshly opens OR filterSignature genuinely changes
  useEffect(() => {
    if (!isOpen) {
      prevIsOpenRef.current = false;
      return;
    }

    const freshlyOpened = !prevIsOpenRef.current;
    prevIsOpenRef.current = true;

    if (freshlyOpened) {
      setFiltersOpen(false);
      setCopiedKey(null);
      setRecentlyVetoedIds([]);
      seedQuickPick(scoredCandidates);
      seedVetoPool(scoredCandidates, []);
      lastQuickSigRef.current = filterSignature;
      lastVetoSigRef.current = filterSignature;
      return;
    }

    if (lastQuickSigRef.current !== filterSignature) {
      seedQuickPick(scoredCandidates);
      lastQuickSigRef.current = filterSignature;
    }

    if (lastVetoSigRef.current !== filterSignature) {
      setRecentlyVetoedIds([]);
      seedVetoPool(scoredCandidates, []);
      lastVetoSigRef.current = filterSignature;
    }
  }, [isOpen, filterSignature, scoredCandidates, seedQuickPick, seedVetoPool]);

  const quickPickCandidate = useMemo<ScoredGameCandidate | null>(() => {
    if (!quickPickId) return scoredCandidates[0] ?? null;
    return scoredById.get(quickPickId) ?? scoredCandidates[0] ?? null;
  }, [quickPickId, scoredById, scoredCandidates]);

  const vetoPoolCandidates = useMemo(
    () =>
      vetoPoolIds
        .map((id) => scoredById.get(id))
        .filter((item): item is ScoredGameCandidate => Boolean(item)),
    [vetoPoolIds, scoredById]
  );

  const activeVetoCandidates = useMemo(
    () => vetoPoolCandidates.filter((c) => !vetoedIds.includes(c.game.id)),
    [vetoPoolCandidates, vetoedIds]
  );

  const vetoWinner = useMemo(
    () => (activeVetoCandidates.length === 1 && vetoPoolCandidates.length >= 2 ? activeVetoCandidates[0] : null),
    [activeVetoCandidates, vetoPoolCandidates.length]
  );

  const handleRerollQuickPick = () => {
    if (scoredCandidates.length === 0) return;
    playTickSound(1.1);
    setCopiedKey(null);

    if (scoredCandidates.length === 1) {
      setQuickPickId(scoredCandidates[0].game.id);
      setSeenQuickIds([scoredCandidates[0].game.id]);
      return;
    }

    const currentId = quickPickCandidate?.game.id;
    const validSeen = seenQuickIds.filter((id) => scoredById.has(id));
    if (validSeen.length >= scoredCandidates.length) {
      // Exhausted full Shuffle Bag: start a fresh cycle while avoiding repeating current pick
      const next = pickWeightedCandidate(scoredCandidates, currentId ? [currentId] : []);
      if (next) {
        setQuickPickId(next.game.id);
        setSeenQuickIds([next.game.id]);
      }
      return;
    }

    const next = pickWeightedCandidate(scoredCandidates, validSeen);
    if (next) {
      setQuickPickId(next.game.id);
      setSeenQuickIds([...validSeen, next.game.id]);
    }
  };

  const handleVetoGame = (gameId: string) => {
    playTickSound(0.85);
    setCopiedKey(null);
    setRecentlyVetoedIds((prev) => (prev.includes(gameId) ? prev : [...prev, gameId]));
    setVetoedIds((prev) => {
      if (prev.includes(gameId)) return prev;
      const next = [...prev, gameId];
      const remainingCount = vetoPoolCandidates.length - next.length;
      if (remainingCount === 1) {
        playFanfareSound();
        triggerConfetti();
      }
      return next;
    });
  };

  const handleUndoVeto = () => {
    if (vetoedIds.length === 0) return;
    const restoredId = vetoedIds[vetoedIds.length - 1];
    playTickSound(1.0);
    setCopiedKey(null);
    setVetoedIds((prev) => prev.slice(0, -1));
    setRecentlyVetoedIds((prev) => prev.filter((id) => id !== restoredId));
  };

  const handleReshuffleVeto = () => {
    playTickSound(1.1);
    setCopiedKey(null);
    const mergedRecent = Array.from(new Set([...recentlyVetoedIds, ...vetoedIds]));
    setRecentlyVetoedIds(mergedRecent);
    seedVetoPool(scoredCandidates, mergedRecent);
  };

  const handleTogglePlayer = (playerId: string) => {
    const next = selectedPlayerIds.includes(playerId)
      ? selectedPlayerIds.filter((id) => id !== playerId)
      : [...selectedPlayerIds, playerId];
    setSelectedPlayerIds(next);
    if (!playerCountLockedByUser) {
      setPlayerCountFilter(playerCountForCrewSize(next.length));
    }
  };

  const handleSelectPlayerCount = (cnt: PlayerCountFilter) => {
    setPlayerCountFilter(cnt);
    if (cnt === 'any' && selectedPlayerIds.length === 0) {
      setPlayerCountLockedByUser(false);
    } else {
      setPlayerCountLockedByUser(true);
    }
  };

  const handleResetFilters = () => {
    setShelfOnly(true);
    setSelectedPlayerIds([]);
    setPlayerCountFilter('any');
    setPlayerCountLockedByUser(false);
    setDurationFilter('any');
    setVibeFilter('all');
    setFreshnessFilter('smart');
  };

  const handleStartSession = (gameId: string) => {
    onClose();
    const params = new URLSearchParams({ gameId });
    if (selectedPlayerIds.length > 0) {
      params.set('playerIds', selectedPlayerIds.join(','));
    }
    navigate(`/sessions/new?${params.toString()}`);
  };

  const handleCopyCandidate = async (candidate: ScoredGameCandidate, isConsensus: boolean) => {
    const text = formatWhatToPlayShareText(candidate, { isConsensus, groupName });
    const ok = await copyTextSafely(text);
    if (ok) {
      const key = `${isConsensus ? 'veto' : 'quick'}:${candidate.game.id}`;
      setCopiedKey(key);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const activeFilterCount =
    (shelfOnly ? 0 : 1) +
    (selectedPlayerIds.length > 0 ? 1 : 0) +
    (playerCountFilter !== 'any' ? 1 : 0) +
    (durationFilter !== 'any' ? 1 : 0) +
    (vibeFilter !== 'all' ? 1 : 0) +
    (freshnessFilter !== 'smart' ? 1 : 0);

  const summaryParts = useMemo(() => {
    const parts: string[] = [];
    if (freshnessFilter === 'unplayed') parts.push('Unplayed');
    else if (freshnessFilter === 'dusty') parts.push('Dusty 60d+');
    else parts.push(selectedPlayerIds.length > 0 ? `Crew (${selectedPlayerIds.length})` : 'Crew Mix');

    if (playerCountFilter !== 'any') {
      parts.push(playerCountFilter === '5+' ? '5+' : `${playerCountFilter}P`);
      if (appliedSmartGates.excludedLightParty) parts.push('Main');
    } else if (appliedSmartGates.excludedTwoPlayerOnly && appliedSmartGates.excludedLightParty) {
      parts.push(appliedSmartGates.typicalRangeLabel ? `${appliedSmartGates.typicalRangeLabel} Main` : 'Main');
    } else if (appliedSmartGates.excludedTwoPlayerOnly && appliedSmartGates.typicalRangeLabel) {
      parts.push(appliedSmartGates.typicalRangeLabel);
    } else if (appliedSmartGates.excludedLightParty) {
      parts.push('Main');
    }

    if (durationFilter !== 'any') {
      const dur = DURATION_OPTIONS.find((d) => d.id === durationFilter);
      if (dur) parts.push(dur.shortLabel);
    }
    if (vibeFilter !== 'all') {
      parts.push(VIBE_CONFIG[vibeFilter].shortLabel);
    }
    if (!shelfOnly) parts.push('All');
    return parts;
  }, [
    freshnessFilter,
    selectedPlayerIds.length,
    playerCountFilter,
    appliedSmartGates,
    durationFilter,
    vibeFilter,
    shelfOnly,
  ]);

  const smartGateHint = useMemo(() => {
    if (appliedSmartGates.excludedTwoPlayerOnly && appliedSmartGates.excludedLightParty) {
      return "Auto-hiding 2P-only & party/small games based on your crew's history — pick 2P or Light to include them.";
    }
    if (appliedSmartGates.excludedTwoPlayerOnly) {
      return "Auto-hiding 2P-only games based on your crew's history — pick 2P or 1–2 players to include them.";
    }
    if (appliedSmartGates.excludedLightParty) {
      return "Auto-hiding party/small games based on your crew's history — pick Light or < 30m to include them.";
    }
    return null;
  }, [appliedSmartGates]);

  const bagProgress = useMemo(() => {
    const total = scoredCandidates.length;
    if (total === 0) return '0 / 0';
    const seen = Math.min(
      total,
      Math.max(1, seenQuickIds.filter((id) => scoredById.has(id)).length)
    );
    return `${formatNumber(seen)} / ${formatNumber(total)}`;
  }, [scoredCandidates.length, seenQuickIds, scoredById]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="🎲 What to Play Tonight?"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3.5">
        {/* Compact Top Row: Mode Switcher + Shelf Scope Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex-1 sm:flex-none">
            <button
              type="button"
              onClick={() => setMode('quick')}
              className={cn(
                'min-h-[38px] px-3 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 select-none touch-manipulation',
                mode === 'quick'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm font-black'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              )}
            >
              <span>⚡ Quick Pick</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('veto')}
              className={cn(
                'min-h-[38px] px-3 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 select-none touch-manipulation',
                mode === 'veto'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm font-black'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              )}
            >
              <span>🗳️ Table Veto</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShelfOnly((prev) => !prev)}
            className={cn(
              'min-h-[40px] px-3 rounded-2xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0 select-none touch-manipulation',
              shelfOnly
                ? 'bg-[var(--card-2)] border-[var(--line-2)] text-[var(--ink)]'
                : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
            )}
            title="Toggle between On Shelf and All playable collection games"
          >
            <Package className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span>{shelfOnly ? 'On Shelf' : 'All'}</span>
          </button>
        </div>

        {/* Collapsible Filter Summary Bar (closed by default for instant mobile card focus) */}
        <div className="rounded-2xl bg-[var(--card-2)]/60 border border-[var(--line)] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              className="flex-1 min-w-0 min-h-[36px] flex items-center gap-2 text-left cursor-pointer touch-manipulation"
            >
              <span className="text-xs font-semibold text-[var(--ink)] truncate">
                {summaryParts.join(' · ')}
              </span>
              <span className="text-[11px] font-mono font-bold text-[var(--muted)] shrink-0 tabular-nums">
                ·{' '}
                {scoredCandidates.length > 0 ? (
                  <span className="text-[var(--ink)]">
                    {formatNumber(scoredCandidates.length)}{' '}
                    {scoredCandidates.length === 1 ? 'game' : 'games'}
                  </span>
                ) : (
                  <span className="text-amber-500">0 games</span>
                )}
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[36px] px-2.5 rounded-xl text-xs font-bold text-[var(--accent)] hover:bg-[var(--card)] inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                className={cn(
                  'min-h-[36px] px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors touch-manipulation',
                  filtersOpen || activeFilterCount > 0
                    ? 'bg-[var(--card)] border-[var(--accent)]/50 text-[var(--ink)]'
                    : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                )}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-black inline-flex items-center justify-center tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown
                  className={cn('w-3.5 h-3.5 transition-transform duration-200', filtersOpen && 'rotate-180')}
                />
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {filtersOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden border-t border-[var(--line)]"
              >
                <div className="p-3.5 space-y-3.5">
                  {/* 1. Who's Playing (Optional Crew Affinity) */}
                  {topPlayers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[var(--muted)]">
                        <span className="inline-flex items-center gap-1 uppercase tracking-wider">
                          <Users className="w-3 h-3" /> Who&apos;s Playing (Optional)
                        </span>
                        {selectedPlayerIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPlayerIds([]);
                              setPlayerCountLockedByUser(false);
                              setPlayerCountFilter('any');
                            }}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Clear ({selectedPlayerIds.length})
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {topPlayers.map((player) => {
                          const active = selectedPlayerIds.includes(player.id);
                          return (
                            <button
                              key={player.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleTogglePlayer(player.id)}
                              className={cn(
                                'min-h-[40px] pl-1.5 pr-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-all select-none touch-manipulation',
                                active
                                  ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--ink)] shadow-xs'
                                  : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                              )}
                            >
                              <PlayerAvatar
                                player={player}
                                size="sm"
                                className="w-6 h-6 text-[10px] shrink-0"
                              />
                              <span className="max-w-[96px] truncate">{player.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. Players */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" /> Players
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {PLAYER_COUNT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={playerCountFilter === opt.id}
                          onClick={() => handleSelectPlayerCount(opt.id)}
                          className={cn(
                            'min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer select-none touch-manipulation',
                            playerCountFilter === opt.id
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs'
                              : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Time */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Time
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {DURATION_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={durationFilter === opt.id}
                          onClick={() => setDurationFilter(opt.id)}
                          className={cn(
                            'min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer select-none touch-manipulation',
                            durationFilter === opt.id
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs'
                              : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4. Vibe */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] inline-flex items-center gap-1">
                      <Flame className="w-3 h-3" /> Vibe
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {VIBE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={vibeFilter === opt.id}
                          onClick={() => setVibeFilter(opt.id)}
                          className={cn(
                            'min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer select-none touch-manipulation',
                            vibeFilter === opt.id
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs'
                              : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 5. Freshness */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Freshness
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'smart', label: 'Crew Mix', count: null },
                          { id: 'unplayed', label: 'Unplayed', count: unplayedCount },
                          { id: 'dusty', label: 'Dusty 60d+', count: dustyCount },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={freshnessFilter === opt.id}
                          onClick={() => setFreshnessFilter(opt.id)}
                          className={cn(
                            'min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer select-none inline-flex items-center gap-1.5 touch-manipulation',
                            freshnessFilter === opt.id
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs'
                              : 'bg-[var(--card)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                          )}
                        >
                          <span>{opt.label}</span>
                          {opt.count !== null && (
                            <span
                              className={cn(
                                'text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums',
                                freshnessFilter === opt.id
                                  ? 'bg-black/15 text-[var(--accent-ink)]'
                                  : 'bg-[var(--card-2)] text-[var(--muted)]'
                              )}
                            >
                              {formatNumber(opt.count)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {smartGateHint && (
                    <p className="text-xs text-[var(--muted)] leading-relaxed pt-2 border-t border-[var(--line)]/70">
                      {smartGateHint}
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ---------------- QUICK PICK MODE ---------------- */}
        {mode === 'quick' && (
          <div className="space-y-3">
            {scoredCandidates.length === 0 ? (
              <div className="text-center p-7 rounded-2xl border border-dashed border-[var(--line)] space-y-2">
                <span className="text-3xl block">⚠️</span>
                <p className="font-bold text-sm text-[var(--ink)]">No games match current filters</p>
                <p className="text-xs text-[var(--muted)]">
                  Try widening players, playtime, or switching Freshness back to Crew Mix.
                </p>
                <Button variant="secondary" size="sm" onClick={handleResetFilters} className="mt-2 min-h-[40px]">
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset All Filters
                </Button>
              </div>
            ) : quickPickCandidate ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={quickPickCandidate.game.id}
                  initial={{ opacity: 0, scale: 0.97, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: -8 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className="p-4 sm:p-5 rounded-3xl bg-[var(--card)] border border-[var(--line-2)] shadow-xl space-y-4"
                >
                  {/* Top row: Reason Tag + Shuffle Bag Progress */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent)]/12 border border-[var(--accent)]/30 text-[11px] font-bold text-[var(--accent)] min-w-0 truncate">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span className="truncate">{quickPickCandidate.reasonTag}</span>
                    </span>
                    <span
                      className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-[var(--card-2)] border border-[var(--line)] text-[var(--muted)] shrink-0 tabular-nums"
                      title="Shuffle bag progress (no repeats until all matching games are seen)"
                    >
                      {bagProgress}
                    </span>
                  </div>

                  {/* Game Hero */}
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <GameCoverImage
                      game={quickPickCandidate.game}
                      className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl shrink-0 border border-[var(--line)] shadow-md"
                      fallbackIconClassName="w-8 h-8"
                    />

                    <div className="min-w-0 flex-1 space-y-2">
                      <h3 className="font-display font-extrabold text-lg sm:text-xl text-[var(--ink)] leading-snug line-clamp-2">
                        {quickPickCandidate.game.name}
                      </h3>

                      {/* Compact metadata strip */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--card-2)] border border-[var(--line)] text-[var(--ink)]">
                          <Users className="w-3 h-3 opacity-70" />
                          {formatPlayerRange(
                            quickPickCandidate.game.minPlayers,
                            quickPickCandidate.game.maxPlayers,
                            'short'
                          )}
                        </span>

                        {quickPickCandidate.game.playingTime > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--card-2)] border border-[var(--line)] text-[var(--ink)]">
                            <Clock className="w-3 h-3 opacity-70" />
                            {quickPickCandidate.game.playingTime}m
                          </span>
                        )}

                        {typeof quickPickCandidate.game.bggRating === 'number' &&
                          quickPickCandidate.game.bggRating > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--card-2)] border border-[var(--line)] text-[var(--ink)] tabular-nums">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                              BGG {quickPickCandidate.game.bggRating.toFixed(1)}
                            </span>
                          )}

                        <span
                          className={cn(
                            'inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold border',
                            VIBE_CONFIG[quickPickCandidate.vibe].badgeClass
                          )}
                        >
                          {VIBE_CONFIG[quickPickCandidate.vibe].label}
                        </span>
                      </div>

                      {/* Play history pill */}
                      {(() => {
                        const hist = formatPlayHistoryBadge(quickPickCandidate.metrics);
                        return (
                          <p
                            className={cn(
                              'text-xs font-semibold',
                              hist.isUnplayed
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-[var(--muted)]'
                            )}
                          >
                            {hist.text}
                          </p>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Primary Action Row */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={handleRerollQuickPick}
                      className="min-h-[44px] text-xs sm:text-sm font-bold text-[var(--ink)] touch-manipulation"
                    >
                      <Shuffle className="w-4 h-4 mr-1.5 shrink-0" />
                      <span>Pick Another</span>
                    </Button>

                    {readOnly ? (
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => void handleCopyCandidate(quickPickCandidate, false)}
                        className="bg-[var(--accent)] hover:opacity-95 text-[var(--accent-ink)] font-black text-xs sm:text-sm shadow-md min-h-[44px] rounded-full touch-manipulation"
                      >
                        {copiedKey === `quick:${quickPickCandidate.game.id}` ? (
                          <>
                            <Check className="w-4 h-4 mr-1.5 shrink-0" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 mr-1.5 shrink-0" />
                            <span>Copy Pick</span>
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => handleStartSession(quickPickCandidate.game.id)}
                        className="bg-[var(--accent)] hover:opacity-95 text-white font-black text-xs sm:text-sm shadow-lg shadow-[var(--accent)]/25 min-h-[44px] rounded-full touch-manipulation"
                      >
                        <Play className="w-4 h-4 fill-current mr-1.5 shrink-0" />
                        <span>Play This Game</span>
                      </Button>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : null}
          </div>
        )}

        {/* ---------------- TABLE VETO MODE (ZERO NESTED SCROLL!) ---------------- */}
        {mode === 'veto' && (
          <div className="space-y-3">
            {scoredCandidates.length < 2 ? (
              <div className="text-center p-7 rounded-2xl border border-dashed border-[var(--line)] space-y-2">
                <span className="text-3xl block">⚠️</span>
                <p className="font-bold text-sm text-[var(--ink)]">Need at least 2 games for Table Veto</p>
                <p className="text-xs text-[var(--muted)]">
                  Loosen filters so there are 2–5 games for the crew to eliminate.
                </p>
                <Button variant="secondary" size="sm" onClick={handleResetFilters} className="mt-2 min-h-[40px]">
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset All Filters
                </Button>
              </div>
            ) : vetoWinner ? (
              /* CONSENSUS WINNER CELEBRATION CARD */
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                className="p-5 rounded-3xl bg-gradient-to-b from-amber-500/20 via-orange-500/10 to-transparent border-2 border-amber-400 shadow-2xl space-y-4 text-center"
              >
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-[#161311] font-black text-xs uppercase tracking-wider shadow-sm">
                  <Trophy className="w-3.5 h-3.5 fill-current" />
                  Table Consensus Winner!
                </div>

                <div className="space-y-1">
                  <h3 className="font-display font-black text-xl sm:text-2xl text-[var(--ink)]">
                    {vetoWinner.game.name}
                  </h3>
                  <p className="text-xs font-semibold text-[var(--accent)]">
                    {vetoWinner.reasonTag}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-4 py-1">
                  <GameCoverImage
                    game={vetoWinner.game}
                    className="w-24 h-32 rounded-2xl shrink-0 border-2 border-amber-400/60 shadow-xl"
                    fallbackIconClassName="w-9 h-9"
                  />

                  <div className="text-left space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--ink)]">
                      <Users className="w-3.5 h-3.5 text-amber-500" />
                      {formatPlayerRange(vetoWinner.game.minPlayers, vetoWinner.game.maxPlayers, 'full')}
                    </div>
                    {vetoWinner.game.playingTime > 0 && (
                      <div className="flex items-center gap-1.5 font-bold text-[var(--ink)]">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                        {vetoWinner.game.playingTime} minutes
                      </div>
                    )}
                    <div className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
                      {formatPlayHistoryBadge(vetoWinner.metrics).text}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  {readOnly ? (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => void handleCopyCandidate(vetoWinner, true)}
                      className="bg-[var(--accent)] hover:opacity-95 text-[var(--accent-ink)] font-black text-sm shadow-lg min-h-[44px] px-6 rounded-full touch-manipulation"
                    >
                      {copiedKey === `veto:${vetoWinner.game.id}` ? (
                        <>
                          <Check className="w-4 h-4 mr-1.5" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 mr-1.5" /> Copy Consensus
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => handleStartSession(vetoWinner.game.id)}
                      className="bg-[var(--accent)] hover:opacity-95 text-white font-black text-sm shadow-lg shadow-[var(--accent)]/30 min-h-[44px] px-6 rounded-full touch-manipulation"
                    >
                      <Play className="w-4 h-4 fill-current mr-1.5" /> Play This Game
                    </Button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={handleUndoVeto}
                      disabled={vetoedIds.length === 0}
                      className="min-h-[44px] text-xs font-bold text-[var(--ink)] touch-manipulation"
                    >
                      <Undo2 className="w-4 h-4 mr-1.5" /> Undo
                    </Button>

                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={handleReshuffleVeto}
                      className="min-h-[44px] text-xs font-bold text-[var(--ink)] touch-manipulation"
                    >
                      <RotateCcw className="w-4 h-4 mr-1.5" /> New Round
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              /* ACTIVE VETO STAGE — flows directly inside Modal scroll, ZERO nested overflow! */
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[var(--card-2)] border border-[var(--line)]">
                  <div className="min-w-0">
                    <span className="text-xs font-extrabold text-[var(--ink)] tabular-nums">
                      {formatNumber(activeVetoCandidates.length)} of {formatNumber(vetoPoolCandidates.length)} left
                    </span>
                    <p className="text-[11px] text-[var(--muted)]">
                      Take turns vetoing until 1 game remains.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleUndoVeto}
                      disabled={vetoedIds.length === 0}
                      className={cn(
                        'min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors touch-manipulation',
                        vetoedIds.length > 0
                          ? 'border-[var(--line-2)] bg-[var(--card)] hover:bg-[var(--card-3)] text-[var(--ink)] cursor-pointer'
                          : 'border-[var(--line)] bg-[var(--card)]/50 text-[var(--muted)]/50 cursor-not-allowed'
                      )}
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReshuffleVeto}
                      className="min-h-[40px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--card-3)] text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer transition-colors touch-manipulation"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Reshuffle</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <AnimatePresence>
                    {activeVetoCandidates.map((item) => {
                      const hist = formatPlayHistoryBadge(item.metrics);
                      const vibeCfg = VIBE_CONFIG[item.vibe];

                      return (
                        <motion.div
                          key={item.game.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.92, x: -16, transition: { duration: 0.14 } }}
                          className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-[var(--line-2)] shadow-xs transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <GameCoverImage
                              game={item.game}
                              className="w-12 h-14 rounded-xl shrink-0 border border-[var(--line)] shadow-xs"
                              fallbackIconClassName="w-5 h-5"
                            />

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <h4 className="font-display font-bold text-sm text-[var(--ink)] truncate">
                                {item.game.name}
                              </h4>
                              <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted)] flex-wrap">
                                <span>
                                  {formatPlayerRange(item.game.minPlayers, item.game.maxPlayers, 'short')}
                                </span>
                                {item.game.playingTime > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>{item.game.playingTime}m</span>
                                  </>
                                )}
                                <span className={cn('px-1.5 py-0.2 rounded font-semibold border text-[10px]', vibeCfg.badgeClass)}>
                                  {vibeCfg.shortLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--muted)] truncate">
                                <span className="text-[var(--accent)] font-semibold">{item.reasonTag}</span>
                                {' · '}
                                <span className={hist.isUnplayed ? 'text-amber-500 font-bold' : ''}>
                                  {hist.text}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleVetoGame(item.game.id)}
                            className="min-h-[44px] min-w-[72px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-500 dark:text-rose-400 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer shadow-xs active:scale-95 touch-manipulation"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Veto</span>
                          </button>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

const StoreConnectedWhatToPlayModal: React.FC<WhatToPlayModalProps> = ({
  isOpen,
  onClose,
  games,
  sessions,
  players,
  readOnly = false,
  groupName,
}) => {
  const storeGames = useGameStore((s) => s.games);
  const storeSessions = useSessionStore((s) => s.sessions);
  const storePlayers = usePlayerStore((s) => s.players);

  return (
    <WhatToPlayModalInner
      isOpen={isOpen}
      onClose={onClose}
      games={games ?? storeGames}
      sessions={sessions ?? storeSessions}
      players={players ?? storePlayers}
      readOnly={readOnly}
      groupName={groupName}
    />
  );
};

export const WhatToPlayModal: React.FC<WhatToPlayModalProps> = (props) => {
  // When explicit snapshot data is supplied (e.g. Public Spectator View), bypass Zustand stores completely
  if (props.games !== undefined && props.sessions !== undefined && props.players !== undefined) {
    return (
      <WhatToPlayModalInner
        isOpen={props.isOpen}
        onClose={props.onClose}
        games={props.games}
        sessions={props.sessions}
        players={props.players}
        readOnly={Boolean(props.readOnly)}
        groupName={props.groupName}
      />
    );
  }
  return <StoreConnectedWhatToPlayModal {...props} />;
};

export default WhatToPlayModal;
