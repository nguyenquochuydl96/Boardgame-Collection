import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStatsPlayersUrl,
  parseStatsPlayerIdsParam,
  parseStatsTabParam,
  resolveComparisonPlayerIds,
  serializeStatsTabParam,
} from './statsNavigation';

test('parseStatsTabParam maps players alias and canonical tabs safely', () => {
  assert.equal(parseStatsTabParam('players'), 'by_player');
  assert.equal(parseStatsTabParam('PLAYERS'), 'by_player');
  assert.equal(parseStatsTabParam(' by_player '), 'by_player');
  assert.equal(parseStatsTabParam('overview'), 'overview');
  assert.equal(parseStatsTabParam('years'), 'years');
  assert.equal(parseStatsTabParam('locations'), 'locations');
  assert.equal(parseStatsTabParam('by_game'), 'by_game');
  assert.equal(parseStatsTabParam('games'), 'by_game');
  assert.equal(parseStatsTabParam('unknown-tab'), 'overview');
  assert.equal(parseStatsTabParam(''), 'overview');
  assert.equal(parseStatsTabParam(null), 'overview');
  assert.equal(parseStatsTabParam(undefined), 'overview');
});

test('serializeStatsTabParam produces friendly tab query values', () => {
  assert.equal(serializeStatsTabParam('by_player'), 'players');
  assert.equal(serializeStatsTabParam('overview'), 'overview');
  assert.equal(serializeStatsTabParam('years'), 'years');
  assert.equal(serializeStatsTabParam('locations'), 'locations');
  assert.equal(serializeStatsTabParam('by_game'), 'by_game');
});

test('parseStatsPlayerIdsParam deduplicates, trims, and ignores invalid IDs', () => {
  const valid = new Set(['p-heo', 'p-minh', 'p-linh']);

  assert.deepEqual(parseStatsPlayerIdsParam('p-heo', valid), ['p-heo']);
  assert.deepEqual(parseStatsPlayerIdsParam('p-minh,p-heo', valid), ['p-minh', 'p-heo']);
  assert.deepEqual(
    parseStatsPlayerIdsParam(' ghost , p-heo , , p-heo , p-linh , unknown ', valid),
    ['p-heo', 'p-linh']
  );
  assert.deepEqual(parseStatsPlayerIdsParam('nonexistent,also-bad', valid), []);
  assert.deepEqual(parseStatsPlayerIdsParam('', valid), []);
  assert.deepEqual(parseStatsPlayerIdsParam(null, valid), []);
});

test('resolveComparisonPlayerIds respects single-player URL selection without overwriting', () => {
  const roster = [{ id: 'p-heo' }, { id: 'p-minh' }, { id: 'p-linh' }];

  const single = resolveComparisonPlayerIds('p-linh', roster);
  assert.deepEqual(single, { selectedIds: ['p-linh'], fromUrl: true });

  const pair = resolveComparisonPlayerIds('p-linh,p-heo', roster);
  assert.deepEqual(pair, { selectedIds: ['p-linh', 'p-heo'], fromUrl: true });

  const fallbackOnEmpty = resolveComparisonPlayerIds(null, roster);
  assert.deepEqual(fallbackOnEmpty, { selectedIds: ['p-heo', 'p-minh'], fromUrl: false });

  const fallbackOnGarbage = resolveComparisonPlayerIds('invalid-1,invalid-2', roster);
  assert.deepEqual(fallbackOnGarbage, { selectedIds: ['p-heo', 'p-minh'], fromUrl: false });
});

test('buildStatsPlayersUrl constructs clean URLs and skips empties/duplicates', () => {
  assert.equal(buildStatsPlayersUrl(), '/stats?tab=players');
  assert.equal(buildStatsPlayersUrl([]), '/stats?tab=players');
  assert.equal(buildStatsPlayersUrl(['p-heo']), '/stats?tab=players&players=p-heo');
  assert.equal(
    buildStatsPlayersUrl(['p-heo', 'p-minh']),
    '/stats?tab=players&players=p-heo,p-minh'
  );
  assert.equal(
    buildStatsPlayersUrl([' p-heo ', '', 'p-heo', 'p-minh']),
    '/stats?tab=players&players=p-heo,p-minh'
  );
});
