export interface SpotlightStep {
  playerIndex: number;
  delayMs: number;
}

export interface SpotlightSequence {
  indices: number[];
  delaysMs: number[];
  steps: SpotlightStep[];
  winnerIndex: number;
  totalDurationMs: number;
}

export interface BuildSpotlightOptions {
  rng?: () => number;
  previousIndex?: number;
}

const BASE_DELAYS_MS = [
  95, 98, 102, 107, 113, 121, 131, 143, 158, 176, 198, 224, 255, 292, 336, 388, 448,
] as const;

function randomInt(max: number, rng: () => number): number {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
  return Math.floor(clamped * max);
}

function pickExcluding(
  playerCount: number,
  excludedA: number | undefined,
  excludedB: number | undefined,
  rng: () => number
): number {
  const candidates: number[] = [];
  for (let i = 0; i < playerCount; i += 1) {
    if (i !== excludedA && i !== excludedB) {
      candidates.push(i);
    }
  }
  if (candidates.length === 0) {
    return 0;
  }
  return candidates[randomInt(candidates.length, rng)];
}

/**
 * Generates a smooth convex ease-out Tabletop Spotlight hop sequence for Step 4.
 * Guarantees valid indices, no back-to-back repeats when >= 2 players,
 * and continuously increasing delays (~3.29s–3.39s total duration).
 */
export function buildSpotlightSequence(
  playerCount: number,
  options?: BuildSpotlightOptions
): SpotlightSequence {
  if (!Number.isInteger(playerCount) || playerCount <= 0) {
    return {
      indices: [],
      delaysMs: [],
      steps: [],
      winnerIndex: -1,
      totalDurationMs: 0,
    };
  }

  if (playerCount === 1) {
    return {
      indices: [0],
      delaysMs: [0],
      steps: [{ playerIndex: 0, delayMs: 0 }],
      winnerIndex: 0,
      totalDurationMs: 0,
    };
  }

  const rng = options?.rng ?? Math.random;
  const winnerIndex = randomInt(playerCount, rng);

  if (playerCount === 2) {
    let delaysMs = [...BASE_DELAYS_MS];
    let firstIdx = (winnerIndex + (delaysMs.length - 1)) % 2;
    if (options?.previousIndex !== undefined && options.previousIndex === firstIdx) {
      delaysMs = BASE_DELAYS_MS.slice(1);
      firstIdx = (winnerIndex + (delaysMs.length - 1)) % 2;
    }

    const indices: number[] = new Array(delaysMs.length);
    for (let i = 0; i < delaysMs.length; i += 1) {
      indices[i] = (winnerIndex + (delaysMs.length - 1 - i)) % 2;
    }

    const steps: SpotlightStep[] = indices.map((playerIndex, i) => ({
      playerIndex,
      delayMs: delaysMs[i],
    }));

    return {
      indices,
      delaysMs,
      steps,
      winnerIndex,
      totalDurationMs: delaysMs.reduce((sum, d) => sum + d, 0),
    };
  }

  // playerCount >= 3
  const delaysMs = [...BASE_DELAYS_MS];
  const stepCount = delaysMs.length;
  const indices: number[] = new Array(stepCount);

  const prev =
    options?.previousIndex !== undefined &&
    Number.isInteger(options.previousIndex) &&
    options.previousIndex >= 0 &&
    options.previousIndex < playerCount
      ? options.previousIndex
      : undefined;

  indices[0] = pickExcluding(playerCount, prev, undefined, rng);
  for (let i = 1; i <= stepCount - 3; i += 1) {
    indices[i] = pickExcluding(playerCount, indices[i - 1], undefined, rng);
  }
  indices[stepCount - 2] = pickExcluding(playerCount, indices[stepCount - 3], winnerIndex, rng);
  indices[stepCount - 1] = winnerIndex;

  const steps: SpotlightStep[] = indices.map((playerIndex, i) => ({
    playerIndex,
    delayMs: delaysMs[i],
  }));

  return {
    indices,
    delaysMs,
    steps,
    winnerIndex,
    totalDurationMs: delaysMs.reduce((sum, d) => sum + d, 0),
  };
}
