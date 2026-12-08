import React from 'react';
import { Crown } from 'lucide-react';
import { Player, PlayerScore } from '../../types';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { cn } from '../ui/cn';

export interface PlayerScoreRowProps {
  playerScore: PlayerScore;
  player?: Player;
  isCoop?: boolean;
  winnerReadOnly?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  enterKeyHint?: 'next' | 'done';
  onEnterKey?: () => void;
  onScoreChange: (playerId: string, score: number | undefined) => void;
  onToggleWinner: (playerId: string) => void;
}

export const PlayerScoreRow: React.FC<PlayerScoreRowProps> = ({
  playerScore,
  player,
  isCoop = false,
  winnerReadOnly = false,
  inputRef,
  enterKeyHint,
  onEnterKey,
  onScoreChange,
  onToggleWinner,
}) => {
  const [rawInput, setRawInput] = React.useState<string | null>(null);

  const displayVal =
    rawInput !== null
      ? rawInput
      : playerScore.score !== undefined
      ? String(playerScore.score)
      : '';

  const isNegative = displayVal.startsWith('-') || (playerScore.score !== undefined && playerScore.score < 0);

  const handleToggleSign = () => {
    let current = displayVal.trim();
    if (current === '' || current === '0') {
      setRawInput('-');
      return;
    }
    if (current.startsWith('-')) {
      const positive = current.slice(1);
      setRawInput(positive);
      const parsed = Number(positive);
      onScoreChange(playerScore.playerId, !Number.isNaN(parsed) && positive !== '' ? parsed : undefined);
    } else {
      const negative = '-' + current;
      setRawInput(negative);
      const parsed = Number(negative);
      onScoreChange(playerScore.playerId, !Number.isNaN(parsed) ? parsed : undefined);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.trim();
    if (raw === '') {
      setRawInput('');
      onScoreChange(playerScore.playerId, undefined);
      return;
    }
    if (raw === '-') {
      setRawInput('-');
      onScoreChange(playerScore.playerId, undefined);
      return;
    }
    if (!/^-?\d*$/.test(raw)) {
      return;
    }
    // Strip redundant leading zeros: e.g. "05" -> "5", "-05" -> "-5", "00" -> "0"
    if (/^0\d+$/.test(raw)) {
      raw = raw.replace(/^0+/, '') || '0';
    } else if (/^-0\d+$/.test(raw)) {
      raw = '-' + (raw.replace(/^-0+/, '') || '0');
    }
    setRawInput(raw);
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      onScoreChange(playerScore.playerId, parsed);
    }
  };

  const handleInputBlur = () => {
    if (rawInput === '-' || rawInput === '') {
      setRawInput(null);
      onScoreChange(playerScore.playerId, undefined);
    } else {
      setRawInput(null);
    }
  };

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all duration-200',
        playerScore.isWinner
          ? isCoop
            ? 'bg-[var(--good-soft)] border-[var(--good)]/40 shadow-sm'
            : 'bg-amber-500/15 border-amber-500/45 shadow-sm'
          : 'bg-[var(--card)] border-[var(--line)]'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <PlayerAvatar
          player={player}
          name={playerScore.playerName}
          size="md"
        />
        <div className="min-w-0">
          <p className="font-display font-bold text-sm sm:text-base text-[var(--ink)] truncate">
            {playerScore.playerName}
          </p>
          {playerScore.rank && (
            <p className="text-xs text-[var(--muted)] tabular-nums">
              Rank #{playerScore.rank}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div className="w-20 sm:w-28 flex items-center rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] focus-within:border-[var(--accent)] transition-all overflow-hidden">
          {/* Tactile ± toggle button for mobile/iOS numeric keypad */}
          <button
            type="button"
            onClick={handleToggleSign}
            title="Toggle positive/negative sign (±)"
            aria-label={`Toggle negative score for ${playerScore.playerName}`}
            className={cn(
              'px-2.5 py-1.5 text-xs font-mono font-extrabold border-r transition-colors cursor-pointer select-none min-h-[38px] sm:min-h-[42px] flex items-center justify-center',
              isNegative
                ? 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/30'
                : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-3)] border-[var(--line-2)]'
            )}
          >
            ±
          </button>
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            enterKeyHint={enterKeyHint}
            aria-label={`Score for ${playerScore.playerName}`}
            placeholder="Score"
            value={displayVal}
            onFocus={(e) => {
              e.target.select();
            }}
            onClick={(e) => {
              if (e.currentTarget.value === '0') {
                e.currentTarget.select();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onEnterKey) {
                e.preventDefault();
                onEnterKey();
              }
            }}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            className={cn(
              'w-full min-w-0 min-h-[38px] sm:min-h-[42px] px-2 py-1.5 bg-transparent text-right font-mono font-bold text-sm sm:text-base tabular-nums focus:outline-none',
              isNegative ? 'text-[var(--bad)]' : 'text-[var(--ink)]'
            )}
          />
        </div>

        <button
          type="button"
          disabled={winnerReadOnly}
          aria-disabled={winnerReadOnly || undefined}
          title={winnerReadOnly ? 'Winners are automatically calculated from scores' : undefined}
          onClick={() => { if (!winnerReadOnly) onToggleWinner(playerScore.playerId); }}
          aria-label={
            isCoop
              ? `Toggle team victory for ${playerScore.playerName}`
              : winnerReadOnly
              ? `${playerScore.playerName} ${playerScore.isWinner ? 'is winner' : 'score status'}`
              : `Mark ${playerScore.playerName} as winner`
          }
          className={cn(
            'min-h-[38px] sm:min-h-[42px] min-w-[38px] sm:min-w-[42px] px-2 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-all select-none',
            winnerReadOnly ? 'cursor-default' : 'cursor-pointer',
            playerScore.isWinner
              ? isCoop
                ? 'bg-[var(--good)] text-white border-[var(--good)] shadow-sm font-black'
                : 'bg-amber-500 text-[#161311] border-amber-400 shadow-sm font-black'
              : winnerReadOnly
              ? 'bg-[var(--card-2)] text-[var(--muted)]/50 border-[var(--line)]'
              : 'bg-[var(--card-2)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:border-[var(--line-2)]'
          )}
        >
          {isCoop ? (
            <span className="text-sm">🤝</span>
          ) : (
            <Crown
              className={cn(
                'w-4 h-4',
                playerScore.isWinner ? 'fill-[#161311] text-[#161311]' : ''
              )}
            />
          )}
          <span className="hidden sm:inline">{isCoop ? (playerScore.isWinner ? 'Team Won' : 'Team Defeat') : 'Winner'}</span>
        </button>
      </div>
    </div>
  );
};

export default PlayerScoreRow;
