import React, { useEffect, useState } from 'react';
import { Award, Crown, X } from 'lucide-react';
import { cn } from '../ui/cn';
import { formatNumber } from '../../lib/utils';
import {
  dismissAchievementToast,
  getCurrentAchievementToast,
  subscribeAchievementToast,
  type AchievementToastBatch,
  type AchievementToastItem,
} from '../../lib/achievementNotifications';

const AUTO_DISMISS_MS = 8000;
const MAX_VISIBLE_ROWS = 4;

function getToastItemVisual(item: AchievementToastItem): { rowClass: string; pillClass: string } {
  if (item.kind === 'crown' || item.tierLabel === 'Gold') {
    return {
      rowClass:
        'bg-[var(--card-2)] border-amber-400/40 bg-gradient-to-r from-amber-400/[0.07] via-transparent to-transparent',
      pillClass:
        'bg-amber-400/15 text-amber-800 dark:text-amber-300 border-amber-400/40',
    };
  }

  if (item.tierLabel === 'Silver') {
    return {
      rowClass:
        'bg-[var(--card-2)] border-slate-400/40 dark:border-slate-300/35 bg-gradient-to-r from-slate-300/[0.07] via-transparent to-transparent',
      pillClass:
        'bg-slate-400/15 dark:bg-slate-200/12 text-slate-800 dark:text-slate-200 border-slate-400/40 dark:border-slate-300/35',
    };
  }

  if (item.tierLabel === 'Bronze') {
    return {
      rowClass:
        'bg-[var(--card-2)] border-orange-500/40 dark:border-orange-400/35 bg-gradient-to-r from-orange-500/[0.06] via-transparent to-transparent',
      pillClass:
        'bg-orange-500/14 text-orange-800 dark:text-orange-300 border-orange-500/40 dark:border-orange-400/40',
    };
  }

  if (item.tierLabel === 'Rare') {
    return {
      rowClass:
        'bg-[var(--card-2)] border-violet-400/40 dark:border-violet-400/35 bg-gradient-to-r from-violet-400/[0.07] via-transparent to-transparent',
      pillClass:
        'bg-violet-400/14 text-violet-800 dark:text-violet-300 border-violet-400/40',
    };
  }

  return {
    rowClass: 'bg-[var(--card-2)] border-[var(--line)]',
    pillClass: 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/35',
  };
}

export const AchievementUnlockToast: React.FC = () => {
  const [batch, setBatch] = useState<AchievementToastBatch | null>(() =>
    getCurrentAchievementToast()
  );

  useEffect(() => {
    setBatch(getCurrentAchievementToast());
    return subscribeAchievementToast(setBatch);
  }, []);

  useEffect(() => {
    if (!batch) return;
    const timer = setTimeout(() => {
      dismissAchievementToast(batch.id);
    }, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [batch]);

  if (!batch || batch.items.length === 0) return null;

  const visibleItems = batch.items.slice(0, MAX_VISIBLE_ROWS);
  const overflowCount = Math.max(0, batch.items.length - MAX_VISIBLE_ROWS);
  const hasCrown = batch.items.some((item) => item.kind === 'crown');
  const heading =
    batch.items.length === 1
      ? hasCrown
        ? 'Crown Takeover!'
        : 'Achievement Unlocked!'
      : `${formatNumber(batch.items.length)} New Achievements!`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={heading}
      data-testid="achievement-unlock-toast"
      className="fixed z-50 top-[calc(4.25rem+env(safe-area-inset-top))] lg:top-20 right-3 left-3 sm:left-auto sm:w-[24rem] pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-300"
    >
      <div className="rounded-2xl bg-[var(--card)] border border-amber-500/45 shadow-2xl overflow-hidden">
        {/* Warm Editorial Gold/Terracotta Accent Top Line */}
        <div className="h-1 bg-gradient-to-r from-amber-500 via-[var(--accent)] to-amber-400" />

        <div className="p-3.5 sm:p-4 space-y-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0">
                {hasCrown ? (
                  <Crown className="w-4 h-4" />
                ) : (
                  <Award className="w-4 h-4" />
                )}
              </div>
              <h4 className="font-display font-bold text-sm text-[var(--ink)] truncate">
                {heading}
              </h4>
            </div>

            <button
              type="button"
              onClick={() => dismissAchievementToast(batch.id)}
              aria-label="Dismiss achievement notification"
              title="Dismiss"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Compact Event Rows (Max 4) */}
          <ul className="space-y-1.5">
            {visibleItems.map((item) => {
              const visual = getToastItemVisual(item);
              const badgeLabel = item.kind === 'crown' ? 'Crown' : item.tierLabel;
              return (
                <li
                  key={item.id}
                  className={cn(
                    'px-2.5 py-2 rounded-xl border flex items-start gap-2.5 min-w-0',
                    visual.rowClass
                  )}
                >
                  <span className="text-sm leading-none mt-0.5 shrink-0" aria-hidden="true">
                    {item.kind === 'crown' ? '👑' : '🏅'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-display font-bold text-xs text-[var(--ink)] truncate">
                        {item.title}
                      </span>
                      {badgeLabel && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider shrink-0',
                            visual.pillClass
                          )}
                        >
                          {badgeLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted)] truncate mt-0.5">
                      <strong className="text-[var(--ink)] font-semibold">
                        {item.playerLabel}
                      </strong>{' '}
                      · {item.detailLabel}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          {overflowCount > 0 && (
            <p className="text-[11px] font-mono font-semibold text-[var(--muted)] text-center pt-0.5 tabular-nums">
              +{formatNumber(overflowCount)} more unlocked this session
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AchievementUnlockToast;
