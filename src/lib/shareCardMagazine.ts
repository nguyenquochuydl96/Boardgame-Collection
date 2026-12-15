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
  drawFittedPlate,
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
  type PartitionedPlayers,
} from './shareCardEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const BORDER = '#E2E8E5';
const MINT = '#A7C4BC';

const PAD_X = 44;
const CW = ED_W - PAD_X * 2; // 992

function drawWinnerHeroCard(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number,
  isSpacious: boolean
): void {
  fillRoundedRect(c, x, y, w, h, 18, BG);
  const innerPadX = 20;
  const innerW = w - innerPadX * 2;

  if (part.heroKind === 'coop') {
    const won = Boolean(part.coopWon);
    const labelColor = won ? EMERALD : CORAL;
    edDrawLine(c, 'CO-OP SESSION', x + innerPadX, y + 18, edFont(MONO_FONT, 15, 700, false, 0.08), 'left', MUTED);
    const verdictFont = edFit(c, part.heroBadge, innerW - 150, edFont(DISPLAY_FONT, 34, 800), 20);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 48, verdictFont, 'left', labelColor);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      const ptsFont = edFit(c, pts, 170, edFont(MONO_FONT, 30, 700), 16);
      edDrawLine(c, pts, x + w - innerPadX, y + 48, ptsFont, 'right', CORAL);
    }
    const leadFont = edFit(c, part.heroLeadText, innerW, edFont(BODY_FONT, 19, 600), 14);
    edDrawLine(c, part.heroLeadText, x + innerPadX, y + h - 38, leadFont, 'left', MUTED);
    return;
  }

  if (part.heroKind === 'multi_tie' || (part.heroKind === 'win_only' && part.heroWinners.length > 2)) {
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 18, edFont(MONO_FONT, 15, 700, false, 0.08), 'left', CORAL);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS EACH`;
      const ptsFont = edFit(c, pts, innerW, edFont(MONO_FONT, 36, 700), 20);
      edDrawLine(c, pts, x + innerPadX, y + 48, ptsFont, 'left', EMERALD);
    } else {
      const names = part.heroWinners.map((wItem) => wItem.playerName).join(', ');
      const nf = edFit(c, names, innerW, edFont(DISPLAY_FONT, 24, 700), 15);
      edDrawLine(c, edTruncate(c, names, innerW, nf), x + innerPadX, y + 52, nf, 'left', INK);
    }
    const sub = part.heroLeadText || 'Full shared standings listed below';
    edDrawLine(c, sub, x + innerPadX, y + h - 38, edFit(c, sub, innerW, edFont(BODY_FONT, 18, 600), 13), 'left', MUTED);
    return;
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 14, edFont(MONO_FONT, 14, 700, false, 0.08), 'left', CORAL);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      edDrawLine(c, pts, x + w - innerPadX, y + 12, edFit(c, pts, 180, edFont(MONO_FONT, 22, 700), 14), 'right', EMERALD);
    }
    const radius = 34;
    const colGap = 14;
    const colW = (innerW - colGap) / 2;
    const cy = y + 42 + Math.max(radius + 4, (h - 50) / 2);
    part.heroWinners.slice(0, 2).forEach((winner, idx) => {
      const cx = x + innerPadX + idx * (colW + colGap) + radius;
      drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
        ringColor: EMERALD,
        ringWidth: 3,
        bgColor: CARD_BG,
        textColor: EMERALD,
      });
      const textX = cx + radius + 12;
      const maxNameW = Math.max(60, x + innerPadX + idx * (colW + colGap) + colW - textX);
      const nameFont = edFit(c, winner.playerName, maxNameW, edFont(DISPLAY_FONT, 22, 800), 14);
      edDrawLine(c, edTruncate(c, winner.playerName, maxNameW, nameFont), textX, cy - 16, nameFont, 'left', INK);
      if (winner.scoreFormatted && d.mode === 'points') {
        edDrawLine(c, `${winner.scoreFormatted} pts`, textX, cy + 12, edFont(MONO_FONT, 15, 600), 'left', MUTED);
      }
    });
    return;
  }

  // Single winner: balanced 2-column layout (Left: Avatar + Name, Right: Coral Score + Margin)
  const winner = part.heroWinners[0];
  if (!winner) return;
  const radius = isSpacious ? 52 : 48; // 96..104px -> >= 90px test bound
  const cx = x + innerPadX + radius;
  const cy = y + h / 2;
  drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
    ringColor: EMERALD,
    ringWidth: 3.5,
    bgColor: CARD_BG,
    textColor: EMERALD,
  });

  const infoX = cx + radius + 18;
  const rightAlignX = x + w - innerPadX;
  const tagText = d.winnerGameStreak && d.winnerGameStreak >= 2
    ? `WINNER · ${d.winnerGameStreak}-WIN STREAK`
    : 'WINNER';
  const tagFont = edFont(MONO_FONT, 14, 700, false, 0.08);

  if (d.mode === 'points' && winner.scoreFormatted) {
    const scoreStr = `${winner.scoreFormatted} PTS`;
    const scoreBoxMaxW = Math.round(w * 0.34);
    const scoreFont = edFit(c, scoreStr, scoreBoxMaxW, edFont(MONO_FONT, isSpacious ? 40 : 34, 700), 22);
    const actualScoreW = edWidth(c, scoreStr, scoreFont);
    const dividerX = rightAlignX - actualScoreW - 22;

    // Left identity column (never collides with divider)
    const nameMaxW = Math.max(100, dividerX - infoX - 16);
    const nameFont = edFit(c, winner.playerName, nameMaxW, edFont(DISPLAY_FONT, isSpacious ? 34 : 29, 800), 17);
    const dispName = edTruncate(c, winner.playerName, nameMaxW, nameFont);
    const tagBox = edMeasureBox(c, tagText, tagFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);
    const leftH = tagBox.height + 8 + nameBox.height;
    const leftTop = y + Math.max(18, (h - leftH) / 2);

    edDrawLine(c, edTruncate(c, tagText, nameMaxW, tagFont), infoX, leftTop, tagFont, 'left', EMERALD);
    edDrawLine(c, dispName, infoX, leftTop + tagBox.height + 8, nameFont, 'left', INK);

    // Subtle vertical separator rule
    drawRule(c, dividerX, y + 24, dividerX, y + h - 24, BORDER, 1.5);

    // Right score & lead column
    const sBox = edMeasureBox(c, scoreStr, scoreFont);
    const leadStr = part.heroLeadText ? part.heroLeadText : '';
    const leadFont = edFit(c, leadStr, Math.max(110, actualScoreW + 10), edFont(BODY_FONT, 17, 600), 13);
    const lBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { height: 0 };
    const rightH = sBox.height + (leadStr ? 6 + lBox.height : 0);
    const rightTop = y + Math.max(18, (h - rightH) / 2);
    edDrawLine(c, scoreStr, rightAlignX, rightTop, scoreFont, 'right', CORAL);
    if (leadStr) {
      edDrawLine(c, edTruncate(c, leadStr, Math.max(110, actualScoreW + 16), leadFont), rightAlignX, rightTop + sBox.height + 6, leadFont, 'right', MUTED);
    }
  } else {
    const infoW = Math.max(120, rightAlignX - infoX);
    const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, 32, 800), 18);
    const dispName = edTruncate(c, winner.playerName, infoW, nameFont);
    edDrawLine(c, tagText, infoX, y + 26, tagFont, 'left', EMERALD);
    const nameH = edDrawLine(c, dispName, infoX, y + 54, nameFont, 'left', INK);
    if (part.heroLeadText) {
      const leadFont = edFit(c, part.heroLeadText, infoW, edFont(BODY_FONT, 20, 600), 14);
      edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, leadFont), infoX, y + 54 + nameH + 14, leadFont, 'left', CORAL);
    }
  }
}

/** Style 2: Magazine (cover_extra) — 2-Pass Adaptive Glossy Modern Editorial (#FFFFFF + #133C32 + #E8503A). */
export function drawMagazine(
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

  // 1. Pure white canvas background
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // 2. Bold Full-Width Masthead
  const mastTop = 22;
  const mastheadFont = edFit(c, 'TABLETOP', CW * 0.94, edFont(DISPLAY_FONT, 114, 800, false, 0.14), 64);
  const mastH = edDrawLine(c, 'TABLETOP', ED_W / 2, mastTop, mastheadFont, 'center', INK);

  const metaY = mastTop + mastH + 12;
  const issueText = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const pillFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const pillBox = edMeasureBox(c, issueText, pillFont);
  const pillW = Math.min(CW * 0.46, pillBox.width + 26);
  const pillH = 34;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 17, CORAL);
  edDrawLine(c, edTruncate(c, issueText, pillW - 20, pillFont), PAD_X + pillW / 2, metaY + 8, pillFont, 'center', '#FFFFFF');

  const metaItems = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted].filter(Boolean);
  const metaText = metaItems.join(' · ');
  const maxMetaW = Math.max(120, CW - pillW - 20);
  const metaFont = edFit(c, metaText, maxMetaW, edFont(BODY_FONT, 18, 600), 13);
  edDrawLine(c, edTruncate(c, metaText, maxMetaW, metaFont), ED_W - PAD_X, metaY + 7, metaFont, 'right', MUTED);

  const mastheadBottom = metaY + pillH + 16;
  drawRule(c, PAD_X, mastheadBottom - 1, ED_W - PAD_X, mastheadBottom - 1, BORDER, 1.5);

  // ==================== PASS 1: MEASURE LOWER CONTENT ====================
  const footerTop = 1246;
  const footerBottom = 1332;
  const bandY = mastheadBottom;

  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(part.boardRows.length / cols) : 0;
  let rowH = hasBoard
    ? isSpacious
      ? rowCount === 1 ? 82 : rowCount === 2 ? 78 : 70
      : rowCount >= 4 ? 54 : 62
    : 0;
  const rowGap = isSpacious ? 12 : 10;
  const boardHeaderH = hasBoard ? 36 : 0;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 28 : 0;
  const computeBoardH = (rH: number) =>
    hasBoard ? boardHeaderH + rowCount * rH + Math.max(0, rowCount - 1) * rowGap + boardOverflowH : 0;

  let boardH = computeBoardH(rowH);

  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const copyW = CW - 24;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const dramaH = dramaClean ? 28 : 0;

  let dFont = edFont(BODY_FONT, isSpacious ? 27 : 22, 500);
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let leadRatio = isSpacious ? 1.44 : 1.34;
  let dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  const dispPadV = isSpacious ? 14 : 8;

  // ==================== PASS 2: FLEX ALLOCATION ====================
  let gap1 = hasBoard ? (isSpacious ? 36 : 28) : 0;
  let gap2 = isSpacious ? 36 : 28;
  let gap3 = isSpacious ? 34 : 26;

  const bandMin = hasBoard ? 440 : 520;
  const bandMax = hasBoard ? (isSpacious ? 580 : 520) : 660;

  // Shrink dispatch font if vertical budget is tight on dense tables / long custom notes
  while (
    bandY + bandMin + (hasBoard ? gap1 + boardH : 0) + gap2 + (dramaH + dMetrics.height + dispPadV * 2) + gap3 > footerTop &&
    dFont.size > 15
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    dLines = edWrap(c, dispatchText, copyW, dFont);
    leadRatio = Math.max(1.24, leadRatio - 0.02);
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let dispBoxH = dramaH + dMetrics.height + dispPadV * 2;
  const fixedBelowBand = (hasBoard ? gap1 + boardH : 0) + gap2 + dispBoxH + gap3;
  let bandH = Math.min(bandMax, Math.max(bandMin, footerTop - bandY - fixedBelowBand));

  // If still tight, tighten gaps down to 24px and cap dispatch lines cleanly
  if (bandY + bandH + fixedBelowBand > footerTop) {
    gap1 = hasBoard ? 24 : 0;
    gap2 = 24;
    gap3 = 22;
    const availForBand = footerTop - bandY - (hasBoard ? gap1 + boardH : 0) - gap2 - dispBoxH - gap3;
    bandH = Math.max(415, availForBand);
    const maxDispH = footerTop - bandY - bandH - (hasBoard ? gap1 + boardH : 0) - gap2 - gap3;
    if (dispBoxH > maxDispH) {
      const availTextH = Math.max(40, maxDispH - dramaH - dispPadV * 2);
      const maxL = Math.max(2, Math.floor(availTextH / Math.max(16, dMetrics.step)));
      dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
      dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
      dispBoxH = Math.min(maxDispH, dramaH + dMetrics.height + dispPadV * 2);
    }
  }

  // If spacious table still leaves surplus vertical space, expand rows & internal dispatch padding
  // so gaps ALWAYS remain 28–44px (never > 52px dead air).
  let slack = footerTop - (bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + dispBoxH + gap3);
  if (slack > 0 && isSpacious && hasBoard) {
    const extraPerRow = Math.min(14, Math.floor(slack / Math.max(1, rowCount)));
    if (extraPerRow > 0) {
      rowH += extraPerRow;
      boardH = computeBoardH(rowH);
      slack = footerTop - (bandY + bandH + gap1 + boardH + gap2 + dispBoxH + gap3);
    }
  }
  if (slack > 0) {
    const addGap = Math.min(8, Math.floor(slack / 3));
    if (hasBoard) gap1 = Math.min(44, gap1 + addGap);
    gap2 = Math.min(44, gap2 + addGap);
    gap3 = Math.min(42, gap3 + addGap);
    slack = footerTop - (bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + dispBoxH + gap3);
    if (slack > 0) {
      dispBoxH += slack;
    }
  }

  // ==================== DRAW EMERALD FEATURE BAND ====================
  c.fillStyle = EMERALD;
  c.fillRect(0, bandY, ED_W, bandH);

  const bandPadY = isSpacious ? 30 : 26;
  const artW = hasImage ? Math.round(CW * (isSpacious ? 0.39 : 0.36)) : 0;
  const gutter = hasImage ? 34 : 0;
  const rightX = PAD_X + artW + gutter;
  const rightW = CW - artW - gutter;

  if (hasImage && img) {
    drawFittedPlate(c, img, PAD_X, bandY + bandPadY, artW, bandH - bandPadY * 2, photo, {
      borderRadius: 8,
      padding: 6,
      bgColor: '#FFFFFF',
      shadowColor: 'rgba(0, 0, 0, 0.28)',
      shadowBlur: 18,
    });
  }

  const tagLabel = (d.calloutBadge || 'COVER STORY').toUpperCase();
  const tagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  const tagBox = edMeasureBox(c, tagLabel, tagFont);
  const tagW = Math.min(rightW, tagBox.width + 24);
  const tagH = 30;
  fillRoundedRect(c, rightX, bandY + bandPadY, tagW, tagH, 6, CORAL);
  edDrawLine(c, edTruncate(c, tagLabel, tagW - 18, tagFont), rightX + 12, bandY + bandPadY + 6, tagFont, 'left', '#FFFFFF');

  const headlineText = (d.customHeadline || d.headline).normalize('NFC');
  const winnerCardH = part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)
    ? 156
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 136
    : isSpacious ? 178 : 162;
  const headlineZoneTop = bandY + bandPadY + tagH + 16;
  const winnerCardY = bandY + bandH - bandPadY - winnerCardH;
  const textAvailH = Math.max(90, winnerCardY - headlineZoneTop - 16);

  let hFont = edFont(DISPLAY_FONT, isSpacious ? 44 : 38, 800);
  let hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, isSpacious ? 23 : 21, 600);
  let sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });

  while (hFont.size > 22) {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    if (hM.height + 10 + sM.height <= textAvailH) break;
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(15, sFont.size - 1) };
    hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });
  }

  const hM = edMeasureLines(c, hLines, hFont, 1.15);
  const sM = edMeasureLines(c, sLines, sFont, 1.2);
  const textStackH = hM.height + (sLines.length ? 10 + sM.height : 0);
  const textTop = headlineZoneTop + Math.max(0, (textAvailH - textStackH) * 0.35);

  const drawnHeadlineH = edDrawLines(c, hLines, rightX, textTop, hFont, 'left', '#FFFFFF', 1.15);
  if (sLines.length && textTop + drawnHeadlineH + 10 + sM.height <= winnerCardY - 8) {
    edDrawLines(c, sLines, rightX, textTop + drawnHeadlineH + 10, sFont, 'left', MINT, 1.2);
  }

  drawWinnerHeroCard(c, d, part, rightX, winnerCardY, rightW, winnerCardH, isSpacious);

  const sections: LayoutSectionBox[] = [
    { name: 'masthead', top: mastTop, bottom: mastheadBottom, height: mastheadBottom - mastTop },
    { name: 'emeraldHero', top: bandY, bottom: bandY + bandH, height: bandH },
  ];

  // ==================== DRAW RUNNERS-UP SCOREBOARD ====================
  let cursorY = bandY + bandH;
  if (hasBoard) {
    const boardTop = cursorY + gap1;
    let ryCursor = boardTop;
    const boardHeadFont = edFont(MONO_FONT, 16, 700, false, 0.10);
    const bhH = edDrawLine(c, part.boardTitle, PAD_X, ryCursor, boardHeadFont, 'left', EMERALD);
    drawRule(c, PAD_X + edWidth(c, part.boardTitle, boardHeadFont) + 16, ryCursor + bhH * 0.55, ED_W - PAD_X, ryCursor + bhH * 0.55, BORDER, 1.5);
    ryCursor += boardHeaderH;

    const colGap = 16;
    const cardW = cols === 2 ? (CW - colGap) / 2 : CW;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + colIdx * (cardW + colGap);
      const ry = ryCursor + rIdx * (rowH + rowGap);

      fillRoundedRect(c, rx, ry, cardW, rowH, 12, CARD_BG, BORDER, 1.2);

      const badgeSize = Math.min(48, rowH - 18);
      const badgeTop = ry + (rowH - badgeSize) / 2;
      fillRoundedRect(c, rx + 10, badgeTop, badgeSize + 8, badgeSize, 9, BORDER);
      const rkFont = edFont(MONO_FONT, isSpacious ? 19 : 17, 700);
      edDrawLine(c, row.rankText, rx + 10 + (badgeSize + 8) / 2, ry + (rowH - rkFont.size * 1.08) / 2, rkFont, 'center', EMERALD);

      const rightPad = 18;
      let reservedRight = rightPad;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, isSpacious ? 18 : 16, 600);
        const dw = edWidth(c, dStr, dFont);
        edDrawLine(c, dStr, rx + cardW - reservedRight, ry + (rowH - dFont.size * 1.08) / 2, dFont, 'right', MUTED);
        reservedRight += dw + 10;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, isSpacious ? 26 : 22, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        edDrawLine(c, row.scoreFormatted, rx + cardW - reservedRight, ry + (rowH - sFont.size * 1.08) / 2, sFont, 'right', row.isWinner ? CORAL : INK);
        reservedRight += sw + 16;
      }

      const nameX = rx + 10 + badgeSize + 8 + 16;
      const maxNameSlot = Math.max(60, cardW - (nameX - rx) - reservedRight);
      const showBar = !part.twoColumnBoard && d.mode === 'points' && typeof row.scorePercentage === 'number' && maxNameSlot >= 280;
      const barW = showBar ? Math.min(200, Math.round(maxNameSlot * 0.36)) : 0;
      const nameMaxW = showBar ? maxNameSlot - barW - 24 : maxNameSlot;

      const nFont = edFit(c, row.playerName, nameMaxW, edFont(BODY_FONT, isSpacious ? 23 : 20, 700), 14);
      const dispName = edTruncate(c, row.playerName, nameMaxW, nFont);
      edDrawLine(c, dispName, nameX, ry + (rowH - nFont.size * 1.1) / 2, nFont, 'left', INK);

      if (showBar && barW > 40) {
        const barX = rx + cardW - reservedRight - barW - 14;
        const barH = 8;
        const barY = ry + (rowH - barH) / 2;
        fillRoundedRect(c, barX, barY, barW, barH, 4, BORDER);
        const fillW = Math.max(10, Math.round(barW * Math.max(0.08, Math.min(1, (row.scorePercentage ?? 50) / 100))));
        fillRoundedRect(c, barX, barY, fillW, barH, 4, EMERALD);
      }
    });

    ryCursor += rowCount * rowH + Math.max(0, rowCount - 1) * rowGap;
    if (part.boardOverflow > 0) {
      ryCursor += 8;
      const ovText = `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''} at the table`;
      edDrawLine(c, ovText, PAD_X, ryCursor, edFont(BODY_FONT, 16, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + boardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: boardH });
    cursorY = boardBottom;
  }

  // ==================== DRAW DISPATCH ====================
  const dispatchTop = cursorY + gap2;
  const dispatchBottom = dispatchTop + dispBoxH;
  const contentH = dramaH + dMetrics.height;
  const innerTextTop = dispatchTop + Math.max(0, (dispBoxH - contentH) / 2);

  fillRoundedRect(c, PAD_X, dispatchTop, 6, dispBoxH, 3, EMERALD);
  if (dramaH > 0 && dramaClean) {
    edDrawLine(c, edTruncate(c, `◆ ${dramaClean}`, copyW, dramaFont), PAD_X + 24, innerTextTop, dramaFont, 'left', CORAL);
  }
  edDrawLines(c, dLines, PAD_X + 24, innerTextTop + dramaH, dFont, 'left', INK, leadRatio);
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispBoxH });

  // ==================== DRAW FOOTER ====================
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, BORDER, 1.5);
  const trackTagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  edDrawLine(c, 'SOUNDTRACK', PAD_X, footerTop + 18, trackTagFont, 'left', CORAL);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  if (trackLabel) {
    const tagW = edWidth(c, 'SOUNDTRACK', trackTagFont);
    const maxTrackW = CW - tagW - 24;
    const trackFont = edFit(c, trackLabel, maxTrackW, edFont(BODY_FONT, 20, 700), 14);
    edDrawLine(c, edTruncate(c, trackLabel, maxTrackW, trackFont), ED_W - PAD_X, footerTop + 15, trackFont, 'right', INK);
  }

  const colophon = d.footer || d.colophonText;
  if (colophon) {
    const fFont = edFit(c, colophon, CW, edFont(BODY_FONT, 15, 500, true), 12);
    edDrawLine(c, edTruncate(c, colophon, CW, fFont), PAD_X, footerTop + 52, fFont, 'left', MUTED);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerBottom - footerTop });
  return buildLayoutMetrics(sections);
}
