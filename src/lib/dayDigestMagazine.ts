import type { DayDigestData } from './dayDigestCard';
import type { Ink } from './shareCardPrint';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MAGAZINE_DIGEST_HEADER_H,
  buildDayDigestMetrics,
  buildMvpCameos,
  drawDayMvpAvatarGroup,
  drawFullBleedCover,
  drawLinearFill,
  drawMagazineMasthead,
  drawRule,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edTruncate,
  edWrap,
  fillRoundedRect,
  resolveDayVisualKind,
  resolveMagazineFocalY,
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
const ROW_DIVIDER = '#E5EBE8';
const INK = '#141917';
const MUTED = '#525B57';
const SNAP_MUTED = '#64706B';
const SNAP_BORDER = '#DCE5E1';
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

  // ==================== PASS 1: MEASURE HEADLINE & BOTTOM SPREAD ====================
  let hlSize = 52;
  let hlF = edFont(DISPLAY_FONT, hlSize, 800);
  let hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 2 });
  while (hlLines.length > 2 && hlSize > 36) {
    hlSize -= 2;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 2 });
  }
  if (hlLines.length > 2) {
    hlSize = 36;
    hlF = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 3 });
    while (hlLines.length > 3 && hlSize > 32) {
      hlSize -= 2;
      hlF = edFont(DISPLAY_FONT, hlSize, 800);
      hlLines = edWrap(c, d.headline, CW, hlF, { maxLines: 3 });
    }
  }
  const hlM = edMeasureLines(c, hlLines, hlF, 1.12);

  const buildSpreadMeasures = (compact: boolean) => {
    // 1. Left Sidebar (#EDF2F0, w = 328)
    const sbPadX = 22;
    const sbPadY = compact ? 22 : 28;
    const sbInnerW = LEFT_W - sbPadX * 2; // 284

    const mvpLabF = edFont(BODY_FONT, 13.5, 800, false, 0.09);
    const mvpLabB = edMeasureBox(c, d.mvpBox.label, mvpLabF);

    const avatarR = compact
      ? cameos.length === 1 ? 54 : cameos.length === 2 ? 46 : 40
      : cameos.length === 1 ? 64 : cameos.length === 2 ? 52 : 46;
    const avatarBlockH = cameos.length === 2 ? Math.round(avatarR * 0.68) * 2 : avatarR * 2;

    const mvpValF = edFit(c, d.mvpBox.value, sbInnerW, edFont(DISPLAY_FONT, compact ? 27 : 31, 800), 19);
    const mvpValLines = edWrap(c, d.mvpBox.value, sbInnerW, mvpValF, { maxLines: 2 });
    const mvpValM = edMeasureLines(c, mvpValLines, mvpValF, 1.16);

    const mvpSubF = edFont(BODY_FONT, compact ? 16 : 17.5, 500);
    const mvpSubLines = d.mvpBox.subtext ? edWrap(c, d.mvpBox.subtext, sbInnerW, mvpSubF, { maxLines: 2 }) : [];
    const mvpSubM = edMeasureLines(c, mvpSubLines, mvpSubF, 1.26);

    const divGap = compact ? 14 : 18;
    const highLabF = edFont(BODY_FONT, 13.5, 800, false, 0.09);
    const highLabB = edMeasureBox(c, d.highlightBox.label, highLabF);

    const highValF = edFit(c, d.highlightBox.value, sbInnerW, edFont(DISPLAY_FONT, compact ? 22 : 24.5, 800), 16);
    const highValLines = edWrap(c, d.highlightBox.value, sbInnerW, highValF, { maxLines: 2 });
    const highValM = edMeasureLines(c, highValLines, highValF, 1.18);

    const highSubF = edFont(BODY_FONT, compact ? 15.5 : 17, 500);
    const highSubLines = d.highlightBox.subtext ? edWrap(c, d.highlightBox.subtext, sbInnerW, highSubF, { maxLines: 2 }) : [];
    const highSubM = edMeasureLines(c, highSubLines, highSubF, 1.26);

    const snapCellW = 136;
    const snapCellGap = 12;
    const snapCellH = compact ? 48 : 54;
    const snapRowGap = 10;
    const snapGridH = snapCellH * 2 + snapRowGap;

    const mvpSecH = mvpLabB.height + 12 + avatarBlockH + 12 + mvpValM.height + (mvpSubLines.length > 0 ? 6 + mvpSubM.height : 0);
    const highSecH = highLabB.height + 8 + highValM.height + (highSubLines.length > 0 ? 6 + highSubM.height : 0);

    const leftSidebarH =
      sbPadY * 2 +
      mvpSecH +
      divGap * 2 +
      highSecH +
      divGap * 2 +
      snapGridH;

    // 2. Right Column (w = 616) — show up to 8 plays (7 with closing note)
    const sourceLineup = d.fullLineup ?? d.lineup;
    const hasClosingNote = Boolean(d.customClosingNote && d.customClosingNote.trim().length > 0);
    const maxVisibleRows = hasClosingNote ? 7 : 8;
    const visibleLineup = sourceLineup.slice(0, maxVisibleRows);
    const displayedOverflow = Math.max(0, sourceLineup.length - visibleLineup.length);

    const commSize = compact ? 24 : d.commentary.length > 105 ? 28 : 30;
    const commF = edFont(DISPLAY_FONT, commSize, 700);
    const commLines = edWrap(c, d.commentary, RIGHT_W, commF, { maxLines: compact ? 3 : 4 });
    const commM = edMeasureLines(c, commLines, commF, 1.3);

    const lineupHeadF = edFont(BODY_FONT, 14.5, 800, false, 0.09);
    const lineupHeadB = edMeasureBox(c, 'TABLE LINEUP', lineupHeadF);
    const count = visibleLineup.length;
    const rowStep = compact
      ? count >= 7 ? 36 : count >= 5 ? 42 : 46
      : count >= 7 ? 39 : count >= 5 ? 46 : 52;
    const overflowH = displayedOverflow > 0 ? 28 : 0;

    const noteF = edFont(BODY_FONT, compact ? 16 : 17.5, 500, true);
    const noteLines = d.customClosingNote
      ? edWrap(c, `“${d.customClosingNote}”`, RIGHT_W - 20, noteF, { maxLines: compact ? 2 : 3 })
      : [];
    const noteM = edMeasureLines(c, noteLines, noteF, 1.3);

    const bottomStripH = 48;
    const baseCommGap = compact ? 14 : 18;
    const rightMinH =
      commM.height +
      baseCommGap +
      lineupHeadB.height +
      10 +
      count * rowStep +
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
      mvpSecH,
      divGap,
      highLabF,
      highLabB,
      highValF,
      highValLines,
      highValM,
      highSubF,
      highSubLines,
      highSubM,
      highSecH,
      snapCellW,
      snapCellGap,
      snapCellH,
      snapRowGap,
      snapGridH,
      leftSidebarH,
      visibleLineup,
      displayedOverflow,
      commF,
      commLines,
      commM,
      baseCommGap,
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

  const spreadTopPad = 30;
  const spreadBotPad = 30;
  const hlGapTop = 10;
  const hlPadBot = 28;

  let m = buildSpreadMeasures(false);
  const rawSpreadH = Math.max(m.leftSidebarH, m.rightMinH) + spreadTopPad + spreadBotPad;
  const idealStripH = ED_H - rawSpreadH - (MAGAZINE_DIGEST_HEADER_H + hlGapTop + hlM.height + hlPadBot);
  const stripH = Math.max(255, Math.min(290, Math.round(idealStripH)));

  const artTopY = MAGAZINE_DIGEST_HEADER_H;
  const stripBottom = artTopY + stripH;
  const hlTop = stripBottom + hlGapTop;
  const heroBottomY = hlTop + hlM.height + hlPadBot;
  const colH = ED_H - heroBottomY - spreadTopPad - spreadBotPad;
  if (Math.max(m.leftSidebarH, m.rightMinH) > colH) {
    m = buildSpreadMeasures(true);
  }

  // ==================== PASS 2: FLUSH HEADER + PANORAMIC VISUAL BANNER ====================
  c.fillStyle = PAPER_WARM;
  c.fillRect(0, 0, ED_W, ED_H);

  c.fillStyle = EMERALD;
  c.fillRect(0, 0, ED_W, heroBottomY);

  // A. Dedicated Flush Emerald Masthead Bar (y = 0 .. 206)
  const pillLabel = `PLAY-DAY DIGEST · ${d.dateFormatted.toUpperCase()}`;
  const metaParts = [
    `${d.totalGames} PLAYS`,
    d.durationFormatted ? d.durationFormatted.toUpperCase() : undefined,
    d.primaryLocation ? d.primaryLocation.toUpperCase() : undefined,
  ].filter(Boolean);
  const metaText = metaParts.join(' · ');
  const mast = drawMagazineMasthead(c, {
    bgColor: EMERALD,
    headerH: MAGAZINE_DIGEST_HEADER_H,
    pillText: pillLabel,
    pillBg: CORAL,
    metaText,
    padX: PAD_X,
    textShadow: false,
  });

  // B. Sharp-Top Panoramic Visual Strip (y = 206 .. stripBottom, 260..300px), Bottom Fade Only
  const stripTop = artTopY;
  let coverAudit: DayDigestLayoutMetrics['coverAudit'];

  const applyBottomFadeOnly = () => {
    c.fillStyle = 'rgba(19, 60, 50, 0.10)';
    c.fillRect(0, stripTop, ED_W, stripH);
    const fadeH = Math.min(115, stripH);
    drawLinearFill(c, 0, stripBottom - fadeH, ED_W, fadeH, [
      [0, 'rgba(19, 60, 50, 0)'],
      [0.55, 'rgba(19, 60, 50, 0.72)'],
      [1, EMERALD],
    ]);
  };

  if (visual.kind === 'photo' && visual.tablePhoto) {
    const rect: BoxRect = { x: 0, y: stripTop, w: ED_W, h: stripH };
    drawFullBleedCover(c, visual.tablePhoto, rect, 0.5);
    applyBottomFadeOnly();
    coverAudit = { imageRect: rect, frameRect: rect };
  } else if (visual.kind === 'gallery') {
    const tiles = visual.loadedCovers.slice(0, 4);
    const gapTile = 6;
    const tileW = Math.floor((ED_W - gapTile * (tiles.length - 1)) / tiles.length);
    const dividers: number[] = [];
    tiles.forEach((tile, idx) => {
      const tx = idx * (tileW + gapTile);
      const tw = idx === tiles.length - 1 ? ED_W - tx : tileW;
      const tRect: BoxRect = { x: tx, y: stripTop, w: tw, h: stripH };
      drawFullBleedCover(c, tile.image, tRect, resolveMagazineFocalY(tile.image, 'digest', false));
      if (idx === 0) coverAudit = { imageRect: tRect, frameRect: tRect };
      if (idx > 0) dividers.push(tx - gapTile);
    });
    applyBottomFadeOnly();
    c.fillStyle = EMERALD;
    for (const dx of dividers) {
      c.fillRect(dx, stripTop, gapTile, stripH);
    }
  } else if (visual.kind === 'interlocking' && visual.loadedCovers[0]) {
    const singleImg = visual.loadedCovers[0].image;
    const rect: BoxRect = { x: 0, y: stripTop, w: ED_W, h: stripH };
    drawFullBleedCover(c, singleImg, rect, resolveMagazineFocalY(singleImg, 'digest', false));
    applyBottomFadeOnly();
    coverAudit = { imageRect: rect, frameRect: rect };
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
      edDrawLine(c, `GAME 0${idx + 1}`, cx + chipW / 2, cy + Math.max(12, Math.round((chipH - tm.height - 20) / 2)), edFont(BODY_FONT, 12, 700, false, 0.08), 'center', CORAL);
      edDrawLines(c, tl, cx + chipW / 2, cy + Math.max(12, Math.round((chipH - tm.height - 20) / 2)) + 18, tf, 'center', WHITE, 1.18);
      cx += chipW + gapC;
    });
  }

  // C. Prominent Emerald Headline Below Fade
  edDrawLines(c, hlLines, PAD_X, hlTop, hlF, 'left', WHITE, 1.12);

  // ==================== PASS 3: EQUAL-HEIGHT ASYMMETRIC BOTTOM SPREAD ====================
  const colTop = heroBottomY + spreadTopPad;
  const colBottom = colTop + colH;

  // Left Sidebar (#EDF2F0) — 3 balanced sections anchored cleanly top -> middle -> DAY SNAPSHOT bottom
  fillRoundedRect(c, LEFT_X, colTop, LEFT_W, colH, 20, SAGE_BG, SAGE_BORDER, 1.5);
  const leftCx = LEFT_X + Math.round(LEFT_W / 2);
  let ly = colTop + m.sbPadY;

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

  const snapGridTop = colBottom - m.sbPadY - m.snapGridH;
  const div2Y = snapGridTop - m.divGap;
  const extraSpace = Math.max(0, div2Y - (ly + m.divGap * 2 + m.highSecH));
  const div1Y = ly + m.divGap + Math.round(extraSpace * 0.4);
  drawRule(c, LEFT_X + m.sbPadX, div1Y, LEFT_X + LEFT_W - m.sbPadX, div1Y, SAGE_RULE, 1.2);

  let hy2 = Math.round((div1Y + div2Y - m.highSecH) / 2);
  edDrawLine(c, edTruncate(c, d.highlightBox.label, m.sbInnerW, m.highLabF), leftCx, hy2, m.highLabF, 'center', EMERALD);
  hy2 += m.highLabB.height + 8;
  hy2 += edDrawLines(c, m.highValLines, leftCx, hy2, m.highValF, 'center', INK, 1.18);
  if (m.highSubLines.length > 0) {
    edDrawLines(c, m.highSubLines, leftCx, hy2 + 6, m.highSubF, 'center', MUTED, 1.26);
  }

  drawRule(c, LEFT_X + m.sbPadX, div2Y, LEFT_X + LEFT_W - m.sbPadX, div2Y, SAGE_RULE, 1.2);

  const snapshotTiles: Array<{ value: string; label: string }> = [
    { value: String(d.totalGames), label: 'PLAYS' },
    { value: d.durationFormatted || '—', label: 'TIME' },
    { value: String(d.uniqueGamesCount), label: 'TITLES' },
    { value: String(d.uniquePlayersCount), label: 'PLAYERS' },
  ];
  const snapLabelF = edFont(BODY_FONT, 10.5, 700, false, 0.08);
  const snapLabelB = edMeasureBox(c, 'PLAYERS', snapLabelF);
  snapshotTiles.forEach((tile, i) => {
    const colIdx = i % 2;
    const rowIdx = Math.floor(i / 2);
    const tx = LEFT_X + m.sbPadX + colIdx * (m.snapCellW + m.snapCellGap);
    const ty = snapGridTop + rowIdx * (m.snapCellH + m.snapRowGap);
    fillRoundedRect(c, tx, ty, m.snapCellW, m.snapCellH, 10, WHITE, SNAP_BORDER, 1);

    const valF = edFit(c, tile.value, m.snapCellW - 14, edFont(DISPLAY_FONT, 20, 800), 13);
    const dispVal = edTruncate(c, tile.value, m.snapCellW - 14, valF);
    const valB = edMeasureBox(c, dispVal, valF);
    const blockH = valB.height + 2 + snapLabelB.height;
    const innerTop = ty + Math.max(4, Math.round((m.snapCellH - blockH) / 2));
    edDrawLine(c, dispVal, tx + Math.round(m.snapCellW / 2), innerTop, valF, 'center', INK);
    edDrawLine(c, tile.label, tx + Math.round(m.snapCellW / 2), innerTop + valB.height + 2, snapLabelF, 'center', SNAP_MUTED);
  });

  // Right Column (Commentary + TABLE LINEUP up to 8 rows + Closing Note + Soundtrack)
  let ry = colTop;
  ry += edDrawLines(c, m.commLines, RIGHT_X, ry, m.commF, 'left', INK, 1.3);
  const commBottomGap = Math.min(26, Math.max(m.baseCommGap, Math.round((colH - m.rightMinH) * 0.2 + m.baseCommGap)));
  ry += commBottomGap;

  edDrawLine(c, 'TABLE LINEUP', RIGHT_X, ry, m.lineupHeadF, 'left', CORAL);
  ry += m.lineupHeadB.height + 6;
  drawRule(c, RIGHT_X, ry, RIGHT_X + RIGHT_W, ry, LINEUP_RULE, 1.4);
  ry += 4;

  const rowCount = m.visibleLineup.length;
  const slackAfterComm = Math.max(0, colH - m.rightMinH - (commBottomGap - m.baseCommGap));
  const maxStep = rowCount >= 7 ? 44 : rowCount >= 5 ? 52 : 62;
  const extraPerRow = rowCount > 0
    ? Math.min(Math.max(0, maxStep - m.rowStep), Math.floor(slackAfterComm / (rowCount + 1)))
    : 0;
  const effectiveRowStep = m.rowStep + extraPerRow;

  const idxF = edFont(BODY_FONT, rowCount >= 7 ? 15 : 16, 700);
  const gameF = edFont(BODY_FONT, rowCount >= 7 ? 18.5 : 20, 700);
  const metaRowF = edFont(BODY_FONT, rowCount >= 7 ? 16.5 : 17.5, 600);

  m.visibleLineup.forEach((item, idx) => {
    const rowTop = ry;
    if (idx > 0) {
      drawRule(c, RIGHT_X, rowTop, RIGHT_X + RIGHT_W, rowTop, ROW_DIVIDER, 1);
    }
    const numStr = String(idx + 1).padStart(2, '0');
    const numB = edMeasureBox(c, numStr, idxF);
    edDrawLine(c, numStr, RIGHT_X, rowTop + Math.round((effectiveRowStep - numB.height) / 2), idxF, 'left', INDEX_GRAY);

    const rightDetail = item.summaryLabel ? `${item.winnerLabel} · ${item.summaryLabel}` : item.winnerLabel;
    const maxRightW = Math.round(RIGHT_W * 0.44);
    const dispRight = edTruncate(c, rightDetail, maxRightW, metaRowF);
    const rightB = edMeasureBox(c, dispRight, metaRowF);
    const rightColor = item.isCoop ? (item.winnerLabel === 'Co-op Won' ? GREEN : CORAL) : MUTED;
    edDrawLine(c, dispRight, RIGHT_X + RIGHT_W, rowTop + Math.round((effectiveRowStep - rightB.height) / 2), metaRowF, 'right', rightColor);

    const gameX = RIGHT_X + 36;
    const maxGameW = Math.max(120, RIGHT_X + RIGHT_W - rightB.width - 16 - gameX);
    const dispGame = edTruncate(c, item.gameName, maxGameW, gameF);
    const gameB = edMeasureBox(c, dispGame, gameF);
    edDrawLine(c, dispGame, gameX, rowTop + Math.round((effectiveRowStep - gameB.height) / 2), gameF, 'left', INK);

    ry += effectiveRowStep;
  });

  if (m.displayedOverflow > 0) {
    const moreText = `+${m.displayedOverflow} more ${m.displayedOverflow === 1 ? 'game' : 'games'} logged`;
    edDrawLine(c, moreText, RIGHT_X + 36, ry + 4, edFont(BODY_FONT, 16, 700, true), 'left', CORAL);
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
  const stTagF = edFont(BODY_FONT, 13, 800, false, 0.09);
  const leftLabel = hasMusic ? 'SOUNDTRACK' : 'PLAY-DAY DIGEST';
  const leftTagB = edMeasureBox(c, leftLabel, stTagF);
  edDrawLine(c, leftLabel, RIGHT_X, stripTextY, stTagF, 'left', hasMusic ? CORAL : MUTED);

  const rightStr = hasMusic
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : `${d.issueCode}`;
  const rightMaxW = Math.max(160, RIGHT_W - leftTagB.width - 18);
  const rValF = edFit(c, rightStr, rightMaxW, edFont(BODY_FONT, 16, 700), 12);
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
      mastheadWidth: mast.mastheadWidth,
      mastheadFontSize: mast.mastheadFontSize,
      mastheadTrackingRatio: mast.mastheadTrackingRatio,
      heroBottomY,
      interlocking: { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom },
    },
    {
      displayedLineupCount: rowCount,
      displayedOverflowCount: m.displayedOverflow,
    }
  );
}
