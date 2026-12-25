import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BoardGame, Player, PlayerScore, PlaySession } from '../types';
import { getMediaImage, isIdbMediaRef } from './mediaStorage';
import { isCompletedResultSession } from './utils';
import { DEFAULT_SUPABASE_ANON_KEY, DEFAULT_SUPABASE_URL } from '../store/useSyncStore';

export const PUBLIC_SNAPSHOT_SCHEMA_VERSION = 1 as const;
export const DEFAULT_PUBLIC_SLUG = 'bg-crew';
export const PUBLIC_AVATAR_SIZE = 96;

export interface PublicSnapshotPayload {
  schemaVersion: 1;
  generatedAt: string;
  games: BoardGame[];
  players: Player[];
  sessions: PlaySession[];
}

export interface SlugValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface PublicSnapshotSizeInfo {
  jsonBytes: number;
  gzipBytes: number | null;
}

export type PublishPublicSnapshotResult =
  | { success: true; slug: string; updatedAt: string; sizeInfo?: PublicSnapshotSizeInfo }
  | { success: false; error: string };

export type FetchPublicSnapshotResult =
  | { success: true; slug: string; payload: PublicSnapshotPayload; updatedAt: string }
  | { success: false; error: string; notFound?: boolean };

/**
 * Normalizes a user-supplied public spectator slug into lowercase `[a-z0-9-]`.
 */
export function normalizePublicSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Validates that a public spectator slug is URL-safe (`>= 3` chars, `[a-z0-9-]`)
 * and does not reveal or collide with the private `vaultId`.
 */
export function validatePublicSlug(raw: string, vaultId?: string): SlugValidationResult {
  const normalized = normalizePublicSlug(raw);
  if (!normalized || normalized.length < 3) {
    return {
      valid: false,
      normalized,
      error: 'Public slug must be at least 3 characters (letters, numbers, hyphens).',
    };
  }
  if (normalized.length > 64) {
    return {
      valid: false,
      normalized,
      error: 'Public slug cannot exceed 64 characters.',
    };
  }
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Public slug must start and end with a letter or number.',
    };
  }

  const normalizedVaultRaw = String(vaultId || '').trim().toLowerCase();
  const normalizedVaultSlug = normalizePublicSlug(normalizedVaultRaw);
  if (
    normalizedVaultRaw &&
    (normalized === normalizedVaultRaw || normalized === normalizedVaultSlug)
  ) {
    return {
      valid: false,
      normalized,
      error: 'Public slug must be different from your private Sync Room Code.',
    };
  }

  return { valid: true, normalized };
}

export interface PublicSpectatorUrlOptions {
  origin?: string;
  pathname?: string;
  playerId?: string;
  recapYear?: number;
  h2hPlayerIds?: readonly string[];
}

/**
 * Builds the in-app hash route (`/view/<slug>`, `/view/<slug>/players/<id>`, or `/view/<slug>?h2h=a,b`).
 */
export function buildPublicSpectatorRoute(
  slug: string,
  options?: { playerId?: string; h2hPlayerIds?: readonly string[] }
): string {
  const normalized = normalizePublicSlug(slug) || DEFAULT_PUBLIC_SLUG;
  const base = `/view/${normalized}`;

  const cleanPlayerId = options?.playerId?.trim();
  if (cleanPlayerId) {
    return `${base}/players/${encodeURIComponent(cleanPlayerId)}`;
  }

  if (options?.h2hPlayerIds && options.h2hPlayerIds.length > 0) {
    const cleaned: string[] = [];
    const seen = new Set<string>();
    for (const rawId of options.h2hPlayerIds) {
      const id = String(rawId || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      cleaned.push(encodeURIComponent(id));
    }
    if (cleaned.length > 0) {
      return `${base}?h2h=${cleaned.join(',')}`;
    }
  }

  return base;
}

/**
 * Builds the external hash-free public share URL (`/bg-crew/`, `/?view=<slug>`,
 * `/bg-crew/?player=<id>`, `/bg-crew/?recap=2026`, `/bg-crew/?h2h=a,b`) so link previews
 * and Messenger/Facebook tracking parameters (`fbclid`) never strip `#/view/...` hashes.
 */
export function buildPublicSpectatorUrl(
  slug: string,
  originOrOptions?: string | PublicSpectatorUrlOptions,
  pathnameArg: string = '/'
): string {
  const opts: PublicSpectatorUrlOptions =
    typeof originOrOptions === 'string'
      ? { origin: originOrOptions, pathname: pathnameArg }
      : originOrOptions ?? {};

  const normalizedSlug = normalizePublicSlug(slug) || DEFAULT_PUBLIC_SLUG;
  const cleanOrigin = (opts.origin || '').replace(/\/+$/, '');
  let basePath = (opts.pathname || '/')
    .replace(/\/bg-crew(?:\/(?:index\.html)?)?$/i, '/')
    .replace(/\/index\.html$/i, '/');
  if (!basePath.startsWith('/')) basePath = `/${basePath}`;
  if (!basePath.endsWith('/')) basePath += '/';

  const queryParts: string[] = [];
  let baseUrl: string;
  if (normalizedSlug === DEFAULT_PUBLIC_SLUG) {
    baseUrl = `${cleanOrigin}${basePath}bg-crew/`;
  } else {
    baseUrl = `${cleanOrigin}${basePath}`;
    queryParts.push(`view=${encodeURIComponent(normalizedSlug)}`);
  }

  const cleanPlayerId = opts.playerId?.trim();
  if (
    typeof opts.recapYear === 'number' &&
    Number.isInteger(opts.recapYear) &&
    opts.recapYear > 0
  ) {
    queryParts.push(`recap=${opts.recapYear}`);
    if (cleanPlayerId) {
      queryParts.push(`player=${encodeURIComponent(cleanPlayerId)}`);
    }
  } else if (cleanPlayerId) {
    queryParts.push(`player=${encodeURIComponent(cleanPlayerId)}`);
  } else if (opts.h2hPlayerIds && opts.h2hPlayerIds.length > 0) {
    const cleaned: string[] = [];
    const seen = new Set<string>();
    for (const rawId of opts.h2hPlayerIds) {
      const id = String(rawId || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      cleaned.push(encodeURIComponent(id));
    }
    if (cleaned.length > 0) {
      queryParts.push(`h2h=${cleaned.join(',')}`);
    }
  }

  return queryParts.length > 0 ? `${baseUrl}?${queryParts.join('&')}` : baseUrl;
}

function sanitizePublicImageUrl(value?: string): string {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || isIdbMediaRef(trimmed) || trimmed.startsWith('data:')) {
    return '';
  }
  return trimmed;
}

function sanitizeGameForPublic(game: BoardGame): BoardGame {
  const legacyIsCooperative = (game as BoardGame & { isCooperative?: boolean }).isCooperative;
  const safeTags = Array.isArray(game.tags)
    ? game.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && t.length <= 40)
        .slice(0, 10)
    : undefined;
  return {
    id: game.id,
    ...(game.bggId ? { bggId: game.bggId } : {}),
    name: game.name,
    thumbnail: sanitizePublicImageUrl(game.thumbnail),
    image: sanitizePublicImageUrl(game.image),
    description: '',
    minPlayers: game.minPlayers,
    maxPlayers: game.maxPlayers,
    playingTime: game.playingTime,
    yearPublished: game.yearPublished,
    ...(typeof game.bggRating === 'number' && Number.isFinite(game.bggRating)
      ? { bggRating: game.bggRating }
      : {}),
    status: game.status,
    ...(game.scoringMode ? { scoringMode: game.scoringMode } : {}),
    ...(typeof game.lowestScoreWins === 'boolean'
      ? { lowestScoreWins: game.lowestScoreWins }
      : {}),
    ...(typeof legacyIsCooperative === 'boolean' ? { isCooperative: legacyIsCooperative } : {}),
    ...(safeTags && safeTags.length > 0 ? { tags: safeTags } : {}),
    addedDate: game.addedDate,
  } as BoardGame;
}

function sanitizePlayerForPublic(player: Player): Player {
  const safeAvatar =
    player.avatar && !isIdbMediaRef(player.avatar) ? player.avatar : undefined;
  return {
    id: player.id,
    name: player.name,
    ...(player.nickname ? { nickname: player.nickname } : {}),
    ...(safeAvatar !== undefined ? { avatar: safeAvatar } : {}),
    ...(typeof player.avatarIsDefault === 'boolean'
      ? { avatarIsDefault: player.avatarIsDefault }
      : {}),
    color: player.color,
    createdAt: player.createdAt,
    ...(player.bio ? { bio: player.bio } : {}),
    ...(player.playStyle ? { playStyle: player.playStyle } : {}),
    ...(player.specialtyGameId ? { specialtyGameId: player.specialtyGameId } : {}),
    ...(player.specialtyGameName ? { specialtyGameName: player.specialtyGameName } : {}),
    ...(player.weaknessGameId ? { weaknessGameId: player.weaknessGameId } : {}),
    ...(player.weaknessGameName ? { weaknessGameName: player.weaknessGameName } : {}),
    ...(player.favoriteGameId ? { favoriteGameId: player.favoriteGameId } : {}),
    ...(player.favoriteGameName ? { favoriteGameName: player.favoriteGameName } : {}),
  };
}

function sanitizePlayerScoreForPublic(entry: PlayerScore): PlayerScore {
  return {
    playerId: entry.playerId,
    playerName: entry.playerName,
    ...(typeof entry.score === 'number' && Number.isFinite(entry.score)
      ? { score: entry.score }
      : {}),
    ...(typeof entry.rank === 'number' && Number.isFinite(entry.rank)
      ? { rank: entry.rank }
      : {}),
    isWinner: Boolean(entry.isWinner),
  };
}

function sanitizeSessionForPublic(session: PlaySession): PlaySession {
  const cleanFirstPlayerId =
    typeof session.firstPlayerId === 'string' ? session.firstPlayerId.trim() : '';

  return {
    id: session.id,
    status: 'completed',
    gameId: session.gameId,
    gameName: session.gameName,
    gameThumbnail: sanitizePublicImageUrl(session.gameThumbnail),
    datePlayed: session.datePlayed,
    ...(typeof session.durationMinutes === 'number' && Number.isFinite(session.durationMinutes)
      ? { durationMinutes: session.durationMinutes }
      : {}),
    players: Array.isArray(session.players)
      ? session.players.map(sanitizePlayerScoreForPublic)
      : [],
    ...(Array.isArray(session.winnerIds) ? { winnerIds: [...session.winnerIds] } : {}),
    ...(session.winnerId ? { winnerId: session.winnerId } : {}),
    ...(typeof session.lowestScoreWins === 'boolean'
      ? { lowestScoreWins: session.lowestScoreWins }
      : {}),
    ...(typeof session.teamScore === 'number' && Number.isFinite(session.teamScore)
      ? { teamScore: session.teamScore }
      : {}),
    ...(typeof session.isCoop === 'boolean' ? { isCoop: session.isCoop } : {}),
    ...(session.scoringMode ? { scoringMode: session.scoringMode } : {}),
    ...(session.coopOutcome ? { coopOutcome: session.coopOutcome } : {}),
    firstPlayerMethod: session.firstPlayerMethod || 'manual',
    ...(cleanFirstPlayerId ? { firstPlayerId: cleanFirstPlayerId } : {}),
    createdAt: session.createdAt,
  };
}

/**
 * Builds a privacy-trimmed, lightweight `PublicSnapshotPayload` with only completed plays
 * and statistical/display metadata (no notes, photos, venues/locations, drafts, or prices).
 */
export function buildPublicSnapshotPayload({
  games,
  players,
  sessions,
  generatedAt = new Date().toISOString(),
}: {
  games: readonly BoardGame[];
  players: readonly Player[];
  sessions: readonly PlaySession[];
  generatedAt?: string;
}): PublicSnapshotPayload {
  return {
    schemaVersion: PUBLIC_SNAPSHOT_SCHEMA_VERSION,
    generatedAt,
    games: (games || []).map(sanitizeGameForPublic),
    players: (players || []).map(sanitizePlayerForPublic),
    sessions: (sessions || [])
      .filter((s) => isCompletedResultSession(s))
      .map(sanitizeSessionForPublic),
  };
}

/**
 * Measures UTF-8 JSON size of a public snapshot payload and, when supported by the
 * runtime, its compressed gzip size. Zero network calls.
 */
export async function measurePublicSnapshotSize(
  payload: PublicSnapshotPayload
): Promise<PublicSnapshotSizeInfo> {
  const jsonText = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(jsonText);
  const jsonBytes = bytes.byteLength;

  try {
    if (typeof CompressionStream === 'function') {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      const reader = stream.getReader();
      let gzipBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) gzipBytes += value.byteLength;
      }
      return { jsonBytes, gzipBytes };
    }
  } catch {
    // Fallback cleanly to JSON size only when CompressionStream is unavailable or throws
  }

  return { jsonBytes, gzipBytes: null };
}

/**
 * Compresses base64 `data:image/...` player avatars into a 96x96 WebP (JPEG fallback)
 * thumbnail when running in a browser DOM; returns URLs/emojis/strings safely unchanged.
 */
export async function compressAvatarForPublic(
  avatar?: string
): Promise<string | undefined> {
  if (!avatar) return undefined;
  let source = avatar;

  if (isIdbMediaRef(source)) {
    try {
      const resolved = await getMediaImage(source);
      if (!resolved || isIdbMediaRef(resolved)) return undefined;
      source = resolved;
    } catch {
      return undefined;
    }
  }

  if (!source.startsWith('data:image/')) {
    return source;
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return source;
  }

  return new Promise<string | undefined>((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const width = img.naturalWidth || img.width;
          const height = img.naturalHeight || img.height;
          if (!width || !height) {
            resolve(source);
            return;
          }

          const canvas = document.createElement('canvas');
          canvas.width = PUBLIC_AVATAR_SIZE;
          canvas.height = PUBLIC_AVATAR_SIZE;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(source);
            return;
          }

          // Center-crop square before scaling down to 96x96
          const cropSize = Math.min(width, height);
          const sx = Math.floor((width - cropSize) / 2);
          const sy = Math.floor((height - cropSize) / 2);
          ctx.drawImage(
            img,
            sx,
            sy,
            cropSize,
            cropSize,
            0,
            0,
            PUBLIC_AVATAR_SIZE,
            PUBLIC_AVATAR_SIZE
          );

          let encoded = canvas.toDataURL('image/webp', 0.8);
          if (!encoded.startsWith('data:image/webp')) {
            encoded = canvas.toDataURL('image/jpeg', 0.8);
          }
          resolve(encoded && encoded.length < source.length ? encoded : source);
        } catch {
          resolve(source);
        }
      };
      img.onerror = () => resolve(source);
      img.src = source;
    } catch {
      resolve(source);
    }
  });
}

function createEphemeralSupabaseClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export interface PublicRpcClient {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export interface PublicReadClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string
      ) => {
        maybeSingle: () => PromiseLike<{
          data: { slug?: unknown; payload?: unknown; updated_at?: unknown } | null;
          error: { message?: string } | null;
        }>;
      };
    };
  };
}

/**
 * Compresses player avatars, trims private fields, and publishes the read-only public snapshot
 * via the `publish_public_snapshot` Supabase RPC. Never throws uncaught errors.
 */
export async function publishPublicSnapshot({
  supabaseUrl,
  supabaseAnonKey,
  vaultId,
  slug,
  games,
  players,
  sessions,
  client,
  compressAvatar = compressAvatarForPublic,
}: {
  supabaseUrl: string;
  supabaseAnonKey: string;
  vaultId: string;
  slug: string;
  games: readonly BoardGame[];
  players: readonly Player[];
  sessions: readonly PlaySession[];
  client?: SupabaseClient | Pick<SupabaseClient, 'rpc'> | PublicRpcClient;
  compressAvatar?: (avatar?: string) => Promise<string | undefined>;
}): Promise<PublishPublicSnapshotResult> {
  try {
    const cleanUrl = String(supabaseUrl || '').trim();
    const cleanKey = String(supabaseAnonKey || '').trim();
    const cleanVaultId = String(vaultId || '').trim();

    if (!cleanUrl || !cleanKey || !cleanVaultId) {
      return { success: false, error: 'Cloud Sync credentials are required to publish.' };
    }

    const validation = validatePublicSlug(slug, cleanVaultId);
    if (!validation.valid) {
      return { success: false, error: validation.error || 'Invalid public slug.' };
    }

    const compressedPlayers = await Promise.all(
      (players || []).map(async (player) => {
        const compressedAvatar = await compressAvatar(player.avatar);
        return {
          ...player,
          avatar: compressedAvatar,
        };
      })
    );

    const payload = buildPublicSnapshotPayload({
      games,
      players: compressedPlayers,
      sessions,
    });

    const rpcClient = client ?? createEphemeralSupabaseClient(cleanUrl, cleanKey);
    const { data, error } = await rpcClient.rpc('publish_public_snapshot', {
      p_slug: validation.normalized,
      p_vault_id: cleanVaultId,
      p_payload: payload,
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to publish public snapshot.' };
    }

    const row = Array.isArray(data) ? data[0] : data;
    const updatedAt =
      (row && typeof row === 'object' && 'updated_at' in row && typeof row.updated_at === 'string'
        ? row.updated_at
        : null) || payload.generatedAt;
    const sizeInfo = await measurePublicSnapshotSize(payload);

    return {
      success: true,
      slug: validation.normalized,
      updatedAt,
      sizeInfo,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to publish public snapshot.',
    };
  }
}

/**
 * Fetches a read-only public spectator snapshot using an ephemeral client
 * (`persistSession: false`) without reading or writing Zustand or `localStorage`.
 */
export async function fetchPublicSnapshot(
  slug: string,
  options?: {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    client?: Pick<SupabaseClient, 'from'> | PublicReadClient;
  }
): Promise<FetchPublicSnapshotResult> {
  try {
    const validation = validatePublicSlug(slug);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error || 'Invalid public spectator link.',
      };
    }

    const url = (options?.supabaseUrl || DEFAULT_SUPABASE_URL).trim();
    const anonKey = (options?.supabaseAnonKey || DEFAULT_SUPABASE_ANON_KEY).trim();
    if (!url || !anonKey) {
      return { success: false, error: 'Public snapshot service is not configured.' };
    }

    const dbClient = options?.client ?? createEphemeralSupabaseClient(url, anonKey);
    const { data, error } = await dbClient
      .from('public_snapshots')
      .select('slug, payload, updated_at')
      .eq('slug', validation.normalized)
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message || 'Could not load public snapshot.' };
    }

    if (!data || !data.payload) {
      return {
        success: false,
        notFound: true,
        error: 'This public spectator snapshot was not found or has not been published yet.',
      };
    }

    const rawPayload = data.payload as Partial<PublicSnapshotPayload>;
    if (
      rawPayload.schemaVersion !== PUBLIC_SNAPSHOT_SCHEMA_VERSION ||
      !Array.isArray(rawPayload.games) ||
      !Array.isArray(rawPayload.players) ||
      !Array.isArray(rawPayload.sessions)
    ) {
      return {
        success: false,
        error: 'Public snapshot data format is invalid or outdated.',
      };
    }

    return {
      success: true,
      slug: typeof data.slug === 'string' ? data.slug : validation.normalized,
      payload: rawPayload as PublicSnapshotPayload,
      updatedAt:
        typeof data.updated_at === 'string'
          ? data.updated_at
          : rawPayload.generatedAt || new Date().toISOString(),
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Could not load public snapshot.',
    };
  }
}
