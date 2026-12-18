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
  drawDayGalleryCovers,
  drawDayMvpAvatarGroup,
  drawDayOfflinePlaques,
  drawDayPhotoFrame,
  drawRule,
  drawVinylAndEqualizer,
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
  drawCoverInRect,
  resolveDayVisualKind,
  solveDayVerticalBudget,
  type BoxRect,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
  type LayoutSectionBox,
} from './dayDigestEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const EMERALD_DARK = '#0D2B24';
const EMERALD_BORDER = '#255B4D';
const CORAL = '#E8503A';
const CORAL_SOFT = '#FFF1EE';
const CORAL_BORDER = '#F8CFC7';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const ROW_BORDER = '#D4DDD9';
const FOOTER_RULE = '#E4EAE7';
const MINT = '#A7C4BC';
const GREEN = '#166534';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

interface AwardTextMeasure {
  labelFont: ReturnType<typeof edFont>;
  labelBox: { width: number; height: number };
  valFont: ReturnType<typeof edFont>;
  valLines: string[];
  valM: ReturnType<typeof edMeasureLines>;
  subFont: ReturnType<typeof edFont>;
  subLines: string[];
  subM: ReturnType<typeof edMeasureLines>;
  totalTextH: number;
}

function measureAwardContent(
  c: Ink,
  box: DayDigestData['mvpBox'],
  textW: number,
  maxValLines = 2,
  valSizeStart = 30
): AwardTextMeasure {
  const labelFont = edFont(MONO_FONT, 12, 700, false, 0.09);
  const labelBox = edMeasureBox(c, box.label, labelFont);

  let valFont = edFont(DISPLAY_FONT, valSizeStart, 800);
  let valLines = edWrap(c, box.value, textW, valFont, { maxLines: maxValLines });
  while (valLines.length > 1 && valFont.size > 20 && edWidth(c, box.value, valFont) > textW * 1.45) {
    valFont = { ...valFont, size: valFont.size - 2 };
    valLines = edWrap(c, box.value, textW, valFont, { maxLines: maxValLines });
  }
  const valM = edMeasureLines(c, valLines, valFont, 1.15);

  const subFont = edFont(BODY_FONT, 17, 600);
  const subLines = box.subtext ? edWrap(c, box.subtext, textW, subFont, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subFont, 1.24);

  const totalTextH = labelBox.height + 10 + valM.height + (subLines.length > 0 ? 8 + subM.height : 0);
  return { labelFont, labelBox, valFont, valLines, valM, subFont, subLines, subM, totalTextH };
}

function drawMagazineMvpCard(
  c: Ink,
  d: DayDigestData,
  cameos: ReturnType<typeof buildMvpCameos>,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 14, BG);

  const padX = 20;
  const maxR = compact ? 34 : cameos.length === 2 ? 46 : 56;
  const avatarR = Math.min(maxR, Math.max(30, Math.floor((rect.h - 32) / 2)));
  const avatarSpan = cameos.length === 2 ? Math.round(avatarR * 2.55) : avatarR * 2;
  const gapAvatarText = 16;
  const textX = rect.x + padX + avatarSpan + gapAvatarText;
  const textW = Math.max(120, rect.x + rect.w - padX - textX);

  const tm = measureAwardContent(c, d.mvpBox, textW, 2, compact ? 25 : 30);
  const actualAvatarH = cameos.length === 2 ? Math.round(avatarR * 1.68) : avatarR * 2;
  const contentH = Math.max(d.mvpHonourees.length > 0 ? actualAvatarH : avatarR * 2, tm.totalTextH);
  const padV = Math.max(12, Math.round((rect.h - contentH) / 2));

  const avatarCx = rect.x + padX + Math.round(avatarSpan / 2);
  const avatarCy = rect.y + Math.round(rect.h / 2);
  drawDayMvpAvatarGroup(c, d, cameos, avatarCx, avatarCy, avatarR, {
    ringColor: CORAL,
    ringWidth: 3,
    bgColor: EMERALD,
    textColor: '#FFFFFF',
    badgeBg: CARD_BG,
    badgeText: EMERALD,
  });

  const textTop = rect.y + Math.round((rect.h - tm.totalTextH) / 2);
  const pillW = Math.min(textW, tm.labelBox.width + 18);
  fillRoundedRect(c, textX, textTop, pillW, tm.labelBox.height + 8, 6, CORAL_SOFT, CORAL_BORDER, 1);
  edDrawLine(c, edTruncate(c, d.mvpBox.label, textW - 14, tm.labelFont), textX + 9, textTop + 4, tm.labelFont, 'left', CORAL);

  let curY = textTop + tm.labelBox.height + 14;
  curY += edDrawLines(c, tm.valLines, textX, curY, tm.valFont, 'left', INK, 1.15);
  if (tm.subLines.length > 0) {
    edDrawLines(c, tm.subLines, textX, curY + 6, tm.subFont, 'left', MUTED, 1.24);
  }

  return { padTop: padV, padBottom: Math.max(12, rect.h - padV - contentH) };
}

function drawMagazineHighlightCard(
  c: Ink,
  d: DayDigestData,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 14, BG);
  const padX = 22;
  const textW = rect.w - padX * 2;
  const tm = measureAwardContent(c, d.highlightBox, textW, 2, compact ? 24 : 29);
  const contentH = tm.totalTextH + 6;
  const padV = Math.max(12, Math.round((rect.h - contentH) / 2));

  const pillW = Math.min(textW, tm.labelBox.width + 18);
  const pillTop = rect.y + padV;
  fillRoundedRect(c, rect.x + padX, pillTop, pillW, tm.labelBox.height + 8, 6, '#EAF3F0');
  edDrawLine(
    c,
    edTruncate(c, d.highlightBox.label, textW - 14, tm.labelFont),
    rect.x + padX + 9,
    pillTop + 4,
    tm.labelFont,
    'left',
    EMERALD
  );

  let curY = pillTop + tm.labelBox.height + 14;
  curY += edDrawLines(c, tm.valLines, rect.x + padX, curY, tm.valFont, 'left', INK, 1.15);
  if (tm.subLines.length > 0) {
    edDrawLines(c, tm.subLines, rect.x + padX, curY + 6, tm.subFont, 'left', MUTED, 1.24);
  }

  return { padTop: padV, padBottom: Math.max(12, rect.h - padV - contentH) };
}

/** Style 2: Magazine — High-contrast Emerald & White Glossy Editorial with 2-Pass Adaptive Solver. */
export function drawDayDigestMagazine(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  const visual = resolveDayVisualKind(d, assets);
  const cameos = buildMvpCameos(d, assets);
  const isInterlocking = visual.kind === 'interlocking';

  // ==================== A. MASTHEAD ("TABLETOP") ====================
  const mastTop = 24;
  let mastSize = 166;
  let mastF = edFont(DISPLAY_FONT, mastSize, 900, false, 0.02);
  while (mastSize > 118 && edWidth(c, 'TABLETOP', mastF) > 940) {
    mastSize -= 2;
    mastF = edFont(DISPLAY_FONT, mastSize, 900, false, 0.02);
  }
  const mastBox = edMeasureBox(c, 'TABLETOP', mastF);
  edDrawLine(c, 'TABLETOP', ED_W / 2, mastTop, mastF, 'center', INK);

  const metaY = mastTop + mastBox.height + 10;
  const pillFont = edFont(MONO_FONT, 12, 700, false, 0.08);
  const pillLabel = `DAY DIGEST · ${d.dateFormatted.toUpperCase()}`;
  const pillM = edMeasureBox(c, pillLabel, pillFont);
  const pillW = Math.min(420, pillM.width + 24);
  const pillH = pillM.height + 12;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 6, CORAL);
  edDrawLine(c, edTruncate(c, pillLabel, pillW - 16, pillFont), PAD_X + 12, metaY + 6, pillFont, 'left', '#FFFFFF');

  const metaParts = [
    `${d.totalGames} PLAYS`,
    d.durationFormatted ? d.durationFormatted.toUpperCase() : undefined,
    `${d.uniquePlayersCount}P`,
    d.primaryLocation ? d.primaryLocation.toUpperCase() : undefined,
  ].filter(Boolean);
  const metaText = metaParts.join(' · ');
  const metaMaxW = Math.max(180, CW - pillW - 18);
  const metaF = edFit(c, metaText, metaMaxW, edFont(MONO_FONT, 13, 600, false, 0.06), 10);
  const metaBox = edMeasureBox(c, metaText, metaF);
  edDrawLine(
    c,
    edTruncate(c, metaText, metaMaxW, metaF),
    ED_W - PAD_X,
    metaY + Math.round((pillH - metaBox.height) / 2),
    metaF,
    'right',
    MUTED
  );

  const mastBottom = metaY + pillH;

  // ==================== B. PASS-1 MEASURE LOWER SECTIONS ====================
  const isDenseLineup = d.lineup.length >= 4 || d.overflowCount > 0 || Boolean(d.customClosingNote);
  const showVitalsStrip = d.lineup.length <= 3 && !d.customClosingNote;

  let hlSize = d.lineup.length >= 5 ? 35 : 40;
  let hlFont = edFont(DISPLAY_FONT, hlSize, 800);
  let hlLines = edWrap(c, d.headline, CW, hlFont, { balanced: true, maxLines: 2 });
  while (hlLines.length > 2 && hlSize > 28) {
    hlSize -= 2;
    hlFont = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, CW, hlFont, { balanced: true, maxLines: 2 });
  }
  const hlM = edMeasureLines(c, hlLines, hlFont, 1.15);

  const bandPadTop = 22;
  const bandPadBottom = 22;
  const bandHeadGap = 16;

  // Commentary + optional Closing Note
  const noteLen = d.customClosingNote?.length ?? 0;
  const commFontSize = isDenseLineup ? (noteLen > 0 ? 20 : 22) : 25;
  const commFont = edFont(BODY_FONT, commFontSize, 500);
  const commLines = edWrap(c, d.commentary, CW - 28, commFont, { maxLines: 3 });
  const commM = edMeasureLines(c, commLines, commFont, 1.36);

  const noteFont = edFont(BODY_FONT, isDenseLineup ? 18 : 20, 600, true);
  const noteLines = d.customClosingNote
    ? edWrap(c, `“${d.customClosingNote}”`, CW - 28, noteFont, { maxLines: 2 })
    : [];
  const noteM = edMeasureLines(c, noteLines, noteFont, 1.3);
  const dispatchPadV = 6;
  const dispatchH =
    dispatchPadV * 2 +
    commM.height +
    (noteLines.length > 0 ? 18 + noteM.height : 0);

  // Vitals strip (when sparse 2-3 game day)
  const vitalsStripH = showVitalsStrip ? 74 : 0;

  // Lineup height
  const rowCount = d.lineup.length;
  const baseRowStep = rowCount <= 2 ? 60 : rowCount === 3 ? 54 : rowCount === 4 ? 48 : 44;
  const lineupHeaderH = 28;
  const overflowRowH = d.overflowCount > 0 ? 26 : 0;
  const lineupH = lineupHeaderH + rowCount * baseRowStep + overflowRowH;

  // Footer height (Soundtrack OR crisp Colophon when showMusic === false)
  const hasMusic = Boolean(d.showMusic && d.musicTitle);
  const footerH = hasMusic ? 68 : 48;

  const awardRowH = isInterlocking ? 0 : 134;
  const awardRowGap = isInterlocking ? 0 : 16;

  const numGaps = showVitalsStrip ? 5 : 4;
  const fixedNonVisualH =
    bandPadTop +
    hlM.height +
    bandHeadGap +
    awardRowGap +
    awardRowH +
    bandPadBottom +
    vitalsStripH +
    lineupH +
    dispatchH +
    footerH;

  const budget = solveDayVerticalBudget({
    topY: mastBottom,
    targetBottom: ED_H - 18,
    fixedNonVisualH,
    numGaps,
    minVisualH: isInterlocking ? 290 : 176,
    maxVisualH: isInterlocking ? 436 : 364,
    minGap: 20,
    maxGap: 32,
  });

  const gap = budget.gap;
  const rowStep = baseRowStep + (rowCount > 0 ? Math.min(14, Math.floor(budget.extraSlack / rowCount)) : 0);
  const actualLineupH = lineupHeaderH + rowCount * rowStep + overflowRowH;

  // ==================== C. EMERALD FEATURE BAND ====================
  const sections: LayoutSectionBox[] = [{ name: 'masthead', top: mastTop, bottom: mastBottom, height: mastBottom - mastTop }];

  const bandTop = mastBottom + gap;
  const stageAreaH = budget.visualH;
  const bandContentH =
    bandPadTop +
    hlM.height +
    bandHeadGap +
    stageAreaH +
    (isInterlocking ? 0 : awardRowGap + awardRowH) +
    bandPadBottom;
  const bandBottom = bandTop + bandContentH;

  c.fillStyle = EMERALD;
  c.fillRect(0, bandTop, ED_W, bandContentH);

  edDrawLines(c, hlLines, PAD_X, bandTop + bandPadTop, hlFont, 'left', '#FFFFFF', 1.15);
  const stageTop = bandTop + bandPadTop + hlM.height + bandHeadGap;

  let mvpAudit = { padTop: 18, padBottom: 18 };
  let highAudit = { padTop: 18, padBottom: 18 };
  let coverAudit: DayDigestLayoutMetrics['coverAudit'];
  let interlockingAudit: DayDigestLayoutMetrics['interlocking'];

  if (isInterlocking) {
    const coverImg = visual.loadedCovers[0].image;
    const leftW = 416;
    const colGap = 24;
    const rightW = CW - leftW - colGap;
    const rightX = PAD_X + leftW + colGap;

    const colTop = stageTop;
    const colBottom = colTop + stageAreaH;

    // Fit cover tightly with 6px white frame inside left column
    const imgRect = fitCoverBox(coverImg, PAD_X + 6, colTop + 6, leftW - 12, stageAreaH - 12, { x: 'center', y: 'center' });
    const frameRect = drawCoverInRect(c, coverImg, imgRect, false, {
      borderRadius: 10,
      borderColor: '#FFFFFF',
      borderWidth: 6,
      padding: 6,
      bgColor: '#FFFFFF',
      shadowColor: 'rgba(0,0,0,0.28)',
      shadowBlur: 18,
    });

    const cardGap = 12;
    if (stageAreaH >= 340) {
      const mvpH = Math.min(156, Math.round((stageAreaH - cardGap * 2) * 0.41));
      const highH = Math.min(130, Math.round((stageAreaH - cardGap * 2) * 0.34));
      const rosterH = stageAreaH - cardGap * 2 - mvpH - highH;
      mvpAudit = drawMagazineMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, mvpH < 152);
      highAudit = drawMagazineHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, highH < 130);
      const ryRoster = colTop + mvpH + cardGap + highH + cardGap;
      fillRoundedRect(c, rightX, ryRoster, rightW, rosterH, 14, BG);
      const rLabF = edFont(MONO_FONT, 11, 700, false, 0.09);
      const rValF = edFit(c, d.uniquePlayerNames.join(' · ') || 'The Table', rightW - 44, edFont(BODY_FONT, 16, 700), 12);
      const rLabB = edMeasureBox(c, 'AT THE TABLE', rLabF);
      const rValB = edMeasureBox(c, d.uniquePlayerNames.join(' · ') || 'The Table', rValF);
      const rPad = Math.max(10, Math.round((rosterH - (rLabB.height + 6 + rValB.height)) / 2));
      edDrawLine(c, `AT THE TABLE · ${d.uniquePlayersCount}P`, rightX + 20, ryRoster + rPad, rLabF, 'left', CORAL);
      edDrawLine(
        c,
        edTruncate(c, d.uniquePlayerNames.join(' · ') || 'The Table', rightW - 40, rValF),
        rightX + 20,
        ryRoster + rPad + rLabB.height + 6,
        rValF,
        'left',
        INK
      );
    } else {
      const mvpH = Math.round((stageAreaH - cardGap) * 0.54);
      const highH = stageAreaH - cardGap - mvpH;
      mvpAudit = drawMagazineMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, stageAreaH < 320);
      highAudit = drawMagazineHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, stageAreaH < 320);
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
  } else {
    const visualBounds: BoxRect = { x: PAD_X, y: stageTop, w: CW, h: stageAreaH };
    if (visual.kind === 'photo' && visual.tablePhoto) {
      const { imageRect, outerRect } = drawDayPhotoFrame(c, visual.tablePhoto, visualBounds, {
        borderRadius: 10,
        borderColor: '#FFFFFF',
        borderWidth: 5,
        padding: 5,
        bgColor: '#FFFFFF',
        shadowColor: 'rgba(0,0,0,0.28)',
        shadowBlur: 16,
      });
      coverAudit = { imageRect, frameRect: outerRect };
    } else if (visual.kind === 'gallery') {
      const drawn = drawDayGalleryCovers(c, visual.loadedCovers, visualBounds, {
        borderRadius: 8,
        borderColor: '#FFFFFF',
        borderWidth: 4,
        padding: 4,
        bgColor: '#FFFFFF',
        shadowColor: 'rgba(0,0,0,0.25)',
        shadowBlur: 14,
      });
      if (drawn[0]) {
        coverAudit = { imageRect: drawn[0].imageRect, frameRect: drawn[0].outerRect };
      }
    } else {
      drawDayOfflinePlaques(c, d, visualBounds, {
        cardBg: EMERALD_DARK,
        borderColor: EMERALD_BORDER,
        tagColor: MINT,
        titleColor: '#FFFFFF',
        radius: 12,
      });
    }

    const awardTop = stageTop + stageAreaH + awardRowGap;
    const cardGap = 16;
    const cardW = Math.round((CW - cardGap) / 2);
    mvpAudit = drawMagazineMvpCard(c, d, cameos, { x: PAD_X, y: awardTop, w: cardW, h: awardRowH }, false);
    highAudit = drawMagazineHighlightCard(c, d, { x: PAD_X + cardW + cardGap, y: awardTop, w: CW - cardW - cardGap, h: awardRowH }, false);
  }

  sections.push({ name: 'feature', top: bandTop, bottom: bandBottom, height: bandContentH });
  let cursorY = bandBottom;

  // ==================== D. OPTIONAL DAY AT A GLANCE STRIP (SPARSE DAYS) ====================
  if (showVitalsStrip) {
    const vitalsTop = cursorY + gap;
    const tiles = [
      { label: 'TOTAL PLAYS', value: `${d.totalGames}` },
      { label: 'UNIQUE BOXES', value: `${d.uniqueGamesCount}` },
      { label: 'TIME AT TABLE', value: d.durationFormatted || `${d.uniquePlayersCount} PLAYERS` },
      { label: d.primaryLocation ? 'VENUE' : 'PLAYERS', value: d.primaryLocation || `${d.uniquePlayersCount}` },
    ];
    const tileGap = 12;
    const tileW = Math.floor((CW - tileGap * 3) / 4);
    tiles.forEach((tile, idx) => {
      const tx = PAD_X + idx * (tileW + tileGap);
      fillRoundedRect(c, tx, vitalsTop, tileW, vitalsStripH, 10, CARD_BG, ROW_BORDER, 1.2);
      const lF = edFont(MONO_FONT, 11, 700, false, 0.08);
      const vF = edFit(c, tile.value, tileW - 20, edFont(DISPLAY_FONT, 22, 800), 14);
      const lB = edMeasureBox(c, tile.label, lF);
      const vB = edMeasureBox(c, tile.value, vF);
      const innerH = lB.height + 6 + vB.height;
      const ty = vitalsTop + Math.round((vitalsStripH - innerH) / 2);
      edDrawLine(c, tile.label, tx + 14, ty, lF, 'left', MUTED);
      edDrawLine(c, edTruncate(c, tile.value, tileW - 24, vF), tx + 14, ty + lB.height + 6, vF, 'left', EMERALD);
    });
    const vitalsBottom = vitalsTop + vitalsStripH;
    sections.push({ name: 'vitals', top: vitalsTop, bottom: vitalsBottom, height: vitalsStripH });
    cursorY = vitalsBottom;
  }

  // ==================== E. TABLE LINEUP ====================
  const lineupTop = cursorY + gap;
  const headerTagF = edFont(MONO_FONT, 13, 700, false, 0.09);
  const countTagF = edFont(MONO_FONT, 12, 600, false, 0.06);
  edDrawLine(c, 'TABLE LINEUP', PAD_X, lineupTop, headerTagF, 'left', EMERALD);
  edDrawLine(c, `${d.totalGames} GAMES LOGGED`, ED_W - PAD_X, lineupTop + 1, countTagF, 'right', MUTED);

  let ry = lineupTop + lineupHeaderH;
  const rowTextSize = rowStep >= 54 ? 19 : 17;
  const idxF = edFont(MONO_FONT, 14, 700);
  const gameF = edFont(BODY_FONT, rowTextSize, 700);
  const winF = edFont(BODY_FONT, rowTextSize - 1, 700);
  const sumF = edFont(MONO_FONT, 13, 600);

  d.lineup.forEach((item, idx) => {
    const rowBg = idx % 2 === 0 ? CARD_BG : BG;
    fillRoundedRect(c, PAD_X, ry + 2, CW, rowStep - 4, 8, rowBg, ROW_BORDER, 1);

    const numStr = String(idx + 1).padStart(2, '0');
    const numBox = edMeasureBox(c, numStr, idxF);
    edDrawLine(c, numStr, PAD_X + 14, ry + Math.round((rowStep - numBox.height) / 2), idxF, 'left', CORAL);

    let rightCursor = ED_W - PAD_X - 14;
    if (item.summaryLabel) {
      const sM = edMeasureBox(c, item.summaryLabel, sumF);
      const pillW = Math.min(130, sM.width + 18);
      const pillH = Math.min(rowStep - 14, sM.height + 8);
      fillRoundedRect(c, rightCursor - pillW, ry + Math.round((rowStep - pillH) / 2), pillW, pillH, 6, '#E8EFEC');
      edDrawLine(
        c,
        edTruncate(c, item.summaryLabel, pillW - 10, sumF),
        rightCursor - pillW / 2,
        ry + Math.round((rowStep - sM.height) / 2),
        sumF,
        'center',
        EMERALD
      );
      rightCursor -= pillW + 12;
    }

    const maxWinW = Math.round(CW * 0.28);
    const dispWin = edTruncate(c, item.winnerLabel, maxWinW, winF);
    const winBox = edMeasureBox(c, dispWin, winF);
    const winColor = item.isCoop ? (item.winnerLabel === 'Co-op Won' ? GREEN : CORAL) : INK;
    edDrawLine(c, dispWin, rightCursor, ry + Math.round((rowStep - winBox.height) / 2), winF, 'right', winColor);

    const gameLeft = PAD_X + 46;
    const maxGameW = Math.max(120, rightCursor - winBox.width - 18 - gameLeft);
    const dispGame = edTruncate(c, item.gameName, maxGameW, gameF);
    const gameBox = edMeasureBox(c, dispGame, gameF);
    edDrawLine(c, dispGame, gameLeft, ry + Math.round((rowStep - gameBox.height) / 2), gameF, 'left', INK);

    ry += rowStep;
  });

  if (d.overflowCount > 0) {
    const moreText = `+${d.overflowCount} more ${d.overflowCount === 1 ? 'game' : 'games'} logged`;
    edDrawLine(c, moreText, PAD_X + 4, ry + 4, edFont(BODY_FONT, 15, 700, true), 'left', CORAL);
  }

  const lineupBottom = lineupTop + actualLineupH;
  sections.push({ name: 'lineup', top: lineupTop, bottom: lineupBottom, height: actualLineupH });
  cursorY = lineupBottom;

  // ==================== F. COMMENTARY + CLOSING NOTE ====================
  const dispatchTop = cursorY + gap;
  const dispatchBottom = dispatchTop + dispatchH;
  fillRoundedRect(c, PAD_X, dispatchTop, 6, dispatchH, 3, EMERALD);

  let ty = dispatchTop + dispatchPadV;
  ty += edDrawLines(c, commLines, PAD_X + 24, ty, commFont, 'left', INK, 1.36);
  if (noteLines.length > 0) {
    drawRule(c, PAD_X + 24, ty + 8, ED_W - PAD_X, ty + 8, FOOTER_RULE, 1);
    edDrawLines(c, noteLines, PAD_X + 24, ty + 16, noteFont, 'left', MUTED, 1.3);
  }
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispatchH });

  // ==================== G. FOOTER / SOUNDTRACK ====================
  const footerTop = dispatchBottom + gap;
  const footerBottom = footerTop + footerH;
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, FOOTER_RULE, 1.2);

  if (hasMusic) {
    const rightSlotW = 160;
    const leftMaxW = CW - rightSlotW - 20;
    const tagF = edFont(MONO_FONT, 12, 700, false, 0.08);
    const tagB = edMeasureBox(c, 'SOUNDTRACK', tagF);
    const trackLabel = d.musicQuote
      ? `“${d.musicQuote}” — ${d.musicArtist} (“${d.musicTitle}”)`
      : `“${d.musicTitle}” — ${d.musicArtist}`;
    const trF = edFit(c, trackLabel, leftMaxW, edFont(BODY_FONT, 18, 700), 13);
    const dispTr = edTruncate(c, trackLabel, leftMaxW, trF);
    const trB = edMeasureBox(c, dispTr, trF);

    const blockH = tagB.height + 5 + trB.height;
    const textTop = footerTop + Math.max(8, Math.round((footerH - blockH) / 2));
    edDrawLine(c, 'SOUNDTRACK', PAD_X, textTop, tagF, 'left', CORAL);
    edDrawLine(c, dispTr, PAD_X, textTop + tagB.height + 5, trF, 'left', INK);

    drawVinylAndEqualizer(c, ED_W - PAD_X - rightSlotW, footerTop + 12, rightSlotW, footerH - 18, EMERALD, CORAL, d.musicKey || d.issueCode);
  } else {
    const colF = edFont(MONO_FONT, 12, 700, false, 0.08);
    const colB = edMeasureBox(c, d.issueCode, colF);
    const tyCol = footerTop + Math.round((footerH - colB.height) / 2);
    edDrawLine(c, `PLAY-DAY DIGEST · ${d.dateFormatted.toUpperCase()}`, PAD_X, tyCol, colF, 'left', MUTED);
    edDrawLine(c, `${d.issueNumber} · ${d.issueCode}`, ED_W - PAD_X, tyCol, colF, 'right', EMERALD);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerH });

  return buildDayDigestMetrics(
    'magazine',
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
