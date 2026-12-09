import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown,
  Flame,
  ShieldCheck,
  Crosshair,
  Scale,
  ArrowUpRight,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { cn } from '../ui/cn';
import { formatNumber } from '../../lib/utils';
import {
  ACTIVE_MIN_COMPETITIVE_3P_PLAYS,
  ACTIVE_WINDOW_DAYS,
  type GroupCrownId,
  type GroupCrownStatus,
} from '../../lib/achievements';
import type { Player } from '../../types';

interface GroupCrownsSectionProps {
  crowns: GroupCrownStatus[];
  players: Player[];
}

interface CrownVisualConfig {
  icon: React.FC<{ className?: string }>;
  iconBoxClass: string;
  accentTextClass: string;
  cardTintClass: string;
}

const CROWN_VISUALS: Record<GroupCrownId, CrownVisualConfig> = {
  hot_form: {
    icon: Flame,
    iconBoxClass: 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/25',
    accentTextClass: 'text-[var(--accent-text)]',
    cardTintClass: 'border-[var(--accent)]/30 bg-[var(--card-2)]',
  },
  iron_survivor: {
    icon: ShieldCheck,
    iconBoxClass: 'bg-[var(--good-soft)] text-[var(--good)] border-[var(--good)]/25',
    accentTextClass: 'text-[var(--good)]',
    cardTintClass: 'border-[var(--good)]/30 bg-[var(--card-2)]',
  },
  boss_hunter: {
    icon: Crosshair,
    iconBoxClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/25',
    accentTextClass: 'text-rose-700 dark:text-rose-400',
    cardTintClass: 'border-rose-500/30 bg-[var(--card-2)]',
  },
  tie_breaker_king: {
    icon: Scale,
    iconBoxClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/25',
    accentTextClass: 'text-sky-700 dark:text-sky-400',
    cardTintClass: 'border-sky-500/30 bg-[var(--card-2)]',
  },
  record_sovereign: {
    icon: Crown,
    iconBoxClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
    accentTextClass: 'text-amber-700 dark:text-amber-400',
    cardTintClass: 'border-amber-500/35 bg-[var(--card-2)]',
  },
};

function buildFallbackPlayer(id: string): Player {
  return {
    id,
    name: 'Guest Player',
    avatar: '🎲',
    color: '#6366f1',
    createdAt: '',
  };
}

function splitCrownValueLabel(label: string): { primary: string; unit: string | null } {
  const spaceIdx = label.indexOf(' ');
  if (spaceIdx === -1) {
    return { primary: label, unit: null };
  }
  return {
    primary: label.slice(0, spaceIdx),
    unit: label.slice(spaceIdx + 1),
  };
}

function formatRunnerUpGap(crown: GroupCrownStatus): string | null {
  if (!crown.runnerUp) return null;
  const diff = Math.max(0, crown.value - crown.runnerUp.value);
  if (diff === 0) return null;
  if (crown.id === 'hot_form') {
    return `${diff.toFixed(1)}% behind`;
  }
  return `${formatNumber(diff)} behind`;
}

export const GroupCrownsSection: React.FC<GroupCrownsSectionProps> = React.memo(
  ({ crowns, players }) => {
    const playersById = useMemo(
      () => new Map(players.map((p) => [p.id, p])),
      [players]
    );

    const claimedCount = useMemo(
      () => crowns.filter((c) => c.holderIds.length > 0).length,
      [crowns]
    );

    return (
      <Card
        id="group-crowns"
        className="p-5 sm:p-6 space-y-5 bg-[var(--card)] border border-[var(--line)] scroll-mt-20"
      >
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Group Crowns
              </h2>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 tabular-nums">
                {formatNumber(claimedCount)}/{formatNumber(crowns.length)} claimed
              </span>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Reigning group titles that change hands whenever a challenger overtakes the leader.
            </p>
          </div>
        </div>

        {/* 5 Crown Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {crowns.map((crown) => {
            const visual = CROWN_VISUALS[crown.id];
            const Icon = visual.icon;
            const holders = crown.holderIds.map((id) => ({
              id,
              player: playersById.get(id) ?? buildFallbackPlayer(id),
              known: playersById.has(id),
            }));
            const isTied = holders.length > 1;
            const runnerUps = (crown.runnerUp?.playerIds ?? []).map((id) => ({
              id,
              player: playersById.get(id) ?? buildFallbackPlayer(id),
              known: playersById.has(id),
            }));
            const gapLabel = formatRunnerUpGap(crown);
            const splitValue = splitCrownValueLabel(crown.valueLabel);

            return (
              <div
                key={crown.id}
                className={cn(
                  'rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-colors min-w-0',
                  holders.length > 0
                    ? visual.cardTintClass
                    : 'bg-[var(--card-2)]/70 border-[var(--line)]'
                )}
              >
                {/* Top: Crown Identity */}
                <div className="space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0',
                          visual.iconBoxClass
                        )}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] truncate">
                          {crown.title}
                        </h3>
                        <p className="text-[11px] text-[var(--muted)] leading-snug line-clamp-2">
                          {crown.description}
                        </p>
                      </div>
                    </div>

                    {isTied && (
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[var(--card)] border border-[var(--line)] text-[var(--muted)] shrink-0">
                        Tied
                      </span>
                    )}
                  </div>

                  {/* Holder Block */}
                  {holders.length > 0 ? (
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-3 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {/* Avatars */}
                          <div className="flex items-center -space-x-2 shrink-0">
                            {holders.slice(0, 3).map((h) => (
                              <PlayerAvatar
                                key={h.id}
                                player={h.player}
                                size={isTied ? 'sm' : 'md'}
                                className="ring-2 ring-[var(--card)]"
                              />
                            ))}
                          </div>

                          {/* Holder Name Link(s) */}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                              {holders.slice(0, 3).map((h, idx) => (
                                <React.Fragment key={h.id}>
                                  {idx > 0 && (
                                    <span className="text-xs text-[var(--muted)]">&amp;</span>
                                  )}
                                  {h.known ? (
                                    <Link
                                      to={`/players/${h.id}`}
                                      className="font-display font-bold text-sm sm:text-base text-[var(--ink)] hover:text-[var(--accent-text)] transition-colors truncate inline-flex items-center gap-0.5 max-w-full"
                                    >
                                      <span className="truncate">{h.player.name}</span>
                                      {!isTied && (
                                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                                      )}
                                    </Link>
                                  ) : (
                                    <span className="font-display font-bold text-sm sm:text-base text-[var(--ink)] truncate">
                                      {h.player.name}
                                    </span>
                                  )}
                                </React.Fragment>
                              ))}
                              {holders.length > 3 && (
                                <span className="text-[11px] font-mono text-[var(--muted)]">
                                  +{formatNumber(holders.length - 3)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Stacked Prominent Metric (never crushes holder name) */}
                        <div className="text-right shrink-0 tabular-nums">
                          <div
                            className={cn(
                              'font-mono font-black text-xl sm:text-2xl leading-none whitespace-nowrap',
                              visual.accentTextClass
                            )}
                          >
                            {splitValue.primary}
                          </div>
                          {splitValue.unit && (
                            <div className="text-[10px] font-semibold text-[var(--muted)] mt-0.5 whitespace-nowrap">
                              {splitValue.unit}
                            </div>
                          )}
                        </div>
                      </div>

                      {crown.contextLabel && (
                        <p className="text-[11px] text-[var(--muted)] leading-snug tabular-nums">
                          {crown.contextLabel}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="px-3 py-2.5 rounded-xl bg-[var(--card)]/70 border border-dashed border-[var(--line)]">
                      <p className="text-xs font-semibold text-[var(--muted)]">
                        Unclaimed
                      </p>
                      <p className="text-[11px] text-[var(--muted)] mt-0.5">
                        {crown.contextLabel || 'No qualifying active player yet.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom: Chasing / Runner-Up */}
                <div className="pt-2.5 border-t border-[var(--line)] flex items-center justify-between gap-2 text-[11px] min-w-0">
                  {runnerUps.length > 0 && crown.runnerUp ? (
                    <>
                      <div className="flex items-center gap-1.5 min-w-0 text-[var(--muted)]">
                        <span className="font-semibold shrink-0">Chasing:</span>
                        <div className="flex items-center gap-1 min-w-0 truncate">
                          {runnerUps.slice(0, 2).map((r, idx) => (
                            <React.Fragment key={r.id}>
                              {idx > 0 && <span className="shrink-0">,</span>}
                              {r.known ? (
                                <Link
                                  to={`/players/${r.id}`}
                                  className="font-bold text-[var(--ink)] hover:text-[var(--accent-text)] transition-colors truncate"
                                >
                                  {r.player.name}
                                </Link>
                              ) : (
                                <span className="font-bold text-[var(--ink)] truncate">
                                  {r.player.name}
                                </span>
                              )}
                            </React.Fragment>
                          ))}
                          {runnerUps.length > 2 && (
                            <span className="font-mono shrink-0">
                              +{formatNumber(runnerUps.length - 2)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono shrink-0 tabular-nums">
                        <span className="font-bold text-[var(--ink)]">
                          {crown.runnerUp.valueLabel}
                        </span>
                        {gapLabel && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--card)] border border-[var(--line)] text-[var(--muted)]">
                            {gapLabel}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="text-[var(--muted)]">
                      {holders.length > 0
                        ? 'No qualifying challenger yet'
                        : 'Awaiting first crown holder'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Protection Rules Footnote */}
        <p className="text-[11px] text-[var(--muted)] pt-1 border-t border-[var(--line)]/70">
          Eligibility: Active players (≥ {formatNumber(ACTIVE_MIN_COMPETITIVE_3P_PLAYS)} plays in the last{' '}
          {formatNumber(ACTIVE_WINDOW_DAYS)} days) · 3+ player competitive tables only.
        </p>
      </Card>
    );
  }
);
