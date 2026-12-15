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
  drawCoverInRect,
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
  type PartitionedPlayers,
} from './shareCardEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const TRACK_BG = '#E5EAE8';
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
  h: number
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, x, y, w, h, 18, BG);
  const innerPadX = 20;
  const innerW = w - innerPadX * 2;

  if (part.heroKind === 'coop') {
    const won = Boolean(part.coopWon);
    const labelColor = won ? EMERALD : CORAL;
    const tagBox = edMeasureBox(c, 'CO-OP SESSION', edFont(MONO_FONT, 14, 700, false, 0.08));
    const verdictFont = edFit(c, part.heroBadge, innerW - 150, edFont(DISPLAY_FONT, 32, 800), 20);
    const vBox = edMeasureBox(c, part.heroBadge, verdictFont);
    const leadFont = edFit(c, part.heroLeadText, innerW, edFont(BODY_FONT, 18, 600), 13);
    const lBox = edMeasureBox(c, part.heroLeadText, leadFont);
    const contentH = tagBox.height + 6 + vBox.height + 8 + lBox.height;
    const topY = y + Math.max(16, Math.round((h - contentH) / 2));

    edDrawLine(c, 'CO-OP SESSION', x + innerPadX, topY, edFont(MONO_FONT, 14, 700, false, 0.08), 'left', MUTED);
    edDrawLine(c, part.heroBadge, x + innerPadX, topY + tagBox.height + 6, verdictFont, 'left', labelColor);
    if (part.heroScoreFormatted) {
      const scoreFont = edFit(c, part.heroScoreFormatted, 130, edFont(MONO_FONT, 32, 700), 18);
      const unitFont = edFont(MONO_FONT, 18, 700);
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - innerPadX, topY + tagBox.height + 6, scoreFont, unitFont, 'right', CORAL, CORAL, 8);
    }
    edDrawLine(c, part.heroLeadText, x + innerPadX, topY + tagBox.height + 6 + vBox.height + 8, leadFont, 'left', MUTED);
    const pad = Math.max(0, Math.round((h - contentH) / 2));
    return { padTop: pad, padBottom: pad };
  }

  if (part.heroKind === 'multi_tie' || (part.heroKind === 'win_only' && part.heroWinners.length > 2)) {
    const tagFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    const tBox = edMeasureBox(c, part.heroBadge, tagFont);
    const sub = part.heroLeadText || 'Full shared standings listed below';
    const subFont = edFit(c, sub, innerW, edFont(BODY_FONT, 18, 600), 13);
    const sBox = edMeasureBox(c, sub, subFont);

    if (part.heroScoreFormatted) {
      const scoreFont = edFit(c, `${part.heroScoreFormatted} PTS EACH`, innerW, edFont(MONO_FONT, 34, 700), 20);
      const uFont = edFont(MONO_FONT, 20, 700);
      const sm = measureScoreWithUnit(c, part.heroScoreFormatted, 'PTS EACH', scoreFont, uFont, 9);
      const contentH = tBox.height + 6 + sm.height + 8 + sBox.height;
      const topY = y + Math.max(16, Math.round((h - contentH) / 2));
      edDrawLine(c, part.heroBadge, x + innerPadX, topY, tagFont, 'left', CORAL);
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS EACH', x + innerPadX, topY + tBox.height + 6, scoreFont, uFont, 'left', EMERALD, EMERALD, 9);
      edDrawLine(c, sub, x + innerPadX, topY + tBox.height + 6 + sm.height + 8, subFont, 'left', MUTED);
      const pad = Math.max(0, Math.round((h - contentH) / 2));
      return { padTop: pad, padBottom: pad };
    }

    const names = part.heroWinners.map((wItem) => wItem.playerName).join(', ');
    const nf = edFit(c, names, innerW, edFont(DISPLAY_FONT, 24, 700), 15);
    const nBox = edMeasureBox(c, names, nf);
    const contentH = tBox.height + 6 + nBox.height + 8 + sBox.height;
    const topY = y + Math.max(16, Math.round((h - contentH) / 2));
    edDrawLine(c, part.heroBadge, x + innerPadX, topY, tagFont, 'left', CORAL);
    edDrawLine(c, edTruncate(c, names, innerW, nf), x + innerPadX, topY + tBox.height + 6, nf, 'left', INK);
    edDrawLine(c, sub, x + innerPadX, topY + tBox.height + 6 + nBox.height + 8, subFont, 'left', MUTED);
    const pad = Math.max(0, Math.round((h - contentH) / 2));
    return { padTop: pad, padBottom: pad };
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const badgeFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 16, badgeFont, 'left', CORAL);
    if (part.heroScoreFormatted) {
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - innerPadX, y + 14, edFont(MONO_FONT, 22, 700), edFont(MONO_FONT, 14, 700), 'right', EMERALD, EMERALD, 7);
    }
    const radius = 34;
    const colGap = 14;
    const colW = (innerW - colGap) / 2;
    const cy = y + 46 + radius;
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
    return { padTop: 18, padBottom: 18 };
  }

  // Single winner: content-hugging card (h ~ 132px), avatar & both columns centered symmetrically
  const winner = part.heroWinners[0];
  if (!winner) return { padTop: 18, padBottom: 18 };
  const radius = 48; // 96px diameter -> satisfies >= 90px test bound with zero bloat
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
  const tagFont = edFont(MONO_FONT, 13, 700, false, 0.08);

  if (d.mode === 'points' && winner.scoreFormatted) {
    const scoreFont = edFit(c, winner.scoreFormatted, 145, edFont(MONO_FONT, 40, 700), 22);
    const unitFont = edFont(MONO_FONT, Math.round(scoreFont.size * 0.56), 700);
    const sm = measureScoreWithUnit(c, winner.scoreFormatted, 'PTS', scoreFont, unitFont, 9);
    const dividerX = rightAlignX - Math.max(sm.width, 110) - 20;

    // Left column (centered vertically)
    const nameMaxW = Math.max(90, dividerX - infoX - 14);
    const nameFont = edFit(c, winner.playerName, nameMaxW, edFont(DISPLAY_FONT, 34, 800), 17);
    const dispName = edTruncate(c, winner.playerName, nameMaxW, nameFont);
    const tagBox = edMeasureBox(c, tagText, tagFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);
    const leftH = tagBox.height + 6 + nameBox.height;
    const leftTop = y + Math.round((h - leftH) / 2);

    edDrawLine(c, edTruncate(c, tagText, nameMaxW, tagFont), infoX, leftTop, tagFont, 'left', EMERALD);
    edDrawLine(c, dispName, infoX, leftTop + tagBox.height + 6, nameFont, 'left', INK);

    drawRule(c, dividerX, y + 18, dividerX, y + h - 18, BORDER, 1.5);

    // Right column (tight 9px score+PTS gap, centered vertically)
    const leadStr = part.heroLeadText || '';
    const leadFont = edFit(c, leadStr || ' ', Math.max(105, sm.width + 12), edFont(BODY_FONT, 17, 600), 13);
    const lBox = leadStr ? edMeasureBox(c, leadStr, leadFont) : { height: 0 };
    const rightH = sm.height + (leadStr ? 6 + lBox.height : 0);
    const rightTop = y + Math.round((h - rightH) / 2);

    drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', rightAlignX, rightTop, scoreFont, unitFont, 'right', CORAL, CORAL, 9);
    if (leadStr) {
      edDrawLine(c, edTruncate(c, leadStr, Math.max(115, sm.width + 16), leadFont), rightAlignX, rightTop + sm.height + 6, leadFont, 'right', MUTED);
    }
  } else {
    const infoW = Math.max(120, rightAlignX - infoX);
    const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, 32, 800), 18);
    const dispName = edTruncate(c, winner.playerName, infoW, nameFont);
    const tagBox = edMeasureBox(c, tagText, tagFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);
    const leadFont = edFit(c, part.heroLeadText || ' ', infoW, edFont(BODY_FONT, 18, 600), 13);
    const leadBox = part.heroLeadText ? edMeasureBox(c, part.heroLeadText, leadFont) : { height: 0 };
    const totalH = tagBox.height + 6 + nameBox.height + (part.heroLeadText ? 8 + leadBox.height : 0);
    const topY = y + Math.round((h - totalH) / 2);
    edDrawLine(c, tagText, infoX, topY, tagFont, 'left', EMERALD);
    edDrawLine(c, dispName, infoX, topY + tagBox.height + 6, nameFont, 'left', INK);
    if (part.heroLeadText) {
      edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, leadFont), infoX, topY + tagBox.height + 6 + nameBox.height + 8, leadFont, 'left', CORAL);
    }
  }

  const pad = Math.max(16, Math.round((h - radius * 2) / 2));
  return { padTop: pad, padBottom: pad };
}

/** Style 2: Magazine (cover_extra) — Pixel-aligned Glossy Modern Editorial (#FFFFFF + #133C32 + #E8503A). */
export function drawMagazine(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): AdaptiveLayoutMetrics {
  const part = partitionSharePlayers(d, cameos);
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;
  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(part.boardRows.length / cols) : 0;
  const isSpacious = !hasBoard || rowCount <= 2;
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Pure white background
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // 2. Dense, modern Masthead (TABLETOP with tight 0.04em tracking)
  const mastTop = 22;
  const mastheadFont = edFit(c, 'TABLETOP', CW, edFont(DISPLAY_FONT, 110, 800, false, 0.04), 66);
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

  // ==================== PASS 1: MEASURE LOWER CONTENT (CONTENT-HUGGING) ====================
  // Clean 1-line bottom footer (y = 1272..1326)
  const footerTop = 1270;
  const footerBottom = 1326;
  const bandY = mastheadBottom;
  const bandPadY = 28;

  const winnerCardH = part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)
    ? 142
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 124
    : 132;

  const artRatio = !hasBoard
    ? 0.44
    : rowCount <= 1
    ? 0.45
    : rowCount === 2
    ? cols === 1 ? 0.42 : 0.40
    : 0.36;
  const artW = hasImage ? Math.round(CW * artRatio) : 0;
  const gutter = hasImage ? 34 : 0;
  const rightX = PAD_X + artW + gutter;
  const rightW = CW - artW - gutter;

  // Right column copy height
  const headlineText = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, isSpacious ? 42 : 36, 800);
  let hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, isSpacious ? 22 : 20, 600);
  let sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });
  const tagH = 30;
  const measureRightMinH = () => {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    return tagH + 18 + hM.height + (sLines.length ? 12 + sM.height : 0) + 22 + winnerCardH;
  };
  let rightMinH = measureRightMinH();
  while (rightMinH > 430 && hFont.size > 22) {
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(15, sFont.size - 1) };
    hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });
    rightMinH = measureRightMinH();
  }

  // Runners-up scoreboard measurement (compact crisp row height)
  let rowH = hasBoard
    ? isSpacious
      ? rowCount <= 1 ? 82 : 70
      : rowCount >= 4 ? 52 : 58
    : 0;
  const rowGap = isSpacious ? 12 : 10;
  const boardHeaderH = hasBoard ? 36 : 0;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 28 : 0;
  let boardH = hasBoard ? boardHeaderH + rowCount * rowH + Math.max(0, rowCount - 1) * rowGap + boardOverflowH : 0;

  // Dispatch measurement (strictly content-hugging padTop = padBottom = 16..20px)
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const copyW = CW - 24;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const dramaH = dramaClean ? 28 : 0;

  let dFont = edFont(BODY_FONT, hasBoard && rowCount <= 1 ? 28 : isSpacious ? 26 : 22, 500);
  let leadRatio = isSpacious ? 1.44 : 1.34;
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  let dispPadV = isSpacious ? 18 : 12;

  // ==================== PASS 2: CONTENT-HUGGING VERTICAL DISTRIBUTION ====================
  let gap1 = hasBoard ? (isSpacious ? 36 : 28) : 0;
  let gap2 = isSpacious ? 36 : 28;
  let gap3 = isSpacious ? 34 : 26;

  const bandMinInner = Math.max(rightMinH, hasBoard ? 390 : 480);
  const bandMaxInner = !hasBoard ? 600 : rowCount <= 1 ? 585 : rowCount === 2 ? (cols === 1 ? 545 : 515) : 460;

  while (
    bandY + bandMinInner + bandPadY * 2 + (hasBoard ? gap1 + boardH : 0) + gap2 + (dramaH + dMetrics.height + dispPadV * 2) + gap3 > footerTop &&
    dFont.size > 15
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.24, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, copyW, dFont);
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let dispBoxH = dramaH + dMetrics.height + dispPadV * 2;
  const fixedBelowBand = (hasBoard ? gap1 + boardH : 0) + gap2 + dispBoxH + gap3;
  let targetInnerH = Math.min(bandMaxInner, Math.max(bandMinInner, footerTop - bandY - bandPadY * 2 - fixedBelowBand));

  // Resolve exact image rect & match column bottom to image bottom when portrait/tall cover fits nicely
  const bandInnerTop = bandY + bandPadY;
  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect | null = null;
  if (hasImage && img) {
    imgRect = photo
      ? { x: PAD_X + 6, y: bandInnerTop + 6, w: artW - 12, h: targetInnerH - 12 }
      : fitCoverBox(img, PAD_X + 6, bandInnerTop + 6, artW - 12, targetInnerH - 12, { x: 'left', y: 'top' });
    frameRect = { x: imgRect.x - 6, y: imgRect.y - 6, w: imgRect.w + 12, h: imgRect.h + 12 };
    if (frameRect.h >= rightMinH) {
      targetInnerH = frameRect.h;
    } else {
      // Wide/square cover shorter than right column: vertically align cover cleanly against right column
      targetInnerH = Math.max(rightMinH, targetInnerH);
      imgRect = photo
        ? { x: PAD_X + 6, y: bandInnerTop + 6, w: artW - 12, h: targetInnerH - 12 }
        : fitCoverBox(img, PAD_X + 6, bandInnerTop + 6, artW - 12, targetInnerH - 12, { x: 'left', y: 'center' });
      frameRect = { x: imgRect.x - 6, y: imgRect.y - 6, w: imgRect.w + 12, h: imgRect.h + 12 };
    }
  }

  let bandH = targetInnerH + bandPadY * 2;

  // Check overflow & clamp safely
  if (bandY + bandH + fixedBelowBand > footerTop) {
    gap1 = hasBoard ? 24 : 0;
    gap2 = 24;
    gap3 = 22;
    targetInnerH = Math.max(rightMinH, footerTop - bandY - bandPadY * 2 - (hasBoard ? gap1 + boardH : 0) - gap2 - dispBoxH - gap3);
    if (hasImage && img) {
      imgRect = photo
        ? { x: PAD_X + 6, y: bandInnerTop + 6, w: artW - 12, h: targetInnerH - 12 }
        : fitCoverBox(img, PAD_X + 6, bandInnerTop + 6, artW - 12, targetInnerH - 12, { x: 'left', y: 'top' });
      frameRect = { x: imgRect.x - 6, y: imgRect.y - 6, w: imgRect.w + 12, h: imgRect.h + 12 };
      targetInnerH = Math.max(rightMinH, frameRect.h);
    }
    bandH = targetInnerH + bandPadY * 2;
    const maxDispH = Math.max(64, footerTop - bandY - bandH - (hasBoard ? gap1 + boardH : 0) - gap2 - gap3);
    if (dispBoxH > maxDispH) {
      const availTextH = Math.max(36, maxDispH - dramaH - dispPadV * 2);
      const maxL = Math.max(2, Math.floor(availTextH / Math.max(16, dMetrics.step)));
      dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
      dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
      dispBoxH = dramaH + dMetrics.height + dispPadV * 2;
    }
  }

  // Rebalance vertical slack WITHOUT stretching any content box's padBottom (>36px) or leaving dead gaps (>52px)
  let slack = footerTop - (bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + dispBoxH + gap3);
  if (slack > 0) {
    if (!hasImage) {
      const addInner = Math.min(bandMaxInner - targetInnerH, Math.round(slack * 0.5));
      if (addInner > 0) {
        targetInnerH += addInner;
        bandH += addInner;
        slack -= addInner;
      }
    }
    if (hasBoard && rowCount > 0 && slack > 24) {
      const maxRowH = rowCount <= 1 ? 92 : rowCount === 2 ? 82 : 68;
      const addPerRow = Math.min(maxRowH - rowH, Math.floor((slack * 0.45) / rowCount));
      if (addPerRow > 0) {
        rowH += addPerRow;
        const deltaBoard = addPerRow * rowCount;
        boardH += deltaBoard;
        slack -= deltaBoard;
      }
    }
    const maxAllowedGap = 48;
    const gapCaps = [
      hasBoard ? maxAllowedGap - gap1 : 0,
      maxAllowedGap - gap2,
      maxAllowedGap - gap3,
    ];
    const totalCap = gapCaps[0] + gapCaps[1] + gapCaps[2];
    if (totalCap > 0 && slack > 0) {
      const ratio = Math.min(1, slack / totalCap);
      const add1 = Math.floor(gapCaps[0] * ratio);
      const add2 = Math.floor(gapCaps[1] * ratio);
      const add3 = Math.floor(gapCaps[2] * ratio);
      if (hasBoard) gap1 += add1;
      gap2 += add2;
      gap3 += add3;
      slack -= add1 + add2 + add3;
    }
    if (slack > 0) {
      // Absorb remainder cleanly into symmetric Emerald Band padding and dispatch padding (<= 30px)
      const addBand = Math.min(56, slack);
      bandH += addBand;
      slack -= addBand;
    }
    if (slack > 0) {
      const oldDisp = dispPadV;
      const newDisp = Math.min(30, dispPadV + Math.ceil(slack / 2));
      if (newDisp > oldDisp) {
        dispPadV = newDisp;
        dispBoxH = dramaH + dMetrics.height + dispPadV * 2;
        slack -= (dispPadV - oldDisp) * 2;
      }
    }
  }

  // ==================== 3. DRAW EMERALD FEATURE BAND (EQUAL TOP & BOTTOM ALIGNMENT) ====================
  c.fillStyle = EMERALD;
  c.fillRect(0, bandY, ED_W, bandH);

  const effectivePadY = Math.round((bandH - targetInnerH) / 2);
  const colTop = bandY + effectivePadY;
  const colBottom = colTop + targetInnerH;

  if (hasImage && img && imgRect) {
    // Re-anchor imgRect vertically inside actual effectivePadY
    imgRect = photo
      ? { x: PAD_X + 6, y: colTop + 6, w: artW - 12, h: targetInnerH - 12 }
      : fitCoverBox(img, PAD_X + 6, colTop + 6, artW - 12, targetInnerH - 12, { x: 'left', y: imgRect.h + 12 >= targetInnerH ? 'top' : 'center' });
    frameRect = drawCoverInRect(c, img, imgRect, photo, {
      borderRadius: 6,
      padding: 6,
      bgColor: '#FFFFFF',
      borderWidth: 0,
      shadowColor: 'rgba(0, 0, 0, 0.28)',
      shadowBlur: 18,
    });
  }

  const tagLabel = (d.calloutBadge || 'COVER STORY').toUpperCase();
  const tagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  const tagBox = edMeasureBox(c, tagLabel, tagFont);
  const tagW = Math.min(rightW, tagBox.width + 24);
  fillRoundedRect(c, rightX, colTop, tagW, tagH, 6, CORAL);
  edDrawLine(c, edTruncate(c, tagLabel, tagW - 18, tagFont), rightX + 12, colTop + 6, tagFont, 'left', '#FFFFFF');

  const headlineTop = colTop + tagH + 18;
  const drawnHeadlineH = edDrawLines(c, hLines, rightX, headlineTop, hFont, 'left', '#FFFFFF', 1.15);
  const subTop = headlineTop + drawnHeadlineH + 12;
  const winnerCardY = colBottom - winnerCardH;
  if (sLines.length && subTop + 20 < winnerCardY) {
    edDrawLines(c, sLines, rightX, subTop, sFont, 'left', MINT, 1.2);
  }

  const winnerPad = drawWinnerHeroCard(c, d, part, rightX, winnerCardY, rightW, winnerCardH);

  const sections: LayoutSectionBox[] = [
    { name: 'masthead', top: mastTop, bottom: mastheadBottom, height: mastheadBottom - mastTop },
    { name: 'emeraldHero', top: bandY, bottom: bandY + bandH, height: bandH },
  ];

  // ==================== 4. DRAW RUNNERS-UP (NO WHITE HOLE BEFORE BAR) ====================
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

      const badgeSize = Math.min(44, rowH - 16);
      const badgeTop = ry + (rowH - badgeSize) / 2;
      fillRoundedRect(c, rx + 10, badgeTop, badgeSize + 8, badgeSize, 8, BORDER);
      const rkFont = edFont(MONO_FONT, isSpacious ? 18 : 16, 700);
      edDrawLine(c, row.rankText, rx + 10 + (badgeSize + 8) / 2, ry + (rowH - rkFont.size * 1.08) / 2, rkFont, 'center', EMERALD);

      const rightPad = 18;
      let reservedRight = rightPad;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, isSpacious ? 17 : 15, 600);
        const dw = edWidth(c, dStr, dFont);
        edDrawLine(c, dStr, rx + cardW - reservedRight, ry + (rowH - dFont.size * 1.08) / 2, dFont, 'right', MUTED);
        reservedRight += dw + 10;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, isSpacious ? 24 : 21, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        edDrawLine(c, row.scoreFormatted, rx + cardW - reservedRight, ry + (rowH - sFont.size * 1.08) / 2, sFont, 'right', row.isWinner ? CORAL : INK);
        reservedRight += sw + 16;
      }

      const nameX = rx + 10 + badgeSize + 8 + 14;
      const showBar = !part.twoColumnBoard && d.mode === 'points' && typeof row.scorePercentage === 'number';

      if (showBar) {
        // Track starts right after name column (32% -> 75% of card width) with ZERO white hole!
        const trackStartX = rx + Math.round(cardW * 0.32);
        const trackEndX = Math.min(rx + cardW - reservedRight - 16, rx + Math.round(cardW * 0.76));
        const nameMaxW = Math.max(60, trackStartX - nameX - 14);
        const nFont = edFit(c, row.playerName, nameMaxW, edFont(BODY_FONT, 22, 700), 14);
        edDrawLine(c, edTruncate(c, row.playerName, nameMaxW, nFont), nameX, ry + (rowH - nFont.size * 1.1) / 2, nFont, 'left', INK);

        const barW = trackEndX - trackStartX;
        if (barW >= 60) {
          const barH = 10;
          const barY = ry + (rowH - barH) / 2;
          fillRoundedRect(c, trackStartX, barY, barW, barH, 5, TRACK_BG);
          const fillW = Math.max(12, Math.round(barW * Math.max(0.08, Math.min(1, (row.scorePercentage ?? 50) / 100))));
          fillRoundedRect(c, trackStartX, barY, fillW, barH, 5, EMERALD);
        }
      } else {
        const maxNameW = Math.max(60, cardW - (nameX - rx) - reservedRight);
        const nFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, isSpacious ? 22 : 19, 700), 14);
        edDrawLine(c, edTruncate(c, row.playerName, maxNameW, nFont), nameX, ry + (rowH - nFont.size * 1.1) / 2, nFont, 'left', INK);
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

  // ==================== 5. DRAW CONTENT-HUGGING DISPATCH ====================
  const dispatchTop = cursorY + gap2;
  const dispatchBottom = dispatchTop + dispBoxH;
  const innerTextTop = dispatchTop + dispPadV;

  fillRoundedRect(c, PAD_X, dispatchTop, 6, dispBoxH, 3, EMERALD);
  if (dramaH > 0 && dramaClean) {
    edDrawLine(c, edTruncate(c, `◆ ${dramaClean}`, copyW, dramaFont), PAD_X + 24, innerTextTop, dramaFont, 'left', CORAL);
  }
  edDrawLines(c, dLines, PAD_X + 24, innerTextTop + dramaH, dFont, 'left', INK, leadRatio);
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispBoxH });

  // ==================== 6. CLEAN 1-LINE SOUNDTRACK FOOTER ====================
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, BORDER, 1.5);
  const trackTagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  edDrawLine(c, 'SOUNDTRACK', PAD_X, footerTop + 22, trackTagFont, 'left', CORAL);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  if (trackLabel) {
    const tagW = edWidth(c, 'SOUNDTRACK', trackTagFont);
    const maxTrackW = CW - tagW - 24;
    const trackFont = edFit(c, trackLabel, maxTrackW, edFont(BODY_FONT, 20, 700), 14);
    edDrawLine(c, edTruncate(c, trackLabel, maxTrackW, trackFont), ED_W - PAD_X, footerTop + 19, trackFont, 'right', INK);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerBottom - footerTop });

  const coverAudit = imgRect && frameRect
    ? {
        imageRect: imgRect,
        frameRect,
        leftColTop: colTop,
        leftColBottom: frameRect.y + frameRect.h,
        rightColTop: colTop,
        rightColBottom: colBottom,
      }
    : undefined;

  return buildLayoutMetrics(
    sections,
    {
      winnerCard: winnerPad,
      dispatch: { padTop: dispPadV, padBottom: dispPadV },
    },
    coverAudit
  );
}
