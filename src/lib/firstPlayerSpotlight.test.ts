import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpotlightSequence } from './firstPlayerSpotlight';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('buildSpotlightSequence handles invalid, 0, and 1 player edge cases safely', () => {
  const zero = buildSpotlightSequence(0);
  assert.deepEqual(zero, {
    indices: [],
    delaysMs: [],
    steps: [],
    winnerIndex: -1,
    totalDurationMs: 0,
  });

  const negative = buildSpotlightSequence(-3);
  assert.equal(negative.winnerIndex, -1);
  assert.equal(negative.steps.length, 0);

  const solo = buildSpotlightSequence(1);
  assert.deepEqual(solo, {
    indices: [0],
    delaysMs: [0],
    steps: [{ playerIndex: 0, delayMs: 0 }],
    winnerIndex: 0,
    totalDurationMs: 0,
  });
});

test('buildSpotlightSequence never repeats consecutive players and decelerates cleanly for 2 to 8 players', () => {
  for (const playerCount of [2, 3, 4, 6, 8]) {
    for (let seed = 1; seed <= 12; seed += 1) {
      const previousIndex = seed % playerCount;
      const result = buildSpotlightSequence(playerCount, {
        rng: createSeededRng(seed * 97),
        previousIndex,
      });

      assert.ok(result.winnerIndex >= 0 && result.winnerIndex < playerCount);
      assert.equal(result.indices[result.indices.length - 1], result.winnerIndex);
      assert.equal(result.indices.length, result.delaysMs.length);
      assert.equal(result.steps.length, result.indices.length);

      // Total duration should stay inside 1.8s–2.2s
      assert.ok(
        result.totalDurationMs >= 1800 && result.totalDurationMs <= 2200,
        `Expected totalDurationMs in [1800, 2200], got ${result.totalDurationMs}`
      );

      // First hop moves away from previousIndex when provided
      assert.notEqual(result.indices[0], previousIndex);

      // No back-to-back duplicate player index & delays non-decreasing
      for (let i = 1; i < result.indices.length; i += 1) {
        assert.notEqual(result.indices[i], result.indices[i - 1]);
        assert.ok(result.delaysMs[i] >= result.delaysMs[i - 1]);
      }

      // Final ease-out tension delays are significantly slower than opening rapid delays
      assert.ok(result.delaysMs[0] <= 80);
      assert.ok(result.delaysMs[result.delaysMs.length - 1] >= 350);
    }
  }
});

test('buildSpotlightSequence covers all players as winners when rng varies uniformly', () => {
  const playerCount = 5;
  const seenWinners = new Set<number>();

  for (let i = 0; i < playerCount; i += 1) {
    const fixedRng = () => (i + 0.25) / playerCount;
    const seq = buildSpotlightSequence(playerCount, { rng: fixedRng });
    seenWinners.add(seq.winnerIndex);
  }

  assert.equal(seenWinners.size, playerCount);
});
