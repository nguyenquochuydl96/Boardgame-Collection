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

/**
 * Smooth convex ease-out delay curves (~3.05s–3.17s) across 14–18 steps.
 * Every adjacent delta grows monotonically for crisp deceleration into the winner.
 */
const DELAY_TABLES: Record<number, readonly number[]> = {
  14: [90, 96, 104, 114, 127, 144, 165, 191, 222, 259, 302, 352, 409, 473],
  15: [90, 94, 99, 106, 115, 127, 142, 161, 184, 212, 246, 287, 336, 394, 462],
  16: [90, 92, 95, 99, 105, 113, 123, 136, 153, 174, 201, 235, 277, 329, 392, 467],
  17: [90, 91, 93, 96, 100, 106, 114, 124, 137, 153, 174, 201, 235, 277, 328, 389, 461],
  18: [88, 89, 90, 92, 95, 99, 104, 111, 120, 131, 146, 166, 192, 225, 266, 316, 376, 448],
};

const CANDIDATE_STEP_COUNTS = [16, 15, 17, 14, 18] as const;

function randomInt(max: number, rng: () => number): number {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
  return Math.floor(clamped * max);
}

/**
 * Generates a clockwise circular Tabletop Spotlight sweep (~2.8s–3.2s)
 * landing on a uniformly chosen winnerIndex with smooth convex deceleration.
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

  const prev =
    options?.previousIndex !== undefined &&
    Number.isInteger(options.previousIndex) &&
    options.previousIndex >= 0 &&
    options.previousIndex < playerCount
      ? options.previousIndex
      : undefined;

  let stepCount = 16;
  let startIndex =
    (((winnerIndex - (stepCount - 1)) % playerCount) + playerCount) % playerCount;

  if (prev !== undefined) {
    let matchedPrev = false;
    for (const candidateCount of CANDIDATE_STEP_COUNTS) {
      if ((prev + candidateCount) % playerCount === winnerIndex) {
        stepCount = candidateCount;
        startIndex = (prev + 1) % playerCount;
        matchedPrev = true;
        break;
      }
    }

    if (!matchedPrev && startIndex === prev) {
      stepCount = 17;
      startIndex =
        (((winnerIndex - (stepCount - 1)) % playerCount) + playerCount) % playerCount;
    }
  }

  const delaysMs = [...DELAY_TABLES[stepCount]];
  const indices: number[] = new Array(stepCount);
  for (let i = 0; i < stepCount; i += 1) {
    indices[i] = (startIndex + i) % playerCount;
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
