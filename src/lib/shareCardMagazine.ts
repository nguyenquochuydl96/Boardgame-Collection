import type { SessionShareCardData } from './shareCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  buildLayoutMetrics,
  computeMatchVitals,
  drawCircularAvatar,
  drawFullBleedCover,
  drawLinearFill,
  drawMagazineMasthead,
  drawRule,
  drawRunnerAvatar,
  drawScoreWithUnit,
  drawVinylDisc,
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
  measureScoreWithUnit,
  partitionSharePlayers,
  resolveMagazineFocalY,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type PartitionedPlayers,
  type RunnerAvatarMap,
  type WinnerHeroInput,
} from './shareCardEditorial';

const EMERALD_DEEP = '#0F332A';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const PAPER_WARM = '#FAF9F6';
const SAGE_BG = '#EDF2F0';
const SAGE_BORDER = '#D9E2DE';
const SAGE_RULE = '#D5DFDB';
const INK = '#141917';
const MUTED = '#525B57';
const MINT = '#A9CCC2';
const WHITE = '#FFFFFF';
const GREEN = '#166534';

const PAD_X = 52;
const CW = ED_W - PAD_X * 2; // 976
const LEFT_X = PAD_X; // 52
const LEFT_W = 564;
const RIGHT_X = 644;
const RIGHT_W = 384;
const WINNER_CARD_X = RIGHT_X;
const WINNER_CARD_W = RIGHT_W;
const WINNER_CARD_H = 158;
const WINNER_OVERHANG = 48;

function drawFloatingWinnerCard(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  cardY: number
): {
  winnerCenterX: number;
  containerCenterX: number;
  winnerHero: WinnerHeroInput;
} {
  fillRoundedRect(c, WINNER_CARD_X, cardY, WINNER_CARD_W, WINNER_CARD_H, 20, WHITE, '#E6ECE9', 1.2);
  c.save();
  c.shadowColor = 'rgba(15, 51, 42, 0.16)';
  c.shadowBlur = 26;
  fillRoundedRect(c, WINNER_CARD_X, cardY, WINNER_CARD_W, WINNER_CARD_H, 20, WHITE);
  c.restore();
  fillRoundedRect(c, WINNER_CARD_X, cardY, WINNER_CARD_W, WINNER_CARD_H, 20, WHITE, '#E3EAE7', 1.2);

  const containerCenterX = WINNER_CARD_X + WINNER_CARD_W / 2;

  // 1 Winner (single_winner or 1-winner win_only)
  if ((part.heroKind === 'single_winner' || part.heroKind === 'win_only') && part.heroWinners.length === 1) {
    const w = part.heroWinners[0];
    const minPadX = 24;
    const avatarR = 54; // 108px diameter
    const gap = 16;
    const maxTextW = WINNER_CARD_W - minPadX * 2 - avatarR * 2 - gap;

    const tagF = edFont(BODY_FONT, 13.5, 800, false, 0.1);
    const tagB = edMeasureBox(c, 'WINNER', tagF);

    const nameF = edFit(c, w.playerName, maxTextW, edFont(DISPLAY_FONT, 34, 800), 19);
    const dispName = edTruncate(c, w.playerName, maxTextW, nameF);
    const nameB = edMeasureBox(c, dispName, nameF);

    const hasScore = Boolean(w.scoreFormatted);
    const scoreStr = w.scoreFormatted || 'VICTORY';
    const unitStr = hasScore ? 'PTS' : '';
    let scoreF = edFont(DISPLAY_FONT, hasScore ? 52 : 30, 900);
    const unitF = edFont(DISPLAY_FONT, 22, 700);
    while (
      scoreF.size > 24 &&
      edWidth(c, scoreStr, scoreF) + (unitStr ? 6 + edWidth(c, unitStr, unitF) : 0) > maxTextW
    ) {
      scoreF = { ...scoreF, size: scoreF.size - 2 };
    }
    const scoreH = hasScore ? scoreF.size : edMeasureBox(c, scoreStr, scoreF).height;
    const scoreRowW = hasScore
      ? measureScoreWithUnit(c, scoreStr, unitStr, scoreF, unitF, 6).width
      : edMeasureBox(c, scoreStr, scoreF).width;

    const actualTextW = Math.min(maxTextW, Math.max(tagB.width, nameB.width, scoreRowW));
    const clusterW = avatarR * 2 + gap + actualTextW;
    const clusterStartX = WINNER_CARD_X + Math.max(minPadX, Math.round((WINNER_CARD_W - clusterW) / 2));
    const avatarCx = clusterStartX + avatarR;
    const avatarCy = cardY + Math.round(WINNER_CARD_H / 2);

    drawCircularAvatar(c, w.cameo, avatarCx, avatarCy, avatarR, {
      ringColor: EMERALD,
      ringWidth: 3,
      bgColor: d.leaderboard?.[0]?.color || EMERALD,
      textColor: WHITE,
    });

    const textX = clusterStartX + avatarR * 2 + gap;
    const blockH = tagB.height + 6 + nameB.height + 6 + scoreH;
    let ty = cardY + Math.max(14, Math.round((WINNER_CARD_H - blockH) / 2));
    edDrawLine(c, 'WINNER', textX, ty, tagF, 'left', CORAL);
    ty += tagB.height + 6;
    edDrawLine(c, dispName, textX, ty, nameF, 'left', INK);
    ty += nameB.height + 6;

    if (hasScore) {
      drawScoreWithUnit(c, scoreStr, unitStr, textX, ty, scoreF, unitF, 'left', CORAL, CORAL, 6);
    } else {
      edDrawLine(c, scoreStr, textX, ty, scoreF, 'left', CORAL);
    }

    return {
      winnerCenterX: clusterStartX + clusterW / 2,
      containerCenterX,
      winnerHero: {
        avatarDiameter: avatarR * 2,
        scoreFontSize: scoreF.size,
        contentWidth: clusterW,
        contentHeight: Math.max(avatarR * 2, blockH),
        boxWidth: WINNER_CARD_W,
        boxHeight: WINNER_CARD_H,
      },
    };
  }

  // 2 Co-Winners
  if ((part.heroKind === 'co_winners' || part.heroKind === 'win_only') && part.heroWinners.length === 2) {
    const tagF = edFont(BODY_FONT, 12.5, 800, false, 0.1);
    const tagB = edMeasureBox(c, part.heroBadge, tagF);
    edDrawLine(c, part.heroBadge, containerCenterX, cardY + 14, tagF, 'center', CORAL);

    const colW = Math.floor((WINNER_CARD_W - 36) / 2);
    const avatarR = 30; // 60px diameter
    const startTop = cardY + 14 + tagB.height + 10;

    part.heroWinners.forEach((w, idx) => {
      const colX = WINNER_CARD_X + 16 + idx * (colW + 4);
      const cx = colX + avatarR;
      const cy = startTop + Math.round((WINNER_CARD_H - (startTop - cardY) - 16) / 2);
      drawCircularAvatar(c, w.cameo, cx, cy, avatarR, {
        ringColor: EMERALD,
        ringWidth: 2.5,
        bgColor: EMERALD,
        textColor: WHITE,
      });

      const tx = cx + avatarR + 10;
      const tw = colX + colW - tx;
      const nf = edFit(c, w.playerName, tw, edFont(DISPLAY_FONT, 20, 800), 13);
      const dispN = edTruncate(c, w.playerName, tw, nf);
      const nb = edMeasureBox(c, dispN, nf);

      const sc = w.scoreFormatted || 'WIN';
      const sf = edFit(c, sc, tw, edFont(DISPLAY_FONT, w.scoreFormatted ? 28 : 20, 900), 15);
      const sb = edMeasureBox(c, sc, sf);

      const th = nb.height + 4 + sb.height;
      const ty = cy - Math.round(th / 2);
      edDrawLine(c, dispN, tx, ty, nf, 'left', INK);
      edDrawLine(c, sc, tx, ty + nb.height + 4, sf, 'left', CORAL);
    });

    return {
      winnerCenterX: containerCenterX,
      containerCenterX,
      winnerHero: {
        avatarDiameter: avatarR * 2,
        scoreFontSize: 28,
        contentWidth: WINNER_CARD_W - 32,
        contentHeight: WINNER_CARD_H - 28,
        boxWidth: WINNER_CARD_W,
        boxHeight: WINNER_CARD_H,
      },
    };
  }

  // Co-op or 3+ Way Tie
  const badgeF = edFont(BODY_FONT, 12.5, 800, false, 0.1);
  const badgeText = edTruncate(c, part.heroBadge, WINNER_CARD_W - 44, badgeF);
  const badgeB = edMeasureBox(c, badgeText, badgeF);

  const mainStr =
    part.heroKind === 'coop'
      ? part.heroScoreFormatted
        ? `${part.heroScoreFormatted} PTS`
        : part.coopWon
        ? 'TEAM VICTORY'
        : 'TEAM DEFEAT'
      : part.heroScoreFormatted
      ? `${part.heroScoreFormatted} PTS`
      : part.heroLeadShort;
  const mainF = edFit(c, mainStr, WINNER_CARD_W - 48, edFont(DISPLAY_FONT, 42, 900), 22);
  const mainB = edMeasureBox(c, mainStr, mainF);

  const subStr = part.heroLeadText || d.calloutBadge;
  const subF = edFit(c, subStr, WINNER_CARD_W - 48, edFont(BODY_FONT, 16, 600), 12);
  const subB = edMeasureBox(c, subStr, subF);

  const totalH = badgeB.height + 14 + mainB.height + 8 + subB.height;
  let cy = cardY + Math.round((WINNER_CARD_H - totalH) / 2);

  const pillW = Math.min(WINNER_CARD_W - 48, badgeB.width + 22);
  const pillColor = part.heroKind === 'coop' ? (part.coopWon ? GREEN : CORAL) : CORAL;
  fillRoundedRect(c, containerCenterX - pillW / 2, cy - 4, pillW, badgeB.height + 8, 999, '#FFF1EE');
  edDrawLine(c, badgeText, containerCenterX, cy, badgeF, 'center', pillColor);
  cy += badgeB.height + 14;

  edDrawLine(c, mainStr, containerCenterX, cy, mainF, 'center', part.heroKind === 'coop' && part.coopWon ? GREEN : CORAL);
  cy += mainB.height + 8;
  edDrawLine(c, edTruncate(c, subStr, WINNER_CARD_W - 48, subF), containerCenterX, cy, subF, 'center', MUTED);

  return {
    winnerCenterX: containerCenterX,
    containerCenterX,
    winnerHero: {
      avatarDiameter: 0,
      scoreFontSize: mainF.size,
      contentWidth: WINNER_CARD_W - 48,
      contentHeight: totalH,
      boxWidth: WINNER_CARD_W,
      boxHeight: WINNER_CARD_H,
    },
  };
}

/** Style 2: Magazine (cover_extra) — Full-Bleed 55/45 Emerald Cover + Floating Winner Card + Asymmetric Spread. */
export function drawMagazine(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = [],
  runnerAvatars?: RunnerAvatarMap
): AdaptiveLayoutMetrics {
  const part = partitionSharePlayers(d, cameos);
  const vitals = computeMatchVitals(d);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // ==================== PASS 1: MEASURE BOTTOM OFF-WHITE SPREAD ====================
  const dispatchRaw = (d.customDispatch || d.dispatch || '').trim();
  const dramaRaw = d.historicalDrama?.trim() ?? '';
  const footerRaw = d.footer?.trim() ?? '';

  const buildLeftLayout = (compact: boolean) => {
    const dramaF = edFont(BODY_FONT, 13.5, 800, false, 0.08);
    const dramaLines = dramaRaw ? edWrap(c, `★ ${dramaRaw.toUpperCase()}`, LEFT_W - 24, dramaF, { maxLines: 2 }) : [];
    const dramaM = edMeasureLines(c, dramaLines, dramaF, 1.25);

    const len = dispatchRaw.length;
    const dSize = compact ? (len > 215 ? 19 : 21) : len <= 165 ? 27 : len <= 215 ? 24 : 21;
    const dFont = edFont(BODY_FONT, dSize, 500);
    const dLines = dispatchRaw ? edWrap(c, dispatchRaw, LEFT_W - 24, dFont, { maxLines: compact ? 6 : 7 }) : [];
    const dM = edMeasureLines(c, dLines, dFont, 1.38);

    const barContentH =
      (dramaLines.length > 0 ? dramaM.height + 8 : 0) +
      dM.height;

    const loreF = edFont(BODY_FONT, compact ? 14 : 15, 500, true);
    const loreLines = !compact && footerRaw ? edWrap(c, footerRaw, LEFT_W, loreF, { maxLines: 2 }) : [];
    const loreM = edMeasureLines(c, loreLines, loreF, 1.3);

    const soundtrackH = 64;
    const totalLeftContentH =
      barContentH +
      (loreLines.length > 0 ? 14 + loreM.height : 0) +
      (barContentH > 0 ? 24 : 0) +
      soundtrackH;

    return {
      dramaF,
      dramaLines,
      dramaM,
      dFont,
      dLines,
      dM,
      barContentH,
      loreF,
      loreLines,
      loreM,
      soundtrackH,
      totalLeftContentH,
    };
  };

  const buildRightLayout = (compact: boolean) => {
    const rows = part.boardRows;
    const count = rows.length;
    const rowH = compact
      ? count >= 6 ? 32 : 36
      : count <= 2 ? 54 : count === 3 ? 48 : count === 4 ? 42 : 36;
    const rowGap = compact ? 5 : count <= 3 ? 9 : 6;
    const padX = 18;
    const padY = compact ? 16 : 20;

    const vitalsH = 18;
    const ruleGap = compact ? 8 : 10;
    const headingH = 18;
    const headGap = compact ? 8 : 10;
    const rowsH = count > 0 ? count * rowH + Math.max(0, count - 1) * rowGap : 34;
    const overflowH = part.boardOverflow > 0 ? 22 : 0;

    const sidebarH = padY * 2 + vitalsH + ruleGap * 2 + headingH + headGap + rowsH + overflowH;
    const overhangGap = compact ? 14 : 22;
    const totalRightContentH = WINNER_OVERHANG + overhangGap + sidebarH;

    return {
      rows,
      rowH,
      rowGap,
      padX,
      padY,
      vitalsH,
      ruleGap,
      headingH,
      headGap,
      rowsH,
      overflowH,
      sidebarH,
      overhangGap,
      totalRightContentH,
    };
  };

  const topPad = 30;
  const botPad = 30;
  let leftL = buildLeftLayout(false);
  let rightL = buildRightLayout(false);
  if (Math.max(leftL.totalLeftContentH, rightL.totalRightContentH) + topPad + botPad > 640) {
    leftL = buildLeftLayout(true);
    rightL = buildRightLayout(true);
  }

  const rawSpreadH = Math.max(leftL.totalLeftContentH, rightL.totalRightContentH) + topPad + botPad;
  const bottomSpreadH = Math.max(380, Math.min(640, rawSpreadH));
  const heroBottomY = ED_H - bottomSpreadH;

  // ==================== PASS 2: HERO COVER (0 .. heroBottomY) ====================
  c.fillStyle = PAPER_WARM;
  c.fillRect(0, 0, ED_W, ED_H);

  c.fillStyle = EMERALD_DEEP;
  c.fillRect(0, 0, ED_W, heroBottomY);

  // A. Solid Emerald Masthead Header (y = 0 .. 198)
  const issueLabel = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const metaParts = [
    d.gameTitle.toUpperCase(),
    d.locationName ? d.locationName.toUpperCase() : undefined,
    d.durationFormatted ? d.durationFormatted.toUpperCase() : undefined,
    d.playerCountFormatted.toUpperCase(),
  ].filter(Boolean);
  const metaText = metaParts.join(' · ');
  const mast = drawMagazineMasthead(c, {
    bgColor: EMERALD_DEEP,
    pillText: issueLabel,
    pillBg: CORAL,
    metaText,
    padX: PAD_X,
    textShadow: false,
  });

  // B. Full-Bleed Artwork Strictly Below Breathable Header
  const artTopY = mast.headerBottomY;
  const artH = Math.max(180, heroBottomY - artTopY);
  let coverAudit: AdaptiveLayoutMetrics['coverAudit'];
  if (hasImage && img) {
    const artRect: BoxRect = { x: 0, y: artTopY, w: ED_W, h: artH };
    const imgAspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
    const maxSrcFrac = !photo && imgAspect < 0.85 ? 0.47 : undefined;
    drawFullBleedCover(c, img, artRect, resolveMagazineFocalY(img, 'session', photo), maxSrcFrac);
    c.fillStyle = 'rgba(15, 51, 42, 0.08)';
    c.fillRect(0, artTopY, ED_W, artH);
    drawLinearFill(c, 0, artTopY, ED_W, 96, [
      [0, 'rgba(15, 51, 42, 1)'],
      [0.35, 'rgba(15, 51, 42, 0.72)'],
      [1, 'rgba(15, 51, 42, 0)'],
    ]);
    const scrimTop = Math.max(artTopY, heroBottomY - 260);
    drawLinearFill(c, 0, scrimTop, ED_W, heroBottomY - scrimTop, [
      [0, 'rgba(15, 51, 42, 0)'],
      [0.48, 'rgba(15, 51, 42, 0.76)'],
      [0.85, 'rgba(15, 51, 42, 0.96)'],
      [1, EMERALD_DEEP],
    ]);
    coverAudit = { imageRect: artRect, frameRect: artRect };
  } else {
    drawLinearFill(c, 0, artTopY, ED_W, artH, [
      [0, '#133C32'],
      [1, '#0B251E'],
    ]);
    c.save();
    c.beginPath();
    c.moveTo(0, artTopY);
    c.lineTo(ED_W, artTopY);
    c.lineTo(ED_W, heroBottomY);
    c.lineTo(0, heroBottomY);
    c.closePath();
    c.clip();
    c.strokeStyle = 'rgba(169, 204, 194, 0.12)';
    c.lineWidth = 1;
    for (let gx = -240; gx < ED_W + 240; gx += 120) {
      c.beginPath();
      c.moveTo(gx, artTopY);
      c.lineTo(gx + artH * 0.55, heroBottomY);
      c.stroke();
    }
    c.restore();
  }

  // C. Bottom-Left Hero Headline Lockup (x = 52, w = 564, anchored 28px above heroBottomY)
  const heroTextW = LEFT_W;
  const badgeText = d.calloutBadge || 'SESSION';
  const badgeF = edFont(BODY_FONT, 15, 700, false, 0.06);
  const badgeM = edMeasureBox(c, badgeText, badgeF);
  const badgePadX = 18;
  const badgeW = Math.min(heroTextW, Math.ceil(badgeM.width) + badgePadX * 2);
  const badgeH = 34;

  const hlRaw = (d.customHeadline || d.headline).trim();
  let hlSize = 48;
  let hlF = edFont(DISPLAY_FONT, hlSize, 800);
  let hlLines = edWrap(c, hlRaw, heroTextW, hlF, { maxLines: 3 });
  while (hlLines.length > 3 && hlSize > 30) {
    hlSize -= 2;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, hlRaw, heroTextW, hlF, { maxLines: 3 });
  }
  if (hlSize > 36 && hlLines.length === 3) {
    hlSize = 40;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, hlRaw, heroTextW, hlF, { maxLines: 3 });
  }
  const hlM = edMeasureLines(c, hlLines, hlF, 1.14);

  const subF = edFont(BODY_FONT, 20, 600);
  const subLines = d.subhead ? edWrap(c, d.subhead, heroTextW, subF, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subF, 1.28);

  const hlBlockH = badgeH + 12 + hlM.height + (subLines.length > 0 ? 10 + subM.height : 0);
  const hlBlockTop = heroBottomY - 28 - hlBlockH;

  fillRoundedRect(c, PAD_X, hlBlockTop, badgeW, badgeH, 17, CORAL);
  const dispBadge = edTruncate(c, badgeText, badgeW - badgePadX, badgeF);
  const dispBadgeB = edMeasureBox(c, dispBadge, badgeF);
  edDrawLine(c, dispBadge, PAD_X + Math.round(badgeW / 2), hlBlockTop + Math.round((badgeH - dispBadgeB.height) / 2), badgeF, 'center', WHITE);
  let hy = hlBlockTop + badgeH + 12;
  hy += edDrawLines(c, hlLines, PAD_X, hy, hlF, 'left', WHITE, 1.14);
  if (subLines.length > 0) {
    edDrawLines(c, subLines, PAD_X, hy + 10, subF, 'left', MINT, 1.28);
  }

  // C. Floating White Winner Card position (straddling heroBottomY)
  const winnerCardY = heroBottomY - 110;

  // Paint Floating Winner Card OVER the emerald/paper seam
  const winnerAudit = drawFloatingWinnerCard(c, d, part, winnerCardY);

  // ==================== PASS 3: DRAW BOTTOM WARM OFF-WHITE SPREAD ====================
  const spreadTop = heroBottomY;

  // Left Column: DISPATCH + LORE + SOUNDTRACK
  const leftStartY = spreadTop + topPad;
  let ly = leftStartY;
  if (leftL.barContentH > 0) {
    fillRoundedRect(c, LEFT_X, ly, 5, leftL.barContentH, 2.5, EMERALD);
    if (leftL.dramaLines.length > 0) {
      ly += edDrawLines(c, leftL.dramaLines, LEFT_X + 20, ly, leftL.dramaF, 'left', CORAL, 1.25) + 8;
    }
    if (leftL.dLines.length > 0) {
      ly += edDrawLines(c, leftL.dLines, LEFT_X + 20, ly, leftL.dFont, 'left', INK, 1.38);
    }
  }
  if (leftL.loreLines.length > 0) {
    ly += 14;
    ly += edDrawLines(c, leftL.loreLines, LEFT_X, ly, leftL.loreF, 'left', MUTED, 1.3);
  }

  const sidebarTop = spreadTop + WINNER_OVERHANG + rightL.overhangGap;
  const naturalSidebarBottom = sidebarTop + rightL.sidebarH;
  const naturalLeftBottom = ly + 24 + leftL.soundtrackH;
  const commonBottom = Math.min(ED_H - botPad, Math.max(naturalLeftBottom, naturalSidebarBottom));
  const soundtrackTop = commonBottom - leftL.soundtrackH;
  const sidebarH = Math.max(rightL.sidebarH, commonBottom - sidebarTop);

  drawRule(c, LEFT_X, soundtrackTop, LEFT_X + LEFT_W, soundtrackTop, SAGE_RULE, 1.2);
  const stTextW = LEFT_W - 50;
  const stTagF = edFont(BODY_FONT, 12, 800, false, 0.1);
  const stTagB = edMeasureBox(c, 'SOUNDTRACK', stTagF);
  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || 'Table Session';
  const trF = edFit(c, trackLabel, stTextW, edFont(BODY_FONT, 17, 700), 12);
  const dispTr = edTruncate(c, trackLabel, stTextW, trF);
  const trB = edMeasureBox(c, dispTr, trF);
  const stInnerH = stTagB.height + 5 + trB.height;
  const stTextTop = soundtrackTop + Math.max(8, Math.round((leftL.soundtrackH - stInnerH) / 2));

  edDrawLine(c, 'SOUNDTRACK', LEFT_X, stTextTop, stTagF, 'left', CORAL);
  edDrawLine(c, dispTr, LEFT_X, stTextTop + stTagB.height + 5, trF, 'left', INK);
  drawVinylDisc(c, LEFT_X + LEFT_W - 18, soundtrackTop + Math.round(leftL.soundtrackH / 2), 16, EMERALD, CORAL);

  // Right Column: SAGE SIDEBAR (#EDF2F0) — snug fit with capped stretch
  fillRoundedRect(c, RIGHT_X, sidebarTop, RIGHT_W, sidebarH, 18, SAGE_BG, SAGE_BORDER, 1.5);

  const sInnerX = RIGHT_X + rightL.padX;
  const sInnerW = RIGHT_W - rightL.padX * 2;
  let sy = sidebarTop + rightL.padY;

  const vitalsSummary =
    d.mode === 'points' && vitals.tableAvg !== undefined && vitals.spread !== undefined
      ? `PLAY #${d.playNumber} · AVG ${vitals.tableAvg} · SPREAD ${vitals.spread}`
      : `PLAY #${d.playNumber} · ${vitals.winModeLabel} · ${d.playerCountFormatted.toUpperCase()}`;
  const vitF = edFit(c, vitalsSummary, sInnerW, edFont(BODY_FONT, 13.5, 700, false, 0.05), 10.5);
  edDrawLine(c, edTruncate(c, vitalsSummary, sInnerW, vitF), sInnerX, sy, vitF, 'left', MUTED);
  sy += rightL.vitalsH + rightL.ruleGap;
  drawRule(c, sInnerX, sy - Math.round(rightL.ruleGap / 2), sInnerX + sInnerW, sy - Math.round(rightL.ruleGap / 2), SAGE_RULE, 1);

  const boardHeadF = edFont(BODY_FONT, 13.5, 800, false, 0.09);
  edDrawLine(c, part.boardTitle, sInnerX, sy, boardHeadF, 'left', INK);
  sy += rightL.headingH + rightL.headGap;

  if (rightL.rows.length > 0) {
    const avatarR = rightL.rowH >= 46 ? 17 : rightL.rowH >= 38 ? 15 : 13;
    const nameF = edFont(BODY_FONT, rightL.rowH >= 44 ? 16 : 15, 700);
    const rankF = edFont(BODY_FONT, 12, 700);
    const scoreF = edFont(DISPLAY_FONT, rightL.rowH >= 44 ? 17 : 15, 800);
    const deltaF = edFont(BODY_FONT, 13, 600);

    rightL.rows.forEach((row, idx) => {
      const ry = sy + idx * (rightL.rowH + rightL.rowGap);
      fillRoundedRect(c, sInnerX, ry, sInnerW, rightL.rowH, 10, WHITE, '#E2EAE6', 1);

      const avCx = sInnerX + 10 + avatarR;
      const avCy = ry + Math.round(rightL.rowH / 2);
      const avImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
      drawRunnerAvatar(c, row, avImg, avCx, avCy, avatarR, {
        ringColor: EMERALD,
        ringWidth: 1.5,
        fallbackBg: EMERALD,
        textColor: WHITE,
      });

      const badgeX = avCx + avatarR + 8;
      const badgeW = 26;
      const badgeBoxH = Math.min(22, rightL.rowH - 10);
      fillRoundedRect(c, badgeX, ry + Math.round((rightL.rowH - badgeBoxH) / 2), badgeW, badgeBoxH, 11, SAGE_BG);
      const rkB = edMeasureBox(c, row.rankText, rankF);
      edDrawLine(c, row.rankText, badgeX + badgeW / 2, ry + Math.round((rightL.rowH - rkB.height) / 2), rankF, 'center', MUTED);

      let rightEdge = sInnerX + sInnerW - 10;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const db = edMeasureBox(c, dStr, deltaF);
        edDrawLine(c, dStr, rightEdge, ry + Math.round((rightL.rowH - db.height) / 2), deltaF, 'right', MUTED);
        rightEdge -= db.width + 5;
      }
      if (row.scoreFormatted !== undefined) {
        const sb = edMeasureBox(c, row.scoreFormatted, scoreF);
        edDrawLine(c, row.scoreFormatted, rightEdge, ry + Math.round((rightL.rowH - sb.height) / 2), scoreF, 'right', row.isWinner ? CORAL : INK);
        rightEdge -= sb.width + 8;
      }

      const nameX = badgeX + badgeW + 8;
      const maxNW = Math.max(44, rightEdge - nameX);
      const fittedNF = edFit(c, row.playerName, maxNW, nameF, 11);
      const dispN = edTruncate(c, row.playerName, maxNW, fittedNF);
      const nb = edMeasureBox(c, dispN, fittedNF);
      edDrawLine(c, dispN, nameX, ry + Math.round((rightL.rowH - nb.height) / 2), fittedNF, 'left', INK);
    });

    sy += rightL.rowsH;
    if (part.boardOverflow > 0) {
      edDrawLine(c, `+${part.boardOverflow} more`, sInnerX + 4, sy + 4, edFont(BODY_FONT, 13, 600, true), 'left', MUTED);
    }
  } else {
    const emptyF = edFont(BODY_FONT, 14, 600, true);
    edDrawLine(c, edTruncate(c, d.venueDateFormatted, sInnerW, emptyF), sInnerX, sy + 6, emptyF, 'left', MUTED);
  }

  const sections: LayoutSectionBox[] = [
    { name: 'emeraldHero', top: 0, bottom: heroBottomY, height: heroBottomY },
    { name: 'bottomSpread', top: heroBottomY, bottom: ED_H, height: bottomSpreadH },
  ];

  const actualBottom = Math.min(ED_H, Math.max(soundtrackTop + leftL.soundtrackH, sidebarTop + sidebarH));
  const usedSections: LayoutSectionBox[] = [
    { name: 'emeraldHero', top: 0, bottom: heroBottomY, height: heroBottomY },
    { name: 'bottomSpread', top: heroBottomY, bottom: actualBottom, height: actualBottom - heroBottomY },
  ];
  void sections;

  return buildLayoutMetrics(
    usedSections,
    {
      sidebar: { padTop: rightL.padY, padBottom: rightL.padY },
    },
    coverAudit,
    {
      winnerCenterX: winnerAudit.winnerCenterX,
      winnerContainerCenterX: winnerAudit.containerCenterX,
      mastheadWidth: mast.mastheadWidth,
      mastheadFontSize: mast.mastheadFontSize,
      mastheadTrackingRatio: mast.mastheadTrackingRatio,
      headerBottomY: mast.headerBottomY,
      heroBottomY,
      runnersBoxWidth: RIGHT_W,
      winnerHero: winnerAudit.winnerHero,
    }
  );
}
