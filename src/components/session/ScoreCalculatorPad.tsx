import React from 'react';
import { Delete } from 'lucide-react';
import { cn } from '../ui/cn';
import {
  applyCalculatorKey,
  evaluateScoreExpression,
  evaluateScoreExpressionLoose,
  formatScoreNumber,
  resolveCommittedScore,
  type CalculatorKey,
} from '../../lib/scoreExpression';

export interface ScoreCalculatorPadProps {
  initialExpression: string;
  fallbackScore?: number;
  onCommit: (score: number | undefined, formatted: string, shouldClose: boolean) => void;
  drawerRef?: React.Ref<HTMLDivElement>;
}

const KEY_BASE =
  'min-h-[42px] rounded-xl border font-mono font-bold touch-manipulation select-none active:scale-95 active:brightness-110 transition-transform duration-75 cursor-pointer';
const DIGIT_KEY = `${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] text-sm text-[var(--ink)] hover:bg-[var(--card-3)]`;
const OP_KEY = `${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] text-base text-[var(--accent)] hover:bg-[var(--card-3)]`;

export const ScoreCalculatorPad: React.FC<ScoreCalculatorPadProps> = React.memo(
  ({ initialExpression, fallbackScore, onCommit, drawerRef }) => {
    const [expr, setExpr] = React.useState<string>(initialExpression);
    const latestExprRef = React.useRef<string>(initialExpression);
    const fallbackScoreRef = React.useRef<number | undefined>(fallbackScore);
    fallbackScoreRef.current = fallbackScore;
    const dirtyRef = React.useRef<boolean>(false);
    const committedRef = React.useRef<boolean>(false);
    const onCommitRef = React.useRef(onCommit);
    onCommitRef.current = onCommit;

    // Commit any pending edits if the calculator is closed or switched to another player.
    React.useEffect(() => {
      return () => {
        if (dirtyRef.current && !committedRef.current) {
          const { score, formatted } = resolveCommittedScore(
            latestExprRef.current,
            fallbackScoreRef.current
          );
          onCommitRef.current(score, formatted, false);
        }
      };
    }, []);

    const pressKey = (key: CalculatorKey) => {
      setExpr((prev) => {
        const next = applyCalculatorKey(prev, key);
        latestExprRef.current = next;
        dirtyRef.current = true;
        committedRef.current = false;
        return next;
      });
    };

    const handleEquals = () => {
      const { score, formatted } = resolveCommittedScore(
        latestExprRef.current,
        fallbackScoreRef.current
      );
      latestExprRef.current = formatted;
      dirtyRef.current = false;
      committedRef.current = true;
      setExpr(formatted);
      onCommitRef.current(score, formatted, false);
    };

    const handleDone = () => {
      const { score, formatted } = resolveCommittedScore(
        latestExprRef.current,
        fallbackScoreRef.current
      );
      latestExprRef.current = formatted;
      dirtyRef.current = false;
      committedRef.current = true;
      onCommitRef.current(score, formatted, true);
    };

    const effectivePreview = evaluateScoreExpression(expr) ?? evaluateScoreExpressionLoose(expr);

    return (
      <div
        ref={drawerRef}
        className="mt-2.5 pt-2.5 border-t border-[var(--line)] space-y-2 min-w-0 max-w-full"
      >
        <div className="w-full rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] px-3 py-2 flex items-center justify-between gap-2 min-w-0">
          <span className="font-mono text-sm font-semibold text-[var(--ink)] overflow-x-auto whitespace-nowrap min-w-0">
            {expr || <span className="text-[var(--muted)]">0</span>}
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
            onClick={() => pressKey('clear')}
            className={`${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] text-xs text-[var(--bad)] hover:bg-[var(--card-3)]`}
          >
            C
          </button>
          <button
            type="button"
            onClick={() => pressKey('backspace')}
            aria-label="Backspace"
            className={`${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--card-3)]`}
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => pressKey('negate')}
            title="Toggle negative sign"
            className={`${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] text-sm text-[var(--ink)] hover:bg-[var(--card-3)]`}
          >
            ±
          </button>
          <button
            type="button"
            onClick={() => pressKey('*')}
            aria-label="Multiply"
            className={OP_KEY}
          >
            ×
          </button>

          {(['7', '8', '9'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressKey(d)}
              className={DIGIT_KEY}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => pressKey('-')}
            aria-label="Subtract or negative"
            className={OP_KEY}
          >
            −
          </button>

          {(['4', '5', '6'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressKey(d)}
              className={DIGIT_KEY}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => pressKey('+')}
            aria-label="Add"
            className={OP_KEY}
          >
            +
          </button>

          {(['1', '2', '3'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressKey(d)}
              className={DIGIT_KEY}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleEquals}
            aria-label="Evaluate"
            className={`${KEY_BASE} bg-[var(--accent)]/15 border-[var(--accent)]/40 text-base font-extrabold text-[var(--accent)] hover:bg-[var(--accent)]/25`}
          >
            =
          </button>

          <button
            type="button"
            onClick={() => pressKey('0')}
            className={`col-span-2 ${DIGIT_KEY}`}
          >
            0
          </button>
          <button
            type="button"
            onClick={() => pressKey('.')}
            className={`${KEY_BASE} bg-[var(--card-2)] border-[var(--line)] text-base text-[var(--ink)] hover:bg-[var(--card-3)]`}
          >
            .
          </button>
          <button
            type="button"
            onClick={handleDone}
            className={`${KEY_BASE} bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)] text-xs font-extrabold hover:opacity-95`}
          >
            Done
          </button>
        </div>
      </div>
    );
  }
);

ScoreCalculatorPad.displayName = 'ScoreCalculatorPad';
export default ScoreCalculatorPad;
