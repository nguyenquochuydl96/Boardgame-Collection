import React from 'react';
import { Calculator, Crown } from 'lucide-react';
import { Player, PlayerScore } from '../../types';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { ScoreCalculatorPad } from './ScoreCalculatorPad';
import { cn } from '../ui/cn';
import {
  evaluateScoreExpression,
  evaluateScoreExpressionLoose,
  formatScoreNumber,
  isScoreExpression,
  resolveCommittedScore,
} from '../../lib/scoreExpression';

export interface PlayerScoreRowProps {
  playerScore: PlayerScore;
  player?: Player;
  isCoop?: boolean;
  winnerReadOnly?: boolean;
  isCalculatorOpen?: boolean;
  onToggleCalculator?: (playerId: string) => void;
  onInputFocus?: (playerId: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  registerInputRef?: (playerId: string, el: HTMLInputElement | null) => void;
  enterKeyHint?: 'next' | 'done';
  onEnterKey?: (playerId: string) => void;
  onScoreChange: (playerId: string, score: number | undefined) => void;
  onToggleWinner: (playerId: string) => void;
}

const ALLOWED_INPUT_PATTERN = /^[0-9.+\-*\u2212\u2013\u2014\u00D7\u00B7xX\s]*$/;

export const PlayerScoreRow: React.FC<PlayerScoreRowProps> = React.memo(
  ({
    playerScore,
    player,
    isCoop = false,
    winnerReadOnly = false,
    isCalculatorOpen,
    onToggleCalculator,
    onInputFocus,
    inputRef,
    registerInputRef,
    enterKeyHint,
    onEnterKey,
    onScoreChange,
    onToggleWinner,
  }) => {
    const [rawInput, setRawInput] = React.useState<string | null>(null);
    const [localCalcOpen, setLocalCalcOpen] = React.useState(false);
    const calcButtonRef = React.useRef<HTMLButtonElement | null>(null);
    const drawerRef = React.useRef<HTMLDivElement | null>(null);
    const latestExprRef = React.useRef<string>('');
    const inputDirtyRef = React.useRef<boolean>(false);
    const onScoreChangeRef = React.useRef(onScoreChange);
    onScoreChangeRef.current = onScoreChange;
    const playerIdRef = React.useRef(playerScore.playerId);
    playerIdRef.current = playerScore.playerId;
    const lastValidScoreRef = React.useRef<number | undefined>(playerScore.score);
    lastValidScoreRef.current = playerScore.score;

    const calcOpen = isCalculatorOpen ?? localCalcOpen;

    // Flush unsubmitted direct-input edits if the row unmounts (e.g. changing wizard steps).
    React.useEffect(() => {
      return () => {
        if (inputDirtyRef.current) {
          const { score } = resolveCommittedScore(latestExprRef.current, lastValidScoreRef.current);
          onScoreChangeRef.current(playerIdRef.current, score);
        }
      };
    }, []);

    const toggleCalc = () => {
      if (onToggleCalculator) {
        onToggleCalculator(playerScore.playerId);
      } else {
        setLocalCalcOpen((prev) => !prev);
      }
    };

    const closeCalc = () => {
      if (calcOpen) {
        if (onToggleCalculator) {
          onToggleCalculator(playerScore.playerId);
        } else {
          setLocalCalcOpen(false);
        }
      }
    };

    const setCombinedInputRef = React.useCallback(
      (el: HTMLInputElement | null) => {
        if (typeof inputRef === 'function') {
          inputRef(el);
        } else if (inputRef && 'current' in inputRef) {
          (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
        }
        registerInputRef?.(playerScore.playerId, el);
      },
      [inputRef, registerInputRef, playerScore.playerId]
    );

    const displayVal =
      rawInput !== null
        ? rawInput
        : playerScore.score !== undefined
        ? formatScoreNumber(playerScore.score)
        : '';

    latestExprRef.current = displayVal;

    const strictEvaluated = evaluateScoreExpression(displayVal);
    const looseEvaluated = evaluateScoreExpressionLoose(displayVal);
    const effectivePreview = strictEvaluated ?? looseEvaluated;
    const hasExpression = isScoreExpression(displayVal);

    const isNegative =
      (effectivePreview !== null && effectivePreview < 0) ||
      (!hasExpression && displayVal.trim().startsWith('-')) ||
      (playerScore.score !== undefined && playerScore.score < 0);

    const commitCurrentInput = (collapseDrawer = false) => {
      const { score, formatted } = resolveCommittedScore(latestExprRef.current, lastValidScoreRef.current);
      latestExprRef.current = formatted;
      inputDirtyRef.current = false;
      setRawInput(score !== undefined ? formatted : null);
      onScoreChange(playerScore.playerId, score);
      if (collapseDrawer) {
        closeCalc();
      }
    };

    const handleCalculatorCommit = React.useCallback(
      (score: number | undefined, formatted: string, shouldClose: boolean) => {
        latestExprRef.current = formatted;
        inputDirtyRef.current = false;
        setRawInput(shouldClose ? null : formatted);
        onScoreChangeRef.current(playerIdRef.current, score);
        if (shouldClose) {
          if (onToggleCalculator) {
            onToggleCalculator(playerIdRef.current);
          } else {
            setLocalCalcOpen(false);
          }
        }
      },
      [onToggleCalculator]
    );

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      if (!ALLOWED_INPUT_PATTERN.test(val)) {
        return;
      }
      latestExprRef.current = val;
      inputDirtyRef.current = true;
      setRawInput(val);
    };

    const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      const nextTarget = e.relatedTarget as Node | null;
      if (
        nextTarget &&
        ((calcButtonRef.current && calcButtonRef.current.contains(nextTarget)) ||
          (drawerRef.current && drawerRef.current.contains(nextTarget)))
      ) {
        return;
      }
      if (!inputDirtyRef.current && rawInput === null) {
        return;
      }
      const current = rawInput !== null ? rawInput : latestExprRef.current;
      const { score, formatted } = resolveCommittedScore(current, lastValidScoreRef.current);
      latestExprRef.current = formatted;
      inputDirtyRef.current = false;
      setRawInput(null);
      onScoreChange(playerScore.playerId, score);
    };

    return (
      <div
        className={cn(
          'flex flex-col p-3.5 rounded-2xl border transition-colors duration-150 min-w-0 max-w-full',
          playerScore.isWinner
            ? isCoop
              ? 'bg-[var(--good-soft)] border-[var(--good)]/40 shadow-sm'
              : 'bg-amber-500/15 border-amber-500/45 shadow-sm'
            : 'bg-[var(--card)] border-[var(--line)]'
        )}
      >
        <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="w-20 sm:w-28 flex items-center rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] focus-within:border-[var(--accent)] transition-colors overflow-hidden">
              <input
                ref={setCombinedInputRef}
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint={enterKeyHint}
                aria-label={`Score for ${playerScore.playerName}`}
                placeholder="0"
                value={displayVal}
                onFocus={(e) => {
                  onInputFocus?.(playerScore.playerId);
                  if (!hasExpression && (e.currentTarget.value === '0' || e.currentTarget.value === '')) {
                    e.target.select();
                  }
                }}
                onClick={(e) => {
                  if (e.currentTarget.value === '0') {
                    e.currentTarget.select();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCurrentInput(false);
                    onEnterKey?.(playerScore.playerId);
                  } else if (e.key === '=') {
                    e.preventDefault();
                    commitCurrentInput(false);
                  }
                }}
                onChange={handleInputChange}
                onBlur={handleInputBlur}
                className={cn(
                  'w-full min-w-0 min-h-[38px] sm:min-h-[42px] px-2.5 py-1.5 bg-transparent text-right font-mono font-bold text-sm sm:text-base tabular-nums focus:outline-none touch-manipulation',
                  isNegative ? 'text-[var(--bad)]' : 'text-[var(--ink)]'
                )}
              />
            </div>

            <button
              ref={calcButtonRef}
              type="button"
              onClick={toggleCalc}
              title={`Toggle score calculator for ${playerScore.playerName}`}
              aria-label={`Toggle calculator for ${playerScore.playerName}`}
              aria-expanded={calcOpen}
              className={cn(
                'min-h-[38px] sm:min-h-[42px] min-w-[36px] sm:min-w-[40px] px-2 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer select-none touch-manipulation',
                calcOpen
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-xs'
                  : hasExpression
                  ? 'bg-[var(--accent)]/15 text-[var(--accent)] border-[var(--accent)]/40'
                  : 'bg-[var(--card-2)] text-[var(--muted)] border-[var(--line-2)] hover:text-[var(--ink)] hover:border-[var(--line)]'
              )}
            >
              <Calculator className="w-4 h-4" />
            </button>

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
                'min-h-[38px] sm:min-h-[42px] min-w-[38px] sm:min-w-[42px] px-2 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors select-none touch-manipulation',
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

        {/* Live expression preview strip when mini-calculator is collapsed */}
        {!calcOpen && hasExpression && (
          <div className="mt-2 pt-1.5 border-t border-[var(--line)]/60 flex items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[var(--muted)] truncate min-w-0">{displayVal}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={cn(
                  'font-bold tabular-nums',
                  effectivePreview === null
                    ? 'text-[var(--muted)]'
                    : effectivePreview < 0
                    ? 'text-[var(--bad)]'
                    : 'text-[var(--accent)]'
                )}
              >
                {effectivePreview !== null ? `= ${formatScoreNumber(effectivePreview)}` : '...'}
              </span>
              <button
                type="button"
                onClick={() => commitCurrentInput(false)}
                className="px-1.5 py-0.5 rounded-md bg-[var(--card-2)] border border-[var(--line)] text-[11px] font-bold text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer touch-manipulation select-none"
                title="Apply evaluated total"
              >
                =
              </button>
            </div>
          </div>
        )}

        {/* Zero-lag isolated local-state calculator drawer */}
        {calcOpen && (
          <ScoreCalculatorPad
            key={playerScore.playerId}
            initialExpression={displayVal}
            fallbackScore={playerScore.score}
            onCommit={handleCalculatorCommit}
            drawerRef={drawerRef}
          />
        )}
      </div>
    );
  }
);

PlayerScoreRow.displayName = 'PlayerScoreRow';
export default PlayerScoreRow;
