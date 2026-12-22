import { normalizeDayDigestStyle, type DayDigestData } from './dayDigestCard';
import { formatDuration } from './shareCard';
import { W, H, type Ink } from './shareCardPrint';
import { loadCanvasImageSafe } from './shareCardRenderer';
import {
  VINTAGE_COLORS,
  VINTAGE_CONTENT_W,
  VINTAGE_FOOTER_TOP_Y,
  VINTAGE_PAD_X,
  VINTAGE_RIGHT,
  VINTAGE_SERIF,
  drawNewsprintTonedImage,
  drawRule,
  drawVintageBroadsheetFooter,
  drawVintageBroadsheetMasthead,
  drawVintageDottedLeader,
  drawVintageDottedTableBox,
  drawVintageDropCapParagraph,
  drawVintageMvpAvatarGroup,
  drawVintageNewsprintPaper,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edTruncate,
  edWidth,
  edWrap,
  readyEditorialFonts,
  type BoxRect,
  type EdFont,
  type VintageDottedTableRow,
} from './shareCardEditorial';
import {
  buildDayDigestMetrics,
  buildMvpCameos,
  resolveDayVisualKind,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
} from './dayDigestEditorial';
import { drawDayDigestMagazine } from './dayDigestMagazine';

export type { DayDigestRenderAssets };

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

const clampAspect = (img: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>): number =>
  clamp(img.naturalWidth / Math.max(1, img.naturalHeight), 0.65, 1.55);

interface GalleryTileSpec {
  img: HTMLImageElement;
  x: number;
  y: number;
  w: number;
  h: number;
  focalY: number;
}

/**
 * Pure Canvas 2D Authentic Vintage Letterpress Broadsheet renderer for Play-Day Digest (1080x1350).
 * Uses IM Fell English SC for the masthead and upright/italic Newsreader exclusively for all content.
 */
export function drawDayDigest(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  // 1. Aged letterpress newsprint background (#EFE6D2 + vignette + deterministic grain)
  drawVintageNewsprintPaper(c, W, H);

  // 2. Single-line IM Fell English SC masthead ('The Table Chronicle') + top rule + folio strip
  const leftFolio = d.primaryLocation
    ? `PLAY-DAY DIGEST · ${d.primaryLocation}`
    : 'PLAY-DAY DIGEST';
  const rightFolio = [
    `${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`,
    d.durationFormatted,
    `${d.uniquePlayersCount} PLAYERS`,
  ]
    .filter(Boolean)
    .join(' · ');
  const masthead = drawVintageBroadsheetMasthead(c, {
    leftText: leftFolio,
    centerText: d.dateFormatted,
    rightText: rightFolio,
  });

  // 3. Centered Headline (y = 206, try 1-line 60->54px else 2 centered lines 54->40px)
  const headlineTopY = masthead.headerBottomY + 22; // 206
  const headlineText = d.headline.trim().replace(/!{2,}$/, '!');
  let headF = edFont(VINTAGE_SERIF, 60, 700, false, 0);
  let headRows: string[] = [];
  let fittedSingle = false;
  for (let s = 60; s >= 54; s -= 1) {
    const candidate = edFont(VINTAGE_SERIF, s, 700, false, 0);
    if (edWidth(c, headlineText, candidate) <= 960) {
      headF = candidate;
      headRows = [headlineText];
      fittedSingle = true;
      break;
    }
  }
  if (!fittedSingle) {
    let headSize = 54;
    headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
    headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    while (headRows.length > 2 && headSize > 40) {
      headSize -= 2;
      headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
      headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    }
    if (headRows.length > 2) {
      headRows = edWrap(c, headlineText, 960, headF, { maxLines: 2 });
    }
  }
  const headH = edDrawLines(c, headRows, W / 2, headlineTopY, headF, 'center', VINTAGE_COLORS.ink, 1.08);
  const headlineBottomY = headlineTopY + headH;

  // 4. Horizontal 3-Column Awards Ribbon (108px tall, 100% Newsreader, x = 48..1032)
  const ribbonY = headlineBottomY + 18;
  const ribbonH = 108;
  const ribbonBottom = ribbonY + ribbonH;
  drawRule(c, VINTAGE_PAD_X, ribbonY, VINTAGE_RIGHT, ribbonY, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, VINTAGE_PAD_X, ribbonBottom, VINTAGE_RIGHT, ribbonBottom, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, 376, ribbonY + 12, 376, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);
  drawRule(c, 734, ribbonY + 12, 734, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);

  const ribbonLabelF = edFont(VINTAGE_SERIF, 12.5, 700, false, 0.08);
  const ribbonMidY = ribbonY + Math.round(ribbonH / 2);

  // Cell 1 — MVP OF THE DAY (x = 48..366)
  const mvpCameos = buildMvpCameos(d, assets);
  const vintageMvpEntries = mvpCameos.map((entry) => ({
    color: entry.honouree.color,
    cameo: entry.cameo,
  }));
  const emblemLabel = d.archetype === 'coop' ? 'CO-OP' : d.mvpBox.label.includes('SHARED') ? 'TIE' : '★';
  let mvpTextX = 132;
  if (vintageMvpEntries.length === 1) {
    const r = 37; // 74px diameter
    drawVintageMvpAvatarGroup(c, vintageMvpEntries, VINTAGE_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = VINTAGE_PAD_X + r * 2 + 14;
  } else if (vintageMvpEntries.length === 2) {
    const usedW = drawVintageMvpAvatarGroup(c, vintageMvpEntries, VINTAGE_PAD_X + 48, ribbonMidY, 37, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = VINTAGE_PAD_X + usedW + 12;
  } else {
    const r = 33; // 66px diameter
    drawVintageMvpAvatarGroup(c, [], VINTAGE_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.ink,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: d.archetype === 'coop' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = VINTAGE_PAD_X + r * 2 + 14;
  }
  const mvpTextW = Math.max(92, 366 - mvpTextX);
  const mvpLbl = edTruncate(c, d.mvpBox.label.toUpperCase(), mvpTextW, ribbonLabelF);
  const mvpValF = edFit(c, d.mvpBox.value, mvpTextW, edFont(VINTAGE_SERIF, 25, 700), 18);
  const mvpVal = edTruncate(c, d.mvpBox.value, mvpTextW, mvpValF);
  const mvpSubF = edFont(VINTAGE_SERIF, 16.5, 400, true);
  const mvpSub = d.mvpBox.subtext ? edTruncate(c, d.mvpBox.subtext, mvpTextW, mvpSubF) : '';
  const mvpBlockH =
    edMeasureBox(c, mvpLbl, ribbonLabelF).height +
    4 +
    edMeasureBox(c, mvpVal, mvpValF).height +
    (mvpSub ? 4 + edMeasureBox(c, mvpSub, mvpSubF).height : 0);
  let my = Math.round(ribbonMidY - mvpBlockH / 2);
  my += edDrawLine(c, mvpLbl, mvpTextX, my, ribbonLabelF, 'left', VINTAGE_COLORS.burgundy) + 4;
  my += edDrawLine(c, mvpVal, mvpTextX, my, mvpValF, 'left', VINTAGE_COLORS.ink) + 4;
  if (mvpSub) {
    edDrawLine(c, mvpSub, mvpTextX, my, mvpSubF, 'left', VINTAGE_COLORS.muted);
  }

  // Cell 2 — CLOSEST FINISH / HIGHLIGHT (x = 388..724)
  const hlX = 388;
  const hlW = 336;
  const hlLbl = edTruncate(c, d.highlightBox.label.toUpperCase(), hlW, ribbonLabelF);
  let hlValF = edFont(VINTAGE_SERIF, 22, 700);
  let hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { balanced: true });
  if (hlValRows.length > 2) {
    hlValF = edFont(VINTAGE_SERIF, 18, 700);
    hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { maxLines: 2 });
  }
  const hlValM = edMeasureLines(c, hlValRows, hlValF, 1.15);
  const hlSubF = edFont(VINTAGE_SERIF, 16.5, 400, true);
  const hlSub = d.highlightBox.subtext ? edTruncate(c, d.highlightBox.subtext, hlW, hlSubF) : '';
  const hlBlockH =
    edMeasureBox(c, hlLbl, ribbonLabelF).height +
    4 +
    hlValM.height +
    (hlSub ? 4 + edMeasureBox(c, hlSub, hlSubF).height : 0);
  let hy = Math.round(ribbonMidY - hlBlockH / 2);
  hy += edDrawLine(c, hlLbl, hlX, hy, ribbonLabelF, 'left', VINTAGE_COLORS.burgundy) + 4;
  hy += edDrawLines(c, hlValRows, hlX, hy, hlValF, 'left', VINTAGE_COLORS.ink, 1.15) + 4;
  if (hlSub) {
    edDrawLine(c, hlSub, hlX, hy, hlSubF, 'left', VINTAGE_COLORS.muted);
  }

  // Cell 3 — BY THE NUMBERS (x = 744..1032, centered label + 3 equal columns)
  const numX = 744;
  const numW = VINTAGE_RIGHT - numX; // 288
  const numCx = numX + numW / 2;
  edDrawLine(c, 'BY THE NUMBERS', numCx, ribbonY + 16, ribbonLabelF, 'center', VINTAGE_COLORS.burgundy);
  const stats = [
    { value: String(d.totalGames), label: 'Plays' },
    { value: String(d.uniqueGamesCount), label: 'Titles' },
    { value: d.durationFormatted || '—', label: 'Time' },
  ];
  const statColW = numW / 3;
  const statLabelF = edFont(VINTAGE_SERIF, 15, 400, true);
  stats.forEach((st, idx) => {
    const cx = Math.round(numX + (idx + 0.5) * statColW);
    const maxW = Math.floor(statColW - 8);
    const sValF = edFit(c, st.value, maxW, edFont(VINTAGE_SERIF, 25, 700), 17);
    const sDisp = edTruncate(c, st.value, maxW, sValF);
    const vh = edDrawLine(c, sDisp, cx, ribbonY + 44, sValF, 'center', VINTAGE_COLORS.ink);
    edDrawLine(c, st.label, cx, ribbonY + 44 + vh + 3, statLabelF, 'center', VINTAGE_COLORS.muted);
  });

  // 5. STRICTLY Top-Anchored & Flush-Bottom 2-Column Body (colTopY .. 1226 — ZERO floating dead space!)
  const footerTopY = VINTAGE_FOOTER_TOP_Y; // 1244
  const colTopY = ribbonBottom + 20;
  const colBottomY = 1226;
  const colH = Math.max(300, colBottomY - colTopY);

  const leftX = VINTAGE_PAD_X; // 48
  const leftW = 500; // 48..548
  const leftRight = leftX + leftW; // 548
  const dividerX = 566;
  const rightX = 584;
  const rightW = VINTAGE_RIGHT - rightX; // 448 (584..1032)

  // Continuous central hairline divider spanning colTopY -> 1226
  drawRule(c, dividerX, colTopY, dividerX, colBottomY, VINTAGE_COLORS.divider, 1.2);

  const sourceLineup = d.fullLineup && d.fullLineup.length > 0 ? d.fullLineup : d.lineup;
  const total = sourceLineup.length;

  // --- RIGHT COLUMN (ON THE TABLE, x = 584, w = 448, colTopY .. 1226) ---
  const galLabelH = 24;
  const galTopY = colTopY + galLabelH;
  const maxGalleryH = Math.max(260, colBottomY - galTopY);
  const gap = 12;
  const availPairW = rightW - gap; // 436

  const sectionLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
  edDrawLine(c, 'ON THE TABLE', rightX, colTopY, sectionLabelF, 'left', VINTAGE_COLORS.burgundy);

  const visual = resolveDayVisualKind(d, assets);
  const tiles: GalleryTileSpec[] = [];
  let galleryH = 0;

  if (visual.kind === 'photo' && visual.tablePhoto) {
    const h = Math.min(620, maxGalleryH);
    tiles.push({ img: visual.tablePhoto, x: rightX, y: galTopY, w: rightW, h, focalY: 0.50 });
    galleryH = h;
  } else if (visual.loadedCovers.length >= 4) {
    const four = visual.loadedCovers.slice(0, 4);
    const a0 = clampAspect(four[0].image);
    const a1 = clampAspect(four[1].image);
    const a2 = clampAspect(four[2].image);
    const a3 = clampAspect(four[3].image);
    let h1 = clamp(Math.round(availPairW / (a0 + a1)), 190, 350);
    let h2 = clamp(Math.round(availPairW / (a2 + a3)), 190, 350);
    if (h1 + h2 + gap > maxGalleryH) {
      const target = Math.max(240, maxGalleryH - gap);
      const scale = target / (h1 + h2);
      h1 = Math.round(h1 * scale);
      h2 = target - h1;
    }
    const w0 = Math.round((availPairW * a0) / (a0 + a1));
    const w1 = availPairW - w0;
    const w2 = Math.round((availPairW * a2) / (a2 + a3));
    const w3 = availPairW - w2;
    tiles.push(
      { img: four[0].image, x: rightX, y: galTopY, w: w0, h: h1, focalY: 0.50 },
      { img: four[1].image, x: rightX + w0 + gap, y: galTopY, w: w1, h: h1, focalY: 0.50 },
      { img: four[2].image, x: rightX, y: galTopY + h1 + gap, w: w2, h: h2, focalY: 0.50 },
      { img: four[3].image, x: rightX + w2 + gap, y: galTopY + h1 + gap, w: w3, h: h2, focalY: 0.50 }
    );
    galleryH = h1 + gap + h2;
  } else if (visual.loadedCovers.length === 3) {
    const three = visual.loadedCovers.slice(0, 3);
    let topIdx = 0;
    let bestAspect = -1;
    three.forEach((item, idx) => {
      const asp = clampAspect(item.image);
      if (asp > bestAspect) {
        bestAspect = asp;
        topIdx = idx;
      }
    });
    const topItem = three[topIdx];
    const botItems = three.filter((_, idx) => idx !== topIdx);
    const aTop = clampAspect(topItem.image);
    const a1 = clampAspect(botItems[0].image);
    const a2 = clampAspect(botItems[1].image);

    const row2H = clamp(Math.round(availPairW / (a1 + a2)), 215, 295);
    const w1 = Math.round((availPairW * a1) / (a1 + a2));
    const w2 = availPairW - w1;
    const row1Max = Math.max(220, Math.min(448, maxGalleryH - row2H - gap));
    const row1H = clamp(Math.round(rightW / aTop), Math.min(320, row1Max), row1Max);

    tiles.push(
      { img: topItem.image, x: rightX, y: galTopY, w: rightW, h: row1H, focalY: 0.50 },
      { img: botItems[0].image, x: rightX, y: galTopY + row1H + gap, w: w1, h: row2H, focalY: 0.50 },
      { img: botItems[1].image, x: rightX + w1 + gap, y: galTopY + row1H + gap, w: w2, h: row2H, focalY: 0.50 }
    );
    galleryH = row1H + gap + row2H;
  } else if (visual.loadedCovers.length === 2) {
    const a0 = clampAspect(visual.loadedCovers[0].image);
    const a1 = clampAspect(visual.loadedCovers[1].image);
    if (a0 < 0.85 && a1 < 0.85) {
      const h = clamp(Math.round(availPairW / (a0 + a1)), 260, Math.min(360, maxGalleryH));
      const w0 = Math.round((availPairW * a0) / (a0 + a1));
      const w1 = availPairW - w0;
      tiles.push(
        { img: visual.loadedCovers[0].image, x: rightX, y: galTopY, w: w0, h, focalY: 0.50 },
        { img: visual.loadedCovers[1].image, x: rightX + w0 + gap, y: galTopY, w: w1, h, focalY: 0.50 }
      );
      galleryH = h;
    } else {
      const halfMax = Math.max(200, Math.floor((maxGalleryH - gap) / 2));
      const h0 = clamp(Math.round(rightW / a0), Math.min(240, halfMax), halfMax);
      const h1 = clamp(Math.round(rightW / a1), Math.min(240, halfMax), halfMax);
      tiles.push(
        { img: visual.loadedCovers[0].image, x: rightX, y: galTopY, w: rightW, h: h0, focalY: 0.50 },
        { img: visual.loadedCovers[1].image, x: rightX, y: galTopY + h0 + gap, w: rightW, h: h1, focalY: 0.50 }
      );
      galleryH = h0 + gap + h1;
    }
  } else if (visual.loadedCovers.length === 1) {
    const a0 = clampAspect(visual.loadedCovers[0].image);
    const h = clamp(Math.round(rightW / a0), Math.min(340, maxGalleryH), Math.min(560, maxGalleryH));
    tiles.push({ img: visual.loadedCovers[0].image, x: rightX, y: galTopY, w: rightW, h, focalY: 0.50 });
    galleryH = h;
  } else {
    galleryH = Math.min(440, maxGalleryH);
  }

  const visRect: BoxRect = { x: rightX, y: galTopY, w: rightW, h: galleryH };
  let auditImageRect: BoxRect = visRect;

  if (tiles.length > 0) {
    tiles.forEach((tile) => {
      const rect = drawNewsprintTonedImage(c, tile.img, tile.x, tile.y, tile.w, tile.h, {
        focalY: tile.focalY,
        borderWidth: 1.5,
        borderColor: VINTAGE_COLORS.ink,
      });
      if (tiles.length === 1) auditImageRect = rect;
    });
  } else {
    c.save();
    c.fillStyle = VINTAGE_COLORS.panelBg;
    c.fillRect(visRect.x, visRect.y, visRect.w, visRect.h);
    c.strokeStyle = VINTAGE_COLORS.ink;
    c.lineWidth = 1.5;
    c.strokeRect(visRect.x, visRect.y, visRect.w, visRect.h);
    c.restore();

    const uniqueTitles: string[] = [];
    const seen = new Set<string>();
    for (const item of sourceLineup) {
      const key = item.gameName.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueTitles.push(item.gameName.trim());
      }
      if (uniqueTitles.length >= 8) break;
    }

    const pad = 22;
    let oy = visRect.y + pad;
    const oLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
    oy += edDrawLine(c, 'TITLES PLAYED', visRect.x + pad, oy, oLabelF, 'left', VINTAGE_COLORS.burgundy) + 16;
    const oTitleF = edFont(VINTAGE_SERIF, 20, 600, false);
    const maxItemW = visRect.w - pad * 2;
    const oStep = clamp(Math.floor((visRect.y + visRect.h - pad - oy) / Math.max(1, uniqueTitles.length)), 34, 48);
    uniqueTitles.forEach((title, idx) => {
      const disp = edTruncate(c, title, maxItemW, oTitleF);
      const tBox = edMeasureBox(c, disp, oTitleF);
      const cy = oy + idx * oStep + oStep / 2;
      if (cy + tBox.height / 2 <= visRect.y + visRect.h - pad) {
        edDrawLine(c, disp, visRect.x + pad, Math.round(cy - tBox.height / 2), oTitleF, 'left', VINTAGE_COLORS.ink);
        if (idx < uniqueTitles.length - 1) {
          drawRule(c, visRect.x + pad, oy + (idx + 1) * oStep, visRect.x + visRect.w - pad, oy + (idx + 1) * oStep, VINTAGE_COLORS.panelRule, 0.9);
        }
      }
    });
  }

  // ON THE RECORD box fills space below gallery flush to 1226 whenever >= 95px remains
  const galleryBottomY = galTopY + galleryH;
  const rightRemH = colBottomY - galleryBottomY;
  if (rightRemH >= 95) {
    const recTop = galleryBottomY + 18;
    const recH = colBottomY - recTop;
    const gameCounts = new Map<string, { title: string; count: number }>();
    for (const item of sourceLineup) {
      const key = item.gameName.trim().toLowerCase();
      const prev = gameCounts.get(key);
      if (prev) prev.count += 1;
      else gameCounts.set(key, { title: item.gameName.trim(), count: 1 });
    }
    const mostPlayedEntry = Array.from(gameCounts.values()).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))[0];
    const avgPace = d.totalDurationMinutes > 0 && d.totalGames > 0
      ? `${Math.round(d.totalDurationMinutes / d.totalGames)} min/game`
      : '—';

    if (rightRemH <= 155) {
      // Compact 3-cell horizontal strip (VENUE | AVG PACE | TABLE SIZE)
      c.save();
      c.fillStyle = VINTAGE_COLORS.panelBg;
      c.fillRect(rightX, recTop, rightW, recH);
      c.fillStyle = VINTAGE_COLORS.ink;
      c.fillRect(rightX, recTop, rightW, 2);
      c.restore();
      drawRule(c, rightX, recTop + recH, VINTAGE_RIGHT, recTop + recH, VINTAGE_COLORS.ink, 1.2);

      const recCells = [
        { label: 'VENUE', value: d.primaryLocation || 'Home Table' },
        { label: 'AVG PACE', value: avgPace },
        { label: 'TABLE SIZE', value: `${d.uniquePlayersCount} players` },
      ];
      const cellW = rightW / 3;
      const lblF = edFont(VINTAGE_SERIF, 11.5, 700, false, 0.08);
      recCells.forEach((cell, idx) => {
        const cx0 = rightX + idx * cellW;
        const cellCx = Math.round(cx0 + cellW / 2);
        if (idx > 0) drawRule(c, cx0, recTop + 14, cx0, recTop + recH - 14, VINTAGE_COLORS.panelRule, 1);
        const maxW = Math.floor(cellW - 14);
        const valF = edFit(c, cell.value, maxW, edFont(VINTAGE_SERIF, 19, 700), 13.5);
        const valDisp = edTruncate(c, cell.value, maxW, valF);
        const lbBox = edMeasureBox(c, cell.label, lblF);
        const vbBox = edMeasureBox(c, valDisp, valF);
        const ch = lbBox.height + 5 + vbBox.height;
        const cy = Math.round(recTop + (recH - ch) / 2);
        edDrawLine(c, cell.label, cellCx, cy, lblF, 'center', VINTAGE_COLORS.burgundy);
        edDrawLine(c, valDisp, cellCx, cy + lbBox.height + 5, valF, 'center', VINTAGE_COLORS.ink);
      });
    } else {
      const recRows: VintageDottedTableRow[] = [
        ...(d.primaryLocation ? [{ label: 'Location', value: d.primaryLocation }] : []),
        ...(d.durationFormatted ? [{ label: 'Total Playtime', value: d.durationFormatted }] : []),
        ...(avgPace !== '—' ? [{ label: 'Average Per Game', value: avgPace }] : []),
        { label: 'Unique Players', value: `${d.uniquePlayersCount} players` },
        ...(mostPlayedEntry ? [{ label: 'Most Played', value: mostPlayedEntry.count > 1 ? `${mostPlayedEntry.title} (×${mostPlayedEntry.count})` : mostPlayedEntry.title }] : []),
      ];
      drawVintageDottedTableBox(c, {
        x: rightX,
        y: recTop,
        w: rightW,
        h: recH,
        title: 'ON THE RECORD',
        rightTag: d.dateFormatted,
        rows: recRows,
        bgColor: VINTAGE_COLORS.panelBg,
        topBarWidth: 2,
        bottomRuleWidth: 1.2,
      });
    }
  }

  // --- LEFT COLUMN (x = 48, w = 500, FLUSH colTopY .. 1226) ---
  let ly = colTopY;
  const commText = (d.commentary || '').trim();
  if (commText) {
    const commH = drawVintageDropCapParagraph(c, {
      text: commText,
      x: leftX,
      y: ly,
      w: leftW,
      boxSize: 48,
      capFontSize: 34,
      bodySize: 22.5,
      bodyMinSize: 19,
      bodyWeight: 500,
      leadingRatio: 1.38,
      maxHeight: 130,
    });
    ly += commH + 20;
  }

  const cleanNote = d.customClosingNote?.trim() ?? '';
  const hasNote = Boolean(cleanNote);
  const baseLimit = hasNote ? 7 : 8;
  const displayCount = total === baseLimit + 1 ? total : Math.min(total, baseLimit);
  const overflow = Math.max(0, total - displayCount);
  const isAiry = displayCount <= 5;

  let noteRows: string[] = [];
  const noteF: EdFont = edFont(VINTAGE_SERIF, 16, 400, true);
  let noteBlockH = 0;
  if (hasNote) {
    noteRows = edWrap(c, `“${cleanNote}”`, leftW, noteF, { maxLines: 3 });
    noteBlockH = edMeasureLines(c, noteRows, noteF, 1.30).height;
  }
  const noteReserveH = noteRows.length > 0 ? 18 + noteBlockH : 0;
  const noteTopY = hasNote ? colBottomY - noteReserveH : colBottomY;
  const overflowReserveH = overflow >= 2 ? 26 : 0;

  ly += edDrawLine(c, 'TABLE LINEUP', leftX, ly, sectionLabelF, 'left', VINTAGE_COLORS.burgundy) + 6;
  drawRule(c, leftX, ly, leftRight, ly, VINTAGE_COLORS.ink, 1);
  ly += 4;

  const availForList = Math.max(120, noteTopY - overflowReserveH - ly);

  // Pre-compute WINNERS TALLY + GAME BREAKDOWN metrics for airy days (<= 5 games)
  const tallyGap = 20;
  const tallyPadY = 14;
  const tallyPadX = 16;
  const tallyRowH = 32;
  const tallyHeaderH = 26;
  const bdGap = 18;
  const bdPadX = 16;
  const bdPadY = 14;
  const bdRowStep = 32;
  const bdRowVisualH = 20;

  let tallyEntries: Array<[string, number]> = [];
  let tallyBoxH = 0;
  let bdTag = '';
  let bdRows: VintageDottedTableRow[] = [];
  let highestDayScore: number | null = null;
  let bdNaturalH = 0;

  if (isAiry) {
    const winCounts = new Map<string, number>();
    for (const item of sourceLineup) {
      const wLabel = item.winnerLabel?.trim();
      if (!wLabel) continue;
      if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
      winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
    }
    tallyEntries = Array.from(winCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);
    const tallyRowsCount = Math.max(1, tallyEntries.length);
    tallyBoxH = tallyPadY * 2 + tallyHeaderH + tallyRowsCount * tallyRowH;

    const grouped = new Map<string, { title: string; count: number; bestScore: number | null; bestText: string }>();
    for (const item of sourceLineup) {
      const title = item.gameName.trim();
      const key = title.toLowerCase();
      const numMatch = item.summaryLabel?.match(/-?\d[\d,]*/);
      const parsedScore = numMatch ? Number(numMatch[0].replace(/,/g, '')) : null;
      if (parsedScore !== null && Number.isFinite(parsedScore)) {
        if (highestDayScore === null || parsedScore > highestDayScore) highestDayScore = parsedScore;
      }
      const label = item.summaryLabel?.trim() || item.winnerLabel?.trim() || 'Recorded';
      const prev = grouped.get(key);
      if (!prev) {
        grouped.set(key, { title, count: 1, bestScore: parsedScore, bestText: label });
      } else {
        prev.count += 1;
        if (parsedScore !== null && (prev.bestScore === null || parsedScore > prev.bestScore)) {
          prev.bestScore = parsedScore;
          prev.bestText = label;
        }
      }
    }
    const titles = Array.from(grouped.values()).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

    bdTag = `${titles.length} TITLE${titles.length === 1 ? '' : 'S'}`;
    if (titles.length === 1) {
      bdTag = 'SESSION SUMMARY';
      const only = titles[0];
      bdRows = [
        { label: 'Title', value: only.title },
        { label: 'Total Plays', value: `${only.count} play${only.count === 1 ? '' : 's'}` },
        { label: 'Top Result', value: only.bestText },
        { label: 'Closest Finish', value: d.highlightBox.subtext || d.highlightBox.value },
      ];
    } else {
      bdRows = titles.slice(0, 4).map((t) => ({
        label: t.title,
        value: `${t.count} play${t.count === 1 ? '' : 's'} · ${t.bestText}`,
      }));
    }
    bdNaturalH = 35 + 16 + Math.max(0, bdRows.length - 1) * bdRowStep + bdRowVisualH + 14;
  }

  // Keep rowH clean & compact; smoothly absorb small (<56px) GAME BREAKDOWN surplus into TABLE LINEUP
  let rowH = isAiry
    ? clamp(Math.min(48, Math.floor(availForList / Math.max(1, displayCount))), 42, 52)
    : clamp(Math.floor(availForList / Math.max(1, displayCount)), 38, 48);

  if (isAiry) {
    const baseAfterListY = ly + displayCount * rowH + overflowReserveH;
    if (noteTopY - baseAfterListY >= 135) {
      const baseBdRem = noteTopY - (baseAfterListY + tallyGap + tallyBoxH);
      if (baseBdRem >= 115) {
        const bdAvailH = baseBdRem - bdGap;
        const bdExtraH = bdAvailH - bdNaturalH;
        if (bdExtraH > 0 && bdExtraH < 56) {
          const boost = Math.min(Math.max(0, 58 - rowH), Math.floor(bdExtraH / Math.max(1, displayCount)));
          rowH += boost;
        }
      }
    }
  }
  const listH = displayCount * rowH;

  // 100% UPRIGHT Newsreader for index, game title, and result score!
  const idxF = edFont(VINTAGE_SERIF, isAiry ? 17.5 : 15.5, 600, false);
  const titleF = edFont(VINTAGE_SERIF, isAiry ? 20 : rowH <= 40 ? 17 : 18.5, 600, false);
  const resultF = edFont(VINTAGE_SERIF, isAiry ? 18.5 : 16.5, 600, false);

  sourceLineup.slice(0, displayCount).forEach((item, idx) => {
    const rowTop = ly + idx * rowH;
    const rowCy = rowTop + rowH / 2;

    const idxStr = String(idx + 1).padStart(2, '0');
    const idxBox = edMeasureBox(c, idxStr, idxF);
    edDrawLine(c, idxStr, leftX, Math.round(rowCy - idxBox.height / 2), idxF, 'left', VINTAGE_COLORS.muted);

    const rawResult = [item.winnerLabel, item.summaryLabel].filter(Boolean).join(' · ');
    const resultDisp = edTruncate(c, rawResult, isAiry ? 216 : 206, resultF);
    const resultW = Math.ceil(edWidth(c, resultDisp, resultF));
    const resBox = edMeasureBox(c, resultDisp, resultF);
    const resColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? VINTAGE_COLORS.coopGreen
        : VINTAGE_COLORS.burgundy
      : VINTAGE_COLORS.ink;
    edDrawLine(c, resultDisp, leftRight, Math.round(rowCy - resBox.height / 2), resultF, 'right', resColor);

    const nameX = leftX + 32;
    const maxNameW = Math.max(92, leftRight - resultW - 14 - nameX);
    const nameDisp = edTruncate(c, item.gameName, maxNameW, titleF);
    const nameBox = edMeasureBox(c, nameDisp, titleF);
    edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nameBox.height / 2), titleF, 'left', VINTAGE_COLORS.ink);

    if (idx < displayCount - 1) {
      drawRule(c, leftX, rowTop + rowH, leftRight, rowTop + rowH, VINTAGE_COLORS.rowRuleSoft, 0.9);
    }
  });

  let afterListY = ly + listH;
  if (overflow >= 2) {
    const overF = edFont(VINTAGE_SERIF, 15.5, 500, true);
    afterListY += 6;
    edDrawLine(c, `+${overflow} more games logged`, leftX, afterListY, overF, 'left', VINTAGE_COLORS.burgundy);
    afterListY += 20;
  }

  // Sparse-day enrichment (<= 5 games): WINNERS TALLY + top-anchored GAME BREAKDOWN flush down to noteTopY (1226)
  if (isAiry && noteTopY - afterListY >= 135) {
    const tallyTopY = afterListY + tallyGap;

    c.save();
    c.fillStyle = VINTAGE_COLORS.panelBg;
    c.fillRect(leftX, tallyTopY, leftW, tallyBoxH);
    c.fillStyle = VINTAGE_COLORS.ink;
    c.fillRect(leftX, tallyTopY, leftW, 2.5);
    c.restore();
    drawRule(c, leftX, tallyTopY + tallyBoxH, leftRight, tallyTopY + tallyBoxH, VINTAGE_COLORS.ink, 1.2);

    const innerLeft = leftX + tallyPadX;
    const innerRight = leftRight - tallyPadX;
    const innerW = innerRight - innerLeft;
    const hY = tallyTopY + tallyPadY;
    const tLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
    edDrawLine(c, 'WINNERS TALLY', innerLeft, hY, tLabelF, 'left', VINTAGE_COLORS.burgundy);
    const tTagF = edFont(VINTAGE_SERIF, 12.5, 600, false, 0.05);
    edDrawLine(c, `${d.totalGames} GAMES LOGGED`, innerRight, hY, tTagF, 'right', VINTAGE_COLORS.muted);
    drawRule(c, innerLeft, hY + 21, innerRight, hY + 21, VINTAGE_COLORS.panelRule, 0.8);

    const tListStart = tallyTopY + tallyPadY + tallyHeaderH;
    if (tallyEntries.length === 0) {
      const emptyF = edFont(VINTAGE_SERIF, 17, 500, true);
      edDrawLine(c, `Co-op Session · ${d.totalGames} Play${d.totalGames === 1 ? '' : 's'}`, innerLeft, tListStart + 5, emptyF, 'left', VINTAGE_COLORS.muted);
    } else {
      const tNameF = edFont(VINTAGE_SERIF, 19, 600, false);
      const tStatF = edFont(VINTAGE_SERIF, 17.5, 600, false);
      tallyEntries.forEach(([winner, wins], idx) => {
        const rowCy = tListStart + idx * tallyRowH + Math.round(tallyRowH / 2);
        const pct = Math.round((wins / Math.max(1, sourceLineup.length)) * 100);
        const statStr = `${wins} win${wins === 1 ? '' : 's'} · ${pct}%`;
        const statW = Math.ceil(edWidth(c, statStr, tStatF));
        const maxNameW = Math.max(80, innerW - statW - 18);
        const nameDisp = edTruncate(c, winner, maxNameW, tNameF);
        const nameW = Math.ceil(edWidth(c, nameDisp, tNameF));

        const nBox = edMeasureBox(c, nameDisp, tNameF);
        const sBox = edMeasureBox(c, statStr, tStatF);
        edDrawLine(c, nameDisp, innerLeft, Math.round(rowCy - nBox.height / 2), tNameF, 'left', VINTAGE_COLORS.ink);
        edDrawLine(c, statStr, innerRight, Math.round(rowCy - sBox.height / 2), tStatF, 'right', idx === 0 ? VINTAGE_COLORS.burgundy : VINTAGE_COLORS.ink);
        drawVintageDottedLeader(c, innerLeft + nameW + 10, innerRight - statW - 10, rowCy + Math.round(nBox.height * 0.16), VINTAGE_COLORS.ruleLight);
      });
    }
    afterListY = tallyTopY + tallyBoxH;

    // Box 2 — GAME BREAKDOWN (or SESSION SUMMARY when only 1 title played), top-anchored flush to noteTopY (1226)
    const breakdownRem = noteTopY - afterListY;
    if (breakdownRem >= 115) {
      const bdTop = afterListY + bdGap;
      const bdH = noteTopY - bdTop;
      const bdInnerLeft = leftX + bdPadX;
      const bdInnerRight = leftRight - bdPadX;
      const bdInnerW = Math.max(60, bdInnerRight - bdInnerLeft);

      c.save();
      c.fillStyle = VINTAGE_COLORS.ledgerBg;
      c.fillRect(leftX, bdTop, leftW, bdH);
      c.fillStyle = VINTAGE_COLORS.ink;
      c.fillRect(leftX, bdTop, leftW, 2);
      c.restore();
      drawRule(c, leftX, bdTop + bdH, leftRight, bdTop + bdH, VINTAGE_COLORS.ink, 1.2);

      const bdHeaderY = bdTop + bdPadY;
      const bdHeaderF = edFont(VINTAGE_SERIF, 12.5, 700, false, 0.08);
      const bdTagF = edFont(VINTAGE_SERIF, 12, 600, false, 0.05);
      edDrawLine(c, 'GAME BREAKDOWN', bdInnerLeft, bdHeaderY, bdHeaderF, 'left', VINTAGE_COLORS.burgundy);
      edDrawLine(c, bdTag, bdInnerRight, bdHeaderY, bdTagF, 'right', VINTAGE_COLORS.muted);
      const bdDividerY = bdHeaderY + 21;
      drawRule(c, bdInnerLeft, bdDividerY, bdInnerRight, bdDividerY, VINTAGE_COLORS.panelRule, 0.9);

      const bdRowsStartY = bdDividerY + (bdH < 130 ? 12 : 16);
      const bdRowsAvailH = Math.max(bdRowVisualH, bdTop + bdH - 10 - bdRowsStartY);
      const visibleBdRows = bdRows.filter((r) => r.label.trim() && r.value.trim());
      const maxBdRows = Math.max(1, Math.min(visibleBdRows.length, Math.floor((bdRowsAvailH - bdRowVisualH) / 26) + 1));
      const shownBdRows = visibleBdRows.slice(0, maxBdRows);
      const bdStep = shownBdRows.length > 1
        ? clamp(Math.floor((bdRowsAvailH - bdRowVisualH) / (shownBdRows.length - 1)), 26, bdRowStep)
        : bdRowStep;

      const bdLabelF = edFont(VINTAGE_SERIF, 17.5, 500, false);
      const bdValueF = edFont(VINTAGE_SERIF, 17.5, 700, false);
      shownBdRows.forEach((row, idx) => {
        const rowTop = bdRowsStartY + idx * bdStep;
        const valDisp = edTruncate(c, row.value, Math.floor(bdInnerW * 0.56), bdValueF);
        const valW = Math.ceil(edWidth(c, valDisp, bdValueF));
        const maxLblW = Math.max(48, bdInnerW - valW - 14);
        const lblDisp = edTruncate(c, row.label, maxLblW, bdLabelF);
        const lblW = Math.ceil(edWidth(c, lblDisp, bdLabelF));
        const lBox = edMeasureBox(c, lblDisp, bdLabelF);

        edDrawLine(c, lblDisp, bdInnerLeft, rowTop, bdLabelF, 'left', VINTAGE_COLORS.muted);
        edDrawLine(c, valDisp, bdInnerRight, rowTop, bdValueF, 'right', row.valueColor ?? VINTAGE_COLORS.ink);
        drawVintageDottedLeader(
          c,
          bdInnerLeft + lblW + 8,
          bdInnerRight - valW - 8,
          rowTop + Math.round(lBox.height * 0.66),
          VINTAGE_COLORS.ruleLight
        );
      });

      const lastRowBottom = shownBdRows.length > 0
        ? bdRowsStartY + (shownBdRows.length - 1) * bdStep + bdRowVisualH
        : bdRowsStartY;
      const remainingAfterRows = bdTop + bdH - lastRowBottom;

      if (remainingAfterRows >= 56) {
        const stripRuleY = lastRowBottom + 12;
        drawRule(c, bdInnerLeft, stripRuleY, bdInnerRight, stripRuleY, '#C2B49A', 0.9);
        const stripTop = stripRuleY + 2;
        const stripBottom = bdTop + bdH - 6;
        const stripH = Math.max(36, stripBottom - stripTop);

        const avgMins = d.totalDurationMinutes > 0 && d.totalGames > 0
          ? Math.round(d.totalDurationMinutes / d.totalGames)
          : 0;
        const cell1 = { label: 'AVG PACE', value: avgMins > 0 ? formatDuration(avgMins) : '—' };
        const cell2 = highestDayScore !== null
          ? { label: 'TOP SCORE', value: `${new Intl.NumberFormat('en-US').format(highestDayScore)} pts` }
          : { label: 'PLAYERS', value: `${d.uniquePlayersCount} seated` };
        const cell3 = tallyEntries.length > 0 && sourceLineup.length > 0
          ? { label: 'MVP WIN RATE', value: `${Math.round((tallyEntries[0][1] / sourceLineup.length) * 100)}%` }
          : { label: 'TITLES', value: `${d.uniqueGamesCount} title${d.uniqueGamesCount === 1 ? '' : 's'}` };
        const summaryCells = [cell1, cell2, cell3];

        const cellW = bdInnerW / 3;
        const sLblF = edFont(VINTAGE_SERIF, 11, 700, false, 0.08);
        summaryCells.forEach((cell, idx) => {
          const cx0 = bdInnerLeft + idx * cellW;
          const cellCx = Math.round(cx0 + cellW / 2);
          if (idx > 0) {
            drawRule(c, cx0, stripRuleY + 10, cx0, bdTop + bdH - 12, '#C2B49A', 0.9);
          }
          const maxW = Math.floor(cellW - 12);
          const sValF = edFit(c, cell.value, maxW, edFont(VINTAGE_SERIF, 18, 700), 13.5);
          const sValDisp = edTruncate(c, cell.value, maxW, sValF);
          const lbBox = edMeasureBox(c, cell.label, sLblF);
          const vbBox = edMeasureBox(c, sValDisp, sValF);
          const ch = lbBox.height + 4 + vbBox.height;
          const cy = Math.round(stripTop + (stripH - ch) / 2);
          edDrawLine(c, cell.label, cellCx, cy, sLblF, 'center', VINTAGE_COLORS.burgundy);
          edDrawLine(c, sValDisp, cellCx, cy + lbBox.height + 4, sValF, 'center', VINTAGE_COLORS.ink);
        });
      }
    }
  }

  if (noteRows.length > 0) {
    const noteY = Math.min(colBottomY - noteBlockH, Math.max(afterListY + 18, noteTopY + 10));
    if (noteY + noteBlockH <= colBottomY + 1) {
      drawRule(c, leftX, noteY - 8, leftX + 76, noteY - 8, VINTAGE_COLORS.divider, 1.2);
      edDrawLines(c, noteRows, leftX, noteY, noteF, 'left', VINTAGE_COLORS.muted, 1.30);
    }
  }

  // 6. Shared Vintage Soundtrack Footer (anchored at y = 1244)
  const footer = drawVintageBroadsheetFooter(c, {
    showMusic: Boolean(d.showMusic && d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `Play-Day Digest · ${d.issueCode}`,
    footerTopY,
  });

  return buildDayDigestMetrics(
    'newspaper',
    visual.kind,
    [
      { name: 'masthead', top: 32, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 32 },
      { name: 'headline', top: headlineTopY, bottom: headlineBottomY, height: headlineBottomY - headlineTopY },
      { name: 'ribbon', top: ribbonY, bottom: ribbonBottom, height: ribbonH },
      { name: 'body', top: colTopY, bottom: colBottomY, height: colH },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: auditImageRect, frameRect: visRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
    },
    {
      displayedLineupCount: displayCount,
      displayedOverflowCount: overflow,
    }
  );
}

/**
 * Dispatches drawing by `d.style` (`newspaper` or `magazine`; legacy values normalize to `newspaper`)
 * and returns adaptive geometric metrics for both styles.
 */
export function drawDayDigestByStyle(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  if (normalizeDayDigestStyle(d.style) === 'magazine') return drawDayDigestMagazine(c, d, assets);
  return drawDayDigest(c, d, assets);
}

/**
 * Renders the 1080x1350 Play-Day Digest PNG Blob completely offline-safe.
 * Any missing or failed remote cover/photo falls back cleanly without breaking layout.
 */
export async function renderDayDigestCard(d: DayDigestData): Promise<Blob> {
  const selectedPhotoUrl =
    d.visualMode === 'photo' && d.dayPhotos.length > 0
      ? d.dayPhotos[d.selectedPhotoIndex]
      : undefined;

  const coversToLoad = d.gameCovers.slice(0, 4);
  const honoureesToLoad = d.mvpHonourees.slice(0, 2);

  const [, tablePhoto, loadedCovers, loadedAvatars] = await Promise.all([
    readyEditorialFonts(),
    selectedPhotoUrl ? loadCanvasImageSafe(selectedPhotoUrl, 4000).catch(() => null) : Promise.resolve(null),
    Promise.all(
      coversToLoad.map(async (item) => ({
        gameName: item.gameName,
        image: item.coverUrl ? await loadCanvasImageSafe(item.coverUrl, 3500).catch(() => null) : null,
      }))
    ),
    Promise.all(
      honoureesToLoad.map(async (h) => ({
        key: h.id || h.name,
        name: h.name,
        image: h.avatarUrl
          ? await loadCanvasImageSafe(h.avatarUrl, 3500, { directOnly: true }).catch(() => null)
          : null,
      }))
    ),
  ]);

  const mvpAvatars = new Map<string, HTMLImageElement | null>();
  for (const item of loadedAvatars) {
    mvpAvatars.set(item.key, item.image);
    if (item.name && item.name !== item.key) mvpAvatars.set(item.name, item.image);
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawDayDigestByStyle(ctx, d, {
    tablePhoto,
    covers: loadedCovers,
    mvpAvatars,
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))),
      'image/png'
    )
  );
}
