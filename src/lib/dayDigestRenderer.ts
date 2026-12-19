import { normalizeDayDigestStyle, type DayDigestData } from './dayDigestCard';
import { W, H, type Ink } from './shareCardPrint';
import { loadCanvasImageSafe } from './shareCardRenderer';
import {
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  VINTAGE_COLORS,
  VINTAGE_FOOTER_TOP_Y,
  VINTAGE_SERIF,
  drawNewsprintTonedImage,
  drawRule,
  drawVintageBroadsheetFooter,
  drawVintageBroadsheetMasthead,
  drawVintageDottedLeader,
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

  // 3. Centered Headline (y = 208, try 1-line 60->54px else 2 centered lines 54->40px)
  const headlineTopY = masthead.headerBottomY + 24; // 208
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

  // 4. Horizontal 3-Column Awards Ribbon (108px tall, 100% Newsreader)
  const ribbonY = headlineBottomY + 18;
  const ribbonH = 108;
  const ribbonBottom = ribbonY + ribbonH;
  drawRule(c, BROADSHEET_PAD_X, ribbonY, BROADSHEET_RIGHT, ribbonY, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, BROADSHEET_PAD_X, ribbonBottom, BROADSHEET_RIGHT, ribbonBottom, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, 378, ribbonY + 12, 378, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);
  drawRule(c, 732, ribbonY + 12, 732, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);

  const ribbonLabelF = edFont(VINTAGE_SERIF, 12.5, 700, false, 0.08);
  const ribbonMidY = ribbonY + Math.round(ribbonH / 2);

  // Cell 1 — MVP OF THE DAY (x = 52, w = 316)
  const mvpCameos = buildMvpCameos(d, assets);
  const vintageMvpEntries = mvpCameos.map((entry) => ({
    color: entry.honouree.color,
    cameo: entry.cameo,
  }));
  const emblemLabel = d.archetype === 'coop' ? 'CO-OP' : d.mvpBox.label.includes('SHARED') ? 'TIE' : '★';
  let mvpTextX = 134;
  if (vintageMvpEntries.length === 1) {
    const r = 37; // 74px diameter
    drawVintageMvpAvatarGroup(c, vintageMvpEntries, BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  } else if (vintageMvpEntries.length === 2) {
    const usedW = drawVintageMvpAvatarGroup(c, vintageMvpEntries, BROADSHEET_PAD_X + 48, ribbonMidY, 37, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + usedW + 12;
  } else {
    const r = 33; // 66px diameter
    drawVintageMvpAvatarGroup(c, [], BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.ink,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: d.archetype === 'coop' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  }
  const mvpTextW = Math.max(92, 368 - mvpTextX);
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

  // Cell 2 — CLOSEST FINISH / HIGHLIGHT (x = 388, w = 334)
  const hlX = 388;
  const hlW = 334;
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

  // Cell 3 — BY THE NUMBERS (x = 742, w = 286, centered label + 3 equal columns)
  const numX = 742;
  const numW = 286;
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

  // 5. Continuous 2-Column Body (Pass 1 measures Gallery + Left Column to balance vertical margins & divider)
  const footerTopY = VINTAGE_FOOTER_TOP_Y; // 1244
  const bodyTopY = ribbonBottom + 20;
  const bodyBottomY = 1222;
  const availBodyH = Math.max(300, bodyBottomY - bodyTopY);
  const leftX = BROADSHEET_PAD_X;
  const leftW = 514;
  const leftRight = leftX + leftW; // 566
  const dividerX = 584;
  const rightX = 602;
  const rightW = BROADSHEET_RIGHT - rightX; // 426
  const galLabelH = 26;
  const maxGalleryH = Math.max(260, availBodyH - galLabelH);
  const gap = 10;
  const availPairW = rightW - gap; // 416

  // --- Pass 1A: Compute Right Gallery Layout using Justified Row Packing (0% title crop!) ---
  const visual = resolveDayVisualKind(d, assets);
  const relativeTiles: GalleryTileSpec[] = [];
  let galleryH = 0;

  if (visual.kind === 'photo' && visual.tablePhoto) {
    const h = Math.min(580, maxGalleryH);
    relativeTiles.push({ img: visual.tablePhoto, x: rightX, y: 0, w: rightW, h, focalY: 0.50 });
    galleryH = h;
  } else if (visual.loadedCovers.length >= 4) {
    const four = visual.loadedCovers.slice(0, 4);
    const a0 = clampAspect(four[0].image);
    const a1 = clampAspect(four[1].image);
    const a2 = clampAspect(four[2].image);
    const a3 = clampAspect(four[3].image);
    let h1 = clamp(Math.round(availPairW / (a0 + a1)), 180, 340);
    let h2 = clamp(Math.round(availPairW / (a2 + a3)), 180, 340);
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
    relativeTiles.push(
      { img: four[0].image, x: rightX, y: 0, w: w0, h: h1, focalY: 0.50 },
      { img: four[1].image, x: rightX + w0 + gap, y: 0, w: w1, h: h1, focalY: 0.50 },
      { img: four[2].image, x: rightX, y: h1 + gap, w: w2, h: h2, focalY: 0.50 },
      { img: four[3].image, x: rightX + w2 + gap, y: h1 + gap, w: w3, h: h2, focalY: 0.50 }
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

    const row2H = clamp(Math.round(availPairW / (a1 + a2)), 200, 270);
    const w1 = Math.round((availPairW * a1) / (a1 + a2));
    const w2 = availPairW - w1;
    const row1Max = Math.max(200, Math.min(395, maxGalleryH - row2H - gap));
    const row1H = clamp(Math.round(rightW / aTop), Math.min(280, row1Max), row1Max);

    relativeTiles.push(
      { img: topItem.image, x: rightX, y: 0, w: rightW, h: row1H, focalY: 0.50 },
      { img: botItems[0].image, x: rightX, y: row1H + gap, w: w1, h: row2H, focalY: 0.50 },
      { img: botItems[1].image, x: rightX + w1 + gap, y: row1H + gap, w: w2, h: row2H, focalY: 0.50 }
    );
    galleryH = row1H + gap + row2H;
  } else if (visual.loadedCovers.length === 2) {
    const a0 = clampAspect(visual.loadedCovers[0].image);
    const a1 = clampAspect(visual.loadedCovers[1].image);
    if (a0 < 0.85 && a1 < 0.85) {
      const h = clamp(Math.round(availPairW / (a0 + a1)), 250, Math.min(360, maxGalleryH));
      const w0 = Math.round((availPairW * a0) / (a0 + a1));
      const w1 = availPairW - w0;
      relativeTiles.push(
        { img: visual.loadedCovers[0].image, x: rightX, y: 0, w: w0, h, focalY: 0.50 },
        { img: visual.loadedCovers[1].image, x: rightX + w0 + gap, y: 0, w: w1, h, focalY: 0.50 }
      );
      galleryH = h;
    } else {
      const halfMax = Math.max(180, Math.floor((maxGalleryH - gap) / 2));
      const h0 = clamp(Math.round(rightW / a0), Math.min(220, halfMax), halfMax);
      const h1 = clamp(Math.round(rightW / a1), Math.min(220, halfMax), halfMax);
      relativeTiles.push(
        { img: visual.loadedCovers[0].image, x: rightX, y: 0, w: rightW, h: h0, focalY: 0.50 },
        { img: visual.loadedCovers[1].image, x: rightX, y: h0 + gap, w: rightW, h: h1, focalY: 0.50 }
      );
      galleryH = h0 + gap + h1;
    }
  } else if (visual.loadedCovers.length === 1) {
    const a0 = clampAspect(visual.loadedCovers[0].image);
    const h = clamp(Math.round(rightW / a0), Math.min(340, maxGalleryH), maxGalleryH);
    relativeTiles.push({ img: visual.loadedCovers[0].image, x: rightX, y: 0, w: rightW, h, focalY: 0.50 });
    galleryH = h;
  } else {
    galleryH = Math.min(480, maxGalleryH);
  }
  const rightColH = galLabelH + galleryH;

  // --- Pass 1B: Measure Left Column (100% upright Newsreader for Commentary, Lineup, Tally) ---
  const sourceLineup = d.fullLineup && d.fullLineup.length > 0 ? d.fullLineup : d.lineup;
  const total = sourceLineup.length;
  const cleanNote = d.customClosingNote?.trim() ?? '';
  const hasNote = Boolean(cleanNote);
  const baseLimit = hasNote ? 7 : 8;
  const displayCount = total === baseLimit + 1 ? total : Math.min(total, baseLimit);
  const overflow = Math.max(0, total - displayCount);
  const isAiry = displayCount <= 5;

  const commText = (d.commentary || '').trim();
  let commF = edFont(VINTAGE_SERIF, 22.5, 500, false);
  let commRows: string[] = [];
  let commBlockH = 0;
  if (commText) {
    commRows = edWrap(c, commText, leftW, commF, { balanced: true });
    if (commRows.length > 3) {
      commF = edFont(VINTAGE_SERIF, 20.5, 500, false);
      commRows = edWrap(c, commText, leftW, commF, { maxLines: 3 });
    }
    commBlockH = edMeasureLines(c, commRows, commF, 1.38).height + 18;
  }

  const sectionLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
  const sectionLabelH = edMeasureBox(c, 'TABLE LINEUP', sectionLabelF).height + 10;

  let noteRows: string[] = [];
  const noteF: EdFont = edFont(VINTAGE_SERIF, 16, 400, true);
  let noteBlockH = 0;
  if (hasNote) {
    noteRows = edWrap(c, `“${cleanNote}”`, leftW, noteF, { maxLines: 3 });
    noteBlockH = edMeasureLines(c, noteRows, noteF, 1.30).height;
  }
  const noteReserveH = noteRows.length > 0 ? 18 + noteBlockH : 0;
  const overflowReserveH = overflow >= 2 ? 26 : 0;

  // Lock row height neatly in [38, 52] — never stretch to 70–80px!
  const availForList = Math.max(120, availBodyH - commBlockH - sectionLabelH - overflowReserveH - noteReserveH);
  const rowH = isAiry
    ? 50
    : clamp(Math.floor(availForList / Math.max(1, displayCount)), 38, 52);
  const listH = displayCount * rowH;

  // WINNERS TALLY candidate entries (shown at fixed 26px gap below lineup when <= 5 games & space >= 140px)
  const tallyEntries = (() => {
    const winCounts = new Map<string, number>();
    for (const item of sourceLineup) {
      const wLabel = item.winnerLabel?.trim();
      if (!wLabel) continue;
      if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
      winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
    }
    return Array.from(winCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);
  })();

  const usedBeforeTally = commBlockH + sectionLabelH + listH + overflowReserveH;
  const showTally = isAiry && availBodyH - usedBeforeTally - noteReserveH >= 140;
  const tallyGap = 26;
  const tallyPadY = 16;
  const tallyPadX = 18;
  const tallyRowH = 34;
  const tallyHeaderH = 28;
  const tallyRowsCount = Math.max(1, tallyEntries.length);
  const tallyBoxH = showTally ? tallyPadY * 2 + tallyHeaderH + tallyRowsCount * tallyRowH : 0;
  const tallyTotalReserve = showTally ? tallyGap + tallyBoxH : 0;

  const leftColH = usedBeforeTally + tallyTotalReserve + noteReserveH;
  const spreadH = Math.max(leftColH, rightColH);
  const spreadTopY =
    spreadH < availBodyH - 24
      ? bodyTopY + Math.round((availBodyH - spreadH) / 2)
      : bodyTopY;
  const spreadBottomY = Math.min(bodyBottomY, spreadTopY + spreadH);

  // Draw central vertical hairline divider spanning the natural spread height
  drawRule(c, dividerX, spreadTopY, dividerX, spreadBottomY, VINTAGE_COLORS.divider, 1.2);

  // --- Draw Left Column ---
  let ly = spreadTopY;
  if (commRows.length > 0) {
    const commH = edDrawLines(c, commRows, leftX, ly, commF, 'left', VINTAGE_COLORS.ink, 1.38);
    ly += commH + 18;
  }

  ly += edDrawLine(c, 'TABLE LINEUP', leftX, ly, sectionLabelF, 'left', VINTAGE_COLORS.burgundy) + 6;
  drawRule(c, leftX, ly, leftRight, ly, VINTAGE_COLORS.ink, 1);
  ly += 4;

  // 100% UPRIGHT Newsreader for index, game title, and result score!
  const idxF = edFont(VINTAGE_SERIF, isAiry ? 17.5 : 15.5, 600, false);
  const titleF = edFont(VINTAGE_SERIF, isAiry ? 20 : rowH <= 40 ? 17 : 18.5, 600, false);
  const resultF = edFont(VINTAGE_SERIF, isAiry ? 19 : 16.5, 600, false);

  sourceLineup.slice(0, displayCount).forEach((item, idx) => {
    const rowTop = ly + idx * rowH;
    const rowCy = rowTop + rowH / 2;

    const idxStr = String(idx + 1).padStart(2, '0');
    const idxBox = edMeasureBox(c, idxStr, idxF);
    edDrawLine(c, idxStr, leftX, Math.round(rowCy - idxBox.height / 2), idxF, 'left', VINTAGE_COLORS.muted);

    const rawResult = [item.winnerLabel, item.summaryLabel].filter(Boolean).join(' · ');
    const resultDisp = edTruncate(c, rawResult, isAiry ? 222 : 210, resultF);
    const resultW = Math.ceil(edWidth(c, resultDisp, resultF));
    const resBox = edMeasureBox(c, resultDisp, resultF);
    const resColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? VINTAGE_COLORS.coopGreen
        : VINTAGE_COLORS.burgundy
      : VINTAGE_COLORS.ink;
    edDrawLine(c, resultDisp, leftRight, Math.round(rowCy - resBox.height / 2), resultF, 'right', resColor);

    const nameX = leftX + 34;
    const maxNameW = Math.max(96, leftRight - resultW - 14 - nameX);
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

  // WINNERS TALLY honor box placed at fixed 26px gap directly below last lineup row (NO 100px hole!)
  if (showTally) {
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
    drawRule(c, innerLeft, hY + 22, innerRight, hY + 22, VINTAGE_COLORS.panelRule, 0.8);

    const tListStart = tallyTopY + tallyPadY + tallyHeaderH;
    if (tallyEntries.length === 0) {
      const emptyF = edFont(VINTAGE_SERIF, 17, 500, true);
      edDrawLine(
        c,
        `Co-op Session · ${d.totalGames} Play${d.totalGames === 1 ? '' : 's'}`,
        innerLeft,
        tListStart + 6,
        emptyF,
        'left',
        VINTAGE_COLORS.muted
      );
    } else {
      const tNameF = edFont(VINTAGE_SERIF, 19.5, 600, false);
      const tStatF = edFont(VINTAGE_SERIF, 18, 600, false);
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
        edDrawLine(
          c,
          statStr,
          innerRight,
          Math.round(rowCy - sBox.height / 2),
          tStatF,
          'right',
          idx === 0 ? VINTAGE_COLORS.burgundy : VINTAGE_COLORS.ink
        );
        drawVintageDottedLeader(
          c,
          innerLeft + nameW + 10,
          innerRight - statW - 10,
          rowCy + Math.round(nBox.height * 0.16),
          VINTAGE_COLORS.ruleLight
        );
      });
    }
    afterListY = tallyTopY + tallyBoxH;
  }

  if (noteRows.length > 0) {
    const noteY = Math.min(bodyBottomY - noteBlockH, afterListY + 18);
    if (noteY + noteBlockH <= bodyBottomY + 1) {
      drawRule(c, leftX, noteY - 9, leftX + 76, noteY - 9, VINTAGE_COLORS.divider, 1.2);
      edDrawLines(c, noteRows, leftX, noteY, noteF, 'left', VINTAGE_COLORS.muted, 1.30);
    }
  }

  // --- Draw Right Column (ON THE TABLE with Justified Row Packing + Newsprint Toned Images) ---
  edDrawLine(c, 'ON THE TABLE', rightX, spreadTopY, sectionLabelF, 'left', VINTAGE_COLORS.burgundy);
  const galTopY = spreadTopY + galLabelH;
  const visRect: BoxRect = { x: rightX, y: galTopY, w: rightW, h: galleryH };
  let auditImageRect: BoxRect = visRect;

  if (relativeTiles.length > 0) {
    relativeTiles.forEach((tile) => {
      const rect = drawNewsprintTonedImage(c, tile.img, tile.x, galTopY + tile.y, tile.w, tile.h, {
        focalY: tile.focalY,
        borderWidth: 1.5,
        borderColor: VINTAGE_COLORS.ink,
      });
      if (relativeTiles.length === 1) auditImageRect = rect;
    });
  } else {
    // Offline fallback plaque (clean single 1.5px border, upright Newsreader)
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

    const pad = 26;
    let oy = visRect.y + pad;
    const oLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
    oy += edDrawLine(c, 'TITLES PLAYED', visRect.x + pad, oy, oLabelF, 'left', VINTAGE_COLORS.burgundy) + 18;
    const oTitleF = edFont(VINTAGE_SERIF, 20.5, 600, false);
    const maxItemW = visRect.w - pad * 2;
    const oStep = clamp(Math.floor((visRect.y + visRect.h - pad - oy) / Math.max(1, uniqueTitles.length)), 36, 52);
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

  // 6. Shared Vintage Soundtrack Footer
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
      { name: 'body', top: spreadTopY, bottom: spreadBottomY, height: spreadBottomY - spreadTopY },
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
