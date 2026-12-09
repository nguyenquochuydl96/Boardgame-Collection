import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAchievementToastItems,
  dismissAchievementToast,
  enqueueAchievementToast,
  getCurrentAchievementToast,
  subscribeAchievementToast,
} from './achievementNotifications';
import type { AchievementChanges, GroupCrownStatus, PlayerBadgeProgress } from './achievements';
import type { Player, PlayerScore } from '../types';

function makeBadge(overrides: Partial<PlayerBadgeProgress> = {}): PlayerBadgeProgress {
  return {
    id: 'photo_finish',
    group: 'clutch',
    title: 'Photo Finish',
    description: 'Solo win by 1 point',
    unlocked: true,
    tiered: true,
    tier: 1,
    thresholds: [1, 10, 25],
    current: 1,
    nextTarget: 10,
    ...overrides,
  };
}

function makeCrown(overrides: Partial<GroupCrownStatus> = {}): GroupCrownStatus {
  return {
    id: 'hot_form',
    title: 'Hot Form',
    subtitle: 'Recent form',
    description: 'Highest win rate over last 10 play days',
    holderIds: ['p1'],
    value: 52.5,
    valueLabel: '52.5%',
    ...overrides,
  };
}

test('buildAchievementToastItems puts crown takeovers before badges and formats tier upgrades', () => {
  const changes: AchievementChanges = {
    newlyUnlockedBadges: [
      {
        eventKey: 'badge:p1:photo_finish:1',
        playerId: 'p1',
        badgeId: 'photo_finish',
        title: 'Photo Finish',
        group: 'clutch',
        previousTier: 0,
        newTier: 1,
        tiered: true,
        current: 1,
        badge: makeBadge(),
      },
      {
        eventKey: 'badge:p2:hot_streak:2',
        playerId: 'p2',
        badgeId: 'hot_streak',
        title: 'Hot Streak',
        group: 'streak',
        previousTier: 1,
        newTier: 2,
        tiered: true,
        current: 5,
        badge: makeBadge({ id: 'hot_streak', title: 'Hot Streak', tier: 2 }),
      },
      {
        eventKey: 'badge:p1:clean_sweep:1',
        playerId: 'p1',
        badgeId: 'clean_sweep',
        title: 'Clean Sweep',
        group: 'clutch',
        previousTier: 0,
        newTier: 1,
        tiered: false,
        current: 1,
        badge: makeBadge({ id: 'clean_sweep', title: 'Clean Sweep', tiered: false }),
      },
    ],
    crownTakeovers: [
      {
        eventKey: 'crown:hot_form:p1',
        crownId: 'hot_form',
        title: 'Hot Form',
        previousHolderIds: ['p2'],
        newHolderIds: ['p1'],
        holderIds: ['p1'],
        value: 52.5,
        valueLabel: '52.5%',
        crown: makeCrown(),
      },
    ],
  };

  const items = buildAchievementToastItems(
    changes,
    new Map([
      ['p1', 'Alice'],
      ['p2', 'Bob'],
    ])
  );

  assert.equal(items.length, 4);
  assert.equal(items[0].kind, 'crown');
  assert.equal(items[0].playerLabel, 'Alice');
  assert.equal(items[0].detailLabel, 'New leader at 52.5%');

  assert.equal(items[1].kind, 'badge');
  assert.equal(items[1].detailLabel, 'Unlocked Bronze');
  assert.equal(items[1].isTierUp, false);

  assert.equal(items[2].kind, 'badge');
  assert.equal(items[2].detailLabel, 'Upgraded to Silver');
  assert.equal(items[2].isTierUp, true);

  assert.equal(items[3].kind, 'badge');
  assert.equal(items[3].tierLabel, 'Rare');
  assert.equal(items[3].detailLabel, 'Rare badge unlocked');
});

test('enqueueAchievementToast resolves guest player names and notifies subscribers on enqueue & dismiss', () => {
  dismissAchievementToast();

  const seenBatches: Array<number> = [];
  const unsubscribe = subscribeAchievementToast((batch) => {
    seenBatches.push(batch ? batch.items.length : 0);
  });

  const players: Player[] = [
    { id: 'p1', name: 'Alice', avatar: 'A', color: '#111', createdAt: '' },
  ];
  const sessionPlayers: PlayerScore[] = [
    { playerId: 'guest-99', playerName: 'Guest Minh', score: 100, isWinner: true },
  ];

  const batch = enqueueAchievementToast(
    {
      crownTakeovers: [],
      newlyUnlockedBadges: [
        {
          eventKey: 'badge:guest-99:photo_finish:1',
          playerId: 'guest-99',
          badgeId: 'photo_finish',
          title: 'Photo Finish',
          group: 'clutch',
          previousTier: 0,
          newTier: 1,
          tiered: true,
          current: 1,
          badge: makeBadge(),
        },
      ],
    },
    players,
    sessionPlayers
  );

  assert.ok(batch);
  assert.equal(batch.items[0].playerLabel, 'Guest Minh');
  assert.equal(getCurrentAchievementToast()?.id, batch.id);

  dismissAchievementToast(batch.id);
  assert.equal(getCurrentAchievementToast(), null);
  assert.deepEqual(seenBatches, [1, 0]);

  unsubscribe();
});
