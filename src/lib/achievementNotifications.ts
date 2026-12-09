import type {
  AchievementChanges,
  BadgeTier,
} from './achievements';
import type { Player, PlayerScore } from '../types';

export interface AchievementToastItem {
  id: string;
  kind: 'crown' | 'badge';
  title: string;
  playerLabel: string;
  detailLabel: string;
  tierLabel?: string;
  isTierUp?: boolean;
}

export interface AchievementToastBatch {
  id: string;
  createdAt: number;
  items: AchievementToastItem[];
}

type ToastListener = (batch: AchievementToastBatch | null) => void;

const TIER_LABELS: Record<Exclude<BadgeTier, 0>, string> = {
  1: 'Bronze',
  2: 'Silver',
  3: 'Gold',
};

function resolvePlayerNames(
  playerIds: string[],
  nameById: Map<string, string>
): string {
  const names = playerIds
    .map((id) => nameById.get(id) ?? 'Player')
    .filter((name, idx, arr) => arr.indexOf(name) === idx);
  if (names.length === 0) return 'Player';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

export function buildAchievementToastItems(
  changes: AchievementChanges,
  nameById: Map<string, string>
): AchievementToastItem[] {
  const items: AchievementToastItem[] = [];

  for (const crown of changes.crownTakeovers) {
    const playerLabel = resolvePlayerNames(crown.newHolderIds, nameById);
    const isSharedJoin =
      crown.holderIds.length > crown.newHolderIds.length &&
      crown.previousHolderIds.length > 0;
    const detailLabel = isSharedJoin
      ? `Joined tie at ${crown.valueLabel}`
      : `New leader at ${crown.valueLabel}`;

    items.push({
      id: crown.eventKey,
      kind: 'crown',
      title: crown.title,
      playerLabel,
      detailLabel,
    });
  }

  for (const badge of changes.newlyUnlockedBadges) {
    const playerLabel = nameById.get(badge.playerId) ?? 'Player';
    const tierLabel = !badge.tiered
      ? 'Rare'
      : TIER_LABELS[badge.newTier as Exclude<BadgeTier, 0>] ?? 'Bronze';
    const isTierUp = badge.tiered && badge.previousTier > 0;
    const detailLabel = isTierUp
      ? `Upgraded to ${tierLabel}`
      : badge.tiered
      ? `Unlocked ${tierLabel}`
      : 'Rare badge unlocked';

    items.push({
      id: badge.eventKey,
      kind: 'badge',
      title: badge.title,
      playerLabel,
      detailLabel,
      tierLabel,
      isTierUp,
    });
  }

  return items;
}

let currentBatch: AchievementToastBatch | null = null;
let batchSeq = 0;
const listeners = new Set<ToastListener>();

function emit(): void {
  for (const listener of listeners) {
    listener(currentBatch);
  }
}

export function getCurrentAchievementToast(): AchievementToastBatch | null {
  return currentBatch;
}

export function subscribeAchievementToast(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function enqueueAchievementToast(
  changes: AchievementChanges,
  players: Player[],
  sessionPlayers?: PlayerScore[]
): AchievementToastBatch | null {
  const nameById = new Map<string, string>();
  for (const p of players) {
    nameById.set(p.id, p.name);
  }
  if (sessionPlayers) {
    for (const sp of sessionPlayers) {
      if (!nameById.has(sp.playerId) && sp.playerName) {
        nameById.set(sp.playerId, sp.playerName);
      }
    }
  }

  const items = buildAchievementToastItems(changes, nameById);
  if (items.length === 0) return null;

  batchSeq += 1;
  currentBatch = {
    id: `ach-toast-${Date.now()}-${batchSeq}`,
    createdAt: Date.now(),
    items,
  };
  emit();
  return currentBatch;
}

export function dismissAchievementToast(batchId?: string): void {
  if (!currentBatch) return;
  if (batchId && currentBatch.id !== batchId) return;
  currentBatch = null;
  emit();
}
