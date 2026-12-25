import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCalculatorKey,
  evaluateScoreExpression,
  evaluateScoreExpressionLoose,
  formatScoreNumber,
  isScoreExpression,
  normalizeScoreExpression,
  resolveCommittedScore,
  toggleLastTermSign,
  type CalculatorKey,
} from './scoreExpression';

test('evaluateScoreExpression parses plain numbers, negative numbers, and decimals', () => {
  assert.equal(evaluateScoreExpression('42'), 42);
  assert.equal(evaluateScoreExpression('0'), 0);
  assert.equal(evaluateScoreExpression('-15'), -15);
  assert.equal(Object.is(evaluateScoreExpression('-0'), 0), true);
  assert.equal(evaluateScoreExpression('12.5'), 12.5);
  assert.equal(evaluateScoreExpression('.5'), 0.5);
  assert.equal(evaluateScoreExpression('  +28 '), 28);
});

test('evaluateScoreExpression handles additions, subtractions, and unary combinations', () => {
  assert.equal(evaluateScoreExpression('120+18-5'), 133);
  assert.equal(evaluateScoreExpression('-20+55-3'), 32);
  assert.equal(evaluateScoreExpression('-10-5'), -15);
  assert.equal(evaluateScoreExpression('10+-5'), 5);
  assert.equal(evaluateScoreExpression('10--5'), 15);
  assert.equal(evaluateScoreExpression('0.1+0.2'), 0.3);
});

test('evaluateScoreExpression honors multiplication precedence and signed operands', () => {
  assert.equal(evaluateScoreExpression('3*4+5'), 17);
  assert.equal(evaluateScoreExpression('5+3*4'), 17);
  assert.equal(evaluateScoreExpression('3*-4'), -12);
  assert.equal(evaluateScoreExpression('-3*4'), -12);
  assert.equal(evaluateScoreExpression('10 - 2 * 3 + 4 * 5'), 24);
});

test('evaluateScoreExpression normalizes Unicode minus and multiply symbols', () => {
  assert.equal(normalizeScoreExpression(' 120 + 18 \u2212 5 '), '120 + 18 - 5');
  assert.equal(evaluateScoreExpression('120 + 18 \u2212 5'), 133);
  assert.equal(evaluateScoreExpression('3 \u00D7 4 + 2'), 14);
  assert.equal(evaluateScoreExpression('3 x 5 \u2013 1'), 14);
});

test('evaluateScoreExpression rejects empty, incomplete, or unsafe inputs', () => {
  const invalid = [
    '',
    '   ',
    '-',
    '+',
    '*',
    '.',
    '12.',
    '12+',
    '*5',
    '5**2',
    '10/2',
    '1.2.3',
    'alert(1)',
    '1+abc',
    '1+'.repeat(65),
  ];
  for (const raw of invalid) {
    assert.equal(evaluateScoreExpression(raw), null, `Expected null for ${JSON.stringify(raw)}`);
  }
});

test('evaluateScoreExpressionLoose handles trailing operators cleanly while editing', () => {
  assert.equal(evaluateScoreExpressionLoose('40+'), 40);
  assert.equal(evaluateScoreExpressionLoose('-20+55-'), 35);
  assert.equal(evaluateScoreExpressionLoose('12*'), 12);
  assert.equal(evaluateScoreExpressionLoose('12.'), 12);
  assert.equal(evaluateScoreExpressionLoose('-'), null);
  assert.equal(evaluateScoreExpressionLoose(''), null);
});

test('isScoreExpression and formatScoreNumber distinguish expressions from plain signed numbers', () => {
  assert.equal(isScoreExpression('-20'), false);
  assert.equal(isScoreExpression('42'), false);
  assert.equal(isScoreExpression('-20+55-3'), true);
  assert.equal(isScoreExpression('12+5'), true);
  assert.equal(isScoreExpression('3 \u00D7 4'), true);

  assert.equal(formatScoreNumber(-0), '0');
  assert.equal(formatScoreNumber(0.1 + 0.2), '0.3');
  assert.equal(formatScoreNumber(-15), '-15');
});

test('applyCalculatorKey handles rapid multi-round scoring, backspace, clear, negate, decimal guard, and Done commit', () => {
  const pressSeq = (initial: string, keys: CalculatorKey[]) =>
    keys.reduce((expr, k) => applyCalculatorKey(expr, k), initial);

  // 34 -> +5 -> = -> 39 -> +12 -> = -> 51
  assert.equal(pressSeq('34', ['+', '5']), '34+5');
  assert.equal(pressSeq('34', ['+', '5', 'equals']), '39');
  assert.equal(pressSeq('34', ['+', '5', 'equals', '+', '1', '2', 'equals']), '51');

  // 45 + 58 -> 103
  assert.equal(pressSeq('', ['4', '5', '+', '5', '8', 'equals']), '103');

  // Backspace & Clear
  assert.equal(pressSeq('34+5', ['backspace']), '34+');
  assert.equal(pressSeq('34+5', ['clear']), '');

  // Negate single term and trailing term
  assert.equal(toggleLastTermSign(''), '-');
  assert.equal(toggleLastTermSign('12'), '-12');
  assert.equal(toggleLastTermSign('-12'), '12');
  assert.equal(toggleLastTermSign('34+5'), '34+-5');
  assert.equal(toggleLastTermSign('34+-5'), '34+5');
  assert.equal(toggleLastTermSign('34-5'), '34+5');

  // Decimal guard prevents double dot inside same operand
  assert.equal(pressSeq('', ['1', '.', '2', '.', '5']), '1.25');
  assert.equal(pressSeq('', ['.', '5']), '0.5');

  // resolveCommittedScore on Done / switch player / close
  assert.deepEqual(resolveCommittedScore('34+5'), { score: 39, formatted: '39' });
  assert.deepEqual(resolveCommittedScore('34+'), { score: 34, formatted: '34' });
  assert.deepEqual(resolveCommittedScore(''), { score: undefined, formatted: '' });
  assert.deepEqual(resolveCommittedScore('-'), { score: undefined, formatted: '' });
});

test('scoreExpression guards overflow bounds (no Infinity) and preserves fallbackScore on malformed expressions', () => {
  // Huge overflow numbers must return null instead of Infinity
  assert.equal(evaluateScoreExpression('999999999999'), null);
  assert.equal(evaluateScoreExpression('1000000*1000000'), null);
  assert.equal(formatScoreNumber(1e305), '');
  assert.equal(evaluateScoreExpression('1000000000'), 1000000000);

  // Malformed non-empty expression preserves previous valid score instead of silently blanking
  assert.deepEqual(resolveCommittedScore('12+*5', 42), { score: 42, formatted: '42' });
  assert.deepEqual(resolveCommittedScore('12.3.4', -15), { score: -15, formatted: '-15' });
  // Explicitly clearing input still clears the score to undefined
  assert.deepEqual(resolveCommittedScore('', 42), { score: undefined, formatted: '' });
  assert.deepEqual(resolveCommittedScore('   ', 42), { score: undefined, formatted: '' });
});
