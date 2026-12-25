/**
 * Safe pure TypeScript arithmetic expression parser for Quick Total scoring.
 * Never uses eval() or new Function().
 */

const MAX_EXPRESSION_LENGTH = 120;
const MAX_ABS_SCORE = 1e9;

/**
 * Normalize Unicode operators and trim surrounding whitespace.
 */
export function normalizeScoreExpression(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00D7\u00B7xX]/g, '*');
}

function cleanScoreNumber(value: number): number | null {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_ABS_SCORE) return null;
  const cleaned = Number.isInteger(value) ? value : Math.round(value * 1e6) / 1e6;
  if (!Number.isFinite(cleaned) || Math.abs(cleaned) > MAX_ABS_SCORE) return null;
  return Object.is(cleaned, -0) ? 0 : cleaned;
}

/**
 * Format a numeric score without floating-point noise or "-0".
 */
export function formatScoreNumber(value: number): string {
  const cleaned = cleanScoreNumber(value);
  return cleaned === null ? '' : String(cleaned);
}

/**
 * Returns true if the normalized expression contains an operator at index >= 1,
 * distinguishing expressions like "-20+55-3" or "12+5" from standalone numbers like "-20".
 */
export function isScoreExpression(raw: string): boolean {
  const compact = normalizeScoreExpression(raw).replace(/\s+/g, '');
  if (compact.length < 2) return false;
  for (let i = 1; i < compact.length; i += 1) {
    const ch = compact[i];
    if (ch === '+' || ch === '-' || ch === '*') {
      return true;
    }
  }
  return false;
}

/**
 * Safely evaluate a Quick Total arithmetic expression supporting +, -, *, unary +/-,
 * integers, and decimals. Returns null for empty or invalid expressions.
 */
export function evaluateScoreExpression(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const normalized = normalizeScoreExpression(raw);
  if (!normalized || normalized.length > MAX_EXPRESSION_LENGTH) return null;

  const compact = normalized.replace(/\s+/g, '');
  if (!compact || !/^[0-9.+\-*]+$/.test(compact)) return null;

  let index = 0;

  const parseNumber = (): number | null => {
    const start = index;
    let sawDigitBeforeDot = false;
    let sawDot = false;
    let sawDigitAfterDot = false;

    while (index < compact.length) {
      const ch = compact[index];
      if (ch >= '0' && ch <= '9') {
        if (sawDot) {
          sawDigitAfterDot = true;
        } else {
          sawDigitBeforeDot = true;
        }
        index += 1;
      } else if (ch === '.') {
        if (sawDot) {
          return null;
        }
        sawDot = true;
        index += 1;
      } else {
        break;
      }
    }

    if (sawDot && !sawDigitBeforeDot && !sawDigitAfterDot) return null;
    if (!sawDigitBeforeDot && !sawDigitAfterDot) return null;
    // Reject trailing dot without digits like "12." if immediately followed by end? Wait: allow "12."? No, wait: keep strict Number: digits ('.' digits)? | '.' digits
    if (sawDot && !sawDigitAfterDot) return null;

    const numStr = compact.slice(start, index);
    const parsed = Number(numStr);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const parseUnary = (): number | null => {
    if (index >= compact.length) return null;
    const ch = compact[index];
    if (ch === '+') {
      index += 1;
      return parseUnary();
    }
    if (ch === '-') {
      index += 1;
      const operand = parseUnary();
      return operand === null ? null : -operand;
    }
    return parseNumber();
  };

  const parseTerm = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;

    while (index < compact.length && compact[index] === '*') {
      index += 1;
      const right = parseUnary();
      if (right === null) return null;
      left = left * right;
      if (!Number.isFinite(left)) return null;
    }

    return left;
  };

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (index < compact.length && (compact[index] === '+' || compact[index] === '-')) {
      const op = compact[index];
      index += 1;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }

    return left;
  };

  const result = parseExpr();
  if (result === null || index !== compact.length) return null;
  return cleanScoreNumber(result);
}

/**
 * Evaluate a score expression while editing: if strict evaluation fails because of
 * trailing operators (e.g. "40+" or "-20+55-"), strip trailing operators and evaluate.
 */
export function evaluateScoreExpressionLoose(raw: string): number | null {
  const strict = evaluateScoreExpression(raw);
  if (strict !== null) return strict;

  const compact = normalizeScoreExpression(raw).replace(/\s+/g, '');
  const trimmedTrailingOps = compact.replace(/[+\-*.]+$/, '');
  if (!trimmedTrailingOps) return null;
  return evaluateScoreExpression(trimmedTrailingOps);
}

export type CalculatorKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | '+'
  | '-'
  | '*'
  | 'negate'
  | 'backspace'
  | 'clear'
  | 'equals';

/**
 * Toggle the sign of the trailing term inside a Quick Total score expression.
 */
export function toggleLastTermSign(expr: string): string {
  const compact = normalizeScoreExpression(expr).replace(/\s+/g, '');
  if (!compact) return '-';
  if (compact === '-') return '';

  const trailingNumMatch = compact.match(/^(.*?)([+\-*]?)(-?)(\d*\.?\d+)$/);
  if (trailingNumMatch) {
    const [, head, prevOp, minusSign, digits] = trailingNumMatch;
    if (!head && !prevOp) {
      return minusSign ? digits : `-${digits}`;
    }
    if (!head && prevOp === '-' && !minusSign) {
      return digits;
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

/**
 * Pure reducer step for the inline Quick Total calculator keypad.
 */
export function applyCalculatorKey(currentExpr: string, key: CalculatorKey): string {
  const current = normalizeScoreExpression(currentExpr).replace(/\s+/g, '');

  if (key === 'clear') return '';
  if (key === 'backspace') return current.slice(0, -1);
  if (key === 'negate') return toggleLastTermSign(current);
  if (key === 'equals') {
    const evaluated = evaluateScoreExpressionLoose(current);
    return evaluated !== null ? formatScoreNumber(evaluated) : current;
  }

  if (key === '.') {
    const parts = current.split(/[+\-*]/);
    const activeToken = parts[parts.length - 1] ?? '';
    if (activeToken.includes('.')) return current;
    if (current === '' || /[+\-*]$/.test(current)) {
      return `${current}0.`;
    }
    return `${current}.`;
  }

  if (key === '-') {
    if (current === '') return '-';
    if (current.endsWith('-')) return current;
    return `${current}-`;
  }

  if (key === '+' || key === '*') {
    if (current === '' || current === '-' || current === '+') return current;
    if (/[+\-*]{2}$/.test(current)) {
      return current.slice(0, -2) + key;
    }
    if (/[+\-*]$/.test(current)) {
      return current.slice(0, -1) + key;
    }
    return `${current}${key}`;
  }

  // Digit '0'..'9'
  if (current === '0') return key;
  if (/[+\-*]0$/.test(current)) {
    return current.slice(0, -1) + key;
  }
  return `${current}${key}`;
}

/**
 * Resolve a calculator expression into a final numeric score and clean display string.
 * When a non-empty expression is malformed (e.g. "12+*5"), preserves `fallbackScore`
 * instead of silently erasing an existing valid score.
 */
export function resolveCommittedScore(
  expr: string,
  fallbackScore?: number
): { score: number | undefined; formatted: string } {
  const trimmed = typeof expr === 'string' ? expr.trim() : '';
  if (!trimmed) {
    return { score: undefined, formatted: '' };
  }
  const evaluated = evaluateScoreExpressionLoose(trimmed);
  if (evaluated === null) {
    if (typeof fallbackScore === 'number' && Number.isFinite(fallbackScore)) {
      const safeFallback = cleanScoreNumber(fallbackScore);
      if (safeFallback !== null) {
        return { score: safeFallback, formatted: formatScoreNumber(safeFallback) };
      }
    }
    return { score: undefined, formatted: '' };
  }
  return { score: evaluated, formatted: formatScoreNumber(evaluated) };
}
