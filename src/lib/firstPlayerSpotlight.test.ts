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

      // Hop count in [16, 18] and total duration in [3000, 3400] ms
      assert.ok(
        result.delaysMs.length >= 16 && result.delaysMs.length <= 18,
        `Expected 16-18 hops, got ${result.delaysMs.length}`
      );
      assert.ok(
        result.totalDurationMs >= 3000 && result.totalDurationMs <= 3400,
        `Expected totalDurationMs in [3000, 3400], got ${result.totalDurationMs}`
      );

      // First hop moves away from previousIndex when provided
      assert.notEqual(result.indices[0], previousIndex);

      // No back-to-back duplicate player index & strict continuous ease-out deceleration
      for (let i = 1; i < result.indices.length; i += 1) {
        assert.notEqual(result.indices[i], result.indices[i - 1]);
        assert.ok(
          result.delaysMs[i] > result.delaysMs[i - 1],
          `Expected strictly increasing delay at hop ${i}: ${result.delaysMs[i - 1]} -> ${result.delaysMs[i]}`
        );
        if (i >= 2) {
          const prevDelta = result.delaysMs[i - 1] - result.delaysMs[i - 2];
          const currDelta = result.delaysMs[i] - result.delaysMs[i - 1];
          assert.ok(
            currDelta >= prevDelta,
            `Expected smooth convex deceleration delta at hop ${i}: ${prevDelta} -> ${currDelta}`
          );
        }
      }

      // Opening delay ~95ms and final delay >= 420ms
      assert.ok(result.delaysMs[0] >= 90 && result.delaysMs[0] <= 105);
      assert.ok(result.delaysMs[result.delaysMs.length - 1] >= 420);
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
