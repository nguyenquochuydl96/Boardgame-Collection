import type { SessionShareCardData } from './shareCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  buildLayoutMetrics,
  computeMatchVitals,
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawDottedLeader,
  drawLinearFill,
  drawRadialFill,
  drawRule,
  drawRunnerAvatar,
  drawScoreWithUnit,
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
  measureScoreWithUnit,
  partitionSharePlayers,
  pickDispatchTypography,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type RunnerAvatarMap,
  type WinnerHeroInput,
} from './shareCardEditorial';

const BG = '#0B0D12';
const CARD = '#141923';
const PILL_ROW_BG = 'rgba(255, 255, 255, 0.035)';
const PILL_ROW_BORDER = 'rgba(255, 255, 255, 0.08)';
const BORDER = 'rgba(255, 255, 255, 0.10)';
const INK = '#F8FAFC';
const MUTED = '#94A3B8';
const DOT_COLOR = 'rgba(148, 163, 184, 0.36)';
const AMBER = '#F59E0B';
const AMBER_SOFT = 'rgba(245, 158, 11, 0.16)';
const AMBER_BORDER = 'rgba(245, 158, 11, 0.45)';
const RED = '#EF4444';
const RED_SOFT = 'rgba(239, 68, 68, 0.18)';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function drawAmberCrown(c: Ink, cx: number, baseY: number, scale = 1): void {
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

function drawNoCoverStagePlate(c: Ink, d: SessionShareCardData, rect: BoxRect): void {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 12, CARD, AMBER_BORDER, 1.8);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const gf = edFit(c, d.gameTitle.toUpperCase(), rect.w - 48, edFont(DISPLAY_FONT, 38, 800, false, 0.02), 20);
  const gLines = edWrap(c, d.gameTitle.toUpperCase(), rect.w - 48, gf, { maxLines: 3 });
  const gm = edMeasureLines(c, gLines, gf, 1.15);
  const totalH = 26 + gm.height + 26;
  const sy = cy - Math.round(totalH / 2);
  edDrawLine(c, `NO. ${d.playNumber}`, cx, sy, edFont(MONO_FONT, 13, 700, false, 0.12), 'center', AMBER);
  edDrawLines(c, gLines, cx, sy + 26, gf, 'center', INK, 1.15);
  edDrawLine(c, d.dateFormatted.toUpperCase(), cx, sy + 26 + gm.height + 12, edFont(MONO_FONT, 13, 600, false, 0.08), 'center', MUTED);
}

/** Style 3: Poster (gazette) — Interlocking 2-Col Stage + Centered Champion + 2-Pass Solver. */
export function drawPoster(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = [],
  runnerAvatars?: RunnerAvatarMap
): AdaptiveLayoutMetrics {
  const part = partitionSharePlayers(d, cameos);
  const runnerCount = part.boardRows.length;
  const hasBoard = runnerCount > 0 || part.boardOverflow > 0;
  const isInterlocking = runnerCount <= 3 && part.heroKind !== 'multi_tie';
  const vitals = computeMatchVitals(d);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Deep obsidian base + blurred ambient tint (zero ghost letters behind title) + warm amber spotlight
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  if (hasImage && img) {
    drawBlurredBackdrop(c, img, 0, 0, ED_W, 560, 0.24);
    drawLinearFill(c, 0, 0, ED_W, 560, [
      [0, 'rgba(11, 13, 18, 0.80)'],
      [0.6, 'rgba(11, 13, 18, 0.94)'],
      [1, BG],
    ]);
  }

  drawRadialFill(
    c,
    ED_W / 2,
    70,
    580,
    [
      [0, 'rgba(245, 158, 11, 0.22)'],
      [0.45, 'rgba(245, 158, 11, 0.07)'],
      [1, 'rgba(11, 13, 18, 0)'],
    ],
    { x: 0, y: 0, w: ED_W, h: 660 }
  );

  // ==================== A. TOP CINEMA HEADER (~200-225px) ====================
  const baseHeaderTop = 24;
  const modeSuffix = d.mode === 'points' ? ` · ${vitals.winModeLabel}` : '';
  const gamePillText = `${d.gameTitle.toUpperCase()} · NO. ${d.playNumber}${modeSuffix}`;
  const badgeText = d.calloutBadge ? d.calloutBadge.toUpperCase() : '';
  const pillFont = edFont(MONO_FONT, 13, 700, false, 0.06);
  const isRedDrama = d.isNewRecord || d.isNewRecordLow || (d.mode === 'coop' && d.coopOutcome === 'lost');

  const gBox = edMeasureBox(c, gamePillText, pillFont);
  const bBox = badgeText ? edMeasureBox(c, badgeText, pillFont) : { width: 0 };
  const pillGap = badgeText ? 10 : 0;
  const gPillW = Math.min(badgeText ? CW * 0.66 : CW, gBox.width + 24);
  const bPillW = badgeText ? Math.min(CW - gPillW - pillGap, bBox.width + 22) : 0;
  const totalPillsW = gPillW + (bPillW ? pillGap + bPillW : 0);

  const kicker = 'THE TABLE CHRONICLE · SESSION RECAP';
  const kFont = edFit(c, kicker, CW, edFont(MONO_FONT, 13, 600, false, 0.14), 11);
  const kickerH = edMeasureBox(c, kicker, kFont).height;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC').toUpperCase();
  let hFont = edFont(DISPLAY_FONT, isInterlocking ? 52 : 44, 800, false, 0.02);
  let hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 28) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  }
  const hM = edMeasureLines(c, hLines, hFont, 1.12);

  const dramaClean = d.historicalDrama?.trim() ? `★ ${d.historicalDrama.trim().toUpperCase()} ★` : '';
  const dramaFont = edFont(MONO_FONT, 13, 700, false, 0.08);
  const dramaH = dramaClean ? edMeasureBox(c, dramaClean, dramaFont).height + 6 : 0;

  const sFont = edFont(BODY_FONT, isInterlocking ? 21 : 19, 600, true);
  const sLines = edWrap(c, d.subhead, CW - 40, sFont, { balanced: true, maxLines: 2 });
  const sM = edMeasureLines(c, sLines, sFont, 1.18);

  const headerH = 30 + 10 + kickerH + 8 + hM.height + 8 + dramaH + sM.height;
  const headerBottom = baseHeaderTop + headerH;

  // ==================== PASS 1: MEASURE FIXED LOWER SECTIONS ====================
  const rawQuote = isInterlocking ? d.musicQuote?.trim() ?? '' : '';
  const showQuoteLine = rawQuote.length >= 12;
  let creditsH = showQuoteLine ? 114 : 98;
  let creditsBottom = ED_H - 22; // 1328
  let creditsTop = creditsBottom - creditsH;

  // Multi-player 2-col Standings (only when !isInterlocking && hasBoard)
  const multiCols = !isInterlocking && part.twoColumnBoard ? 2 : 1;
  const multiRowCount = !isInterlocking && hasBoard ? Math.ceil(runnerCount / multiCols) : 0;
  let multiRowH = !isInterlocking && hasBoard ? (multiRowCount >= 4 ? 40 : 46) : 0;
  const multiPadTop = 16;
  const multiPadBottom = 16;
  const multiTitleH = 24;
  const multiOverflowH = !isInterlocking && hasBoard && part.boardOverflow > 0 ? 22 : 0;
  const calcMultiBoardH = (rh: number) =>
    !isInterlocking && hasBoard ? multiPadTop + multiTitleH + multiRowCount * rh + multiOverflowH + multiPadBottom : 0;
  let multiBoardH = calcMultiBoardH(multiRowH);
  let vitalsBarH = isInterlocking ? 62 : 0;
  const middleBarH = () => (isInterlocking ? vitalsBarH : multiBoardH);

  // Dark glass Dispatch + optional Footer Lore
  const dispX = PAD_X + 32;
  const dispW = CW - 54;
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const typo = pickDispatchTypography(dispatchText, false, !isInterlocking);
  let dFont = edFont(BODY_FONT, typo.size, 500);
  let leadRatio = typo.leadRatio;
  let dLines = edWrap(c, dispatchText, dispW, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);

  let showLore = Boolean(d.footer?.trim()) && (isInterlocking || dM.height <= 88);
  const loreText = d.footer?.trim() ? `“${d.footer.trim()}”` : '';
  const loreFont = edFont(BODY_FONT, 16, 500, true);
  let loreLines = showLore ? edWrap(c, loreText, dispW, loreFont, { maxLines: 2 }) : [];
  let loreH = showLore && loreLines.length ? 8 + edMeasureLines(c, loreLines, loreFont, 1.28).height : 0;

  const dispPadTop = 20;
  const dispPadBottom = 20;
  const dispLabelH = 22;
  const calcDispatchCardH = () => dispPadTop + dispLabelH + dM.height + loreH + dispPadBottom;
  let dispatchCardH = calcDispatchCardH();

  // Fixed tight gaps (22..32px, <= 34px ALWAYS)
  let headerTop = baseHeaderTop;
  let gap1 = 22;
  let gap2 = middleBarH() > 0 ? 22 : 0;
  let gap3 = 22;
  let gap4 = 22;

  // ==================== PASS 2: INTERLOCKING STAGE SOLVER ====================
  const plateMaxW = Math.round(CW * (isInterlocking ? 0.51 : 0.48)); // ~494px interlocking -> 3:4 portrait height ~654px
  const naturalMaxPlateH = hasImage && img
    ? Math.max(isInterlocking ? 430 : 300, fitCoverBox(img, 0, 0, plateMaxW - 12, 680 - 12).h + 12)
    : 650;
  const minStageH = isInterlocking ? Math.min(460, naturalMaxPlateH) : 320;
  const maxStageH = isInterlocking ? Math.min(668, naturalMaxPlateH) : Math.min(410, naturalMaxPlateH);

  const belowStageUsed = () => (middleBarH() > 0 ? gap2 + middleBarH() : 0) + gap3 + dispatchCardH + gap4;

  while (headerBottom + gap1 + minStageH + belowStageUsed() > creditsTop && dFont.size > 14) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.20, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, dispW, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
    dispatchCardH = calcDispatchCardH();
  }

  if (headerBottom + gap1 + minStageH + belowStageUsed() > creditsTop && showLore) {
    showLore = false;
    loreLines = [];
    loreH = 0;
    dispatchCardH = calcDispatchCardH();
  }

  if (headerBottom + gap1 + minStageH + belowStageUsed() > creditsTop) {
    gap1 = 16;
    if (middleBarH() > 0) gap2 = 16;
    gap3 = 16;
    gap4 = 16;
  }

  if (headerBottom + gap1 + minStageH + belowStageUsed() > creditsTop && multiBoardH > 0 && multiRowH > 38) {
    multiRowH = 38;
    multiBoardH = calcMultiBoardH(multiRowH);
  }

  const availStageH = creditsTop - headerBottom - gap1 - belowStageUsed();
  let stageH = Math.max(isInterlocking ? Math.min(430, naturalMaxPlateH) : 300, Math.min(maxStageH, availStageH));

  if (availStageH < stageH) {
    const maxDispH = Math.max(80, creditsTop - headerBottom - gap1 - stageH - (middleBarH() > 0 ? gap2 + middleBarH() : 0) - gap3 - gap4);
    const maxL = Math.max(2, Math.floor(Math.max(30, maxDispH - dispPadTop - dispLabelH - loreH - dispPadBottom) / Math.max(15, dM.step)));
    dLines = edWrap(c, dispatchText, dispW, dFont, { maxLines: maxL });
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
    dispatchCardH = calcDispatchCardH();
  }

  let slack = creditsTop - (headerBottom + gap1 + stageH + belowStageUsed());
  if (slack > 14 && !isInterlocking && hasBoard && multiRowH < 58) {
    const addPer = Math.min(58 - multiRowH, Math.floor((slack * 0.45) / Math.max(1, multiRowCount)));
    if (addPer > 0) {
      multiRowH += addPer;
      multiBoardH = calcMultiBoardH(multiRowH);
      slack -= addPer * multiRowCount;
    }
  }
  if (slack > 14 && dFont.size < 31) {
    const nextFont = { ...dFont, size: Math.min(31, dFont.size + 4) };
    const nextLines = edWrap(c, dispatchText, dispW, nextFont);
    const nextM = edMeasureLines(c, nextLines, nextFont, 1.44);
    const nextCardH = dispPadTop + dispLabelH + nextM.height + loreH + dispPadBottom;
    if (nextCardH - dispatchCardH <= slack - 10) {
      dFont = nextFont;
      leadRatio = 1.44;
      dLines = nextLines;
      dM = nextM;
      slack -= nextCardH - dispatchCardH;
      dispatchCardH = nextCardH;
    }
  }
  let finalDispPadTop = dispPadTop;
  let finalDispPadBottom = dispPadBottom;
  if (slack > 16 && dispPadTop < 28) {
    const extra = Math.min(28 - dispPadTop, Math.floor((slack * 0.4) / 2));
    if (extra > 0) {
      finalDispPadTop += extra;
      finalDispPadBottom += extra;
      dispatchCardH += extra * 2;
      slack -= extra * 2;
    }
  }
  let creditsExtraPad = 0;
  if (slack > 18) {
    const addCred = Math.min(24, Math.floor(slack * 0.35));
    if (addCred > 0) {
      creditsH += addCred;
      creditsTop -= addCred;
      creditsExtraPad = Math.floor(addCred / 2);
      slack -= addCred;
    }
  }
  if (slack > 10 && isInterlocking && vitalsBarH < 76) {
    const addV = Math.min(76 - vitalsBarH, Math.floor(slack * 0.35));
    if (addV > 0) {
      vitalsBarH += addV;
      slack -= addV;
    }
  }
  if (slack > 0) {
    const slots = middleBarH() > 0 ? 4 : 3;
    const perGap = Math.min(10, Math.floor(slack / slots));
    gap1 += perGap;
    if (middleBarH() > 0) gap2 += perGap;
    gap3 += perGap;
    gap4 += perGap;
    const rem = slack - perGap * slots;
    if (rem > 0) {
      const minKeepH = isInterlocking ? 1270 : 1200;
      const maxShift = Math.max(0, creditsBottom - headerTop - minKeepH);
      const totalShift = Math.min(rem, maxShift);
      const headShift = Math.round(totalShift / 2);
      headerTop += headShift;
      const tailShift = totalShift - headShift;
      if (tailShift > 0) {
        creditsBottom -= tailShift;
        creditsTop -= tailShift;
      }
      const unshifted = rem - totalShift;
      if (unshifted > 0) {
        // Distribute any residual cleanly into gap3/gap4 capped at 33px
        const add3 = Math.min(33 - gap3, Math.floor(unshifted / 2));
        gap3 += add3;
        const add4 = Math.min(33 - gap4, unshifted - add3);
        gap4 += add4;
      }
    }
  }
  const actualHeaderBottom = headerTop + headerH;

  // ==================== B. DRAW POSTER HEADER ====================
  let y = headerTop;
  const startPillX = (ED_W - totalPillsW) / 2;
  fillRoundedRect(c, startPillX, y, gPillW, 30, 15, AMBER_SOFT, AMBER_BORDER, 1.4);
  edDrawLine(c, edTruncate(c, gamePillText, gPillW - 18, pillFont), startPillX + gPillW / 2, y + 6, pillFont, 'center', AMBER);

  if (badgeText && bPillW > 0) {
    const bx = startPillX + gPillW + pillGap;
    fillRoundedRect(c, bx, y, bPillW, 30, 15, isRedDrama ? RED_SOFT : AMBER_SOFT, isRedDrama ? RED : AMBER_BORDER, 1.4);
    edDrawLine(c, edTruncate(c, badgeText, bPillW - 16, pillFont), bx + bPillW / 2, y + 6, pillFont, 'center', isRedDrama ? RED : INK);
  }
  y += 40;
  y += edDrawLine(c, kicker, ED_W / 2, y, kFont, 'center', MUTED) + 8;
  y += edDrawLines(c, hLines, ED_W / 2, y, hFont, 'center', INK, 1.12) + 8;
  if (dramaClean) {
    y += edDrawLine(c, edTruncate(c, dramaClean, CW, dramaFont), ED_W / 2, y, dramaFont, 'center', RED) + 6;
  }
  edDrawLines(c, sLines, ED_W / 2, y, sFont, 'center', AMBER, 1.18);

  // ==================== C. DRAW INTERLOCKING STAGE 2-COL ====================
  const stageY = actualHeaderBottom + gap1;

  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect;
  let colTop = stageY;
  let colBottom = stageY + stageH;

  if (hasImage && img) {
    imgRect = photo
      ? { x: ED_W - PAD_X - plateMaxW + 6, y: stageY + 6, w: plateMaxW - 12, h: stageH - 12 }
      : fitCoverBox(img, ED_W - PAD_X - plateMaxW + 6, stageY + 6, plateMaxW - 12, stageH - 12, { x: 'right', y: 'center' });
    frameRect = drawCoverInRect(c, img, imgRect, photo, {
      borderRadius: 10,
      padding: 6,
      bgColor: CARD,
      borderColor: AMBER_BORDER,
      borderWidth: 1.8,
      shadowColor: 'rgba(245, 158, 11, 0.24)',
      shadowBlur: 24,
    });
    if (frameRect.h >= (isInterlocking ? 430 : 290)) {
      colTop = frameRect.y;
      colBottom = frameRect.y + frameRect.h;
    }
  } else {
    frameRect = { x: ED_W - PAD_X - plateMaxW, y: stageY, w: plateMaxW, h: stageH };
    drawNoCoverStagePlate(c, d, frameRect);
  }

  const colH = colBottom - colTop;
  const heroLeft = PAD_X;
  const heroRight = frameRect.x - 28;
  const leftW = Math.max(240, heroRight - heroLeft); // ~475px <= 540px
  const cx = heroLeft + Math.round(leftW / 2);

  const isSingleHero = part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1);
  const interlockRows = isInterlocking && hasBoard ? part.boardRows.slice(0, 3) : [];
  const iRowH = interlockRows.length === 3 ? 42 : 46;
  const iStandingsH = interlockRows.length ? 16 + 20 + interlockRows.length * iRowH + 14 : 0;

  let standingsPadTop = 18;
  let standingsPadBottom = 20;
  let runnersBoxW: number | undefined;
  let winnerHeroAudit: WinnerHeroInput | undefined;

  if (isSingleHero && part.heroWinners[0]) {
    const winner = part.heroWinners[0];
    // 1. Reserve compact Standings height first so we know exact Winner stage budget
    const baseRowH = interlockRows.length === 1 ? 78 : interlockRows.length === 2 ? 66 : 52;
    const baseHeaderH = 24;
    const initialStandingsH = interlockRows.length
      ? Math.min(226, standingsPadTop + baseHeaderH + interlockRows.length * baseRowH + standingsPadBottom)
      : 0;
    const prelimStageH = interlockRows.length ? Math.max(280, colH - initialStandingsH - 22) : colH;

    // 2. Cinema-scale Champion stack responsive to winner stage budget
    const scale = isInterlocking
      ? Math.max(0.76, Math.min(1, (prelimStageH - 24) / 408))
      : Math.max(0.64, Math.min(0.86, (prelimStageH - 12) / 360));
    const avatarR = Math.max(68, Math.round((isInterlocking ? 90 : 80) * scale)); // 180px >= 170 on 3p; >= 136 >= 135 always
    const crownH = Math.round(22 * scale);
    const crownGap = 6;
    const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2 ? `CHAMPION · ${d.winnerGameStreak}X` : 'CHAMPION';
    const roleFont = edFont(MONO_FONT, Math.max(12, Math.round(14 * scale)), 800, false, 0.12);
    const rBox = edMeasureBox(c, roleLabel, roleFont);
    const ribbonH = Math.max(24, Math.round(28 * scale));
    const ribbonOverlap = Math.round(ribbonH / 2);

    const nameFont = edFit(c, winner.playerName, leftW - 12, edFont(DISPLAY_FONT, Math.round(48 * scale), 800), 18);
    const dispName = edTruncate(c, winner.playerName, leftW - 12, nameFont);
    const nBox = edMeasureBox(c, dispName, nameFont);

    const hasPts = d.mode === 'points' && Boolean(winner.scoreFormatted);
    let scoreSize = hasPts ? Math.max(46, Math.round(90 * scale)) : 0; // 90px >= 84 on 3p
    let ptsSize = Math.max(18, Math.round(28 * scale));
    let scoreFont = edFont(DISPLAY_FONT, scoreSize, 900);
    let ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
    let sw = 0;
    let pw = 0;
    if (hasPts && winner.scoreFormatted) {
      sw = edWidth(c, winner.scoreFormatted, scoreFont);
      pw = edWidth(c, 'PTS', ptsFont);
      while (sw + 8 + pw > leftW - 16 && scoreSize > 38) {
        scoreSize -= 2;
        ptsSize = Math.max(16, Math.round(scoreSize * 0.32));
        scoreFont = edFont(DISPLAY_FONT, scoreSize, 900);
        ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
        sw = edWidth(c, winner.scoreFormatted, scoreFont);
        pw = edWidth(c, 'PTS', ptsFont);
      }
    }
    const scoreRowH = hasPts ? Math.ceil(scoreSize * 0.84) : 0;

    const leadFont = edFont(BODY_FONT, Math.max(13, Math.round(16 * scale)), 700, false, 0.04);
    const rawLead = (part.heroLeadText || '').toUpperCase();
    const leadStr = rawLead ? edTruncate(c, rawLead, leftW - 32, leadFont) : '';
    const leadBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { width: 0, height: 0 };
    const leadPillH = leadStr ? Math.max(26, Math.round(32 * scale)) : 0;
    const leadPillW = leadStr ? Math.min(leftW - 12, leadBox.width + 26) : 0;

    const champH =
      crownH +
      crownGap +
      avatarR * 2 +
      ribbonOverlap +
      10 +
      nBox.height +
      (hasPts ? 4 + scoreRowH + (leadStr ? 8 + leadPillH : 0) : leadStr ? 10 + leadPillH : 0);

    // 3. Reconcile exact gapToStandings <= 28px and padBottom <= 28px
    let actualBoxH = initialStandingsH;
    let sY = colBottom - actualBoxH;
    let champTop = colTop;
    let gapToStandings: number | undefined;
    let actualWinnerStageH = colH;

    if (interlockRows.length > 0) {
      const targetGap = 24;
      const maxTopPad = Math.max(8, Math.min(22, Math.round((colH - initialStandingsH - champH - targetGap) * 0.48)));
      champTop = colTop + maxTopPad;
      const desiredSY = champTop + champH + targetGap;
      const neededBoxH = colBottom - desiredSY;
      const maxCleanBoxH = 18 + baseHeaderH + interlockRows.length * (baseRowH + 14) + 28;
      actualBoxH = Math.max(initialStandingsH, Math.min(maxCleanBoxH, neededBoxH));
      sY = colBottom - actualBoxH;
      actualWinnerStageH = sY - colTop;
      const remaining = sY - champH - colTop;
      champTop = colTop + Math.max(6, Math.min(24, remaining - targetGap));
      gapToStandings = Math.round(sY - (champTop + champH));
    } else {
      champTop = colTop + Math.max(4, Math.round((colH - champH) / 2));
      actualWinnerStageH = colH;
      gapToStandings = !isInterlocking && hasBoard ? gap2 : undefined;
    }

    // Large radial amber spotlight (~280-300px diameter) clipped cleanly inside stage bounds
    const spotCy = Math.min(ED_H - 120, Math.max(140, champTop + crownH + crownGap + avatarR));
    drawRadialFill(
      c,
      cx,
      spotCy,
      Math.round(150 * scale),
      [
        [0, 'rgba(245, 158, 11, 0.28)'],
        [0.55, 'rgba(245, 158, 11, 0.08)'],
        [1, 'rgba(11, 13, 18, 0)'],
      ],
      {
        x: Math.max(0, heroLeft - 24),
        y: Math.max(0, colTop - 20),
        w: Math.min(ED_W - Math.max(0, heroLeft - 24), leftW + 48),
        h: Math.min(ED_H - Math.max(0, colTop - 20), actualWinnerStageH + 24),
      }
    );

    let wy = champTop;
    drawAmberCrown(c, cx, wy + crownH, scale);
    wy += crownH + crownGap;

    const avCy = wy + avatarR;
    drawCircularAvatar(c, winner.cameo, cx, avCy, avatarR, {
      ringColor: AMBER,
      ringWidth: 5,
      bgColor: CARD,
      textColor: AMBER,
      glowColor: 'rgba(245, 158, 11, 0.42)',
      glowBlur: 26,
    });

    // Large CHAMPION ribbon draped cleanly over bottom of avatar circle
    const ribbonW = Math.min(leftW - 18, Math.max(188, rBox.width + 54));
    const ribbonY = wy + avatarR * 2 - ribbonOverlap;
    fillRoundedRect(c, cx - ribbonW / 2, ribbonY, ribbonW, ribbonH, 8, AMBER, '#0B0D12', 2);
    edDrawLine(c, roleLabel, cx, ribbonY + Math.round((ribbonH - rBox.height) / 2), roleFont, 'center', '#0B0D12');

    wy = ribbonY + ribbonH + 10;

    // Centered exact player name
    edDrawLine(c, dispName, cx, wy, nameFont, 'center', '#FFFFFF');
    wy += nBox.height;

    if (hasPts && winner.scoreFormatted) {
      wy += 4;
      const totW = sw + 8 + pw;
      const sx = cx - totW / 2;
      edSet(c, scoreFont);
      const sm = c.measureText(winner.scoreFormatted);
      const asc = Math.max(sm.actualBoundingBoxAscent || 0, scoreSize * 0.74);
      const baseLine = wy + asc;

      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      c.fillStyle = AMBER;
      c.fillText(winner.scoreFormatted, sx, baseLine);

      edSet(c, ptsFont);
      c.fillStyle = AMBER;
      c.fillText('PTS', sx + sw + 8, baseLine);
      wy += scoreRowH;
      if (leadStr) {
        wy += 8;
        fillRoundedRect(c, cx - leadPillW / 2, wy, leadPillW, leadPillH, 8, AMBER_SOFT, AMBER_BORDER, 1.2);
        edDrawLine(c, leadStr, cx, wy + Math.round((leadPillH - leadBox.height) / 2), leadFont, 'center', INK);
      }
    } else if (leadStr) {
      wy += 10;
      fillRoundedRect(c, cx - leadPillW / 2, wy, leadPillW, leadPillH, 8, AMBER_SOFT, AMBER_BORDER, 1.2);
      edDrawLine(c, leadStr, cx, wy + Math.round((leadPillH - leadBox.height) / 2), leadFont, 'center', AMBER);
    }

    winnerHeroAudit = {
      avatarDiameter: avatarR * 2,
      scoreFontSize: scoreSize,
      contentWidth: Math.max(Math.round(300 * scale), avatarR * 2, sw + 8 + pw, nBox.width, leadPillW, ribbonW),
      contentHeight: champH,
      boxWidth: leftW,
      boxHeight: actualWinnerStageH,
      gapToRunners: gapToStandings,
    };

    // Interlocking Standings (narrow leftW <= 500px) content-hugged flush to colBottom
    if (interlockRows.length > 0) {
      const availForRows = actualBoxH - baseHeaderH;
      const drawRowH = Math.min(baseRowH + 14, Math.max(46, Math.floor((availForRows - 28) / interlockRows.length)));
      const usedInnerH = baseHeaderH + interlockRows.length * drawRowH;
      standingsPadTop = Math.max(14, Math.min(26, Math.floor((actualBoxH - usedInnerH) / 2)));
      standingsPadBottom = Math.max(14, Math.min(28, actualBoxH - standingsPadTop - usedInnerH));
      runnersBoxW = leftW;

      fillRoundedRect(c, heroLeft, sY, leftW, actualBoxH, 14, CARD, BORDER, 1.2);
      edDrawLine(c, 'STANDINGS', heroLeft + 18, sY + standingsPadTop - 2, edFont(MONO_FONT, 13, 700, false, 0.12), 'left', AMBER);

      let ry = sY + standingsPadTop + baseHeaderH;
      interlockRows.forEach((row) => {
        const avR = 15;
        const avCx = heroLeft + 18 + avR;
        const avCy = ry + drawRowH / 2;
        const avImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
        drawRunnerAvatar(c, row, avImg, avCx, avCy, avR, {
          ringColor: AMBER,
          ringWidth: 1.5,
          fallbackBg: '#1E293B',
          textColor: INK,
        });

        const rkX = avCx + avR + 8;
        const rkW = 26;
        const rkH = 22;
        fillRoundedRect(c, rkX, Math.round(avCy - rkH / 2), rkW, rkH, 5, AMBER_SOFT, AMBER_BORDER, 1);
        const rkF = edFont(MONO_FONT, 12, 700);
        const rkB = edMeasureBox(c, row.rankText, rkF);
        edDrawLine(c, row.rankText, rkX + rkW / 2, Math.round(avCy - rkB.height / 2), rkF, 'center', AMBER);

        let rightRes = 18;
        let scoreLeftX = heroLeft + leftW - rightRes;
        if (row.deltaText && row.deltaText !== '—') {
          const ds = `(${row.deltaText.replace('-', '−')})`;
          const df = edFont(MONO_FONT, 15, 500);
          const db = edMeasureBox(c, ds, df);
          edDrawLine(c, ds, heroLeft + leftW - rightRes, Math.round(avCy - db.height / 2), df, 'right', MUTED);
          rightRes += db.width + 6;
        }
        if (row.scoreFormatted !== undefined) {
          const sf = edFont(MONO_FONT, 22, 800);
          const swRow = edWidth(c, row.scoreFormatted, sf);
          const sb = edMeasureBox(c, row.scoreFormatted, sf);
          scoreLeftX = heroLeft + leftW - rightRes - swRow;
          edDrawLine(c, row.scoreFormatted, heroLeft + leftW - rightRes, Math.round(avCy - sb.height / 2), sf, 'right', row.isWinner ? AMBER : INK);
          rightRes += swRow + 10;
        }

        const nX = rkX + rkW + 8;
        const maxNW = Math.max(48, heroLeft + leftW - rightRes - nX);
        const nf = edFit(c, row.playerName, maxNW, edFont(BODY_FONT, 21, 700), 12);
        const dispN = edTruncate(c, row.playerName, maxNW, nf);
        const nb = edMeasureBox(c, dispN, nf);
        edDrawLine(c, dispN, nX, Math.round(avCy - nb.height / 2), nf, 'left', INK);

        if (row.scoreFormatted !== undefined) {
          drawDottedLeader(c, nX + edWidth(c, dispN, nf), scoreLeftX, Math.round(avCy + nf.size * 0.2), DOT_COLOR, 9, 1.3);
        }

        ry += drawRowH;
      });
    }
  } else {
    // Co-winners (2p), Co-op, or Multi-tie centered inside left column
    if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
      const topPad = 14;
      const pf = edFont(MONO_FONT, 13, 700, false, 0.08);
      const pw = Math.min(leftW, edWidth(c, part.heroBadge, pf) + 24);
      fillRoundedRect(c, cx - pw / 2, colTop + topPad, pw, 26, 6, AMBER);
      edDrawLine(c, part.heroBadge, cx, colTop + topPad + 5, pf, 'center', '#0B0D12');

      const radius = 44;
      const colW = (leftW - 18) / 2;
      const cyAv = colTop + topPad + 44 + radius;
      part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
        const wCx = heroLeft + colW * idx + colW / 2 + idx * 18;
        drawCircularAvatar(c, wItem.cameo, wCx, cyAv, radius, {
          ringColor: AMBER,
          ringWidth: 3.5,
          bgColor: CARD,
          textColor: AMBER,
          glowColor: 'rgba(245, 158, 11, 0.25)',
          glowBlur: 16,
        });
        const nf = edFit(c, wItem.playerName, colW - 6, edFont(DISPLAY_FONT, 22, 800), 14);
        edDrawLine(c, edTruncate(c, wItem.playerName, colW - 6, nf), wCx, cyAv + radius + 8, nf, 'center', INK);
      });
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', cx, cyAv + radius + 40, edFont(DISPLAY_FONT, 28, 800), edFont(DISPLAY_FONT, 15, 700), 'center', AMBER, AMBER, 8);
      }

      if (interlockRows.length > 0) {
        const sY = colBottom - iStandingsH;
        runnersBoxW = leftW;
        fillRoundedRect(c, heroLeft, sY, leftW, iStandingsH, 14, CARD, BORDER, 1.2);
        edDrawLine(c, 'STANDINGS', heroLeft + 16, sY + 12, edFont(MONO_FONT, 12, 700, false, 0.12), 'left', AMBER);
        let ry = sY + 34;
        interlockRows.forEach((row) => {
          const avR = 12;
          const avCx = heroLeft + 16 + avR;
          const avCy = ry + iRowH / 2;
          drawRunnerAvatar(c, row, row.playerId ? runnerAvatars?.get(row.playerId) : null, avCx, avCy, avR, {
            ringColor: AMBER,
            ringWidth: 1.4,
            fallbackBg: '#1E293B',
            textColor: INK,
          });
          const nX = avCx + avR + 10;
          const nf = edFit(c, row.playerName, leftW - 140, edFont(BODY_FONT, 16, 600), 12);
          edDrawLine(c, edTruncate(c, row.playerName, leftW - 140, nf), nX, Math.round(avCy - 9), nf, 'left', INK);
          if (row.scoreFormatted) {
            edDrawLine(c, row.scoreFormatted, heroLeft + leftW - 16, Math.round(avCy - 9), edFont(MONO_FONT, 16, 700), 'right', INK);
          }
          ry += iRowH;
        });
      }
    } else {
      const isCoopLoss = part.heroKind === 'coop' && !part.coopWon;
      const accent = isCoopLoss ? RED : AMBER;
      const cardBoxH = interlockRows.length ? colH - iStandingsH - 16 : colH;
      fillRoundedRect(c, heroLeft, colTop, leftW, cardBoxH, 16, CARD, isCoopLoss ? RED : AMBER_BORDER, 1.5);
      const midY = colTop + Math.round(cardBoxH / 2);
      edDrawLine(c, part.heroKind === 'coop' ? 'CO-OP VERDICT' : 'SHARED VICTORY', cx, midY - 62, edFont(MONO_FONT, 13, 700, false, 0.10), 'center', MUTED);
      const tf = edFit(c, part.heroBadge, leftW - 36, edFont(DISPLAY_FONT, 36, 800), 20);
      const tH = edDrawLine(c, part.heroBadge, cx, midY - 36, tf, 'center', accent);
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', cx, midY - 36 + tH + 10, edFit(c, part.heroScoreFormatted, leftW - 80, edFont(MONO_FONT, 40, 700), 22), edFont(MONO_FONT, 18, 700), 'center', INK, MUTED, 8);
      }
      if (part.heroLeadText) {
        const lf = edFit(c, part.heroLeadText, leftW - 36, edFont(BODY_FONT, 17, 600), 13);
        edDrawLine(c, edTruncate(c, part.heroLeadText, leftW - 36, lf), cx, midY + 46, lf, 'center', MUTED);
      }
    }
  }

  const sections: LayoutSectionBox[] = [
    { name: 'header', top: headerTop, bottom: actualHeaderBottom, height: headerH },
    { name: 'showcase', top: colTop, bottom: colBottom, height: colH },
  ];

  // ==================== D. VITALS BAR (INTERLOCKING) OR 2-COL STANDINGS (!INTERLOCKING) ====================
  let cursorY = colBottom;
  if (isInterlocking && vitalsBarH > 0) {
    const vitalsTop = cursorY + gap2;
    const vitalsBottom = vitalsTop + vitalsBarH;
    fillRoundedRect(c, PAD_X, vitalsTop, CW, vitalsBarH, 12, CARD, BORDER, 1.2);
    const cellW = CW / 3;
    const lblF = edFont(MONO_FONT, 11, 700, false, 0.10);
    const valF = edFont(MONO_FONT, 19, 700);
    vitals.posterItems.forEach((item, idx) => {
      const cxCell = PAD_X + cellW * idx + cellW / 2;
      if (idx > 0) {
        drawRule(c, PAD_X + cellW * idx, vitalsTop + 12, PAD_X + cellW * idx, vitalsBottom - 12, BORDER, 1);
      }
      edDrawLine(c, item.label, cxCell, vitalsTop + 10, lblF, 'center', MUTED);
      const vf = edFit(c, item.value, cellW - 24, valF, 12);
      edDrawLine(c, edTruncate(c, item.value, cellW - 24, vf), cxCell, vitalsTop + 31, vf, 'center', idx === 0 ? AMBER : INK);
    });
    sections.push({ name: 'vitals', top: vitalsTop, bottom: vitalsBottom, height: vitalsBarH });
    cursorY = vitalsBottom;
  } else if (!isInterlocking && hasBoard) {
    runnersBoxW = CW;
    const boardTop = cursorY + gap2;
    fillRoundedRect(c, PAD_X, boardTop, CW, multiBoardH, 16, CARD, BORDER, 1.2);
    edDrawLine(c, `STANDINGS // ${part.boardTitle}`, PAD_X + 22, boardTop + multiPadTop, edFont(MONO_FONT, 13, 700, false, 0.12), 'left', AMBER);

    const colGap = 24;
    const colW = multiCols === 2 ? (CW - 44 - colGap) / 2 : CW - 44;
    const rowsStartY = boardTop + multiPadTop + multiTitleH;

    part.boardRows.forEach((row, idx) => {
      const colIdx = multiCols === 2 ? (idx < multiRowCount ? 0 : 1) : 0;
      const rIdx = multiCols === 2 ? (idx < multiRowCount ? idx : idx - multiRowCount) : idx;
      const rx = PAD_X + 22 + colIdx * (colW + colGap);
      const ry = rowsStartY + rIdx * multiRowH;

      const isPillRow = multiCols === 1;
      const pillH = isPillRow ? multiRowH - 6 : multiRowH;
      const pillY = isPillRow ? ry + 3 : ry;
      if (isPillRow) {
        fillRoundedRect(c, rx, pillY, colW, pillH, 10, PILL_ROW_BG, PILL_ROW_BORDER, 1);
      }

      const avatarR = isPillRow ? 16 : Math.min(13, Math.floor((multiRowH - 12) / 2));
      const avatarCx = rx + (isPillRow ? 10 : 4) + avatarR;
      const avatarCy = pillY + pillH / 2;
      drawRunnerAvatar(c, row, row.playerId ? runnerAvatars?.get(row.playerId) : null, avatarCx, avatarCy, avatarR, {
        ringColor: AMBER,
        ringWidth: 1.4,
        fallbackBg: '#1E293B',
        textColor: INK,
      });

      const prefix = row.rankText === '—' ? '•' : `${Number(row.rankText)}.`;
      const rkFont = edFont(MONO_FONT, 14, 700);
      const rkX = avatarCx + avatarR + 8;
      edDrawLine(c, prefix, rkX, pillY + (pillH - rkFont.size * 1.1) / 2, rkFont, 'left', AMBER);
      const nameX = rkX + 26;

      let rightReserve = isPillRow ? 12 : 2;
      let scoreLeftX = rx + colW - rightReserve;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, 14, 500);
        edDrawLine(c, dStr, rx + colW - rightReserve, pillY + (pillH - dFont.size * 1.1) / 2, dFont, 'right', MUTED);
        rightReserve += edWidth(c, dStr, dFont) + 8;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, 18, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        scoreLeftX = rx + colW - rightReserve - sw;
        edDrawLine(c, row.scoreFormatted, rx + colW - rightReserve, pillY + (pillH - sFont.size * 1.1) / 2, sFont, 'right', row.isWinner ? AMBER : INK);
        rightReserve += sw + 10;
      }

      const maxNW = Math.max(50, rx + colW - rightReserve - nameX);
      const nf = edFit(c, row.playerName, maxNW, edFont(BODY_FONT, 17, 600), 12);
      const dispN = edTruncate(c, row.playerName, maxNW, nf);
      const nameTop = pillY + (pillH - nf.size * 1.1) / 2;
      edDrawLine(c, dispN, nameX, nameTop, nf, 'left', INK);

      if (row.scoreFormatted !== undefined) {
        drawDottedLeader(c, nameX + edWidth(c, dispN, nf), scoreLeftX, nameTop + nf.size * 0.72, DOT_COLOR, 10, 1.4);
      }

      if (!isPillRow && rIdx < multiRowCount - 1) {
        drawRule(c, rx, ry + multiRowH - 1, rx + colW, ry + multiRowH - 1, 'rgba(255,255,255,0.06)', 1);
      }
    });

    if (part.boardOverflow > 0) {
      edDrawLine(c, `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''}`, PAD_X + 22, rowsStartY + multiRowCount * multiRowH + 4, edFont(BODY_FONT, 14, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + multiBoardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: multiBoardH });
    cursorY = boardBottom;
  }

  // ==================== E. DARK GLASS DISPATCH + LORE CARD ====================
  const dispatchTop = cursorY + gap3;
  const dispatchBottom = dispatchTop + dispatchCardH;
  fillRoundedRect(c, PAD_X, dispatchTop, CW, dispatchCardH, 16, CARD, BORDER, 1.2);
  fillRoundedRect(c, PAD_X + 18, dispatchTop + finalDispPadTop, 4, dispatchCardH - finalDispPadTop - finalDispPadBottom, 2, AMBER);
  edDrawLine(c, 'DISPATCH', dispX, dispatchTop + finalDispPadTop, edFont(MONO_FONT, 13, 700, false, 0.12), 'left', AMBER);
  const drawnDispH = edDrawLines(c, dLines, dispX, dispatchTop + finalDispPadTop + dispLabelH, dFont, 'left', INK, leadRatio);
  if (showLore && loreLines.length) {
    edDrawLines(c, loreLines, dispX, dispatchTop + finalDispPadTop + dispLabelH + drawnDispH + 8, loreFont, 'left', AMBER, 1.28);
  }
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispatchCardH });

  // ==================== F. 100% CENTERED MOVIE CREDITS FOOTER ====================
  const creditsY = dispatchBottom + gap4;
  drawRule(c, PAD_X, creditsY, ED_W / 2 - 14, creditsY, BORDER, 1.2);
  drawRule(c, ED_W / 2 + 14, creditsY, ED_W - PAD_X, creditsY, BORDER, 1.2);
  c.save();
  c.fillStyle = AMBER;
  c.beginPath();
  c.moveTo(ED_W / 2, creditsY - 5);
  c.lineTo(ED_W / 2 + 5, creditsY);
  c.lineTo(ED_W / 2, creditsY + 5);
  c.lineTo(ED_W / 2 - 5, creditsY);
  c.closePath();
  c.fill();
  c.restore();

  let cyCred = creditsY + 14 + creditsExtraPad;
  const baseTrack = d.musicTitle
    ? `SOUNDTRACK: “${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist
    ? `SOUNDTRACK: ${d.musicArtist}`
    : '';
  if (baseTrack) {
    const sf = edFit(c, baseTrack, CW, edFont(BODY_FONT, 18, 600), 13);
    cyCred += edDrawLine(c, edTruncate(c, baseTrack, CW, sf), ED_W / 2, cyCred, sf, 'center', INK) + 6;
  }
  if (showQuoteLine) {
    const qf = edFit(c, `“${rawQuote}”`, CW - 80, edFont(BODY_FONT, 14, 500, true), 12);
    cyCred += edDrawLine(c, edTruncate(c, `“${rawQuote}”`, CW - 80, qf), ED_W / 2, cyCred, qf, 'center', MUTED) + 6;
  }
  const metaCredit = [d.locationName, d.durationFormatted, d.playerCountFormatted, d.dateFormatted].filter(Boolean).join(' · ');
  if (metaCredit) {
    const mf = edFit(c, metaCredit, CW, edFont(MONO_FONT, 13, 600, false, 0.04), 11);
    cyCred += edDrawLine(c, edTruncate(c, metaCredit, CW, mf), ED_W / 2, cyCred, mf, 'center', MUTED) + 8;
  }
  edDrawLine(c, 'BOARDGAME VAULT // THE TABLE CHRONICLE', ED_W / 2, cyCred, edFont(MONO_FONT, 12, 700, false, 0.14), 'center', AMBER);

  sections.push({ name: 'credits', top: creditsY, bottom: creditsY + creditsH, height: creditsH });

  return buildLayoutMetrics(
    sections,
    {
      ...(isInterlocking && hasBoard ? { standings: { padTop: standingsPadTop, padBottom: standingsPadBottom } } : {}),
      ...(!isInterlocking && hasBoard ? { runnersUp: { padTop: multiPadTop, padBottom: multiPadBottom } } : {}),
      dispatch: { padTop: finalDispPadTop, padBottom: finalDispPadBottom },
    },
    imgRect ? { imageRect: imgRect, frameRect, leftColTop: colTop, leftColBottom: colBottom, rightColTop: colTop, rightColBottom: colBottom } : undefined,
    {
      winnerCenterX: cx,
      winnerContainerCenterX: cx,
      interlocking: isInterlocking
        ? { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom }
        : undefined,
      runnersBoxWidth: runnersBoxW,
      winnerHero: winnerHeroAudit,
    }
  );
}
