import type { DayDigestData } from './dayDigestCard';
import type { Ink } from './shareCardPrint';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  buildDayDigestMetrics,
  buildMvpCameos,
  drawBlurredBackdrop,
  drawCoverInRect,
  drawDayMvpAvatarGroup,
  drawLinearFill,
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
  fitCoverBox,
  resolveDayVisualKind,
  type BoxRect,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
  type LayoutSectionBox,
} from './dayDigestEditorial';

const EMERALD = '#133C32';
const EMERALD_DARK = '#0D2B24';
const CORAL = '#E8503A';
const PAPER_WARM = '#FAF9F6';
const SAGE_BG = '#EDF2F0';
const SAGE_BORDER = '#D9E2DE';
const SAGE_RULE = '#D5DFDB';
const LINEUP_RULE = '#DCE3E0';
const ROW_DIVIDER = '#EAEFED';
const INK = '#141917';
const MUTED = '#525B57';
const INDEX_GRAY = '#8B9590';
const WHITE = '#FFFFFF';
const GREEN = '#166534';

const PAD_X = 52;
const CW = ED_W - PAD_X * 2; // 976
const LEFT_X = PAD_X; // 52
const LEFT_W = 328;
const COL_GAP = 32;
const RIGHT_X = LEFT_X + LEFT_W + COL_GAP; // 412
const RIGHT_W = ED_W - PAD_X - RIGHT_X; // 616

/** Style 2: Magazine — Full-Bleed Emerald 44/56 Cover Header + Equal-Height Asymmetric 2-Col Spread. */
export function drawDayDigestMagazine(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  const visual = resolveDayVisualKind(d, assets);
  const cameos = buildMvpCameos(d, assets);

  // ==================== PASS 1: MEASURE BOTTOM 2-COL SPREAD ====================
  const buildSpreadMeasures = (compact: boolean) => {
    // 1. Left Sidebar (#EDF2F0, w = 328)
    const sbPadX = 22;
    const sbPadY = compact ? 18 : 22;
    const sbInnerW = LEFT_W - sbPadX * 2; // 284

    const mvpLabF = edFont(MONO_FONT, 13, 800, false, 0.08);
    const mvpLabB = edMeasureBox(c, d.mvpBox.label, mvpLabF);

    const avatarR = compact
      ? cameos.length === 1 ? 46 : cameos.length === 2 ? 44 : 38
      : cameos.length === 1 ? 56 : cameos.length === 2 ? 52 : 46;
    const avatarBlockH = cameos.length === 2 ? Math.round(avatarR * 0.68) * 2 : avatarR * 2;

    const mvpValF = edFit(c, d.mvpBox.value, sbInnerW, edFont(DISPLAY_FONT, compact ? 26 : 30, 800), 18);
    const mvpValLines = edWrap(c, d.mvpBox.value, sbInnerW, mvpValF, { maxLines: 2 });
    const mvpValM = edMeasureLines(c, mvpValLines, mvpValF, 1.16);

    const mvpSubF = edFont(BODY_FONT, compact ? 16 : 18, 500);
    const mvpSubLines = d.mvpBox.subtext ? edWrap(c, d.mvpBox.subtext, sbInnerW, mvpSubF, { maxLines: 2 }) : [];
    const mvpSubM = edMeasureLines(c, mvpSubLines, mvpSubF, 1.26);

    const divGap = compact ? 14 : 18;
    const highLabF = edFont(MONO_FONT, 13, 800, false, 0.08);
    const highLabB = edMeasureBox(c, d.highlightBox.label, highLabF);

    const highValF = edFit(c, d.highlightBox.value, sbInnerW, edFont(DISPLAY_FONT, compact ? 22 : 24, 800), 16);
    const highValLines = edWrap(c, d.highlightBox.value, sbInnerW, highValF, { maxLines: 2 });
    const highValM = edMeasureLines(c, highValLines, highValF, 1.18);

    const highSubF = edFont(BODY_FONT, compact ? 16 : 18, 500);
    const highSubLines = d.highlightBox.subtext ? edWrap(c, d.highlightBox.subtext, sbInnerW, highSubF, { maxLines: 2 }) : [];
    const highSubM = edMeasureLines(c, highSubLines, highSubF, 1.26);

    const statStr = `${d.uniqueGamesCount} ${d.uniqueGamesCount === 1 ? 'GAME' : 'GAMES'} · ${d.uniquePlayersCount} ${d.uniquePlayersCount === 1 ? 'PLAYER' : 'PLAYERS'}`;
    const statF = edFont(MONO_FONT, 14, 700, false, 0.06);
    const statB = edMeasureBox(c, statStr, statF);

    const leftSidebarH =
      sbPadY * 2 +
      mvpLabB.height +
      12 +
      avatarBlockH +
      12 +
      mvpValM.height +
      (mvpSubLines.length > 0 ? 6 + mvpSubM.height : 0) +
      divGap * 2 +
      highLabB.height +
      8 +
      highValM.height +
      (highSubLines.length > 0 ? 6 + highSubM.height : 0) +
      divGap * 2 +
      statB.height;

    // 2. Right Column (w = 616)
    const commF = edFont(DISPLAY_FONT, compact ? 22 : 26, 700);
    const commLines = edWrap(c, d.commentary, RIGHT_W, commF, { maxLines: compact ? 3 : 4 });
    const commM = edMeasureLines(c, commLines, commF, 1.32);

    const lineupHeadF = edFont(MONO_FONT, 14, 800, false, 0.08);
    const lineupHeadB = edMeasureBox(c, 'TABLE LINEUP', lineupHeadF);
    const rowStep = compact ? 42 : d.lineup.length >= 4 ? 46 : 52;
    const overflowH = d.overflowCount > 0 ? 26 : 0;

    const noteF = edFont(BODY_FONT, compact ? 16 : 17, 500, true);
    const noteLines = d.customClosingNote
      ? edWrap(c, `“${d.customClosingNote}”`, RIGHT_W - 20, noteF, { maxLines: compact ? 2 : 3 })
      : [];
    const noteM = edMeasureLines(c, noteLines, noteF, 1.3);

    const bottomStripH = 44;
    const rightMinH =
      commM.height +
      (compact ? 14 : 18) +
      lineupHeadB.height +
      10 +
      d.lineup.length * rowStep +
      overflowH +
      (noteLines.length > 0 ? (compact ? 10 : 14) + noteM.height : 0) +
      (compact ? 14 : 18) +
      bottomStripH;

    return {
      sbPadX,
      sbPadY,
      sbInnerW,
      mvpLabF,
      mvpLabB,
      avatarR,
      avatarBlockH,
      mvpValF,
      mvpValLines,
      mvpValM,
      mvpSubF,
      mvpSubLines,
      mvpSubM,
      divGap,
      highLabF,
      highLabB,
      highValF,
      highValLines,
      highValM,
      highSubF,
      highSubLines,
      highSubM,
      statStr,
      statF,
      statB,
      leftSidebarH,
      commF,
      commLines,
      commM,
      lineupHeadF,
      lineupHeadB,
      rowStep,
      overflowH,
      noteF,
      noteLines,
      noteM,
      bottomStripH,
      rightMinH,
    };
  };

  let m = buildSpreadMeasures(false);
  if (Math.max(m.leftSidebarH, m.rightMinH) + 68 > 760) {
    m = buildSpreadMeasures(true);
  }

  const colH = Math.min(710, Math.max(m.leftSidebarH, m.rightMinH));
  const spreadTopPad = 32;
  const spreadBotPad = 32;
  const spreadH = colH + spreadTopPad + spreadBotPad;
  const heroBottomY = ED_H - spreadH;

  // ==================== PASS 2: FULL-BLEED EMERALD COVER HEADER ====================
  c.fillStyle = PAPER_WARM;
  c.fillRect(0, 0, ED_W, ED_H);

  c.fillStyle = EMERALD;
  c.fillRect(0, 0, ED_W, heroBottomY);

  // A. Masthead ("TABLETOP")
  const mastTop = 24;
  let mastSize = 180;
  let mastF = edFont(DISPLAY_FONT, mastSize, 900, false, 0.02);
  while (mastSize < 248 && edWidth(c, 'TABLETOP', mastF) < 920) {
    mastSize += 2;
    mastF = edFont(DISPLAY_FONT, mastSize, 900, false, 0.02);
  }
  while (mastSize > 118 && edWidth(c, 'TABLETOP', mastF) > 965) {
    mastSize -= 2;
    mastF = edFont(DISPLAY_FONT, mastSize, 900, false, 0.02);
  }
  const mastheadWidth = Math.round(edWidth(c, 'TABLETOP', mastF));
  const mastBox = edMeasureBox(c, 'TABLETOP', mastF);
  edDrawLine(c, 'TABLETOP', ED_W / 2, mastTop, mastF, 'center', WHITE);

  const metaY = mastTop + mastBox.height + 10;
  const pillLabel = `PLAY-DAY DIGEST · ${d.dateFormatted.toUpperCase()}`;
  const pillF = edFont(MONO_FONT, 12, 800, false, 0.08);
  const pillM = edMeasureBox(c, pillLabel, pillF);
  const pillW = Math.min(440, pillM.width + 24);
  const pillH = pillM.height + 12;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 6, CORAL);
  edDrawLine(c, edTruncate(c, pillLabel, pillW - 16, pillF), PAD_X + 12, metaY + 6, pillF, 'left', WHITE);

  const metaParts = [
    `${d.totalGames} PLAYS`,
    d.durationFormatted ? d.durationFormatted.toUpperCase() : undefined,
    d.primaryLocation ? d.primaryLocation.toUpperCase() : undefined,
  ].filter(Boolean);
  const metaText = metaParts.join(' · ');
  const metaMaxW = Math.max(180, CW - pillW - 20);
  const metaF = edFit(c, metaText, metaMaxW, edFont(MONO_FONT, 13, 700, false, 0.06), 10);
  const dispMeta = edTruncate(c, metaText, metaMaxW, metaF);
  const metaB = edMeasureBox(c, dispMeta, metaF);
  edDrawLine(c, dispMeta, ED_W - PAD_X, metaY + Math.round((pillH - metaB.height) / 2), metaF, 'right', WHITE);

  const mastBottom = metaY + pillH;

  // B. Bottom Headline inside Emerald Header (anchored 28px above heroBottomY)
  let hlSize = 48;
  let hlF = edFont(DISPLAY_FONT, hlSize, 800);
  let hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 3 });
  while (hlLines.length > 3 && hlSize > 32) {
    hlSize -= 2;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 3 });
  }
  if (hlLines.length === 3 && hlSize > 38) {
    hlSize = 38;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 3 });
  }
  const hlM = edMeasureLines(c, hlLines, hlF, 1.14);
  const hlTop = heroBottomY - 26 - hlM.height;
  edDrawLines(c, hlLines, PAD_X, hlTop, hlF, 'left', WHITE, 1.14);

  // C. Full-Bleed Edge-to-Edge Visual Band (x = 0..1080, mastBottom + 14 .. hlTop - 20)
  const stripTop = mastBottom + 14;
  const stripBottom = hlTop - 20;
  const stripH = Math.max(120, stripBottom - stripTop);
  let coverAudit: DayDigestLayoutMetrics['coverAudit'];

  if (visual.kind === 'photo' && visual.tablePhoto) {
    const rect: BoxRect = { x: 0, y: stripTop, w: ED_W, h: stripH };
    drawCoverInRect(c, visual.tablePhoto, rect, true);
    drawLinearFill(c, 0, stripTop + Math.round(stripH * 0.45), ED_W, stripH - Math.round(stripH * 0.45), [
      [0, 'rgba(19, 60, 50, 0)'],
      [1, 'rgba(19, 60, 50, 0.88)'],
    ]);
    coverAudit = { imageRect: rect, frameRect: rect };
  } else if (visual.kind === 'gallery') {
    const tiles = visual.loadedCovers.slice(0, 4);
    const gapTile = 4;
    const tileW = Math.floor((ED_W - gapTile * (tiles.length - 1)) / tiles.length);
    tiles.forEach((tile, idx) => {
      const tx = idx * (tileW + gapTile);
      const tw = idx === tiles.length - 1 ? ED_W - tx : tileW;
      const tRect: BoxRect = { x: tx, y: stripTop, w: tw, h: stripH };
      drawCoverInRect(c, tile.image, tRect, true);
      if (idx === 0) coverAudit = { imageRect: tRect, frameRect: tRect };
    });
    drawLinearFill(c, 0, stripTop + Math.round(stripH * 0.52), ED_W, stripH - Math.round(stripH * 0.52), [
      [0, 'rgba(19, 60, 50, 0)'],
      [1, 'rgba(19, 60, 50, 0.88)'],
    ]);
  } else if (visual.kind === 'interlocking' && visual.loadedCovers[0]) {
    const singleImg = visual.loadedCovers[0].image;
    c.fillStyle = EMERALD_DARK;
    c.fillRect(0, stripTop, ED_W, stripH);
    drawBlurredBackdrop(c, singleImg, 0, stripTop, ED_W, stripH, 0.36);
    drawLinearFill(c, 0, stripTop, ED_W, stripH, [
      [0, 'rgba(19, 60, 50, 0.42)'],
      [0.5, 'rgba(19, 60, 50, 0.25)'],
      [1, 'rgba(19, 60, 50, 0.82)'],
    ]);
    const boxRect = fitCoverBox(singleImg, PAD_X, stripTop + 10, CW, Math.max(80, stripH - 20), {
      x: 'center',
      y: 'center',
    });
    const frameRect = drawCoverInRect(c, singleImg, boxRect, false, {
      borderRadius: 12,
      borderColor: WHITE,
      borderWidth: 3,
      padding: 3,
      bgColor: WHITE,
      shadowColor: 'rgba(0,0,0,0.34)',
      shadowBlur: 18,
    });
    coverAudit = { imageRect: boxRect, frameRect };
  } else {
    c.fillStyle = EMERALD_DARK;
    c.fillRect(0, stripTop, ED_W, stripH);
    const titles = d.gameCovers.slice(0, 4).map((g) => g.gameName);
    const chips = titles.length > 0 ? titles : ['PLAY-DAY DIGEST'];
    const gapC = 14;
    const chipW = Math.min(230, Math.floor((CW - gapC * (chips.length - 1)) / chips.length));
    const chipH = Math.min(118, stripH - 24);
    const totW = chipW * chips.length + gapC * (chips.length - 1);
    let cx = Math.round((ED_W - totW) / 2);
    const cy = stripTop + Math.round((stripH - chipH) / 2);
    chips.forEach((name, idx) => {
      fillRoundedRect(c, cx, cy, chipW, chipH, 12, '#0B241E', 'rgba(169, 204, 194, 0.28)', 1.2);
      const tf = edFit(c, name, chipW - 24, edFont(DISPLAY_FONT, 19, 700), 13);
      const tl = edWrap(c, name, chipW - 24, tf, { maxLines: 2 });
      const tm = edMeasureLines(c, tl, tf, 1.18);
      edDrawLine(c, `GAME 0${idx + 1}`, cx + chipW / 2, cy + Math.max(12, Math.round((chipH - tm.height - 20) / 2)), edFont(MONO_FONT, 11, 700), 'center', CORAL);
      edDrawLines(c, tl, cx + chipW / 2, cy + Math.max(12, Math.round((chipH - tm.height - 20) / 2)) + 18, tf, 'center', WHITE, 1.18);
      cx += chipW + gapC;
    });
  }

  // ==================== PASS 3: EQUAL-HEIGHT ASYMMETRIC BOTTOM SPREAD ====================
  const colTop = heroBottomY + spreadTopPad;
  const colBottom = colTop + colH;

  // Left Sidebar (#EDF2F0)
  fillRoundedRect(c, LEFT_X, colTop, LEFT_W, colH, 20, SAGE_BG, SAGE_BORDER, 1.5);
  const leftInnerSlack = Math.max(0, colH - m.leftSidebarH);
  let ly = colTop + m.sbPadY + Math.round(leftInnerSlack * 0.28);
  const leftCx = LEFT_X + Math.round(LEFT_W / 2);

  edDrawLine(c, edTruncate(c, d.mvpBox.label, m.sbInnerW, m.mvpLabF), leftCx, ly, m.mvpLabF, 'center', CORAL);
  ly += m.mvpLabB.height + 12;

  const avCy = ly + Math.round(m.avatarBlockH / 2);
  drawDayMvpAvatarGroup(c, d, cameos, leftCx, avCy, m.avatarR, {
    ringColor: EMERALD,
    ringWidth: 3,
    bgColor: EMERALD,
    textColor: WHITE,
    badgeBg: WHITE,
    badgeText: EMERALD,
  });
  ly += m.avatarBlockH + 12;

  ly += edDrawLines(c, m.mvpValLines, leftCx, ly, m.mvpValF, 'center', INK, 1.16);
  if (m.mvpSubLines.length > 0) {
    ly += 6 + edDrawLines(c, m.mvpSubLines, leftCx, ly + 6, m.mvpSubF, 'center', MUTED, 1.26);
  }

  const extraDiv = Math.round(leftInnerSlack * 0.22);
  const div1Y = ly + m.divGap + extraDiv;
  drawRule(c, LEFT_X + m.sbPadX, div1Y, LEFT_X + LEFT_W - m.sbPadX, div1Y, SAGE_RULE, 1.2);
  ly = div1Y + m.divGap + extraDiv;

  edDrawLine(c, edTruncate(c, d.highlightBox.label, m.sbInnerW, m.highLabF), leftCx, ly, m.highLabF, 'center', EMERALD);
  ly += m.highLabB.height + 8;
  ly += edDrawLines(c, m.highValLines, leftCx, ly, m.highValF, 'center', INK, 1.18);
  if (m.highSubLines.length > 0) {
    edDrawLines(c, m.highSubLines, leftCx, ly + 6, m.highSubF, 'center', MUTED, 1.26);
  }

  const statY = colBottom - m.sbPadY - m.statB.height;
  const div2Y = statY - m.divGap;
  drawRule(c, LEFT_X + m.sbPadX, div2Y, LEFT_X + LEFT_W - m.sbPadX, div2Y, SAGE_RULE, 1.2);
  edDrawLine(c, m.statStr, leftCx, statY, m.statF, 'center', MUTED);

  // Right Column (Commentary + TABLE LINEUP + Closing Note + Soundtrack)
  let ry = colTop;
  ry += edDrawLines(c, m.commLines, RIGHT_X, ry, m.commF, 'left', INK, 1.32);
  ry += Math.min(26, Math.max(14, Math.round((colH - m.rightMinH) * 0.35 + 16)));

  edDrawLine(c, 'TABLE LINEUP', RIGHT_X, ry, m.lineupHeadF, 'left', CORAL);
  ry += m.lineupHeadB.height + 6;
  drawRule(c, RIGHT_X, ry, RIGHT_X + RIGHT_W, ry, LINEUP_RULE, 1.4);
  ry += 4;

  const idxF = edFont(MONO_FONT, 14, 700);
  const gameF = edFont(BODY_FONT, m.rowStep >= 48 ? 17 : 16, 700);
  const metaRowF = edFont(BODY_FONT, m.rowStep >= 48 ? 16 : 15, 600);

  d.lineup.forEach((item, idx) => {
    const rowTop = ry;
    if (idx > 0) {
      drawRule(c, RIGHT_X, rowTop, RIGHT_X + RIGHT_W, rowTop, ROW_DIVIDER, 1);
    }
    const numStr = String(idx + 1).padStart(2, '0');
    const numB = edMeasureBox(c, numStr, idxF);
    edDrawLine(c, numStr, RIGHT_X, rowTop + Math.round((m.rowStep - numB.height) / 2), idxF, 'left', INDEX_GRAY);

    const rightDetail = item.summaryLabel ? `${item.winnerLabel} · ${item.summaryLabel}` : item.winnerLabel;
    const maxRightW = Math.round(RIGHT_W * 0.44);
    const dispRight = edTruncate(c, rightDetail, maxRightW, metaRowF);
    const rightB = edMeasureBox(c, dispRight, metaRowF);
    const rightColor = item.isCoop ? (item.winnerLabel === 'Co-op Won' ? GREEN : CORAL) : MUTED;
    edDrawLine(c, dispRight, RIGHT_X + RIGHT_W, rowTop + Math.round((m.rowStep - rightB.height) / 2), metaRowF, 'right', rightColor);

    const gameX = RIGHT_X + 34;
    const maxGameW = Math.max(120, RIGHT_X + RIGHT_W - rightB.width - 16 - gameX);
    const dispGame = edTruncate(c, item.gameName, maxGameW, gameF);
    const gameB = edMeasureBox(c, dispGame, gameF);
    edDrawLine(c, dispGame, gameX, rowTop + Math.round((m.rowStep - gameB.height) / 2), gameF, 'left', INK);

    ry += m.rowStep;
  });

  if (d.overflowCount > 0) {
    const moreText = `+${d.overflowCount} more ${d.overflowCount === 1 ? 'game' : 'games'} logged`;
    edDrawLine(c, moreText, RIGHT_X + 34, ry + 4, edFont(BODY_FONT, 15, 700, true), 'left', CORAL);
    ry += m.overflowH;
  }

  if (m.noteLines.length > 0) {
    const noteTop = ry + 12;
    fillRoundedRect(c, RIGHT_X, noteTop, 4, m.noteM.height + 4, 2, EMERALD);
    edDrawLines(c, m.noteLines, RIGHT_X + 16, noteTop + 2, m.noteF, 'left', MUTED, 1.3);
  }

  // Bottom strip anchored flush with colBottom
  const bottomStripTop = colBottom - m.bottomStripH;
  drawRule(c, RIGHT_X, bottomStripTop, RIGHT_X + RIGHT_W, bottomStripTop, LINEUP_RULE, 1.2);
  const stripTextY = bottomStripTop + Math.round((m.bottomStripH - 18) / 2);
  const hasMusic = Boolean(d.showMusic && d.musicTitle);
  const stTagF = edFont(MONO_FONT, 12, 800, false, 0.08);
  const leftLabel = hasMusic ? 'SOUNDTRACK' : 'PLAY-DAY DIGEST';
  const leftTagB = edMeasureBox(c, leftLabel, stTagF);
  edDrawLine(c, leftLabel, RIGHT_X, stripTextY, stTagF, 'left', hasMusic ? CORAL : MUTED);

  const rightStr = hasMusic
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : `${d.issueCode}`;
  const rightMaxW = Math.max(160, RIGHT_W - leftTagB.width - 18);
  const rValF = edFit(c, rightStr, rightMaxW, edFont(BODY_FONT, 15, 700), 12);
  edDrawLine(c, edTruncate(c, rightStr, rightMaxW, rValF), RIGHT_X + RIGHT_W, stripTextY - 1, rValF, 'right', INK);

  const sections: LayoutSectionBox[] = [
    { name: 'emeraldHeader', top: 0, bottom: heroBottomY, height: heroBottomY },
    { name: 'bottomSpread', top: heroBottomY, bottom: colBottom, height: colBottom - heroBottomY },
  ];

  return buildDayDigestMetrics(
    'magazine',
    visual.kind,
    sections,
    {
      sidebar: { padTop: m.sbPadY, padBottom: m.sbPadY },
    },
    coverAudit,
    {
      mastheadWidth,
      heroBottomY,
      interlocking: { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom },
    }
  );
}
