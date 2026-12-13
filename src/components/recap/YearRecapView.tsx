import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Crosshair,
  Crown,
  Dices,
  Flame,
  Handshake,
  HeartCrack,
  Link2,
  Medal,
  Scale,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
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
} from '../../lib/yearRecap';
import { formatNumber } from '../../lib/utils';
import { formatTableRating } from '../../lib/playerMetrics';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { GameCoverImage } from '../game/GameCoverImage';
import { cn } from '../ui/cn';
import {
  copyTextSafely,
  formatRecapDate,
  formatRecapDateRange,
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
  onBackFromPassport?: () => void;
  onSelectYear: (year: number) => void;
  onSelectPlayerChange: (playerId: string | null, options?: { pushHistory?: boolean }) => void;
  onOpenH2H: (h2hParam: string) => void;
  getShareUrl: (year: number, playerId: string | null) => string;
}

type RecapTab = 'group' | 'player';

type AwardAccentTone = 'rose' | 'violet' | 'emerald' | 'sky';
type DramaAccentTone = 'crimson' | 'coral' | 'violet' | 'slate';

interface SecondaryAwardCardItem {
  key:
    | 'risingStar'
    | 'secretWeapon'
    | 'bossHunter'
    | 'bigTableAce'
    | 'kryptoniteTitle'
    | 'heartbreaker'
    | 'firstPlayerCurse'
    | 'alwaysBridesmaid';
  playerId: string;
  playerName: string;
  playerAvatar?: string;
  title: string;
  subtitle: string;
  headlineValue: string;
  headlineUnit: string;
  contextAnchor: React.ReactNode;
  contextTitle: string;
  contextSubtitle: string;
  accentTone: AwardAccentTone | DramaAccentTone;
  icon: React.ReactNode;
}

const SECONDARY_CARD_STYLES: Record<
  AwardAccentTone | DramaAccentTone,
  {
    cardClass: string;
    topBarClass: string;
    iconBoxClass: string;
    valueTextClass: string;
    chevronHoverClass: string;
  }
> = {
  rose: {
    cardClass:
      'bg-gradient-to-br from-rose-50/85 via-[#FCF9F5] to-white hover:to-rose-50/50 border-rose-300/80 hover:border-rose-400 dark:from-[#342124] dark:via-[#2B2422] dark:to-[#26201E] dark:hover:from-[#3A2428] dark:border-rose-400/45 dark:hover:border-rose-300/65 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-rose-500 via-rose-400 to-rose-400/20',
    iconBoxClass:
      'bg-rose-500/12 dark:bg-rose-500/18 text-rose-700 dark:text-rose-300 border border-rose-500/30 dark:border-rose-400/35',
    valueTextClass: 'text-rose-700 dark:text-rose-300',
    chevronHoverClass: 'group-hover:text-rose-600 dark:group-hover:text-rose-300',
  },
  violet: {
    cardClass:
      'bg-gradient-to-br from-violet-50/85 via-[#FAF8FC] to-white hover:to-violet-50/50 border-violet-300/80 hover:border-violet-400 dark:from-[#2C2338] dark:via-[#27222D] dark:to-[#241F28] dark:hover:from-[#322740] dark:border-violet-400/45 dark:hover:border-violet-300/65 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-violet-500 via-indigo-400 to-violet-400/20',
    iconBoxClass:
      'bg-violet-500/12 dark:bg-violet-500/18 text-violet-700 dark:text-violet-300 border border-violet-500/30 dark:border-violet-400/35',
    valueTextClass: 'text-violet-700 dark:text-violet-300',
    chevronHoverClass: 'group-hover:text-violet-600 dark:group-hover:text-violet-300',
  },
  emerald: {
    cardClass:
      'bg-gradient-to-br from-emerald-50/85 via-[#F7FBF9] to-white hover:to-emerald-50/50 border-emerald-300/80 hover:border-emerald-400 dark:from-[#1E3029] dark:via-[#222925] dark:to-[#1F2421] dark:hover:from-[#22372E] dark:border-emerald-400/45 dark:hover:border-emerald-300/65 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400/20',
    iconBoxClass:
      'bg-emerald-500/12 dark:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 dark:border-emerald-400/35',
    valueTextClass: 'text-emerald-700 dark:text-emerald-300',
    chevronHoverClass: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-300',
  },
  sky: {
    cardClass:
      'bg-gradient-to-br from-sky-50/85 via-[#F7FAFC] to-white hover:to-sky-50/50 border-sky-300/80 hover:border-sky-400 dark:from-[#1E2B35] dark:via-[#23282D] dark:to-[#202428] dark:hover:from-[#23323E] dark:border-sky-400/45 dark:hover:border-sky-300/65 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-sky-500 via-blue-400 to-sky-400/20',
    iconBoxClass:
      'bg-sky-500/12 dark:bg-sky-500/18 text-sky-700 dark:text-sky-300 border border-sky-500/30 dark:border-sky-400/35',
    valueTextClass: 'text-sky-700 dark:text-sky-300',
    chevronHoverClass: 'group-hover:text-sky-600 dark:group-hover:text-sky-300',
  },
  crimson: {
    cardClass:
      'bg-gradient-to-br from-rose-50/90 via-[#FDF7F7] to-white hover:to-rose-50/60 border-rose-300/85 hover:border-rose-400 dark:from-[#361E24] dark:via-[#2B2223] dark:to-[#251E1F] dark:hover:from-[#3E2229] dark:border-rose-400/50 dark:hover:border-rose-300/70 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-rose-600 via-rose-400 to-rose-400/20',
    iconBoxClass:
      'bg-rose-500/12 dark:bg-rose-500/18 text-rose-700 dark:text-rose-300 border border-rose-500/30 dark:border-rose-400/35',
    valueTextClass: 'text-rose-700 dark:text-rose-300',
    chevronHoverClass: 'group-hover:text-rose-600 dark:group-hover:text-rose-300',
  },
  coral: {
    cardClass:
      'bg-gradient-to-br from-orange-50/90 via-[#FFF9F4] to-white hover:to-orange-50/60 border-orange-300/85 hover:border-orange-400 dark:from-[#36241B] dark:via-[#2C221D] dark:to-[#261E1A] dark:hover:from-[#3E291E] dark:border-orange-400/48 dark:hover:border-orange-300/70 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.05)]',
    topBarClass: 'bg-gradient-to-r from-orange-500 via-amber-400 to-orange-400/20',
    iconBoxClass:
      'bg-orange-500/14 dark:bg-orange-500/18 text-orange-700 dark:text-orange-300 border border-orange-500/35 dark:border-orange-400/35',
    valueTextClass: 'text-orange-700 dark:text-orange-300',
    chevronHoverClass: 'group-hover:text-orange-600 dark:group-hover:text-orange-300',
  },
  slate: {
    cardClass:
      'bg-gradient-to-br from-slate-100/90 via-[#F8FAFC] to-white hover:to-slate-100/65 border-slate-300/90 hover:border-slate-400 dark:from-[#2C313A] dark:via-[#24272D] dark:to-[#202227] dark:hover:from-[#333944] dark:border-slate-400/45 dark:hover:border-slate-300/70 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)]',
    topBarClass: 'bg-gradient-to-r from-slate-400 via-zinc-300 to-slate-400/20',
    iconBoxClass:
      'bg-slate-500/14 dark:bg-slate-400/18 text-slate-700 dark:text-slate-200 border border-slate-500/35 dark:border-slate-400/40',
    valueTextClass: 'text-slate-700 dark:text-slate-200',
    chevronHoverClass: 'group-hover:text-slate-700 dark:group-hover:text-slate-200',
  },
};

interface GameIdentityCardItem {
  key: 'signature' | 'nemesis';
  label: string;
  caption: string;
  tone: 'good' | 'rose';
  icon: React.ReactNode;
  highlight: YearRecapGameHighlight;
}

interface OpponentIdentityCardItem {
  key: 'favorite' | 'closest' | 'nemesis';
  label: string;
  caption: string;
  tone: 'good' | 'amber' | 'rose';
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
  onBackFromPassport,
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

  const playerAvatarMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of players) {
      if (p?.id && p.avatar) map.set(p.id, p.avatar);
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
  const savedGroupScrollYRef = useRef<number | null>(null);
  const prevInitialPlayerIdRef = useRef<string | null | undefined>(initialPlayerId);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Sync external initialPlayerId changes (URL query / browser Back) and restore Group scrollY
  useEffect(() => {
    const prevPlayerId = prevInitialPlayerIdRef.current;
    prevInitialPlayerIdRef.current = initialPlayerId;

    if (initialPlayerId) {
      setActiveTab('player');
      setSelectedPlayerId(initialPlayerId);
    } else {
      setActiveTab('group');
      if (prevPlayerId && savedGroupScrollYRef.current !== null && typeof window !== 'undefined') {
        const restoreY = savedGroupScrollYRef.current;
        savedGroupScrollYRef.current = null;
        requestAnimationFrame(() => {
          window.scrollTo({ top: restoreY, behavior: 'auto' });
        });
      }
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
      if (nextTab === 'group') {
        setActiveTab('group');
        if (onBackFromPassport) {
          onBackFromPassport();
        } else {
          onSelectPlayerChange(null);
        }
      } else {
        const wasOnGroup = activeTab === 'group';
        if (wasOnGroup && typeof window !== 'undefined') {
          savedGroupScrollYRef.current = window.scrollY;
        }
        const nextId = effectivePlayerId ?? recap?.players[0]?.playerId ?? null;
        if (nextId) {
          setSelectedPlayerId(nextId);
        }
        setActiveTab('player');
        onSelectPlayerChange(nextId, { pushHistory: wasOnGroup });
      }
    },
    [activeTab, effectivePlayerId, onBackFromPassport, onSelectPlayerChange, recap]
  );

  const handleSelectPlayer = useCallback(
    (playerId: string, scrollToTop = false) => {
      const shouldPushHistory = Boolean(scrollToTop && activeTab === 'group');
      if (shouldPushHistory && typeof window !== 'undefined') {
        savedGroupScrollYRef.current = window.scrollY;
      }
      setSelectedPlayerId(playerId);
      setActiveTab('player');
      onSelectPlayerChange(playerId, { pushHistory: shouldPushHistory });
      if (scrollToTop) {
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (contentTopRef.current) {
          contentTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },
    [activeTab, onSelectPlayerChange]
  );

  // Build filtered 2x2 secondary awards (MVP is rendered as a dedicated full-width Spotlight card above)
  const secondaryAwardCards: SecondaryAwardCardItem[] = useMemo(() => {
    if (!recap) return [];
    const { awards } = recap;
    const list: SecondaryAwardCardItem[] = [];

    if (awards.risingStar) {
      const rs = awards.risingStar;
      list.push({
        key: 'risingStar',
        playerId: rs.playerId,
        playerName: rs.name,
        playerAvatar: rs.avatar,
        title: 'Rising Star',
        subtitle: `Biggest rating surge vs ${rs.previousYear}`,
        headlineValue: `+${rs.percentGain.toFixed(1)}%`,
        headlineUnit: 'rating surge',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-emerald-500/14 dark:bg-emerald-500/20 border border-emerald-500/30 dark:border-emerald-400/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </span>
        ),
        contextTitle: `${formatTableRating(rs.previousRating)} → ${formatTableRating(rs.currentRating)}`,
        contextSubtitle: `${rs.previousYear} vs ${recap.meta.year} rating`,
        accentTone: 'emerald',
        icon: <TrendingUp className="w-4 h-4" />,
      });
    }

    if (awards.secretWeapon) {
      const sw = awards.secretWeapon;
      list.push({
        key: 'secretWeapon',
        playerId: sw.playerId,
        playerName: sw.name,
        playerAvatar: sw.avatar,
        title: 'Secret Weapon',
        subtitle: 'Biggest surge over own average',
        headlineValue: `${sw.surgeRatio.toFixed(2)}x`,
        headlineUnit: 'vs own avg',
        contextAnchor: (
          <GameCoverImage
            game={{ name: sw.gameName, image: sw.image, thumbnail: sw.thumbnail }}
            fit="cover"
            className="w-9 h-9 rounded-lg border border-violet-500/30 dark:border-violet-400/35 shrink-0 bg-black/5 dark:bg-black/30"
            fallbackIconSize="w-4 h-4"
          />
        ),
        contextTitle: sw.gameName,
        contextSubtitle: `${formatNumber(sw.wins)}/${formatNumber(sw.plays)} ${
          sw.wins === 1 ? 'win' : 'wins'
        } · ${formatTableRating(sw.gameTableRating)} vs ${formatTableRating(sw.ownTableRating)} avg`,
        accentTone: 'violet',
        icon: <Crosshair className="w-4 h-4" />,
      });
    }

    if (awards.bossHunter) {
      const bh = awards.bossHunter;
      list.push({
        key: 'bossHunter',
        playerId: bh.playerId,
        playerName: bh.name,
        playerAvatar: bh.avatar,
        title: 'Boss Hunter',
        subtitle: 'Highest streak-break rate',
        headlineValue: `${bh.killRate.toFixed(1)}%`,
        headlineUnit: 'streak breaks',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-rose-500/12 dark:bg-rose-500/18 border border-rose-500/30 dark:border-rose-400/35 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
            <Swords className="w-4 h-4" />
          </span>
        ),
        contextTitle: `${formatNumber(bh.bossKills)} ${
          bh.bossKills === 1 ? 'streak' : 'streaks'
        } ended`,
        contextSubtitle: `across ${formatNumber(bh.plays)} competitive ${
          bh.plays === 1 ? 'play' : 'plays'
        }`,
        accentTone: 'rose',
        icon: <Swords className="w-4 h-4" />,
      });
    }

    if (awards.bigTableAce) {
      const bt = awards.bigTableAce;
      list.push({
        key: 'bigTableAce',
        playerId: bt.playerId,
        playerName: bt.name,
        playerAvatar: bt.avatar,
        title: 'Big-Table Ace',
        subtitle: 'Best rating on 5+ player tables',
        headlineValue: `${bt.bigTableRating.toFixed(2)}x`,
        headlineUnit: '5+p rating',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-sky-500/14 dark:bg-sky-500/20 border border-sky-500/30 dark:border-sky-400/35 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
        ),
        contextTitle: `${formatNumber(bt.wins)}/${formatNumber(bt.plays)} ${
          bt.wins === 1 ? 'win' : 'wins'
        } (${formatNumber(bt.winRate)}%)`,
        contextSubtitle: 'on 5+ player tables',
        accentTone: 'sky',
        icon: <Users className="w-4 h-4" />,
      });
    }

    return list;
  }, [recap]);

  // Build filtered 2x2 secondary Drama awards (Ice Age renders as full-width Spotlight above)
  const secondaryDramaCards: SecondaryAwardCardItem[] = useMemo(() => {
    if (!recap) return [];
    const { dramaAwards } = recap;
    const list: SecondaryAwardCardItem[] = [];

    if (dramaAwards.kryptoniteTitle) {
      const kt = dramaAwards.kryptoniteTitle;
      list.push({
        key: 'kryptoniteTitle',
        playerId: kt.playerId,
        playerName: kt.name,
        playerAvatar: kt.avatar,
        title: 'Kryptonite Title',
        subtitle: 'Deepest slump vs own average',
        headlineValue: `${kt.ratingDrop.toFixed(2)}x`,
        headlineUnit: 'vs own avg',
        contextAnchor: (
          <GameCoverImage
            game={{ name: kt.gameName, image: kt.image, thumbnail: kt.thumbnail }}
            fit="cover"
            className="w-9 h-9 rounded-lg border border-rose-500/30 dark:border-rose-400/35 shrink-0 bg-black/5 dark:bg-black/30"
            fallbackIconSize="w-4 h-4"
          />
        ),
        contextTitle: kt.gameName,
        contextSubtitle: `${formatNumber(kt.wins)}/${formatNumber(kt.plays)} ${
          kt.wins === 1 ? 'win' : 'wins'
        } · ${formatTableRating(kt.gameTableRating)} vs ${formatTableRating(kt.ownTableRating)} avg`,
        accentTone: 'crimson',
        icon: <Flame className="w-4 h-4" />,
      });
    }

    if (dramaAwards.heartbreaker) {
      const hb = dramaAwards.heartbreaker;
      list.push({
        key: 'heartbreaker',
        playerId: hb.playerId,
        playerName: hb.name,
        playerAvatar: hb.avatar,
        title: 'Heartbreaker',
        subtitle: 'Highest narrow-loss rate (≤ 2 pts)',
        headlineValue: `${hb.heartbreakRate.toFixed(1)}%`,
        headlineUnit: 'close losses',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-orange-500/14 dark:bg-orange-500/20 border border-orange-500/35 dark:border-orange-400/35 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0">
            <HeartCrack className="w-4 h-4" />
          </span>
        ),
        contextTitle: `${formatNumber(hb.heartbreakCount)} ${
          hb.heartbreakCount === 1 ? 'loss' : 'losses'
        } by ≤2 pts`,
        contextSubtitle:
          hb.mostPainfulGameName ||
          `across ${formatNumber(hb.scoredPlays)} scored ${
            hb.scoredPlays === 1 ? 'play' : 'plays'
          }`,
        accentTone: 'coral',
        icon: <HeartCrack className="w-4 h-4" />,
      });
    }

    if (dramaAwards.firstPlayerCurse) {
      const fp = dramaAwards.firstPlayerCurse;
      const pctLabel = Number.isInteger(fp.percentDrop)
        ? String(fp.percentDrop)
        : fp.percentDrop.toFixed(1);
      list.push({
        key: 'firstPlayerCurse',
        playerId: fp.playerId,
        playerName: fp.name,
        playerAvatar: fp.avatar,
        title: 'First-Player Curse',
        subtitle: 'Biggest drop when going 1st',
        headlineValue: `${pctLabel}%`,
        headlineUnit: 'when going 1st',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-violet-500/14 dark:bg-violet-500/20 border border-violet-500/30 dark:border-violet-400/35 text-violet-700 dark:text-violet-300 font-mono font-extrabold text-xs flex items-center justify-center shrink-0">
            1st
          </span>
        ),
        contextTitle: `${formatNumber(fp.winsWhenFirst)}/${formatNumber(
          fp.firstPlayerStarts
        )} ${fp.winsWhenFirst === 1 ? 'win' : 'wins'} going 1st`,
        contextSubtitle: `${formatTableRating(fp.firstPlayerRating)} vs ${formatTableRating(
          fp.nonFirstRating
        )} going later`,
        accentTone: 'violet',
        icon: <Dices className="w-4 h-4" />,
      });
    }

    if (dramaAwards.alwaysBridesmaid) {
      const ab = dramaAwards.alwaysBridesmaid;
      list.push({
        key: 'alwaysBridesmaid',
        playerId: ab.playerId,
        playerName: ab.name,
        playerAvatar: ab.avatar,
        title: 'Always the Bridesmaid',
        subtitle: 'Highest 2nd-place finish rate',
        headlineValue: `${formatNumber(ab.runnerUpRate)}%`,
        headlineUnit: '2nd place',
        contextAnchor: (
          <span className="w-9 h-9 rounded-lg bg-slate-500/14 dark:bg-slate-400/18 border border-slate-500/35 dark:border-slate-400/40 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <Medal className="w-4 h-4" />
          </span>
        ),
        contextTitle: `${formatNumber(ab.runnerUpCount)}× 2nd place`,
        contextSubtitle: `across ${formatNumber(ab.plays)} scored ${
          ab.plays === 1 ? 'play' : 'plays'
        }`,
        accentTone: 'slate',
        icon: <Medal className="w-4 h-4" />,
      });
    }

    return list;
  }, [recap]);

  const hasDramaSection = Boolean(
    recap && (recap.dramaAwards.iceAge || secondaryDramaCards.length > 0 || recap.firstPlayerInsight)
  );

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

  // Build filtered Player Opponent Identity cards (Favorite Rival, Closest Rival, Nemesis Rival)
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
    if (effectivePlayer.closestRival) {
      items.push({
        key: 'closest',
        label: 'Closest Rival',
        caption: 'Most evenly matched series this year',
        tone: 'amber',
        icon: <Scale className="w-4 h-4" />,
        opponent: effectivePlayer.closestRival,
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
        <div
          className={cn(
            'flex items-center gap-2',
            mode === 'spectator' && availableYears.length < 2
              ? 'justify-end'
              : 'justify-between'
          )}
        >
          {/* Context-aware Back button (Spectator mode uses SpectatorShell's single header Back button) */}
          {mode === 'app' && (
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'player') {
                  if (onBackFromPassport) {
                    onBackFromPassport();
                  } else {
                    handleTabSwitch('group');
                  }
                } else {
                  onBack();
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] text-xs sm:text-sm font-bold text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>
                {activeTab === 'player'
                  ? resolvedYear
                    ? `${resolvedYear} Recap`
                    : 'Recap'
                  : 'Back'}
              </span>
            </button>
          )}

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
              <section className="rounded-2xl sm:rounded-3xl p-4 sm:p-8 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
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
                    <h1 className="font-display font-extrabold text-4xl sm:text-5xl text-[var(--ink)] tracking-tight leading-[1.06] text-balance lining-nums tabular-nums">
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
              <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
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

              {/* 3. STANDOUT PERFORMERS (1 MVP Spotlight + 2x2 Grid) */}
              {(recap.awards.mvpTableRating || secondaryAwardCards.length > 0) && (
                <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                  <SectionHeading
                    chapter="02 · STANDOUT PERFORMERS"
                    title="Standout Performers of the Year"
                    subtitle="Five rate- and skill-based honors. Tap any card to open that player's annual passport."
                  />

                  <div className="space-y-4">
                    {/* MVP Spotlight Full-Width Card */}
                    {recap.awards.mvpTableRating && (() => {
                      const mvp = recap.awards.mvpTableRating;
                      return (
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(mvp.playerId, true)}
                          className="relative overflow-hidden w-full flex flex-col items-stretch text-left rounded-2xl p-4 sm:p-6 bg-gradient-to-br from-amber-50/95 via-[#FFFDF8] to-[#FCF4DF] hover:to-amber-50 border border-amber-400/75 hover:border-amber-500 dark:from-[#382C1D] dark:via-[#2C241E] dark:to-[#27211C] dark:hover:from-[#403220] dark:border-amber-400/55 dark:hover:border-amber-300/80 shadow-sm dark:shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(251,191,36,0.2)] transition-all cursor-pointer group active:scale-[0.995]"
                        >
                          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500/20" />

                          <div className="flex items-start justify-between gap-2.5 w-full min-w-0">
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                              <span className="w-9 h-9 rounded-xl bg-amber-500/16 dark:bg-amber-400/18 border border-amber-500/40 dark:border-amber-400/45 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                                <Crown className="w-4.5 h-4.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.08em] sm:tracking-[0.14em] px-2 py-0.5 rounded-md bg-amber-500/15 dark:bg-amber-400/18 text-amber-800 dark:text-amber-200 border border-amber-500/35 dark:border-amber-400/40 whitespace-nowrap max-w-full truncate">
                                    MVP · Table Rating
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--muted)] mt-1">
                                  Highest table-adjusted performance of {recap.meta.year}
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--muted)] group-hover:text-amber-600 dark:group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                          </div>

                          <div className="mt-4 pt-4 border-t border-amber-500/20 dark:border-amber-400/18 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 w-full min-w-0">
                            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                              <PlayerAvatar
                                name={mvp.name}
                                avatar={mvp.avatar}
                                color={playerColorMap.get(mvp.playerId)}
                                size="lg"
                                className="shrink-0 ring-2 ring-amber-400/50 dark:ring-amber-400/45 shadow-sm"
                              />
                              <div className="min-w-0 space-y-1">
                                <p className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)] group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors truncate">
                                  {mvp.name}
                                </p>
                                <p className="text-xs font-mono text-[var(--ink-2)] dark:text-[var(--ink-2)] tabular-nums">
                                  {formatNumber(mvp.plays)} competitive{' '}
                                  {mvp.plays === 1 ? 'play' : 'plays'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 w-full sm:w-auto min-w-0 tabular-nums">
                              <span className="font-mono font-black text-2xl sm:text-4xl text-amber-700 dark:text-amber-300 leading-none whitespace-nowrap shrink-0">
                                {formatTableRating(mvp.value)}
                              </span>
                              <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-amber-500/14 dark:bg-black/30 border border-amber-500/35 dark:border-amber-400/30 text-[11px] sm:text-xs font-mono font-bold text-amber-800 dark:text-amber-200 max-w-full min-w-0">
                                <Trophy className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {formatNumber(mvp.winRate)}% WR · {formatNumber(mvp.wins)}/
                                  {formatNumber(mvp.plays)} wins
                                </span>
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })()}

                    {/* 2x2 Secondary Specialist / Rate Awards with unified 36x36px Context Strip */}
                    {secondaryAwardCards.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {secondaryAwardCards.map((item, idx) => {
                          const spanFull = isOddLeadFullWidth(idx, secondaryAwardCards.length);
                          const style = SECONDARY_CARD_STYLES[item.accentTone];

                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleSelectPlayer(item.playerId, true)}
                              className={cn(
                                'relative overflow-hidden w-full text-left rounded-2xl p-3.5 sm:p-5 border transition-all cursor-pointer group flex flex-col items-stretch justify-between gap-3.5 sm:gap-4 active:scale-[0.99]',
                                style.cardClass,
                                spanFull && 'sm:col-span-2'
                              )}
                            >
                              <div className={cn('absolute inset-x-0 top-0 h-[3px]', style.topBarClass)} />

                              {/* Header: Icon + Award Title + Subtitle */}
                              <div className="flex items-start justify-between gap-2.5 w-full min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span
                                    className={cn(
                                      'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                                      style.iconBoxClass
                                    )}
                                  >
                                    {item.icon}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] leading-tight">
                                      {item.title}
                                    </h3>
                                    <p className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
                                      {item.subtitle}
                                    </p>
                                  </div>
                                </div>
                                <ChevronRight
                                  className={cn(
                                    'w-4 h-4 text-[var(--muted)] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5',
                                    style.chevronHoverClass
                                  )}
                                />
                              </div>

                              {/* Middle Row: Avatar + Winner Name vs Prominent Metric */}
                              <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-[var(--line)]/85 dark:border-white/[0.10] w-full min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <PlayerAvatar
                                    name={item.playerName}
                                    avatar={item.playerAvatar}
                                    color={playerColorMap.get(item.playerId)}
                                    size="md"
                                    className="shrink-0"
                                  />
                                  <p className="font-display font-extrabold text-base sm:text-lg text-[var(--ink)] truncate">
                                    {item.playerName}
                                  </p>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <span
                                    className={cn(
                                      'font-mono font-black text-xl sm:text-2xl block leading-none whitespace-nowrap',
                                      style.valueTextClass
                                    )}
                                  >
                                    {item.headlineValue}
                                  </span>
                                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--muted)] block mt-1 whitespace-nowrap">
                                    {item.headlineUnit}
                                  </span>
                                </div>
                              </div>

                              {/* Unified 36x36px Context Strip */}
                              <div className="w-full min-h-[56px] px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-black/28 border border-[var(--line)]/80 dark:border-white/[0.08] flex items-center gap-3 min-w-0">
                                {item.contextAnchor}
                                <div className="min-w-0 flex-1 leading-tight">
                                  <p className="text-xs font-display font-bold text-[var(--ink)] truncate">
                                    {item.contextTitle}
                                  </p>
                                  <p className="text-[11px] font-mono text-[var(--muted)] truncate mt-0.5 tabular-nums">
                                    {item.contextSubtitle}
                                  </p>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Qualification threshold footnote */}
                  <p className="text-[11px] sm:text-xs text-[var(--muted)] leading-relaxed pt-2 border-t border-[var(--line)] tabular-nums">
                    {recap.meta.qualification.usedFallbackThreshold
                      ? `Qualification note: No player reached the 5% threshold yet this year, so a fallback minimum of ${formatNumber(
                          recap.meta.qualification.minPlaysRequired
                        )} competitive plays applies (${formatNumber(
                          recap.meta.qualification.qualifiedPlayerCount
                        )} qualified). Secret Weapon and Big-Table Ace also require ≥ 5 plays in their category.`
                      : `Qualification: All 5 awards require ≥ ${formatNumber(
                          recap.meta.qualification.minPlaysRequired
                        )} competitive plays (${formatNumber(
                          recap.meta.qualification.qualifiedPlayerCount
                        )} qualified; Rising Star excludes the MVP and requires both years). Secret Weapon and Big-Table Ace also require ≥ 5 plays in their category.`}
                  </p>
                </section>
              )}

              {/* 4. TABLE DRAMA & PLOT TWISTS (1 Ice Age Spotlight + 2x2) */}
              {hasDramaSection && (
                <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                  <SectionHeading
                    chapter="03 · TABLE DRAMA & PLOT TWISTS"
                    title="Heartbreaks, Curses & Cold Streaks"
                    subtitle="The funniest twists, narrowest defeats, and roughest runs around the table. Tap any card to view that player's passport."
                  />

                  <div className="space-y-4">
                    {/* Ice Age Full-Width Spotlight Card */}
                    {recap.dramaAwards.iceAge && (() => {
                      const ice = recap.dramaAwards.iceAge;
                      const dateRange =
                        ice.startDate && ice.endDate
                          ? formatRecapDateRange(ice.startDate, ice.endDate)
                          : null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleSelectPlayer(ice.playerId, true)}
                          className="relative overflow-hidden w-full flex flex-col items-stretch text-left rounded-2xl p-4 sm:p-6 bg-gradient-to-br from-sky-50/95 via-[#F7FBFF] to-slate-100/85 hover:to-sky-50 border border-sky-400/70 hover:border-sky-500 dark:from-[#1B2B38] dark:via-[#222931] dark:to-[#1E232A] dark:hover:from-[#203342] dark:border-sky-400/50 dark:hover:border-sky-300/75 shadow-sm dark:shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(125,211,252,0.16)] transition-all cursor-pointer group active:scale-[0.995]"
                        >
                          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-400/20" />

                          <div className="flex items-start justify-between gap-2.5 w-full min-w-0">
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                              <span className="w-9 h-9 rounded-xl bg-sky-500/14 dark:bg-sky-400/18 border border-sky-500/35 dark:border-sky-400/40 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                                <Snowflake className="w-4.5 h-4.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.08em] sm:tracking-[0.14em] px-2 py-0.5 rounded-md bg-sky-500/14 dark:bg-sky-400/18 text-sky-800 dark:text-sky-200 border border-sky-500/35 dark:border-sky-400/40 whitespace-nowrap max-w-full truncate">
                                    Ice Age · Winless Streak
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--muted)] mt-1">
                                  Longest consecutive winless run across competitive tables in {recap.meta.year}
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--muted)] group-hover:text-sky-600 dark:group-hover:text-sky-300 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                          </div>

                          <div className="mt-4 pt-4 border-t border-sky-500/20 dark:border-sky-400/18 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 w-full min-w-0">
                            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                              <PlayerAvatar
                                name={ice.name}
                                avatar={ice.avatar}
                                color={playerColorMap.get(ice.playerId)}
                                size="lg"
                                className="shrink-0 ring-2 ring-sky-400/50 dark:ring-sky-400/40 shadow-sm"
                              />
                              <div className="min-w-0 space-y-1">
                                <p className="font-display font-extrabold text-xl sm:text-2xl text-[var(--ink)] group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors truncate">
                                  {ice.name}
                                </p>
                                <p className="text-xs font-mono text-[var(--ink-2)] tabular-nums">
                                  Out of {formatNumber(ice.plays)} competitive{' '}
                                  {ice.plays === 1 ? 'play' : 'plays'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 w-full sm:w-auto min-w-0 tabular-nums">
                              <span className="font-mono font-black text-2xl sm:text-4xl text-sky-700 dark:text-sky-300 leading-none whitespace-nowrap shrink-0">
                                {formatNumber(ice.streakLength)} games
                              </span>
                              {dateRange && (
                                <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-sky-500/12 dark:bg-black/30 border border-sky-500/30 dark:border-sky-400/28 text-[11px] sm:text-xs font-mono font-bold text-sky-800 dark:text-sky-200 max-w-full min-w-0">
                                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{dateRange}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })()}

                    {/* 2x2 Secondary Drama Grid */}
                    {secondaryDramaCards.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {secondaryDramaCards.map((item, idx) => {
                          const spanFull = isOddLeadFullWidth(idx, secondaryDramaCards.length);
                          const style = SECONDARY_CARD_STYLES[item.accentTone];

                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleSelectPlayer(item.playerId, true)}
                              className={cn(
                                'relative overflow-hidden w-full text-left rounded-2xl p-3.5 sm:p-5 border transition-all cursor-pointer group flex flex-col items-stretch justify-between gap-3.5 sm:gap-4 active:scale-[0.99]',
                                style.cardClass,
                                spanFull && 'sm:col-span-2'
                              )}
                            >
                              <div className={cn('absolute inset-x-0 top-0 h-[3px]', style.topBarClass)} />

                              {/* Header */}
                              <div className="flex items-start justify-between gap-2.5 w-full min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span
                                    className={cn(
                                      'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                                      style.iconBoxClass
                                    )}
                                  >
                                    {item.icon}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] leading-tight">
                                      {item.title}
                                    </h3>
                                    <p className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
                                      {item.subtitle}
                                    </p>
                                  </div>
                                </div>
                                <ChevronRight
                                  className={cn(
                                    'w-4 h-4 text-[var(--muted)] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5',
                                    style.chevronHoverClass
                                  )}
                                />
                              </div>

                              {/* Middle Row */}
                              <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-[var(--line)]/85 dark:border-white/[0.10] w-full min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <PlayerAvatar
                                    name={item.playerName}
                                    avatar={item.playerAvatar}
                                    color={playerColorMap.get(item.playerId)}
                                    size="md"
                                    className="shrink-0"
                                  />
                                  <p className="font-display font-extrabold text-base sm:text-lg text-[var(--ink)] truncate">
                                    {item.playerName}
                                  </p>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <span
                                    className={cn(
                                      'font-mono font-black text-xl sm:text-2xl block leading-none whitespace-nowrap',
                                      style.valueTextClass
                                    )}
                                  >
                                    {item.headlineValue}
                                  </span>
                                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--muted)] block mt-1 whitespace-nowrap">
                                    {item.headlineUnit}
                                  </span>
                                </div>
                              </div>

                              {/* Unified 36x36px Context Strip */}
                              <div className="w-full min-h-[56px] px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-black/28 border border-[var(--line)]/80 dark:border-white/[0.08] flex items-center gap-3 min-w-0">
                                {item.contextAnchor}
                                <div className="min-w-0 flex-1 leading-tight">
                                  <p className="text-xs font-display font-bold text-[var(--ink)] truncate">
                                    {item.contextTitle}
                                  </p>
                                  <p className="text-[11px] font-mono text-[var(--muted)] truncate mt-0.5 tabular-nums">
                                    {item.contextSubtitle}
                                  </p>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {/* First-Player Reality Check */}
                    {recap.firstPlayerInsight && (
                      <div className="rounded-xl px-3.5 py-2.5 bg-[var(--card-2)]/85 border border-[var(--line)] flex items-start sm:items-center gap-2.5 text-xs text-[var(--ink-2)] tabular-nums">
                        <Dices className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5 sm:mt-0" />
                        <p className="leading-relaxed">
                          <strong className="font-display font-bold text-[var(--ink)]">
                            First-Player Reality Check:
                          </strong>{' '}
                          Going 1st won{' '}
                          <strong className="font-mono font-bold text-[var(--ink)]">
                            {formatNumber(recap.firstPlayerInsight.firstPlayerWinRate)}%
                          </strong>{' '}
                          vs{' '}
                          <strong className="font-mono font-bold text-[var(--ink)]">
                            {formatNumber(recap.firstPlayerInsight.expectedWinRate)}%
                          </strong>{' '}
                          expected ({recap.firstPlayerInsight.firstPlayerIndex.toFixed(2)}x across{' '}
                          {formatNumber(recap.firstPlayerInsight.trackedSessions)} tracked plays).
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Drama Qualification Footnote */}
                  <p className="text-[11px] sm:text-xs text-[var(--muted)] leading-relaxed pt-2 border-t border-[var(--line)] tabular-nums">
                    Eligibility: Ice Age (≥ 3 winless games); Kryptonite Title, Heartbreaker, First-Player Curse &amp; Always the Bridesmaid require leaderboard qualification (≥ {formatNumber(recap.meta.qualification.minPlaysRequired)} competitive plays) plus ≥ 5 sample plays in category.
                  </p>
                </section>
              )}

              {/* 5. GAME SPOTLIGHT */}
              <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
                <SectionHeading
                  chapter={hasDramaSection ? '04 · GAME SPOTLIGHT' : '03 · GAME SPOTLIGHT'}
                  title="Most Played Boxes on the Table"
                />

                {/* Game of the Year Hero Feature */}
                <div className="rounded-2xl p-4 sm:p-5 bg-[var(--card-2)] border border-[var(--line)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--accent)]">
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
                  <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-5">
                    <SectionHeading
                      chapter={hasDramaSection ? '05 · RIVALRY OF THE YEAR' : '04 · RIVALRY OF THE YEAR'}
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
              <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-6">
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
                <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-4">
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

              {/* 4. PERSONAL RIVALRIES (Favorite / Closest / Nemesis; hidden completely if all null) */}
              {playerOpponentIdentities.length > 0 && (
                <section className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-4">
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
                      const toneColorClass =
                        item.tone === 'good'
                          ? 'text-[var(--good)]'
                          : item.tone === 'amber'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[var(--bad)]';

                      const opponentBody = (
                        <div className="flex items-center justify-between gap-3 w-full">
                          <div className="flex items-center gap-3 min-w-0">
                            <PlayerAvatar
                              name={item.opponent.name}
                              avatar={item.opponent.avatar}
                              color={playerColorMap.get(item.opponent.playerId)}
                              size="md"
                              className="shrink-0"
                            />
                            <div className="min-w-0 text-left">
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
                      );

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
                                toneColorClass
                              )}
                            >
                              {item.icon}
                              <span>{item.label}</span>
                            </span>
                            <span
                              className={cn(
                                'font-mono font-black text-lg tabular-nums',
                                toneColorClass
                              )}
                            >
                              {formatNumber(item.opponent.winRate)}%
                            </span>
                          </div>

                          {canJumpToOpponent ? (
                            <button
                              type="button"
                              onClick={() => handleSelectPlayer(item.opponent.playerId, true)}
                              className="w-full rounded-xl p-1.5 -m-1.5 hover:bg-[var(--card-3)]/65 transition-colors cursor-pointer group active:scale-[0.99]"
                            >
                              {opponentBody}
                            </button>
                          ) : (
                            opponentBody
                          )}

                          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--line)]">
                            <p className="text-[11px] text-[var(--muted)] truncate">
                              {item.caption}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenH2H(`${effectivePlayer.playerId},${item.opponent.playerId}`)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>Compare H2H</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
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
