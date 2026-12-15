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
  edSet,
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
const BADGE_BG = '#EEF2F0';
const ROW_BORDER = '#D4DDD9';
const FOOTER_RULE = '#E2E8E5';
const MINT = '#A7C4BC';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function formatMagazineGap(rawLead: string): string {
  const clean = rawLead.trim();
  if (!clean) return '';
  const aheadMatch = clean.match(/^([\d.,]+)\s+pts?\s+ahead$/i);
  if (aheadMatch) return `+${aheadMatch[1]} ahead`;
  const lowerMatch = clean.match(/^([\d.,]+)\s+pts?\s+lower$/i);
  if (lowerMatch) return `-${lowerMatch[1]} lower`;
  return clean;
}

function drawWinnerHeroCard(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, x, y, w, h, 16, BG);
  const innerPadX = 20;
  const innerW = w - innerPadX * 2;

  if (part.heroKind === 'coop') {
    const won = Boolean(part.coopWon);
    const labelColor = won ? EMERALD : CORAL;
    const tagBox = edMeasureBox(c, 'CO-OP SESSION', edFont(MONO_FONT, 13, 700, false, 0.08));
    const verdictFont = edFit(c, part.heroBadge, innerW - 140, edFont(DISPLAY_FONT, 28, 800), 18);
    const vBox = edMeasureBox(c, part.heroBadge, verdictFont);
    const leadFont = edFit(c, part.heroLeadText, innerW, edFont(BODY_FONT, 17, 600), 13);
    const lBox = edMeasureBox(c, part.heroLeadText, leadFont);
    const contentH = tagBox.height + 5 + vBox.height + 6 + lBox.height;
    const topY = y + Math.max(14, Math.round((h - contentH) / 2));

    edDrawLine(c, 'CO-OP SESSION', x + innerPadX, topY, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', MUTED);
    edDrawLine(c, part.heroBadge, x + innerPadX, topY + tagBox.height + 5, verdictFont, 'left', labelColor);
    if (part.heroScoreFormatted) {
      const scoreFont = edFit(c, part.heroScoreFormatted, 130, edFont(DISPLAY_FONT, 36, 800), 20);
      const unitFont = edFont(DISPLAY_FONT, 18, 700);
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - innerPadX, topY + tagBox.height + 2, scoreFont, unitFont, 'right', CORAL, CORAL, 8);
    }
    edDrawLine(c, part.heroLeadText, x + innerPadX, topY + tagBox.height + 5 + vBox.height + 6, leadFont, 'left', MUTED);
    const pad = Math.max(14, Math.round((h - contentH) / 2));
    return { padTop: pad, padBottom: pad };
  }

  if (part.heroKind === 'multi_tie' || (part.heroKind === 'win_only' && part.heroWinners.length > 2)) {
    const tagFont = edFont(MONO_FONT, 13, 700, false, 0.08);
    const tBox = edMeasureBox(c, part.heroBadge, tagFont);
    const sub = part.heroLeadText || 'Full shared standings listed below';
    const subFont = edFit(c, sub, innerW, edFont(BODY_FONT, 17, 600), 13);
    const sBox = edMeasureBox(c, sub, subFont);

    if (part.heroScoreFormatted) {
      const scoreFont = edFit(c, `${part.heroScoreFormatted} PTS EACH`, innerW, edFont(DISPLAY_FONT, 36, 800), 20);
      const uFont = edFont(DISPLAY_FONT, 20, 700);
      const sm = measureScoreWithUnit(c, part.heroScoreFormatted, 'PTS EACH', scoreFont, uFont, 8);
      const contentH = tBox.height + 5 + sm.height + 6 + sBox.height;
      const topY = y + Math.max(14, Math.round((h - contentH) / 2));
      edDrawLine(c, part.heroBadge, x + innerPadX, topY, tagFont, 'left', CORAL);
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS EACH', x + innerPadX, topY + tBox.height + 5, scoreFont, uFont, 'left', CORAL, CORAL, 8);
      edDrawLine(c, sub, x + innerPadX, topY + tBox.height + 5 + sm.height + 6, subFont, 'left', MUTED);
      const pad = Math.max(14, Math.round((h - contentH) / 2));
      return { padTop: pad, padBottom: pad };
    }

    const names = part.heroWinners.map((wItem) => wItem.playerName).join(', ');
    const nf = edFit(c, names, innerW, edFont(DISPLAY_FONT, 24, 700), 15);
    const nBox = edMeasureBox(c, names, nf);
    const contentH = tBox.height + 5 + nBox.height + 6 + sBox.height;
    const topY = y + Math.max(14, Math.round((h - contentH) / 2));
    edDrawLine(c, part.heroBadge, x + innerPadX, topY, tagFont, 'left', CORAL);
    edDrawLine(c, edTruncate(c, names, innerW, nf), x + innerPadX, topY + tBox.height + 5, nf, 'left', INK);
    edDrawLine(c, sub, x + innerPadX, topY + tBox.height + 5 + nBox.height + 6, subFont, 'left', MUTED);
    const pad = Math.max(14, Math.round((h - contentH) / 2));
    return { padTop: pad, padBottom: pad };
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const badgeFont = edFont(MONO_FONT, 13, 700, false, 0.08);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 14, badgeFont, 'left', CORAL);
    if (part.heroScoreFormatted) {
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - innerPadX, y + 12, edFont(DISPLAY_FONT, 24, 800), edFont(DISPLAY_FONT, 14, 700), 'right', CORAL, CORAL, 6);
    }
    const radius = 32;
    const colGap = 14;
    const colW = (innerW - colGap) / 2;
    const cy = y + 44 + radius;
    part.heroWinners.slice(0, 2).forEach((winner, idx) => {
      const cx = x + innerPadX + idx * (colW + colGap) + radius;
      drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
        ringColor: EMERALD,
        ringWidth: 2.5,
        bgColor: CARD_BG,
        textColor: EMERALD,
      });
      const textX = cx + radius + 12;
      const maxNameW = Math.max(60, x + innerPadX + idx * (colW + colGap) + colW - textX);
      const nameFont = edFit(c, winner.playerName, maxNameW, edFont(DISPLAY_FONT, 22, 800), 14);
      edDrawLine(c, edTruncate(c, winner.playerName, maxNameW, nameFont), textX, cy - 16, nameFont, 'left', INK);
      if (winner.scoreFormatted && d.mode === 'points') {
        edDrawLine(c, `${winner.scoreFormatted} PTS`, textX, cy + 10, edFont(BODY_FONT, 15, 700), 'left', MUTED);
      }
    });
    return { padTop: 16, padBottom: 16 };
  }

  // Single winner: continuous left-to-right stack with zero middle white hole
  const winner = part.heroWinners[0];
  if (!winner) return { padTop: 20, padBottom: 20 };

  const radius = 41; // 82px diameter
  const cx = x + innerPadX + radius;
  const cy = y + h / 2;
  drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
    ringColor: EMERALD,
    ringWidth: 2.5,
    bgColor: CARD_BG,
    textColor: EMERALD,
  });

  const contentX = cx + radius + 22;
  const contentW = Math.max(140, x + w - innerPadX - contentX);
  const prefixText = 'WINNER · ';
  const titleFont = edFit(c, `${prefixText}${winner.playerName}`, contentW, edFont(DISPLAY_FONT, 24, 700), 15);
  const prefixW = edWidth(c, prefixText, titleFont);
  const nameMaxW = Math.max(60, contentW - prefixW);
  const dispName = edTruncate(c, winner.playerName, nameMaxW, titleFont);
  const titleBox = edMeasureBox(c, `${prefixText}${dispName}`, titleFont);

  if (d.mode === 'points' && winner.scoreFormatted) {
    const gapText = formatMagazineGap(part.heroLeadText || '');
    let scoreSize = 52;
    let ptsSize = 22;
    let gapSize = 20;

    let scoreFont = edFont(DISPLAY_FONT, scoreSize, 800);
    let ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
    let gapFont = edFont(BODY_FONT, gapSize, 500);

    const measureRow = () => {
      const sw = edWidth(c, winner.scoreFormatted!, scoreFont);
      const pw = edWidth(c, 'PTS', ptsFont);
      const gw = gapText ? edWidth(c, gapText, gapFont) : 0;
      return { sw, pw, gw, total: sw + 8 + pw + (gapText ? 14 + gw : 0) };
    };

    let rm = measureRow();
    while (rm.total > contentW && scoreSize > 30) {
      scoreSize -= 2;
      const ratio = scoreSize / 52;
      ptsSize = Math.max(14, Math.round(22 * ratio));
      gapSize = Math.max(13, Math.round(20 * ratio));
      scoreFont = edFont(DISPLAY_FONT, scoreSize, 800);
      ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
      gapFont = edFont(BODY_FONT, gapSize, 500);
      rm = measureRow();
    }

    edSet(c, scoreFont);
    const sm = c.measureText(winner.scoreFormatted);
    const scoreAscent = Math.max(sm.actualBoundingBoxAscent || 0, scoreSize * 0.74);
    const scoreDescent = Math.min(sm.actualBoundingBoxDescent || 0, scoreSize * 0.08);
    const row2H = Math.ceil(scoreAscent + scoreDescent);

    const lineGap = 6;
    const totalH = titleBox.height + lineGap + row2H;
    const blockTop = y + Math.round((h - totalH) / 2);

    edDrawLine(c, prefixText, contentX, blockTop, titleFont, 'left', INK);
    edDrawLine(c, dispName, contentX + prefixW, blockTop, titleFont, 'left', INK);

    const baselineY = blockTop + titleBox.height + lineGap + scoreAscent;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';

    edSet(c, scoreFont);
    c.fillStyle = CORAL;
    c.fillText(winner.scoreFormatted, contentX, baselineY);

    edSet(c, ptsFont);
    c.fillStyle = CORAL;
    c.fillText('PTS', contentX + rm.sw + 8, baselineY);

    if (gapText) {
      const availGapW = Math.max(40, contentW - (rm.sw + 8 + rm.pw + 14));
      const dispGap = edTruncate(c, gapText, availGapW, gapFont);
      edSet(c, gapFont);
      c.fillStyle = MUTED;
      c.fillText(dispGap, contentX + rm.sw + 8 + rm.pw + 14, baselineY);
    }
  } else {
    const subStr = part.heroLeadText || 'Table Victory';
    const subFont = edFit(c, subStr, contentW, edFont(BODY_FONT, 20, 700), 14);
    const dispSub = edTruncate(c, subStr, contentW, subFont);
    const subBox = edMeasureBox(c, dispSub, subFont);
    const totalH = titleBox.height + 8 + subBox.height;
    const blockTop = y + Math.round((h - totalH) / 2);
    edDrawLine(c, prefixText, contentX, blockTop, titleFont, 'left', INK);
    edDrawLine(c, dispName, contentX + prefixW, blockTop, titleFont, 'left', INK);
    edDrawLine(c, dispSub, contentX, blockTop + titleBox.height + 8, subFont, 'left', CORAL);
  }

  const pad = Math.max(14, Math.round((h - radius * 2) / 2));
  return { padTop: pad, padBottom: pad };
}

/** Style 2: Magazine (cover_extra) — 1:1 Locked Editorial Layout (#FFFFFF + #133C32 + #E8503A). */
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
  const isDense = rowCount >= 3;
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Pure white background
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // ==================== A. MASTHEAD (W = 1080, PAD_X = 56, header height 240..260px) ====================
  const mastTop = 36;
  const mastheadFont = edFit(c, 'TABLETOP', 936, edFont(DISPLAY_FONT, 180, 900, false, 0.02), 110);
  edSet(c, mastheadFont);
  const mastMetrics = c.measureText('TABLETOP');
  const mastAscent = Math.max(mastMetrics.actualBoundingBoxAscent || 0, mastheadFont.size * 0.72);
  const mastDescent = Math.min(mastMetrics.actualBoundingBoxDescent || 0, mastheadFont.size * 0.04);
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText('TABLETOP', ED_W / 2, mastTop + mastAscent);
  const mastVisualBottom = Math.ceil(mastTop + mastAscent + mastDescent);

  const metaY = mastVisualBottom + 18;
  const issueText = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const pillFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const pillBox = edMeasureBox(c, issueText, pillFont);
  const pillW = Math.min(CW * 0.44, pillBox.width + 28);
  const pillH = 34;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 17, CORAL);
  edDrawLine(c, edTruncate(c, issueText, pillW - 20, pillFont), PAD_X + pillW / 2, metaY + Math.round((pillH - pillBox.height) / 2), pillFont, 'center', '#FFFFFF');

  const metaItems = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted].filter(Boolean);
  const metaText = metaItems.join(' · ');
  const maxMetaW = Math.max(120, CW - pillW - 20);
  const metaFont = edFit(c, metaText, maxMetaW, edFont(BODY_FONT, 18, 600), 13);
  const metaBox = edMeasureBox(c, metaText, metaFont);
  edDrawLine(c, edTruncate(c, metaText, maxMetaW, metaFont), ED_W - PAD_X, metaY + Math.round((pillH - metaBox.height) / 2), metaFont, 'right', MUTED);

  const mastheadBottom = Math.max(240, Math.min(260, metaY + pillH + 26));

  // ==================== B. MEASURE LOWER BANDS ====================
  const footerBottom = ED_H - 28; // 1322
  const footerTop = footerBottom - 54; // 1268
  const bandY = mastheadBottom;
  const bandPadY = 34;

  const winnerCardH =
    part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)
      ? 132
      : 124;

  // Runners-up rows: bordered white cards 66px high, ZERO progress bar
  let rowH = hasBoard ? 66 : 0;
  const rowGap = 12;
  const boardHeaderH = hasBoard ? 34 : 0;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 28 : 0;
  const calcBoardH = (rh: number) =>
    hasBoard ? boardHeaderH + rowCount * rh + Math.max(0, rowCount - 1) * rowGap + boardOverflowH : 0;
  let boardH = calcBoardH(rowH);

  // Dispatch exact text height (left bar == text block height)
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const copyX = PAD_X + 6 + 20;
  const copyW = ED_W - PAD_X - copyX;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const dramaH = dramaClean ? 26 : 0;

  let dFont = edFont(BODY_FONT, isDense && rowCount >= 4 ? 24 : 26, 500);
  let leadRatio = 1.45;
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  let dispH = dramaH + dMetrics.height;

  // ==================== C. RESOLVE EMERALD BAND & VERTICAL SPACING ====================
  let bandH = isDense ? 464 : 480;
  let gap1 = hasBoard ? 30 : 0;
  let gap2 = 30;
  let gap3 = 30;

  // Compute cover + unified 4-part right column stack for any candidate bandH
  const resolveBandLayout = (targetBandH: number) => {
    const innerMaxH = targetBandH - bandPadY * 2;
    const artMaxW = targetBandH >= 490 ? 350 : 340;
    let imgR: BoxRect | null = null;
    let frmR: BoxRect | null = null;
    if (hasImage && img) {
      imgR = photo
        ? { x: PAD_X + 8, y: bandY + bandPadY + 8, w: artMaxW - 16, h: innerMaxH - 16 }
        : fitCoverBox(img, PAD_X + 8, bandY + bandPadY + 8, artMaxW - 16, innerMaxH - 16, { x: 'left', y: 'center' });
      frmR = { x: imgR.x - 8, y: imgR.y - 8, w: imgR.w + 16, h: imgR.h + 16 };
    }
    const rX = frmR ? frmR.x + frmR.w + 40 : PAD_X;
    const rW = ED_W - PAD_X - rX;

    const headlineText = (d.customHeadline || d.headline).normalize('NFC');
    let hf = edFont(DISPLAY_FONT, isDense ? 46 : 50, 800);
    let hl = edWrap(c, headlineText, rW, hf, { maxLines: 3 });
    let sf = edFont(BODY_FONT, 22, 600);
    let sl = edWrap(c, d.subhead, rW, sf, { maxLines: 2 });
    const tH = 34;

    const measureStack = () => {
      const hm = edMeasureLines(c, hl, hf, 1.14);
      const sm = edMeasureLines(c, sl, sf, 1.24);
      const subBlock = sl.length ? 14 + sm.height : 0;
      const wGap = 24;
      const total = tH + 18 + hm.height + subBlock + wGap + winnerCardH;
      return { hm, sm, total, wGap };
    };

    let stack = measureStack();
    while (stack.total > innerMaxH && hf.size > 28) {
      hf = { ...hf, size: hf.size - 2 };
      if (hf.size < 44) sf = { ...sf, size: Math.max(16, sf.size - 1) };
      hl = edWrap(c, headlineText, rW, hf, { maxLines: 3 });
      sl = edWrap(c, d.subhead, rW, sf, { maxLines: 2 });
      stack = measureStack();
    }

    return {
      imgR,
      frmR,
      rX,
      rW,
      tH,
      hf,
      hl,
      sf,
      sl,
      stack,
    };
  };

  // Check if initial bandH needs a nudge for tall multi-line headline before slack distribution
  const initialBandGeo = resolveBandLayout(bandH);
  if (initialBandGeo.stack.total + 40 > bandH) {
    bandH = Math.min(500, initialBandGeo.stack.total + 44);
  }

  // First check vertical fit against footerTop; compress neatly if dense 8p/long dispatch
  const usedHeight = () => bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + dispH + gap3;

  while (usedHeight() > footerTop && dFont.size > 16) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.28, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, copyW, dFont);
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height;
  }

  if (usedHeight() > footerTop) {
    if (hasBoard) gap1 = 22;
    gap2 = 22;
    gap3 = 22;
  }

  if (usedHeight() > footerTop && hasBoard && rowH > 54) {
    const excess = usedHeight() - footerTop;
    const shrinkPerRow = Math.min(rowH - 54, Math.ceil(excess / rowCount));
    if (shrinkPerRow > 0) {
      rowH -= shrinkPerRow;
      boardH = calcBoardH(rowH);
    }
  }

  if (usedHeight() > footerTop) {
    const excess = usedHeight() - footerTop;
    bandH = Math.max(410, bandH - excess);
  }

  // Clamp long dispatch only if card still cannot fit
  if (usedHeight() > footerTop) {
    const maxDispH = Math.max(48, footerTop - (bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + gap3));
    const maxL = Math.max(2, Math.floor(Math.max(24, maxDispH - dramaH) / Math.max(16, dMetrics.step)));
    dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height;
  }

  // Slack allocation: grow Emerald Band lightly up to 500px max, gently expand dense rowH if needed, then balance white gaps
  let slack = footerTop - usedHeight();
  if (slack > 0) {
    const maxBandCap = 500;
    const addBand = Math.min(Math.max(0, maxBandCap - bandH), slack);
    if (addBand > 0) {
      bandH += addBand;
      slack -= addBand;
    }
    if (hasBoard && rowCount >= 3 && slack > 60) {
      const targetSpare = slack - 54;
      const addPerRow = Math.min(74 - rowH, Math.ceil(targetSpare / rowCount));
      if (addPerRow > 0) {
        rowH += addPerRow;
        boardH = calcBoardH(rowH);
        slack -= addPerRow * rowCount;
      }
    }
    if (slack > 0) {
      if (hasBoard) {
        const base = Math.floor(slack / 3);
        const rem = slack - base * 3;
        gap1 += base + (rem >= 1 ? 1 : 0);
        gap2 += base + (rem >= 2 ? 1 : 0);
        gap3 += base;
      } else {
        const base = Math.floor(slack / 2);
        const rem = slack - base * 2;
        gap2 += base + rem;
        gap3 += base;
      }
    }
  }

  // Finalize cover & right stack geometry using final bandH
  const bandGeo = resolveBandLayout(bandH);

  // ==================== D. DRAW EMERALD FEATURE BAND ====================
  c.fillStyle = EMERALD;
  c.fillRect(0, bandY, ED_W, bandH);

  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect | null = null;
  if (hasImage && img && bandGeo.imgR) {
    frameRect = drawCoverInRect(c, img, bandGeo.imgR, photo, {
      borderRadius: 6,
      padding: 8,
      bgColor: '#FFFFFF',
      borderWidth: 0,
      shadowColor: 'rgba(0, 0, 0, 0.28)',
      shadowBlur: 18,
    });
    imgRect = bandGeo.imgR;
  }

  const stackH = bandGeo.stack.total;
  const centerRefTop = frameRect ? frameRect.y : bandY + bandPadY;
  const centerRefH = frameRect ? frameRect.h : bandH - bandPadY * 2;
  const rightStackTop = Math.max(
    bandY + 20,
    Math.min(bandY + bandH - stackH - 20, Math.round(centerRefTop + (centerRefH - stackH) / 2))
  );

  // 1. Coral tag (34px high)
  const tagLabel = (d.calloutBadge || 'COVER STORY').toUpperCase();
  const tagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  const tagBox = edMeasureBox(c, tagLabel, tagFont);
  const tagW = Math.min(bandGeo.rW, tagBox.width + 26);
  fillRoundedRect(c, bandGeo.rX, rightStackTop, tagW, bandGeo.tH, 6, CORAL);
  edDrawLine(
    c,
    edTruncate(c, tagLabel, tagW - 18, tagFont),
    bandGeo.rX + 13,
    rightStackTop + Math.round((bandGeo.tH - tagBox.height) / 2),
    tagFont,
    'left',
    '#FFFFFF'
  );

  // 2. Headline (gap 18px)
  const headlineTop = rightStackTop + bandGeo.tH + 18;
  const drawnHeadlineH = edDrawLines(c, bandGeo.hl, bandGeo.rX, headlineTop, bandGeo.hf, 'left', '#FFFFFF', 1.14);

  // 3. Subhead (gap 14px)
  let nextBlockTop = headlineTop + drawnHeadlineH;
  if (bandGeo.sl.length) {
    const subTop = nextBlockTop + 14;
    const drawnSubH = edDrawLines(c, bandGeo.sl, bandGeo.rX, subTop, bandGeo.sf, 'left', MINT, 1.24);
    nextBlockTop = subTop + drawnSubH;
  }

  // 4. White Winner Card (gap 24px below subhead/headline)
  const winnerCardY = nextBlockTop + bandGeo.stack.wGap;
  const winnerPad = drawWinnerHeroCard(c, d, part, bandGeo.rX, winnerCardY, bandGeo.rW, winnerCardH);

  const sections: LayoutSectionBox[] = [
    { name: 'masthead', top: 0, bottom: mastheadBottom, height: mastheadBottom },
    { name: 'emeraldHero', top: bandY, bottom: bandY + bandH, height: bandH },
  ];

  // ==================== E. DRAW RUNNERS-UP (BORDERED WHITE CARDS, NO PROGRESS BAR) ====================
  let cursorY = bandY + bandH;
  if (hasBoard) {
    const boardTop = cursorY + gap1;
    let ryCursor = boardTop;
    const boardHeadFont = edFont(MONO_FONT, 15, 700, false, 0.1);
    const bhH = edDrawLine(c, part.boardTitle, PAD_X, ryCursor, boardHeadFont, 'left', EMERALD);
    drawRule(
      c,
      PAD_X + edWidth(c, part.boardTitle, boardHeadFont) + 16,
      ryCursor + bhH * 0.55,
      ED_W - PAD_X,
      ryCursor + bhH * 0.55,
      FOOTER_RULE,
      1.5
    );
    ryCursor += boardHeaderH;

    const colGap = 16;
    const cardW = cols === 2 ? (CW - colGap) / 2 : CW;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + colIdx * (cardW + colGap);
      const ry = ryCursor + rIdx * (rowH + rowGap);

      // Sharp bordered pure-white card (#FFFFFF, 1.5px solid #D4DDD9)
      fillRoundedRect(c, rx, ry, cardW, rowH, 12, BG, ROW_BORDER, 1.5);

      const badgeW = 38;
      const badgeH = Math.min(34, rowH - 16);
      const badgeX = rx + 14;
      const badgeY = ry + Math.round((rowH - badgeH) / 2);
      fillRoundedRect(c, badgeX, badgeY, badgeW, badgeH, 8, BADGE_BG);

      const rkFont = edFont(MONO_FONT, 16, 700);
      const rkBox = edMeasureBox(c, row.rankText, rkFont);
      edDrawLine(c, row.rankText, badgeX + badgeW / 2, badgeY + Math.round((badgeH - rkBox.height) / 2), rkFont, 'center', INK);

      // Right cluster: Score (24px Bold) + 6px gap + Delta (22px Muted)
      const rightPad = 18;
      let reservedRight = rightPad;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(BODY_FONT, cols === 2 ? 18 : 22, 500);
        const dBox = edMeasureBox(c, dStr, dFont);
        edDrawLine(c, dStr, rx + cardW - reservedRight, ry + Math.round((rowH - dBox.height) / 2), dFont, 'right', MUTED);
        reservedRight += dBox.width + 6;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(BODY_FONT, cols === 2 ? 21 : 24, 700);
        const sBox = edMeasureBox(c, row.scoreFormatted, sFont);
        edDrawLine(c, row.scoreFormatted, rx + cardW - reservedRight, ry + Math.round((rowH - sBox.height) / 2), sFont, 'right', row.isWinner ? CORAL : INK);
        reservedRight += sBox.width + 16;
      }

      // Left player name: 18px after rank badge
      const nameX = badgeX + badgeW + 18;
      const maxNameW = Math.max(60, rx + cardW - reservedRight - nameX);
      const nFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, cols === 2 ? 20 : 24, 700), 14);
      const dispName = edTruncate(c, row.playerName, maxNameW, nFont);
      const nBox = edMeasureBox(c, dispName, nFont);
      edDrawLine(c, dispName, nameX, ry + Math.round((rowH - nBox.height) / 2), nFont, 'left', INK);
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

  // ==================== F. DISPATCH (BAR == EXACT TEXT HEIGHT) ====================
  const dispatchTop = cursorY + gap2;
  const dispatchBottom = dispatchTop + dispH;

  fillRoundedRect(c, PAD_X, dispatchTop, 6, dispH, 3, EMERALD);
  if (dramaH > 0 && dramaClean) {
    edDrawLine(c, edTruncate(c, `◆ ${dramaClean}`, copyW, dramaFont), copyX, dispatchTop, dramaFont, 'left', CORAL);
  }
  edDrawLines(c, dLines, copyX, dispatchTop + dramaH, dFont, 'left', INK, leadRatio);
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispH });

  // ==================== G. 1-LINE SOUNDTRACK FOOTER ====================
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, FOOTER_RULE, 1);
  const trackTagFont = edFont(MONO_FONT, 14, 700, false, 0.08);
  const trackTagBox = edMeasureBox(c, 'SOUNDTRACK', trackTagFont);
  const footerCenterY = footerTop + Math.round((footerBottom - footerTop) / 2);
  edDrawLine(c, 'SOUNDTRACK', PAD_X, footerCenterY - Math.round(trackTagBox.height / 2), trackTagFont, 'left', CORAL);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  if (trackLabel) {
    const tagW = edWidth(c, 'SOUNDTRACK', trackTagFont);
    const maxTrackW = CW - tagW - 24;
    const trackFont = edFit(c, trackLabel, maxTrackW, edFont(BODY_FONT, 20, 700), 14);
    const dispTrack = edTruncate(c, trackLabel, maxTrackW, trackFont);
    const trBox = edMeasureBox(c, dispTrack, trackFont);
    edDrawLine(c, dispTrack, ED_W - PAD_X, footerCenterY - Math.round(trBox.height / 2), trackFont, 'right', INK);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerBottom - footerTop });

  const coverAudit = imgRect && frameRect
    ? {
        imageRect: imgRect,
        frameRect,
        leftColTop: frameRect.y,
        leftColBottom: frameRect.y + frameRect.h,
        rightColTop: rightStackTop,
        rightColBottom: rightStackTop + stackH,
      }
    : undefined;

  return buildLayoutMetrics(
    sections,
    {
      winnerCard: winnerPad,
      dispatch: { padTop: 0, padBottom: 0 },
    },
    coverAudit
  );
}
