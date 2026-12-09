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
}

type GroupFilter = 'all' | PlayerBadgeGroup;

const GROUP_META: { id: PlayerBadgeGroup; label: string; shortLabel: string }[] = [
  { id: 'streak', label: 'Live Streaks', shortLabel: 'Streaks' },
  { id: 'clutch', label: 'Clutch & Drama', shortLabel: 'Clutch' },
  { id: 'milestone', label: 'Records & Co-op', shortLabel: 'Records' },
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
      cardClass: 'bg-[var(--card-2)]/55 border-dashed border-[var(--line)]/75 opacity-65',
      iconBoxClass: 'bg-[var(--card-3)]/70 text-[var(--muted)]/75 border-[var(--line)]/65',
      tierPillClass: 'bg-[var(--card-3)]/75 text-[var(--muted)]/85 border-[var(--line)]/65',
      progressBarClass: 'bg-[var(--muted)]/45',
      titleClass: 'text-[var(--muted)]',
      statusTextClass: 'text-[var(--muted)]',
    };
  }

  if (!badge.tiered) {
    return {
      label: 'Rare',
      cardClass:
        'border-purple-400/65 dark:border-purple-400/60 bg-gradient-to-br from-purple-500/18 via-fuchsia-500/10 to-[var(--card)]',
      iconBoxClass:
        'bg-purple-500/18 text-purple-800 dark:bg-purple-500/22 dark:text-purple-300 border-purple-400/50 dark:border-purple-400/55',
      tierPillClass:
        'bg-purple-600/18 text-purple-900 border-purple-500/55 dark:bg-purple-500/28 dark:text-purple-200 dark:border-purple-400/60',
      progressBarClass: 'bg-gradient-to-r from-violet-500 to-fuchsia-400',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-purple-700 dark:text-purple-300',
    };
  }

  const tierMap: Record<Exclude<BadgeTier, 0>, TierVisual> = {
    1: {
      label: 'Bronze',
      cardClass:
        'border-orange-500/60 dark:border-orange-400/55 bg-gradient-to-br from-orange-500/16 via-orange-600/8 to-[var(--card)]',
      iconBoxClass:
        'bg-orange-500/18 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300 border-orange-500/45 dark:border-orange-400/50',
      tierPillClass:
        'bg-orange-600/18 text-orange-900 border-orange-500/55 dark:bg-orange-500/25 dark:text-orange-200 dark:border-orange-400/60',
      progressBarClass: 'bg-gradient-to-r from-orange-600 to-orange-400',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-orange-700 dark:text-orange-300',
    },
    2: {
      label: 'Silver',
      cardClass:
        'border-sky-400/55 dark:border-sky-300/45 bg-gradient-to-br from-sky-300/18 via-slate-300/12 to-[var(--card)]',
      iconBoxClass:
        'bg-sky-300/20 text-slate-800 dark:bg-sky-300/15 dark:text-sky-200 border-sky-400/50 dark:border-sky-300/45',
      tierPillClass:
        'bg-slate-200/95 text-slate-900 border-sky-400/65 dark:bg-slate-200/15 dark:text-sky-200 dark:border-sky-300/50',
      progressBarClass:
        'bg-gradient-to-r from-slate-400 to-sky-400 dark:from-slate-200 dark:to-sky-300',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-sky-700 dark:text-sky-300',
    },
    3: {
      label: 'Gold',
      cardClass:
        'border-yellow-400/75 dark:border-yellow-400/65 bg-gradient-to-br from-yellow-400/22 via-amber-400/10 to-[var(--card)] shadow-[0_0_0_1px_rgba(250,204,21,0.12)]',
      iconBoxClass:
        'bg-yellow-400/20 text-amber-800 dark:bg-yellow-400/20 dark:text-yellow-300 border-yellow-500/50 dark:border-yellow-400/55',
      tierPillClass:
        'bg-yellow-400 text-stone-950 border-yellow-500/80 dark:bg-amber-300 dark:text-stone-950 dark:border-yellow-200/90 shadow-xs',
      progressBarClass: 'bg-gradient-to-r from-amber-400 to-yellow-300',
      titleClass: 'text-[var(--ink)]',
      statusTextClass: 'text-amber-700 dark:text-yellow-300',
    },
  };

  return tierMap[badge.tier as Exclude<BadgeTier, 0>];
}

function getNextTierLabel(badge: PlayerBadgeProgress): string {
  if (!badge.tiered) return 'Next: Unlock';
  if (badge.tier === 0) return 'Next: Bronze';
  if (badge.tier === 1) return 'Next: Silver';
  if (badge.tier === 2) return 'Next: Gold';
  return 'Max tier';
}

export const PlayerAchievementsSection: React.FC<PlayerAchievementsSectionProps> = React.memo(
  ({ playerName, badges, crowns }) => {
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
          <Card className="p-4 sm:p-5 border border-amber-500/40 bg-gradient-to-r from-amber-500/12 via-[var(--card)] to-[var(--card)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h2 className="font-display font-bold text-sm sm:text-base text-[var(--ink)]">
                  Reigning Group Crowns ({formatNumber(crowns.length)})
                </h2>
              </div>

              <Link
                to={buildStatsPlayersUrl()}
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
                    to={buildStatsPlayersUrl()}
                    className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--card)] border border-amber-500/35 hover:border-amber-500/65 transition-colors min-w-0 max-w-full"
                    title={crown.contextLabel || crown.description}
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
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
                      <p className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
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
          <div className="space-y-5">
            {groupedSections.map((section) => (
              <div key={section.id} className="space-y-3">
                {activeGroup === 'all' && (
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      {section.label}
                    </h3>
                    <span className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
                      {formatNumber(section.items.filter((b) => b.unlocked).length)}/
                      {formatNumber(section.items.length)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {section.items.map((badge) => {
                    const visual = getTierVisual(badge);
                    const BadgeIcon = BADGE_ICONS[badge.id];
                    const hasLiveStreak = (badge.liveStreak ?? 0) > 0;
                    const progressPercent =
                      badge.nextTarget && badge.nextTarget > 0
                        ? Math.min(100, Math.max(0, Math.round((badge.current / badge.nextTarget) * 100)))
                        : 100;
                    const detailText =
                      badge.contextLabel ||
                      (badge.unlockedGameName ? badge.unlockedGameName : undefined);

                    return (
                      <div
                        key={badge.id}
                        className={cn(
                          'rounded-2xl p-3.5 sm:p-4 border flex flex-col justify-between gap-3 transition-colors min-w-0',
                          visual.cardClass
                        )}
                      >
                        <div className="space-y-2 min-w-0">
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
                                      'font-display font-bold text-sm truncate',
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
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/35 whitespace-nowrap shrink-0 tabular-nums"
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
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                <span className="font-semibold text-[var(--muted)]">
                                  {getNextTierLabel(badge)}
                                </span>
                                <span className="font-mono font-bold text-[var(--ink)]">
                                  {formatNumber(badge.current)} / {formatNumber(badge.nextTarget)}
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-[var(--card-3)] overflow-hidden">
                                <div
                                  style={{ width: `${progressPercent}%` }}
                                  className={cn(
                                    'h-full rounded-full transition-all duration-300',
                                    visual.progressBarClass
                                  )}
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span className={cn('font-semibold', visual.statusTextClass)}>
                                {badge.tiered ? 'Max Gold tier reached' : 'Rare achievement unlocked'}
                              </span>
                              <span className="font-mono font-bold text-[var(--ink)]">
                                {formatNumber(badge.current)}
                              </span>
                            </div>
                          )}

                          {/* Unlocked Context / Date Metadata */}
                          {badge.unlocked && (detailText || badge.unlockedAt) && (
                            <div className="pt-2 border-t border-[var(--line)]/80 flex items-center justify-between gap-2 text-[11px] text-[var(--muted)] min-w-0">
                              <span className="truncate min-w-0" title={detailText}>
                                {detailText || 'Unlocked'}
                              </span>
                              {badge.unlockedAt && (
                                <span className="font-mono text-[10px] shrink-0 whitespace-nowrap">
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
            ))}
          </div>
        </Card>
      </div>
    );
  }
);
