import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Crown,
  Flame,
  ShieldCheck,
  Medal,
  TrendingUp,
  Timer,
  RotateCcw,
  Sparkles,
  Zap,
  Trophy,
  Handshake,
  Crosshair,
  Scale,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../ui/cn';
import { formatDate, formatNumber } from '../../lib/utils';
import { buildStatsPlayersUrl } from '../../lib/statsNavigation';
import type {
  BadgeTier,
  GroupCrownId,
  GroupCrownStatus,
  PlayerBadgeGroup,
  PlayerBadgeId,
  PlayerBadgeProgress,
} from '../../lib/achievements';

interface PlayerAchievementsSectionProps {
  playerId: string;
  playerName: string;
  badges: PlayerBadgeProgress[];
  crowns: GroupCrownStatus[];
  crownsHref?: string;
}

type GroupFilter = 'all' | PlayerBadgeGroup;

interface GroupMetaItem {
  id: PlayerBadgeGroup;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  iconBoxClass: string;
  titleClass: string;
  countBadgeClass: string;
  ruleClass: string;
}

const GROUP_META: GroupMetaItem[] = [
  {
    id: 'streak',
    label: 'Live Streaks',
    shortLabel: 'Streaks',
    subtitle: 'Active & all-time multi-game runs',
    icon: Flame,
    iconBoxClass:
      'bg-orange-500/14 dark:bg-orange-500/18 text-orange-700 dark:text-orange-300 border-orange-500/35 dark:border-orange-400/35',
    titleClass: 'text-orange-800 dark:text-orange-200',
    countBadgeClass:
      'bg-orange-500/12 dark:bg-orange-500/18 text-orange-800 dark:text-orange-200 border-orange-500/30 dark:border-orange-400/35',
    ruleClass: 'from-orange-500/35 via-[var(--line)] to-transparent',
  },
  {
    id: 'clutch',
    label: 'Clutch & Drama',
    shortLabel: 'Clutch',
    subtitle: 'Photo finishes, upsets & comebacks',
    icon: Zap,
    iconBoxClass:
      'bg-rose-500/14 dark:bg-rose-500/18 text-rose-700 dark:text-rose-300 border-rose-500/35 dark:border-rose-400/35',
    titleClass: 'text-rose-800 dark:text-rose-200',
    countBadgeClass:
      'bg-rose-500/12 dark:bg-rose-500/18 text-rose-800 dark:text-rose-200 border-rose-500/30 dark:border-rose-400/35',
    ruleClass: 'from-rose-500/35 via-[var(--line)] to-transparent',
  },
  {
    id: 'milestone',
    label: 'Records & Co-op',
    shortLabel: 'Records',
    subtitle: 'Historic highs, curse breaks & teamwork',
    icon: Trophy,
    iconBoxClass:
      'bg-emerald-500/14 dark:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 dark:border-emerald-400/35',
    titleClass: 'text-emerald-800 dark:text-emerald-200',
    countBadgeClass:
      'bg-emerald-500/12 dark:bg-emerald-500/18 text-emerald-800 dark:text-emerald-200 border-emerald-500/30 dark:border-emerald-400/35',
    ruleClass: 'from-emerald-500/35 via-[var(--line)] to-transparent',
  },
];

const CROWN_ICONS: Record<GroupCrownId, React.FC<{ className?: string }>> = {
  hot_form: Flame,
  iron_survivor: ShieldCheck,
  boss_hunter: Crosshair,
  tie_breaker_king: Scale,
  record_sovereign: Crown,
};

const BADGE_ICONS: Record<PlayerBadgeId, React.FC<{ className?: string }>> = {
  hot_streak: Flame,
  survivor_streak: ShieldCheck,
  podium_streak: Medal,
  above_par: TrendingUp,
  photo_finish: Timer,
  zero_to_hero: RotateCcw,
  clean_sweep: Sparkles,
  curse_breaker: Zap,
  record_breaker: Trophy,
  coop_streak: Handshake,
};

interface TierVisual {
  label: string;
  cardClass: string;
  topBarClass: string | null;
  iconBoxClass: string;
  tierPillClass: string;
  progressBarClass: string;
  titleClass: string;
  statusTextClass: string;
}

function getTierVisual(badge: PlayerBadgeProgress): TierVisual {
  if (!badge.unlocked || badge.tier === 0) {
    return {
      label: 'Locked',
      cardClass:
        'bg-[#F5EFE4]/75 dark:bg-[#1B1715] border-dashed border-[var(--line-strong)] dark:border-white/[0.14] opacity-85',
      topBarClass: null,
      iconBoxClass:
        'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--muted)] border-[var(--line-2)] dark:border-white/[0.12]',
      tierPillClass:
        'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--muted)] border-[var(--line-2)] dark:border-white/[0.12]',
      progressBarClass: 'bg-orange-500 dark:bg-orange-400',
      titleClass: 'text-[var(--ink-2)]',
      statusTextClass: 'text-[var(--muted)]',
    };
  }

  if (!badge.tiered) {
    return {
      label: 'Rare',
      cardClass:
        'bg-gradient-to-br from-violet-50/95 via-white to-[#F6F1FC] border-violet-400/70 dark:from-[#2F243E] dark:via-[#292233] dark:to-[#241F2B] dark:border-violet-400/55 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(196,181,253,0.16)]',
      topBarClass: 'bg-gradient-to-r from-violet-500 via-purple-400 to-violet-400/20',
      iconBoxClass:
        'bg-violet-500/14 dark:bg-violet-400/20 text-violet-800 dark:text-violet-200 border-violet-400/45',
      tierPillClass:
        'bg-violet-500/15 dark:bg-violet-400/22 text-violet-800 dark:text-violet-200 border-violet-500/40 dark:border-violet-400/45',
      progressBarClass: 'bg-violet-600 dark:bg-violet-400',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-violet-700 dark:text-violet-300',
    };
  }

  const tierMap: Record<Exclude<BadgeTier, 0>, TierVisual> = {
    1: {
      label: 'Bronze',
      cardClass:
        'bg-gradient-to-br from-orange-50/90 via-[#FFFBF7] to-[#FAF0E6] border-orange-500/60 dark:from-[#36241C] dark:via-[#2C211C] dark:to-[#261E1A] dark:border-orange-400/48 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(251,146,60,0.14)]',
      topBarClass: 'bg-gradient-to-r from-orange-600 via-orange-400 to-orange-400/20',
      iconBoxClass:
        'bg-orange-500/14 dark:bg-orange-400/18 text-orange-800 dark:text-orange-200 border-orange-500/40 dark:border-orange-400/40',
      tierPillClass:
        'bg-orange-500/16 dark:bg-orange-400/20 text-orange-900 dark:text-orange-200 border-orange-500/45 dark:border-orange-400/45',
      progressBarClass: 'bg-orange-600 dark:bg-orange-400',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-orange-700 dark:text-orange-300',
    },
    2: {
      label: 'Silver',
      cardClass:
        'bg-gradient-to-br from-slate-100/95 via-white to-[#F2F6FA] border-slate-400/75 dark:from-[#2D353F] dark:via-[#272D34] dark:to-[#23282E] dark:border-slate-300/50 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(226,232,240,0.18)]',
      topBarClass: 'bg-gradient-to-r from-slate-500 via-slate-300 to-slate-400/20 dark:from-slate-200 dark:via-sky-200/70 dark:to-slate-400/20',
      iconBoxClass:
        'bg-slate-500/14 dark:bg-slate-200/16 text-slate-800 dark:text-slate-100 border-slate-400/45 dark:border-slate-300/40',
      tierPillClass:
        'bg-slate-500/16 dark:bg-slate-200/18 text-slate-800 dark:text-slate-100 border-slate-400/50 dark:border-slate-300/45',
      progressBarClass: 'bg-slate-600 dark:bg-slate-200',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-slate-700 dark:text-slate-200',
    },
    3: {
      label: 'Gold',
      cardClass:
        'bg-gradient-to-br from-amber-50/95 via-[#FFFDF7] to-[#FCF4DC] border-amber-400/80 dark:from-[#3A2D1C] dark:via-[#2E251D] dark:to-[#27211B] dark:border-amber-400/60 shadow-xs dark:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(251,191,36,0.2)]',
      topBarClass: 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-400/20',
      iconBoxClass:
        'bg-amber-400/18 dark:bg-amber-400/22 text-amber-800 dark:text-amber-200 border-amber-500/45 dark:border-amber-400/50',
      tierPillClass:
        'bg-amber-500/18 dark:bg-amber-400/24 text-amber-900 dark:text-amber-200 border-amber-500/50 dark:border-amber-400/55',
      progressBarClass: 'bg-amber-500 dark:bg-amber-400',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-amber-700 dark:text-amber-300',
    },
  };

  return tierMap[badge.tier as Exclude<BadgeTier, 0>];
}

function getNextTierProgressBarClass(badge: PlayerBadgeProgress): string {
  if (!badge.tiered) return 'bg-violet-600 dark:bg-violet-400';
  if (badge.tier === 0) return 'bg-orange-500 dark:bg-orange-400';
  if (badge.tier === 1) return 'bg-slate-500 dark:bg-slate-200';
  return 'bg-amber-500 dark:bg-amber-400';
}

function getNextTierLabel(badge: PlayerBadgeProgress): string {
  if (!badge.tiered) return 'Next: Unlock';
  if (badge.tier === 0) return 'Next: Bronze';
  if (badge.tier === 1) return 'Next: Silver';
  if (badge.tier === 2) return 'Next: Gold';
  return 'Max tier';
}

export const PlayerAchievementsSection: React.FC<PlayerAchievementsSectionProps> = React.memo(
  ({ playerName, badges, crowns, crownsHref }) => {
    const resolvedCrownsHref = crownsHref ?? buildStatsPlayersUrl();
    const [activeGroup, setActiveGroup] = useState<GroupFilter>('all');

    const summary = useMemo(() => {
      let unlocked = 0;
      let gold = 0;
      let silver = 0;
      let bronze = 0;
      let rare = 0;
      let activeLiveStreaks = 0;

      for (const badge of badges) {
        if (badge.unlocked) {
          unlocked += 1;
          if (!badge.tiered) {
            rare += 1;
          } else if (badge.tier === 3) {
            gold += 1;
          } else if (badge.tier === 2) {
            silver += 1;
          } else if (badge.tier === 1) {
            bronze += 1;
          }
        }
        if ((badge.liveStreak ?? 0) > 0) {
          activeLiveStreaks += 1;
        }
      }

      return { unlocked, gold, silver, bronze, rare, activeLiveStreaks };
    }, [badges]);

    const groupedSections = useMemo(() => {
      const targetGroups =
        activeGroup === 'all'
          ? GROUP_META
          : GROUP_META.filter((g) => g.id === activeGroup);

      return targetGroups.map((meta) => ({
        ...meta,
        items: badges.filter((b) => b.group === meta.id),
      }));
    }, [badges, activeGroup]);

    const tierBreakdownParts = useMemo(() => {
      const parts: string[] = [];
      if (summary.gold > 0) parts.push(`${formatNumber(summary.gold)} Gold`);
      if (summary.silver > 0) parts.push(`${formatNumber(summary.silver)} Silver`);
      if (summary.bronze > 0) parts.push(`${formatNumber(summary.bronze)} Bronze`);
      if (summary.rare > 0) parts.push(`${formatNumber(summary.rare)} Rare`);
      return parts;
    }, [summary]);

    return (
      <div className="space-y-4">
        {/* TOP STRIP: ACTIVE GROUP CROWNS HELD BY THIS PLAYER */}
        {crowns.length > 0 && (
          <Card className="relative overflow-hidden p-4 sm:p-5 border border-amber-400/60 dark:border-amber-400/45 bg-gradient-to-r from-amber-50/90 via-white to-[#FCF8EE] dark:from-[#34281B] dark:via-[#26201C] dark:to-[#221E1B] space-y-3 shadow-xs dark:shadow-[0_8px_22px_-12px_rgba(0,0,0,0.75)]">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-500 via-yellow-400 to-transparent" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                <h2 className="font-display font-bold text-sm sm:text-base text-[var(--ink)]">
                  Reigning Group Crowns ({formatNumber(crowns.length)})
                </h2>
              </div>

              <Link
                to={resolvedCrownsHref}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline shrink-0"
              >
                <span>All Group Crowns</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {crowns.map((crown) => {
                const CrownIcon = CROWN_ICONS[crown.id];
                const isShared = crown.holderIds.length > 1;
                return (
                  <Link
                    key={crown.id}
                    to={resolvedCrownsHref}
                    className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#2F2720] border border-amber-400/50 dark:border-amber-400/35 hover:border-amber-500 dark:hover:border-amber-300/65 shadow-xs transition-colors min-w-0 max-w-full"
                    title={crown.contextLabel || crown.description}
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/15 dark:bg-amber-400/20 text-amber-700 dark:text-amber-200 flex items-center justify-center shrink-0">
                      <CrownIcon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display font-bold text-xs text-[var(--ink)] truncate">
                          {crown.title}
                        </span>
                        {isShared && (
                          <span className="text-[10px] font-mono text-[var(--muted)] shrink-0">
                            (Tied)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {crown.valueLabel}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </Card>
        )}

        {/* MAIN BODY: PERSONAL TROPHY SHELF (10 BADGES) */}
        <Card className="p-5 sm:p-6 space-y-5 bg-[var(--card)] border border-[var(--line)]">
          {/* Header & Group Filter */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Award className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <h2 className="font-display font-bold text-lg sm:text-xl text-[var(--ink)]">
                  Personal Trophy Shelf
                </h2>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-[var(--card-2)] border border-[var(--line)] text-[var(--ink)] tabular-nums">
                  {formatNumber(summary.unlocked)}/{formatNumber(badges.length)} unlocked
                </span>
              </div>

              <p className="text-xs text-[var(--muted)] tabular-nums">
                {tierBreakdownParts.length > 0
                  ? `${playerName}'s medals: ${tierBreakdownParts.join(' · ')}`
                  : `Track ${playerName}'s career streaks, clutch wins, and milestones across 3+ player games.`}
              </p>
            </div>

            {/* Compact Group Filter Tabs */}
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filter personal badges by category"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeGroup === 'all'}
                onClick={() => setActiveGroup('all')}
                className={cn(
                  'px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap',
                  activeGroup === 'all'
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]'
                    : 'bg-[var(--card-2)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                )}
              >
                All ({formatNumber(badges.length)})
              </button>

              {GROUP_META.map((grp) => {
                const count = badges.filter((b) => b.group === grp.id).length;
                const isSelected = activeGroup === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveGroup(grp.id)}
                    className={cn(
                      'px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap',
                      isSelected
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]'
                        : 'bg-[var(--card-2)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                    )}
                  >
                    <span className="hidden sm:inline">{grp.label}</span>
                    <span className="sm:hidden">{grp.shortLabel}</span>{' '}
                    <span className="opacity-75 font-mono">({formatNumber(count)})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grouped Badge Grids */}
          <div className="space-y-7">
            {groupedSections.map((section, sectionIdx) => {
              const SectionIcon = section.icon;
              const unlockedInSection = section.items.filter((b) => b.unlocked).length;

              return (
                <div
                  key={section.id}
                  className={cn(
                    'space-y-3.5',
                    activeGroup === 'all' &&
                      sectionIdx > 0 &&
                      'pt-6 border-t border-[var(--line-2)] dark:border-white/[0.10]'
                  )}
                >
                  {activeGroup === 'all' && (
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0',
                          section.iconBoxClass
                        )}
                      >
                        <SectionIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 shrink-0">
                        <h3
                          className={cn(
                            'text-xs font-extrabold uppercase tracking-[0.12em] leading-none',
                            section.titleClass
                          )}
                        >
                          {section.label}
                        </h3>
                        <p className="text-[11px] text-[var(--muted)] hidden sm:block mt-0.5 leading-none">
                          {section.subtitle}
                        </p>
                      </div>
                      <div className={cn('h-px flex-1 bg-gradient-to-r', section.ruleClass)} />
                      <span
                        className={cn(
                          'text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 tabular-nums',
                          section.countBadgeClass
                        )}
                      >
                        {formatNumber(unlockedInSection)}/{formatNumber(section.items.length)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {section.items.map((badge) => {
                      const visual = getTierVisual(badge);
                      const BadgeIcon = BADGE_ICONS[badge.id];
                      const hasLiveStreak = (badge.liveStreak ?? 0) > 0;
                      const progressPercent =
                        badge.nextTarget && badge.nextTarget > 0
                          ? Math.min(100, Math.max(0, Math.round((badge.current / badge.nextTarget) * 100)))
                          : 100;
                      const nextTierBarClass = getNextTierProgressBarClass(badge);
                      const detailText =
                        badge.contextLabel ||
                        (badge.unlockedGameName ? badge.unlockedGameName : undefined);

                      return (
                        <div
                          key={badge.id}
                          className={cn(
                            'relative overflow-hidden rounded-2xl p-4 border flex flex-col justify-between gap-3.5 transition-all min-w-0',
                            visual.cardClass
                          )}
                        >
                          {visual.topBarClass && (
                            <div className={cn('absolute inset-x-0 top-0 h-[3px]', visual.topBarClass)} />
                          )}

                          <div className="space-y-2.5 min-w-0">
                            {/* Badge Top Row */}
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div
                                  className={cn(
                                    'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0',
                                    visual.iconBoxClass
                                  )}
                                >
                                  {badge.unlocked ? (
                                    <BadgeIcon className="w-4 h-4" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <h4
                                      className={cn(
                                        'font-display font-bold text-sm leading-snug',
                                        visual.titleClass
                                      )}
                                    >
                                      {badge.title}
                                    </h4>
                                    <span
                                      className={cn(
                                        'text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0',
                                        visual.tierPillClass
                                      )}
                                    >
                                      {visual.label}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Live Streak Pill (🔥) */}
                              {hasLiveStreak && (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-orange-500/16 dark:bg-orange-500/22 text-orange-800 dark:text-orange-200 border border-orange-500/40 dark:border-orange-400/45 whitespace-nowrap shrink-0 tabular-nums"
                                  title={`Active streak: ${formatNumber(badge.liveStreak!)}`}
                                >
                                  <span aria-hidden="true">🔥</span>
                                  <span>{formatNumber(badge.liveStreak!)} active</span>
                                </span>
                              )}
                            </div>

                            {/* Short Description */}
                            <p className="text-xs text-[var(--muted)] leading-snug">
                              {badge.description}
                            </p>
                          </div>

                          {/* Progress Bar or Maxed Status */}
                          <div className="space-y-2 min-w-0">
                            {badge.nextTarget !== null ? (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                  <span className="font-semibold text-[var(--ink-2)]">
                                    {getNextTierLabel(badge)}
                                  </span>
                                  <span className="font-mono font-bold text-[var(--ink)]">
                                    {formatNumber(badge.current)} / {formatNumber(badge.nextTarget)}
                                  </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-black/[0.09] dark:bg-white/[0.12] overflow-hidden">
                                  <div
                                    style={{ width: `${progressPercent}%` }}
                                    className={cn(
                                      'h-full rounded-full transition-all duration-300',
                                      nextTierBarClass
                                    )}
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                <span className={cn('font-bold', visual.statusTextClass)}>
                                  {badge.tiered ? 'Max Gold tier reached' : 'Rare achievement unlocked'}
                                </span>
                                <span className="font-mono font-bold text-[var(--ink)]">
                                  {formatNumber(badge.current)}
                                </span>
                              </div>
                            )}

                            {/* Unlocked Context / Date Metadata */}
                            {badge.unlocked && (detailText || badge.unlockedAt) && (
                              <div className="pt-2 border-t border-[var(--line)]/85 dark:border-white/[0.10] flex items-center justify-between gap-2 text-[11px] text-[var(--ink-2)] dark:text-[var(--muted)] min-w-0">
                                <span className="truncate min-w-0" title={detailText}>
                                  {detailText || 'Unlocked'}
                                </span>
                                {badge.unlockedAt && (
                                  <span className="font-mono text-[10px] shrink-0 whitespace-nowrap text-[var(--muted)]">
                                    {formatDate(badge.unlockedAt)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    );
  }
);
