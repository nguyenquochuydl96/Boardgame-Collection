import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRecapDateDDMMYYYY,
  formatRecapDuration,
  formatRecapMonthLabel,
  formatYoYDelta,
  isOddLeadFullWidth,
} from './recapFormatters';

test('formatRecapDateDDMMYYYY formats YYYY-MM-DD and ISO strings without shifting dates', () => {
  assert.equal(formatRecapDateDDMMYYYY('2026-04-09'), '09/04/2026');
  assert.equal(formatRecapDateDDMMYYYY('2026-12-31T23:59:59+07:00'), '31/12/2026');
  assert.equal(formatRecapDateDDMMYYYY(''), '');
  assert.equal(formatRecapDateDDMMYYYY(null), '');
});

test('formatRecapDuration formats minutes into hours/minutes with comma thousands separator', () => {
  assert.deepEqual(formatRecapDuration(0), { primary: '0p', secondary: '0 phút' });
  assert.deepEqual(formatRecapDuration(45), { primary: '45p', secondary: '45 phút' });
  assert.deepEqual(formatRecapDuration(120), { primary: '2g', secondary: '120 phút' });
  assert.deepEqual(formatRecapDuration(135), { primary: '2g 15p', secondary: '135 phút' });
  assert.deepEqual(formatRecapDuration(92970), {
    primary: '1,549g 30p',
    secondary: '92,970 phút',
  });
});

test('formatRecapMonthLabel clamps safely and renders short/full Vietnamese month names', () => {
  assert.equal(formatRecapMonthLabel(1, 'short'), 'Th1');
  assert.equal(formatRecapMonthLabel(12, 'short'), 'Th12');
  assert.equal(formatRecapMonthLabel(7, 'full'), 'Tháng 7');
  assert.equal(formatRecapMonthLabel(0, 'full'), 'Tháng 1');
  assert.equal(formatRecapMonthLabel(99, 'full'), 'Tháng 12');
});

test('formatYoYDelta handles positive, negative, zero, and null percentChange', () => {
  assert.deepEqual(
    formatYoYDelta({ previous: 100, delta: 25, percentChange: 25 }, 2025),
    { label: '+25% so với 2025', direction: 'up' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 100, delta: -12, percentChange: -12 }, 2025),
    { label: '-12% so với 2025', direction: 'down' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 50, delta: 0, percentChange: 0 }, 2025),
    { label: 'Bằng 2025', direction: 'flat' }
  );
  assert.deepEqual(
    formatYoYDelta({ previous: 0, delta: 15, percentChange: null }, 2025),
    { label: '+15 so với 2025', direction: 'up' }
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
