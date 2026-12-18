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
  drawAudioWaveform,
  drawCoverInRect,
  drawDayGalleryCovers,
  drawDayMicroBarcode,
  drawDayMvpAvatarGroup,
  drawDayOfflinePlaques,
  drawDayPhotoFrame,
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
  fitCoverBox,
  resolveDayVisualKind,
  solveDayVerticalBudget,
  type BoxRect,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
  type LayoutSectionBox,
} from './dayDigestEditorial';

const NAVY = '#0D243A';
const PANEL = '#102D48';
const PANEL_DEEP = '#0B1F33';
const PANEL_HEADER = '#143959';
const GRID_MINOR = 'rgba(125, 211, 252, 0.055)';
const GRID_MAJOR = 'rgba(125, 211, 252, 0.14)';
const ICE = '#E0F2FE';
const CYAN = '#38BDF8';
const CYAN_SOFT = 'rgba(56, 189, 248, 0.42)';
const CYAN_MUTED = '#7DD3FC';
const CYAN_DIM = 'rgba(56, 189, 248, 0.18)';
const AMBER = '#FBBF24';
const GREEN = '#34D399';
const RED = '#F87171';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function drawLBrackets(c: Ink, x: number, y: number, w: number, h: number, arm: number, color: string, lw = 2.6): void {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = lw;
  const corners: Array<[number, number, number, number]> = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    c.beginPath();
    c.moveTo(cx, cy + sy * arm);
    c.lineTo(cx, cy);
    c.lineTo(cx + sx * arm, cy);
    c.stroke();
  }
  c.restore();
}

function drawCrosshair(c: Ink, cx: number, cy: number, r: number, color: string): void {
  drawRule(c, cx - r, cy, cx + r, cy, color, 1.2);
  drawRule(c, cx, cy - r, cx, cy + r, color, 1.2);
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, r * 0.55, r * 0.55, 0, 0, Math.PI * 2);
  c.strokeStyle = color;
  c.lineWidth = 1.1;
  c.stroke();
  c.restore();
}

function drawBlueprintGridAndFrame(c: Ink): void {
  c.fillStyle = NAVY;
  c.fillRect(0, 0, ED_W, ED_H);

  const fx = 28;
  const fy = 28;
  const fw = ED_W - 56;
  const fh = ED_H - 56;

  for (let x = fx + 18; x < fx + fw; x += 18) {
    const isMajor = (x - fx) % 90 === 0;
    drawRule(c, x, fy, x, fy + fh, isMajor ? GRID_MAJOR : GRID_MINOR, 1);
  }
  for (let y = fy + 18; y < fy + fh; y += 18) {
    const isMajor = (y - fy) % 90 === 0;
    drawRule(c, fx, y, fx + fw, y, isMajor ? GRID_MAJOR : GRID_MINOR, 1);
  }

  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.6;
  c.strokeRect(fx, fy, fw, fh);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 0.7;
  c.strokeRect(fx + 6, fy + 6, fw - 12, fh - 12);
  c.restore();

  drawCrosshair(c, fx, fy, 11, CYAN);
  drawCrosshair(c, fx + fw, fy, 11, CYAN);
  drawCrosshair(c, fx, fy + fh, 11, CYAN);
  drawCrosshair(c, fx + fw, fy + fh, 11, CYAN);

  const coordF = edFont(MONO_FONT, 10, 700, false, 0.12);
  ['A', 'B', 'C', 'D'].forEach((label, idx) => {
    const cx = fx + Math.round((fw / 4) * (idx + 0.5));
    edDrawLine(c, label, cx, 10, coordF, 'center', CYAN_SOFT);
    edDrawLine(c, label, cx, fy + fh + 6, coordF, 'center', CYAN_SOFT);
  });
  ['01', '02', '03', '04', '05'].forEach((label, idx) => {
    const cy = fy + Math.round((fh / 5) * (idx + 0.5)) - 6;
    edDrawLine(c, label, 14, cy, coordF, 'center', CYAN_SOFT);
    edDrawLine(c, label, fx + fw + 14, cy, coordF, 'center', CYAN_SOFT);
  });
}

function drawBlueprintPanel(
  c: Ink,
  rect: BoxRect,
  title: string,
  accentColor = CYAN,
  headerH = 26
): number {
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(rect.x, rect.y, rect.w, rect.h);
  c.fillStyle = PANEL_HEADER;
  c.fillRect(rect.x, rect.y, rect.w, headerH);
  c.strokeStyle = accentColor;
  c.lineWidth = 1.4;
  c.strokeRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();

  drawRule(c, rect.x, rect.y + headerH, rect.x + rect.w, rect.y + headerH, accentColor, 1);
  const hF = edFont(MONO_FONT, 11, 700, false, 0.1);
  const hB = edMeasureBox(c, title, hF);
  edDrawLine(
    c,
    edTruncate(c, title, rect.w - 24, hF),
    rect.x + 12,
    rect.y + Math.round((headerH - hB.height) / 2),
    hF,
    'left',
    accentColor
  );
  return rect.y + headerH;
}

function drawBlueprintMvpCard(
  c: Ink,
  d: DayDigestData,
  cameos: ReturnType<typeof buildMvpCameos>,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  const bodyTop = drawBlueprintPanel(c, rect, `MVP // ${d.mvpBox.label}`, AMBER, 26);
  const bodyH = rect.y + rect.h - bodyTop;
  const padX = 18;
  const maxR = compact ? 29 : cameos.length === 2 ? 42 : 50;
  const avatarR = Math.min(maxR, Math.max(26, Math.floor((bodyH - 28) / 2)));
  const avatarSpan = cameos.length === 2 ? Math.round(avatarR * 2.55) : avatarR * 2;
  const textX = rect.x + padX + avatarSpan + 16;
  const textW = Math.max(110, rect.x + rect.w - padX - textX);

  let valF = edFont(DISPLAY_FONT, compact ? 23 : 27, 800);
  let valLines = edWrap(c, d.mvpBox.value, textW, valF, { maxLines: 2 });
  while (valLines.length > 1 && valF.size > 18 && edWidth(c, d.mvpBox.value, valF) > textW * 1.45) {
    valF = { ...valF, size: valF.size - 2 };
    valLines = edWrap(c, d.mvpBox.value, textW, valF, { maxLines: 2 });
  }
  const valM = edMeasureLines(c, valLines, valF, 1.15);

  const subF = edFont(MONO_FONT, 14, 600);
  const subLines = d.mvpBox.subtext ? edWrap(c, d.mvpBox.subtext, textW, subF, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subF, 1.25);

  const textTotalH = valM.height + (subLines.length > 0 ? 8 + subM.height : 0);
  const actualAvatarD = cameos.length === 2 ? Math.round(avatarR * 1.68) : avatarR * 2;
  const contentH = Math.max(d.mvpHonourees.length > 0 ? actualAvatarD : avatarR * 2, textTotalH);
  const padV = Math.max(10, Math.round((bodyH - contentH) / 2));

  const avatarCx = rect.x + padX + Math.round(avatarSpan / 2);
  const avatarCy = bodyTop + Math.round(bodyH / 2);

  // Blueprint reticle ticks around MVP ring
  drawRule(c, avatarCx - avatarR - 7, avatarCy, avatarCx - avatarR - 2, avatarCy, AMBER, 1.4);
  drawRule(c, avatarCx + avatarR + 2, avatarCy, avatarCx + avatarR + 7, avatarCy, AMBER, 1.4);
  drawRule(c, avatarCx, avatarCy - avatarR - 7, avatarCx, avatarCy - avatarR - 2, AMBER, 1.4);
  drawRule(c, avatarCx, avatarCy + avatarR + 2, avatarCx, avatarCy + avatarR + 7, AMBER, 1.4);

  drawDayMvpAvatarGroup(c, d, cameos, avatarCx, avatarCy, avatarR, {
    ringColor: AMBER,
    ringWidth: 2.8,
    bgColor: PANEL_DEEP,
    textColor: ICE,
    badgeBg: PANEL_DEEP,
    badgeText: AMBER,
  });

  const textTop = bodyTop + Math.round((bodyH - textTotalH) / 2);
  let curY = textTop;
  curY += edDrawLines(c, valLines, textX, curY, valF, 'left', ICE, 1.15);
  if (subLines.length > 0) {
    edDrawLines(c, subLines, textX, curY + 8, subF, 'left', CYAN_MUTED, 1.25);
  }

  return { padTop: padV, padBottom: Math.max(10, bodyH - padV - contentH) };
}

function drawBlueprintHighlightCard(
  c: Ink,
  d: DayDigestData,
  rect: BoxRect,
  compact: boolean
): { padTop: number; padBottom: number } {
  const bodyTop = drawBlueprintPanel(c, rect, `METRIC // ${d.highlightBox.label}`, CYAN, 26);
  const bodyH = rect.y + rect.h - bodyTop;
  const padX = 18;
  const textW = rect.w - padX * 2;

  let valF = edFont(DISPLAY_FONT, compact ? 23 : 27, 800);
  let valLines = edWrap(c, d.highlightBox.value, textW, valF, { maxLines: 2 });
  while (valLines.length > 1 && valF.size > 19 && edWidth(c, d.highlightBox.value, valF) > textW * 1.45) {
    valF = { ...valF, size: valF.size - 2 };
    valLines = edWrap(c, d.highlightBox.value, textW, valF, { maxLines: 2 });
  }
  const valM = edMeasureLines(c, valLines, valF, 1.15);

  const subF = edFont(MONO_FONT, 15, 600);
  const subLines = d.highlightBox.subtext ? edWrap(c, d.highlightBox.subtext, textW, subF, { maxLines: 2 }) : [];
  const subM = edMeasureLines(c, subLines, subF, 1.25);

  const contentH = valM.height + (subLines.length > 0 ? 8 + subM.height : 0);
  const padV = Math.max(10, Math.round((bodyH - contentH) / 2));

  let curY = bodyTop + padV;
  curY += edDrawLines(c, valLines, rect.x + padX, curY, valF, 'left', ICE, 1.15);
  if (subLines.length > 0) {
    edDrawLines(c, subLines, rect.x + padX, curY + 8, subF, 'left', CYAN_MUTED, 1.25);
  }

  return { padTop: padV, padBottom: Math.max(10, bodyH - padV - contentH) };
}

/** Style 4: Blueprint — Navy Technical Schematic Grid with Corner L-Brackets, Telemetry Table & Title Block. */
export function drawDayDigestBlueprint(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  drawBlueprintGridAndFrame(c);

  const visual = resolveDayVisualKind(d, assets);
  const cameos = buildMvpCameos(d, assets);
  const isInterlocking = visual.kind === 'interlocking';

  // ==================== A. TOP SPEC BANNER ====================
  const bannerTop = 42;
  const vitalsW = 304;
  const colGap = 24;
  const specW = CW - vitalsW - colGap; // 640

  const tagF = edFont(MONO_FONT, 12, 700, false, 0.1);
  const tagText = `DAY SPEC // ${d.issueCode}`;
  const tagM = edMeasureBox(c, tagText, tagF);

  const isDense = d.lineup.length >= 4 || d.overflowCount > 0 || Boolean(d.customClosingNote);
  let hlSize = isDense ? 30 : 34;
  let hlFont = edFont(DISPLAY_FONT, hlSize, 800);
  let hlLines = edWrap(c, d.headline, specW, hlFont, { maxLines: 2 });
  while (hlLines.length > 2 && hlSize > 24) {
    hlSize -= 2;
    hlFont = edFont(DISPLAY_FONT, hlSize, 800);
    hlLines = edWrap(c, d.headline, specW, hlFont, { maxLines: 2 });
  }
  const hlM = edMeasureLines(c, hlLines, hlFont, 1.15);

  const commFont = edFont(BODY_FONT, isDense ? 16 : 18, 500);
  const commLines = edWrap(c, d.commentary, specW, commFont, { maxLines: 3 });
  const commM = edMeasureLines(c, commLines, commFont, 1.32);

  const leftTextH = tagM.height + 8 + hlM.height + 8 + commM.height;
  const vitalsMinH = 176;
  const bannerH = Math.max(vitalsMinH, leftTextH);

  let lyBanner = bannerTop + Math.round((bannerH - leftTextH) / 2);
  edDrawLine(c, tagText, PAD_X, lyBanner, tagF, 'left', CYAN);
  lyBanner += tagM.height + 8;
  lyBanner += edDrawLines(c, hlLines, PAD_X, lyBanner, hlFont, 'left', ICE, 1.15);
  edDrawLines(c, commLines, PAD_X, lyBanner + 8, commFont, 'left', CYAN_MUTED, 1.32);

  const vitalsRect: BoxRect = { x: PAD_X + specW + colGap, y: bannerTop, w: vitalsW, h: bannerH };
  const vitalsBodyTop = drawBlueprintPanel(c, vitalsRect, 'DAY VITALS', CYAN, 26);
  const vitalsRows = [
    { k: 'PLAYS', v: `${d.totalGames}` },
    { k: 'BOXES', v: `${d.uniqueGamesCount} TITLES` },
    { k: 'TIME', v: d.durationFormatted ? d.durationFormatted.toUpperCase() : 'UNTRACKED' },
    { k: 'PLAYERS', v: `${d.uniquePlayersCount} AT TABLE` },
  ];
  const vBodyH = vitalsRect.y + vitalsRect.h - vitalsBodyTop;
  const vRowStep = vBodyH / vitalsRows.length;
  const vKeyF = edFont(MONO_FONT, 12, 600);
  const vValF = edFont(MONO_FONT, 13, 700);
  vitalsRows.forEach((row, idx) => {
    const ry = vitalsBodyTop + idx * vRowStep;
    if (idx > 0) drawRule(c, vitalsRect.x + 10, ry, vitalsRect.x + vitalsRect.w - 10, ry, CYAN_DIM, 1);
    const kb = edMeasureBox(c, row.k, vKeyF);
    edDrawLine(c, row.k, vitalsRect.x + 14, ry + Math.round((vRowStep - kb.height) / 2), vKeyF, 'left', CYAN_MUTED);
    edDrawLine(c, edTruncate(c, row.v, 175, vValF), vitalsRect.x + vitalsRect.w - 14, ry + Math.round((vRowStep - kb.height) / 2), vValF, 'right', ICE);
  });

  const bannerBottom = bannerTop + bannerH;

  // ==================== B. PASS-1 MEASURE LOWER TELEMETRY & BOTTOM BLOCK ====================
  const showSpecMetrics = d.lineup.length <= 3;
  const specMetricsH = showSpecMetrics ? 86 : 0;

  const rowCount = d.lineup.length;
  const baseRowStep = rowCount <= 2 ? 68 : rowCount === 3 ? 56 : rowCount === 4 ? 42 : 39;
  const tblBannerH = 26;
  const tblColHeadH = 24;
  const overflowH = d.overflowCount > 0 ? 28 : 0;

  const hasMusic = Boolean(d.showMusic && d.musicTitle);
  const hasNote = Boolean(d.customClosingNote);
  const noteText = d.customClosingNote ? `“${d.customClosingNote}”` : `${d.archetype.toUpperCase()} SESSION · ${d.highlightText}`;
  const noteFont = edFont(BODY_FONT, hasNote ? 16 : showSpecMetrics ? 17 : 15, hasNote ? 600 : 500, hasNote);
  const leftBottomW = 556;
  const noteLines = edWrap(c, noteText, leftBottomW - 28, noteFont, { maxLines: 2 });
  const noteM = edMeasureLines(c, noteLines, noteFont, 1.28);

  const noteBoxH = Math.min(106, Math.max(74, 24 + 28 + noteM.height));
  const bottomBlockH = showSpecMetrics ? 188 : 164;
  const audioGap = 12;
  const audioBoxH = bottomBlockH - noteBoxH - audioGap;

  const awardRowH = isInterlocking ? 0 : 120;
  const awardRowGap = isInterlocking ? 0 : 16;

  const numGaps = 3 + (showSpecMetrics ? 1 : 0);
  const fixedNonVisualH =
    awardRowGap +
    awardRowH +
    specMetricsH +
    (tblBannerH + tblColHeadH + rowCount * baseRowStep + overflowH) +
    bottomBlockH;

  const budget = solveDayVerticalBudget({
    topY: bannerBottom,
    targetBottom: ED_H - 34, // 1316 inside 28..1322 outer frame
    fixedNonVisualH,
    numGaps,
    minVisualH: isInterlocking ? 286 : 168,
    maxVisualH: isInterlocking ? 464 : 392,
    minGap: 20,
    maxGap: 32,
  });

  const gap = budget.gap;
  const rowStep = baseRowStep + (rowCount > 0 ? Math.min(20, Math.floor(budget.extraSlack / rowCount)) : 0);
  const lineupTotalH = tblBannerH + tblColHeadH + rowCount * rowStep + overflowH;

  // ==================== C. CENTER TECHNICAL STAGE ====================
  const sections: LayoutSectionBox[] = [{ name: 'banner', top: bannerTop, bottom: bannerBottom, height: bannerH }];
  const stageTop = bannerBottom + gap;
  const visualH = budget.visualH;

  let mvpAudit = { padTop: 14, padBottom: 14 };
  let highAudit = { padTop: 14, padBottom: 14 };
  let coverAudit: DayDigestLayoutMetrics['coverAudit'];
  let interlockingAudit: DayDigestLayoutMetrics['interlocking'];
  let stageBottom = stageTop;

  if (isInterlocking) {
    const coverImg = visual.loadedCovers[0].image;
    const leftW = 416;
    const stageGap = 24;
    const rightW = CW - leftW - stageGap;
    const rightX = PAD_X + leftW + stageGap;

    const colTop = stageTop;
    const colBottom = colTop + visualH;

    // Fit cover tightly inside FIG. 01 L-brackets at exact 8px offset
    const maxCoverW = leftW - 24;
    const maxCoverH = visualH - 36;
    const imgRect = fitCoverBox(coverImg, PAD_X + 12, colTop + 26, maxCoverW, maxCoverH, { x: 'center', y: 'center' });
    drawCoverInRect(c, coverImg, imgRect, false, { borderColor: CYAN_SOFT, borderWidth: 1.5 });

    const frameRect: BoxRect = { x: imgRect.x - 8, y: imgRect.y - 8, w: imgRect.w + 16, h: imgRect.h + 16 };
    drawLBrackets(c, frameRect.x, frameRect.y, frameRect.w, frameRect.h, 16, CYAN, 2.5);
    edDrawLine(c, 'FIG. 01 — COVER SPEC', frameRect.x, Math.max(colTop, frameRect.y - 18), edFont(MONO_FONT, 11, 700, false, 0.1), 'left', CYAN_MUTED);

    const cardGap = 12;
    if (visualH >= 340) {
      const mvpH = Math.min(154, Math.round((visualH - cardGap * 2) * 0.41));
      const highH = Math.min(120, Math.round((visualH - cardGap * 2) * 0.33));
      const rosterH = visualH - cardGap * 2 - mvpH - highH;
      mvpAudit = drawBlueprintMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, mvpH < 152);
      highAudit = drawBlueprintHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, highH < 130);
      const ryRoster = colTop + mvpH + cardGap + highH + cardGap;
      const rBodyTop = drawBlueprintPanel(c, { x: rightX, y: ryRoster, w: rightW, h: rosterH }, `ROSTER // ${d.uniquePlayersCount} PLAYERS`, CYAN, 24);
      const rBodyH = ryRoster + rosterH - rBodyTop;
      const rStr = d.uniquePlayerNames.join(' · ') || 'THE TABLE';
      const rF = edFit(c, rStr, rightW - 28, edFont(MONO_FONT, 14, 600), 11);
      const rB = edMeasureBox(c, rStr, rF);
      edDrawLine(c, edTruncate(c, rStr, rightW - 28, rF), rightX + 14, rBodyTop + Math.round((rBodyH - rB.height) / 2), rF, 'left', ICE);
    } else {
      const mvpH = Math.round((visualH - cardGap) * 0.55);
      const highH = visualH - cardGap - mvpH;
      mvpAudit = drawBlueprintMvpCard(c, d, cameos, { x: rightX, y: colTop, w: rightW, h: mvpH }, visualH < 325);
      highAudit = drawBlueprintHighlightCard(c, d, { x: rightX, y: colTop + mvpH + cardGap, w: rightW, h: highH }, visualH < 325);
    }

    coverAudit = {
      imageRect: imgRect,
      frameRect,
      leftColTop: colTop,
      leftColBottom: colBottom,
      rightColTop: colTop,
      rightColBottom: colBottom,
    };
    interlockingAudit = { leftTop: colTop, leftBottom: colBottom, rightTop: colTop, rightBottom: colBottom };
    stageBottom = colBottom;
  } else {
    const stageBounds: BoxRect = { x: PAD_X + 12, y: stageTop + 24, w: CW - 24, h: Math.max(60, visualH - 32) };
    edDrawLine(
      c,
      visual.kind === 'photo' ? 'FIG. 01 — TABLE PHOTO SPEC' : 'FIG. 01 — BOX COVER GALLERY',
      PAD_X,
      stageTop,
      edFont(MONO_FONT, 11, 700, false, 0.1),
      'left',
      CYAN_MUTED
    );

    if (visual.kind === 'photo' && visual.tablePhoto) {
      const { imageRect } = drawDayPhotoFrame(c, visual.tablePhoto, stageBounds, {
        borderColor: CYAN_SOFT,
        borderWidth: 1.5,
      });
      const frameRect: BoxRect = { x: imageRect.x - 8, y: imageRect.y - 8, w: imageRect.w + 16, h: imageRect.h + 16 };
      drawLBrackets(c, frameRect.x, frameRect.y, frameRect.w, frameRect.h, 16, CYAN, 2.4);
      coverAudit = { imageRect, frameRect };
    } else if (visual.kind === 'gallery') {
      const drawn = drawDayGalleryCovers(c, visual.loadedCovers, stageBounds, {
        borderColor: CYAN_SOFT,
        borderWidth: 1.4,
      });
      for (const item of drawn) {
        drawLBrackets(c, item.imageRect.x - 7, item.imageRect.y - 7, item.imageRect.w + 14, item.imageRect.h + 14, 13, CYAN, 2.2);
      }
      if (drawn[0]) {
        const ir = drawn[0].imageRect;
        coverAudit = { imageRect: ir, frameRect: { x: ir.x - 7, y: ir.y - 7, w: ir.w + 14, h: ir.h + 14 } };
      }
    } else {
      drawDayOfflinePlaques(c, d, stageBounds, {
        cardBg: PANEL,
        borderColor: CYAN_SOFT,
        tagColor: CYAN,
        titleColor: ICE,
        radius: 4,
      });
    }

    const awardTop = stageTop + visualH + awardRowGap;
    const cardGap = 16;
    const cardW = Math.round((CW - cardGap) / 2);
    mvpAudit = drawBlueprintMvpCard(c, d, cameos, { x: PAD_X, y: awardTop, w: cardW, h: awardRowH }, false);
    highAudit = drawBlueprintHighlightCard(c, d, { x: PAD_X + cardW + cardGap, y: awardTop, w: CW - cardW - cardGap, h: awardRowH }, false);
    stageBottom = awardTop + awardRowH;
  }

  sections.push({ name: 'stage', top: stageTop, bottom: stageBottom, height: stageBottom - stageTop });
  let cursorY = stageBottom;

  if (showSpecMetrics) {
    const mTop = cursorY + gap;
    const mCols = [
      { k: 'SPEC // ARCHETYPE', v: d.archetype.toUpperCase() },
      { k: 'TOTAL PLAYS', v: `${d.totalGames} GAMES` },
      { k: 'BOX VARIETY', v: `${d.uniqueGamesCount} TITLES` },
      { k: 'PRIMARY VENUE', v: (d.primaryLocation || 'THE TABLE').toUpperCase() },
    ];
    const cGap = 12;
    const cW = Math.floor((CW - cGap * 3) / 4);
    mCols.forEach((cell, idx) => {
      const cx = PAD_X + idx * (cW + cGap);
      const bTop = drawBlueprintPanel(c, { x: cx, y: mTop, w: cW, h: specMetricsH }, cell.k, CYAN_SOFT, 24);
      const bH = mTop + specMetricsH - bTop;
      const vF = edFit(c, cell.v, cW - 20, edFont(MONO_FONT, 15, 700), 11);
      const vB = edMeasureBox(c, cell.v, vF);
      edDrawLine(c, edTruncate(c, cell.v, cW - 20, vF), cx + 12, bTop + Math.round((bH - vB.height) / 2), vF, 'left', ICE);
    });
    const mBottom = mTop + specMetricsH;
    sections.push({ name: 'metricsStrip', top: mTop, bottom: mBottom, height: specMetricsH });
    cursorY = mBottom;
  }

  // ==================== D. TELEMETRY // TABLE LINEUP ====================
  const tblTop = cursorY + gap;
  const tblBottom = tblTop + lineupTotalH;
  const tblBodyTop = drawBlueprintPanel(c, { x: PAD_X, y: tblTop, w: CW, h: lineupTotalH }, `TELEMETRY // TABLE LINEUP (${d.totalGames} PLAYS)`, CYAN, tblBannerH);

  // Column divider coordinates: NO (0..62) | GAME (62..560) | WINNER (560..810) | RESULT (810..968)
  const col1X = PAD_X + 62;
  const col2X = PAD_X + 560;
  const col3X = PAD_X + 810;

  c.save();
  c.fillStyle = PANEL_DEEP;
  c.fillRect(PAD_X + 1, tblBodyTop, CW - 2, tblColHeadH);
  c.restore();
  drawRule(c, PAD_X, tblBodyTop + tblColHeadH, ED_W - PAD_X, tblBodyTop + tblColHeadH, CYAN_SOFT, 1);

  const chF = edFont(MONO_FONT, 11, 700, false, 0.08);
  const chB = edMeasureBox(c, 'GAME', chF);
  const chY = tblBodyTop + Math.round((tblColHeadH - chB.height) / 2);
  edDrawLine(c, 'NO', PAD_X + 31, chY, chF, 'center', CYAN_MUTED);
  edDrawLine(c, 'GAME', col1X + 12, chY, chF, 'left', CYAN_MUTED);
  edDrawLine(c, 'WINNER', col2X + 12, chY, chF, 'left', CYAN_MUTED);
  edDrawLine(c, 'RESULT', ED_W - PAD_X - 14, chY, chF, 'right', CYAN_MUTED);

  const rowsEndY = tblBodyTop + tblColHeadH + rowCount * rowStep;
  drawRule(c, col1X, tblBodyTop, col1X, rowsEndY, CYAN_DIM, 1);
  drawRule(c, col2X, tblBodyTop, col2X, rowsEndY, CYAN_DIM, 1);
  drawRule(c, col3X, tblBodyTop, col3X, rowsEndY, CYAN_DIM, 1);

  let ry = tblBodyTop + tblColHeadH;
  const rIdxF = edFont(MONO_FONT, 13, 700);
  const rGameF = edFont(BODY_FONT, rowStep >= 48 ? 17 : 15, 700);
  const rWinF = edFont(BODY_FONT, rowStep >= 48 ? 16 : 15, 600);
  const rSumF = edFont(MONO_FONT, 13, 700);

  d.lineup.forEach((item, idx) => {
    if (idx > 0) drawRule(c, PAD_X, ry, ED_W - PAD_X, ry, CYAN_DIM, 1);
    const numStr = String(idx + 1).padStart(2, '0');
    const nb = edMeasureBox(c, numStr, rIdxF);
    edDrawLine(c, numStr, PAD_X + 31, ry + Math.round((rowStep - nb.height) / 2), rIdxF, 'center', AMBER);

    const dispGame = edTruncate(c, item.gameName, col2X - col1X - 24, rGameF);
    const gb = edMeasureBox(c, dispGame, rGameF);
    edDrawLine(c, dispGame, col1X + 12, ry + Math.round((rowStep - gb.height) / 2), rGameF, 'left', ICE);

    const dispWin = edTruncate(c, item.winnerLabel, col3X - col2X - 24, rWinF);
    const wb = edMeasureBox(c, dispWin, rWinF);
    const wColor = item.isCoop ? (item.winnerLabel === 'Co-op Won' ? GREEN : RED) : ICE;
    edDrawLine(c, dispWin, col2X + 12, ry + Math.round((rowStep - wb.height) / 2), rWinF, 'left', wColor);

    const dispSum = edTruncate(c, item.summaryLabel, ED_W - PAD_X - col3X - 24, rSumF);
    const sb = edMeasureBox(c, dispSum, rSumF);
    edDrawLine(c, dispSum, ED_W - PAD_X - 14, ry + Math.round((rowStep - sb.height) / 2), rSumF, 'right', CYAN_MUTED);

    ry += rowStep;
  });

  if (d.overflowCount > 0) {
    drawRule(c, PAD_X, ry, ED_W - PAD_X, ry, CYAN_SOFT, 1);
    const moreText = `+${d.overflowCount} MORE ${d.overflowCount === 1 ? 'GAME' : 'GAMES'} LOGGED`;
    edDrawLine(c, moreText, PAD_X + 14, ry + 6, edFont(MONO_FONT, 12, 700, false, 0.08), 'left', AMBER);
  }

  sections.push({ name: 'telemetry', top: tblTop, bottom: tblBottom, height: lineupTotalH });

  // ==================== E. BOTTOM EQUAL-HEIGHT 2-COL (NOTES/AUDIO | TITLE BLOCK) ====================
  const botTop = tblBottom + gap;
  const botBottom = botTop + bottomBlockH;
  const botGap = 20;
  const rightBottomW = CW - leftBottomW - botGap;
  const rightBottomX = PAD_X + leftBottomW + botGap;

  // Left top: CLOSING NOTE or DAY SUMMARY // ARCHIVE
  const noteRect: BoxRect = { x: PAD_X, y: botTop, w: leftBottomW, h: noteBoxH };
  const nBodyTop = drawBlueprintPanel(c, noteRect, hasNote ? 'CLOSING NOTE' : 'DAY SUMMARY // ARCHIVE', CYAN, 24);
  const nBodyH = noteRect.y + noteRect.h - nBodyTop;
  const nPadV = Math.max(8, Math.round((nBodyH - noteM.height) / 2));
  edDrawLines(c, noteLines, noteRect.x + 14, nBodyTop + nPadV, noteFont, 'left', ICE, 1.28);

  if (hasMusic) {
    const audioRect: BoxRect = { x: PAD_X, y: botTop + noteBoxH + audioGap, w: leftBottomW, h: audioBoxH };
    const aBodyTop = drawBlueprintPanel(c, audioRect, 'AUDIO LOG', CYAN, 22);
    const aBodyH = audioRect.y + audioRect.h - aBodyTop;
    const waveW = 132;
    const trackMaxW = leftBottomW - waveW - 34;
    const trackStr = d.musicQuote
      ? `“${d.musicQuote}” — ${d.musicArtist}`
      : `“${d.musicTitle}” — ${d.musicArtist}`;
    const trF = edFit(c, trackStr, trackMaxW, edFont(BODY_FONT, 15, 600), 12);
    const dispTr = edTruncate(c, trackStr, trackMaxW, trF);
    const trB = edMeasureBox(c, dispTr, trF);
    edDrawLine(c, dispTr, audioRect.x + 14, aBodyTop + Math.round((aBodyH - trB.height) / 2), trF, 'left', ICE);
    drawAudioWaveform(
      c,
      audioRect.x + leftBottomW - waveW - 12,
      aBodyTop + 6,
      waveW,
      aBodyH - 12,
      CYAN,
      CYAN_DIM,
      d.musicKey || d.issueCode
    );
  } else {
    const rosterRect: BoxRect = { x: PAD_X, y: botTop + noteBoxH + audioGap, w: leftBottomW, h: audioBoxH };
    const rBodyTop = drawBlueprintPanel(c, rosterRect, `ROSTER // ${d.archetype.toUpperCase()}`, CYAN, 22);
    const rBodyH = rosterRect.y + rosterRect.h - rBodyTop;
    const rosterStr = d.uniquePlayerNames.join(' · ') || 'The Table';
    const rf = edFit(c, rosterStr, leftBottomW - 28, edFont(MONO_FONT, 13, 600), 11);
    const dispR = edTruncate(c, rosterStr, leftBottomW - 28, rf);
    const rb = edMeasureBox(c, dispR, rf);
    edDrawLine(c, dispR, rosterRect.x + 14, rBodyTop + Math.round((rBodyH - rb.height) / 2), rf, 'left', ICE);
  }

  // Right: Architectural Title Block matching exact top & bottom
  const tbRect: BoxRect = { x: rightBottomX, y: botTop, w: rightBottomW, h: bottomBlockH };
  c.save();
  c.fillStyle = PANEL_DEEP;
  c.fillRect(tbRect.x, tbRect.y, tbRect.w, tbRect.h);
  c.strokeStyle = CYAN;
  c.lineWidth = 1.6;
  c.strokeRect(tbRect.x, tbRect.y, tbRect.w, tbRect.h);
  c.restore();

  const row1H = Math.round(bottomBlockH * 0.25);
  const row2H = Math.round(bottomBlockH * 0.24);
  const row3H = Math.round(bottomBlockH * 0.24);
  const row4H = bottomBlockH - row1H - row2H - row3H;

  const r2Y = tbRect.y + row1H;
  const r3Y = r2Y + row2H;
  const r4Y = r3Y + row3H;
  const midX = tbRect.x + Math.round(tbRect.w * 0.54);

  c.save();
  c.fillStyle = PANEL_HEADER;
  c.fillRect(tbRect.x + 1, tbRect.y + 1, tbRect.w - 2, row1H - 1);
  c.restore();
  drawRule(c, tbRect.x, r2Y, tbRect.x + tbRect.w, r2Y, CYAN, 1.1);
  drawRule(c, tbRect.x, r3Y, tbRect.x + tbRect.w, r3Y, CYAN_SOFT, 1);
  drawRule(c, tbRect.x, r4Y, tbRect.x + tbRect.w, r4Y, CYAN_SOFT, 1);
  drawRule(c, midX, r2Y, midX, r4Y, CYAN_SOFT, 1);

  const tbHeadF = edFont(MONO_FONT, 13, 700, false, 0.08);
  const tbHeadB = edMeasureBox(c, 'BOARDGAME VAULT', tbHeadF);
  edDrawLine(
    c,
    'BOARDGAME VAULT // CHRONICLE',
    tbRect.x + tbRect.w / 2,
    tbRect.y + Math.round((row1H - tbHeadB.height) / 2),
    tbHeadF,
    'center',
    ICE
  );

  const cellLabF = edFont(MONO_FONT, 10, 700, false, 0.08);
  const cellValF = edFont(MONO_FONT, 12, 700);
  const drawCell = (cx: number, cy: number, cw: number, ch: number, k: string, v: string) => {
    const kb = edMeasureBox(c, k, cellLabF);
    const vf = edFit(c, v, cw - 16, cellValF, 10);
    const vb = edMeasureBox(c, v, vf);
    const tot = kb.height + 3 + vb.height;
    const ty = cy + Math.max(3, Math.round((ch - tot) / 2));
    edDrawLine(c, k, cx + 10, ty, cellLabF, 'left', CYAN_MUTED);
    edDrawLine(c, edTruncate(c, v, cw - 18, vf), cx + 10, ty + kb.height + 3, vf, 'left', ICE);
  };

  drawCell(tbRect.x, r2Y, midX - tbRect.x, row2H, 'LOCATION', (d.primaryLocation || 'THE TABLE').toUpperCase());
  drawCell(midX, r2Y, tbRect.x + tbRect.w - midX, row2H, 'DATE', d.dateFormatted.toUpperCase());
  drawCell(tbRect.x, r3Y, midX - tbRect.x, row3H, 'ISSUE', d.issueNumber);
  drawCell(midX, r3Y, tbRect.x + tbRect.w - midX, row3H, 'CODE', d.issueCode);

  const barH = Math.max(14, Math.min(22, row4H - 12));
  const barY = r4Y + Math.round((row4H - barH) / 2);
  drawDayMicroBarcode(c, d.issueCode, tbRect.x + tbRect.w - 12, barY, barH, CYAN, 0.9);
  const verF = edFont(MONO_FONT, 11, 700, false, 0.08);
  const verB = edMeasureBox(c, 'VERIFIED LOG', verF);
  edDrawLine(c, 'VERIFIED LOG', tbRect.x + 12, r4Y + Math.round((row4H - verB.height) / 2), verF, 'left', AMBER);

  sections.push({ name: 'footer', top: botTop, bottom: botBottom, height: bottomBlockH });

  return buildDayDigestMetrics(
    'blueprint',
    visual.kind,
    sections,
    {
      mvpCard: mvpAudit,
      highlightCard: highAudit,
      noteBox: { padTop: nPadV, padBottom: Math.max(8, nBodyH - nPadV - noteM.height) },
    },
    coverAudit,
    { interlocking: interlockingAudit }
  );
}
