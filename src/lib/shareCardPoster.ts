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
  drawCircularAvatar,
  drawDottedLeader,
  drawFittedPlate,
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
  partitionSharePlayers,
  type AdaptiveLayoutMetrics,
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

const PAD_X = 48;
const CW = ED_W - PAD_X * 2; // 984

/** Style 3: Poster (gazette) — 2-Pass Adaptive Dark-Mode Drama Poster (#0B0D12 + #141923 + #F59E0B + #EF4444). */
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

  // 1. Deep dark base + dimmed backdrop + warm spotlight
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  if (hasImage && img) {
    const bdH = 600;
    const scale = Math.max(ED_W / img.naturalWidth, bdH / img.naturalHeight);
    const sw = ED_W / scale;
    const sh = bdH / scale;
    c.save();
    c.globalAlpha = 0.16;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, ED_W, bdH);
    c.restore();

    drawLinearFill(c, 0, 0, ED_W, bdH, [
      [0, 'rgba(11, 13, 18, 0.45)'],
      [0.58, 'rgba(11, 13, 18, 0.80)'],
      [1, BG],
    ]);
  }

  drawRadialFill(
    c,
    ED_W / 2,
    90,
    590,
    [
      [0, 'rgba(245, 158, 11, 0.24)'],
      [0.45, 'rgba(245, 158, 11, 0.08)'],
      [1, 'rgba(11, 13, 18, 0)'],
    ],
    { x: 0, y: 0, w: ED_W, h: 700 }
  );

  // 2. Poster Header
  const headerTop = 34;
  let y = headerTop;
  const gamePillText = `${d.gameTitle.toUpperCase()} · NO. ${d.playNumber}`;
  const badgeText = d.calloutBadge ? d.calloutBadge.toUpperCase() : '';
  const pillFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const isRedDrama = d.isNewRecord || d.isNewRecordLow || (d.mode === 'coop' && d.coopOutcome === 'lost');

  const gBox = edMeasureBox(c, gamePillText, pillFont);
  const bBox = badgeText ? edMeasureBox(c, badgeText, pillFont) : { width: 0 };
  const pillGap = badgeText ? 12 : 0;
  const maxTotalPillW = CW;
  const gPillW = Math.min(badgeText ? maxTotalPillW * 0.62 : maxTotalPillW, gBox.width + 28);
  const bPillW = badgeText ? Math.min(maxTotalPillW - gPillW - pillGap, bBox.width + 26) : 0;
  const totalPillsW = gPillW + (bPillW ? pillGap + bPillW : 0);
  const startPillX = (ED_W - totalPillsW) / 2;

  fillRoundedRect(c, startPillX, y, gPillW, 34, 17, AMBER_SOFT, AMBER_BORDER, 1.4);
  edDrawLine(c, edTruncate(c, gamePillText, gPillW - 20, pillFont), startPillX + gPillW / 2, y + 8, pillFont, 'center', AMBER);

  if (badgeText && bPillW > 0) {
    const bx = startPillX + gPillW + pillGap;
    fillRoundedRect(
      c,
      bx,
      y,
      bPillW,
      34,
      17,
      isRedDrama ? RED_SOFT : AMBER_SOFT,
      isRedDrama ? RED : AMBER_BORDER,
      1.4
    );
    edDrawLine(
      c,
      edTruncate(c, badgeText, bPillW - 18, pillFont),
      bx + bPillW / 2,
      y + 8,
      pillFont,
      'center',
      isRedDrama ? RED : INK
    );
  }
  y += 46;

  const kicker = 'THE TABLE CHRONICLE · SESSION RECAP';
  const kFont = edFit(c, kicker, CW, edFont(MONO_FONT, 14, 600, false, 0.14), 11);
  y += edDrawLine(c, kicker, ED_W / 2, y, kFont, 'center', MUTED) + 12;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC').toUpperCase();
  let hFont = edFont(DISPLAY_FONT, isSpacious ? 50 : 46, 800, false, 0.02);
  let hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 28) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  if (hFont.size <= 28) {
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  y += edDrawLines(c, hLines, ED_W / 2, y, hFont, 'center', INK, 1.13) + 10;

  if (d.historicalDrama?.trim()) {
    const dStr = `★ ${d.historicalDrama.trim().toUpperCase()} ★`;
    const df = edFit(c, dStr, CW, edFont(MONO_FONT, 16, 700, false, 0.08), 12);
    y += edDrawLine(c, edTruncate(c, dStr, CW, df), ED_W / 2, y, df, 'center', RED) + 8;
  }

  const sFont = edFont(BODY_FONT, isSpacious ? 22 : 20, 600, true);
  const sLines = edWrap(c, d.subhead, CW - 40, sFont, { balanced: true, maxLines: 2 });
  const headerBottom = y + edDrawLines(c, sLines, ED_W / 2, y, sFont, 'center', AMBER, 1.18);

  // ==================== PASS 1: MEASURE LOWER CARDS ====================
  const creditsTop = 1222;
  const creditsBottom = 1328;

  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(part.boardRows.length / cols) : 0;
  let rowH = hasBoard
    ? isSpacious
      ? rowCount <= 2 ? 66 : 58
      : rowCount >= 4 ? 44 : 52
    : 0;
  const boardHeaderH = hasBoard ? (isSpacious ? 48 : 44) : 0;
  const boardPadB = hasBoard ? (isSpacious ? 18 : 14) : 0;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 28 : 0;
  const computeBoardH = (rH: number) => (hasBoard ? boardHeaderH + rowCount * rH + boardOverflowH + boardPadB : 0);
  let boardH = computeBoardH(rowH);

  const dispX = PAD_X + 34;
  const dispW = CW - 54;
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  let dFont = edFont(BODY_FONT, isSpacious ? 26 : 22, 500);
  let leadRatio = isSpacious ? 1.44 : 1.34;
  let dLines = edWrap(c, dispatchText, dispW, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);
  const dispPadTop = isSpacious ? 50 : 44;
  const dispPadBottom = isSpacious ? 24 : 20;

  // ==================== PASS 2: FLEX ALLOCATION ====================
  let gap1 = isSpacious ? 30 : 24;
  let gap2 = hasBoard ? (isSpacious ? 34 : 24) : 0;
  let gap3 = isSpacious ? 34 : 24;
  let gap4 = isSpacious ? 28 : 22;

  const showcaseMin = hasBoard ? 265 : 320;
  const showcaseMax = hasBoard ? (isSpacious ? 385 : 320) : 440;

  while (
    headerBottom + gap1 + showcaseMin + (hasBoard ? gap2 + boardH : 0) + gap3 + (dispPadTop + dM.height + dispPadBottom) + gap4 > creditsTop &&
    dFont.size > 15
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.24, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, dispW, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let dispatchCardH = dispPadTop + dM.height + dispPadBottom;
  const fixedNonShowcase = gap1 + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4;
  let showcaseH = Math.min(showcaseMax, Math.max(showcaseMin, creditsTop - headerBottom - fixedNonShowcase));

  if (headerBottom + showcaseH + fixedNonShowcase > creditsTop) {
    gap1 = 20;
    gap2 = hasBoard ? 18 : 0;
    gap3 = 18;
    gap4 = 18;
    showcaseH = Math.max(250, Math.min(showcaseH, creditsTop - headerBottom - gap1 - (hasBoard ? gap2 + boardH : 0) - gap3 - dispatchCardH - gap4));
    const maxDispH = Math.max(96, creditsTop - headerBottom - gap1 - showcaseH - (hasBoard ? gap2 + boardH : 0) - gap3 - gap4);
    if (dispatchCardH > maxDispH) {
      const availTextH = Math.max(40, maxDispH - dispPadTop - 16);
      const maxL = Math.max(2, Math.floor(availTextH / Math.max(16, dM.step)));
      dLines = edWrap(c, dispatchText, dispW, dFont, { maxLines: maxL });
      dM = edMeasureLines(c, dLines, dFont, leadRatio);
      dispatchCardH = maxDispH;
    }
  }

  // Eliminate dead voids: absorb slack inside row height & dispatch card, keeping every gap 26-40px
  let slack = creditsTop - (headerBottom + gap1 + showcaseH + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4);
  if (slack > 0 && isSpacious && hasBoard) {
    const rowMax = rowCount <= 2 ? 74 : 64;
    const extraPerRow = Math.min(rowMax - rowH, Math.floor(slack / Math.max(1, rowCount)));
    if (extraPerRow > 0) {
      rowH += extraPerRow;
      boardH = computeBoardH(rowH);
      slack = creditsTop - (headerBottom + gap1 + showcaseH + gap2 + boardH + gap3 + dispatchCardH + gap4);
    }
  }
  if (slack > 0) {
    const gapCount = hasBoard ? 4 : 3;
    const perGap = Math.min(7, Math.floor(slack / gapCount));
    gap1 = Math.min(38, gap1 + perGap);
    if (hasBoard) gap2 = Math.min(40, gap2 + perGap);
    gap3 = Math.min(40, gap3 + perGap);
    gap4 = Math.min(36, gap4 + perGap);
    slack = creditsTop - (headerBottom + gap1 + showcaseH + (hasBoard ? gap2 + boardH : 0) + gap3 + dispatchCardH + gap4);
    if (slack > 0) {
      dispatchCardH += slack;
    }
  }

  // ==================== 3. CENTERED SHOWCASE (AVATAR + COVER) ====================
  const showcaseY = headerBottom + gap1;
  let plateW = 0;
  if (hasImage && img) {
    plateW = !photo && img.naturalWidth > 0 && img.naturalHeight > 0
      ? Math.min(336, Math.max(220, Math.round((showcaseH - 12) * (img.naturalWidth / img.naturalHeight)) + 12))
      : Math.min(340, Math.round(CW * 0.36));
  }

  const isSingleHero = part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1);
  if (isSingleHero && part.heroWinners[0]) {
    const winner = part.heroWinners[0];
    const avatarR = isSpacious ? 80 : 72; // 144..160px -> >= 135 cameo test bound
    const avatarD = avatarR * 2;
    const clusterGap = hasImage ? 48 : 0;
    const avatarTextGap = 28;
    const maxTextAllowed = Math.max(170, CW - plateW - clusterGap - avatarD - avatarTextGap);

    const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2
      ? `CHAMPION · ${d.winnerGameStreak}-WIN STREAK`
      : 'CHAMPION';
    const roleFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    const roleW = edWidth(c, roleLabel, roleFont) + 20;

    const nameFont = edFit(c, winner.playerName, maxTextAllowed, edFont(DISPLAY_FONT, isSpacious ? 44 : 38, 800), 20);
    const dispName = edTruncate(c, winner.playerName, maxTextAllowed, nameFont);
    const nameW = edWidth(c, dispName, nameFont);

    const scoreStr = d.mode === 'points' && winner.scoreFormatted ? `${winner.scoreFormatted} PTS` : '';
    const scoreFont = edFit(c, scoreStr || ' ', maxTextAllowed, edFont(MONO_FONT, isSpacious ? 52 : 44, 700), 24);
    const scoreW = scoreStr ? edWidth(c, scoreStr, scoreFont) : 0;

    const leadFont = edFont(BODY_FONT, isSpacious ? 20 : 18, 600);
    const leadStr = part.heroLeadText ? edTruncate(c, part.heroLeadText, maxTextAllowed, leadFont) : '';
    const leadW = leadStr ? edWidth(c, leadStr, leadFont) : 0;

    const textColW = Math.min(maxTextAllowed, Math.max(180, Math.ceil(Math.max(roleW, nameW, scoreW, leadW)) + 8));
    const heroClusterW = avatarD + avatarTextGap + textColW;
    const totalGroupW = heroClusterW + (hasImage ? clusterGap + plateW : 0);
    const groupStartX = PAD_X + Math.max(0, (CW - totalGroupW) / 2);

    const avatarX = groupStartX + avatarR;
    const avatarY = showcaseY + showcaseH / 2;
    drawCircularAvatar(c, winner.cameo, avatarX, avatarY, avatarR, {
      ringColor: AMBER,
      ringWidth: 4,
      bgColor: CARD,
      textColor: AMBER,
      glowColor: 'rgba(245, 158, 11, 0.36)',
      glowBlur: 24,
    });

    const infoX = groupStartX + avatarD + avatarTextGap;
    const rBox = edMeasureBox(c, roleLabel, roleFont);
    const rPillW = Math.min(textColW, rBox.width + 20);
    const nameBox = edMeasureBox(c, dispName, nameFont);
    const scoreBox = scoreStr ? edMeasureBox(c, scoreStr, scoreFont) : { height: 0 };
    const leadBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { height: 0 };
    const stackH = 28 + 12 + nameBox.height + (scoreStr ? 8 + scoreBox.height : 0) + (leadStr ? 8 + leadBox.height : 0);
    let ty = showcaseY + Math.max(12, (showcaseH - stackH) / 2);

    fillRoundedRect(c, infoX, ty, rPillW, 28, 6, AMBER);
    edDrawLine(c, edTruncate(c, roleLabel, rPillW - 12, roleFont), infoX + 10, ty + 5, roleFont, 'left', '#0B0D12');
    ty += 28 + 12;

    ty += edDrawLine(c, dispName, infoX, ty, nameFont, 'left', INK);
    if (scoreStr) {
      ty += 8 + edDrawLine(c, scoreStr, infoX, ty + 8, scoreFont, 'left', AMBER);
    }
    if (leadStr) {
      edDrawLine(c, leadStr, infoX, ty + 8, leadFont, 'left', scoreStr ? MUTED : AMBER);
    }

    if (hasImage && img) {
      drawFittedPlate(c, img, groupStartX + heroClusterW + clusterGap, showcaseY, plateW, showcaseH, photo, {
        borderRadius: 12,
        padding: 6,
        bgColor: CARD,
        borderColor: AMBER_BORDER,
        borderWidth: 1.8,
        shadowColor: 'rgba(245, 158, 11, 0.24)',
        shadowBlur: 24,
      });
    }
  } else {
    const clusterGap = hasImage ? 36 : 0;
    const heroW = CW - plateW - clusterGap;
    const heroCenterX = PAD_X + heroW / 2;

    if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
      const pill = part.heroBadge;
      const pf = edFont(MONO_FONT, 15, 700, false, 0.08);
      const pBox = edMeasureBox(c, pill, pf);
      const pw = Math.min(heroW, pBox.width + 24);
      fillRoundedRect(c, heroCenterX - pw / 2, showcaseY + 12, pw, 28, 6, AMBER);
      edDrawLine(c, pill, heroCenterX, showcaseY + 17, pf, 'center', '#0B0D12');

      const radius = 50;
      const gap = 24;
      const colW = (heroW - gap) / 2;
      const cy = showcaseY + Math.round(showcaseH * 0.43);
      part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
        const cx = PAD_X + colW * idx + colW / 2 + gap * idx;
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
        const pts = `${part.heroScoreFormatted} PTS`;
        edDrawLine(c, pts, heroCenterX, showcaseY + showcaseH - 44, edFont(MONO_FONT, 30, 700), 'center', AMBER);
      }
    } else {
      const isCoopLoss = part.heroKind === 'coop' && !part.coopWon;
      const accent = isCoopLoss ? RED : AMBER;
      fillRoundedRect(c, PAD_X, showcaseY + 14, heroW, showcaseH - 28, 18, CARD, isCoopLoss ? RED : AMBER_BORDER, 1.5);
      edDrawLine(
        c,
        part.heroKind === 'coop' ? 'CO-OP VERDICT' : 'SHARED VICTORY',
        heroCenterX,
        showcaseY + 42,
        edFont(MONO_FONT, 15, 700, false, 0.10),
        'center',
        MUTED
      );
      const titleStr = part.heroBadge;
      const tf = edFit(c, titleStr, heroW - 40, edFont(DISPLAY_FONT, 42, 800), 22);
      const tH = edDrawLine(c, titleStr, heroCenterX, showcaseY + 76, tf, 'center', accent);
      if (part.heroScoreFormatted) {
        const pts = `${part.heroScoreFormatted} PTS`;
        edDrawLine(c, pts, heroCenterX, showcaseY + 76 + tH + 14, edFit(c, pts, heroW - 40, edFont(MONO_FONT, 42, 700), 24), 'center', INK);
      }
      if (part.heroLeadText) {
        const lf = edFit(c, part.heroLeadText, heroW - 40, edFont(BODY_FONT, 19, 600), 14);
        edDrawLine(c, edTruncate(c, part.heroLeadText, heroW - 40, lf), heroCenterX, showcaseY + showcaseH - 64, lf, 'center', MUTED);
      }
    }

    if (hasImage && img) {
      drawFittedPlate(c, img, ED_W - PAD_X - plateW, showcaseY, plateW, showcaseH, photo, {
        borderRadius: 12,
        padding: 6,
        bgColor: CARD,
        borderColor: AMBER_BORDER,
        borderWidth: 1.8,
        shadowColor: 'rgba(245, 158, 11, 0.24)',
        shadowBlur: 24,
      });
    }
  }

  const sections: LayoutSectionBox[] = [
    { name: 'header', top: headerTop, bottom: headerBottom, height: headerBottom - headerTop },
    { name: 'showcase', top: showcaseY, bottom: showcaseY + showcaseH, height: showcaseH },
  ];

  // ==================== 4. DARK SCOREBOARD WITH DOTTED LEADERS ====================
  let cursorY = showcaseY + showcaseH;
  if (hasBoard) {
    const boardTop = cursorY + gap2;
    fillRoundedRect(c, PAD_X, boardTop, CW, boardH, 18, CARD, BORDER, 1.2);
    edDrawLine(c, part.boardTitle, PAD_X + 24, boardTop + 16, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);

    const colGap = 28;
    const colW = cols === 2 ? (CW - 48 - colGap) / 2 : CW - 48;
    const rowsStartY = boardTop + boardHeaderH;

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
      const nFont = edFont(BODY_FONT, isSpacious ? 23 : 20, 600);
      const fittedNameFont = edFit(c, row.playerName, maxNameW, nFont, 14);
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
      edDrawLine(c, ov, PAD_X + 24, rowsStartY + rowCount * rowH + 2, edFont(BODY_FONT, 15, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + boardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: boardH });
    cursorY = boardBottom;
  }

  // ==================== 5. DARK DISPATCH CARD ====================
  const dispatchTop = cursorY + gap3;
  const dispatchBottom = dispatchTop + dispatchCardH;
  fillRoundedRect(c, PAD_X, dispatchTop, CW, dispatchCardH, 16, CARD, BORDER, 1.2);
  fillRoundedRect(c, PAD_X + 18, dispatchTop + 20, 4, dispatchCardH - 40, 2, AMBER);
  edDrawLine(c, 'DISPATCH', dispX, dispatchTop + 18, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);

  const labelBottom = dispatchTop + 44;
  const copyBoxH = Math.max(40, dispatchBottom - 16 - labelBottom);
  const textTop = labelBottom + Math.max(0, (copyBoxH - dM.height) * 0.42);
  edDrawLines(c, dLines, dispX, textTop, dFont, 'left', INK, leadRatio);

  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispatchCardH });

  // ==================== 6. MOVIE CREDITS FOOTER ====================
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

  const brand = 'BOARDGAME VAULT // THE TABLE CHRONICLE';
  edDrawLine(c, brand, ED_W / 2, creditsTop + 80, edFont(MONO_FONT, 13, 700, false, 0.14), 'center', AMBER);

  sections.push({ name: 'credits', top: creditsTop, bottom: creditsBottom, height: creditsBottom - creditsTop });
  return buildLayoutMetrics(sections);
}
