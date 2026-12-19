import { getMediaImage } from './mediaStorage';
import { buildProxiedImageUrl, getShareCardHonourees, type SessionShareCardData } from './shareCard';
import { W, H, drawModernBroadsheet } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import { readyEditorialFonts, type AdaptiveLayoutMetrics, type RunnerAvatarMap } from './shareCardEditorial';
import { drawMagazine } from './shareCardMagazine';

export interface RenderShareCardOptions { useTablePhoto?: boolean }
type Card = SessionShareCardData;

/** Load a canvas-safe image, resolving indexed media and proxying remote covers. */
export async function loadCanvasImageSafe(
  url?: string | null,
  timeoutMs = 4000,
  options: { directOnly?: boolean } = {}
): Promise<HTMLImageElement | null> {
  if (!url?.trim()) return null;
  const source = url.trim();

  if (source.startsWith('idb://')) {
    try {
      const dataUrl = await getMediaImage(source);
      return dataUrl ? loadImage(dataUrl, timeoutMs, options.directOnly) : null;
    } catch {
      return null;
    }
  }
  if (source.startsWith('data:') || source.startsWith('blob:') || source.startsWith('/') || source.startsWith('./')) {
    return loadImage(source, timeoutMs, true);
  }
  if (source.startsWith('http://') || source.startsWith('https://')) {
    // Never disclose private or signed portrait URLs to the public cover proxy.
    if (options.directOnly) return loadImage(source, timeoutMs, true);
    return (
      (await loadImage(buildProxiedImageUrl(source, 900), timeoutMs, true)) ||
      loadImage(source, 3000, true)
    );
  }
  return null;
}

function loadImage(src: string, timeoutMs: number, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    let complete = false;
    const finish = (result: HTMLImageElement | null) => {
      if (complete) return;
      complete = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    if (crossOrigin && !src.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
    image.onerror = () => finish(null);
    image.src = src;
  });
}


export function drawBroadsheet(
  c: CanvasRenderingContext2D,
  d: Card,
  image: HTMLImageElement | null,
  photo: boolean,
  _bottom: number,
  cameos: readonly Cameo[],
  runnerAvatars: RunnerAvatarMap = new Map()
): AdaptiveLayoutMetrics {
  return drawModernBroadsheet(c, d, image, photo, cameos, runnerAvatars);
}

export async function renderSessionShareCard(d: Card, options: RenderShareCardOptions = {}): Promise<Blob> {
  if(d.resultStatus!=='resolved') throw new Error('This session has no completed result to share.');
  const cover=d.coverUrl?.trim(), table=d.tablePhotoUrl?.trim();
  let photo=Boolean(table && (options.useTablePhoto || !cover));
  const source=photo?table:cover, alt=photo?cover:table;
  const loadPlate = async () => {
    const first = await loadCanvasImageSafe(source);
    if (first || !alt || alt === source) return first;
    photo = !photo; return loadCanvasImageSafe(alt);
  };
  const portraits = new Map<string, Promise<HTMLImageElement | null>>();
  const loadCameos = () => Promise.all(getShareCardHonourees(d).map(async (p): Promise<Cameo> => {
    const url = p.avatarUrl?.trim();
    if (url && !portraits.has(url)) portraits.set(url, loadCanvasImageSafe(url, 3000, { directOnly: true }).catch(() => null));
    return { playerId: p.playerId, monogram: p.monogram, avatarEmoji: url ? undefined : p.avatarEmoji,
      image: (url && await portraits.get(url)) || null };
  }));
  const isMagazine = d.format === 'cover_extra' || d.style === 'magazine';
  const isNewspaper = !isMagazine;
  const loadRunnerAvatars = async (): Promise<Map<string, HTMLImageElement | null>> => {
    const map = new Map<string, HTMLImageElement | null>();
    const allPlayers = [...(d.leaderboard ?? []), ...(d.otherPlayers ?? []), ...(d.teamPlayers ?? [])];
    await Promise.all(
      allPlayers.map(async (p) => {
        const url = p.avatarUrl?.trim();
        if (!url) {
          map.set(p.playerId, null);
          return;
        }
        if (!portraits.has(url)) {
          portraits.set(url, loadCanvasImageSafe(url, 2500, { directOnly: true }).catch(() => null));
        }
        map.set(p.playerId, (await portraits.get(url)) ?? null);
      })
    );
    return map;
  };
  const [, image, cameos, runnerAvatars] = await Promise.all([
    readyEditorialFonts(),
    loadPlate(),
    loadCameos(),
    loadRunnerAvatars(),
  ]);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});if(!c)throw new Error('Canvas 2D unavailable');
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  if (isNewspaper) {
    drawBroadsheet(c, d, image, photo, H - 82, cameos, runnerAvatars);
  } else {
    drawMagazine(c, d, image, photo, cameos, runnerAvatars);
  }
  return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('PNG export failed')),'image/png'));
}