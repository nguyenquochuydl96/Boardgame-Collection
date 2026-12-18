import type { DayDigestData, DayDigestHonouree, DayDigestStyle } from './dayDigestCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  buildLayoutMetrics,
  drawAudioWaveform,
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawDottedLeader,
  drawLinearFill,
  drawRadialFill,
  drawRoundedRectPath,
  drawRule,
  drawVinylAndEqualizer,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edSet,
  edTruncate,
  edWidth,
  edWrap,
  fillRoundedRect,
  fitCoverBox,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type EdFont,
  type EditorialGeometricAudit,
  type LayoutSectionBox,
} from './shareCardEditorial';

export {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  drawAudioWaveform,
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawDottedLeader,
  drawLinearFill,
  drawRadialFill,
  drawRoundedRectPath,
  drawRule,
  drawVinylAndEqualizer,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edSet,
  edTruncate,
  edWidth,
  edWrap,
  fillRoundedRect,
  fitCoverBox,
  type BoxRect,
  type EdFont,
  type LayoutSectionBox,
};

export interface DayDigestRenderAssets {
  tablePhoto: HTMLImageElement | null;
  covers: Array<{ gameName: string; image: HTMLImageElement | null }>;
  mvpAvatars?: ReadonlyMap<string, HTMLImageElement | null>;
}

export type DayDigestVisualKind = 'interlocking' | 'gallery' | 'photo' | 'offline';

export interface DayDigestLayoutMetrics extends AdaptiveLayoutMetrics {
  style: DayDigestStyle;
  visualLayout: DayDigestVisualKind;
  maxSectionGap: number;
}

export interface ResolvedDayVisual {
  kind: DayDigestVisualKind;
  tablePhoto: HTMLImageElement | null;
  loadedCovers: Array<{ gameName: string; image: HTMLImageElement }>;
}

/** Resolves whether the day card draws a photo centerpiece, 1-cover interlocking layout, 2-4 cover gallery, or offline plaques. */
export function resolveDayVisualKind(
  d: DayDigestData,
  assets: DayDigestRenderAssets
): ResolvedDayVisual {
  const hasPhoto =
    d.visualMode === 'photo' &&
    Boolean(assets.tablePhoto && assets.tablePhoto.naturalWidth > 0 && assets.tablePhoto.naturalHeight > 0);
  if (hasPhoto && assets.tablePhoto) {
    return { kind: 'photo', tablePhoto: assets.tablePhoto, loadedCovers: [] };
  }

  const loadedCovers = assets.covers
    .slice(0, 4)
    .filter((item): item is { gameName: string; image: HTMLImageElement } =>
      Boolean(item.image && item.image.naturalWidth > 0 && item.image.naturalHeight > 0)
    );

  if (loadedCovers.length === 1) {
    return { kind: 'interlocking', tablePhoto: null, loadedCovers };
  }
  if (loadedCovers.length >= 2) {
    return { kind: 'gallery', tablePhoto: null, loadedCovers };
  }
  return { kind: 'offline', tablePhoto: null, loadedCovers: [] };
}

/** Builds Cameo descriptors for 1 MVP or 2 Co-MVPs using loaded avatar images when present. */
export function buildMvpCameos(
  d: DayDigestData,
  assets: DayDigestRenderAssets
): Array<{ honouree: DayDigestHonouree; cameo: Cameo }> {
  return d.mvpHonourees.slice(0, 2).map((honouree) => {
    const img =
      (honouree.id ? assets.mvpAvatars?.get(honouree.id) : undefined) ??
      assets.mvpAvatars?.get(honouree.name) ??
      null;
    return {
      honouree,
      cameo: {
        playerId: honouree.id || honouree.name,
        monogram: honouree.monogram,
        avatarEmoji: honouree.avatarEmoji,
        image: img ?? null,
      },
    };
  });
}

/** Builds unified layout & geometry audit metrics for the 3 editorial Day Digest renderers. */
export function buildDayDigestMetrics(
  style: DayDigestStyle,
  visualLayout: DayDigestVisualKind,
  sections: LayoutSectionBox[],
  boxPaddings: Record<string, { padTop: number; padBottom: number }>,
  coverAudit?: AdaptiveLayoutMetrics['coverAudit'],
  audit?: EditorialGeometricAudit
): DayDigestLayoutMetrics {
  const base = buildLayoutMetrics(sections, boxPaddings, coverAudit, audit);
  return {
    ...base,
    style,
    visualLayout,
    maxSectionGap: base.maxGap,
  };
}

/** Deterministic 26-bar micro-barcode matching Play-Day Digest issue codes. */
export function drawDayMicroBarcode(
  c: Ink,
  code: string,
  rightX: number,
  topY: number,
  height: number,
  color: string,
  alpha = 0.86
): number {
  const barCount = 26;
  let seed = 7331;
  for (let i = 0; i < code.length; i += 1) {
    seed = (Math.imul(seed, 31) + code.charCodeAt(i)) >>> 0;
  }
  const widths: number[] = [];
  let totalW = 0;
  for (let i = 0; i < barCount; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const bw = (seed & 3) === 0 ? 3 : (seed & 1) === 0 ? 2 : 1.2;
    widths.push(bw);
    totalW += bw + 2.2;
  }
  let x = rightX - totalW;
  c.save();
  c.fillStyle = color;
  c.globalAlpha = alpha;
  for (const bw of widths) {
    c.fillRect(x, topY, bw, height);
    x += bw + 2.2;
  }
  c.restore();
  return totalW;
}

export interface DayVerticalBudgetResult {
  visualH: number;
  gap: number;
  extraSlack: number;
}

/**
 * 2-Pass height solver allocating visual centerpiece height and section gaps
 * cleanly within [minGap, maxGap] so bottomY stays <= targetBottom without dead voids.
 */
export function solveDayVerticalBudget(params: {
  topY: number;
  targetBottom: number;
  fixedNonVisualH: number;
  numGaps: number;
  minVisualH: number;
  maxVisualH: number;
  minGap?: number;
  maxGap?: number;
}): DayVerticalBudgetResult {
  const minGap = params.minGap ?? 20;
  const maxGap = params.maxGap ?? 32;
  const gapsCount = Math.max(1, params.numGaps);
  const preferredGap = Math.round((minGap + maxGap) / 2);

  const availAtPreferred = params.targetBottom - params.topY - params.fixedNonVisualH - gapsCount * preferredGap;
  let visualH = Math.max(params.minVisualH, Math.min(params.maxVisualH, availAtPreferred));

  const rawGap = (params.targetBottom - params.topY - params.fixedNonVisualH - visualH) / gapsCount;
  const gap = Math.max(minGap, Math.min(maxGap, Math.round(rawGap)));

  const usedAtGap = params.topY + params.fixedNonVisualH + visualH + gapsCount * gap;
  const remaining = params.targetBottom - usedAtGap;
  if (remaining > 0 && visualH < params.maxVisualH) {
    const add = Math.min(params.maxVisualH - visualH, remaining);
    visualH += add;
  }

  const finalUsed = params.topY + params.fixedNonVisualH + visualH + gapsCount * gap;
  return {
    visualH: Math.round(visualH),
    gap,
    extraSlack: Math.max(0, Math.round(params.targetBottom - finalUsed)),
  };
}

export interface DayCoverLayoutResult {
  imageRect: BoxRect;
  outerRect: BoxRect;
  gameName: string;
}

/**
 * Renders 2-4 unique box covers in a centered horizontal gallery preserving each image's
 * natural aspect ratio (5-arg drawImage) and returning tight rects for theme framing.
 */
export function drawDayGalleryCovers(
  c: Ink,
  covers: ReadonlyArray<{ gameName: string; image: HTMLImageElement }>,
  bounds: BoxRect,
  options: {
    borderRadius?: number;
    borderColor?: string;
    borderWidth?: number;
    padding?: number;
    bgColor?: string;
    shadowColor?: string;
    shadowBlur?: number;
    maxSlotW?: number;
    gap?: number;
  } = {}
): DayCoverLayoutResult[] {
  const count = Math.min(4, covers.length);
  if (count === 0) return [];
  const gap = options.gap ?? (count >= 4 ? 22 : count === 3 ? 28 : 34);
  const pad = options.padding ?? 0;
  const maxSlotW = Math.min(
    options.maxSlotW ?? 320,
    Math.floor((bounds.w - gap * (count - 1) - pad * 2 * count) / count)
  );
  const maxSlotH = Math.max(60, bounds.h - pad * 2);

  const fitted = covers.slice(0, count).map((item) => {
    const rect = fitCoverBox(item.image, 0, 0, maxSlotW, maxSlotH);
    return { item, rect };
  });

  const totalW = fitted.reduce((sum, f) => sum + f.rect.w + pad * 2, 0) + gap * (count - 1);
  let curX = bounds.x + Math.round((bounds.w - totalW) / 2);
  const results: DayCoverLayoutResult[] = [];

  for (const { item, rect } of fitted) {
    const drawRect: BoxRect = {
      x: curX + pad,
      y: bounds.y + Math.round((bounds.h - (rect.h + pad * 2)) / 2) + pad,
      w: rect.w,
      h: rect.h,
    };
    const outerRect = drawCoverInRect(c, item.image, drawRect, false, options);
    results.push({ imageRect: drawRect, outerRect, gameName: item.gameName });
    curX += rect.w + pad * 2 + gap;
  }

  return results;
}

/**
 * Renders the day's table photo centered inside `bounds` with horizontal ratio clamped
 * cleanly to [1.45, 2.05] and aspect-preserving 9-arg central crop.
 */
export function drawDayPhotoFrame(
  c: Ink,
  img: HTMLImageElement,
  bounds: BoxRect,
  options: {
    borderRadius?: number;
    borderColor?: string;
    borderWidth?: number;
    padding?: number;
    bgColor?: string;
    shadowColor?: string;
    shadowBlur?: number;
  } = {}
): { imageRect: BoxRect; outerRect: BoxRect } {
  const pad = options.padding ?? 0;
  const availW = Math.max(80, bounds.w - pad * 2);
  const availH = Math.max(60, bounds.h - pad * 2);
  const naturalRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetRatio = Math.min(2.05, Math.max(1.45, naturalRatio));

  let dw = Math.min(availW, Math.round(availH * targetRatio));
  let dh = Math.min(availH, Math.round(dw / targetRatio));
  if (dw > availW) {
    dw = availW;
    dh = Math.min(availH, Math.round(dw / targetRatio));
  }

  const imageRect: BoxRect = {
    x: bounds.x + Math.round((bounds.w - dw) / 2),
    y: bounds.y + Math.round((bounds.h - dh) / 2),
    w: dw,
    h: dh,
  };
  const outerRect = drawCoverInRect(c, img, imageRect, true, options);
  return { imageRect, outerRect };
}

/** Draws circular avatar(s) for 1 MVP or 2 Co-MVPs, or a clean themed emblem for Tie/Co-op days. */
export function drawDayMvpAvatarGroup(
  c: Ink,
  d: DayDigestData,
  cameos: ReadonlyArray<{ honouree: DayDigestHonouree; cameo: Cameo }>,
  cx: number,
  cy: number,
  radius: number,
  theme: {
    ringColor: string;
    ringWidth?: number;
    bgColor: string;
    textColor: string;
    glowColor?: string;
    glowBlur?: number;
    badgeBg: string;
    badgeText: string;
  }
): number {
  if (cameos.length === 1) {
    const { honouree, cameo } = cameos[0];
    drawCircularAvatar(c, cameo, cx, cy, radius, {
      ringColor: theme.ringColor,
      ringWidth: theme.ringWidth ?? 3,
      bgColor: honouree.color || theme.bgColor,
      textColor: theme.textColor,
      glowColor: theme.glowColor,
      glowBlur: theme.glowBlur,
    });
    return radius * 2;
  }

  if (cameos.length === 2) {
    const r = Math.max(18, Math.round(radius * 0.84));
    const offset = Math.round(r * 0.72);
    drawCircularAvatar(c, cameos[0].cameo, cx - offset, cy, r, {
      ringColor: theme.ringColor,
      ringWidth: theme.ringWidth ?? 2.5,
      bgColor: cameos[0].honouree.color || theme.bgColor,
      textColor: theme.textColor,
      glowColor: theme.glowColor,
      glowBlur: theme.glowBlur,
    });
    drawCircularAvatar(c, cameos[1].cameo, cx + offset, cy, r, {
      ringColor: theme.ringColor,
      ringWidth: theme.ringWidth ?? 2.5,
      bgColor: cameos[1].honouree.color || theme.bgColor,
      textColor: theme.textColor,
      glowColor: theme.glowColor,
      glowBlur: theme.glowBlur,
    });
    return (r + offset) * 2;
  }

  const label = d.archetype === 'coop' ? 'CO-OP' : d.mvpBox.label.includes('SHARED') ? 'TIE' : '★';
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
  c.fillStyle = theme.badgeBg;
  c.fill();
  c.strokeStyle = theme.ringColor;
  c.lineWidth = theme.ringWidth ?? 2.5;
  c.stroke();

  const font = edFit(c, label, radius * 1.45, edFont(MONO_FONT, Math.round(radius * 0.56), 700), 10);
  const box = edMeasureBox(c, label, font);
  edDrawLine(c, label, cx, cy - box.height / 2, font, 'center', theme.badgeText);
  c.restore();
  return radius * 2;
}

/** Shared offline typographic plaque renderer when no covers or photos are available. */
export function drawDayOfflinePlaques(
  c: Ink,
  d: DayDigestData,
  bounds: BoxRect,
  theme: {
    cardBg: string;
    borderColor: string;
    tagColor: string;
    titleColor: string;
    radius?: number;
  }
): BoxRect[] {
  const games = d.gameCovers.slice(0, 4);
  const count = Math.max(1, games.length);
  const gap = count >= 4 ? 16 : 22;
  const cardW = Math.min(250, Math.floor((bounds.w - gap * (count - 1)) / count));
  const cardH = Math.min(bounds.h, 196);
  const totalW = cardW * count + gap * (count - 1);
  let curX = bounds.x + Math.round((bounds.w - totalW) / 2);
  const topY = bounds.y + Math.round((bounds.h - cardH) / 2);
  const rects: BoxRect[] = [];

  for (let i = 0; i < count; i += 1) {
    const title = games[i]?.gameName || d.lineup[i]?.gameName || 'Board Game';
    const rect: BoxRect = { x: curX, y: topY, w: cardW, h: cardH };
    fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, theme.radius ?? 10, theme.cardBg, theme.borderColor, 1.6);

    const tag = `GAME ${String(i + 1).padStart(2, '0')}`;
    const tagF = edFont(MONO_FONT, 12, 700, false, 0.1);
    const titleF = edFit(c, title, cardW - 28, edFont(DISPLAY_FONT, count >= 4 ? 20 : 24, 800), 14);
    const titleLines = edWrap(c, title, cardW - 28, titleF, { maxLines: 3 });
    const titleM = edMeasureLines(c, titleLines, titleF, 1.18);
    const blockH = 22 + titleM.height;
    const startY = rect.y + Math.round((rect.h - blockH) / 2);

    edDrawLine(c, tag, rect.x + rect.w / 2, startY, tagF, 'center', theme.tagColor);
    edDrawLines(c, titleLines, rect.x + rect.w / 2, startY + 22, titleF, 'center', theme.titleColor, 1.18);

    rects.push(rect);
    curX += cardW + gap;
  }
  return rects;
}
