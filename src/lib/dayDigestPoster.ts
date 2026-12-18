import type { DayDigestData } from './dayDigestCard';
import type { Ink } from './shareCardPrint';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  buildDayDigestMetrics,
  buildMvpCameos,
  drawBlurredBackdrop,
  drawCoverInRect,
  drawDayGalleryCovers,
  drawDayMvpAvatarGroup,
  drawDayOfflinePlaques,
  drawDayPhotoFrame,
  drawDottedLeader,
  drawLinearFill,
  drawRadialFill,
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
  fillRoundedRect,
  fitCoverBox,
  resolveDayVisualKind,
  solveDayVerticalBudget,
  type BoxRect,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
  type LayoutSectionBox,
} from './dayDigestEditorial';

const BG = '#0B0D12';
const CARD = '#141923';
const CARD_ALT = 'rgba(255, 255, 255, 0.035)';
const BORDER = 'rgba(255, 255, 255, 0.11)';
const INK = '#F8FAFC';
const SUB_INK = '#CBD5E1';
const MUTED = '#94A3B8';
const DOT_COLOR = 'rgba(148, 163, 184, 0.36)';
const AMBER = '#F59E0B';
const AMBER_SOFT = 'rgba(245, 158, 11, 0.16)';
const AMBER_BORDER = 'rgba(245, 158, 11, 0.45)';
const GREEN = '#34D399';
const RED = '#F87171';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function drawAmberCrown(c: Ink, cx: number, baseY: number, scale = 0.85): void {
  c.save();
  c.fillStyle = AMBER;
  c.beginPath();
  c.moveTo(cx - 18 * scale, baseY);
  c.lineTo(cx - 22 * scale, baseY - 17 * scale);
  c.lineTo(cx - 8 * scale, baseY - 8 * scale);
  c.lineTo(cx, baseY - 22 * scale);
  c.lineTo(cx + 8 * scale, baseY - 8 * scale);
  c.lineTo(cx + 22 * scale, baseY - 17 * scale);
  c.lineTo(cx + 18 * scale, baseY);
  c.closePath();
  c.fill();
  c.restore();
}

function drawPosterMvpCard(
  c: Ink,
  d: DayDigestData,
  cameos: ReturnType<typeof buildMvpCameos>,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 14, CARD, AMBER_BORDER, 1.8);

  const padX = 20;
  const maxR = compact ? 32 : cameos.length === 2 ? 44 : 52;
  const avatarR = Math.min(maxR, Math.max(28, Math.floor((rect.h - 42) / 2)));
  const avatarSpan = cameos.length === 2 ? Math.round(avatarR * 2.55) : avatarR * 2;
  const gapAvatarText = 16;
  const textX = rect.x + padX + avatarSpan + gapAvatarText;
  const textW = Math.max(120, rect.x + rect.w - padX - textX);

  const labelF = edFont(MONO_FONT, 12, 700, false, 0.1);
  const labelB = edMeasureBox(c, d.mvpBox.label, labelF);

  let valF = edFont(DISPLAY_FONT, compact ? 25 : 29, 800);
  let valLines = edWrap(c, d.mvpBox.value, textW, valF, { maxLines: 2 });
  while (valLines.length > 1 && valF.size > 19 && edWidth(c, d.mvpBox.value, valF) > textW * 1.45) {
    valF = { ...valF, size: valF.size - 2 };
    valLines = edWrap(c, d.mvpBox.value, textW, valF, { maxLines: 2 });
  }
  const valM = edMeasureLines(c, valLines, valF, 1.15);

  const subF = edFont(BODY_FONT, 16, 600);
  const subLines = d.mvpBox.subtext ? edWrap(c, d.mvpBox.subtext, textW, subF, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subF, 1.24);

  const textTotalH = labelB.height + 8 + valM.height + (subLines.length > 0 ? 7 + subM.height : 0);
  const actualAvatarD = cameos.length === 2 ? Math.round(avatarR * 1.68) : avatarR * 2;
  const avatarBlockH = (d.mvpHonourees.length > 0 ? actualAvatarD + 16 : avatarR * 2);
  const contentH = Math.max(textTotalH, avatarBlockH);
  const padV = Math.max(12, Math.round((rect.h - contentH) / 2));

  const avatarCx = rect.x + padX + Math.round(avatarSpan / 2);
  const avatarCy = rect.y + Math.round(rect.h / 2) + (d.mvpHonourees.length > 0 ? 7 : 0);
  if (d.mvpHonourees.length > 0) {
    drawAmberCrown(c, avatarCx, avatarCy - avatarR - 5, 0.72);
  }
  drawDayMvpAvatarGroup(c, d, cameos, avatarCx, avatarCy, avatarR, {
    ringColor: AMBER,
    ringWidth: 3,
    bgColor: '#1E293B',
    textColor: INK,
    glowColor: 'rgba(245, 158, 11, 0.42)',
    glowBlur: 18,
    badgeBg: AMBER_SOFT,
    badgeText: AMBER,
  });

  const textTop = rect.y + Math.round((rect.h - textTotalH) / 2);
  edDrawLine(c, edTruncate(c, d.mvpBox.label, textW, labelF), textX, textTop, labelF, 'left', AMBER);
  let curY = textTop + labelB.height + 8;
  curY += edDrawLines(c, valLines, textX, curY, valF, 'left', INK, 1.15);
  if (subLines.length > 0) {
    edDrawLines(c, subLines, textX, curY + 6, subF, 'left', MUTED, 1.24);
  }

  return { padTop: padV, padBottom: Math.max(12, rect.h - padV - contentH) };
}

function drawPosterHighlightCard(
  c: Ink,
  d: DayDigestData,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 14, CARD, BORDER, 1.2);

  const padX = 22;
  const textW = rect.w - padX * 2;
  const labelF = edFont(MONO_FONT, 12, 700, false, 0.1);
  const labelB = edMeasureBox(c, d.highlightBox.label, labelF);

  let valF = edFont(DISPLAY_FONT, compact ? 24 : 28, 800);
  let valLines = edWrap(c, d.highlightBox.value, textW, valF, { maxLines: 2 });
  while (valLines.length > 1 && valF.size > 19 && edWidth(c, d.highlightBox.value, valF) > textW * 1.45) {
    valF = { ...valF, size: valF.size - 2 };
    valLines = edWrap(c, d.highlightBox.value, textW, valF, { maxLines: 2 });
  }
  const valM = edMeasureLines(c, valLines, valF, 1.15);

  const subF = edFont(BODY_FONT, 16, 600);
  const subLines = d.highlightBox.subtext ? edWrap(c, d.highlightBox.subtext, textW, subF, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subF, 1.24);

  const contentH = labelB.height + 10 + valM.height + (subLines.length > 0 ? 7 + subM.height : 0);
  const padV = Math.max(12, Math.round((rect.h - contentH) / 2));

  let curY = rect.y + padV;
  edDrawLine(c, edTruncate(c, d.highlightBox.label, textW, labelF), rect.x + padX, curY, labelF, 'left', AMBER);
  curY += labelB.height + 10;
  curY += edDrawLines(c, valLines, rect.x + padX, curY, valF, 'left', INK, 1.15);
  if (subLines.length > 0) {
    edDrawLines(c, subLines, rect.x + padX, curY + 7, subF, 'left', MUTED, 1.24);
  }

  return { padTop: padV, padBottom: Math.max(12, rect.h - padV - contentH) };
}

/** Style 3: Poster — Dark Obsidian Cinema Drama with Warm Amber Spotlight & Movie Credits Footer. */
export function drawDayDigestPoster(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  const visual = resolveDayVisualKind(d, assets);
  const cameos = buildMvpCameos(d, assets);
  const isInterlocking = visual.kind === 'interlocking';

  const ambientImg = visual.tablePhoto || visual.loadedCovers[0]?.image || null;
  if (ambientImg) {
    drawBlurredBackdrop(c, ambientImg, 0, 0, ED_W, 520, 0.20);
    drawLinearFill(c, 0, 0, ED_W, 520, [
      [0, 'rgba(11, 13, 18, 0.78)'],
      [0.62, 'rgba(11, 13, 18, 0.94)'],
      [1, BG],
    ]);
  }
  drawRadialFill(
    c,
    ED_W / 2,
    210,
    520,
    [
      [0, 'rgba(245, 158, 11, 0.14)'],
      [0.55, 'rgba(245, 158, 11, 0.04)'],
      [1, 'rgba(11, 13, 18, 0)'],
    ],
    { x: 0, y: 0, w: ED_W, h: 720 }
  );

  // ==================== A. CINEMA HEADER ====================
  const headTop = 28;
  const pillText = `PLAY-DAY DIGEST · ${d.issueNumber}`;
  const pillF = edFont(MONO_FONT, 12, 700, false, 0.1);
  const pillM = edMeasureBox(c, pillText, pillF);
  const pillW = Math.min(440, pillM.width + 28);
  const pillH = pillM.height + 12;
  fillRoundedRect(c, ED_W / 2 - pillW / 2, headTop, pillW, pillH, 999, AMBER_SOFT, AMBER_BORDER, 1.2);
  edDrawLine(c, edTruncate(c, pillText, pillW - 18, pillF), ED_W / 2, headTop + 6, pillF, 'center', AMBER);

  const kickerY = headTop + pillH + 10;
  const kickerF = edFont(MONO_FONT, 12, 600, false, 0.16);
  const kickerM = edMeasureBox(c, 'THE TABLE CHRONICLE', kickerF);
  edDrawLine(c, 'THE TABLE CHRONICLE', ED_W / 2, kickerY, kickerF, 'center', MUTED);

  const hlTop = kickerY + kickerM.height + 8;
  const isDense = d.lineup.length >= 4 || d.overflowCount > 0 || Boolean(d.customClosingNote);
  let hlSize = isDense ? 35 : 42;
  let hlFont = edFont(DISPLAY_FONT, hlSize, 900, false, 0.01);
  let hlLines = edWrap(c, d.headline.toUpperCase(), CW - 24, hlFont, { balanced: true, maxLines: 2 });
  while (hlLines.length > 2 && hlSize > 28) {
    hlSize -= 2;
    hlFont = edFont(DISPLAY_FONT, hlSize, 900, false, 0.01);
    hlLines = edWrap(c, d.headline.toUpperCase(), CW - 24, hlFont, { balanced: true, maxLines: 2 });
  }
  const hlM = edMeasureLines(c, hlLines, hlFont, 1.12);
  edDrawLines(c, hlLines, ED_W / 2, hlTop, hlFont, 'center', INK, 1.12);

  const subDateF = edFont(MONO_FONT, 12, 600, false, 0.08);
  const subDateText = edTruncate(c, d.datelineText, CW - 40, subDateF);
  const subDateM = edMeasureBox(c, subDateText, subDateF);
  const subDateTop = hlTop + hlM.height + 8;
  edDrawLine(c, subDateText, ED_W / 2, subDateTop, subDateF, 'center', SUB_INK);

  const headBottom = subDateTop + subDateM.height;

  // ==================== B. PASS-1 MEASURE LOWER PANELS ====================
  const showVitalsRow = d.lineup.length <= 3;
  const vitalsH = showVitalsRow ? 82 : 0;

  const rowCount = d.lineup.length;
  const baseRowStep = rowCount <= 2 ? 70 : rowCount === 3 ? 58 : rowCount === 4 ? 46 : 42;
  const lineupHeaderH = 44;
  const lineupPadBottom = 14;
  const overflowH = d.overflowCount > 0 ? 28 : 0;

  // Dedicated DISPATCH + optional CLOSING NOTE panel below LINEUP
  const commFont = edFont(BODY_FONT, isDense ? 19 : 24, 500);
  const commLines = edWrap(c, d.commentary, CW - 48, commFont, { maxLines: 3 });
  const commM = edMeasureLines(c, commLines, commFont, 1.34);

  const hasNote = Boolean(d.customClosingNote);
  const noteFont = edFont(BODY_FONT, 17, 600, true);
  const noteLines = d.customClosingNote
    ? edWrap(c, `“${d.customClosingNote}”`, CW - 48, noteFont, { maxLines: 2 })
    : [];
  const noteM = edMeasureLines(c, noteLines, noteFont, 1.28);
  const dispatchPadV = 20;
  const dispatchTagH = 22;
  const dispatchH =
    dispatchPadV * 2 +
    dispatchTagH +
    commM.height +
    (hasNote ? 18 + noteM.height : 0);

  const hasMusic = Boolean(d.showMusic && d.musicTitle);
  const footerH = hasMusic ? 96 : 78;

  const awardRowH = isInterlocking ? 0 : 120;
  const awardRowGap = isInterlocking ? 0 : 16;
  const stagePanelPad = isInterlocking ? 0 : 14;

  const numGaps = 4 + (showVitalsRow ? 1 : 0);
  const fixedNonVisualH =
    stagePanelPad * 2 +
    awardRowGap +
    awardRowH +
    vitalsH +
    (lineupHeaderH + rowCount * baseRowStep + overflowH + lineupPadBottom) +
    dispatchH +
    footerH;

  const budget = solveDayVerticalBudget({
    topY: headBottom,
    targetBottom: ED_H - 18,
    fixedNonVisualH,
    numGaps,
    minVisualH: isInterlocking ? 286 : 168,
    maxVisualH: isInterlocking ? 458 : 392,
    minGap: 20,
    maxGap: 32,
  });

  const gap = budget.gap;
  const rowStep = baseRowStep + (rowCount > 0 ? Math.min(18, Math.floor(budget.extraSlack / rowCount)) : 0);
  const lineupH = lineupHeaderH + rowCount * rowStep + overflowH + lineupPadBottom;

  // ==================== C. CENTER STAGE ====================
  const sections: LayoutSectionBox[] = [{ name: 'header', top: headTop, bottom: headBottom, height: headBottom - headTop }];
  const stageTop = headBottom + gap;
  const visualH = budget.visualH;

  let mvpAudit = { padTop: 16, padBottom: 16 };
  let highAudit = { padTop: 16, padBottom: 16 };
  let coverAudit: DayDigestLayoutMetrics['coverAudit'];
  let interlockingAudit: DayDigestLayoutMetrics['interlocking'];
  let stageBottom = stageTop;

  if (isInterlocking) {
    const coverImg = visual.loadedCovers[0].image;
    const leftW = 416;
    const colGap = 24;
    const rightW = CW - leftW - colGap;
    const rightX = PAD_X + leftW + colGap;

    const colTop = stageTop;
    const colBottom = colTop + visualH;

    const imgRect = fitCoverBox(coverImg, PAD_X + 4, colTop + 4, leftW - 8, visualH - 8, { x: 'center', y: 'center' });
    const frameRect = drawCoverInRect(c, coverImg, imgRect, false, {
      borderRadius: 12,
      borderColor: AMBER_BORDER,
      borderWidth: 2.5,
      padding: 4,
      bgColor: CARD,
      shadowColor: 'rgba(245, 158, 11, 0.25)',
      shadowBlur: 24,
    });

    const cardGap = 12;
    if (visualH >= 340) {
      const mvpH = Math.min(156, Math.round((visualH - cardGap * 2) * 0.41));
      const highH = Math.min(130, Math.round((visualH - cardGap * 2) * 0.34));
      const rosterH = visualH - cardGap * 2 - mvpH - highH;
      mvpAudit = drawPosterMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, mvpH < 152);
      highAudit = drawPosterHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, highH < 130);
      const ryRoster = colTop + mvpH + cardGap + highH + cardGap;
      fillRoundedRect(c, rightX, ryRoster, rightW, rosterH, 14, CARD, BORDER, 1.2);
      const rLabF = edFont(MONO_FONT, 11, 700, false, 0.1);
      const rValStr = d.uniquePlayerNames.join(' · ') || 'The Table';
      const rValF = edFit(c, rValStr, rightW - 44, edFont(BODY_FONT, 16, 600), 12);
      const rLabB = edMeasureBox(c, 'AT THE TABLE', rLabF);
      const rValB = edMeasureBox(c, rValStr, rValF);
      const rPad = Math.max(10, Math.round((rosterH - (rLabB.height + 6 + rValB.height)) / 2));
      edDrawLine(c, `AT THE TABLE · ${d.uniquePlayersCount}P`, rightX + 20, ryRoster + rPad, rLabF, 'left', AMBER);
      edDrawLine(
        c,
        edTruncate(c, rValStr, rightW - 40, rValF),
        rightX + 20,
        ryRoster + rPad + rLabB.height + 6,
        rValF,
        'left',
        INK
      );
    } else {
      const mvpH = Math.round((visualH - cardGap) * 0.56);
      const highH = visualH - cardGap - mvpH;
      mvpAudit = drawPosterMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, visualH < 325);
      highAudit = drawPosterHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, visualH < 325);
    }

    coverAudit = {
      imageRect: imgRect,
      frameRect,
      leftColTop: colTop,
      leftColBottom: colBottom,
      rightColTop: colTop,
      rightColBottom: colBottom,
    };
    interlockingAudit = { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom };
    stageBottom = colBottom;
  } else {
    const outerFrameH = visualH + stagePanelPad * 2;
    fillRoundedRect(c, PAD_X, stageTop, CW, outerFrameH, 16, CARD, BORDER, 1.2);
    const innerBounds: BoxRect = {
      x: PAD_X + stagePanelPad,
      y: stageTop + stagePanelPad,
      w: CW - stagePanelPad * 2,
      h: visualH,
    };

    if (visual.kind === 'photo' && visual.tablePhoto) {
      const { imageRect, outerRect } = drawDayPhotoFrame(c, visual.tablePhoto, innerBounds, {
        borderRadius: 10,
        borderColor: AMBER_BORDER,
        borderWidth: 2,
        padding: 3,
        bgColor: BG,
      });
      coverAudit = { imageRect, frameRect: outerRect };
    } else if (visual.kind === 'gallery') {
      const drawn = drawDayGalleryCovers(c, visual.loadedCovers, innerBounds, {
        borderRadius: 8,
        borderColor: AMBER_BORDER,
        borderWidth: 2,
        padding: 3,
        bgColor: BG,
        shadowColor: 'rgba(0,0,0,0.45)',
        shadowBlur: 14,
      });
      if (drawn[0]) {
        coverAudit = { imageRect: drawn[0].imageRect, frameRect: drawn[0].outerRect };
      }
    } else {
      drawDayOfflinePlaques(c, d, innerBounds, {
        cardBg: '#0E131D',
        borderColor: AMBER_BORDER,
        tagColor: AMBER,
        titleColor: INK,
        radius: 10,
      });
    }

    const awardTop = stageTop + outerFrameH + awardRowGap;
    const cardGap = 16;
    const cardW = Math.round((CW - cardGap) / 2);
    mvpAudit = drawPosterMvpCard(c, d, cameos, { x: PAD_X, y: awardTop, w: cardW, h: awardRowH }, false);
    highAudit = drawPosterHighlightCard(c, d, { x: PAD_X + cardW + cardGap, y: awardTop, w: CW - cardW - cardGap, h: awardRowH }, false);
    stageBottom = awardTop + awardRowH;
  }

  sections.push({ name: 'stage', top: stageTop, bottom: stageBottom, height: stageBottom - stageTop });
  let cursorY = stageBottom;

  // ==================== D. OPTIONAL CREDITS VITALS PILL ROW (SPARSE) ====================
  if (showVitalsRow) {
    const vTop = cursorY + gap;
    const items = [
      { label: 'PLAYS', value: `${d.totalGames}` },
      { label: 'TITLES', value: `${d.uniqueGamesCount}` },
      { label: 'DURATION', value: d.durationFormatted || `${d.uniquePlayersCount} PLAYERS` },
      { label: 'VENUE', value: d.primaryLocation || 'THE TABLE' },
    ];
    const colGap = 12;
    const colW = Math.floor((CW - colGap * 3) / 4);
    items.forEach((it, idx) => {
      const ix = PAD_X + idx * (colW + colGap);
      fillRoundedRect(c, ix, vTop, colW, vitalsH, 10, CARD, BORDER, 1);
      const lF = edFont(MONO_FONT, 11, 700, false, 0.1);
      const vF = edFit(c, it.value, colW - 20, edFont(DISPLAY_FONT, 18, 800), 12);
      const lB = edMeasureBox(c, it.label, lF);
      const vB = edMeasureBox(c, it.value, vF);
      const ty = vTop + Math.round((vitalsH - (lB.height + 4 + vB.height)) / 2);
      edDrawLine(c, it.label, ix + colW / 2, ty, lF, 'center', AMBER);
      edDrawLine(c, edTruncate(c, it.value, colW - 20, vF), ix + colW / 2, ty + lB.height + 4, vF, 'center', INK);
    });
    const vBottom = vTop + vitalsH;
    sections.push({ name: 'vitals', top: vTop, bottom: vBottom, height: vitalsH });
    cursorY = vBottom;
  }

  // ==================== E. TABLE LINEUP GLASS PANEL ====================
  const lineupTop = cursorY + gap;
  const lineupBottom = lineupTop + lineupH;
  fillRoundedRect(c, PAD_X, lineupTop, CW, lineupH, 14, CARD, BORDER, 1.2);

  const lTagF = edFont(MONO_FONT, 13, 700, false, 0.1);
  const lCountF = edFont(MONO_FONT, 12, 600, false, 0.08);
  edDrawLine(c, 'TABLE LINEUP', PAD_X + 20, lineupTop + 14, lTagF, 'left', AMBER);
  edDrawLine(c, `${d.totalGames} PLAYS`, ED_W - PAD_X - 20, lineupTop + 15, lCountF, 'right', MUTED);
  drawRule(c, PAD_X + 20, lineupTop + 38, ED_W - PAD_X - 20, lineupTop + 38, BORDER, 1);

  let ry = lineupTop + lineupHeaderH;
  const idxF = edFont(MONO_FONT, 14, 700);
  const gameF = edFont(BODY_FONT, rowStep >= 50 ? 18 : 16, 700);
  const winF = edFont(BODY_FONT, rowStep >= 50 ? 17 : 15, 700);
  const sumF = edFont(MONO_FONT, 13, 600);

  d.lineup.forEach((item, idx) => {
    fillRoundedRect(c, PAD_X + 16, ry + 3, CW - 32, rowStep - 6, 8, CARD_ALT);

    const numStr = String(idx + 1).padStart(2, '0');
    const numB = edMeasureBox(c, numStr, idxF);
    edDrawLine(c, numStr, PAD_X + 28, ry + Math.round((rowStep - numB.height) / 2), idxF, 'left', AMBER);

    let rightX = ED_W - PAD_X - 28;
    let rightLeftEdge = rightX;
    if (item.summaryLabel) {
      const sB = edMeasureBox(c, item.summaryLabel, sumF);
      edDrawLine(c, item.summaryLabel, rightX, ry + Math.round((rowStep - sB.height) / 2), sumF, 'right', MUTED);
      rightX -= sB.width + 12;
      rightLeftEdge = rightX;
    }

    const dispWin = edTruncate(c, item.winnerLabel, Math.round(CW * 0.28), winF);
    const wB = edMeasureBox(c, dispWin, winF);
    const wColor = item.isCoop ? (item.winnerLabel === 'Co-op Won' ? GREEN : RED) : INK;
    edDrawLine(c, dispWin, rightX, ry + Math.round((rowStep - wB.height) / 2), winF, 'right', wColor);
    rightLeftEdge = rightX - wB.width;

    const gLeft = PAD_X + 60;
    const maxGW = Math.max(120, rightLeftEdge - gLeft - 36);
    const dispGame = edTruncate(c, item.gameName, maxGW, gameF);
    const gB = edMeasureBox(c, dispGame, gameF);
    const gTop = ry + Math.round((rowStep - gB.height) / 2);
    edDrawLine(c, dispGame, gLeft, gTop, gameF, 'left', INK);

    drawDottedLeader(c, gLeft + gB.width, rightLeftEdge, gTop + gB.ascent - 3, DOT_COLOR, 10, 1.4);
    ry += rowStep;
  });

  if (d.overflowCount > 0) {
    const moreText = `+${d.overflowCount} more ${d.overflowCount === 1 ? 'game' : 'games'} logged`;
    edDrawLine(c, moreText, ED_W / 2, ry + 4, edFont(BODY_FONT, 14, 700, true), 'center', AMBER);
  }

  sections.push({ name: 'lineup', top: lineupTop, bottom: lineupBottom, height: lineupH });
  cursorY = lineupBottom;

  // ==================== F. DISPATCH & OPTIONAL CLOSING NOTE ====================
  const dispTop = cursorY + gap;
  const dispBottom = dispTop + dispatchH;
  fillRoundedRect(c, PAD_X, dispTop, CW, dispatchH, 12, CARD, hasNote ? AMBER_BORDER : BORDER, 1.1);
  const dTagF = edFont(MONO_FONT, 11, 700, false, 0.12);
  edDrawLine(c, hasNote ? 'DISPATCH & CLOSING NOTE' : 'TABLE DISPATCH', PAD_X + 24, dispTop + dispatchPadV, dTagF, 'left', AMBER);
  let dy = dispTop + dispatchPadV + dispatchTagH;
  dy += edDrawLines(c, commLines, PAD_X + 24, dy, commFont, 'left', SUB_INK, 1.34);
  if (hasNote) {
    drawRule(c, PAD_X + 24, dy + 8, ED_W - PAD_X - 24, dy + 8, BORDER, 1);
    edDrawLines(c, noteLines, PAD_X + 24, dy + 16, noteFont, 'left', INK, 1.28);
  }
  sections.push({ name: 'dispatch', top: dispTop, bottom: dispBottom, height: dispatchH });
  cursorY = dispBottom;

  // ==================== G. MOVIE CREDITS FOOTER ====================
  const footerTop = cursorY + gap;
  const footerBottom = footerTop + footerH;
  drawRule(c, PAD_X + 60, footerTop, ED_W - PAD_X - 60, footerTop, BORDER, 1);

  let fy = footerTop + 16;
  if (hasMusic) {
    const sTagF = edFont(MONO_FONT, 11, 700, false, 0.14);
    edDrawLine(c, 'SOUNDTRACK', ED_W / 2, fy, sTagF, 'center', AMBER);
    fy += 18;
    const trackStr = d.musicQuote
      ? `“${d.musicQuote}” — ${d.musicArtist} (“${d.musicTitle}”)`
      : `“${d.musicTitle}” — ${d.musicArtist}`;
    const trF = edFit(c, trackStr, CW - 40, edFont(BODY_FONT, 17, 600, true), 12);
    const dispTr = edTruncate(c, trackStr, CW - 40, trF);
    const trM = edMeasureBox(c, dispTr, trF);
    edDrawLine(c, dispTr, ED_W / 2, fy, trF, 'center', INK);
    fy += trM.height + 10;
  }

  const dateF = edFit(c, d.datelineText, CW - 40, edFont(MONO_FONT, 12, 600, false, 0.08), 10);
  const dateM = edMeasureBox(c, d.datelineText, dateF);
  edDrawLine(c, edTruncate(c, d.datelineText, CW - 40, dateF), ED_W / 2, fy, dateF, 'center', MUTED);
  fy += dateM.height + 6;
  edDrawLine(c, 'BOARDGAME VAULT // THE TABLE CHRONICLE', ED_W / 2, fy, edFont(MONO_FONT, 11, 700, false, 0.14), 'center', 'rgba(148, 163, 184, 0.65)');

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerH });

  return buildDayDigestMetrics(
    'poster',
    visual.kind,
    sections,
    {
      mvpCard: mvpAudit,
      highlightCard: highAudit,
      dispatch: { padTop: dispatchPadV, padBottom: dispatchPadV },
    },
    coverAudit,
    { interlocking: interlockingAudit }
  );
}
