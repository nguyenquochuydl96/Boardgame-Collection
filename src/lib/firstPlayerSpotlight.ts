export type SpotlightEndingStyle = 'direct' | 'fakeout-creep';

export interface SpotlightStep {
  playerIndex: number;
  delayMs: number;
  isSuspensePause?: boolean;
}

export interface SpotlightSequence {
  indices: number[];
  delaysMs: number[];
  steps: SpotlightStep[];
  winnerIndex: number;
  endingStyle: SpotlightEndingStyle;
  lockInDelayMs: number;
  totalDurationMs: number;
}

export interface BuildSpotlightOptions {
  rng?: () => number;
  previousIndex?: number;
}

const DIRECT_LOCK_IN_MS = 420;
const FAKEOUT_LOCK_IN_MS = 370;

const DIRECT_DELAY_TABLES: Record<number, readonly number[]> = {
  14: [85, 88, 93, 100, 110, 123, 140, 162, 190, 226, 272, 330, 415, 560],
  15: [85, 87, 91, 97, 105, 116, 130, 148, 171, 200, 237, 285, 348, 425, 560],
  16: [85, 86, 89, 94, 101, 110, 122, 137, 156, 180, 210, 248, 296, 358, 435, 560],
  17: [84, 85, 87, 91, 97, 105, 115, 128, 144, 164, 189, 220, 259, 308, 368, 442, 560],
  18: [84, 85, 86, 89, 94, 101, 110, 121, 135, 152, 173, 199, 231, 270, 318, 376, 448, 560],
};

const FAKEOUT_DELAY_TABLES: Record<number, readonly number[]> = {
  14: [85, 88, 93, 100, 109, 121, 136, 155, 179, 209, 246, 292, 355, 700],
  15: [85, 87, 91, 97, 105, 115, 128, 144, 164, 189, 220, 258, 305, 365, 700],
  16: [85, 86, 89, 94, 101, 110, 121, 135, 152, 173, 199, 231, 270, 318, 378, 700],
  17: [84, 85, 87, 91, 97, 105, 115, 127, 142, 160, 182, 209, 242, 282, 330, 388, 700],
  18: [84, 85, 86, 89, 94, 101, 110, 121, 134, 150, 170, 194, 223, 258, 300, 350, 408, 700],
};

const CANDIDATE_STEP_COUNTS = [16, 15, 17, 14, 18] as const;

function clampUnit(raw: number): number {
  return Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
}

function randomInt(max: number, rng: () => number): number {
  return Math.floor(clampUnit(rng()) * max);
}

/**
 * Generates a clockwise circular Tabletop Spotlight sweep (~3.0s–3.6s) with
 * two unpredictable suspense endings (`direct` vs `fakeout-creep`), uniform
 * winner selection, and exact final lock-in glide duration.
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
      endingStyle: 'direct',
      lockInDelayMs: 0,
      totalDurationMs: 0,
    };
  }

  if (playerCount === 1) {
    return {
      indices: [0],
      delaysMs: [0],
      steps: [{ playerIndex: 0, delayMs: 0 }],
      winnerIndex: 0,
      endingStyle: 'direct',
      lockInDelayMs: 0,
      totalDurationMs: 0,
    };
  }

  const rng = options?.rng ?? Math.random;
  const winnerIndex = randomInt(playerCount, rng);
  const endingStyle: SpotlightEndingStyle =
    clampUnit(rng()) < 0.55 ? 'fakeout-creep' : 'direct';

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

  const lockInDelayMs =
    endingStyle === 'fakeout-creep' ? FAKEOUT_LOCK_IN_MS : DIRECT_LOCK_IN_MS;
  const delaysMs = [
    ...(endingStyle === 'fakeout-creep'
      ? FAKEOUT_DELAY_TABLES[stepCount]
      : DIRECT_DELAY_TABLES[stepCount]),
  ];

  const indices: number[] = new Array(stepCount);
  for (let i = 0; i < stepCount; i += 1) {
    indices[i] = (startIndex + i) % playerCount;
  }

  const steps: SpotlightStep[] = indices.map((playerIndex, i) => ({
    playerIndex,
    delayMs: delaysMs[i],
    ...(endingStyle === 'fakeout-creep' && i === stepCount - 2
      ? { isSuspensePause: true }
      : {}),
  }));

  const totalDurationMs =
    delaysMs.slice(1).reduce((sum, d) => sum + d, 0) + lockInDelayMs;

  return {
    indices,
    delaysMs,
    steps,
    winnerIndex,
    endingStyle,
    lockInDelayMs,
    totalDurationMs,
  };
}
