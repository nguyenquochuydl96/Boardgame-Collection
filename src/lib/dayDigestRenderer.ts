import { normalizeDayDigestStyle, type DayDigestData } from './dayDigestCard';
import { W, H, type Ink } from './shareCardPrint';
import { loadCanvasImageSafe } from './shareCardRenderer';
import {
  BROADSHEET_COLORS,
  BROADSHEET_CONTENT_W,
  BROADSHEET_FOOTER_TOP_Y,
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  BROADSHEET_SANS,
  BROADSHEET_SERIF,
  drawBroadsheetMasthead,
  drawBroadsheetSoundtrackFooter,
  drawFullBleedCover,
  drawRule,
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
  drawDayMvpAvatarGroup,
  resolveDayVisualKind,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
} from './dayDigestEditorial';
import { drawDayDigestMagazine } from './dayDigestMagazine';

export type { DayDigestRenderAssets };

function drawCoverCell(
  c: Ink,
  img: HTMLImageElement,
  rect: BoxRect,
  focalY: number,
  borderWidth: number
): void {
  drawFullBleedCover(c, img, rect, focalY);
  c.save();
  c.strokeStyle = BROADSHEET_COLORS.ruleDark;
  c.lineWidth = borderWidth;
  c.strokeRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();
}

/**
 * Pure Canvas 2D Modern Broadsheet renderer for Play-Day Digest (1080x1350).
 * Exported so unit tests can verify exact page-bounds safety and anti-"+1 more" invariants.
 */
export function drawDayDigest(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  // 1. Clean cream broadsheet paper (#F5F1E8)
  c.fillStyle = BROADSHEET_COLORS.paper;
  c.fillRect(0, 0, W, H);

  // 2. Shared single-line masthead + ear boxes + double rule
  const masthead = drawBroadsheetMasthead(c, {
    leftLine1: 'PLAY-DAY DIGEST',
    leftLine2: d.dateFormatted.toUpperCase(),
    rightLine1: [`${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`, d.durationFormatted]
      .filter(Boolean)
      .join(' · ')
      .toUpperCase(),
    rightLine2: [d.primaryLocation, `${d.uniquePlayersCount} PLAYERS`]
      .filter(Boolean)
      .join(' · ')
      .toUpperCase(),
  });

  // 3. Full-width Headline (max 2 lines)
  let y = masthead.headerBottomY + 20;
  const headlineText = d.headline.trim();
  let headSize = 56;
  let headF = edFont(BROADSHEET_SERIF, headSize, 700);
  let headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  while (headRows.length > 2 && headSize > 42) {
    headSize -= 2;
    headF = edFont(BROADSHEET_SERIF, headSize, 700);
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  }
  if (headRows.length > 2) {
    while (headRows.length > 2 && headSize > 34) {
      headSize -= 2;
      headF = edFont(BROADSHEET_SERIF, headSize, 700);
      headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
    }
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { maxLines: 2 });
  }
  const headH = edDrawLines(c, headRows, BROADSHEET_PAD_X, y, headF, 'left', BROADSHEET_COLORS.ink, 1.10);
  const headlineBottomY = y + headH;

  // 4. Horizontal 3-Column Awards Ribbon
  const ribbonY = headlineBottomY + 18;
  const ribbonH = 108;
  const ribbonBottom = ribbonY + ribbonH;
  drawRule(c, BROADSHEET_PAD_X, ribbonY, BROADSHEET_RIGHT, ribbonY, BROADSHEET_COLORS.ruleDark, 1.5);
  drawRule(c, BROADSHEET_PAD_X, ribbonBottom, BROADSHEET_RIGHT, ribbonBottom, BROADSHEET_COLORS.ruleDark, 1.5);
  drawRule(c, 378, ribbonY + 12, 378, ribbonBottom - 12, BROADSHEET_COLORS.ruleLight, 1.2);
  drawRule(c, 732, ribbonY + 12, 732, ribbonBottom - 12, BROADSHEET_COLORS.ruleLight, 1.2);

  const ribbonLabelF = edFont(BROADSHEET_SANS, 12.5, 700, false, 0.06);
  const ribbonMidY = ribbonY + Math.round(ribbonH / 2);

  // Cell 1 — MVP OF THE DAY (x = 52, w = 316)
  const mvpCameos = buildMvpCameos(d, assets);
  let mvpTextX = 130;
  if (mvpCameos.length === 1) {
    const r = 37; // 74px diameter
    drawDayMvpAvatarGroup(c, d, mvpCameos, BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: '#FFFFFF',
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  } else if (mvpCameos.length === 2) {
    const usedW = drawDayMvpAvatarGroup(c, d, mvpCameos, BROADSHEET_PAD_X + 47, ribbonMidY, 37, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: '#FFFFFF',
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + usedW + 12;
  } else {
    const r = 32; // 64px diameter
    drawDayMvpAvatarGroup(c, d, [], BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: BROADSHEET_COLORS.ink,
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: d.archetype === 'coop' ? '#1E5238' : BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  }
  const mvpTextW = Math.max(96, 368 - mvpTextX);
  const mvpLbl = edTruncate(c, d.mvpBox.label.toUpperCase(), mvpTextW, ribbonLabelF);
  const mvpValF = edFit(c, d.mvpBox.value, mvpTextW, edFont(BROADSHEET_SANS, 24, 700), 16);
  const mvpVal = edTruncate(c, d.mvpBox.value, mvpTextW, mvpValF);
  const mvpSubF = edFont(BROADSHEET_SANS, 15.5, 500);
  const mvpSub = d.mvpBox.subtext ? edTruncate(c, d.mvpBox.subtext, mvpTextW, mvpSubF) : '';
  const mvpBlockH =
    edMeasureBox(c, mvpLbl, ribbonLabelF).height +
    4 +
    edMeasureBox(c, mvpVal, mvpValF).height +
    (mvpSub ? 4 + edMeasureBox(c, mvpSub, mvpSubF).height : 0);
  let my = Math.round(ribbonMidY - mvpBlockH / 2);
  my += edDrawLine(c, mvpLbl, mvpTextX, my, ribbonLabelF, 'left', BROADSHEET_COLORS.brick) + 4;
  my += edDrawLine(c, mvpVal, mvpTextX, my, mvpValF, 'left', BROADSHEET_COLORS.ink) + 4;
  if (mvpSub) {
    edDrawLine(c, mvpSub, mvpTextX, my, mvpSubF, 'left', BROADSHEET_COLORS.muted);
  }

  // Cell 2 — CLOSEST FINISH / HIGHLIGHT (x = 388, w = 334)
  const hlX = 388;
  const hlW = 334;
  const hlLbl = edTruncate(c, d.highlightBox.label.toUpperCase(), hlW, ribbonLabelF);
  let hlValF = edFont(BROADSHEET_SANS, 22, 700);
  let hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { balanced: true });
  if (hlValRows.length > 2) {
    hlValF = edFont(BROADSHEET_SANS, 19, 700);
    hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { maxLines: 2 });
  }
  const hlValM = edMeasureLines(c, hlValRows, hlValF, 1.18);
  const hlSubF = edFont(BROADSHEET_SANS, 15.5, 500);
  const hlSub = d.highlightBox.subtext ? edTruncate(c, d.highlightBox.subtext, hlW, hlSubF) : '';
  const hlBlockH =
    edMeasureBox(c, hlLbl, ribbonLabelF).height +
    4 +
    hlValM.height +
    (hlSub ? 4 + edMeasureBox(c, hlSub, hlSubF).height : 0);
  let hy = Math.round(ribbonMidY - hlBlockH / 2);
  hy += edDrawLine(c, hlLbl, hlX, hy, ribbonLabelF, 'left', BROADSHEET_COLORS.brick) + 4;
  hy += edDrawLines(c, hlValRows, hlX, hy, hlValF, 'left', BROADSHEET_COLORS.ink, 1.18) + 4;
  if (hlSub) {
    edDrawLine(c, hlSub, hlX, hy, hlSubF, 'left', BROADSHEET_COLORS.muted);
  }

  // Cell 3 — BY THE NUMBERS (x = 742, w = 286, 3 equal center-aligned columns)
  const numX = 742;
  const numW = 286;
  edDrawLine(c, 'BY THE NUMBERS', numX, ribbonY + 18, ribbonLabelF, 'left', BROADSHEET_COLORS.brick);
  const stats = [
    { value: String(d.totalGames), label: 'Plays' },
    { value: String(d.uniqueGamesCount), label: 'Titles' },
    { value: d.durationFormatted || '—', label: 'Time' },
  ];
  const statColW = numW / 3;
  const statLabelF = edFont(BROADSHEET_SANS, 14, 500);
  stats.forEach((st, idx) => {
    const cx = Math.round(numX + (idx + 0.5) * statColW);
    const maxW = Math.floor(statColW - 8);
    const sValF = edFit(c, st.value, maxW, edFont(BROADSHEET_SANS, 23, 700), 15);
    const sDisp = edTruncate(c, st.value, maxW, sValF);
    const vh = edDrawLine(c, sDisp, cx, ribbonY + 46, sValF, 'center', BROADSHEET_COLORS.ink);
    edDrawLine(c, st.label, cx, ribbonY + 46 + vh + 3, statLabelF, 'center', BROADSHEET_COLORS.muted);
  });

  // 5. Asymmetric Body (Left 540px | Divider 612 | Right 396px)
  const footerTopY = BROADSHEET_FOOTER_TOP_Y;
  const bodyTopY = ribbonBottom + 20;
  const bodyBottomY = footerTopY - 22;
  const dividerX = 612;

  // Left Column (x = 52, w = 540): Commentary + TABLE LINEUP (+ optional customClosingNote)
  const leftX = BROADSHEET_PAD_X;
  const leftW = 540;
  const leftRight = leftX + leftW; // 592
  let ly = bodyTopY;

  // Determine anti-"+1 more" lineup count before choosing airy vs compact typography
  const sourceLineup = d.fullLineup && d.fullLineup.length > 0 ? d.fullLineup : d.lineup;
  const total = sourceLineup.length;
  const cleanNote = d.customClosingNote?.trim() ?? '';
  const hasNote = Boolean(cleanNote);
  const baseLimit = hasNote ? 7 : 8;
  const displayCount = total === baseLimit + 1 ? total : Math.min(total, baseLimit);
  const overflow = Math.max(0, total - displayCount);
  const isAiry = displayCount <= 5;

  const commText = (d.commentary || '').trim();
  if (commText) {
    let commF = edFont(BROADSHEET_SANS, isAiry ? 23 : 22, 600);
    let commRows = edWrap(c, commText, leftW, commF, { balanced: true });
    if (commRows.length > 3) {
      commF = edFont(BROADSHEET_SANS, isAiry ? 21 : 20, 600);
      commRows = edWrap(c, commText, leftW, commF, { maxLines: 3 });
    }
    const commH = edDrawLines(c, commRows, leftX, ly, commF, 'left', BROADSHEET_COLORS.ink, isAiry ? 1.38 : 1.34);
    ly += commH + 22;
  }

  const sectionLabelF = edFont(BROADSHEET_SANS, 13.5, 700, false, 0.08);
  ly += edDrawLine(c, 'TABLE LINEUP', leftX, ly, sectionLabelF, 'left', BROADSHEET_COLORS.brick) + 8;

  let noteRows: string[] = [];
  const noteF: EdFont = edFont(BROADSHEET_SANS, 15, 500, true);
  let noteReserveH = 0;
  if (hasNote) {
    const quoted = `“${cleanNote}”`;
    noteRows = edWrap(c, quoted, leftW, noteF, { maxLines: 3 });
    const nM = edMeasureLines(c, noteRows, noteF, 1.32);
    noteReserveH = 18 + nM.height;
  }
  const overflowReserveH = overflow >= 2 ? 26 : 0;

  const listBottomCeiling = bodyBottomY - noteReserveH - overflowReserveH;
  const availListH = Math.max(120, listBottomCeiling - ly);
  const rowH = isAiry
    ? Math.max(46, Math.min(54, Math.floor(availListH / Math.max(1, displayCount))))
    : Math.max(36, Math.min(54, Math.floor(availListH / Math.max(1, displayCount))));

  const idxF = edFont(BROADSHEET_SANS, isAiry ? 15.5 : 15, 700);
  const titleF = edFont(BROADSHEET_SANS, isAiry ? 19.5 : rowH <= 40 ? 16.5 : 17.5, 700);
  const resultF = edFont(BROADSHEET_SANS, isAiry ? 16 : 15.5, 600);

  sourceLineup.slice(0, displayCount).forEach((item, idx) => {
    const rowTop = ly + idx * rowH;
    const rowCy = rowTop + rowH / 2;

    const idxStr = String(idx + 1).padStart(2, '0');
    const idxBox = edMeasureBox(c, idxStr, idxF);
    edDrawLine(c, idxStr, leftX, Math.round(rowCy - idxBox.height / 2), idxF, 'left', BROADSHEET_COLORS.indexMuted);

    const rawResult = [item.winnerLabel, item.summaryLabel].filter(Boolean).join(' · ');
    const resultDisp = edTruncate(c, rawResult, isAiry ? 230 : 225, resultF);
    const resultW = Math.ceil(edWidth(c, resultDisp, resultF));
    const resBox = edMeasureBox(c, resultDisp, resultF);
    const resColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? '#1E5238'
        : BROADSHEET_COLORS.brick
      : BROADSHEET_COLORS.muted;
    edDrawLine(c, resultDisp, leftRight, Math.round(rowCy - resBox.height / 2), resultF, 'right', resColor);

    const nameX = leftX + 32;
    const maxNameW = Math.max(100, leftRight - resultW - 14 - nameX);
    const nameDisp = edTruncate(c, item.gameName, maxNameW, titleF);
    const nameBox = edMeasureBox(c, nameDisp, titleF);
    edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nameBox.height / 2), titleF, 'left', BROADSHEET_COLORS.ink);

    if (idx < displayCount - 1) {
      drawRule(c, leftX, rowTop + rowH, leftRight, rowTop + rowH, BROADSHEET_COLORS.rowRule, 1);
    }
  });

  let leftContentBottomY = ly + displayCount * rowH;
  if (overflow >= 2) {
    const overF = edFont(BROADSHEET_SANS, 14.5, 700, true);
    const overText = `+${overflow} more games logged`;
    leftContentBottomY += 6;
    edDrawLine(c, overText, leftX, leftContentBottomY, overF, 'left', BROADSHEET_COLORS.brick);
    leftContentBottomY += 20;
  }

  if (noteRows.length > 0) {
    const nM = edMeasureLines(c, noteRows, noteF, 1.32);
    const noteY = Math.min(bodyBottomY - nM.height, leftContentBottomY + 18);
    if (noteY + nM.height <= bodyBottomY + 1) {
      drawRule(c, leftX, noteY - 8, leftX + 72, noteY - 8, BROADSHEET_COLORS.ruleShort, 1.2);
      edDrawLines(c, noteRows, leftX, noteY, noteF, 'left', BROADSHEET_COLORS.muted, 1.32);
      leftContentBottomY = noteY + nM.height;
    }
  }

  // Right Column (x = 632, w = 396): Golden-ratio ON THE TABLE covers (0px beige matte!)
  const rightX = 632;
  const rightW = BROADSHEET_RIGHT - rightX; // 396
  edDrawLine(c, 'ON THE TABLE', rightX, bodyTopY, sectionLabelF, 'left', BROADSHEET_COLORS.brick);
  const galTopY = bodyTopY + 26;
  const maxGalH = Math.max(240, bodyBottomY - galTopY);

  const visual = resolveDayVisualKind(d, assets);
  const gap = 12;
  const halfW = Math.floor((rightW - gap) / 2); // 192
  let visRect: BoxRect = { x: rightX, y: galTopY, w: rightW, h: Math.min(maxGalH, 476) };

  if (visual.kind === 'photo' && visual.tablePhoto) {
    const photoH = Math.min(600, Math.min(maxGalH, Math.max(460, Math.max(520, leftContentBottomY - galTopY))));
    visRect = { x: rightX, y: galTopY, w: rightW, h: photoH };
    drawCoverCell(c, visual.tablePhoto, visRect, 0.5, 2);
  } else if (visual.loadedCovers.length >= 4) {
    const cellH = Math.min(232, Math.floor((maxGalH - gap) / 2));
    const galH = cellH * 2 + gap;
    visRect = { x: rightX, y: galTopY, w: rightW, h: galH };
    const cells: BoxRect[] = [
      { x: rightX, y: galTopY, w: halfW, h: cellH },
      { x: rightX + halfW + gap, y: galTopY, w: rightW - halfW - gap, h: cellH },
      { x: rightX, y: galTopY + cellH + gap, w: halfW, h: cellH },
      { x: rightX + halfW + gap, y: galTopY + cellH + gap, w: rightW - halfW - gap, h: cellH },
    ];
    cells.forEach((cell, idx) => drawCoverCell(c, visual.loadedCovers[idx].image, cell, 0.48, 1.5));
  } else if (visual.loadedCovers.length === 3) {
    // Smart sort: pick squarest/widest cover (largest imgAspect) for top wide tile
    const three = visual.loadedCovers.slice(0, 3);
    let topIdx = 0;
    let bestAspect = -1;
    three.forEach((item, idx) => {
      const asp = item.image.naturalWidth / Math.max(1, item.image.naturalHeight);
      if (asp > bestAspect) {
        bestAspect = asp;
        topIdx = idx;
      }
    });
    const ordered = [three[topIdx], ...three.filter((_, idx) => idx !== topIdx)];
    const botH = 232;
    const topH = Math.min(356, Math.max(345, maxGalH - gap - botH));
    const galH = topH + gap + botH;
    visRect = { x: rightX, y: galTopY, w: rightW, h: galH };
    drawCoverCell(c, ordered[0].image, { x: rightX, y: galTopY, w: rightW, h: topH }, 0.48, 1.5);
    drawCoverCell(c, ordered[1].image, { x: rightX, y: galTopY + topH + gap, w: halfW, h: botH }, 0.48, 1.5);
    drawCoverCell(c, ordered[2].image, { x: rightX + halfW + gap, y: galTopY + topH + gap, w: rightW - halfW - gap, h: botH }, 0.48, 1.5);
  } else if (visual.loadedCovers.length === 2) {
    const bothPortrait = visual.loadedCovers.every(
      (item) => item.image.naturalWidth / Math.max(1, item.image.naturalHeight) < 0.88
    );
    if (bothPortrait) {
      const cellH = Math.min(240, maxGalH);
      visRect = { x: rightX, y: galTopY, w: rightW, h: cellH };
      drawCoverCell(c, visual.loadedCovers[0].image, { x: rightX, y: galTopY, w: halfW, h: cellH }, 0.48, 1.5);
      drawCoverCell(c, visual.loadedCovers[1].image, { x: rightX + halfW + gap, y: galTopY, w: rightW - halfW - gap, h: cellH }, 0.48, 1.5);
    } else {
      const stackW = 320;
      const sx = rightX + Math.round((rightW - stackW) / 2);
      const cellH = Math.min(290, Math.floor((maxGalH - gap) / 2));
      visRect = { x: sx, y: galTopY, w: stackW, h: cellH * 2 + gap };
      drawCoverCell(c, visual.loadedCovers[0].image, { x: sx, y: galTopY, w: stackW, h: cellH }, 0.48, 1.5);
      drawCoverCell(c, visual.loadedCovers[1].image, { x: sx, y: galTopY + cellH + gap, w: stackW, h: cellH }, 0.48, 1.5);
    }
  } else if (visual.loadedCovers.length === 1) {
    const img = visual.loadedCovers[0].image;
    const asp = img.naturalWidth / Math.max(1, img.naturalHeight);
    const w = asp < 0.86 ? 360 : rightW;
    const h = Math.min(maxGalH, Math.max(360, Math.min(520, Math.round(w / asp))));
    const sx = rightX + Math.round((rightW - w) / 2);
    visRect = { x: sx, y: galTopY, w, h };
    drawCoverCell(c, img, visRect, 0.5, 2);
  } else {
    // Offline fallback index plaque
    const offH = Math.min(maxGalH, Math.min(520, Math.max(320, leftContentBottomY - galTopY)));
    visRect = { x: rightX, y: galTopY, w: rightW, h: offH };
    c.save();
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fillRect(visRect.x, visRect.y, visRect.w, visRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ruleDark;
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

    const pad = 24;
    let oy = visRect.y + pad;
    const oLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.08);
    oy += edDrawLine(c, 'TITLES PLAYED', visRect.x + pad, oy, oLabelF, 'left', BROADSHEET_COLORS.brick) + 18;
    const oTitleF = edFont(BROADSHEET_SERIF, 20, 700);
    const maxItemW = visRect.w - pad * 2;
    const oStep = Math.max(36, Math.min(52, Math.floor((visRect.y + visRect.h - pad - oy) / Math.max(1, uniqueTitles.length))));
    uniqueTitles.forEach((title, idx) => {
      const disp = edTruncate(c, title, maxItemW, oTitleF);
      const tBox = edMeasureBox(c, disp, oTitleF);
      const cy = oy + idx * oStep + oStep / 2;
      if (cy + tBox.height / 2 <= visRect.y + visRect.h - pad) {
        edDrawLine(c, disp, visRect.x + pad, Math.round(cy - tBox.height / 2), oTitleF, 'left', BROADSHEET_COLORS.ink);
        if (idx < uniqueTitles.length - 1) {
          drawRule(c, visRect.x + pad, oy + (idx + 1) * oStep, visRect.x + visRect.w - pad, oy + (idx + 1) * oStep, BROADSHEET_COLORS.ruleLight, 1);
        }
      }
    });
  }

  const rightGalleryBottomY = visRect.y + visRect.h;
  const mainBodyBottomY = Math.max(leftContentBottomY, rightGalleryBottomY);
  const availTallyRoom = bodyBottomY - mainBodyBottomY;
  let finalBodyBottomY = Math.min(bodyBottomY, mainBodyBottomY);

  // Full-width bottom WINNERS TALLY strip (only for <= 5 game days with >= 130px remaining room)
  if (displayCount <= 5 && availTallyRoom >= 130) {
    const tallyTopY = mainBodyBottomY + 22;
    drawRule(c, dividerX, bodyTopY, dividerX, tallyTopY, BROADSHEET_COLORS.ruleMid, 1.2);
    drawRule(c, BROADSHEET_PAD_X, tallyTopY, BROADSHEET_RIGHT, tallyTopY, BROADSHEET_COLORS.ruleDark, 1.5);

    const tLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.08);
    edDrawLine(c, 'WINNERS TALLY', BROADSHEET_PAD_X, tallyTopY + 14, tLabelF, 'left', BROADSHEET_COLORS.brick);
    const tTagF = edFont(BROADSHEET_SANS, 12.5, 600, false, 0.04);
    edDrawLine(c, `${d.totalGames} GAMES LOGGED`, BROADSHEET_RIGHT, tallyTopY + 14, tTagF, 'right', BROADSHEET_COLORS.muted);

    const winCounts = new Map<string, number>();
    for (const item of sourceLineup) {
      const wLabel = item.winnerLabel?.trim();
      if (!wLabel) continue;
      if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
      winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
    }
    const entries = Array.from(winCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);

    const cardsTopY = tallyTopY + 46;
    if (entries.length === 0) {
      const emptyF = edFont(BROADSHEET_SANS, 16, 600);
      edDrawLine(
        c,
        `CO-OP SESSION · ${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`,
        BROADSHEET_PAD_X,
        cardsTopY + 10,
        emptyF,
        'left',
        BROADSHEET_COLORS.muted
      );
      finalBodyBottomY = Math.min(bodyBottomY, cardsTopY + 44);
    } else {
      const cols = entries.length;
      const cellOuterW = BROADSHEET_CONTENT_W / cols;
      const cardH = 54;
      entries.forEach(([winner, wins], idx) => {
        const rawLeft = BROADSHEET_PAD_X + Math.round(idx * cellOuterW);
        const rawRight = idx === cols - 1 ? BROADSHEET_RIGHT : BROADSHEET_PAD_X + Math.round((idx + 1) * cellOuterW);
        if (idx > 0) {
          drawRule(c, rawLeft, cardsTopY, rawLeft, cardsTopY + cardH, '#D4CCBC', 1);
        }
        const padL = idx === 0 ? 0 : 18;
        const padR = idx === cols - 1 ? 0 : 18;
        const x0 = rawLeft + padL;
        const x1 = rawRight - padR;
        const innerW = Math.max(80, x1 - x0);

        const pct = Math.round((wins / Math.max(1, sourceLineup.length)) * 100);
        const statStr = `${wins} win${wins === 1 ? '' : 's'} · ${pct}%`;
        const statF = edFit(c, statStr, Math.floor(innerW * 0.48), edFont(BROADSHEET_SANS, 15, 600), 12);
        const statW = Math.ceil(edWidth(c, statStr, statF));
        const maxNameW = Math.max(50, innerW - statW - 10);
        const nameF = edFit(c, winner, maxNameW, edFont(BROADSHEET_SANS, 20, 700), 14.5);
        const nameDisp = edTruncate(c, winner, maxNameW, nameF);

        const nameH = edDrawLine(c, nameDisp, x0, cardsTopY + 2, nameF, 'left', BROADSHEET_COLORS.ink);
        const stBox = edMeasureBox(c, statStr, statF);
        edDrawLine(c, statStr, x1, cardsTopY + 2 + Math.max(0, Math.round((nameH - stBox.height) / 2)), statF, 'right', BROADSHEET_COLORS.muted);

        const barY = cardsTopY + nameH + 14;
        const barH = 6;
        c.save();
        c.fillStyle = '#E2DACB';
        c.fillRect(x0, barY, innerW, barH);
        const fillW = Math.max(8, Math.round((wins / Math.max(1, sourceLineup.length)) * innerW));
        c.fillStyle = idx === 0 ? BROADSHEET_COLORS.brick : BROADSHEET_COLORS.ink;
        c.fillRect(x0, barY, fillW, barH);
        c.restore();
      });
      finalBodyBottomY = Math.min(bodyBottomY, cardsTopY + cardH + 4);
    }
  } else {
    drawRule(c, dividerX, bodyTopY, dividerX, finalBodyBottomY, BROADSHEET_COLORS.ruleMid, 1.2);
  }

  // 6. Shared Soundtrack Footer
  const footer = drawBroadsheetSoundtrackFooter(c, {
    showMusic: Boolean(d.showMusic && d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `PLAY-DAY DIGEST · ${d.issueCode}`,
    footerTopY,
  });

  return buildDayDigestMetrics(
    'newspaper',
    visual.kind,
    [
      { name: 'masthead', top: 40, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 40 },
      { name: 'headline', top: masthead.headerBottomY + 20, bottom: headlineBottomY, height: headlineBottomY - (masthead.headerBottomY + 20) },
      { name: 'ribbon', top: ribbonY, bottom: ribbonBottom, height: ribbonH },
      { name: 'body', top: bodyTopY, bottom: finalBodyBottomY, height: finalBodyBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: visRect, frameRect: visRect },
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
