const EDITION_KEY = 'bgvault_share_seen_editions';
const MUSIC_KEY = 'bgvault_share_seen_music';
export const SEEN_EDITION_LIMIT = 80;
export const SEEN_MUSIC_LIMIT = 48;

export interface ShareHistory {
  seenEditionIds: string[];
  seenMusicKeys: string[];
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined; // Access itself can throw when storage is blocked.
  }
}

function read(key: string): string[] {
  try {
    const raw = storage()?.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** Newest first, de-duplicated, capped. Pure so it can be unit tested without storage. */
export function pushRecent(list: readonly string[], value: string, limit: number): string[] {
  return [value, ...list.filter((item) => item !== value)].slice(0, limit);
}

function write(key: string, value: string, limit: number) {
  try {
    storage()?.setItem(key, JSON.stringify(pushRecent(read(key), value, limit)));
  } catch {
    /* Storage full or blocked: anti-repeat degrades silently. */
  }
}

export function readSeenShareHistory(): ShareHistory {
  return { seenEditionIds: read(EDITION_KEY), seenMusicKeys: read(MUSIC_KEY) };
}

export function recordSeenShareHistory(editionId?: string, musicKey?: string): void {
  if (editionId) write(EDITION_KEY, editionId, SEEN_EDITION_LIMIT);
  if (musicKey) write(MUSIC_KEY, musicKey, SEEN_MUSIC_LIMIT);
}
