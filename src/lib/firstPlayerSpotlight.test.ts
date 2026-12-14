import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpotlightSequence } from './firstPlayerSpotlight';

function createEndingRng(winnerRoll: number, endingRoll: number): () => number {
  let call = 0;
  return () => {
    call += 1;
    return call === 1 ? winnerRoll : endingRoll;
  };
}

test('buildSpotlightSequence handles invalid, 0, and 1 player edge cases safely', () => {
  const zero = buildSpotlightSequence(0);
  assert.deepEqual(zero, {
    indices: [],
    delaysMs: [],
    steps: [],
    winnerIndex: -1,
    endingStyle: 'direct',
    lockInDelayMs: 0,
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
    endingStyle: 'direct',
    lockInDelayMs: 0,
    totalDurationMs: 0,
  });
});

test('buildSpotlightSequence supports both fakeout-creep and direct suspense endings deterministically', () => {
  for (const playerCount of [2, 3, 4, 5, 6, 8]) {
    for (let target = 0; target < playerCount; target += 1) {
      const winnerRoll = (target + 0.3) / playerCount;
      const previousIndex = (target + 1) % playerCount;

      for (const modeRoll of [0.2, 0.8]) {
        const expectedEnding = modeRoll < 0.55 ? 'fakeout-creep' : 'direct';
        const result = buildSpotlightSequence(playerCount, {
          rng: createEndingRng(winnerRoll, modeRoll),
          previousIndex,
        });

        assert.equal(result.winnerIndex, target);
        assert.equal(result.endingStyle, expectedEnding);
        assert.equal(result.indices[result.indices.length - 1], target);
        assert.equal(result.indices.length, result.delaysMs.length);
        assert.equal(result.steps.length, result.indices.length);

        assert.ok(
          result.delaysMs.length >= 14 && result.delaysMs.length <= 18,
          `Expected 14-18 steps, got ${result.delaysMs.length}`
        );
        assert.ok(
          result.totalDurationMs >= 3000 && result.totalDurationMs <= 3800,
          `Expected totalDurationMs in [3000, 3800], got ${result.totalDurationMs}`
        );

        assert.notEqual(result.indices[0], previousIndex);
        if (playerCount <= 5) {
          assert.equal(result.indices[0], (previousIndex + 1) % playerCount);
        }

        // Strict clockwise circular sweep and monotonically increasing delays
        for (let i = 1; i < result.indices.length; i += 1) {
          assert.notEqual(result.indices[i], result.indices[i - 1]);
          assert.equal(result.indices[i], (result.indices[i - 1] + 1) % playerCount);
          assert.ok(result.delaysMs[i] > result.delaysMs[i - 1]);
        }

        if (expectedEnding === 'fakeout-creep') {
          const freezeDelay = result.delaysMs[result.delaysMs.length - 1];
          assert.ok(
            freezeDelay >= 650 && freezeDelay <= 750,
            `Expected fakeout-creep suspense pause in [650, 750], got ${freezeDelay}`
          );
          assert.equal(result.steps[result.steps.length - 2].isSuspensePause, true);
          assert.ok(result.lockInDelayMs >= 340 && result.lockInDelayMs <= 400);
        } else {
          assert.ok(result.delaysMs[result.delaysMs.length - 1] >= 500);
          assert.ok(result.lockInDelayMs >= 380);
          assert.equal(result.steps[result.steps.length - 2].isSuspensePause, undefined);
        }
      }
    }
  }
});

test('buildSpotlightSequence keeps winner distribution uniform independent of ending style', () => {
  const playerCount = 5;
  for (const modeRoll of [0.1, 0.9]) {
    const seenWinners = new Set<number>();
    for (let i = 0; i < playerCount; i += 1) {
      const seq = buildSpotlightSequence(playerCount, {
        rng: createEndingRng((i + 0.25) / playerCount, modeRoll),
      });
      seenWinners.add(seq.winnerIndex);
    }
    assert.equal(seenWinners.size, playerCount);
  }
});
