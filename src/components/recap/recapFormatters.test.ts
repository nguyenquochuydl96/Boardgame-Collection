import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecapShareUrl,
  formatRecapDate,
  formatRecapDateRange,
  formatRecapDuration,
  formatRecapMonthLabel,
  formatYoYDelta,
  isOddLeadFullWidth,
} from './recapFormatters';

test('formatRecapDate formats YYYY-MM-DD and ISO strings into English dates without shifting dates', () => {
  assert.equal(formatRecapDate('2026-04-09'), 'Apr 9, 2026');
  assert.equal(formatRecapDate('2026-12-31T23:59:59+07:00'), 'Dec 31, 2026');
  assert.equal(formatRecapDate(''), '');
  assert.equal(formatRecapDate(null), '');
});

test('formatRecapDateRange omits duplicate year for same-year ranges and handles single/cross-year edges', () => {
  assert.equal(formatRecapDateRange('2026-03-15', '2026-04-16'), 'Mar 15 – Apr 16, 2026');
  assert.equal(formatRecapDateRange('2026-03-15', '2026-03-15'), 'Mar 15, 2026');
  assert.equal(formatRecapDateRange('2025-12-28', '2026-01-04'), 'Dec 28, 2025 – Jan 4, 2026');
  assert.equal(formatRecapDateRange('2026-03-15', null), 'Mar 15, 2026');
  assert.equal(formatRecapDateRange(null, '2026-04-16'), 'Apr 16, 2026');
  assert.equal(formatRecapDateRange('', ''), '');
});

test('formatRecapDuration formats minutes into English hours/minutes with comma thousands separator', () => {
  assert.deepEqual(formatRecapDuration(0), { primary: '0m', secondary: '0 mins' });
  assert.deepEqual(formatRecapDuration(45), { primary: '45m', secondary: '45 mins' });
  assert.deepEqual(formatRecapDuration(120), { primary: '2h', secondary: '120 mins' });
  assert.deepEqual(formatRecapDuration(135), { primary: '2h 15m', secondary: '135 mins' });
  assert.deepEqual(formatRecapDuration(92970), {
    primary: '1,549h 30m',
    secondary: '92,970 mins',
  });
});

test('formatRecapMonthLabel clamps safely and renders short/full English month names', () => {
  assert.equal(formatRecapMonthLabel(1, 'short'), 'Jan');
  assert.equal(formatRecapMonthLabel(12, 'short'), 'Dec');
  assert.equal(formatRecapMonthLabel(7, 'full'), 'July');
  assert.equal(formatRecapMonthLabel(0, 'full'), 'January');
  assert.equal(formatRecapMonthLabel(99, 'full'), 'December');
});

test('formatYoYDelta handles positive, negative, zero, and null percentChange', () => {
  assert.deepEqual(
    formatYoYDelta({ previous: 100, delta: 25, percentChange: 25 }, 2025),
    { label: '+25% vs 2025', direction: 'up' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 100, delta: -12, percentChange: -12 }, 2025),
    { label: '-12% vs 2025', direction: 'down' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 50, delta: 0, percentChange: 0 }, 2025),
    { label: 'Same as 2025', direction: 'flat' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 0, delta: 15, percentChange: null }, 2025),
    { label: '+15 vs 2025', direction: 'up' }
  );
});

test('isOddLeadFullWidth expands only index 0 when total item count is odd', () => {
  assert.equal(isOddLeadFullWidth(0, 1), true);
  assert.equal(isOddLeadFullWidth(0, 2), false);
  assert.equal(isOddLeadFullWidth(1, 2), false);
  assert.equal(isOddLeadFullWidth(0, 3), true);
  assert.equal(isOddLeadFullWidth(1, 3), false);
  assert.equal(isOddLeadFullWidth(2, 3), false);
  assert.equal(isOddLeadFullWidth(0, 4), false);
  assert.equal(isOddLeadFullWidth(0, 5), true);
  assert.equal(isOddLeadFullWidth(0, 6), false);
  assert.equal(isOddLeadFullWidth(0, 0), false);
});

test('buildRecapShareUrl builds hash-free portal URLs for bg-crew & custom slugs while keeping hash fallback', () => {
  assert.equal(
    buildRecapShareUrl({
      origin: 'https://nguyenquochuydl96.github.io',
      pathname: '/Boardgame-Collection/',
      publicSlug: 'bg-crew',
      year: 2026,
    }),
    'https://nguyenquochuydl96.github.io/Boardgame-Collection/bg-crew/?recap=2026'
  );

  assert.equal(
    buildRecapShareUrl({
      origin: 'https://nguyenquochuydl96.github.io',
      pathname: '/Boardgame-Collection/index.html',
      publicSlug: 'bg-crew',
      year: 2026,
      playerId: 'player-4',
    }),
    'https://nguyenquochuydl96.github.io/Boardgame-Collection/bg-crew/?recap=2026&player=player-4'
  );

  assert.equal(
    buildRecapShareUrl({
      origin: 'https://nguyenquochuydl96.github.io',
      pathname: '/Boardgame-Collection/',
      publicSlug: 'Dice Crew!',
      year: 2026,
      playerId: 'p 1',
    }),
    'https://nguyenquochuydl96.github.io/Boardgame-Collection/?view=dice-crew&recap=2026&player=p%201'
  );

  assert.equal(
    buildRecapShareUrl({
      origin: 'https://nguyenquochuydl96.github.io',
      pathname: '/Boardgame-Collection/',
      publicSlug: '',
      year: 2026,
      playerId: 'player-4',
    }),
    'https://nguyenquochuydl96.github.io/Boardgame-Collection/#/recap/2026?player=player-4'
  );
});
