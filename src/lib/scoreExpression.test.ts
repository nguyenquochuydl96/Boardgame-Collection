import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateScoreExpression,
  evaluateScoreExpressionLoose,
  formatScoreNumber,
  isScoreExpression,
  normalizeScoreExpression,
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
