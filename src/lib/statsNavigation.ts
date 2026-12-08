export type StatsTab = 'overview' | 'years' | 'locations' | 'by_player' | 'by_game';

const VALID_TABS: ReadonlySet<StatsTab> = new Set([
  'overview',
  'years',
  'locations',
  'by_player',
  'by_game',
]);

/**
 * Parses the `?tab=` URL query parameter into a valid StatsTab.
 * Supports friendly aliases (`players` -> `by_player`, `games` -> `by_game`)
 * and safely falls back to `'overview'` for missing or unknown values.
 */
export function parseStatsTabParam(raw: string | null | undefined): StatsTab {
  if (!raw) return 'overview';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'players') return 'by_player';
  if (normalized === 'games') return 'by_game';
  if (VALID_TABS.has(normalized as StatsTab)) {
    return normalized as StatsTab;
  }
  return 'overview';
}

/**
 * Serializes a StatsTab to its canonical URL `?tab=` parameter value.
 */
export function serializeStatsTabParam(tab: StatsTab): string {
  if (tab === 'by_player') return 'players';
  return tab;
}

/**
 * Parses a comma-separated `?players=id1,id2` query parameter,
 * filtering out empty, duplicate, or unknown player IDs while preserving order.
 */
export function parseStatsPlayerIdsParam(
  raw: string | null | undefined,
  validPlayerIds: ReadonlySet<string>
): string[] {
  if (!raw) return [];
  const result: string[] = [];
  const seen = new Set<string>();

  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id || seen.has(id) || !validPlayerIds.has(id)) continue;
    seen.add(id);
    result.push(id);
  }

  return result;
}

/**
 * Resolves initial selected comparison players from `?players=` URL state,
 * falling back to the first two roster players only when the URL does not
 * specify any valid player IDs.
 */
export function resolveComparisonPlayerIds(
  rawPlayersParam: string | null | undefined,
  players: ReadonlyArray<{ id: string }>
): { selectedIds: string[]; fromUrl: boolean } {
  const validIds = new Set(players.map((p) => p.id));
  const fromUrlIds = parseStatsPlayerIdsParam(rawPlayersParam, validIds);
  if (fromUrlIds.length > 0) {
    return { selectedIds: fromUrlIds, fromUrl: true };
  }
  return {
    selectedIds: players.slice(0, 2).map((p) => p.id),
    fromUrl: false,
  };
}

/**
 * Builds a `/stats?tab=players` route URL with optional comma-separated player IDs.
 */
export function buildStatsPlayersUrl(playerIds?: readonly string[]): string {
  const base = '/stats?tab=players';
  if (!playerIds || playerIds.length === 0) return base;

  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const rawId of playerIds) {
    const id = rawId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    cleaned.push(encodeURIComponent(id));
  }

  if (cleaned.length === 0) return base;
  return `${base}&players=${cleaned.join(',')}`;
}
