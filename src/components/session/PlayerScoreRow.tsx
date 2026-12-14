import React from 'react';
import { Calculator, Crown, Delete } from 'lucide-react';
import { Player, PlayerScore } from '../../types';
import { PlayerAvatar } from '../player/PlayerAvatar';
import { cn } from '../ui/cn';
import {
  evaluateScoreExpression,
  evaluateScoreExpressionLoose,
  formatScoreNumber,
  isScoreExpression,
  normalizeScoreExpression,
} from '../../lib/scoreExpression';

export interface PlayerScoreRowProps {
  playerScore: PlayerScore;
  player?: Player;
  isCoop?: boolean;
  winnerReadOnly?: boolean;
  isCalculatorOpen?: boolean;
  onToggleCalculator?: () => void;
  onInputFocus?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
  enterKeyHint?: 'next' | 'done';
  onEnterKey?: () => void;
  onScoreChange: (playerId: string, score: number | undefined) => void;
  onToggleWinner: (playerId: string) => void;
}

const ALLOWED_INPUT_PATTERN = /^[0-9.+\-*\u2212\u2013\u2014\u00D7\u00B7xX\s]*$/;

function toggleLastTermSign(expr: string): string {
  const compact = normalizeScoreExpression(expr).replace(/\s+/g, '');
  if (!compact) return '-';
  if (compact === '-') return '';

  // Match optional operator prefix + optional negative sign + trailing number (if any)
  const trailingNumMatch = compact.match(/^(.*?)([+\-*]?)(-?)(\d*\.?\d+)$/);
  if (trailingNumMatch) {
    const [, head, prevOp, minusSign, digits] = trailingNumMatch;
    if (!head && !prevOp) {
      return minusSign ? digits : `-${digits}`;
    }
    if (prevOp === '+' && !minusSign) {
      return `${head}+-${digits}`;
    }
    if (prevOp === '-' && !minusSign) {
      return `${head}+${digits}`;
    }
    if (prevOp === '*' && !minusSign) {
      return `${head}*-${digits}`;
    }
    if (minusSign === '-') {
      return `${head}${prevOp}${digits}`;
    }
  }

  if (compact.endsWith('+-') || compact.endsWith('*-')) {
    return compact.slice(0, -1);
  }
  if (compact.endsWith('+') || compact.endsWith('*')) {
    return `${compact}-`;
  }
  if (compact.endsWith('-')) {
    return compact.slice(0, -1);
  }
  return compact.startsWith('-') ? compact.slice(1) : `-${compact}`;
}

export const PlayerScoreRow: React.FC<PlayerScoreRowProps> = ({
  playerScore,
  player,
  isCoop = false,
  winnerReadOnly = false,
  isCalculatorOpen,
  onToggleCalculator,
  onInputFocus,
  inputRef,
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

  const calcOpen = isCalculatorOpen ?? localCalcOpen;

  const toggleCalc = () => {
    if (onToggleCalculator) {
      onToggleCalculator();
    } else {
      setLocalCalcOpen((prev) => !prev);
    }
  };

  const closeCalc = () => {
    if (calcOpen) {
      if (onToggleCalculator) {
        onToggleCalculator();
      } else {
        setLocalCalcOpen(false);
      }
    }
  };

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

  const applyExpression = (nextRaw: string) => {
    latestExprRef.current = nextRaw;
    setRawInput(nextRaw);
    if (nextRaw.trim() === '' || nextRaw.trim() === '-') {
      onScoreChange(playerScore.playerId, undefined);
      return;
    }
    const evaluated = evaluateScoreExpressionLoose(nextRaw);
    onScoreChange(playerScore.playerId, evaluated ?? undefined);
  };

  const commitExpression = (collapseDrawer = false) => {
    const resolved = evaluateScoreExpressionLoose(latestExprRef.current);
    if (resolved !== null) {
      const formatted = formatScoreNumber(resolved);
      latestExprRef.current = formatted;
      setRawInput(formatted);
      onScoreChange(playerScore.playerId, resolved);
    } else {
      latestExprRef.current = '';
      setRawInput(null);
      onScoreChange(playerScore.playerId, undefined);
    }
    if (collapseDrawer) {
      closeCalc();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!ALLOWED_INPUT_PATTERN.test(val)) {
      return;
    }
    if (val === '') {
      latestExprRef.current = '';
      setRawInput('');
      onScoreChange(playerScore.playerId, undefined);
      return;
    }
    applyExpression(val);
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
    const current = rawInput !== null ? rawInput : latestExprRef.current;
    const resolved = evaluateScoreExpressionLoose(current);
    if (resolved !== null) {
      latestExprRef.current = formatScoreNumber(resolved);
      setRawInput(null);
      onScoreChange(playerScore.playerId, resolved);
    } else {
      latestExprRef.current = '';
      setRawInput(null);
      onScoreChange(playerScore.playerId, undefined);
    }
  };

  const handleKeypadDigit = (digit: string) => {
    const current = normalizeScoreExpression(latestExprRef.current).replace(/\s+/g, '');
    if (current === '0') {
      applyExpression(digit);
      return;
    }
    if (/[+\-*]0$/.test(current)) {
      applyExpression(current.slice(0, -1) + digit);
      return;
    }
    applyExpression(current + digit);
  };

  const handleKeypadDecimal = () => {
    const current = normalizeScoreExpression(latestExprRef.current).replace(/\s+/g, '');
    const parts = current.split(/[+\-*]/);
    const activeToken = parts[parts.length - 1] ?? '';
    if (activeToken.includes('.')) return;
    if (current === '' || /[+\-*]$/.test(current)) {
      applyExpression(`${current}0.`);
    } else {
      applyExpression(`${current}.`);
    }
  };

  const handleKeypadOperator = (op: '+' | '-' | '*') => {
    const current = normalizeScoreExpression(latestExprRef.current).replace(/\s+/g, '');
    if (op === '-') {
      if (current === '') {
        applyExpression('-');
        return;
      }
      if (current.endsWith('-')) return;
      if (current.endsWith('+') || current.endsWith('*')) {
        applyExpression(`${current}-`);
        return;
      }
      applyExpression(`${current}-`);
      return;
    }

    // '+' or '*'
    if (current === '' || current === '-' || current === '+') return;
    if (/[+\-*]{2}$/.test(current)) {
      applyExpression(current.slice(0, -2) + op);
      return;
    }
    if (/[+\-*]$/.test(current)) {
      applyExpression(current.slice(0, -1) + op);
      return;
    }
    applyExpression(`${current}${op}`);
  };

  const handleKeypadNegate = () => {
    const next = toggleLastTermSign(latestExprRef.current);
    applyExpression(next);
  };

  const handleKeypadBackspace = () => {
    const current = normalizeScoreExpression(latestExprRef.current).replace(/\s+/g, '');
    applyExpression(current.slice(0, -1));
  };

  const handleKeypadClear = () => {
    latestExprRef.current = '';
    setRawInput('');
    onScoreChange(playerScore.playerId, undefined);
  };

  return (
    <div
      className={cn(
        'flex flex-col p-3.5 rounded-2xl border transition-all duration-200',
        playerScore.isWinner
          ? isCoop
            ? 'bg-[var(--good-soft)] border-[var(--good)]/40 shadow-sm'
            : 'bg-amber-500/15 border-amber-500/45 shadow-sm'
          : 'bg-[var(--card)] border-[var(--line)]'
      )}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3">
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
          <div className="w-20 sm:w-28 flex items-center rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] focus-within:border-[var(--accent)] transition-all overflow-hidden">
            <input
              ref={inputRef}
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint={enterKeyHint}
              aria-label={`Score for ${playerScore.playerName}`}
              placeholder="0"
              value={displayVal}
              onFocus={(e) => {
                onInputFocus?.();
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
                  commitExpression(false);
                  if (onEnterKey) {
                    onEnterKey();
                  }
                } else if (e.key === '=') {
                  e.preventDefault();
                  commitExpression(false);
                }
              }}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              className={cn(
                'w-full min-w-0 min-h-[38px] sm:min-h-[42px] px-2.5 py-1.5 bg-transparent text-right font-mono font-bold text-sm sm:text-base tabular-nums focus:outline-none',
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
              'min-h-[38px] sm:min-h-[42px] min-w-[36px] sm:min-w-[40px] px-2 rounded-xl border inline-flex items-center justify-center transition-all cursor-pointer select-none',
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
              onClick={() => commitExpression(false)}
              className="px-1.5 py-0.5 rounded-md bg-[var(--card-2)] border border-[var(--line)] text-[11px] font-bold text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              title="Apply evaluated total"
            >
              =
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Fast Calculator Drawer */}
      {calcOpen && (
        <div
          ref={drawerRef}
          className="mt-2.5 pt-2.5 border-t border-[var(--line)] space-y-2"
        >
          <div className="w-full rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] px-3 py-2 flex items-center justify-between gap-2 min-w-0">
            <span className="font-mono text-sm font-semibold text-[var(--ink)] overflow-x-auto whitespace-nowrap min-w-0">
              {displayVal || <span className="text-[var(--muted)]">0</span>}
            </span>
            <span
              className={cn(
                'shrink-0 font-mono text-sm font-extrabold tabular-nums',
                effectivePreview === null
                  ? 'text-[var(--muted)]'
                  : effectivePreview < 0
                  ? 'text-[var(--bad)]'
                  : 'text-[var(--accent)]'
              )}
            >
              {effectivePreview !== null ? `= ${formatScoreNumber(effectivePreview)}` : '...'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={handleKeypadClear}
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-xs font-mono font-bold text-[var(--bad)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              C
            </button>
            <button
              type="button"
              onClick={handleKeypadBackspace}
              aria-label="Backspace"
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleKeypadNegate}
              title="Toggle negative sign"
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-sm font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              ±
            </button>
            <button
              type="button"
              onClick={() => handleKeypadOperator('*')}
              aria-label="Multiply"
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-base font-mono font-bold text-[var(--accent)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              ×
            </button>

            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleKeypadDigit(d)}
                className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-sm font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleKeypadOperator('-')}
              aria-label="Subtract or negative"
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-base font-mono font-bold text-[var(--accent)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              −
            </button>

            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleKeypadDigit(d)}
                className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-sm font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleKeypadOperator('+')}
              aria-label="Add"
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-base font-mono font-bold text-[var(--accent)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              +
            </button>

            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleKeypadDigit(d)}
                className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-sm font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => commitExpression(false)}
              aria-label="Evaluate"
              className="min-h-[38px] rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-base font-mono font-extrabold text-[var(--accent)] hover:bg-[var(--accent)]/25 active:scale-[0.98] transition-all cursor-pointer"
            >
              =
            </button>

            <button
              type="button"
              onClick={() => handleKeypadDigit('0')}
              className="col-span-2 min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-sm font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleKeypadDecimal}
              className="min-h-[38px] rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-base font-mono font-bold text-[var(--ink)] hover:bg-[var(--card-3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              .
            </button>
            <button
              type="button"
              onClick={() => commitExpression(true)}
              className="min-h-[38px] rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlayerScoreRow;
