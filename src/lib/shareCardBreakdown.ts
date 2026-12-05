import type { ScoringSheetCategorySnapshot, ScoringSheetSnapshot } from '../types';
import { getScoringTemplateForGame, type ScoringCategory } from './scoringPresets';
import type { Desk, Edition } from './shareCardEditions';

export type BreakdownSignalKind = 'breakdownCarry' | 'breakdownSwing' | 'breakdownDrag';
export type BreakdownVariant = 'high' | 'low' | 'any' | 'high_penalty' | 'high_deficit';

export interface BreakdownEdition extends Edition {
  signal: BreakdownSignalKind;
  variant: BreakdownVariant;
}

export interface BreakdownSignal {
  kind: BreakdownSignalKind;
  categoryId: string;
  categoryLabel: string;
  primaryValue: number;
  gap: number;
  sharePct?: number;
  isPenalty?: boolean;
  lowest: boolean;
}

export interface ShareCardBreakdownAnalysis {
  primary: BreakdownSignal;
  signals: BreakdownSignal[];
  carry?: BreakdownSignal;
  swing?: BreakdownSignal;
  drag?: BreakdownSignal;
}

export interface BreakdownRosterMember {
  name: string;
  score?: number;
  won: boolean;
  scoreBreakdown?: Record<string, number>;
}

export interface BreakdownFacts {
  desk: Desk;
  mode: 'points' | 'coop' | 'win_only';
  gameTitle: string;
  lowest: boolean;
  roster: readonly BreakdownRosterMember[];
  scoringSheetSnapshot?: ScoringSheetSnapshot;
}

export const isBreakdownEditionId = (id?: string | null): boolean => Boolean(id && id.startsWith('bd-'));

/** Short 1-3 word ASCII English labels for all preset score-sheet categories. */
const PRESET_CATEGORY_LABELS: Record<string, string> = {
  // Natera
  claim_tokens: 'Claim Tokens',
  settlements: 'Settlements',
  science_board: 'Science Board',
  authority_tracks: 'Authority Tracks',
  specialist_cards: 'Specialist Cards',
  exploration_cards: 'Exploration Cards',
  // Wondrous Creatures
  creatures: 'Creature Cards',
  crew: 'Crew Cards',
  trophies: 'Trophies & Badges',
  eggs: 'Eggs',
  resources: 'Resources',
  bonus: 'Bonus Points',
  // Faraway
  region_8_7: 'Regions 8 & 7',
  region_6_5: 'Regions 6 & 5',
  region_4_3: 'Regions 4 & 3',
  region_2_1: 'Regions 2 & 1',
  sanctuaries: 'Sanctuaries',
  // Everdell
  base_cards: 'City Cards',
  vp_tokens: 'Point Tokens',
  prosperity: 'Prosperity Cards',
  basic_events: 'Basic Events',
  special_events: 'Special Events',
  journey: 'Journey Points',
  // Darwin's Journey
  in_game_vp: 'VP Track',
  objectives: 'Objectives',
  wax_seals: 'Wax Seals',
  tents: 'Campsite Tents',
  evolution_museum: 'Evolution & Museum',
  coins: 'Coins',
  temp_knowledge: 'Knowledge Tokens',
  // Dune: Imperium / Uprising
  vp_track: 'VP Track',
  alliances: 'Faction Alliances',
  endgame_conflict: 'Final Conflict',
  intrigue: 'Intrigue Cards',
  uprising_bonus: 'Sandworms & Contracts',
  // Castle Combo
  grid_characters: 'Castle Tableau',
  keys_badges: 'Keys & Badges',
  penalties: 'Penalties',
  // Parks
  visited_parks: 'Visited Parks',
  year_cards: 'Year Cards',
  photos: 'Photos',
  first_hiker: 'First Hiker',
  // The White Castle
  castle_rooms: 'Castle Chambers',
  gardens: 'Gardens & Bridges',
  daimyo_grounds: 'Training Grounds',
  influence_track: 'Influence Track',
  // Forest Shuffle
  trees: 'Tree Species',
  top_bottom: 'Canopy & Roots',
  sides: 'Forest Dwellers',
  caves_bonus: 'Caves & Cards',
  // Ark Nova
  appeal: 'Appeal Track',
  conservation: 'Conservation',
  final_scoring: 'Final Scoring',
  // Brass
  canal_links: 'Canal Links',
  canal_industries: 'Canal Industries',
  rail_links: 'Rail Links',
  rail_industries: 'Rail Industries',
  // Tiletum
  fairs: 'Fairs',
  cathedrals: 'Cathedrals',
  contracts: 'Contracts',
  helpers: 'Helpers',
  crests_gold: 'Crests & Gold',
  // Castles of Burgundy
  placed_tiles: 'Placed Tiles',
  regions_cleared: 'Completed Regions',
  bonus_tiles: 'Bonus Tiles',
  goods_sold: 'Sold Goods',
  yellow_monasteries: 'Monasteries',
  silver_workers: 'Silver & Workers',
  // Harmonies
  animals: 'Animal Cards',
  mountains: 'Mountains',
  fields: 'Fields',
  rivers: 'Rivers',
  buildings: 'Buildings',
  // Sea Salt & Paper
  card_points: 'Card Combos',
  color_bonus: 'Color Majorities',
  bet_bonus: 'Bet Bonus',
  // Vale of Eternity
  creature_powers: 'Creature Powers',
  endgame_bonuses: 'Endgame Effects',
  magic_stones: 'Magic Stones',
  // Great Western Trail
  cash: 'Remaining Cash',
  cities: 'Delivered Cities',
  train_stations: 'Train Stations',
  hazards: 'Hazard Tiles',
  cattle_cards: 'Cattle Cards',
  objective_cards: 'Objective Cards',
  station_masters: 'Station Masters',
  advanced_workers: 'Advanced Workers',
  cleared_board: 'Board Clear',
  job_market: 'Job Token',
  // Tiny Towns
  cottages: 'Fed Cottages',
  monument: 'Monument',
  empty_spaces: 'Empty Spaces',
  // Wingspan
  birds: 'Bird Cards',
  goals: 'Round Goals',
  food: 'Cached Food',
  tucked: 'Tucked Cards',
  // Cascadia
  bear: 'Bears',
  elk: 'Elk',
  salmon: 'Salmon',
  hawk: 'Hawks',
  fox: 'Foxes',
  habitats: 'Habitats',
  cones: 'Nature Cones',
  // 7 Wonders
  wonder: 'Wonder Stages',
  military: 'Military Conflict',
  civilian: 'Civilian Cards',
  commercial: 'Commercial Cards',
  guilds: 'Guilds',
  science: 'Science',
  // Catan
  road: 'Longest Road',
  army: 'Largest Army',
  vp_cards: 'VP Cards',
  // SCOUT
  scouted: 'Scouted Cards',
  tokens: 'Scout Tokens',
  hand_penalty: 'Cards in Hand',
  // Splendor
  cards: 'Gem Cards',
  nobles: 'Noble Tiles',
  crowns: 'Crown Points',
  // Carcassonne
  roads: 'Roads',
  monasteries: 'Monasteries',
  farms: 'Farms',
  // Ticket to Ride
  routes: 'Claimed Routes',
  completed_tickets: 'Tickets Done',
  longest_route: 'Longest Path',
  uncompleted_tickets: 'Missed Tickets',
  // Flip 7 / FlipToons
  cards_scored: 'Cards Scored',
  flip7_bonus: 'Flip 7 Bonus',
  // Generic
  base: 'Base Score',
  penalty: 'Penalties',
  cat_1: 'Round Points',
  cat_2: 'Endgame Goals',
};

const OPAQUE_ID_RE = /^(?:cat|custom)[_-]?\d+$/i;
const LOWER_WORDS = new Set(['of', 'in', 'to', 'for', 'per', 'on', 'at']);

function titleCaseShortAscii(raw: string): string {
  const words = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^A-Za-z0-9\s&/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-/]+|[-/]+$/g, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 3);

  const styled = words.map((word, index) => {
    if (word === '&') return '&';
    if (/^[A-Z0-9]{2,}$/.test(word)) return word;
    const lower = word.toLowerCase();
    if (index > 0 && LOWER_WORDS.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });

  while (styled.length > 1 && styled.join(' ').length > 24) styled.pop();
  const joined = styled.join(' ').trim();
  return joined.length <= 24 ? joined : joined.slice(0, 24).trim();
}

/**
 * Normalizes a score-sheet category key to a crisp 1-3 word ASCII English label.
 * Never leaks Vietnamese diacritics or oversized parenthetical descriptions into card prose.
 */
export function normalizeBreakdownLabel(
  categoryId: string,
  gameTitle?: string,
  snapshot?: ScoringSheetSnapshot,
  isPenaltyHint = false,
): string {
  const key = categoryId.trim();
  if (!key) return isPenaltyHint ? 'Penalties' : 'Bonus Points';

  const presetMapped = PRESET_CATEGORY_LABELS[key];
  if (presetMapped) return presetMapped;

  const snapCat = snapshot?.categories.find((cat) => cat.id === key);
  const templateCat = getScoringTemplateForGame(gameTitle).categories.find((cat) => cat.id === key);
  const candidate = snapCat?.name || templateCat?.name || (OPAQUE_ID_RE.test(key) ? '' : key.replace(/[_-]+/g, ' '));
  if (!candidate) return isPenaltyHint ? 'Penalties' : 'Extra Category';

  // If custom label uses non-ASCII text (e.g. Vietnamese), substitute safe ASCII label.
  if (/[^\x20-\x7E]/.test(candidate)) {
    return isPenaltyHint ? 'Penalties' : 'Bonus Points';
  }

  const cleaned = titleCaseShortAscii(candidate);
  return cleaned || (isPenaltyHint ? 'Penalties' : 'Extra Category');
}

type CategoryMeta = Pick<ScoringCategory | ScoringSheetCategorySnapshot, 'id' | 'multiplier'>;

function buildCategoryMetaMap(gameTitle: string, snapshot?: ScoringSheetSnapshot): Map<string, CategoryMeta> {
  const map = new Map<string, CategoryMeta>();
  for (const cat of getScoringTemplateForGame(gameTitle).categories) {
    map.set(cat.id, cat);
  }
  if (snapshot?.categories) {
    for (const cat of snapshot.categories) {
      map.set(cat.id, cat);
    }
  }
  return map;
}

function computeEffectiveBreakdown(
  rawBreakdown: Record<string, number> | undefined,
  metaMap: Map<string, CategoryMeta>,
  gameTitle: string,
): Record<string, number> | null {
  if (!rawBreakdown || typeof rawBreakdown !== 'object') return null;
  const isArkNova = gameTitle.toLowerCase().includes('ark nova');
  const eff: Record<string, number> = {};
  let nonZeroCount = 0;

  for (const [catId, raw] of Object.entries(rawBreakdown)) {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    let val: number;
    if (isArkNova && catId === 'conservation') {
      val = raw <= 10 ? raw * 2 : 20 + (raw - 10) * 3;
    } else {
      const mult = metaMap.get(catId)?.multiplier ?? 1;
      val = mult < 0 ? Math.abs(raw) * mult : raw * mult;
    }
    eff[catId] = val;
    if (val !== 0) nonZeroCount++;
  }

  return nonZeroCount >= 2 ? eff : null;
}

/**
 * Extracts verified breakdown signals (carry, close-game swing, or last-place drag)
 * with strict thresholds so balanced games return null and fall back to general copy.
 */
export function analyzeShareCardBreakdown(facts: BreakdownFacts): ShareCardBreakdownAnalysis | null {
  if (facts.mode !== 'points') return null;

  const winners = facts.roster.filter((p) => p.won);
  const nonWinners = facts.roster.filter((p) => !p.won && Number.isFinite(p.score));
  if (winners.length !== 1 || !nonWinners.length) return null;

  const winner = winners[0];
  if (!Number.isFinite(winner.score)) return null;

  const lowest = Boolean(facts.lowest);
  const rankedOthers = [...nonWinners].sort((a, b) => (lowest ? a.score! - b.score! : b.score! - a.score!));
  const runnerUp = rankedOthers[0];
  const margin = lowest ? runnerUp.score! - winner.score! : winner.score! - runnerUp.score!;
  if (!Number.isFinite(margin) || margin <= 0) return null;

  const metaMap = buildCategoryMetaMap(facts.gameTitle, facts.scoringSheetSnapshot);
  const effWinner = computeEffectiveBreakdown(winner.scoreBreakdown, metaMap, facts.gameTitle);
  const effRunner = computeEffectiveBreakdown(runnerUp.scoreBreakdown, metaMap, facts.gameTitle);

  const labelFor = (catId: string, val = 0) =>
    normalizeBreakdownLabel(catId, facts.gameTitle, facts.scoringSheetSnapshot, (metaMap.get(catId)?.multiplier ?? 1) < 0 || val < 0);

  let swing: BreakdownSignal | undefined;
  let carry: BreakdownSignal | undefined;
  let drag: BreakdownSignal | undefined;

  if (effWinner && effRunner) {
    const pairKeys = Array.from(new Set([...Object.keys(effWinner), ...Object.keys(effRunner)]));
    const advOf = (catId: string) =>
      lowest ? (effRunner[catId] ?? 0) - (effWinner[catId] ?? 0) : (effWinner[catId] ?? 0) - (effRunner[catId] ?? 0);

    const sortedAdvs = pairKeys
      .map((catId) => ({ catId, adv: advOf(catId), winVal: effWinner[catId] ?? 0 }))
      .sort((a, b) => b.adv - a.adv);

    // 1. breakdownSwing (close 1-2 pt finish decided by 1 standout category)
    if (facts.desk === 'close' && margin <= 2 && sortedAdvs.length >= 2) {
      const top = sortedAdvs[0];
      const secondPositive = Math.max(0, sortedAdvs[1].adv);
      if (top.adv >= Math.max(3, margin * 2) && top.adv >= secondPositive * 1.5) {
        swing = {
          kind: 'breakdownSwing',
          categoryId: top.catId,
          categoryLabel: labelFor(top.catId, top.winVal),
          primaryValue: Math.round(top.winVal),
          gap: Math.round(top.adv),
          lowest,
        };
      }
    }

    // 2. breakdownCarry (single category drove huge share or >= 50% of winning margin)
    if (!lowest) {
      const positives = Object.entries(effWinner)
        .filter(([, val]) => val > 0)
        .sort((a, b) => b[1] - a[1]);
      const posTotal = positives.reduce((sum, [, val]) => sum + val, 0);

      let carryCandidate: { catId: string; winVal: number; adv: number; sharePct?: number } | undefined;
      if (positives.length >= 2 && posTotal > 0) {
        const [topId, topVal] = positives[0];
        const secondVal = positives[1][1];
        const topAdv = advOf(topId);
        if (topVal / posTotal >= 0.40 && topVal >= secondVal * 1.35 && topVal >= 6 && topAdv > 0) {
          carryCandidate = { catId: topId, winVal: topVal, adv: topAdv, sharePct: Math.round((topVal / posTotal) * 100) };
        }
      }

      const marginTop = sortedAdvs.find((entry) => entry.winVal > 0);
      if (marginTop && margin >= 5) {
        const otherAdvs = sortedAdvs.filter((e) => e.catId !== marginTop.catId).map((e) => Math.max(0, e.adv));
        const secondAdv = otherAdvs.length ? Math.max(...otherAdvs) : 0;
        if (marginTop.adv / margin >= 0.50 && marginTop.adv >= 5 && marginTop.adv >= secondAdv * 1.35) {
          const sharePct = posTotal > 0 ? Math.round((marginTop.winVal / posTotal) * 100) : undefined;
          if (!carryCandidate || marginTop.adv > carryCandidate.adv) {
            carryCandidate = { catId: marginTop.catId, winVal: marginTop.winVal, adv: marginTop.adv, sharePct };
          }
        }
      }

      if (carryCandidate) {
        carry = {
          kind: 'breakdownCarry',
          categoryId: carryCandidate.catId,
          categoryLabel: labelFor(carryCandidate.catId, carryCandidate.winVal),
          primaryValue: Math.round(carryCandidate.winVal),
          gap: Math.round(carryCandidate.adv),
          sharePct: carryCandidate.sharePct,
          lowest: false,
        };
      }
    } else if (margin >= 3 && sortedAdvs.length >= 1) {
      const top = sortedAdvs[0];
      const secondPositive = sortedAdvs.length > 1 ? Math.max(0, sortedAdvs[1].adv) : 0;
      if (top.adv / margin >= 0.50 && top.adv >= 3 && top.adv >= secondPositive * 1.35) {
        carry = {
          kind: 'breakdownCarry',
          categoryId: top.catId,
          categoryLabel: labelFor(top.catId, top.winVal),
          primaryValue: Math.round(top.winVal),
          gap: Math.round(top.adv),
          sharePct: Math.round((top.adv / margin) * 100),
          lowest: true,
        };
      }
    }
  }

  // 3. breakdownDrag (clear single last-place player weighed down by 1 penalty or deficit)
  const lastScore = rankedOthers.at(-1)?.score;
  const lastPlayers = rankedOthers.filter((p) => p.score === lastScore);
  if (lastPlayers.length === 1 && lastScore !== undefined) {
    const lastPlayer = lastPlayers[0];
    const effLast = computeEffectiveBreakdown(lastPlayer.scoreBreakdown, metaMap, facts.gameTitle);
    const otherEffs = facts.roster
      .filter((p) => p !== lastPlayer)
      .map((p) => computeEffectiveBreakdown(p.scoreBreakdown, metaMap, facts.gameTitle))
      .filter((e): e is Record<string, number> => e !== null);

    if (effLast && otherEffs.length >= 1) {
      const allCats = Array.from(new Set([...Object.keys(effLast), ...otherEffs.flatMap((e) => Object.keys(e))]));
      const avgOf = (catId: string) => otherEffs.reduce((sum, e) => sum + (e[catId] ?? 0), 0) / otherEffs.length;

      if (!lowest) {
        const negEntries = Object.entries(effLast)
          .filter(([, val]) => val < 0)
          .sort((a, b) => a[1] - b[1]);

        if (negEntries.length > 0) {
          const [negId, negVal] = negEntries[0];
          const gapVsAvg = avgOf(negId) - negVal;
          if (negVal <= -4 && (Math.abs(negVal) >= 0.15 * Math.max(10, Math.abs(lastScore)) || gapVsAvg >= 4)) {
            drag = {
              kind: 'breakdownDrag',
              categoryId: negId,
              categoryLabel: labelFor(negId, negVal),
              primaryValue: Math.round(negVal),
              gap: Math.max(1, Math.round(gapVsAvg)),
              isPenalty: true,
              lowest: false,
            };
          }
        }

        if (!drag && !(rankedOthers.length === 1 && facts.desk === 'close')) {
          const deficits = allCats
            .map((catId) => ({ catId, val: effLast[catId] ?? 0, def: avgOf(catId) - (effLast[catId] ?? 0) }))
            .sort((a, b) => b.def - a.def);
          if (deficits.length >= 1) {
            const top = deficits[0];
            const secondDef = deficits.length > 1 ? Math.max(0, deficits[1].def) : 0;
            const gapFromWinner = winner.score! - lastScore;
            if (top.def >= 8 && top.def >= secondDef * 1.4 && (gapFromWinner <= 0 || top.def >= gapFromWinner * 0.45)) {
              drag = {
                kind: 'breakdownDrag',
                categoryId: top.catId,
                categoryLabel: labelFor(top.catId, top.val),
                primaryValue: Math.round(top.val),
                gap: Math.round(top.def),
                isPenalty: top.val < 0,
                lowest: false,
              };
            }
          }
        }
      } else {
        const posTotalLast = Object.values(effLast).reduce((sum, v) => sum + (v > 0 ? v : 0), 0);
        const traps = Object.entries(effLast)
          .filter(([, val]) => val > 0)
          .map(([catId, val]) => ({ catId, val, excess: val - avgOf(catId) }))
          .sort((a, b) => b.excess - a.excess);

        if (traps.length >= 1) {
          const top = traps[0];
          const secondExcess = traps.length > 1 ? Math.max(0, traps[1].excess) : 0;
          const highShare = posTotalLast > 0 && top.val / posTotalLast >= 0.45 && top.val >= 4;
          const highGap = top.excess >= 5 && top.excess >= secondExcess * 1.4;
          if (top.excess >= 3 && (highShare || highGap)) {
            drag = {
              kind: 'breakdownDrag',
              categoryId: top.catId,
              categoryLabel: labelFor(top.catId, top.val),
              primaryValue: Math.round(top.val),
              gap: Math.round(top.excess),
              isPenalty: false,
              lowest: true,
            };
          }
        }
      }
    }
  }

  const signals = [swing, carry, drag].filter((s): s is BreakdownSignal => Boolean(s));
  if (!signals.length) return null;
  return { primary: signals[0], signals, carry, swing, drag };
}

const b = (
  id: string,
  signal: BreakdownSignalKind,
  variant: BreakdownVariant,
  headline: string,
  subhead: string,
  dispatch: string,
  footer: string,
): BreakdownEdition => ({ id, signal, variant, headline, subhead, dispatch, footer });

export const breakdownEditions: readonly BreakdownEdition[] = [
  // --- breakdownCarry (High wins: 5 editions) ---
  b('bd-carry-01', 'breakdownCarry', 'high',
    '{carryCategory} carried {winner} to glory!',
    '{carryScore} pts from one shelf is plain greedy.',
    'Nothing else on the {game} sheet mattered once {winner} pulled {carryScore} from {carryCategory}. Poor {runnerUp} never stood a chance against one category!',
    'One category paid the whole bill.'),
  b('bd-carry-02', 'breakdownCarry', 'high',
    'Who let {winner} farm {carryCategory}?!',
    '+{carryGap} more than {runnerUp} right there.',
    'Check the score pad: {winner} pulled {carryGap} extra points out of {carryCategory} to take {game} by {margin}. Nobody spotted the damage until final math!',
    'Block {carryCategory} next round!'),
  b('bd-carry-03', 'breakdownCarry', 'high',
    '{winner} opened a {carryCategory} factory',
    '{carryScore} out of {score} came from one line.',
    'Forget spreading points around: {winner} dumped {carryScore} into {carryCategory} and left {runnerUp} scrambling. Going all-in on one box actually worked!',
    'One-track greed paid big today.'),
  b('bd-carry-04', 'breakdownCarry', 'high',
    '{carryGap}-pt {carryCategory} flex by {winner}',
    'No wonder {runnerUp} fell behind in {game}.',
    'Watching {carryCategory} explode for {carryScore} put {winner} +{carryGap} clear of {runnerUp} right away. Giving up that much ground on a single row hurts!',
    'One mega row beat balanced play.'),
  b('bd-carry-05', 'breakdownCarry', 'high',
    '{game} verdict: {carryCategory} won it!',
    '{winner} cashed in {carryScore} pts cleanly.',
    '{winner} stacked a massive {carryScore} inside {carryCategory} alone while {runnerUp} got left behind in {game}. Next hangout, do not leave that line unguarded!',
    'Never ignore {carryCategory} again.'),

  // --- breakdownCarry (Lowest score wins: 4 editions) ---
  b('bd-carry-low-01', 'breakdownCarry', 'low',
    '{winner} kept {carryCategory} down cleanly!',
    'Saved {carryGap} pts over {runnerUp} right there.',
    'In {game}, dodging extra points inside {carryCategory} for just {carryScore} put {winner} ahead cleanly. Meanwhile, {runnerUp} picked up {carryGap} more right there!',
    'Dodged traps, finished on {score} pts.'),
  b('bd-carry-low-02', 'breakdownCarry', 'low',
    'Smart dodge inside {carryCategory}!',
    '{winner} beat {runnerUp} by {carryGap} there.',
    '{winner} stayed light at {carryScore} inside {carryCategory} to take {game} by {margin}. Meanwhile, {runnerUp} stepped straight into every unwanted point there!',
    'Zero {carryCategory} greed paid off.'),
  b('bd-carry-low-03', 'breakdownCarry', 'low',
    '{carryCategory} kept {winner} safe at {score}',
    'Saved {carryGap} pts on one single row.',
    'While rivals piled up points, {winner} kept {carryCategory} quiet at {carryScore} and saved {carryGap} over {runnerUp}. Look who respected {game} scoring!',
    'Small numbers take the trophy.'),
  b('bd-carry-low-04', 'breakdownCarry', 'low',
    '{winner} stayed cool inside {carryCategory}',
    '{runnerUp} gave up {carryGap} extra points.',
    '{winner} walked away with {game} by {margin} after keeping {carryCategory} all the way down at {carryScore}. Asking {runnerUp} for a rematch feels mandatory!',
    'Keep that total light next time.'),

  // --- breakdownSwing (Close 1-2 pt games, both high & low: 5 editions) ---
  b('bd-swing-01', 'breakdownSwing', 'any',
    '{swingCategory} flipped {game} by {margin}!',
    'A {swingGap}-pt swing broke {runnerUp} cleanly.',
    'One gap of {swingGap} points inside {swingCategory} gave {winner} gold by {margin} over {runnerUp}. Losing {game} by that tiny margin will sting all week!',
    'One row tilted a {margin}-pt finish.'),
  b('bd-swing-02', 'breakdownSwing', 'any',
    'Wait, {swingCategory} decided {game}?!',
    '{winner} swung it by {swingGap} to win by {margin}.',
    'A tight race between {winner} and {runnerUp} turned upside down once {swingCategory} swung by {swingGap}. Missing the crown by {margin} hurts after counting up!',
    'Check {swingCategory} twice next time.'),
  b('bd-swing-03', 'breakdownSwing', 'any',
    'Ask {runnerUp} about {swingCategory}!',
    '{winner} escaped by {margin} on that swing.',
    'Fighting through all of {game} only to drop first by {margin} comes down to {swingGap} points inside {swingCategory}. Good luck letting {runnerUp} forget that row!',
    'A {swingGap}-pt swing saved first.'),
  b('bd-swing-04', 'breakdownSwing', 'any',
    '{swingGap} in {swingCategory} saved {winner}!',
    'Razor-thin {margin}-pt win over {runnerUp}.',
    'Nobody expected {swingCategory} to swing a tight {game} match by {swingGap}, pushing {winner} past {runnerUp} by {margin}. Never punt that category again!',
    'Tiny margins need every single row.'),
  b('bd-swing-05', 'breakdownSwing', 'any',
    '{game} settled inside {swingCategory}!',
    '{runnerUp} missed out by {margin} total.',
    '{runnerUp} came up just {margin} short overall in {game} after {winner} pulled {swingGap} ahead in {swingCategory}. One lonely row decided the whole scoreboard!',
    'Respect {swingCategory} in close finishes.'),

  // --- breakdownDrag (High wins, negative penalty only: dragScore < 0, 4 editions) ---
  b('bd-drag-pen-01', 'breakdownDrag', 'high_penalty',
    '{dragCategory} taxed {last} down to {lastScore}!',
    'A {dragScore} hit dug a {dragGap}-pt hole.',
    'Look at {dragCategory} on the {game} sheet: {dragScore} points wiped away hard work and left {last} at {lastScore}. Even {winner} winced looking at that minus!',
    'Avoid {dragCategory} deductions next game.'),
  b('bd-drag-pen-02', 'breakdownDrag', 'high_penalty',
    'Skip {dragCategory} next time, {last}!',
    'A harsh {dragScore} dragged {last} to {lastScore}.',
    'Eating {dragScore} inside {dragCategory} sank {last} {dragGap} below table average in {game}. Better dodge that penalty line before sitting down with {winner}!',
    'Dodge that penalty before game two.'),
  b('bd-drag-pen-03', 'breakdownDrag', 'high_penalty',
    'Ouch! {dragCategory} hit {last} for {dragScore}',
    'Lost {dragGap} versus the rest of the room.',
    'While {winner} celebrated taking {game}, {last} stared sadly at {dragCategory} hitting for {dragScore}. Paying that kind of penalty tax sinks any score sheet!',
    'Never eat {dragScore} in penalties.'),
  b('bd-drag-pen-04', 'breakdownDrag', 'high_penalty',
    'Blame {dragCategory} deductions, {last}!',
    'Dropped {dragGap} behind average with {dragScore}.',
    'Paying {dragScore} inside {dragCategory} pushed {last} down to {lastScore} before anyone finished counting {game}. Next round, steer clear of that penalty box!',
    'Steer clear of minus points next time.'),

  // --- breakdownDrag (High wins, positive deficit: dragScore >= 0, 4 editions) ---
  b('bd-drag-gap-01', 'breakdownDrag', 'high_deficit',
    '{dragCategory} left {last} stuck on {lastScore}!',
    'Fell {dragGap} short of the table average.',
    'Getting just {dragScore} from {dragCategory} left {last} {dragGap} behind rivals in {game}. Next game, do not forget that row puts real points on the pad!',
    'Farm {dragCategory} before game two.'),
  b('bd-drag-gap-02', 'breakdownDrag', 'high_deficit',
    'Wait, only {dragScore} in {dragCategory}, {last}?',
    'Gave away {dragGap} right there in {game}.',
    'Stopping at {dragScore} inside {dragCategory} cost {last} {dragGap} against table average while {winner} pulled away. Leaving easy points behind hurts cleanly!',
    'Do not sleep on {dragCategory}.'),
  b('bd-drag-gap-03', 'breakdownDrag', 'high_deficit',
    '{last} fell behind inside {dragCategory}!',
    'Just {dragScore} while rivals gained {dragGap} more.',
    'Check the receipts from {game}: picking up only {dragScore} in {dragCategory} left {last} trailing badly at {lastScore}. Put extra effort on that shelf next time!',
    'Build {dragCategory} earlier next match.'),
  b('bd-drag-gap-04', 'breakdownDrag', 'high_deficit',
    'Missing {dragCategory} cost {last} dearly!',
    'Trailing by {dragGap} pts left {last} at {lastScore}.',
    'Nobody expects {dragScore} in {dragCategory} to keep pace when friends score big across {game}. Grabbing more points there would have saved {last} from the cellar!',
    'Target {dragCategory} right away next round.'),

  // --- breakdownDrag (Lowest score wins: 4 editions) ---
  b('bd-drag-low-01', 'breakdownDrag', 'low',
    '{last} hoarded {dragScore} in {dragCategory}!',
    'Picked up {dragGap} too many extra points.',
    'Someone forgot {game} rewards smaller numbers when {last} piled up {dragScore} inside {dragCategory}. Finishing {dragGap} above rivals made {winner} smile wide!',
    'Avoid {dragCategory} points in {game}!'),
  b('bd-drag-low-02', 'breakdownDrag', 'low',
    '{dragCategory} pushed {last} up to {lastScore}!',
    'Ate {dragGap} extra points above the table.',
    'Collecting {dragScore} from {dragCategory} sent {last} straight to the bottom of {game} while {winner} stayed safe. Never get greedy where points hurt!',
    'Zero points beats {dragScore} here.'),
  b('bd-drag-low-03', 'breakdownDrag', 'low',
    '{last} loved {dragCategory} way too much',
    'Got stuck carrying {dragScore} bad points.',
    'Why did {last} gather {dragScore} inside {dragCategory} when tiny totals take {game}? Ending {dragGap} above rivals hands easy banter straight to {winner}!',
    'Stay clear of {dragCategory} traps.'),
  b('bd-drag-low-04', 'breakdownDrag', 'low',
    'Too much {dragCategory} buried {last}!',
    'Paid {dragGap} over the room for {lastScore}.',
    'Grabbing {dragScore} in {dragCategory} bloated the total and handed {winner} the easiest {game} laugh of the meetup. Keep that box empty before game two!',
    'Keep {dragCategory} light next match.'),
];

export function resolveBreakdownEditions(analysis: ShareCardBreakdownAnalysis | null): BreakdownEdition[] {
  if (!analysis) return [];
  const out: BreakdownEdition[] = [];
  for (const sig of analysis.signals) {
    let variant: BreakdownVariant;
    if (sig.kind === 'breakdownSwing') {
      variant = 'any';
    } else if (sig.lowest) {
      variant = 'low';
    } else if (sig.kind === 'breakdownDrag') {
      variant = sig.primaryValue < 0 ? 'high_penalty' : 'high_deficit';
    } else {
      variant = 'high';
    }
    const matching = breakdownEditions.filter((ed) => ed.signal === sig.kind && ed.variant === variant);
    out.push(...matching);
  }
  return out;
}
