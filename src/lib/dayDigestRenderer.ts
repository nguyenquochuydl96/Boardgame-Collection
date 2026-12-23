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

const numberEn = new Intl.NumberFormat('en-US');

interface VintageGameBreakdownOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  tag: string;
  rows: ReadonlyArray<VintageDottedTableRow>;
  bgColor: string;
  topBarWidth: number;
  avgPaceValue: string;
  highestDayScore: number | null;
  uniquePlayersCount: number;
  uniqueGamesCount: number;
  topWinnerWins: number;
  totalPlays: number;
  mvpRateLabel: string;
  summaryMinRemH?: number;
}

/** Top-anchored GAME BREAKDOWN box with optional 3-cell non-repeating summary strip. */
function drawVintageGameBreakdownBox(c: Ink, opts: VintageGameBreakdownOpts): void {
  const {
    x,
    y,
    w,
    h,
    tag,
    rows,
    bgColor,
    topBarWidth,
    avgPaceValue,
    highestDayScore,
    uniquePlayersCount,
    uniqueGamesCount,
    topWinnerWins,
    totalPlays,
    mvpRateLabel,
    summaryMinRemH = 56,
  } = opts;
  const rightEdge = x + w;
  const padX = 16;
  const padY = 14;
  const innerLeft = x + padX;
  const innerRight = rightEdge - padX;
  const innerW = Math.max(60, innerRight - innerLeft);
  const rowVisualH = 20;
  const rowStepDefault = rows.length >= 4 ? 30 : 32;

  c.save();
  c.fillStyle = bgColor;
  c.fillRect(x, y, w, h);
  c.fillStyle = VINTAGE_COLORS.ink;
  c.fillRect(x, y, w, topBarWidth);
  c.restore();
  drawRule(c, x, y + h, rightEdge, y + h, VINTAGE_COLORS.ink, 1.2);

  const headerY = y + padY;
  const headerF = edFont(VINTAGE_SERIF, 12.5, 700, false, 0.08);
  const tagF = edFont(VINTAGE_SERIF, 12, 600, false, 0.05);
  edDrawLine(c, 'GAME BREAKDOWN', innerLeft, headerY, headerF, 'left', VINTAGE_COLORS.burgundy);
  edDrawLine(c, tag, innerRight, headerY, tagF, 'right', VINTAGE_COLORS.muted);
  const dividerY = headerY + 21;
  drawRule(c, innerLeft, dividerY, innerRight, dividerY, VINTAGE_COLORS.panelRule, 0.9);

  const rowsStartY = dividerY + (h < 130 ? 12 : 16);
  const rowsAvailH = Math.max(rowVisualH, y + h - 10 - rowsStartY);
  const visibleRows = rows.filter((r) => r.label.trim() && r.value.trim());
  const maxRows = Math.max(1, Math.min(visibleRows.length, Math.floor((rowsAvailH - rowVisualH) / 26) + 1));
  const shownRows = visibleRows.slice(0, maxRows);
  const step = shownRows.length > 1
    ? clamp(Math.floor((rowsAvailH - rowVisualH) / (shownRows.length - 1)), 26, rowStepDefault)
    : rowStepDefault;

  const fontSize = w < 470 ? 17 : 17.5;
  const labelF = edFont(VINTAGE_SERIF, fontSize, 500, false);
  const valueF = edFont(VINTAGE_SERIF, fontSize, 700, false);
  const maxValW = Math.floor(innerW * 0.48);

  shownRows.forEach((row, idx) => {
    const rowTop = rowsStartY + idx * step;
    const valDisp = edTruncate(c, row.value, maxValW, valueF);
    const valW = Math.ceil(edWidth(c, valDisp, valueF));
    const maxLblW = Math.max(48, innerW - valW - 14);
    const lblDisp = edTruncate(c, row.label, maxLblW, labelF);
    const lblW = Math.ceil(edWidth(c, lblDisp, labelF));
    const lBox = edMeasureBox(c, lblDisp, labelF);

    edDrawLine(c, lblDisp, innerLeft, rowTop, labelF, 'left', VINTAGE_COLORS.muted);
    edDrawLine(c, valDisp, innerRight, rowTop, valueF, 'right', row.valueColor ?? VINTAGE_COLORS.ink);
    drawVintageDottedLeader(
      c,
      innerLeft + lblW + 8,
      innerRight - valW - 8,
      rowTop + Math.round(lBox.height * 0.66),
      VINTAGE_COLORS.ruleLight
    );
  });

  const lastRowBottom = shownRows.length > 0
    ? rowsStartY + (shownRows.length - 1) * step + rowVisualH
    : rowsStartY;
  const remainingAfterRows = y + h - lastRowBottom;

  if (remainingAfterRows >= summaryMinRemH) {
    const stripRuleY = lastRowBottom + 12;
    drawRule(c, innerLeft, stripRuleY, innerRight, stripRuleY, '#C2B49A', 0.9);
    const stripTop = stripRuleY + 2;
    const stripBottom = y + h - 6;
    const stripH = Math.max(34, stripBottom - stripTop);

    const cell1 = { label: 'AVG PACE', value: avgPaceValue };
    const cell2 = highestDayScore !== null
      ? { label: 'TOP SCORE', value: `${numberEn.format(highestDayScore)} pts` }
      : { label: 'PLAYERS', value: `${uniquePlayersCount} seated` };
    const cell3 = topWinnerWins > 0 && totalPlays > 0
      ? { label: mvpRateLabel, value: `${Math.round((topWinnerWins / totalPlays) * 100)}%` }
      : { label: 'TITLES', value: `${uniqueGamesCount} title${uniqueGamesCount === 1 ? '' : 's'}` };
    const summaryCells = [cell1, cell2, cell3];

    const cellW = innerW / 3;
    const sLblF = edFont(VINTAGE_SERIF, 11, 700, false, 0.08);
    summaryCells.forEach((cell, idx) => {
      const cx0 = innerLeft + idx * cellW;
      const cellCx = Math.round(cx0 + cellW / 2);
      if (idx > 0) {
        drawRule(c, cx0, stripRuleY + 10, cx0, y + h - 12, '#C2B49A', 0.9);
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

  // Pre-compute shared day metrics for both columns (zero duplicate boxes/labels)
  const cleanNote = d.customClosingNote?.trim() ?? '';
  const hasNote = Boolean(cleanNote);
  const baseLimit = hasNote ? 7 : 8;
  const displayCount = total === baseLimit + 1 ? total : Math.min(total, baseLimit);
  const overflow = Math.max(0, total - displayCount);
  const isAiry = displayCount <= 5;

  const winCounts = new Map<string, number>();
  for (const item of sourceLineup) {
    const wLabel = item.winnerLabel?.trim();
    if (!wLabel) continue;
    if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
    winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
  }
  const allWinnerEntries = Array.from(winCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const topWinnerWins = allWinnerEntries[0]?.[1] ?? 0;

  const groupedTitles = new Map<string, { title: string; count: number; bestScore: number | null; bestText: string }>();
  let highestDayScore: number | null = null;
  let lowestDayScore: number | null = null;
  for (const item of sourceLineup) {
    const title = item.gameName.trim();
    const key = title.toLowerCase();
    const numMatch = item.summaryLabel?.match(/-?\d[\d,]*/);
    const parsedScore = numMatch ? Number(numMatch[0].replace(/,/g, '')) : null;
    if (parsedScore !== null && Number.isFinite(parsedScore)) {
      if (highestDayScore === null || parsedScore > highestDayScore) highestDayScore = parsedScore;
      if (lowestDayScore === null || parsedScore < lowestDayScore) lowestDayScore = parsedScore;
    }
    const label = item.summaryLabel?.trim() || item.winnerLabel?.trim() || 'Recorded';
    const prev = groupedTitles.get(key);
    if (!prev) {
      groupedTitles.set(key, { title, count: 1, bestScore: parsedScore, bestText: label });
    } else {
      prev.count += 1;
      if (parsedScore !== null && (prev.bestScore === null || parsedScore > prev.bestScore)) {
        prev.bestScore = parsedScore;
        prev.bestText = label;
      }
    }
  }
  const titles = Array.from(groupedTitles.values()).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
  const bdTag = titles.length === 1
    ? 'SESSION SUMMARY'
    : `${titles.length} TITLE${titles.length === 1 ? '' : 'S'}`;
  const bdRows: VintageDottedTableRow[] = titles.length === 1
    ? [
        { label: 'Title', value: titles[0].title },
        { label: 'Total Plays', value: `${titles[0].count} play${titles[0].count === 1 ? '' : 's'}` },
        { label: 'Top Result', value: titles[0].bestText },
        { label: 'Closest Finish', value: d.highlightBox.subtext || d.highlightBox.value },
      ]
    : titles.slice(0, 4).map((t) => ({
        label: t.title,
        value: `${t.count} play${t.count === 1 ? '' : 's'} · ${t.bestText}`,
      }));
  const avgMins = d.totalDurationMinutes > 0 && d.totalGames > 0
    ? Math.round(d.totalDurationMinutes / d.totalGames)
    : 0;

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
    // Locked uniform 2x2 crosshair grid (equal width 218px & equal height across all 4 tiles)
    const four = visual.loadedCovers.slice(0, 4);
    const a0 = clampAspect(four[0].image);
    const a1 = clampAspect(four[1].image);
    const a2 = clampAspect(four[2].image);
    const a3 = clampAspect(four[3].image);
    const tileW = Math.floor((rightW - gap) / 2); // 218
    const avgAspect = clamp((a0 + a1 + a2 + a3) / 4, 0.85, 0.96);
    const tileH = Math.min(
      clamp(Math.round(tileW / avgAspect), 228, 256),
      Math.floor((maxGalleryH - gap) / 2)
    );
    tiles.push(
      { img: four[0].image, x: rightX, y: galTopY, w: tileW, h: tileH, focalY: 0.48 },
      { img: four[1].image, x: rightX + tileW + gap, y: galTopY, w: tileW, h: tileH, focalY: 0.48 },
      { img: four[2].image, x: rightX, y: galTopY + tileH + gap, w: tileW, h: tileH, focalY: 0.48 },
      { img: four[3].image, x: rightX + tileW + gap, y: galTopY + tileH + gap, w: tileW, h: tileH, focalY: 0.48 }
    );
    galleryH = tileH * 2 + gap;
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

  // Right-column footer: GAME BREAKDOWN on busy multi-title days (6+ plays, >=2 titles), else non-repeating SESSION PACE
  const galleryBottomY = galTopY + galleryH;
  const rightBoxTop = galleryBottomY + 18;
  const remainingRightH = colBottomY - rightBoxTop;
  const rightGapRemH = colBottomY - galleryBottomY;
  let gameBreakdownPlacedInRight = false;

  if (remainingRightH >= 165 && titles.length >= 2 && displayCount >= 6) {
    gameBreakdownPlacedInRight = true;
    drawVintageGameBreakdownBox(c, {
      x: rightX,
      y: rightBoxTop,
      w: rightW,
      h: remainingRightH,
      tag: bdTag,
      rows: bdRows,
      bgColor: VINTAGE_COLORS.panelBg,
      topBarWidth: 2.5,
      avgPaceValue: avgMins > 0 ? `${avgMins}m / game` : '—',
      highestDayScore,
      uniquePlayersCount: d.uniquePlayersCount,
      uniqueGamesCount: d.uniqueGamesCount,
      topWinnerWins,
      totalPlays: sourceLineup.length,
      mvpRateLabel: 'MVP RATE',
      summaryMinRemH: 54,
    });
  } else if (rightGapRemH >= 105) {
    const recTop = rightBoxTop;
    const recH = remainingRightH;
    const paceLabel = avgMins > 0 ? `${avgMins} min/game` : '—';
    const topScoreLabel = highestDayScore !== null ? `${numberEn.format(highestDayScore)} pts` : '—';
    const mvpRateLabel = topWinnerWins > 0 && sourceLineup.length > 0
      ? `${Math.round((topWinnerWins / sourceLineup.length) * 100)}%`
      : null;

    if (rightGapRemH <= 155) {
      // Compact 3-cell horizontal strip (ZERO repeated Folio/Ribbon fields!)
      c.save();
      c.fillStyle = VINTAGE_COLORS.panelBg;
      c.fillRect(rightX, recTop, rightW, recH);
      c.fillStyle = VINTAGE_COLORS.ink;
      c.fillRect(rightX, recTop, rightW, 2);
      c.restore();
      drawRule(c, rightX, recTop + recH, VINTAGE_RIGHT, recTop + recH, VINTAGE_COLORS.ink, 1.2);

      const recCells = [
        { label: 'AVG PACE', value: paceLabel },
        { label: 'TOP SCORE', value: topScoreLabel },
        mvpRateLabel
          ? { label: 'MVP RATE', value: mvpRateLabel }
          : { label: 'TITLES', value: `${d.uniqueGamesCount} title${d.uniqueGamesCount === 1 ? '' : 's'}` },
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
      const paceRows: VintageDottedTableRow[] = [
        ...(avgMins > 0 ? [{ label: 'Avg Per Game', value: paceLabel }] : []),
        ...(highestDayScore !== null ? [{ label: 'Top Score', value: topScoreLabel }] : []),
        ...(mvpRateLabel ? [{ label: 'MVP Win Rate', value: mvpRateLabel }] : []),
        ...(lowestDayScore !== null && highestDayScore !== null && highestDayScore > lowestDayScore
          ? [{ label: 'Score Range', value: `${numberEn.format(lowestDayScore)}–${numberEn.format(highestDayScore)} pts` }]
          : d.highlightBox.subtext || d.highlightBox.value
            ? [{ label: 'Closest Margin', value: d.highlightBox.subtext || d.highlightBox.value }]
            : []),
      ];
      drawVintageDottedTableBox(c, {
        x: rightX,
        y: recTop,
        w: rightW,
        h: recH,
        title: 'SESSION PACE',
        rightTag: d.dateFormatted,
        rows: paceRows,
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

  // Pre-compute WINNERS TALLY + GAME BREAKDOWN sizing constants
  const tallyGap = 20;
  const tallyPadY = 14;
  const tallyPadX = 16;
  const tallyHeaderH = 26;
  const tallyBottomLimitY = hasNote ? noteTopY - 6 : noteTopY;
  const bdGap = 18;
  const bdRowStep = 32;
  const bdRowVisualH = 20;
  const bdNaturalH = 35 + 16 + Math.max(0, bdRows.length - 1) * bdRowStep + bdRowVisualH + 14;

  let tallyEntries: Array<[string, number]> = allWinnerEntries.slice(0, 4);
  let tallyRowH = 32;
  let tallyBoxH = tallyPadY * 2 + tallyHeaderH + Math.max(1, tallyEntries.length) * tallyRowH;
  let willShowBusyTally = false;
  let rowH = isAiry
    ? clamp(Math.min(48, Math.floor(availForList / Math.max(1, displayCount))), 42, 52)
    : clamp(Math.floor(availForList / Math.max(1, displayCount)), 38, displayCount >= 9 ? 44 : 46);

  if (isAiry) {
    const baseAfterListY = ly + displayCount * rowH + overflowReserveH;
    if (noteTopY - baseAfterListY >= 135) {
      const baseBdRem = noteTopY - (baseAfterListY + tallyGap + tallyBoxH);
      if (baseBdRem >= 115 && !gameBreakdownPlacedInRight) {
        const bdAvailH = baseBdRem - bdGap;
        const bdExtraH = bdAvailH - bdNaturalH;
        if (bdExtraH > 0 && bdExtraH < 56) {
          const boost = Math.min(Math.max(0, 58 - rowH), Math.floor(bdExtraH / Math.max(1, displayCount)));
          rowH += boost;
        }
      }
    }
  } else {
    // Busy days (6-12+ plays): dynamically fit WINNERS TALLY below lineup instead of blocking at > 5
    const busyMaxWinners = Math.min(4, Math.max(1, allWinnerEntries.length));
    const busyMinWinners = Math.min(2, busyMaxWinners);
    const busyAvailToTallyBottom = Math.max(0, tallyBottomLimitY - overflowReserveH - ly);
    let chosenCount = 0;
    let chosenRowH = 30;
    let chosenNeededH = 0;

    for (let cnt = busyMaxWinners; cnt >= busyMinWinners; cnt -= 1) {
      const tRowH = cnt >= 4 ? 30 : 32;
      const neededH = tallyPadY * 2 + tallyHeaderH + cnt * tRowH;
      if (busyAvailToTallyBottom - displayCount * rowH >= neededH + 18) {
        chosenCount = cnt;
        chosenRowH = tRowH;
        chosenNeededH = neededH;
        break;
      }
      if (busyAvailToTallyBottom - displayCount * 38 >= neededH + 18) {
        const maxFittingRowH = Math.floor((busyAvailToTallyBottom - neededH - 18) / Math.max(1, displayCount));
        rowH = clamp(maxFittingRowH, 38, rowH);
        chosenCount = cnt;
        chosenRowH = tRowH;
        chosenNeededH = neededH;
        break;
      }
    }

    if (chosenCount > 0) {
      willShowBusyTally = true;
      tallyEntries = allWinnerEntries.slice(0, chosenCount);
      tallyRowH = chosenRowH;
      tallyBoxH = chosenNeededH;
      const surplus = busyAvailToTallyBottom - displayCount * rowH - (chosenNeededH + tallyGap);
      if (surplus > 0) {
        rowH += Math.min(Math.max(0, 54 - rowH), Math.floor(surplus / Math.max(1, displayCount)));
      }
    } else {
      // No room for WINNERS TALLY (e.g. dense day + long closing note): gently expand lineup to fill cleanly
      rowH = clamp(Math.floor(availForList / Math.max(1, displayCount)), 38, 58);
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

  const renderWinnersTallyBox = (topY: number, boxH: number) => {
    c.save();
    c.fillStyle = VINTAGE_COLORS.panelBg;
    c.fillRect(leftX, topY, leftW, boxH);
    c.fillStyle = VINTAGE_COLORS.ink;
    c.fillRect(leftX, topY, leftW, 2.5);
    c.restore();
    drawRule(c, leftX, topY + boxH, leftRight, topY + boxH, VINTAGE_COLORS.ink, 1.2);

    const innerLeft = leftX + tallyPadX;
    const innerRight = leftRight - tallyPadX;
    const innerW = innerRight - innerLeft;
    const hY = topY + tallyPadY;
    const tLabelF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
    edDrawLine(c, 'WINNERS TALLY', innerLeft, hY, tLabelF, 'left', VINTAGE_COLORS.burgundy);
    const tTagF = edFont(VINTAGE_SERIF, 12.5, 600, false, 0.05);
    edDrawLine(c, `${d.totalGames} GAMES LOGGED`, innerRight, hY, tTagF, 'right', VINTAGE_COLORS.muted);
    drawRule(c, innerLeft, hY + 21, innerRight, hY + 21, VINTAGE_COLORS.panelRule, 0.8);

    const tListStart = topY + tallyPadY + tallyHeaderH;
    const tListAvailH = Math.max(24, boxH - tallyPadY * 2 - tallyHeaderH);
    if (tallyEntries.length === 0) {
      const emptyF = edFont(VINTAGE_SERIF, 17, 500, true);
      edDrawLine(c, `Co-op Session · ${d.totalGames} Play${d.totalGames === 1 ? '' : 's'}`, innerLeft, tListStart + 5, emptyF, 'left', VINTAGE_COLORS.muted);
    } else {
      const effectiveRowH = clamp(Math.floor(tListAvailH / tallyEntries.length), 28, 42);
      const tStartOffset = Math.max(0, Math.round((tListAvailH - effectiveRowH * tallyEntries.length) / 2));
      const tNameF = edFont(VINTAGE_SERIF, 19, 600, false);
      const tStatF = edFont(VINTAGE_SERIF, 17.5, 600, false);
      tallyEntries.forEach(([winner, wins], idx) => {
        const rowCy = tListStart + tStartOffset + idx * effectiveRowH + Math.round(effectiveRowH / 2);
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
  };

  if (isAiry && noteTopY - afterListY >= 135) {
    // Sparse-day enrichment (<= 5 games): WINNERS TALLY + top-anchored GAME BREAKDOWN flush down to noteTopY (1226)
    const tallyTopY = afterListY + tallyGap;
    renderWinnersTallyBox(tallyTopY, tallyBoxH);
    afterListY = tallyTopY + tallyBoxH;

    // Box 2 — GAME BREAKDOWN (or SESSION SUMMARY when only 1 title played), skipped if already placed in right column
    const breakdownRem = noteTopY - afterListY;
    if (!gameBreakdownPlacedInRight && breakdownRem >= 115) {
      const bdTop = afterListY + bdGap;
      const bdH = noteTopY - bdTop;
      drawVintageGameBreakdownBox(c, {
        x: leftX,
        y: bdTop,
        w: leftW,
        h: bdH,
        tag: bdTag,
        rows: bdRows,
        bgColor: VINTAGE_COLORS.ledgerBg,
        topBarWidth: 2,
        avgPaceValue: avgMins > 0 ? formatDuration(avgMins) : '—',
        highestDayScore,
        uniquePlayersCount: d.uniquePlayersCount,
        uniqueGamesCount: d.uniqueGamesCount,
        topWinnerWins,
        totalPlays: sourceLineup.length,
        mvpRateLabel: 'MVP WIN RATE',
        summaryMinRemH: 56,
      });
    }
  } else if (!isAiry && willShowBusyTally) {
    // Busy-day enrichment (6-12+ plays): WINNERS TALLY flush to bottom of left column
    const tallyTopY = afterListY + tallyGap;
    const flushTallyH = Math.max(tallyBoxH, tallyBottomLimitY - tallyTopY);
    renderWinnersTallyBox(tallyTopY, flushTallyH);
    afterListY = tallyTopY + flushTallyH;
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
