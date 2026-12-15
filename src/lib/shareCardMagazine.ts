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
  drawCircularAvatar,
  drawCoverInRect,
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
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type EditorialDensityTier,
  type LayoutSectionBox,
  type MatchVitals,
  type PartitionedPlayers,
  type RunnerAvatarMap,
} from './shareCardEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const HORIZ_CARD_BG = '#F8FAF9';
const HORIZ_BORDER = '#DCE4E1';
const BADGE_BG = '#EEF2F0';
const ROW_BORDER = '#D4DDD9';
const TRACK_BG = '#E2E8E5';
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
  tier: EditorialDensityTier,
  vitals: MatchVitals,
  x: number,
  y: number,
  w: number,
  h: number
): { padTop: number; padBottom: number } {
  fillRoundedRect(c, x, y, w, h, 16, BG);
  const innerPadX = 18;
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

  // Single winner: Split 62% Hero / 38% Match Vitals in Rich & Balanced; full-width compact in Compact
  const winner = part.heroWinners[0];
  if (!winner) return { padTop: 18, padBottom: 18 };

  const showVitalsPane = tier !== 'compact' && w >= 480;
  const dividerX = showVitalsPane ? x + Math.round(w * 0.62) : x + w;
  const radius = 40; // 80px diameter -> satisfies >= 80px cameo bound
  const cx = x + innerPadX + radius;
  const cy = y + h / 2;
  drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
    ringColor: EMERALD,
    ringWidth: 2.5,
    bgColor: CARD_BG,
    textColor: EMERALD,
  });

  const contentX = cx + radius + 16;
  const contentRight = showVitalsPane ? dividerX - 14 : x + w - innerPadX;
  const contentW = Math.max(120, contentRight - contentX);

  const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2 ? `WINNER · ${d.winnerGameStreak}X` : 'WINNER';
  const roleFont = edFont(MONO_FONT, 11, 700, false, 0.08);
  const roleBox = edMeasureBox(c, roleLabel, roleFont);

  const nameFont = edFit(c, winner.playerName, contentW, edFont(DISPLAY_FONT, showVitalsPane ? 26 : 30, 800), 15);
  const dispName = edTruncate(c, winner.playerName, contentW, nameFont);
  const nameBox = edMeasureBox(c, dispName, nameFont);

  if (d.mode === 'points' && winner.scoreFormatted) {
    const gapText = formatMagazineGap(part.heroLeadText || '');
    let scoreSize = showVitalsPane ? 38 : 46;
    let ptsSize = showVitalsPane ? 17 : 20;
    let gapSize = showVitalsPane ? 15 : 18;

    let scoreFont = edFont(DISPLAY_FONT, scoreSize, 800);
    let ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
    let gapFont = edFont(BODY_FONT, gapSize, 500);

    const measureRow = () => {
      const sw = edWidth(c, winner.scoreFormatted!, scoreFont);
      const pw = edWidth(c, 'PTS', ptsFont);
      const gw = gapText ? edWidth(c, gapText, gapFont) : 0;
      return { sw, pw, gw, total: sw + 6 + pw + (gapText ? 10 + gw : 0) };
    };

    let rm = measureRow();
    while (rm.total > contentW && scoreSize > 24) {
      scoreSize -= 2;
      const ratio = scoreSize / (showVitalsPane ? 38 : 46);
      ptsSize = Math.max(12, Math.round((showVitalsPane ? 17 : 20) * ratio));
      gapSize = Math.max(12, Math.round((showVitalsPane ? 15 : 18) * ratio));
      scoreFont = edFont(DISPLAY_FONT, scoreSize, 800);
      ptsFont = edFont(DISPLAY_FONT, ptsSize, 700);
      gapFont = edFont(BODY_FONT, gapSize, 500);
      rm = measureRow();
    }

    edSet(c, scoreFont);
    const sm = c.measureText(winner.scoreFormatted);
    const scoreAscent = Math.max(sm.actualBoundingBoxAscent || 0, scoreSize * 0.74);
    const scoreDescent = Math.min(sm.actualBoundingBoxDescent || 0, scoreSize * 0.08);
    const row3H = Math.ceil(scoreAscent + scoreDescent);

    const totalH = roleBox.height + 2 + nameBox.height + 4 + row3H;
    const blockTop = y + Math.round((h - totalH) / 2);

    edDrawLine(c, roleLabel, contentX, blockTop, roleFont, 'left', EMERALD);
    // Render exact player name cleanly in its own fillText call
    edDrawLine(c, dispName, contentX, blockTop + roleBox.height + 2, nameFont, 'left', INK);

    const baselineY = blockTop + roleBox.height + 2 + nameBox.height + 4 + scoreAscent;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';

    edSet(c, scoreFont);
    c.fillStyle = CORAL;
    c.fillText(winner.scoreFormatted, contentX, baselineY);

    edSet(c, ptsFont);
    c.fillStyle = CORAL;
    c.fillText('PTS', contentX + rm.sw + 6, baselineY);

    if (gapText && contentW - (rm.sw + 6 + rm.pw + 10) >= 34) {
      const dispGap = edTruncate(c, gapText, contentW - (rm.sw + 6 + rm.pw + 10), gapFont);
      edSet(c, gapFont);
      c.fillStyle = MUTED;
      c.fillText(dispGap, contentX + rm.sw + 6 + rm.pw + 10, baselineY);
    }
  } else {
    const subStr = part.heroLeadText || 'Table Victory';
    const subFont = edFit(c, subStr, contentW, edFont(BODY_FONT, 17, 700), 13);
    const dispSub = edTruncate(c, subStr, contentW, subFont);
    const subBox = edMeasureBox(c, dispSub, subFont);
    const totalH = roleBox.height + 2 + nameBox.height + 6 + subBox.height;
    const blockTop = y + Math.round((h - totalH) / 2);
    edDrawLine(c, roleLabel, contentX, blockTop, roleFont, 'left', EMERALD);
    edDrawLine(c, dispName, contentX, blockTop + roleBox.height + 2, nameFont, 'left', INK);
    edDrawLine(c, dispSub, contentX, blockTop + roleBox.height + 2 + nameBox.height + 6, subFont, 'left', CORAL);
  }

  if (showVitalsPane) {
    drawRule(c, dividerX, y + 16, dividerX, y + h - 16, FOOTER_RULE, 1.5);
    const vLeft = dividerX + 14;
    const vRight = x + w - 16;
    const vW = vRight - vLeft;
    const headFont = edFont(MONO_FONT, 11, 700, false, 0.08);
    const lblFont = edFont(MONO_FONT, 11, 600);
    const headBox = edMeasureBox(c, 'MATCH VITALS', headFont);
    const items = vitals.magazineItems.slice(0, 3);
    const rowStep = 22;
    const vTotalH = headBox.height + 8 + (items.length - 1) * rowStep + 14;
    let vy = y + Math.round((h - vTotalH) / 2);

    edDrawLine(c, edTruncate(c, 'MATCH VITALS', vW, headFont), vLeft, vy, headFont, 'left', EMERALD);
    vy += headBox.height + 8;

    items.forEach((item) => {
      const lw = edWidth(c, item.label, lblFont);
      const valMaxW = Math.max(40, vW - lw - 8);
      const valFont = edFit(c, item.value, valMaxW, edFont(BODY_FONT, 14, 700), 11);
      edDrawLine(c, item.label, vLeft, vy, lblFont, 'left', MUTED);
      edDrawLine(c, edTruncate(c, item.value, valMaxW, valFont), vRight, vy - 1, valFont, 'right', INK);
      vy += rowStep;
    });
  }

  const pad = Math.max(14, Math.round((h - radius * 2) / 2));
  return { padTop: pad, padBottom: pad };
}

/** Style 2: Magazine (cover_extra) — 3-Tier Adaptive Density + Match Vitals + Runner Avatars. */
export function drawMagazine(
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
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Pure white background
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // ==================== A. MASTHEAD ====================
  const mastTop = 34;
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

  const metaY = mastVisualBottom + 16;
  const issueText = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const pillFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const pillBox = edMeasureBox(c, issueText, pillFont);
  const pillW = Math.min(CW * 0.42, pillBox.width + 28);
  const pillH = 34;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 17, CORAL);
  edDrawLine(c, edTruncate(c, issueText, pillW - 20, pillFont), PAD_X + pillW / 2, metaY + Math.round((pillH - pillBox.height) / 2), pillFont, 'center', '#FFFFFF');

  const metaItems = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted].filter(Boolean);
  const metaText = metaItems.join(' · ');
  const maxMetaW = Math.max(120, CW - pillW - 44);
  const metaFont = edFit(c, metaText, maxMetaW, edFont(BODY_FONT, 18, 600), 13);
  const dispMeta = edTruncate(c, metaText, maxMetaW, metaFont);
  const metaBox = edMeasureBox(c, dispMeta, metaFont);
  edDrawLine(c, dispMeta, ED_W - PAD_X, metaY + Math.round((pillH - metaBox.height) / 2), metaFont, 'right', MUTED);

  // Subtle connecting rule between issue pill & right metadata
  const ruleStartX = PAD_X + pillW + 14;
  const ruleEndX = ED_W - PAD_X - metaBox.width - 14;
  if (ruleEndX - ruleStartX >= 24) {
    drawRule(c, ruleStartX, metaY + pillH / 2, ruleEndX, metaY + pillH / 2, FOOTER_RULE, 1.5);
  }

  const mastheadBottom = Math.max(240, Math.min(256, metaY + pillH + 22));

  // ==================== B. DENSITY-ADAPTIVE LOWER MEASUREMENTS ====================
  const footerBottom = ED_H - 24; // 1326
  const footerH = 62;
  const footerTop = footerBottom - footerH; // 1264
  const bandY = mastheadBottom;
  const bandPadY = tier === 'compact' ? 26 : 32;

  const isCoWinners = part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2);
  const winnerCardH = isCoWinners ? 132 : tier === 'compact' ? 118 : 128;

  // Runners-up mode based on density tier & count
  const useHorizontalCards = tier === 'rich' && runnerCount >= 1 && runnerCount <= 3;
  const cols = !useHorizontalCards && part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? (useHorizontalCards ? 1 : Math.ceil(runnerCount / cols)) : 0;
  let rowH = hasBoard
    ? useHorizontalCards
      ? runnerCount === 1
        ? 144
        : 138
      : cols === 2
      ? rowCount >= 4 ? 46 : 52
      : 60
    : 0;
  const rowGap = useHorizontalCards ? 0 : cols === 2 ? 9 : 10;
  const boardHeaderH = hasBoard ? 32 : 0;
  const boardOverflowH = hasBoard && part.boardOverflow > 0 ? 26 : 0;
  const calcBoardH = (rh: number) =>
    hasBoard ? boardHeaderH + rowCount * rh + Math.max(0, rowCount - 1) * rowGap + boardOverflowH : 0;
  let boardH = calcBoardH(rowH);

  // Dispatch + historicalDrama + data.footer lore
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const copyX = PAD_X + 6 + 20;
  const copyW = ED_W - PAD_X - copyX;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const dramaH = dramaClean ? 24 : 0;

  let showLore = tier !== 'compact' && Boolean(d.footer?.trim());
  const loreText = d.footer?.trim() ? `“${d.footer.trim()}”` : '';
  const loreFont = edFont(BODY_FONT, 17, 500, true);
  let loreLines = showLore ? edWrap(c, loreText, copyW, loreFont, { maxLines: 2 }) : [];
  let loreH = showLore && loreLines.length ? 10 + edMeasureLines(c, loreLines, loreFont, 1.32).height : 0;

  let dFont = edFont(BODY_FONT, tier === 'rich' ? 25 : tier === 'balanced' ? 22 : 19, 500);
  let leadRatio = tier === 'rich' ? 1.44 : tier === 'balanced' ? 1.36 : 1.28;
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
  let dispPadV = tier === 'rich' ? 12 : 4;
  let dispH = dramaH + dMetrics.height + loreH + dispPadV * 2;

  // ==================== C. EMERALD BAND & VERTICAL BUDGET SOLVER ====================
  let bandH = tier === 'rich' ? 488 : tier === 'balanced' ? 454 : 412;
  let gap1 = hasBoard ? (tier === 'compact' ? 22 : 28) : 0;
  let gap2 = tier === 'compact' ? 22 : 28;
  let gap3 = tier === 'compact' ? 22 : 28;

  const resolveBandLayout = (targetBandH: number) => {
    const innerMaxH = targetBandH - bandPadY * 2;
    const artMaxW = targetBandH >= 485 ? 350 : tier === 'compact' ? 310 : 336;
    let imgR: BoxRect | null = null;
    let frmR: BoxRect | null = null;
    if (hasImage && img) {
      imgR = photo
        ? { x: PAD_X + 8, y: bandY + bandPadY + 8, w: artMaxW - 16, h: innerMaxH - 16 }
        : fitCoverBox(img, PAD_X + 8, bandY + bandPadY + 8, artMaxW - 16, innerMaxH - 16, { x: 'left', y: 'center' });
      frmR = { x: imgR.x - 8, y: imgR.y - 8, w: imgR.w + 16, h: imgR.h + 16 };
    }
    const rX = frmR ? frmR.x + frmR.w + 36 : PAD_X;
    const rW = ED_W - PAD_X - rX;

    const headlineText = (d.customHeadline || d.headline).normalize('NFC');
    let hf = edFont(DISPLAY_FONT, tier === 'compact' ? 40 : 48, 800);
    let hl = edWrap(c, headlineText, rW, hf, { maxLines: 3 });
    let sf = edFont(BODY_FONT, tier === 'compact' ? 19 : 21, 600);
    let sl = edWrap(c, d.subhead, rW, sf, { maxLines: 2 });
    const tH = 32;

    const measureStack = () => {
      const hm = edMeasureLines(c, hl, hf, 1.14);
      const sm = edMeasureLines(c, sl, sf, 1.24);
      const subBlock = sl.length ? 12 + sm.height : 0;
      const wGap = 22;
      const total = tH + 14 + hm.height + subBlock + wGap + winnerCardH;
      return { hm, sm, total, wGap };
    };

    let stack = measureStack();
    while (stack.total > innerMaxH && hf.size > 26) {
      hf = { ...hf, size: hf.size - 2 };
      if (hf.size < 40) sf = { ...sf, size: Math.max(15, sf.size - 1) };
      hl = edWrap(c, headlineText, rW, hf, { maxLines: 3 });
      sl = edWrap(c, d.subhead, rW, sf, { maxLines: 2 });
      stack = measureStack();
    }

    return { imgR, frmR, rX, rW, tH, hf, hl, sf, sl, stack };
  };

  const initialBandGeo = resolveBandLayout(bandH);
  if (initialBandGeo.stack.total + 36 > bandH) {
    bandH = Math.min(tier === 'rich' ? 500 : 480, initialBandGeo.stack.total + 40);
  }

  const usedHeight = () => bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + dispH + gap3;

  // Overflow protection pass: shrink dispatch/drop lore/compress rowH cleanly so nothing clips footerTop
  while (usedHeight() > footerTop && dFont.size > 15) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.22, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, copyW, dFont);
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height + loreH + dispPadV * 2;
  }

  if (usedHeight() > footerTop && showLore) {
    showLore = false;
    loreLines = [];
    loreH = 0;
    dispH = dramaH + dMetrics.height + dispPadV * 2;
  }

  if (usedHeight() > footerTop) {
    dispPadV = 0;
    if (hasBoard) gap1 = 18;
    gap2 = 18;
    gap3 = 18;
    dispH = dramaH + dMetrics.height;
  }

  if (usedHeight() > footerTop && hasBoard && rowH > 42) {
    const minRh = cols === 2 ? 42 : 48;
    const shrinkPerRow = Math.min(rowH - minRh, Math.ceil((usedHeight() - footerTop) / Math.max(1, rowCount)));
    if (shrinkPerRow > 0) {
      rowH -= shrinkPerRow;
      boardH = calcBoardH(rowH);
    }
  }

  if (usedHeight() > footerTop) {
    bandH = Math.max(380, bandH - (usedHeight() - footerTop));
  }

  if (usedHeight() > footerTop) {
    const maxDispH = Math.max(44, footerTop - (bandY + bandH + (hasBoard ? gap1 + boardH : 0) + gap2 + gap3));
    const maxL = Math.max(2, Math.floor(Math.max(24, maxDispH - dramaH) / Math.max(15, dMetrics.step)));
    dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height;
  }

  // Slack absorption across Rich/Balanced/Compact (when 6p has short dispatch, grow typography/rows instead of leaving >52px dead gaps)
  let slack = footerTop - usedHeight();
  if (slack > 0) {
    const maxBandCap = tier === 'rich' || rowCount <= 2 ? 500 : 484;
    const addBand = Math.min(Math.max(0, maxBandCap - bandH), slack);
    if (addBand > 0) {
      bandH += addBand;
      slack -= addBand;
    }

    // Grow horizontal runner cards or spacious rows cleanly before widening white gaps
    const targetMaxRowH = rowCount <= 2 ? 86 : rowCount === 3 ? 78 : 62;
    if (slack > 18 && hasBoard && useHorizontalCards && rowH < 184) {
      const addCard = Math.min(184 - rowH, Math.round(slack * 0.45));
      rowH += addCard;
      boardH = calcBoardH(rowH);
      slack -= addCard;
    } else if (slack > 18 && hasBoard && !useHorizontalCards && rowCount <= 4 && rowH < targetMaxRowH) {
      const addPerRow = Math.min(targetMaxRowH - rowH, Math.floor((slack * 0.45) / Math.max(1, rowCount)));
      if (addPerRow > 0) {
        rowH += addPerRow;
        boardH = calcBoardH(rowH);
        slack -= addPerRow * rowCount;
      }
    }

    // Slightly enlarge dispatch typography & padding whenever abundant vertical slack remains
    if (slack > 24 && dFont.size < 27) {
      const targetDispFont = tier === 'rich' ? 27 : 24;
      if (dFont.size < targetDispFont) {
        const nextFont = { ...dFont, size: Math.min(targetDispFont, dFont.size + 4) };
        const nextLines = edWrap(c, dispatchText, copyW, nextFont);
        const nextM = edMeasureLines(c, nextLines, nextFont, 1.44);
        const nextDispH = dramaH + nextM.height + loreH + dispPadV * 2;
        if (nextDispH - dispH <= slack - 12) {
          dFont = nextFont;
          leadRatio = 1.44;
          dLines = nextLines;
          dMetrics = nextM;
          slack -= nextDispH - dispH;
          dispH = nextDispH;
        }
      }
    }

    if (slack > 16 && dispPadV < 28) {
      const maxPad = tier === 'rich' ? 28 : 24;
      const nextPad = Math.min(maxPad, dispPadV + Math.floor((slack * 0.4) / 2));
      const deltaPad = (nextPad - dispPadV) * 2;
      if (deltaPad > 0 && deltaPad <= slack) {
        dispPadV = nextPad;
        dispH += deltaPad;
        slack -= deltaPad;
      }
    }

    if (slack > 0) {
      if (hasBoard) {
        const capEach = 42;
        const avail1 = Math.max(0, capEach - gap1);
        const avail2 = Math.max(0, capEach - gap2);
        const avail3 = Math.max(0, capEach - gap3);
        const capSum = avail1 + avail2 + avail3;
        if (capSum > 0) {
          const take = Math.min(slack, capSum);
          const ratio = take / capSum;
          const a1 = Math.round(avail1 * ratio);
          const a2 = Math.round(avail2 * ratio);
          const a3 = take - a1 - a2;
          gap1 += a1;
          gap2 += a2;
          gap3 += a3;
          slack -= take;
        }
        if (slack > 0) {
          // Spread any leftover symmetrically if card is ultra-sparse (e.g. 2p + 1-line dispatch)
          const b = Math.floor(slack / 3);
          const r = slack - b * 3;
          gap1 += b + (r >= 1 ? 1 : 0);
          gap2 += b + (r >= 2 ? 1 : 0);
          gap3 += b;
        }
      } else {
        const b = Math.floor(slack / 2);
        gap2 += slack - b;
        gap3 += b;
      }
    }
  }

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
    bandY + 18,
    Math.min(bandY + bandH - stackH - 18, Math.round(centerRefTop + (centerRefH - stackH) / 2))
  );

  // 1. Coral tag
  const defaultBadge = d.mode === 'points' ? `COVER STORY · ${vitals.winModeLabel}` : 'COVER STORY';
  const tagLabel = (d.calloutBadge || defaultBadge).toUpperCase();
  const tagFont = edFont(MONO_FONT, 14, 700, false, 0.08);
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

  // 2. Headline
  const headlineTop = rightStackTop + bandGeo.tH + 14;
  const drawnHeadlineH = edDrawLines(c, bandGeo.hl, bandGeo.rX, headlineTop, bandGeo.hf, 'left', '#FFFFFF', 1.14);

  // 3. Subhead
  let nextBlockTop = headlineTop + drawnHeadlineH;
  if (bandGeo.sl.length) {
    const subTop = nextBlockTop + 12;
    const drawnSubH = edDrawLines(c, bandGeo.sl, bandGeo.rX, subTop, bandGeo.sf, 'left', MINT, 1.24);
    nextBlockTop = subTop + drawnSubH;
  }

  // 4. White Winner Card (22px gap below subhead)
  const winnerCardY = nextBlockTop + bandGeo.stack.wGap;
  const winnerPad = drawWinnerHeroCard(c, d, part, tier, vitals, bandGeo.rX, winnerCardY, bandGeo.rW, winnerCardH);

  const sections: LayoutSectionBox[] = [
    { name: 'masthead', top: 0, bottom: mastheadBottom, height: mastheadBottom },
    { name: 'emeraldHero', top: bandY, bottom: bandY + bandH, height: bandH },
  ];

  // ==================== E. DRAW RUNNERS-UP (RICH HORIZONTAL CARDS / COMPACT AVATAR GRID) ====================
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

    if (useHorizontalCards) {
      const cardGap = 14;
      const cardW = (CW - (runnerCount - 1) * cardGap) / runnerCount;
      part.boardRows.forEach((row, idx) => {
        const rx = PAD_X + idx * (cardW + cardGap);
        const ry = ryCursor;
        fillRoundedRect(c, rx, ry, cardW, rowH, 14, HORIZ_CARD_BG, HORIZ_BORDER, 1.5);

        const avatarR = runnerCount === 1 ? 32 : runnerCount === 2 ? 26 : 21;
        const avatarCx = rx + 14 + avatarR;
        const avatarCy = ry + Math.round(rowH / 2);
        const avatarImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
        drawRunnerAvatar(c, row, avatarImg, avatarCx, avatarCy, avatarR, {
          ringColor: EMERALD,
          ringWidth: 2,
          fallbackBg: EMERALD,
          textColor: '#FFFFFF',
        });

        const midX = avatarCx + avatarR + 12;
        const rightEdge = rx + cardW - 14;
        const innerCardW = Math.max(90, rightEdge - midX);

        const scoreStr = row.scoreFormatted ?? '';
        const deltaStr = row.deltaText && row.deltaText !== '—' ? `(${row.deltaText.replace('-', '−')})` : '';
        const sFont = edFont(BODY_FONT, runnerCount === 3 ? 20 : 24, 800);
        const dFontRow = edFont(BODY_FONT, runnerCount === 3 ? 14 : 16, 500);
        const scoreW = scoreStr ? edWidth(c, scoreStr, sFont) : 0;
        const deltaW = deltaStr ? edWidth(c, deltaStr, dFontRow) : 0;
        const rightReserve = Math.max(scoreW, deltaW) + (scoreStr || deltaStr ? 10 : 0);

        const rkW = 28;
        const rkH = 22;
        const rkFont = edFont(MONO_FONT, 12, 700);
        const rkBox = edMeasureBox(c, row.rankText, rkFont);
        const nFont = edFit(c, row.playerName, Math.max(54, innerCardW - rightReserve - (runnerCount === 1 ? rkW + 10 : 0)), edFont(BODY_FONT, runnerCount === 3 ? 18 : 22, 700), 13);
        const dispName = edTruncate(c, row.playerName, Math.max(54, innerCardW - rightReserve), nFont);
        const nBox = edMeasureBox(c, dispName, nFont);

        const showBar = d.mode === 'points' && typeof row.scorePercentage === 'number';
        const barH = showBar ? 6 : 0;
        const blockH = (runnerCount === 1 ? 0 : rkH + 5) + nBox.height + (showBar ? 10 + barH : 0);
        let iy = ry + Math.round((rowH - blockH) / 2);

        if (runnerCount === 1) {
          fillRoundedRect(c, midX, iy + Math.round((nBox.height - rkH) / 2), rkW + 6, rkH, 6, BADGE_BG);
          edDrawLine(c, row.rankText, midX + (rkW + 6) / 2, iy + Math.round((nBox.height - rkBox.height) / 2), rkFont, 'center', INK);
          edDrawLine(c, dispName, midX + rkW + 16, iy, nFont, 'left', INK);
          if (scoreStr) {
            edDrawLine(c, scoreStr, rightEdge - (deltaW ? deltaW + 8 : 0), iy, sFont, 'right', row.isWinner ? CORAL : INK);
          }
          if (deltaStr) {
            edDrawLine(c, deltaStr, rightEdge, iy + 3, dFontRow, 'right', MUTED);
          }
          iy += nBox.height + 10;
        } else {
          fillRoundedRect(c, midX, iy, rkW, rkH, 6, BADGE_BG);
          edDrawLine(c, row.rankText, midX + rkW / 2, iy + Math.round((rkH - rkBox.height) / 2), rkFont, 'center', INK);
          if (scoreStr) {
            edDrawLine(c, scoreStr, rightEdge, iy - 2, sFont, 'right', row.isWinner ? CORAL : INK);
          }
          iy += rkH + 5;
          edDrawLine(c, dispName, midX, iy, nFont, 'left', INK);
          if (deltaStr) {
            edDrawLine(c, deltaStr, rightEdge, iy + Math.max(0, Math.round((nBox.height - dFontRow.size) / 2)), dFontRow, 'right', MUTED);
          }
          iy += nBox.height + 10;
        }

        if (showBar) {
          fillRoundedRect(c, midX, iy, innerCardW, barH, 3, TRACK_BG);
          const pct = Math.max(0.08, Math.min(1, (row.scorePercentage ?? 50) / 100));
          fillRoundedRect(c, midX, iy, Math.max(10, Math.round(innerCardW * pct)), barH, 3, EMERALD);
        }
      });
    } else {
      const colGap = 14;
      const cardW = cols === 2 ? (CW - colGap) / 2 : CW;

      part.boardRows.forEach((row, idx) => {
        const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
        const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
        const rx = PAD_X + colIdx * (cardW + colGap);
        const ry = ryCursor + rIdx * (rowH + rowGap);

        fillRoundedRect(c, rx, ry, cardW, rowH, 11, BG, ROW_BORDER, 1.5);

        const avatarR = cols === 2 ? Math.min(15, Math.floor((rowH - 12) / 2)) : Math.min(18, Math.floor((rowH - 14) / 2));
        const avatarCx = rx + 12 + avatarR;
        const avatarCy = ry + rowH / 2;
        const avatarImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
        drawRunnerAvatar(c, row, avatarImg, avatarCx, avatarCy, avatarR, {
          ringColor: EMERALD,
          ringWidth: 1.5,
          fallbackBg: EMERALD,
          textColor: '#FFFFFF',
        });

        const badgeW = cols === 2 ? 28 : 34;
        const badgeH = Math.min(28, rowH - 14);
        const badgeX = avatarCx + avatarR + 8;
        const badgeY = ry + Math.round((rowH - badgeH) / 2);
        fillRoundedRect(c, badgeX, badgeY, badgeW, badgeH, 6, BADGE_BG);

        const rkFont = edFont(MONO_FONT, cols === 2 ? 12 : 14, 700);
        const rkBox = edMeasureBox(c, row.rankText, rkFont);
        edDrawLine(c, row.rankText, badgeX + badgeW / 2, badgeY + Math.round((badgeH - rkBox.height) / 2), rkFont, 'center', INK);

        const rightPad = 14;
        let reservedRight = rightPad;
        if (row.deltaText && row.deltaText !== '—') {
          const dStr = `(${row.deltaText.replace('-', '−')})`;
          const dFontRow = edFont(BODY_FONT, cols === 2 ? 14 : 18, 500);
          const dBox = edMeasureBox(c, dStr, dFontRow);
          edDrawLine(c, dStr, rx + cardW - reservedRight, ry + Math.round((rowH - dBox.height) / 2), dFontRow, 'right', MUTED);
          reservedRight += dBox.width + 6;
        }
        if (row.scoreFormatted !== undefined) {
          const sFont = edFont(BODY_FONT, cols === 2 ? 17 : 21, 700);
          const sBox = edMeasureBox(c, row.scoreFormatted, sFont);
          edDrawLine(c, row.scoreFormatted, rx + cardW - reservedRight, ry + Math.round((rowH - sBox.height) / 2), sFont, 'right', row.isWinner ? CORAL : INK);
          reservedRight += sBox.width + 12;
        }

        const nameX = badgeX + badgeW + 10;
        const maxNameW = Math.max(50, rx + cardW - reservedRight - nameX);
        const nFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, cols === 2 ? 17 : 21, 700), 12);
        const dispName = edTruncate(c, row.playerName, maxNameW, nFont);
        const nBox = edMeasureBox(c, dispName, nFont);
        edDrawLine(c, dispName, nameX, ry + Math.round((rowH - nBox.height) / 2), nFont, 'left', INK);
      });
    }

    ryCursor += rowCount * rowH + Math.max(0, rowCount - 1) * rowGap;
    if (part.boardOverflow > 0) {
      ryCursor += 6;
      const ovText = `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''} at the table`;
      edDrawLine(c, ovText, PAD_X, ryCursor, edFont(BODY_FONT, 15, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + boardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: boardH });
    cursorY = boardBottom;
  }

  // ==================== F. DISPATCH + HISTORICAL DRAMA + FOOTER LORE ====================
  const dispatchTop = cursorY + gap2;
  const dispatchBottom = dispatchTop + dispH;
  const contentTop = dispatchTop + dispPadV;

  fillRoundedRect(c, PAD_X, dispatchTop, 6, dispH, 3, EMERALD);
  let ty = contentTop;
  if (dramaH > 0 && dramaClean) {
    edDrawLine(c, edTruncate(c, `◆ ${dramaClean}`, copyW, dramaFont), copyX, ty, dramaFont, 'left', CORAL);
    ty += dramaH;
  }
  ty += edDrawLines(c, dLines, copyX, ty, dFont, 'left', INK, leadRatio);
  if (showLore && loreLines.length) {
    edDrawLines(c, loreLines, copyX, ty + 10, loreFont, 'left', MUTED, 1.32);
  }

  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispH });

  // ==================== G. 2-LINE SOUNDTRACK FOOTER (+ MUSIC QUOTE AT TIER 1) ====================
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, FOOTER_RULE, 1);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  const quoteClean = tier === 'rich' && d.musicQuote?.trim() ? `“${d.musicQuote.trim()}”` : '';

  const quoteW = quoteClean ? Math.round(CW * 0.41) : 0;
  const leftMaxW = quoteClean ? CW - quoteW - 24 : CW;

  const trackTagFont = edFont(MONO_FONT, 12, 700, false, 0.08);
  const trackTagBox = edMeasureBox(c, 'SOUNDTRACK', trackTagFont);
  const trackFont = edFit(c, trackLabel || ' ', leftMaxW, edFont(BODY_FONT, 19, 700), 13);
  const dispTrack = trackLabel ? edTruncate(c, trackLabel, leftMaxW, trackFont) : '';
  const trBox = dispTrack ? edMeasureBox(c, dispTrack, trackFont) : { height: 0 };

  const leftFooterH = trackTagBox.height + 4 + trBox.height;
  const leftFooterTop = footerTop + Math.max(10, Math.round((footerH - leftFooterH) / 2));
  edDrawLine(c, 'SOUNDTRACK', PAD_X, leftFooterTop, trackTagFont, 'left', MUTED);
  if (dispTrack) {
    edDrawLine(c, dispTrack, PAD_X, leftFooterTop + trackTagBox.height + 4, trackFont, 'left', INK);
  }

  if (quoteClean && quoteW > 0) {
    const qFont = edFont(BODY_FONT, 15, 500, true);
    const qLines = edWrap(c, quoteClean, quoteW, qFont, { maxLines: 2 });
    const qM = edMeasureLines(c, qLines, qFont, 1.24);
    const qTop = footerTop + Math.max(8, Math.round((footerH - qM.height) / 2));
    edDrawLines(c, qLines, ED_W - PAD_X, qTop, qFont, 'right', MUTED, 1.24);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerH });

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
      dispatch: { padTop: dispPadV, padBottom: dispPadV },
    },
    coverAudit
  );
}
