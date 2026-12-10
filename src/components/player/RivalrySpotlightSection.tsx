import React from 'react';
import { Link } from 'react-router-dom';
import { Flame, ShieldAlert, Swords, Trophy, ArrowUpRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { PlayerAvatar } from './PlayerAvatar';
import { cn } from '../ui/cn';
import { formatCount, formatNumber } from '../../lib/utils';
import { buildStatsPlayersUrl } from '../../lib/statsNavigation';
import {
  CLOSEST_RIVALRY_PREFERRED_PLAYS,
  type HeadToHeadFormItem,
  type HeadToHeadPairRecord,
  type PlayerRivalrySpotlight,
} from '../../lib/playerMetrics';
import type { Player } from '../../types';

interface RivalrySpotlightSectionProps {
  spotlight: PlayerRivalrySpotlight;
  playerId: string;
  playerName: string;
  getPlayerHref?: (playerId: string) => string;
  getCompareHref?: (playerId: string, opponentId: string) => string;
}

function buildFallbackPlayer(record: HeadToHeadPairRecord): Player {
  return (
    record.opponentPlayer ?? {
      id: record.opponentId,
      name: record.opponentName,
      avatar: '🎲',
      color: '#6366f1',
      createdAt: '',
    }
  );
}

const OUTCOME_STYLE: Record<
  HeadToHeadFormItem['outcome'],
  { dotClass: string; label: string }
> = {
  win: {
    dotClass: 'bg-[var(--good)] ring-[var(--good)]/25',
    label: 'Win',
  },
  loss: {
    dotClass: 'bg-[var(--bad)] ring-[var(--bad)]/25',
    label: 'Loss',
  },
  tie: {
    dotClass: 'bg-[var(--muted)]/55 ring-[var(--muted)]/20',
    label: 'Tie',
  },
};

export const HeadToHeadFormStrip: React.FC<{
  form: readonly HeadToHeadFormItem[];
  opponentName: string;
  compact?: boolean;
}> = ({ form, opponentName, compact = false }) => {
  if (!form || form.length === 0) return null;

  return (
    <div className={cn('space-y-1.5', !compact && 'pt-2.5 border-t border-[var(--line)]')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Last {form.length} H2H (oldest → newest)
        </span>
        <div
          className="inline-flex items-center gap-1.5"
          role="list"
          aria-label={`Last ${form.length} head-to-head results against ${opponentName}, oldest to newest`}
        >
          {form.map((item, idx) => {
            const cfg = OUTCOME_STYLE[item.outcome];
            const datePart = item.datePlayed ? ` (${item.datePlayed})` : '';
            const tooltip = `${cfg.label} vs ${opponentName} · ${item.gameName}${datePart}`;
            return (
              <span
                key={`${item.sessionId}-${idx}`}
                role="listitem"
                title={tooltip}
                aria-label={tooltip}
                className={cn(
                  'w-3 h-3 rounded-full ring-2 shrink-0 inline-block transition-transform hover:scale-125',
                  cfg.dotClass
                )}
              />
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-3 text-[10px] text-[var(--muted)] font-medium">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[var(--good)] inline-block" />
          Win
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[var(--bad)] inline-block" />
          Loss
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[var(--muted)]/55 inline-block" />
          Tie
        </span>
      </div>
    </div>
  );
};

const OpponentHeader: React.FC<{
  record: HeadToHeadPairRecord;
  scoreClassName: string;
  getPlayerHref?: (playerId: string) => string;
}> = ({ record, scoreClassName, getPlayerHref }) => {
  const avatarPlayer = buildFallbackPlayer(record);
  const canNavigate = Boolean(record.opponentPlayer);
  const opponentHref = getPlayerHref ? getPlayerHref(record.opponentId) : `/players/${record.opponentId}`;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <PlayerAvatar player={avatarPlayer} size="md" className="shrink-0" />
        <div className="min-w-0">
          {canNavigate ? (
            <Link
              to={opponentHref}
              className="font-display font-bold text-base text-[var(--ink)] hover:text-[var(--accent)] transition-colors inline-flex items-center gap-1 max-w-full group"
            >
              <span className="truncate">{record.opponentName}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity" />
            </Link>
          ) : (
            <span className="font-display font-bold text-base text-[var(--ink)] truncate block">
              {record.opponentName}
            </span>
          )}
          <p className="text-xs text-[var(--muted)] tabular-nums">
            {record.winRate}% H2H · {formatCount(record.sharedPlays, 'shared play')}
          </p>
        </div>
      </div>

      <div className="text-right shrink-0 tabular-nums">
        <div className={cn('font-mono font-black text-lg leading-tight whitespace-nowrap', scoreClassName)}>
          {formatNumber(record.wins)} – {formatNumber(record.losses)}
        </div>
        {record.ties > 0 && (
          <span className="text-[10px] font-mono text-[var(--muted)]">
            {formatCount(record.ties, 'tie')}
          </span>
        )}
      </div>
    </div>
  );
};

const ComparePairLink: React.FC<{
  playerId: string;
  record: HeadToHeadPairRecord;
  getCompareHref?: (playerId: string, opponentId: string) => string;
}> = ({ playerId, record, getCompareHref }) => {
  if (!record.opponentPlayer) return null;
  const compareHref = getCompareHref
    ? getCompareHref(playerId, record.opponentId)
    : buildStatsPlayersUrl([playerId, record.opponentId]);
  return (
    <Link
      to={compareHref}
      aria-label={`Compare H2H with ${record.opponentName}`}
      title={`Compare head-to-head with ${record.opponentName} in Stats`}
      className="inline-flex items-center gap-1 min-h-[28px] px-2.5 py-1 rounded-lg bg-[var(--card-2)] hover:bg-[var(--accent-soft)] border border-[var(--line)] hover:border-[var(--accent)]/40 text-[11px] font-bold text-[var(--ink)] hover:text-[var(--accent)] transition-colors shrink-0"
    >
      <Swords className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
      <span>H2H</span>
    </Link>
  );
};

export const RivalrySpotlightSection: React.FC<RivalrySpotlightSectionProps> = ({
  spotlight,
  playerId,
  playerName,
  getPlayerHref,
  getCompareHref,
}) => {
  const { nemesis, favoriteRival, closestRivalry, minSharedPlays } = spotlight;
  const closestPreferredPlays = Math.max(minSharedPlays, CLOSEST_RIVALRY_PREFERRED_PLAYS);
  const minPlaysLabel = formatNumber(minSharedPlays);
  const closestBadgePlaysLabel = formatNumber(
    closestRivalry?.usedFallbackThreshold ? minSharedPlays : closestPreferredPlays
  );

  return (
    <section aria-label="Rivalry Spotlight" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display font-bold text-lg text-[var(--ink)] flex items-center gap-2">
          <Swords className="w-5 h-5 text-[var(--accent)] shrink-0" />
          <span>Rivalry Spotlight</span>
        </h2>
        <span className="text-xs text-[var(--muted)]">
          Head-to-head table records for {playerName}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. NEMESIS */}
        <Card className="p-4 sm:p-5 flex flex-col justify-between space-y-3 border border-[var(--bad)]/30 bg-[var(--card)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--bad)]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Nemesis
              </span>
              {nemesis && nemesis.opponentPlayer ? (
                <ComparePairLink playerId={playerId} record={nemesis} getCompareHref={getCompareHref} />
              ) : (
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  Toughest matchup
                </span>
              )}
            </div>

            {nemesis ? (
              <OpponentHeader record={nemesis} scoreClassName="text-[var(--bad)]" getPlayerHref={getPlayerHref} />
            ) : (
              <div className="py-3.5 px-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                <p className="text-xs font-semibold text-[var(--ink-2)]">
                  No nemesis detected
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  Requires ≥ {minPlaysLabel} shared competitive plays against an opponent with more H2H wins.
                </p>
              </div>
            )}
          </div>

          <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2 flex items-center justify-between">
            <span>Lowest H2H win rate (≥ {minPlaysLabel} plays)</span>
            {nemesis && (
              <span className="font-mono font-bold text-[var(--bad)] tabular-nums">
                {formatNumber(nemesis.wins - nemesis.losses)}
              </span>
            )}
          </div>
        </Card>

        {/* 2. FAVORITE RIVAL */}
        <Card className="p-4 sm:p-5 flex flex-col justify-between space-y-3 border border-[var(--good)]/30 bg-[var(--card)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--good)]">
                <Trophy className="w-4 h-4 shrink-0" />
                Favorite Rival
              </span>
              {favoriteRival && favoriteRival.opponentPlayer ? (
                <ComparePairLink playerId={playerId} record={favoriteRival} getCompareHref={getCompareHref} />
              ) : (
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  Strongest edge
                </span>
              )}
            </div>

            {favoriteRival ? (
              <OpponentHeader record={favoriteRival} scoreClassName="text-[var(--good)]" getPlayerHref={getPlayerHref} />
            ) : (
              <div className="py-3.5 px-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                <p className="text-xs font-semibold text-[var(--ink-2)]">
                  No favorite rival yet
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  Requires ≥ {minPlaysLabel} shared competitive plays against an opponent you lead H2H.
                </p>
              </div>
            )}
          </div>

          <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2 flex items-center justify-between">
            <span>Highest H2H win rate (≥ {minPlaysLabel} plays)</span>
            {favoriteRival && (
              <span className="font-mono font-bold text-[var(--good)] tabular-nums">
                +{formatNumber(favoriteRival.wins - favoriteRival.losses)}
              </span>
            )}
          </div>
        </Card>

        {/* 3. CLOSEST RIVALRY */}
        <Card className="p-4 sm:p-5 flex flex-col justify-between space-y-3 border border-[var(--accent)]/35 bg-[var(--card)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-text)]">
                <Flame className="w-4 h-4 shrink-0" />
                Closest Rivalry
              </span>
              {closestRivalry && closestRivalry.opponentPlayer ? (
                <ComparePairLink playerId={playerId} record={closestRivalry} getCompareHref={getCompareHref} />
              ) : (
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  ≥ {closestBadgePlaysLabel} plays
                </span>
              )}
            </div>

            {closestRivalry ? (
              <OpponentHeader record={closestRivalry} scoreClassName="text-[var(--ink)]" getPlayerHref={getPlayerHref} />
            ) : (
              <div className="py-3.5 px-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] space-y-1">
                <p className="text-xs font-semibold text-[var(--ink-2)]">
                  No close rivalry yet
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  {closestPreferredPlays > minSharedPlays
                    ? `Requires ≥ ${formatNumber(closestPreferredPlays)} shared competitive plays (or ≥ ${minPlaysLabel} fallback) with an opponent.`
                    : `Requires ≥ ${minPlaysLabel} shared competitive plays with an opponent.`}
                </p>
              </div>
            )}
          </div>

          {closestRivalry ? (
            <HeadToHeadFormStrip
              form={closestRivalry.recentForm}
              opponentName={closestRivalry.opponentName}
            />
          ) : (
            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line)] pt-2">
              Tightest win–loss differential (≥ {formatNumber(closestPreferredPlays)} plays)
            </div>
          )}
        </Card>
      </div>
    </section>
  );
};

export default RivalrySpotlightSection;
