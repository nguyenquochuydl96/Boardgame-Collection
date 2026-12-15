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
  computeEditorialDensityTier,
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
  edTruncate,
  edWidth,
  edWrap,
  fillRoundedRect,
  fitCoverBox,
  measureScoreWithUnit,
  partitionSharePlayers,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type RunnerAvatarMap,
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

function drawAmberCrown(c: Ink, cx: number, baseY: number): void {
  c.save();
  c.fillStyle = AMBER;
  c.beginPath();
  c.moveTo(cx - 13, baseY);
  c.lineTo(cx - 16, baseY - 12);
  c.lineTo(cx - 6, baseY - 5);
  c.lineTo(cx, baseY - 15);
  c.lineTo(cx + 6, baseY - 5);
  c.lineTo(cx + 16, baseY - 12);
  c.lineTo(cx + 13, baseY);
  c.closePath();
  c.fill();
  c.restore();
}

/** Style 3: Poster (gazette) — 3-Tier Adaptive Dark-Mode Poster with Match Vitals & Runner Avatars. */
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
  const tier = computeEditorialDensityTier(d, runnerCount);
  const vitals = computeMatchVitals(d);
  const isSpacious = tier === 'rich';
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Deep dark base + heavily blurred ambient wash (0 ghost letters) + warm amber spotlight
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
    80,
    580,
    [
      [0, 'rgba(245, 158, 11, 0.22)'],
      [0.45, 'rgba(245, 158, 11, 0.07)'],
      [1, 'rgba(11, 13, 18, 0)'],
    ],
    { x: 0, y: 0, w: ED_W, h: 680 }
  );

  // ==================== PASS 1: MEASURE HEADER, SCOREBOARD, DISPATCH & CREDITS ====================
  const modeSuffix = d.mode === 'points' ? ` · ${vitals.winModeLabel}` : '';
  const gamePillText = `${d.gameTitle.toUpperCase()} · NO. ${d.playNumber}${modeSuffix}`;
  const badgeText = d.calloutBadge ? d.calloutBadge.toUpperCase() : '';
  const pillFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const isRedDrama = d.isNewRecord || d.isNewRecordLow || (d.mode === 'coop' && d.coopOutcome === 'lost');

  const gBox = edMeasureBox(c, gamePillText, pillFont);
  const bBox = badgeText ? edMeasureBox(c, badgeText, pillFont) : { width: 0 };
  const pillGap = badgeText ? 12 : 0;
  const gPillW = Math.min(badgeText ? CW * 0.66 : CW, gBox.width + 26);
  const bPillW = badgeText ? Math.min(CW - gPillW - pillGap, bBox.width + 24) : 0;
  const totalPillsW = gPillW + (bPillW ? pillGap + bPillW : 0);

  const kicker = 'THE TABLE CHRONICLE · SESSION RECAP';
  const kFont = edFit(c, kicker, CW, edFont(MONO_FONT, 14, 600, false, 0.14), 11);
  const kickerH = edMeasureBox(c, kicker, kFont).height;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC').toUpperCase();
  let hFont = edFont(DISPLAY_FONT, tier === 'compact' ? 40 : isSpacious ? 48 : 44, 800, false, 0.02);
  let hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 26) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  if (hFont.size <= 26) {
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  const hM = edMeasureLines(c, hLines, hFont, 1.13);

  const dramaClean = d.historicalDrama?.trim() ? `★ ${d.historicalDrama.trim().toUpperCase()} ★` : '';
  const dramaFont = edFont(MONO_FONT, 14, 700, false, 0.08);
  const dramaH = dramaClean ? edMeasureBox(c, dramaClean, dramaFont).height + 8 : 0;

  const sFont = edFont(BODY_FONT, tier === 'compact' ? 19 : isSpacious ? 22 : 20, 600, true);
  const sLines = edWrap(c, d.subhead, CW - 40, sFont, { balanced: true, maxLines: 2 });
  const sM = edMeasureLines(c, sLines, sFont, 1.18);

  const headerH = 34 + 12 + kickerH + 10 + hM.height + 10 + dramaH + sM.height;

  // Runners-up Scoreboard (dark glass pills in 1-col; compact 2-col for >= 4 rows)
  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(runnerCount / cols) : 0;
  let rowH = hasBoard
    ? cols === 2
      ? rowCount >= 4 ? 42 : 48
      : isSpacious
      ? rowCount <= 2 ? 66 : 60
      : 54
    : 0;
  const boardPadTop = tier === 'compact' ? 16 : 20;
  const boardPadBottom = tier === 'compact' ? 16 : 20;
  const boardTitleH = 26;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 24 : 0;
  const calcBoardH = (rh: number) =>
    hasBoard ? boardPadTop + boardTitleH + rowCount * rh + boardOverflowH + boardPadBottom : 0;
  let boardH = calcBoardH(rowH);

  // Dispatch + optional Footer Lore Card
  const dispX = PAD_X + 32;
  const dispW = CW - 54;
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  let dFont = edFont(BODY_FONT, tier === 'rich' ? 25 : tier === 'balanced' ? 22 : 19, 500);
  let leadRatio = tier === 'rich' ? 1.44 : tier === 'balanced' ? 1.34 : 1.26;
  let dLines = edWrap(c, dispatchText, dispW, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);

  let showLore = tier !== 'compact' && Boolean(d.footer?.trim());
  const loreText = d.footer?.trim() ? `“${d.footer.trim()}”` : '';
  const loreFont = edFont(BODY_FONT, 16, 500, true);
  let loreLines = showLore ? edWrap(c, loreText, dispW, loreFont, { maxLines: 2 }) : [];
  let loreH = showLore && loreLines.length ? 10 + edMeasureLines(c, loreLines, loreFont, 1.3).height : 0;

  const dispPadTop = tier === 'compact' ? 18 : 22;
  const dispPadBottom = tier === 'compact' ? 18 : 22;
  const dispLabelH = 24;

  const creditsH = 98;
  const baseCreditsBottom = 1326;
  const baseHeaderTop = 32;
  const totalBudget = baseCreditsBottom - baseHeaderTop; // 1294

  // ==================== PASS 2: 3-TIER VERTICAL BUDGET SOLVER ====================
  let gap1 = tier === 'compact' ? 20 : isSpacious ? 28 : 24;
  let gap2 = hasBoard ? (tier === 'compact' ? 18 : isSpacious ? 30 : 24) : 0;
  let gap3 = tier === 'compact' ? 18 : isSpacious ? 30 : 24;
  let gap4 = tier === 'compact' ? 18 : isSpacious ? 26 : 22;

  let showVitalsStrip = tier !== 'compact';
  const showcaseMin = hasBoard ? (showVitalsStrip ? 295 : 240) : 330;
  const showcaseMax = hasBoard ? (tier === 'rich' ? 420 : tier === 'balanced' ? 370 : 295) : 450;

  const calcDispatchCardH = () => dispPadTop + dispLabelH + dM.height + loreH + dispPadBottom;
  let dispatchCardH = calcDispatchCardH();

  while (
    headerH + gap1 + showcaseMin + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH > totalBudget &&
    dFont.size > 14
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.20, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, dispW, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
    dispatchCardH = calcDispatchCardH();
  }

  if (headerH + gap1 + showcaseMin + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH > totalBudget && showLore) {
    showLore = false;
    loreLines = [];
    loreH = 0;
    dispatchCardH = calcDispatchCardH();
  }

  const fixedOther = () => headerH + gap1 + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH;
  let showcaseH = Math.min(showcaseMax, Math.max(showcaseMin, totalBudget - fixedOther()));

  if (fixedOther() + showcaseH > totalBudget) {
    gap1 = 16;
    gap2 = hasBoard ? 16 : 0;
    gap3 = 16;
    gap4 = 16;
    if (hasBoard && rowH > 40) {
      rowH = cols === 2 ? 40 : 48;
      boardH = calcBoardH(rowH);
    }
    if (fixedOther() + showcaseMin > totalBudget) {
      showVitalsStrip = false;
    }
    showcaseH = Math.max(220, Math.min(showcaseH, totalBudget - fixedOther()));
    const maxDispH = Math.max(82, totalBudget - headerH - gap1 - showcaseH - (hasBoard ? gap2 + boardH : 0) - gap3 - gap4 - creditsH);
    if (dispatchCardH > maxDispH) {
      const availTextH = Math.max(32, maxDispH - dispPadTop - dispLabelH - loreH - dispPadBottom);
      const maxL = Math.max(2, Math.floor(availTextH / Math.max(15, dM.step)));
      dLines = edWrap(c, dispatchText, dispW, dFont, { maxLines: maxL });
      dM = edMeasureLines(c, dLines, dFont, leadRatio);
      dispatchCardH = calcDispatchCardH();
    }
  }

  // Distribute remaining slack smoothly while guaranteeing <= 42px gaps on Rich 3p
  let slack = totalBudget - (fixedOther() + showcaseH);
  if (slack > 18 && hasBoard && cols === 1 && rowH < 72) {
    const addPerRow = Math.min(72 - rowH, Math.floor((slack * 0.3) / Math.max(1, rowCount)));
    if (addPerRow > 0) {
      rowH += addPerRow;
      boardH = calcBoardH(rowH);
      slack -= addPerRow * rowCount;
    }
  }
  if (slack > 24 && isSpacious && dFont.size < 27) {
    const nextFont = { ...dFont, size: Math.min(27, dFont.size + 2) };
    const nextLines = edWrap(c, dispatchText, dispW, nextFont);
    const nextM = edMeasureLines(c, nextLines, nextFont, 1.44);
    const nextCardH = dispPadTop + dispLabelH + nextM.height + loreH + dispPadBottom;
    if (nextCardH - dispatchCardH <= slack - 14) {
      dFont = nextFont;
      leadRatio = 1.44;
      dLines = nextLines;
      dM = nextM;
      slack -= nextCardH - dispatchCardH;
      dispatchCardH = nextCardH;
    }
  }

  let headerTop = baseHeaderTop;
  if (slack > 0) {
    const gapSlots = hasBoard ? 4 : 3;
    const perGap = Math.min(12, Math.floor(slack / gapSlots));
    gap1 = Math.min(42, gap1 + perGap);
    if (hasBoard) gap2 = Math.min(42, gap2 + perGap);
    gap3 = Math.min(42, gap3 + perGap);
    gap4 = Math.min(38, gap4 + perGap);
    slack = totalBudget - (fixedOther() + showcaseH);
    if (slack > 0) {
      headerTop += Math.round(slack / 2);
    }
  }

  // ==================== 2. DRAW POSTER HEADER ====================
  let y = headerTop;
  const startPillX = (ED_W - totalPillsW) / 2;
  fillRoundedRect(c, startPillX, y, gPillW, 34, 17, AMBER_SOFT, AMBER_BORDER, 1.4);
  edDrawLine(c, edTruncate(c, gamePillText, gPillW - 20, pillFont), startPillX + gPillW / 2, y + 8, pillFont, 'center', AMBER);

  if (badgeText && bPillW > 0) {
    const bx = startPillX + gPillW + pillGap;
    fillRoundedRect(c, bx, y, bPillW, 34, 17, isRedDrama ? RED_SOFT : AMBER_SOFT, isRedDrama ? RED : AMBER_BORDER, 1.4);
    edDrawLine(c, edTruncate(c, badgeText, bPillW - 18, pillFont), bx + bPillW / 2, y + 8, pillFont, 'center', isRedDrama ? RED : INK);
  }
  y += 46;
  y += edDrawLine(c, kicker, ED_W / 2, y, kFont, 'center', MUTED) + 10;
  y += edDrawLines(c, hLines, ED_W / 2, y, hFont, 'center', INK, 1.13) + 10;
  if (dramaClean) {
    y += edDrawLine(c, edTruncate(c, dramaClean, CW, dramaFont), ED_W / 2, y, dramaFont, 'center', RED) + 8;
  }
  const headerBottom = headerTop + headerH;
  edDrawLines(c, sLines, ED_W / 2, y, sFont, 'center', AMBER, 1.18);

  // ==================== 3. DRAW HERO SHOWCASE + MATCH VITALS STRIP ====================
  const showcaseY = headerBottom + gap1;
  const plateMaxW = hasImage ? Math.min(340, Math.round(CW * 0.36)) : 0;

  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect | null = null;
  if (hasImage && img) {
    imgRect = photo
      ? { x: ED_W - PAD_X - plateMaxW + 6, y: showcaseY + 6, w: plateMaxW - 12, h: showcaseH - 12 }
      : fitCoverBox(img, ED_W - PAD_X - plateMaxW + 6, showcaseY + 6, plateMaxW - 12, showcaseH - 12, { x: 'right', y: 'center' });
    frameRect = drawCoverInRect(c, img, imgRect, photo, {
      borderRadius: 10,
      padding: 6,
      bgColor: CARD,
      borderColor: AMBER_BORDER,
      borderWidth: 1.8,
      shadowColor: 'rgba(245, 158, 11, 0.24)',
      shadowBlur: 24,
    });
  }

  const heroLeft = PAD_X;
  const heroRight = frameRect ? frameRect.x - 36 : ED_W - PAD_X;
  const heroW = Math.max(220, heroRight - heroLeft);
  const refCenterY = imgRect ? imgRect.y + imgRect.h / 2 : showcaseY + showcaseH / 2;
  const isSingleHero = part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1);

  if (isSingleHero && part.heroWinners[0]) {
    const winner = part.heroWinners[0];
    const avatarR = tier === 'compact' ? 68 : 74; // 136..148px >= 135 cameo bound
    const topBandH = avatarR * 2 + 20; // includes 20px crown headroom
    const vitalsStripH = showVitalsStrip ? 68 : 0;
    const vitalsGap = showVitalsStrip ? 18 : 0;
    const totalLeftH = topBandH + vitalsGap + vitalsStripH;

    const minRefTop = frameRect ? Math.max(showcaseY, frameRect.y - 8) : showcaseY;
    const maxRefTop = showcaseY + showcaseH - totalLeftH;
    const leftBlockTop = Math.max(minRefTop, Math.min(maxRefTop, Math.round(refCenterY - totalLeftH / 2)));

    const avatarX = heroLeft + avatarR + 6;
    const avatarCy = leftBlockTop + 20 + avatarR;
    drawAmberCrown(c, avatarX, avatarCy - avatarR - 5);
    drawCircularAvatar(c, winner.cameo, avatarX, avatarCy, avatarR, {
      ringColor: AMBER,
      ringWidth: 4,
      bgColor: CARD,
      textColor: AMBER,
      glowColor: 'rgba(245, 158, 11, 0.36)',
      glowBlur: 24,
    });

    const infoX = avatarX + avatarR + 26;
    const infoW = Math.max(150, heroRight - infoX);

    const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2
      ? `CHAMPION · ${d.winnerGameStreak}-WIN STREAK`
      : 'CHAMPION';
    const roleFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    const rBox = edMeasureBox(c, roleLabel, roleFont);
    const rPillW = Math.min(infoW, rBox.width + 20);

    const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, isSpacious ? 42 : 36, 800), 20);
    const dispName = edTruncate(c, winner.playerName, infoW, nameFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);

    const scoreNum = winner.scoreFormatted || '';
    const scoreFont = edFit(c, scoreNum || '0', infoW - 60, edFont(MONO_FONT, isSpacious ? 48 : 42, 700), 24);
    const unitFont = edFont(MONO_FONT, Math.round(scoreFont.size * 0.56), 700);
    const sm = scoreNum && d.mode === 'points'
      ? measureScoreWithUnit(c, scoreNum, 'PTS', scoreFont, unitFont, 10)
      : { height: 0, width: 0 };

    const leadFont = edFont(BODY_FONT, isSpacious ? 19 : 17, 600);
    const leadStr = part.heroLeadText ? edTruncate(c, part.heroLeadText, infoW, leadFont) : '';
    const leadBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { height: 0 };

    const stackH = 26 + 10 + nameBox.height + (sm.height ? 6 + sm.height : 0) + (leadStr ? 6 + leadBox.height : 0);
    let ty = avatarCy - Math.round(stackH / 2);

    fillRoundedRect(c, infoX, ty, rPillW, 26, 6, AMBER);
    edDrawLine(c, edTruncate(c, roleLabel, rPillW - 12, roleFont), infoX + 10, ty + 4, roleFont, 'left', '#0B0D12');
    ty += 36;

    ty += edDrawLine(c, dispName, infoX, ty, nameFont, 'left', INK);
    if (sm.height > 0 && scoreNum) {
      ty += 6 + drawScoreWithUnit(c, scoreNum, 'PTS', infoX, ty + 6, scoreFont, unitFont, 'left', AMBER, AMBER, 10).height;
    }
    if (leadStr) {
      edDrawLine(c, leadStr, infoX, ty + 6, leadFont, 'left', sm.height ? MUTED : AMBER);
    }

    if (showVitalsStrip && vitalsStripH > 0) {
      const stripY = leftBlockTop + topBandH + vitalsGap;
      fillRoundedRect(c, heroLeft, stripY, heroW, vitalsStripH, 12, CARD, BORDER, 1.2);
      const cellW = heroW / 3;
      const lblF = edFont(MONO_FONT, 11, 700, false, 0.08);
      const valF = edFont(MONO_FONT, 19, 700);
      vitals.posterItems.forEach((item, idx) => {
        const cxCell = heroLeft + cellW * idx + cellW / 2;
        if (idx > 0) {
          drawRule(c, heroLeft + cellW * idx, stripY + 12, heroLeft + cellW * idx, stripY + vitalsStripH - 12, BORDER, 1);
        }
        edDrawLine(c, item.label, cxCell, stripY + 12, lblF, 'center', MUTED);
        const vf = edFit(c, item.value, cellW - 16, valF, 12);
        edDrawLine(c, edTruncate(c, item.value, cellW - 16, vf), cxCell, stripY + 34, vf, 'center', idx === 0 ? AMBER : INK);
      });
    }
  } else {
    const heroCenterX = heroLeft + heroW / 2;
    if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
      const pill = part.heroBadge;
      const pf = edFont(MONO_FONT, 14, 700, false, 0.08);
      const pw = Math.min(heroW, edWidth(c, pill, pf) + 24);
      fillRoundedRect(c, heroCenterX - pw / 2, showcaseY + 10, pw, 26, 6, AMBER);
      edDrawLine(c, pill, heroCenterX, showcaseY + 15, pf, 'center', '#0B0D12');

      const radius = 48;
      const gap = 24;
      const colW = (heroW - gap) / 2;
      const cy = showcaseY + Math.round(showcaseH * 0.44);
      part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
        const cx = heroLeft + colW * idx + colW / 2 + gap * idx;
        drawCircularAvatar(c, wItem.cameo, cx, cy, radius, {
          ringColor: AMBER,
          ringWidth: 3.5,
          bgColor: CARD,
          textColor: AMBER,
          glowColor: 'rgba(245, 158, 11, 0.25)',
          glowBlur: 16,
        });
        const nf = edFit(c, wItem.playerName, colW - 8, edFont(DISPLAY_FONT, 24, 800), 15);
        edDrawLine(c, edTruncate(c, wItem.playerName, colW - 8, nf), cx, cy + radius + 12, nf, 'center', INK);
      });
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', heroCenterX, showcaseY + showcaseH - 42, edFont(MONO_FONT, 28, 700), edFont(MONO_FONT, 17, 700), 'center', AMBER, AMBER, 8);
      }
    } else {
      const isCoopLoss = part.heroKind === 'coop' && !part.coopWon;
      const accent = isCoopLoss ? RED : AMBER;
      fillRoundedRect(c, heroLeft, showcaseY + 10, heroW, showcaseH - 20, 18, CARD, isCoopLoss ? RED : AMBER_BORDER, 1.5);
      edDrawLine(
        c,
        part.heroKind === 'coop' ? 'CO-OP VERDICT' : 'SHARED VICTORY',
        heroCenterX,
        showcaseY + 34,
        edFont(MONO_FONT, 14, 700, false, 0.10),
        'center',
        MUTED
      );
      const tf = edFit(c, part.heroBadge, heroW - 40, edFont(DISPLAY_FONT, 40, 800), 22);
      const tH = edDrawLine(c, part.heroBadge, heroCenterX, showcaseY + 68, tf, 'center', accent);
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', heroCenterX, showcaseY + 68 + tH + 14, edFit(c, part.heroScoreFormatted, heroW - 100, edFont(MONO_FONT, 40, 700), 24), edFont(MONO_FONT, 20, 700), 'center', INK, MUTED, 9);
      }
      if (part.heroLeadText) {
        const lf = edFit(c, part.heroLeadText, heroW - 40, edFont(BODY_FONT, 18, 600), 14);
        edDrawLine(c, edTruncate(c, part.heroLeadText, heroW - 40, lf), heroCenterX, showcaseY + showcaseH - 52, lf, 'center', MUTED);
      }
    }
  }

  const sections: LayoutSectionBox[] = [
    { name: 'header', top: headerTop, bottom: headerBottom, height: headerH },
    { name: 'showcase', top: showcaseY, bottom: showcaseY + showcaseH, height: showcaseH },
  ];

  // ==================== 4. STANDINGS // RUNNERS-UP WITH CONCENTRIC AVATARS ====================
  let cursorY = showcaseY + showcaseH;
  if (hasBoard) {
    const boardTop = cursorY + gap2;
    fillRoundedRect(c, PAD_X, boardTop, CW, boardH, 18, CARD, BORDER, 1.2);
    edDrawLine(c, `STANDINGS // ${part.boardTitle}`, PAD_X + 24, boardTop + boardPadTop, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);

    const colGap = 24;
    const colW = cols === 2 ? (CW - 48 - colGap) / 2 : CW - 48;
    const rowsStartY = boardTop + boardPadTop + boardTitleH;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + 24 + colIdx * (colW + colGap);
      const ry = rowsStartY + rIdx * rowH;

      const isPillRow = cols === 1;
      const pillH = isPillRow ? rowH - 8 : rowH;
      const pillY = isPillRow ? ry + 4 : ry;
      if (isPillRow) {
        fillRoundedRect(c, rx, pillY, colW, pillH, 12, PILL_ROW_BG, PILL_ROW_BORDER, 1);
      }

      const avatarR = isPillRow ? Math.min(18, Math.floor((pillH - 12) / 2)) : Math.min(13, Math.floor((rowH - 12) / 2));
      const avatarCx = rx + (isPillRow ? 12 : 4) + avatarR;
      const avatarCy = pillY + pillH / 2;
      const avatarImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
      drawRunnerAvatar(c, row, avatarImg, avatarCx, avatarCy, avatarR, {
        ringColor: AMBER,
        ringWidth: isPillRow ? 1.8 : 1.4,
        fallbackBg: '#1E293B',
        textColor: INK,
      });

      let nameX: number;
      if (isPillRow) {
        const rkW = 30;
        const rkH = 24;
        const rkX = avatarCx + avatarR + 10;
        const rkY = pillY + Math.round((pillH - rkH) / 2);
        fillRoundedRect(c, rkX, rkY, rkW, rkH, 6, AMBER_SOFT, AMBER_BORDER, 1);
        const rkFont = edFont(MONO_FONT, 13, 700);
        const rkBox = edMeasureBox(c, row.rankText, rkFont);
        edDrawLine(c, row.rankText, rkX + rkW / 2, rkY + Math.round((rkH - rkBox.height) / 2), rkFont, 'center', AMBER);
        nameX = rkX + rkW + 12;
      } else {
        const prefix = row.rankText === '—' ? '•' : `${Number(row.rankText)}.`;
        const rkFont = edFont(MONO_FONT, 15, 700);
        const rkX = avatarCx + avatarR + 8;
        edDrawLine(c, prefix, rkX, pillY + (pillH - rkFont.size * 1.1) / 2, rkFont, 'left', AMBER);
        nameX = rkX + 26;
      }

      const rowRightPad = isPillRow ? 14 : 2;
      let rightReserve = rowRightPad;
      let scoreLeftX = rx + colW - rowRightPad;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, isPillRow ? 17 : 15, 500);
        edDrawLine(c, dStr, rx + colW - rightReserve, pillY + (pillH - dFont.size * 1.1) / 2, dFont, 'right', MUTED);
        rightReserve += edWidth(c, dStr, dFont) + 10;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, isPillRow ? 22 : 19, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        scoreLeftX = rx + colW - rightReserve - sw;
        edDrawLine(c, row.scoreFormatted, rx + colW - rightReserve, pillY + (pillH - sFont.size * 1.1) / 2, sFont, 'right', row.isWinner ? AMBER : INK);
        rightReserve += sw + 12;
      }

      const maxNameW = Math.max(54, rx + colW - rightReserve - nameX);
      const fittedNameFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, isPillRow ? 21 : 17, 600), 13);
      const dispName = edTruncate(c, row.playerName, maxNameW, fittedNameFont);
      const nameTop = pillY + (pillH - fittedNameFont.size * 1.1) / 2;
      edDrawLine(c, dispName, nameX, nameTop, fittedNameFont, 'left', INK);

      if (row.scoreFormatted !== undefined) {
        const nameEndX = nameX + edWidth(c, dispName, fittedNameFont);
        drawDottedLeader(c, nameEndX, scoreLeftX, nameTop + fittedNameFont.size * 0.72, DOT_COLOR, 11, 1.5);
      }

      if (!isPillRow && rIdx < rowCount - 1) {
        drawRule(c, rx, ry + rowH - 1, rx + colW, ry + rowH - 1, 'rgba(255,255,255,0.06)', 1);
      }
    });

    if (part.boardOverflow > 0) {
      const ov = `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''}`;
      edDrawLine(c, ov, PAD_X + 24, rowsStartY + rowCount * rowH + 4, edFont(BODY_FONT, 15, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + boardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: boardH });
    cursorY = boardBottom;
  }

  // ==================== 5. CONTENT-HUGGING DISPATCH + LORE CARD ====================
  const dispatchTop = cursorY + gap3;
  const dispatchBottom = dispatchTop + dispatchCardH;
  fillRoundedRect(c, PAD_X, dispatchTop, CW, dispatchCardH, 16, CARD, BORDER, 1.2);
  fillRoundedRect(c, PAD_X + 18, dispatchTop + dispPadTop, 4, dispatchCardH - dispPadTop - dispPadBottom, 2, AMBER);
  edDrawLine(c, 'DISPATCH', dispX, dispatchTop + dispPadTop, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);
  const drawnDispH = edDrawLines(c, dLines, dispX, dispatchTop + dispPadTop + dispLabelH, dFont, 'left', INK, leadRatio);
  if (showLore && loreLines.length) {
    edDrawLines(c, loreLines, dispX, dispatchTop + dispPadTop + dispLabelH + drawnDispH + 10, loreFont, 'left', AMBER, 1.3);
  }

  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispatchCardH });

  // ==================== 6. MOVIE CREDITS FOOTER ====================
  const creditsTop = dispatchBottom + gap4;
  drawRule(c, PAD_X, creditsTop, ED_W - PAD_X, creditsTop, BORDER, 1.2);

  const baseTrack = d.musicTitle
    ? `SOUNDTRACK: “${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist
    ? `SOUNDTRACK: ${d.musicArtist}`
    : '';
  let soundtrackStr = baseTrack;
  if (tier === 'rich' && baseTrack && d.musicQuote?.trim()) {
    const withQuote = `${baseTrack} · “${d.musicQuote.trim()}”`;
    if (edWidth(c, withQuote, edFont(BODY_FONT, 14, 600)) <= CW) {
      soundtrackStr = withQuote;
    }
  }
  if (soundtrackStr) {
    const sf = edFit(c, soundtrackStr, CW, edFont(BODY_FONT, 18, 600), 13);
    edDrawLine(c, edTruncate(c, soundtrackStr, CW, sf), ED_W / 2, creditsTop + 14, sf, 'center', INK);
  }

  const metaCredit = [d.locationName, d.durationFormatted, d.playerCountFormatted, d.dateFormatted, `NO. ${d.playNumber}`].filter(Boolean).join(' · ');
  if (metaCredit) {
    const mf = edFit(c, metaCredit, CW, edFont(MONO_FONT, 14, 600, false, 0.04), 11);
    edDrawLine(c, edTruncate(c, metaCredit, CW, mf), ED_W / 2, creditsTop + 44, mf, 'center', MUTED);
  }

  edDrawLine(c, 'BOARDGAME VAULT // THE TABLE CHRONICLE', ED_W / 2, creditsTop + 74, edFont(MONO_FONT, 13, 700, false, 0.14), 'center', AMBER);
  sections.push({ name: 'credits', top: creditsTop, bottom: creditsTop + creditsH, height: creditsH });

  return buildLayoutMetrics(
    sections,
    {
      ...(hasBoard ? { runnersUp: { padTop: boardPadTop, padBottom: boardPadBottom } } : {}),
      dispatch: { padTop: dispPadTop, padBottom: dispPadBottom },
    },
    imgRect && frameRect ? { imageRect: imgRect, frameRect } : undefined
  );
}
