import type { DayDigestData, DayDigestHonouree, DayDigestStyle } from './dayDigestCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MAGAZINE_DIGEST_HEADER_H,
  MAGAZINE_SESSION_HEADER_H,
  MASTHEAD_FONT,
  MONO_FONT,
  buildLayoutMetrics,
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawFullBleedCover,
  drawLinearFill,
  drawMagazineMasthead,
  drawRoundedRectPath,
  drawRule,
  drawTrackedText,
  drawVinylAndEqualizer,
  drawVinylDisc,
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
  measureMagazineMasthead,
  measureTrackedText,
  resolveMagazineFocalY,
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
  MAGAZINE_DIGEST_HEADER_H,
  MAGAZINE_SESSION_HEADER_H,
  MASTHEAD_FONT,
  MONO_FONT,
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawFullBleedCover,
  drawLinearFill,
  drawMagazineMasthead,
  drawRoundedRectPath,
  drawRule,
  drawTrackedText,
  drawVinylAndEqualizer,
  drawVinylDisc,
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
  measureMagazineMasthead,
  measureTrackedText,
  resolveMagazineFocalY,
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
  displayedLineupCount?: number;
  displayedOverflowCount?: number;
  artBannerHeight?: number;
  lineupToSoundtrackGap?: number;
}

export interface ResolvedDayVisual {
  kind: DayDigestVisualKind;
  tablePhoto: HTMLImageElement | null;
  loadedCovers: Array<{ gameName: string; image: HTMLImageElement }>;
}

/** Resolves whether the day card draws a photo centerpiece, single-cover showcase, multi-cover mosaic, or offline strip. */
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

/** Builds unified layout & geometry audit metrics for the editorial Day Digest Magazine renderer. */
export function buildDayDigestMetrics(
  style: DayDigestStyle,
  visualLayout: DayDigestVisualKind,
  sections: LayoutSectionBox[],
  boxPaddings: Record<string, { padTop: number; padBottom: number }>,
  coverAudit?: AdaptiveLayoutMetrics['coverAudit'],
  audit?: EditorialGeometricAudit,
  extra?: {
    displayedLineupCount?: number;
    displayedOverflowCount?: number;
    artBannerHeight?: number;
    lineupToSoundtrackGap?: number;
  }
): DayDigestLayoutMetrics {
  const base = buildLayoutMetrics(sections, boxPaddings, coverAudit, audit);
  return {
    ...base,
    style,
    visualLayout,
    maxSectionGap: base.maxGap,
    ...(extra ?? {}),
  };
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
    const r = Math.max(18, Math.round(radius * 0.68));
    const offset = Math.round(r * 0.88);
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

  const font = edFit(c, label, radius * 1.45, edFont(BODY_FONT, Math.round(radius * 0.48), 800), 10);
  const box = edMeasureBox(c, label, font);
  edDrawLine(c, label, cx, cy - box.height / 2, font, 'center', theme.badgeText);
  c.restore();
  return radius * 2;
}
