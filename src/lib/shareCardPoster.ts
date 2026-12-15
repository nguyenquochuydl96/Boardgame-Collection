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
  drawBlurredBackdrop,
  drawCircularAvatar,
  drawCoverInRect,
  drawDottedLeader,
  drawLinearFill,
  drawRadialFill,
  drawRule,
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
} from './shareCardEditorial';

const BG = '#0B0D12';
const CARD = '#141923';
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
const CW = ED_W - PAD_X * 2; // 968 — aligned flush across Showcase, RUNNERS-UP & DISPATCH

/** Style 3: Poster (gazette) — Content-Hugging Dark-Mode Drama Poster with zero ghost box text. */
export function drawPoster(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): AdaptiveLayoutMetrics {
  const part = partitionSharePlayers(d, cameos);
  const isSpacious = part.boardRows.length <= 3;
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;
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
  const gamePillText = `${d.gameTitle.toUpperCase()} · NO. ${d.playNumber}`;
  const badgeText = d.calloutBadge ? d.calloutBadge.toUpperCase() : '';
  const pillFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const isRedDrama = d.isNewRecord || d.isNewRecordLow || (d.mode === 'coop' && d.coopOutcome === 'lost');

  const gBox = edMeasureBox(c, gamePillText, pillFont);
  const bBox = badgeText ? edMeasureBox(c, badgeText, pillFont) : { width: 0 };
  const pillGap = badgeText ? 12 : 0;
  const gPillW = Math.min(badgeText ? CW * 0.62 : CW, gBox.width + 28);
  const bPillW = badgeText ? Math.min(CW - gPillW - pillGap, bBox.width + 26) : 0;
  const totalPillsW = gPillW + (bPillW ? pillGap + bPillW : 0);

  const kicker = 'THE TABLE CHRONICLE · SESSION RECAP';
  const kFont = edFit(c, kicker, CW, edFont(MONO_FONT, 14, 600, false, 0.14), 11);
  const kickerH = edMeasureBox(c, kicker, kFont).height;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC').toUpperCase();
  let hFont = edFont(DISPLAY_FONT, isSpacious ? 48 : 44, 800, false, 0.02);
  let hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 28) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  if (hFont.size <= 28) {
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  const hM = edMeasureLines(c, hLines, hFont, 1.13);

  const dramaClean = d.historicalDrama?.trim() ? `★ ${d.historicalDrama.trim().toUpperCase()} ★` : '';
  const dramaFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  const dramaH = dramaClean ? edMeasureBox(c, dramaClean, dramaFont).height + 8 : 0;

  const sFont = edFont(BODY_FONT, isSpacious ? 22 : 20, 600, true);
  const sLines = edWrap(c, d.subhead, CW - 40, sFont, { balanced: true, maxLines: 2 });
  const sM = edMeasureLines(c, sLines, sFont, 1.18);

  const headerH = 34 + 14 + kickerH + 12 + hM.height + 10 + dramaH + sM.height;

  // Runners-up Scoreboard (content-hugging padTop = padBottom = 22)
  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(part.boardRows.length / cols) : 0;
  const rowH = hasBoard
    ? isSpacious
      ? rowCount <= 2 ? 60 : 56
      : rowCount >= 4 ? 44 : 50
    : 0;
  const boardPadTop = 22;
  const boardPadBottom = 22;
  const boardTitleH = 26;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 24 : 0;
  const boardH = hasBoard ? boardPadTop + boardTitleH + rowCount * rowH + boardOverflowH + boardPadBottom : 0;

  // Dispatch Card (content-hugging padTop = padBottom = 24)
  const dispX = PAD_X + 34;
  const dispW = CW - 56;
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  let dFont = edFont(BODY_FONT, isSpacious ? 26 : 22, 500);
  let leadRatio = isSpacious ? 1.44 : 1.34;
  let dLines = edWrap(c, dispatchText, dispW, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);
  const dispPadTop = 24;
  const dispPadBottom = 24;
  const dispLabelH = 26;

  const creditsH = 104;
  const baseCreditsBottom = 1326;
  const baseHeaderTop = 36;
  const totalBudget = baseCreditsBottom - baseHeaderTop; // 1290

  // ==================== PASS 2: CONTENT-HUGGING VERTICAL DISTRIBUTION ====================
  let gap1 = isSpacious ? 30 : 24;
  let gap2 = hasBoard ? (isSpacious ? 32 : 24) : 0;
  let gap3 = isSpacious ? 32 : 24;
  let gap4 = isSpacious ? 28 : 22;

  const showcaseMin = hasBoard ? 265 : 320;
  const showcaseMax = hasBoard ? (isSpacious ? 410 : 335) : 450;

  while (
    headerH + gap1 + showcaseMin + (hasBoard ? gap2 + boardH : 0) + gap3 + (dispPadTop + dispLabelH + dM.height + dispPadBottom) + gap4 + creditsH > totalBudget &&
    dFont.size > 15
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.24, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, dispW, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let dispatchCardH = dispPadTop + dispLabelH + dM.height + dispPadBottom;
  const fixedOther = headerH + gap1 + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH;
  let showcaseH = Math.min(showcaseMax, Math.max(showcaseMin, totalBudget - fixedOther));

  if (fixedOther + showcaseH > totalBudget) {
    gap1 = 20;
    gap2 = hasBoard ? 18 : 0;
    gap3 = 18;
    gap4 = 18;
    showcaseH = Math.max(245, Math.min(showcaseH, totalBudget - headerH - gap1 - (hasBoard ? gap2 + boardH : 0) - gap3 - dispatchCardH - gap4 - creditsH));
    const maxDispH = Math.max(88, totalBudget - headerH - gap1 - showcaseH - (hasBoard ? gap2 + boardH : 0) - gap3 - gap4 - creditsH);
    if (dispatchCardH > maxDispH) {
      const availTextH = Math.max(36, maxDispH - dispPadTop - dispLabelH - dispPadBottom);
      const maxL = Math.max(2, Math.floor(availTextH / Math.max(16, dM.step)));
      dLines = edWrap(c, dispatchText, dispW, dFont, { maxLines: maxL });
      dM = edMeasureLines(c, dLines, dFont, leadRatio);
      dispatchCardH = dispPadTop + dispLabelH + dM.height + dispPadBottom;
    }
  }

  // Remaining slack: enlarge dispatch font up to 28px & balance gaps <= 42px (NEVER bloat box padBottom!)
  let slack = totalBudget - (headerH + gap1 + showcaseH + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH);
  if (slack > 28 && isSpacious && dFont.size < 28) {
    const nextFont = { ...dFont, size: Math.min(28, dFont.size + 2) };
    const nextLines = edWrap(c, dispatchText, dispW, nextFont);
    const nextM = edMeasureLines(c, nextLines, nextFont, 1.44);
    const nextCardH = dispPadTop + dispLabelH + nextM.height + dispPadBottom;
    if (nextCardH - dispatchCardH <= slack - 16) {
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
    const perGap = Math.min(10, Math.floor(slack / gapSlots));
    gap1 = Math.min(42, gap1 + perGap);
    if (hasBoard) gap2 = Math.min(42, gap2 + perGap);
    gap3 = Math.min(42, gap3 + perGap);
    gap4 = Math.min(38, gap4 + perGap);
    slack = totalBudget - (headerH + gap1 + showcaseH + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4 + creditsH);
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
  y += 48;
  y += edDrawLine(c, kicker, ED_W / 2, y, kFont, 'center', MUTED) + 12;
  y += edDrawLines(c, hLines, ED_W / 2, y, hFont, 'center', INK, 1.13) + 10;
  if (dramaClean) {
    y += edDrawLine(c, edTruncate(c, dramaClean, CW, dramaFont), ED_W / 2, y, dramaFont, 'center', RED) + 8;
  }
  const headerBottom = headerTop + headerH;
  edDrawLines(c, sLines, ED_W / 2, y, sFont, 'center', AMBER, 1.18);

  // ==================== 3. DRAW GRID-LOCKED SHOWCASE (PAD_X..ED_W-PAD_X) ====================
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
  const heroCenterY = imgRect ? imgRect.y + imgRect.h / 2 : showcaseY + showcaseH / 2;
  const isSingleHero = part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1);

  if (isSingleHero && part.heroWinners[0]) {
    const winner = part.heroWinners[0];
    const avatarR = isSpacious ? 82 : 72; // 144..164px -> >= 135 cameo bound
    const avatarX = heroLeft + avatarR + 6;
    drawCircularAvatar(c, winner.cameo, avatarX, heroCenterY, avatarR, {
      ringColor: AMBER,
      ringWidth: 4,
      bgColor: CARD,
      textColor: AMBER,
      glowColor: 'rgba(245, 158, 11, 0.36)',
      glowBlur: 24,
    });

    const infoX = avatarX + avatarR + 28;
    const infoW = Math.max(150, heroRight - infoX);

    const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2
      ? `CHAMPION · ${d.winnerGameStreak}-WIN STREAK`
      : 'CHAMPION';
    const roleFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    const rBox = edMeasureBox(c, roleLabel, roleFont);
    const rPillW = Math.min(infoW, rBox.width + 20);

    const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, isSpacious ? 44 : 38, 800), 20);
    const dispName = edTruncate(c, winner.playerName, infoW, nameFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);

    const scoreNum = winner.scoreFormatted || '';
    const scoreFont = edFit(c, scoreNum || '0', infoW - 60, edFont(MONO_FONT, isSpacious ? 52 : 44, 700), 26);
    const unitFont = edFont(MONO_FONT, Math.round(scoreFont.size * 0.56), 700);
    const sm = scoreNum && d.mode === 'points'
      ? measureScoreWithUnit(c, scoreNum, 'PTS', scoreFont, unitFont, 10)
      : { height: 0, width: 0 };

    const leadFont = edFont(BODY_FONT, isSpacious ? 20 : 18, 600);
    const leadStr = part.heroLeadText ? edTruncate(c, part.heroLeadText, infoW, leadFont) : '';
    const leadBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { height: 0 };

    const stackH = 28 + 12 + nameBox.height + (sm.height ? 8 + sm.height : 0) + (leadStr ? 8 + leadBox.height : 0);
    let ty = heroCenterY - Math.round(stackH / 2);

    fillRoundedRect(c, infoX, ty, rPillW, 28, 6, AMBER);
    edDrawLine(c, edTruncate(c, roleLabel, rPillW - 12, roleFont), infoX + 10, ty + 5, roleFont, 'left', '#0B0D12');
    ty += 40;

    ty += edDrawLine(c, dispName, infoX, ty, nameFont, 'left', INK);
    if (sm.height > 0 && scoreNum) {
      ty += 8 + drawScoreWithUnit(c, scoreNum, 'PTS', infoX, ty + 8, scoreFont, unitFont, 'left', AMBER, AMBER, 10).height;
    }
    if (leadStr) {
      edDrawLine(c, leadStr, infoX, ty + 8, leadFont, 'left', sm.height ? MUTED : AMBER);
    }
  } else {
    const heroCenterX = heroLeft + heroW / 2;
    if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
      const pill = part.heroBadge;
      const pf = edFont(MONO_FONT, 15, 700, false, 0.08);
      const pw = Math.min(heroW, edWidth(c, pill, pf) + 24);
      fillRoundedRect(c, heroCenterX - pw / 2, showcaseY + 12, pw, 28, 6, AMBER);
      edDrawLine(c, pill, heroCenterX, showcaseY + 17, pf, 'center', '#0B0D12');

      const radius = 50;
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
        const nf = edFit(c, wItem.playerName, colW - 8, edFont(DISPLAY_FONT, 25, 800), 16);
        edDrawLine(c, edTruncate(c, wItem.playerName, colW - 8, nf), cx, cy + radius + 12, nf, 'center', INK);
      });
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', heroCenterX, showcaseY + showcaseH - 44, edFont(MONO_FONT, 30, 700), edFont(MONO_FONT, 18, 700), 'center', AMBER, AMBER, 8);
      }
    } else {
      const isCoopLoss = part.heroKind === 'coop' && !part.coopWon;
      const accent = isCoopLoss ? RED : AMBER;
      fillRoundedRect(c, heroLeft, showcaseY + 12, heroW, showcaseH - 24, 18, CARD, isCoopLoss ? RED : AMBER_BORDER, 1.5);
      edDrawLine(
        c,
        part.heroKind === 'coop' ? 'CO-OP VERDICT' : 'SHARED VICTORY',
        heroCenterX,
        showcaseY + 38,
        edFont(MONO_FONT, 15, 700, false, 0.10),
        'center',
        MUTED
      );
      const tf = edFit(c, part.heroBadge, heroW - 40, edFont(DISPLAY_FONT, 42, 800), 22);
      const tH = edDrawLine(c, part.heroBadge, heroCenterX, showcaseY + 72, tf, 'center', accent);
      if (part.heroScoreFormatted) {
        drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', heroCenterX, showcaseY + 72 + tH + 14, edFit(c, part.heroScoreFormatted, heroW - 100, edFont(MONO_FONT, 42, 700), 24), edFont(MONO_FONT, 22, 700), 'center', INK, MUTED, 9);
      }
      if (part.heroLeadText) {
        const lf = edFit(c, part.heroLeadText, heroW - 40, edFont(BODY_FONT, 19, 600), 14);
        edDrawLine(c, edTruncate(c, part.heroLeadText, heroW - 40, lf), heroCenterX, showcaseY + showcaseH - 58, lf, 'center', MUTED);
      }
    }
  }

  const sections: LayoutSectionBox[] = [
    { name: 'header', top: headerTop, bottom: headerBottom, height: headerH },
    { name: 'showcase', top: showcaseY, bottom: showcaseY + showcaseH, height: showcaseH },
  ];

  // ==================== 4. CONTENT-HUGGING RUNNERS-UP CARD ====================
  let cursorY = showcaseY + showcaseH;
  if (hasBoard) {
    const boardTop = cursorY + gap2;
    fillRoundedRect(c, PAD_X, boardTop, CW, boardH, 18, CARD, BORDER, 1.2);
    edDrawLine(c, part.boardTitle, PAD_X + 24, boardTop + boardPadTop, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);

    const colGap = 28;
    const colW = cols === 2 ? (CW - 48 - colGap) / 2 : CW - 48;
    const rowsStartY = boardTop + boardPadTop + boardTitleH;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + 24 + colIdx * (colW + colGap);
      const ry = rowsStartY + rIdx * rowH;

      const prefix = row.rankText === '—' ? '•' : `${Number(row.rankText)}.`;
      const rkFont = edFont(MONO_FONT, isSpacious ? 19 : 17, 700);
      edDrawLine(c, prefix, rx, ry + (rowH - rkFont.size * 1.1) / 2, rkFont, 'left', AMBER);

      let rightReserve = 0;
      let scoreLeftX = rx + colW;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, isSpacious ? 18 : 16, 500);
        edDrawLine(c, dStr, rx + colW, ry + (rowH - dFont.size * 1.1) / 2, dFont, 'right', MUTED);
        rightReserve += edWidth(c, dStr, dFont) + 12;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, isSpacious ? 24 : 20, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        scoreLeftX = rx + colW - rightReserve - sw;
        edDrawLine(c, row.scoreFormatted, rx + colW - rightReserve, ry + (rowH - sFont.size * 1.1) / 2, sFont, 'right', row.isWinner ? AMBER : INK);
        rightReserve += sw + 14;
      }

      const nameX = rx + 38;
      const maxNameW = Math.max(60, colW - 38 - rightReserve);
      const fittedNameFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, isSpacious ? 22 : 19, 600), 14);
      const dispName = edTruncate(c, row.playerName, maxNameW, fittedNameFont);
      const nameTop = ry + (rowH - fittedNameFont.size * 1.1) / 2;
      edDrawLine(c, dispName, nameX, nameTop, fittedNameFont, 'left', INK);

      if (row.scoreFormatted !== undefined) {
        const nameEndX = nameX + edWidth(c, dispName, fittedNameFont);
        drawDottedLeader(c, nameEndX, scoreLeftX, nameTop + fittedNameFont.size * 0.72, DOT_COLOR, 11, 1.5);
      }

      if (rIdx < rowCount - 1) {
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

  // ==================== 5. CONTENT-HUGGING DISPATCH CARD ====================
  const dispatchTop = cursorY + gap3;
  const dispatchBottom = dispatchTop + dispatchCardH;
  fillRoundedRect(c, PAD_X, dispatchTop, CW, dispatchCardH, 16, CARD, BORDER, 1.2);
  fillRoundedRect(c, PAD_X + 18, dispatchTop + dispPadTop, 4, dispatchCardH - dispPadTop - dispPadBottom, 2, AMBER);
  edDrawLine(c, 'DISPATCH', dispX, dispatchTop + dispPadTop, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);
  edDrawLines(c, dLines, dispX, dispatchTop + dispPadTop + dispLabelH, dFont, 'left', INK, leadRatio);

  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispatchCardH });

  // ==================== 6. MOVIE CREDITS FOOTER ====================
  const creditsTop = dispatchBottom + gap4;
  drawRule(c, PAD_X, creditsTop, ED_W - PAD_X, creditsTop, BORDER, 1.2);

  const soundtrackStr = d.musicTitle
    ? `SOUNDTRACK: “${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist
    ? `SOUNDTRACK: ${d.musicArtist}`
    : '';
  if (soundtrackStr) {
    const sf = edFit(c, soundtrackStr, CW, edFont(BODY_FONT, 18, 600), 13);
    edDrawLine(c, edTruncate(c, soundtrackStr, CW, sf), ED_W / 2, creditsTop + 16, sf, 'center', INK);
  }

  const metaCredit = [d.locationName, d.durationFormatted, d.playerCountFormatted, d.dateFormatted].filter(Boolean).join(' · ');
  if (metaCredit) {
    const mf = edFit(c, metaCredit, CW, edFont(MONO_FONT, 15, 600, false, 0.04), 11);
    edDrawLine(c, edTruncate(c, metaCredit, CW, mf), ED_W / 2, creditsTop + 48, mf, 'center', MUTED);
  }

  edDrawLine(c, 'BOARDGAME VAULT // THE TABLE CHRONICLE', ED_W / 2, creditsTop + 80, edFont(MONO_FONT, 13, 700, false, 0.14), 'center', AMBER);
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
