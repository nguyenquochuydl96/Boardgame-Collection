import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Crown, ChevronRight } from 'lucide-react';
import { PlaySession, Player, BoardGame } from '../../types';
import {
  formatDate,
  formatDuration,
  formatCount,
  isCoopSession,
  isWinOnlySession,
  getSessionWinners,
  formatWinnerBadgeText,
} from '../../lib/utils';
import { useGameStore } from '../../store/useGameStore';
import { formatNumber } from '../../lib/utils';
import { isPendingPointsResult, resolveSessionTeamScore } from '../../lib/sessionResults';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { GameCoverImage } from '../game/GameCoverImage';

export interface SessionCardProps {
  session: PlaySession;
  playersById?: Record<string, Player>;
  game?: BoardGame;
  hideDate?: boolean;
}

export const SessionCard: React.FC<SessionCardProps> = memo(({
  session,
  playersById = {},
  game: propGame,
  hideDate = false,
}) => {
  const storeGame = useGameStore((s) =>
    session.gameId ? s.games.find((g) => g.id === session.gameId) : undefined
  );
  const game = propGame || storeGame;

  const players = session.players || [];
  const displayGameName = game?.name || session.gameName;
  const displayGameCover = game
    ? { ...game, name: displayGameName, thumbnail: game.thumbnail || session.gameThumbnail }
    : { name: session.gameName, thumbnail: session.gameThumbnail };
  const isCoop = isCoopSession(session, game);
  const isWinOnly = isWinOnlySession(session, game);
  const winners = getSessionWinners(session, game);
  const resolvedWinners = winners.map((w) => ({
    ...w,
    playerName: playersById[w.playerId]?.name || w.playerName,
  }));
  const coopTeamScore = isCoop ? resolveSessionTeamScore(session) : undefined;
  const isResultPending = isPendingPointsResult(session);
  const winnerBadge = formatWinnerBadgeText(resolvedWinners);
  const scoreSuffix =
    !isWinOnly &&
    winners.length > 0 &&
    typeof winners[0].score === 'number' &&
    winners.every((w) => w.score === winners[0].score)
      ? ` · ${formatNumber(winners[0].score)}`
      : '';

  return (
    <div className="transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99]">
      <Link
        to={`/sessions/${session.id}`}
        className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] hover:border-[var(--line-2)] hover:shadow-md transition-all duration-200 group"
      >
        <GameCoverImage
          game={displayGameCover}
          className="w-14 h-16 sm:w-16 sm:h-20 rounded-xl shrink-0 border border-[var(--line)]"
          imgClassName="group-hover:scale-105 transition-transform duration-300"
          fallbackIconSize="text-xl"
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-display font-bold text-base sm:text-lg text-[var(--ink)] truncate group-hover:text-[var(--accent)] transition-colors">
                {displayGameName}
              </h3>
              {session.status === 'draft' || session.status === 'in_progress' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[10px] font-bold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                  In Progress
                </span>
              ) : isResultPending ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/30 text-[10px] font-bold shrink-0">
                  Result Pending
                </span>
              ) : null}
            </div>
            {isCoop && (session.coopOutcome === 'won' || winners.length > 0) ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--good-soft)] text-[var(--good)] border border-[var(--good)]/30 text-xs font-bold shrink-0">
                <span>🤝</span>
                <span>Team Win</span>
                {typeof coopTeamScore === 'number' && (
                  <span className="font-mono tabular-nums">· {formatNumber(coopTeamScore)}</span>
                )}
              </span>
            ) : isCoop ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad)]/30 text-xs font-bold shrink-0">
                <span>💀</span>
                <span>Team Defeat</span>
                {typeof coopTeamScore === 'number' && (
                  <span className="font-mono tabular-nums">· {formatNumber(coopTeamScore)}</span>
                )}
              </span>
            ) : !isResultPending && winners.length > 0 ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E5734F]/15 text-[#E5734F] border border-[#E5734F]/30 text-xs font-semibold shrink-0 max-w-[200px] sm:max-w-[280px]"
                title={winnerBadge.fullTitle}
              >
                <Crown className="w-3.5 h-3.5 fill-[#E5734F] text-[#E5734F] shrink-0" />
                <span className="truncate">{winnerBadge.label}</span>
                {scoreSuffix ? <span className="font-mono tabular-nums shrink-0">{scoreSuffix}</span> : null}
              </span>
            ) : null}
          </div>

          {( !hideDate || typeof session.durationMinutes === 'number' || session.location ) && (
            <div className="mt-1 flex items-center gap-3 text-xs text-[var(--muted)] flex-wrap tabular-nums font-medium">
              {!hideDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {formatDate(session.datePlayed)}
                </span>
              )}
              {typeof session.durationMinutes === 'number' ? (
                <>
                  {!hideDate && <span aria-hidden="true" className="opacity-40">·</span>}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    {formatDuration(session.durationMinutes)}
                  </span>
                </>
              ) : null}
              {session.location ? (
                <>
                  {(!hideDate || typeof session.durationMinutes === 'number') && (
                    <span aria-hidden="true" className="opacity-40">·</span>
                  )}
                  <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">{session.location}</span>
                  </span>
                </>
              ) : null}
            </div>
          )}

          {/* Players Facepile */}
          {players.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="flex -space-x-1.5 overflow-hidden">
                {players.slice(0, 5).map((p, idx) => {
                  const fullPlayer = playersById[p.playerId];
                  return (
                    <PlayerAvatar
                      key={p.playerId || idx}
                      name={fullPlayer?.name || p.playerName}
                      avatar={fullPlayer?.avatar}
                      size="sm"
                      className="ring-2 ring-[var(--card)]"
                    />
                  );
                })}
              </div>
              <span className="text-xs text-[var(--muted)] font-medium">
                {formatCount(players.length, 'player')}
              </span>
            </div>
          )}
        </div>

        <ChevronRight className="w-5 h-5 text-[var(--muted)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all shrink-0" />
      </Link>
    </div>
  );
});

export default SessionCard;
