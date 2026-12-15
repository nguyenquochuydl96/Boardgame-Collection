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
  drawCircularAvatar,
  drawCoverInRect,
  drawRule,
  drawRunnerAvatar,
  drawScoreWithUnit,
  drawVinylAndEqualizer,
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
  partitionSharePlayers,
  pickDispatchTypography,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type PartitionedPlayers,
  type RunnerAvatarMap,
  type WinnerHeroInput,
} from './shareCardEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const CORAL_SOFT_BG = '#FFF1EE';
const CORAL_SOFT_BORDER = '#F9D5CD';
const CORAL_TEXT = '#C93D28';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const VITALS_BG = '#F3F6F5';
const BADGE_BG = '#EEF2F0';
const ROW_BORDER = '#D4DDD9';
const FOOTER_RULE = '#E4EAE7';
const MINT = '#A7C4BC';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function formatMagazineGap(rawLead: string): string {
  const clean = rawLead.trim();
  if (!clean) return '';
  const aheadMatch = clean.match(/^([\d.,]+)\s+pts?\s+ahead$/i);
  if (aheadMatch) return `+${aheadMatch[1]} pts ahead`;
  const lowerMatch = clean.match(/^([\d.,]+)\s+pts?\s+lower$/i);
  if (lowerMatch) return `-${lowerMatch[1]} pts lower`;
  return clean;
}

function drawNoCoverPlate(
  c: Ink,
  d: SessionShareCardData,
  rect: BoxRect,
  subtitle: string
): void {
  fillRoundedRect(c, rect.x, rect.y, rect.w, rect.h, 10, '#0E2E26', '#FFFFFF', 6);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const gf = edFit(c, d.gameTitle.toUpperCase(), rect.w - 48, edFont(DISPLAY_FONT, 38, 900, false, 0.03), 20);
  const gLines = edWrap(c, d.gameTitle.toUpperCase(), rect.w - 48, gf, { maxLines: 3 });
  const gm = edMeasureLines(c, gLines, gf, 1.15);
  const tagF = edFont(MONO_FONT, 13, 700, false, 0.12);
  const subF = edFit(c, subtitle, rect.w - 48, edFont(BODY_FONT, 16, 600), 12);
  const totalH = 24 + gm.height + 28;
  const startY = cy - Math.round(totalH / 2);

  edDrawLine(c, `EDITION NO. ${d.playNumber}`, cx, startY, tagF, 'center', CORAL);
  edDrawLines(c, gLines, cx, startY + 24, gf, 'center', '#FFFFFF', 1.15);
  edDrawLine(c, edTruncate(c, subtitle, rect.w - 48, subF), cx, startY + 24 + gm.height + 12, subF, 'center', MINT);
}

function drawCenteredWinnerCard(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  runnerAvatars: RunnerAvatarMap | undefined,
  includeRunnersInside: boolean,
  x: number,
  y: number,
  w: number,
  h: number,
  externalGapToRunners?: number
): {
  padTop: number;
  padBottom: number;
  winnerCenterX: number;
  containerCenterX: number;
  runnersW?: number;
  winnerHero: WinnerHeroInput;
} {
  fillRoundedRect(c, x, y, w, h, 16, BG);
  const cx = x + Math.round(w / 2);
  const innerPadX = 22;
  const innerW = w - innerPadX * 2;
  const runnerRows = includeRunnersInside ? part.boardRows.slice(0, 3) : [];
  const hasInsideRunners = runnerRows.length > 0;

  let winnerPadTop = 18;
  let winnerPadBottom = 18;
  let winnerHeroAudit: WinnerHeroInput;
  let winZoneH = h;

  const isSingle = part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1);
  if (isSingle && part.heroWinners[0]) {
    const winner = part.heroWinners[0];
    const innerPadY = 18;
    const gapToRunners = hasInsideRunners ? 18 : undefined;
    const minRunnersBlock = hasInsideRunners ? 34 + runnerRows.length * 40 + 14 : 0;
    const lockupH = hasInsideRunners
      ? Math.min(134, Math.max(96, h - innerPadY - (gapToRunners ?? 0) - minRunnersBlock))
      : Math.min(142, Math.max(96, h - innerPadY * 2));
    winZoneH = hasInsideRunners ? innerPadY + lockupH + (gapToRunners ?? 18) : h;

    // 1. Left Block: Concentric circular avatar (124-128px on 3p, >=80px always)
    const avatarR = Math.min(64, Math.max(40, Math.floor(lockupH / 2)));
    const avCx = x + innerPadX + avatarR;
    const winMidY = hasInsideRunners ? y + innerPadY + Math.round(lockupH / 2) : y + Math.round(h / 2);
    drawCircularAvatar(c, winner.cameo, avCx, winMidY, avatarR, {
      ringColor: EMERALD,
      ringWidth: 3.5,
      bgColor: CARD_BG,
      textColor: EMERALD,
    });

    // 2. Right Block: Flush-right coral-tint rounded score box (~168-174px wide)
    const pillW = Math.min(174, Math.max(138, Math.round(innerW * 0.365)));
    const pillH = lockupH;
    const pillX = x + w - innerPadX - pillW;
    const pillY = winMidY - Math.round(pillH / 2);
    const pillCx = pillX + Math.round(pillW / 2);
    const hasPts = d.mode === 'points' && Boolean(winner.scoreFormatted);
    const isLossBadge = false;
    fillRoundedRect(
      c,
      pillX,
      pillY,
      pillW,
      pillH,
      14,
      isLossBadge ? CARD_BG : CORAL_SOFT_BG,
      CORAL_SOFT_BORDER,
      1.2
    );

    const valStr = hasPts && winner.scoreFormatted ? winner.scoreFormatted : '1ST';
    const subStr = hasPts ? 'POINTS' : 'WINNER';
    const maxScoreStart = hasPts ? 76 : 52;
    const scoreFont = edFit(c, valStr, pillW - 20, edFont(DISPLAY_FONT, maxScoreStart, 900), 30);
    const scoreSize = scoreFont.size;
    const subFont = edFont(MONO_FONT, 13, 800, false, 0.12);
    const subBox = edMeasureBox(c, subStr, subFont);

    edSet(c, scoreFont);
    const sm = c.measureText(valStr);
    const asc = Math.max(sm.actualBoundingBoxAscent || 0, scoreSize * 0.72);
    const innerStackH = asc + 6 + subBox.height;
    const stackTop = pillY + Math.max(8, Math.round((pillH - innerStackH) / 2));
    c.fillStyle = CORAL;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillText(valStr, pillCx, stackTop + asc);
    edDrawLine(c, subStr, pillCx, stackTop + asc + 6, subFont, 'center', CORAL_TEXT);

    // 3. Middle Block: Centered vertically between Avatar and Score box
    const midX = x + innerPadX + avatarR * 2 + 18;
    const midW = Math.max(96, pillX - 12 - midX);
    const labelText = d.winnerGameStreak && d.winnerGameStreak >= 2 ? `★ WINNER · ${d.winnerGameStreak}X` : '★ WINNER';
    const labelFont = edFit(c, labelText, midW, edFont(MONO_FONT, 14, 800, false, 0.08), 10);
    const lblBox = edMeasureBox(c, labelText, labelFont);

    const nameFont = edFit(c, winner.playerName, midW, edFont(DISPLAY_FONT, 42, 800), 14);
    const dispName = edTruncate(c, winner.playerName, midW, nameFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);

    const gapText = formatMagazineGap(part.heroLeadText || '');
    const gapFont = edFit(c, gapText || ' ', midW, edFont(BODY_FONT, 18, 500), 11);
    const gapBox = gapText ? edMeasureBox(c, gapText, gapFont) : { height: 0 };

    const midStackH = lblBox.height + 4 + nameBox.height + (gapText ? 4 + gapBox.height : 0);
    let mY = winMidY - Math.round(midStackH / 2);
    edDrawLine(c, edTruncate(c, labelText, midW, labelFont), midX, mY, labelFont, 'left', CORAL);
    mY += lblBox.height + 4;
    edDrawLine(c, dispName, midX, mY, nameFont, 'left', INK);
    mY += nameBox.height;
    if (gapText) {
      mY += 4;
      edDrawLine(c, edTruncate(c, gapText, midW, gapFont), midX, mY, gapFont, 'left', MUTED);
    }

    winnerPadTop = innerPadY;
    winnerPadBottom = hasInsideRunners ? 18 : innerPadY;
    winnerHeroAudit = {
      avatarDiameter: avatarR * 2,
      scoreFontSize: hasPts ? scoreSize : 0,
      contentWidth: innerW,
      contentHeight: lockupH,
      boxWidth: innerW,
      boxHeight: winZoneH,
      gapToRunners: hasInsideRunners ? gapToRunners : externalGapToRunners,
    };
  } else if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const innerPadY = 16;
    const gapToRunners = hasInsideRunners ? 16 : undefined;
    const minRunnersBlock = hasInsideRunners ? 34 + runnerRows.length * 38 + 12 : 0;
    const zoneAvail = hasInsideRunners ? Math.max(96, h - innerPadY - (gapToRunners ?? 0) - minRunnersBlock) : h - innerPadY * 2;
    const lockupH = Math.min(138, zoneAvail);
    winZoneH = hasInsideRunners ? innerPadY + lockupH + (gapToRunners ?? 16) : h;

    const pf = edFont(MONO_FONT, 12, 700, false, 0.08);
    const halfW = Math.floor((innerW - 20) / 2);
    const radius = Math.min(37, Math.max(24, Math.floor((lockupH - 54) / 2)));
    const topY = hasInsideRunners ? y + innerPadY : y + Math.max(12, Math.round((h - lockupH) / 2));
    edDrawLine(c, part.heroBadge, cx, topY, pf, 'center', CORAL);

    const avCy = topY + 20 + radius;
    drawRule(c, cx, topY + 20, cx, topY + lockupH - 4, FOOTER_RULE, 1.2);
    part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
      const colX = x + innerPadX + idx * (halfW + 20);
      const colCx = colX + halfW / 2;
      drawCircularAvatar(c, wItem.cameo, colCx, avCy, radius, {
        ringColor: EMERALD,
        ringWidth: 2.8,
        bgColor: CARD_BG,
        textColor: EMERALD,
      });
      const nf = edFit(c, wItem.playerName, halfW - 8, edFont(DISPLAY_FONT, 20, 800), 13);
      edDrawLine(c, edTruncate(c, wItem.playerName, halfW - 8, nf), colCx, avCy + radius + 6, nf, 'center', INK);
      if (wItem.scoreFormatted !== undefined) {
        const sf = edFit(c, `${wItem.scoreFormatted} PTS`, halfW - 8, edFont(DISPLAY_FONT, 30, 900), 16);
        drawScoreWithUnit(c, wItem.scoreFormatted, 'PTS', colCx, avCy + radius + 30, sf, edFont(MONO_FONT, 12, 700), 'center', CORAL, CORAL_TEXT, 6);
      }
    });
    winnerPadTop = topY - y;
    winnerPadBottom = hasInsideRunners ? 16 : winnerPadTop;
    winnerHeroAudit = {
      avatarDiameter: radius * 2,
      scoreFontSize: 30,
      contentWidth: innerW,
      contentHeight: lockupH,
      boxWidth: innerW,
      boxHeight: winZoneH,
      gapToRunners: hasInsideRunners ? gapToRunners : externalGapToRunners,
    };
  } else {
    const innerPadY = 18;
    const gapToRunners = hasInsideRunners ? 16 : undefined;
    const minRunnersBlock = hasInsideRunners ? 34 + runnerRows.length * 38 + 12 : 0;
    const lockupH = hasInsideRunners ? Math.min(130, Math.max(92, h - innerPadY - (gapToRunners ?? 0) - minRunnersBlock)) : Math.min(136, h - 32);
    winZoneH = hasInsideRunners ? innerPadY + lockupH + (gapToRunners ?? 16) : h;

    const isCoop = part.heroKind === 'coop';
    const isCoopLoss = isCoop && !part.coopWon;
    const accent = isCoopLoss ? CORAL : EMERALD;
    const hasScore = Boolean(part.heroScoreFormatted);
    const pillW = hasScore ? Math.min(174, Math.round(innerW * 0.36)) : 0;
    const textW = hasScore ? innerW - pillW - 16 : innerW;
    const midY = hasInsideRunners ? y + innerPadY + Math.round(lockupH / 2) : y + Math.round(h / 2);

    const tag = isCoop ? 'CO-OP SESSION' : part.heroBadge;
    const tf = edFont(MONO_FONT, 12, 800, false, 0.08);
    const vf = edFit(c, part.heroBadge, textW, edFont(DISPLAY_FONT, 30, 800), 16);
    const sub = part.heroLeadText || '';
    const sf = edFit(c, sub || ' ', textW, edFont(BODY_FONT, 16, 600), 12);
    const leftH = 18 + 34 + (sub ? 22 : 0);
    let cyCursor = midY - Math.round(leftH / 2);
    edDrawLine(c, tag, hasScore ? x + innerPadX : cx, cyCursor, tf, hasScore ? 'left' : 'center', MUTED);
    cyCursor += 18;
    cyCursor += edDrawLine(c, edTruncate(c, part.heroBadge, textW, vf), hasScore ? x + innerPadX : cx, cyCursor, vf, hasScore ? 'left' : 'center', accent) + 6;
    if (sub) {
      edDrawLine(c, edTruncate(c, sub, textW, sf), hasScore ? x + innerPadX : cx, cyCursor, sf, hasScore ? 'left' : 'center', MUTED);
    }

    let teamScoreSize = 0;
    if (hasScore && part.heroScoreFormatted) {
      const pillX = x + w - innerPadX - pillW;
      const pillY = midY - Math.round(lockupH / 2);
      fillRoundedRect(c, pillX, pillY, pillW, lockupH, 14, CORAL_SOFT_BG, CORAL_SOFT_BORDER, 1.2);
      const scoreF = edFit(c, part.heroScoreFormatted, pillW - 20, edFont(DISPLAY_FONT, 72, 900), 28);
      teamScoreSize = scoreF.size;
      const subF = edFont(MONO_FONT, 12, 800, false, 0.1);
      edSet(c, scoreF);
      const sm = c.measureText(part.heroScoreFormatted);
      const asc = Math.max(sm.actualBoundingBoxAscent || 0, teamScoreSize * 0.72);
      const stTop = pillY + Math.max(8, Math.round((lockupH - (asc + 20)) / 2));
      c.fillStyle = CORAL;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillText(part.heroScoreFormatted, pillX + pillW / 2, stTop + asc);
      edDrawLine(c, isCoop ? 'TEAM PTS' : 'PTS', pillX + pillW / 2, stTop + asc + 6, subF, 'center', CORAL_TEXT);
    }

    winnerPadTop = innerPadY;
    winnerPadBottom = hasInsideRunners ? 16 : innerPadY;
    winnerHeroAudit = {
      avatarDiameter: 0,
      scoreFontSize: teamScoreSize,
      contentWidth: innerW,
      contentHeight: lockupH,
      boxWidth: innerW,
      boxHeight: winZoneH,
      gapToRunners: hasInsideRunners ? gapToRunners : externalGapToRunners,
    };
  }

  // Interlocking Runners-Up tightly stacked below Winner Lockup inside the white card
  if (hasInsideRunners) {
    const sepY = y + winZoneH;
    drawRule(c, x + innerPadX, sepY, x + w - innerPadX, sepY, FOOTER_RULE, 1.2);
    edDrawLine(c, part.boardTitle, x + innerPadX, sepY + 12, edFont(MONO_FONT, 12, 700, false, 0.10), 'left', EMERALD);

    const rowsStartY = sepY + 34;
    const availForRows = y + h - rowsStartY - 12;
    const runnerRowH = Math.min(58, Math.max(38, Math.floor(availForRows / runnerRows.length)));
    let ry = rowsStartY;
    const rowAvatarR = Math.min(17, Math.floor((runnerRowH - 10) / 2));

    runnerRows.forEach((row) => {
      const aCx = x + innerPadX + rowAvatarR;
      const aCy = ry + runnerRowH / 2;
      const avImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
      drawRunnerAvatar(c, row, avImg, aCx, aCy, rowAvatarR, {
        ringColor: EMERALD,
        ringWidth: 1.6,
        fallbackBg: EMERALD,
        textColor: '#FFFFFF',
      });

      const rkX = aCx + rowAvatarR + 8;
      const rkW = 26;
      const rkH = 22;
      fillRoundedRect(c, rkX, Math.round(aCy - rkH / 2), rkW, rkH, 5, BADGE_BG);
      const rkF = edFont(MONO_FONT, 12, 700);
      const rkB = edMeasureBox(c, row.rankText, rkF);
      edDrawLine(c, row.rankText, rkX + rkW / 2, Math.round(aCy - rkB.height / 2), rkF, 'center', INK);

      let rightRes = innerPadX;
      if (row.deltaText && row.deltaText !== '—') {
        const ds = `(${row.deltaText.replace('-', '−')})`;
        const df = edFont(BODY_FONT, 15, 500);
        const db = edMeasureBox(c, ds, df);
        edDrawLine(c, ds, x + w - rightRes, Math.round(aCy - db.height / 2), df, 'right', MUTED);
        rightRes += db.width + 6;
      }
      if (row.scoreFormatted !== undefined) {
        const sf = edFont(BODY_FONT, 22, 700);
        const sb = edMeasureBox(c, row.scoreFormatted, sf);
        edDrawLine(c, row.scoreFormatted, x + w - rightRes, Math.round(aCy - sb.height / 2), sf, 'right', row.isWinner ? CORAL : INK);
        rightRes += sb.width + 10;
      }

      const nameX = rkX + rkW + 10;
      const maxNameW = Math.max(60, x + w - rightRes - nameX);
      const nf = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, 21, 700), 12);
      const dispN = edTruncate(c, row.playerName, maxNameW, nf);
      const nb = edMeasureBox(c, dispN, nf);
      edDrawLine(c, dispN, nameX, Math.round(aCy - nb.height / 2), nf, 'left', INK);

      ry += runnerRowH;
    });
    winnerPadBottom = Math.max(12, Math.min(28, y + h - ry));
  }

  return {
    padTop: winnerPadTop,
    padBottom: winnerPadBottom,
    winnerCenterX: cx,
    containerCenterX: cx,
    runnersW: hasInsideRunners ? innerW : undefined,
    winnerHero: winnerHeroAudit,
  };
}

/** Style 2: Magazine (cover_extra) — Interlocking 2-Col Emerald Band + Centered Winner + 2-Pass Solver. */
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
  const isInterlocking = runnerCount <= 3 && part.heroKind !== 'multi_tie';
  const vitals = computeMatchVitals(d);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // ==================== A. TOP MASTHEAD (~190px) ====================
  const mastTop = 18;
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

  const metaY = mastVisualBottom + 14;
  const issueText = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const pillFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const pillBox = edMeasureBox(c, issueText, pillFont);
  const pillW = Math.min(CW * 0.42, pillBox.width + 26);
  const pillH = 32;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 16, CORAL);
  edDrawLine(c, edTruncate(c, issueText, pillW - 18, pillFont), PAD_X + pillW / 2, metaY + Math.round((pillH - pillBox.height) / 2), pillFont, 'center', '#FFFFFF');

  const metaItems = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted].filter(Boolean);
  const metaText = metaItems.join(' · ');
  const maxMetaW = Math.max(120, CW - pillW - 44);
  const metaFont = edFit(c, metaText, maxMetaW, edFont(BODY_FONT, 17, 600), 13);
  const dispMeta = edTruncate(c, metaText, maxMetaW, metaFont);
  const metaBox = edMeasureBox(c, dispMeta, metaFont);
  edDrawLine(c, dispMeta, ED_W - PAD_X, metaY + Math.round((pillH - metaBox.height) / 2), metaFont, 'right', MUTED);

  const ruleStartX = PAD_X + pillW + 14;
  const ruleEndX = ED_W - PAD_X - metaBox.width - 14;
  if (ruleEndX - ruleStartX >= 24) {
    drawRule(c, ruleStartX, metaY + pillH / 2, ruleEndX, metaY + pillH / 2, FOOTER_RULE, 1.5);
  }
  const mastheadBottom = metaY + pillH + 16;

  // ==================== PASS 1: MEASURE FIXED LOWER SECTIONS ====================
  const footerBottom = ED_H - 22; // 1328
  const footerH = 66;
  const footerTop = footerBottom - footerH; // 1262

  // Multi-player grid (only when !isInterlocking && hasBoard)
  const cols = !isInterlocking && part.twoColumnBoard ? 2 : 1;
  const multiRowCount = !isInterlocking && hasBoard ? Math.ceil(runnerCount / cols) : 0;
  let multiRowH = !isInterlocking && hasBoard ? (multiRowCount >= 4 ? 44 : 50) : 0;
  const multiRowGap = 8;
  const multiHeaderH = !isInterlocking && hasBoard ? 28 : 0;
  const multiOverflowH = !isInterlocking && hasBoard && part.boardOverflow > 0 ? 24 : 0;
  const calcMultiBoardH = (rh: number) =>
    !isInterlocking && hasBoard ? multiHeaderH + multiRowCount * rh + Math.max(0, multiRowCount - 1) * multiRowGap + multiOverflowH : 0;
  let multiBoardH = calcMultiBoardH(multiRowH);

  // Match Vitals Strip (only in Interlocking mode)
  const vitalsStripH = isInterlocking ? 64 : 0;
  const middleLowerH = isInterlocking ? vitalsStripH : multiBoardH;

  // Dispatch + optional Lore
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const copyX = PAD_X + 6 + 20;
  const copyW = ED_W - PAD_X - copyX;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 14, 700, false, 0.06);
  const dramaH = dramaClean ? 24 : 0;

  const typo = pickDispatchTypography(dispatchText, Boolean(dramaClean), !isInterlocking);
  let dFont = edFont(BODY_FONT, typo.size, 500);
  let leadRatio = typo.leadRatio;
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);

  let showLore = Boolean(d.footer?.trim()) && (isInterlocking || dMetrics.height <= 90);
  const loreText = d.footer?.trim() ? `“${d.footer.trim()}”` : '';
  const loreFont = edFont(BODY_FONT, 17, 500, true);
  let loreLines = showLore ? edWrap(c, loreText, copyW, loreFont, { maxLines: 2 }) : [];
  let loreH = showLore && loreLines.length ? 8 + edMeasureLines(c, loreLines, loreFont, 1.28).height : 0;
  const dispPadV = 6;
  let dispH = dramaH + dMetrics.height + loreH + dispPadV * 2;

  // Fixed tight gaps (22..30px, NEVER bloated > 34px)
  const bandY = mastheadBottom;
  let gap1 = middleLowerH > 0 ? 24 : 0;
  let gap2 = 24;
  let gap3 = 24;

  // ==================== PASS 2: INTERLOCKING BAND HEIGHT SOLVER ====================
  const minBandH = isInterlocking ? 510 : 350;
  const maxBandH = isInterlocking ? 760 : 460;

  const lowerUsed = () => (middleLowerH > 0 ? gap1 + middleLowerH : 0) + gap2 + dispH + gap3;

  while (bandY + minBandH + lowerUsed() > footerTop && dFont.size > 15) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.22, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, copyW, dFont);
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height + loreH + dispPadV * 2;
  }

  if (bandY + minBandH + lowerUsed() > footerTop && showLore) {
    showLore = false;
    loreLines = [];
    loreH = 0;
    dispH = dramaH + dMetrics.height + dispPadV * 2;
  }

  if (bandY + minBandH + lowerUsed() > footerTop) {
    if (middleLowerH > 0) gap1 = 18;
    gap2 = 18;
    gap3 = 18;
  }

  if (bandY + minBandH + lowerUsed() > footerTop && !isInterlocking && hasBoard && multiRowH > 40) {
    const shrink = Math.min(multiRowH - 40, Math.ceil((bandY + minBandH + lowerUsed() - footerTop) / Math.max(1, multiRowCount)));
    if (shrink > 0) {
      multiRowH -= shrink;
      multiBoardH = calcMultiBoardH(multiRowH);
    }
  }

  const availBandH = footerTop - bandY - ((isInterlocking ? vitalsStripH : multiBoardH) > 0 ? gap1 + (isInterlocking ? vitalsStripH : multiBoardH) : 0) - gap2 - dispH - gap3;
  let bandH = Math.max(isInterlocking ? 460 : 320, Math.min(maxBandH, availBandH));

  if (availBandH < minBandH && availBandH < bandH) {
    const maxDispH = Math.max(44, footerTop - bandY - bandH - ((isInterlocking ? vitalsStripH : multiBoardH) > 0 ? gap1 + (isInterlocking ? vitalsStripH : multiBoardH) : 0) - gap2 - gap3);
    const maxL = Math.max(2, Math.floor(Math.max(24, maxDispH - dramaH - dispPadV * 2) / Math.max(15, dMetrics.step)));
    dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
    dMetrics = edMeasureLines(c, dLines, dFont, leadRatio);
    dispH = dramaH + dMetrics.height + dispPadV * 2;
  }

  // Spread any remaining slack cleanly: first expand multi-row cards in non-interlocking mode, then balance gaps <= 32px
  const finalMiddleLowerH = isInterlocking ? vitalsStripH : multiBoardH;
  let slack = footerTop - (bandY + bandH + (finalMiddleLowerH > 0 ? gap1 + finalMiddleLowerH : 0) + gap2 + dispH + gap3);
  if (slack > 12 && !isInterlocking && hasBoard && multiRowH < 64) {
    const addPer = Math.min(64 - multiRowH, Math.floor((slack * 0.45) / Math.max(1, multiRowCount)));
    if (addPer > 0) {
      multiRowH += addPer;
      multiBoardH = calcMultiBoardH(multiRowH);
      slack -= addPer * multiRowCount;
    }
  }
  if (slack > 0) {
    if (finalMiddleLowerH > 0) {
      const a1 = Math.min(10, Math.floor(slack / 3));
      const a2 = Math.min(10, Math.floor((slack - a1) / 2));
      const a3 = Math.min(10, slack - a1 - a2);
      gap1 += a1;
      gap2 += a2;
      gap3 += a3;
      const leftover = slack - (a1 + a2 + a3);
      if (leftover > 0) bandH += leftover;
    } else {
      const a2 = Math.min(10, Math.floor(slack / 2));
      const a3 = Math.min(10, slack - a2);
      gap2 += a2;
      gap3 += a3;
      const leftover = slack - (a2 + a3);
      if (leftover > 0) bandH += leftover;
    }
  }

  // ==================== B. DRAW INTERLOCKING EMERALD FEATURE BAND ====================
  c.fillStyle = EMERALD;
  c.fillRect(0, bandY, ED_W, bandH);

  const bandPadY = 26;
  const innerTop = bandY + bandPadY;
  const innerH = bandH - bandPadY * 2;
  const artMaxW = Math.round(CW * (isInterlocking ? 0.44 : 0.40)); // ~426px interlocking
  const gutter = isInterlocking ? 24 : 28;
  const rightX = PAD_X + artMaxW + gutter;
  const rightW = ED_W - PAD_X - rightX; // ~518px <= 540px (innerW = 474px)

  const tagLabel = (d.calloutBadge || (d.mode === 'points' ? `COVER STORY · ${vitals.winModeLabel}` : 'COVER STORY')).toUpperCase();
  const tagFont = edFont(MONO_FONT, 13, 700, false, 0.08);
  const tagBox = edMeasureBox(c, tagLabel, tagFont);
  const tagH = 28;

  const headlineText = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, isInterlocking ? 48 : 36, 800);
  let hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 2 });
  let sFont = edFont(BODY_FONT, isInterlocking ? 22 : 18, 600);
  let sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });

  const minCardH = isInterlocking ? (runnerCount > 0 ? 310 : 200) : 180;
  const measureHeaderH = () => {
    const hm = edMeasureLines(c, hLines, hFont, 1.14);
    const sm = edMeasureLines(c, sLines, sFont, 1.22);
    return tagH + 10 + hm.height + (sLines.length ? 8 + sm.height : 0) + 14;
  };
  let rHeaderH = measureHeaderH();
  while (rHeaderH + minCardH > innerH && hFont.size > 24) {
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(14, sFont.size - 1) };
    hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 2 });
    sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });
    rHeaderH = measureHeaderH();
  }

  // Fit cover cleanly into Left Column and align Right Column to exact same colTop..colBottom
  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect;
  let colTop = innerTop;
  let colBottom = innerTop + innerH;

  if (hasImage && img) {
    imgRect = photo
      ? { x: PAD_X + 8, y: innerTop + 8, w: artMaxW - 16, h: innerH - 16 }
      : fitCoverBox(img, PAD_X + 8, innerTop + 8, artMaxW - 16, innerH - 16, { x: 'left', y: 'center' });
    frameRect = drawCoverInRect(c, img, imgRect, photo, {
      borderRadius: 6,
      padding: 8,
      bgColor: '#FFFFFF',
      borderWidth: 0,
      shadowColor: 'rgba(0, 0, 0, 0.28)',
      shadowBlur: 18,
    });
    if (frameRect.h >= rHeaderH + minCardH) {
      colTop = frameRect.y;
      colBottom = frameRect.y + frameRect.h;
    }
  } else {
    frameRect = { x: PAD_X, y: innerTop, w: artMaxW, h: innerH };
    drawNoCoverPlate(c, d, frameRect, d.dateFormatted);
  }

  // Re-compute actual right-hand gap & floating card height inside colTop..colBottom
  const tagW = Math.min(rightW, tagBox.width + 24);
  fillRoundedRect(c, rightX, colTop, tagW, tagH, 6, CORAL);
  edDrawLine(c, edTruncate(c, tagLabel, tagW - 16, tagFont), rightX + 12, colTop + Math.round((tagH - tagBox.height) / 2), tagFont, 'left', '#FFFFFF');

  const hTop = colTop + tagH + 10;
  const hDrawnH = edDrawLines(c, hLines, rightX, hTop, hFont, 'left', '#FFFFFF', 1.14);
  let nextTop = hTop + hDrawnH;
  if (sLines.length) {
    const sTop = nextTop + 8;
    const sDrawnH = edDrawLines(c, sLines, rightX, sTop, sFont, 'left', MINT, 1.22);
    nextTop = sTop + sDrawnH;
  }

  const cardY = nextTop + 20;
  const cardH = Math.max(180, colBottom - cardY);
  const winnerAudit = drawCenteredWinnerCard(
    c,
    d,
    part,
    runnerAvatars,
    isInterlocking && hasBoard,
    rightX,
    cardY,
    rightW,
    cardH,
    !isInterlocking && hasBoard ? gap1 : undefined
  );

  const sections: LayoutSectionBox[] = [
    { name: 'masthead', top: mastTop, bottom: mastheadBottom, height: mastheadBottom - mastTop },
    { name: 'emeraldHero', top: bandY, bottom: bandY + bandH, height: bandH },
  ];

  // ==================== C. MATCH VITALS STRIP OR 2-COL MULTI-PLAYER RUNNERS-UP ====================
  let cursorY = bandY + bandH;
  if (isInterlocking) {
    const stripY = cursorY + gap1;
    fillRoundedRect(c, PAD_X, stripY, CW, vitalsStripH, 12, VITALS_BG, ROW_BORDER, 1.2);
    const cells = vitals.magazineStripItems.slice(0, 4);
    const cellW = CW / cells.length;
    const lblF = edFont(MONO_FONT, 11, 700, false, 0.08);
    const lblB = edMeasureBox(c, 'WIN MODE', lblF);
    cells.forEach((cell, idx) => {
      const cellCx = PAD_X + cellW * idx + cellW / 2;
      if (idx > 0) {
        drawRule(c, PAD_X + cellW * idx, stripY + 12, PAD_X + cellW * idx, stripY + vitalsStripH - 12, FOOTER_RULE, 1.2);
      }
      const valF = edFit(c, cell.value, cellW - 18, edFont(BODY_FONT, 19, 800), 12);
      const valB = edMeasureBox(c, cell.value, valF);
      const stackH = lblB.height + 4 + valB.height;
      const cellTop = stripY + Math.round((vitalsStripH - stackH) / 2);
      edDrawLine(c, cell.label, cellCx, cellTop, lblF, 'center', MUTED);
      edDrawLine(c, edTruncate(c, cell.value, cellW - 18, valF), cellCx, cellTop + lblB.height + 4, valF, 'center', idx === 1 ? EMERALD : INK);
    });
    sections.push({ name: 'vitalsStrip', top: stripY, bottom: stripY + vitalsStripH, height: vitalsStripH });
    cursorY = stripY + vitalsStripH;
  } else if (hasBoard) {
    const boardTop = cursorY + gap1;
    let ryCursor = boardTop;
    const boardHeadFont = edFont(MONO_FONT, 14, 700, false, 0.1);
    const bhH = edDrawLine(c, part.boardTitle, PAD_X, ryCursor, boardHeadFont, 'left', EMERALD);
    drawRule(c, PAD_X + edWidth(c, part.boardTitle, boardHeadFont) + 14, ryCursor + bhH * 0.55, ED_W - PAD_X, ryCursor + bhH * 0.55, FOOTER_RULE, 1.5);
    ryCursor += multiHeaderH;

    const colGap = 14;
    const cardW = cols === 2 ? (CW - colGap) / 2 : CW;
    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < multiRowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < multiRowCount ? idx : idx - multiRowCount) : idx;
      const rx = PAD_X + colIdx * (cardW + colGap);
      const ry = ryCursor + rIdx * (multiRowH + multiRowGap);

      fillRoundedRect(c, rx, ry, cardW, multiRowH, 10, BG, ROW_BORDER, 1.4);
      const avatarR = Math.min(14, Math.floor((multiRowH - 12) / 2));
      const avatarCx = rx + 10 + avatarR;
      const avatarCy = ry + multiRowH / 2;
      const avatarImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
      drawRunnerAvatar(c, row, avatarImg, avatarCx, avatarCy, avatarR, {
        ringColor: EMERALD,
        ringWidth: 1.5,
        fallbackBg: EMERALD,
        textColor: '#FFFFFF',
      });

      const badgeX = avatarCx + avatarR + 8;
      const badgeW = 26;
      const badgeH = Math.min(24, multiRowH - 12);
      fillRoundedRect(c, badgeX, ry + Math.round((multiRowH - badgeH) / 2), badgeW, badgeH, 6, BADGE_BG);
      const rkF = edFont(MONO_FONT, 12, 700);
      const rkB = edMeasureBox(c, row.rankText, rkF);
      edDrawLine(c, row.rankText, badgeX + badgeW / 2, ry + Math.round((multiRowH - rkB.height) / 2), rkF, 'center', INK);

      let rightRes = 12;
      if (row.deltaText && row.deltaText !== '—') {
        const ds = `(${row.deltaText.replace('-', '−')})`;
        const df = edFont(BODY_FONT, 14, 500);
        const db = edMeasureBox(c, ds, df);
        edDrawLine(c, ds, rx + cardW - rightRes, ry + Math.round((multiRowH - db.height) / 2), df, 'right', MUTED);
        rightRes += db.width + 6;
      }
      if (row.scoreFormatted !== undefined) {
        const sf = edFont(BODY_FONT, 17, 700);
        const sb = edMeasureBox(c, row.scoreFormatted, sf);
        edDrawLine(c, row.scoreFormatted, rx + cardW - rightRes, ry + Math.round((multiRowH - sb.height) / 2), sf, 'right', row.isWinner ? CORAL : INK);
        rightRes += sb.width + 10;
      }

      const nameX = badgeX + badgeW + 8;
      const maxNW = Math.max(48, rx + cardW - rightRes - nameX);
      const nf = edFit(c, row.playerName, maxNW, edFont(BODY_FONT, 17, 700), 12);
      const dispN = edTruncate(c, row.playerName, maxNW, nf);
      const nb = edMeasureBox(c, dispN, nf);
      edDrawLine(c, dispN, nameX, ry + Math.round((multiRowH - nb.height) / 2), nf, 'left', INK);
    });

    ryCursor += multiRowCount * multiRowH + Math.max(0, multiRowCount - 1) * multiRowGap;
    if (part.boardOverflow > 0) {
      ryCursor += 5;
      edDrawLine(c, `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''} at the table`, PAD_X, ryCursor, edFont(BODY_FONT, 14, 600, true), 'left', MUTED);
    }

    const boardBottom = boardTop + multiBoardH;
    sections.push({ name: 'runnersUp', top: boardTop, bottom: boardBottom, height: multiBoardH });
    cursorY = boardBottom;
  }

  // ==================== D. EDITORIAL DISPATCH + LORE ====================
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
    edDrawLines(c, loreLines, copyX, ty + 8, loreFont, 'left', MUTED, 1.28);
  }
  sections.push({ name: 'dispatch', top: dispatchTop, bottom: dispatchBottom, height: dispH });

  // ==================== E. SOUNDTRACK FOOTER + VINYL EQUALIZER / QUOTE ====================
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, FOOTER_RULE, 1);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  const rawQuote = isInterlocking ? d.musicQuote?.trim() ?? '' : '';
  const hasRichQuote = rawQuote.length >= 12;

  const rightSlotW = hasRichQuote ? Math.round(CW * 0.40) : 184;
  const leftMaxW = CW - rightSlotW - 22;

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

  if (hasRichQuote) {
    const qFont = edFont(BODY_FONT, 15, 500, true);
    const qLines = edWrap(c, `“${rawQuote}”`, rightSlotW, qFont, { maxLines: 2 });
    const qM = edMeasureLines(c, qLines, qFont, 1.24);
    const qTop = footerTop + Math.max(8, Math.round((footerH - qM.height) / 2));
    edDrawLines(c, qLines, ED_W - PAD_X, qTop, qFont, 'right', MUTED, 1.24);
  } else {
    drawVinylAndEqualizer(c, ED_W - PAD_X - rightSlotW, footerTop + 12, rightSlotW, footerH - 18, EMERALD, CORAL, trackLabel || d.gameTitle);
  }

  sections.push({ name: 'footer', top: footerTop, bottom: footerBottom, height: footerH });

  const coverAudit = imgRect
    ? {
        imageRect: imgRect,
        frameRect,
        leftColTop: colTop,
        leftColBottom: colBottom,
        rightColTop: colTop,
        rightColBottom: colBottom,
      }
    : undefined;

  return buildLayoutMetrics(
    sections,
    {
      winnerCard: { padTop: winnerAudit.padTop, padBottom: winnerAudit.padBottom },
      dispatch: { padTop: dispPadV, padBottom: dispPadV },
    },
    coverAudit,
    {
      winnerCenterX: winnerAudit.winnerCenterX,
      winnerContainerCenterX: winnerAudit.containerCenterX,
      interlocking: isInterlocking
        ? { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom }
        : undefined,
      runnersBoxWidth: isInterlocking ? winnerAudit.runnersW : hasBoard ? CW : undefined,
      winnerHero: winnerAudit.winnerHero,
    }
  );
}
