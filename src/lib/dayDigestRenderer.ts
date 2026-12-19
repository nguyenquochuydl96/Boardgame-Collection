import { normalizeDayDigestStyle, type DayDigestData } from './dayDigestCard';
import { W, H, type Ink } from './shareCardPrint';
import { loadCanvasImageSafe } from './shareCardRenderer';
import {
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  VINTAGE_COLORS,
  VINTAGE_FOOTER_TOP_Y,
  VINTAGE_SERIF,
  drawFullBleedCover,
  drawRule,
  drawVintageBroadsheetFooter,
  drawVintageBroadsheetMasthead,
  drawVintageDottedLeader,
  drawVintageMvpAvatarGroup,
  drawVintageNewsprintPaper,
  drawVintageOrnamentalRule,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edTruncate,
  edWidth,
  edWrap,
  readyEditorialFonts,
  type BoxRect,
  type EdFont,
} from './shareCardEditorial';
import {
  buildDayDigestMetrics,
  buildMvpCameos,
  resolveDayVisualKind,
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
} from './dayDigestEditorial';
import { drawDayDigestMagazine } from './dayDigestMagazine';

export type { DayDigestRenderAssets };

function drawCoverCell(
  c: Ink,
  img: HTMLImageElement,
  rect: BoxRect,
  focalY: number,
  borderWidth: number
): void {
  drawFullBleedCover(c, img, rect, focalY);
  c.save();
  c.strokeStyle = VINTAGE_COLORS.ink;
  c.lineWidth = borderWidth;
  c.strokeRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();
}

function drawDoubleFramedFullBleed(
  c: Ink,
  img: HTMLImageElement,
  outerRect: BoxRect,
  focalY: number
): BoxRect {
  const inset = 5;
  const imgRect: BoxRect = {
    x: outerRect.x + inset,
    y: outerRect.y + inset,
    w: outerRect.w - inset * 2,
    h: outerRect.h - inset * 2,
  };
  drawFullBleedCover(c, img, imgRect, focalY);
  c.save();
  c.strokeStyle = VINTAGE_COLORS.ink;
  c.lineWidth = 1;
  c.strokeRect(imgRect.x, imgRect.y, imgRect.w, imgRect.h);
  c.lineWidth = 2;
  c.strokeRect(outerRect.x, outerRect.y, outerRect.w, outerRect.h);
  c.restore();
  return imgRect;
}

/**
 * Pure Canvas 2D Authentic Vintage Letterpress Broadsheet renderer for Play-Day Digest (1080x1350).
 * Exported so unit tests can verify exact page-bounds safety and anti-"+1 more" invariants.
 */
export function drawDayDigest(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  // 1. Aged letterpress newsprint background (#EFE6D2 + vignette + deterministic grain)
  drawVintageNewsprintPaper(c, W, H);

  // 2. Single-line Gothic masthead ('The Table Chronicle') + flourishes + folio strip
  const leftFolio = d.primaryLocation
    ? `PLAY-DAY DIGEST · ${d.primaryLocation}`
    : 'PLAY-DAY DIGEST';
  const rightFolio = [
    `${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`,
    d.durationFormatted,
    `${d.uniquePlayersCount} PLAYERS`,
  ]
    .filter(Boolean)
    .join(' · ');
  const masthead = drawVintageBroadsheetMasthead(c, {
    leftText: leftFolio,
    centerText: d.dateFormatted,
    rightText: rightFolio,
  });

  // 3. Centered Headline (y = 212, try 1-line 62->56px else 2 centered lines 54->40px)
  const headlineTopY = masthead.headerBottomY + 26; // 212
  const headlineText = d.headline.trim();
  let headF = edFont(VINTAGE_SERIF, 62, 700, false, 0);
  let headRows: string[] = [];
  let fittedSingle = false;
  for (let s = 62; s >= 56; s -= 1) {
    const candidate = edFont(VINTAGE_SERIF, s, 700, false, 0);
    if (edWidth(c, headlineText, candidate) <= 960) {
      headF = candidate;
      headRows = [headlineText];
      fittedSingle = true;
      break;
    }
  }
  if (!fittedSingle) {
    let headSize = 54;
    headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
    headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    while (headRows.length > 2 && headSize > 40) {
      headSize -= 2;
      headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
      headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    }
    if (headRows.length > 2) {
      headRows = edWrap(c, headlineText, 960, headF, { maxLines: 2 });
    }
  }
  const headH = edDrawLines(c, headRows, W / 2, headlineTopY, headF, 'center', VINTAGE_COLORS.ink, 1.08);
  const headlineBottomY = headlineTopY + headH;

  // 4. Horizontal 3-Column Awards Ribbon (114px tall, 100% EB Garamond)
  const ribbonY = headlineBottomY + 20;
  const ribbonH = 114;
  const ribbonBottom = ribbonY + ribbonH;
  drawRule(c, BROADSHEET_PAD_X, ribbonY, BROADSHEET_RIGHT, ribbonY, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, BROADSHEET_PAD_X, ribbonBottom, BROADSHEET_RIGHT, ribbonBottom, VINTAGE_COLORS.ink, 1.5);
  drawRule(c, 378, ribbonY + 12, 378, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);
  drawRule(c, 732, ribbonY + 12, 732, ribbonBottom - 12, VINTAGE_COLORS.ruleLight, 1.2);

  const ribbonLabelF = edFont(VINTAGE_SERIF, 13.5, 700, false, 0.08);
  const ribbonMidY = ribbonY + Math.round(ribbonH / 2);

  // Cell 1 — MVP OF THE DAY (x = 52, w = 316)
  const mvpCameos = buildMvpCameos(d, assets);
  const vintageMvpEntries = mvpCameos.map((entry) => ({
    color: entry.honouree.color,
    cameo: entry.cameo,
  }));
  const emblemLabel = d.archetype === 'coop' ? 'CO-OP' : d.mvpBox.label.includes('SHARED') ? 'TIE' : '★';
  let mvpTextX = 134;
  if (vintageMvpEntries.length === 1) {
    const r = 39; // 78px diameter
    drawVintageMvpAvatarGroup(c, vintageMvpEntries, BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  } else if (vintageMvpEntries.length === 2) {
    const usedW = drawVintageMvpAvatarGroup(c, vintageMvpEntries, BROADSHEET_PAD_X + 50, ribbonMidY, 39, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.paper,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + usedW + 12;
  } else {
    const r = 34; // 68px diameter
    drawVintageMvpAvatarGroup(c, [], BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.dropCapBg,
      textColor: VINTAGE_COLORS.ink,
      badgeBg: VINTAGE_COLORS.dropCapBg,
      badgeText: d.archetype === 'coop' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.burgundy,
      emblemLabel,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  }
  const mvpTextW = Math.max(92, 368 - mvpTextX);
  const mvpLbl = edTruncate(c, d.mvpBox.label.toUpperCase(), mvpTextW, ribbonLabelF);
  const mvpValF = edFit(c, d.mvpBox.value, mvpTextW, edFont(VINTAGE_SERIF, 26, 700), 18);
  const mvpVal = edTruncate(c, d.mvpBox.value, mvpTextW, mvpValF);
  const mvpSubF = edFont(VINTAGE_SERIF, 16.5, 500, true);
  const mvpSub = d.mvpBox.subtext ? edTruncate(c, d.mvpBox.subtext, mvpTextW, mvpSubF) : '';
  const mvpBlockH =
    edMeasureBox(c, mvpLbl, ribbonLabelF).height +
    4 +
    edMeasureBox(c, mvpVal, mvpValF).height +
    (mvpSub ? 4 + edMeasureBox(c, mvpSub, mvpSubF).height : 0);
  let my = Math.round(ribbonMidY - mvpBlockH / 2);
  my += edDrawLine(c, mvpLbl, mvpTextX, my, ribbonLabelF, 'left', VINTAGE_COLORS.burgundy) + 4;
  my += edDrawLine(c, mvpVal, mvpTextX, my, mvpValF, 'left', VINTAGE_COLORS.ink) + 4;
  if (mvpSub) {
    edDrawLine(c, mvpSub, mvpTextX, my, mvpSubF, 'left', VINTAGE_COLORS.muted);
  }

  // Cell 2 — CLOSEST FINISH / HIGHLIGHT (x = 388, w = 334)
  const hlX = 388;
  const hlW = 334;
  const hlLbl = edTruncate(c, d.highlightBox.label.toUpperCase(), hlW, ribbonLabelF);
  let hlValF = edFont(VINTAGE_SERIF, 24, 700);
  let hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { balanced: true });
  if (hlValRows.length > 2) {
    hlValF = edFont(VINTAGE_SERIF, 19.5, 700);
    hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { maxLines: 2 });
  }
  const hlValM = edMeasureLines(c, hlValRows, hlValF, 1.16);
  const hlSubF = edFont(VINTAGE_SERIF, 16.5, 500, true);
  const hlSub = d.highlightBox.subtext ? edTruncate(c, d.highlightBox.subtext, hlW, hlSubF) : '';
  const hlBlockH =
    edMeasureBox(c, hlLbl, ribbonLabelF).height +
    4 +
    hlValM.height +
    (hlSub ? 4 + edMeasureBox(c, hlSub, hlSubF).height : 0);
  let hy = Math.round(ribbonMidY - hlBlockH / 2);
  hy += edDrawLine(c, hlLbl, hlX, hy, ribbonLabelF, 'left', VINTAGE_COLORS.burgundy) + 4;
  hy += edDrawLines(c, hlValRows, hlX, hy, hlValF, 'left', VINTAGE_COLORS.ink, 1.16) + 4;
  if (hlSub) {
    edDrawLine(c, hlSub, hlX, hy, hlSubF, 'left', VINTAGE_COLORS.muted);
  }

  // Cell 3 — BY THE NUMBERS (x = 742, w = 286, centered label + 3 equal columns)
  const numX = 742;
  const numW = 286;
  const numCx = numX + numW / 2;
  edDrawLine(c, 'BY THE NUMBERS', numCx, ribbonY + 18, ribbonLabelF, 'center', VINTAGE_COLORS.burgundy);
  const stats = [
    { value: String(d.totalGames), label: 'Plays' },
    { value: String(d.uniqueGamesCount), label: 'Titles' },
    { value: d.durationFormatted || '—', label: 'Time' },
  ];
  const statColW = numW / 3;
  const statLabelF = edFont(VINTAGE_SERIF, 14.5, 500, true);
  stats.forEach((st, idx) => {
    const cx = Math.round(numX + (idx + 0.5) * statColW);
    const maxW = Math.floor(statColW - 8);
    const sValF = edFit(c, st.value, maxW, edFont(VINTAGE_SERIF, 27, 700), 17);
    const sDisp = edTruncate(c, st.value, maxW, sValF);
    const vh = edDrawLine(c, sDisp, cx, ribbonY + 46, sValF, 'center', VINTAGE_COLORS.ink);
    edDrawLine(c, st.label, cx, ribbonY + 46 + vh + 3, statLabelF, 'center', VINTAGE_COLORS.muted);
  });

  // 5. Continuous 2-Column Body (Left 52..566 w=514 | Divider 584 | Right 602..1028 w=426) flush to 1222
  const footerTopY = VINTAGE_FOOTER_TOP_Y; // 1244
  const bodyTopY = ribbonBottom + 22;
  const bodyBottomY = 1222;
  const dividerX = 584;
  drawRule(c, dividerX, bodyTopY, dividerX, bodyBottomY, VINTAGE_COLORS.ruleMid, 1.2);

  // Left Column (x = 52, w = 514): Commentary + TABLE LINEUP (+ bottom dotted-leader WINNERS TALLY for <= 5 games)
  const leftX = BROADSHEET_PAD_X;
  const leftW = 514;
  const leftRight = leftX + leftW; // 566
  let ly = bodyTopY;

  const sourceLineup = d.fullLineup && d.fullLineup.length > 0 ? d.fullLineup : d.lineup;
  const total = sourceLineup.length;
  const cleanNote = d.customClosingNote?.trim() ?? '';
  const hasNote = Boolean(cleanNote);
  const baseLimit = hasNote ? 7 : 8;
  const displayCount = total === baseLimit + 1 ? total : Math.min(total, baseLimit);
  const overflow = Math.max(0, total - displayCount);
  const isAiry = displayCount <= 5;

  const commText = (d.commentary || '').trim();
  if (commText) {
    let commF = edFont(VINTAGE_SERIF, 25, 500, true);
    let commRows = edWrap(c, commText, leftW, commF, { balanced: true });
    if (commRows.length > 3) {
      commF = edFont(VINTAGE_SERIF, 21, 500, true);
      commRows = edWrap(c, commText, leftW, commF, { maxLines: 3 });
    }
    const commH = edDrawLines(c, commRows, leftX, ly, commF, 'left', VINTAGE_COLORS.inkSoft, 1.34);
    ly += commH + 20;
  }

  const sectionLabelF = edFont(VINTAGE_SERIF, 14, 700, false, 0.08);
  ly += edDrawLine(c, 'TABLE LINEUP', leftX, ly, sectionLabelF, 'left', VINTAGE_COLORS.burgundy) + 6;
  drawRule(c, leftX, ly, leftRight, ly, VINTAGE_COLORS.ink, 1);
  ly += 4;

  let noteRows: string[] = [];
  const noteF: EdFont = edFont(VINTAGE_SERIF, 16, 500, true);
  let noteReserveH = 0;
  if (hasNote) {
    const quoted = `“${cleanNote}”`;
    noteRows = edWrap(c, quoted, leftW, noteF, { maxLines: 3 });
    const nM = edMeasureLines(c, noteRows, noteF, 1.30);
    noteReserveH = 18 + nM.height;
  }
  const overflowReserveH = overflow >= 2 ? 26 : 0;
  const noteTopY = hasNote ? bodyBottomY - noteReserveH : bodyBottomY;

  // Compute WINNERS TALLY candidate entries ahead of row sizing so gap above tally stays crisp (24–38px)
  const tallyEntries = (() => {
    const winCounts = new Map<string, number>();
    for (const item of sourceLineup) {
      const wLabel = item.winnerLabel?.trim();
      if (!wLabel) continue;
      if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
      winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
    }
    return Array.from(winCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);
  })();

  const availTotalLeftH = Math.max(120, noteTopY - overflowReserveH - ly);
  const tallyCount = Math.max(1, tallyEntries.length);
  const estTallyH = 42 + tallyCount * 38;
  const canPlanTally = isAiry && availTotalLeftH - displayCount * 50 >= 140;

  let rowH: number;
  if (isAiry) {
    if (canPlanTally) {
      const listTargetH = Math.max(displayCount * 50, availTotalLeftH - estTallyH - 34);
      rowH = Math.max(50, Math.min(72, Math.floor(listTargetH / Math.max(1, displayCount))));
    } else {
      rowH = Math.max(52, Math.min(72, Math.floor(availTotalLeftH / Math.max(1, displayCount))));
    }
  } else {
    rowH = Math.max(36, Math.min(58, Math.floor(availTotalLeftH / Math.max(1, displayCount))));
  }

  const idxF = edFont(VINTAGE_SERIF, isAiry ? 16 : 15, 700);
  const titleF = edFont(VINTAGE_SERIF, isAiry ? 20.5 : rowH <= 40 ? 17 : 18, 700);
  const resultF = edFont(VINTAGE_SERIF, isAiry ? 17 : 15.5, 500, true);

  sourceLineup.slice(0, displayCount).forEach((item, idx) => {
    const rowTop = ly + idx * rowH;
    const rowCy = rowTop + rowH / 2;

    const idxStr = String(idx + 1).padStart(2, '0');
    const idxBox = edMeasureBox(c, idxStr, idxF);
    edDrawLine(c, idxStr, leftX, Math.round(rowCy - idxBox.height / 2), idxF, 'left', VINTAGE_COLORS.muted);

    const rawResult = [item.winnerLabel, item.summaryLabel].filter(Boolean).join(' · ');
    const resultDisp = edTruncate(c, rawResult, isAiry ? 216 : 210, resultF);
    const resultW = Math.ceil(edWidth(c, resultDisp, resultF));
    const resBox = edMeasureBox(c, resultDisp, resultF);
    const resColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? VINTAGE_COLORS.coopGreen
        : VINTAGE_COLORS.burgundy
      : VINTAGE_COLORS.muted;
    edDrawLine(c, resultDisp, leftRight, Math.round(rowCy - resBox.height / 2), resultF, 'right', resColor);

    const nameX = leftX + 32;
    const maxNameW = Math.max(100, leftRight - resultW - 14 - nameX);
    const nameDisp = edTruncate(c, item.gameName, maxNameW, titleF);
    const nameBox = edMeasureBox(c, nameDisp, titleF);
    edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nameBox.height / 2), titleF, 'left', VINTAGE_COLORS.ink);

    if (idx < displayCount - 1) {
      drawRule(c, leftX, rowTop + rowH, leftRight, rowTop + rowH, VINTAGE_COLORS.rowRuleSoft, 0.9);
    }
  });

  let afterListY = ly + displayCount * rowH;
  if (overflow >= 2) {
    const overF = edFont(VINTAGE_SERIF, 15.5, 600, true);
    const overText = `+${overflow} more games logged`;
    afterListY += 6;
    edDrawLine(c, overText, leftX, afterListY, overF, 'left', VINTAGE_COLORS.burgundy);
    afterListY += 20;
  }

  // Bottom-anchored WINNERS TALLY with dotted leaders (ZERO progress bars!) when <= 5 games & space >= 140px
  if (isAiry && noteTopY - afterListY >= 140) {
    const remaining = noteTopY - afterListY;
    const rowStep = Math.min(46, Math.max(34, Math.floor((remaining - 74) / tallyCount)));
    const tallyBlockH = 42 + tallyCount * rowStep;
    const tallyTopY = Math.max(afterListY + 24, noteTopY - tallyBlockH);

    drawRule(c, leftX, tallyTopY, leftRight, tallyTopY, VINTAGE_COLORS.ink, 1.2);
    const tLabelF = edFont(VINTAGE_SERIF, 14, 700, false, 0.08);
    edDrawLine(c, 'WINNERS TALLY', leftX, tallyTopY + 12, tLabelF, 'left', VINTAGE_COLORS.burgundy);
    const tTagF = edFont(VINTAGE_SERIF, 13.5, 600, false, 0.05);
    edDrawLine(c, `${d.totalGames} GAMES LOGGED`, leftRight, tallyTopY + 12, tTagF, 'right', VINTAGE_COLORS.muted);
    drawRule(c, leftX, tallyTopY + 34, leftRight, tallyTopY + 34, VINTAGE_COLORS.rowRule, 0.8);

    const tListStart = tallyTopY + 42;
    if (tallyEntries.length === 0) {
      const emptyF = edFont(VINTAGE_SERIF, 17, 500, true);
      edDrawLine(
        c,
        `Co-op Session · ${d.totalGames} Play${d.totalGames === 1 ? '' : 's'}`,
        leftX,
        tListStart + 6,
        emptyF,
        'left',
        VINTAGE_COLORS.muted
      );
    } else {
      const tNameF = edFont(VINTAGE_SERIF, 19, 700);
      const tStatF = edFont(VINTAGE_SERIF, 17, 600);
      tallyEntries.forEach(([winner, wins], idx) => {
        const rowCy = tListStart + idx * rowStep + Math.round(rowStep / 2);
        const pct = Math.round((wins / Math.max(1, sourceLineup.length)) * 100);
        const statStr = `${wins} win${wins === 1 ? '' : 's'} · ${pct}%`;
        const statW = Math.ceil(edWidth(c, statStr, tStatF));
        const maxNameW = Math.max(80, leftW - statW - 18);
        const nameDisp = edTruncate(c, winner, maxNameW, tNameF);
        const nameW = Math.ceil(edWidth(c, nameDisp, tNameF));

        const nBox = edMeasureBox(c, nameDisp, tNameF);
        const sBox = edMeasureBox(c, statStr, tStatF);
        edDrawLine(c, nameDisp, leftX, Math.round(rowCy - nBox.height / 2), tNameF, 'left', VINTAGE_COLORS.ink);
        edDrawLine(
          c,
          statStr,
          leftRight,
          Math.round(rowCy - sBox.height / 2),
          tStatF,
          'right',
          idx === 0 ? VINTAGE_COLORS.burgundy : VINTAGE_COLORS.muted
        );
        drawVintageDottedLeader(
          c,
          leftX + nameW + 10,
          leftRight - statW - 10,
          rowCy + Math.round(nBox.height * 0.16),
          VINTAGE_COLORS.ruleLight
        );
      });
    }
  }

  if (noteRows.length > 0) {
    const nM = edMeasureLines(c, noteRows, noteF, 1.30);
    const noteY = Math.min(bodyBottomY - nM.height, noteTopY + 12);
    if (noteY + nM.height <= bodyBottomY + 1) {
      drawVintageOrnamentalRule(c, leftX, leftX + 120, noteY - 10, false, VINTAGE_COLORS.ruleMid);
      edDrawLines(c, noteRows, leftX, noteY, noteF, 'left', VINTAGE_COLORS.muted, 1.30);
    }
  }

  // Right Column (x = 602, w = 426): Full-bleed ON THE TABLE flush to bodyBottomY = 1222 (0px matte)
  const rightX = 602;
  const rightW = BROADSHEET_RIGHT - rightX; // 426
  edDrawLine(c, 'ON THE TABLE', rightX, bodyTopY, sectionLabelF, 'left', VINTAGE_COLORS.burgundy);
  const galTopY = bodyTopY + 28;
  const galH = Math.max(280, bodyBottomY - galTopY);
  const visRect: BoxRect = { x: rightX, y: galTopY, w: rightW, h: galH };
  let auditImageRect: BoxRect = visRect;

  const visual = resolveDayVisualKind(d, assets);
  const gap = 12;
  const halfW = Math.floor((rightW - gap) / 2); // 207 exact equal width!

  if (visual.kind === 'photo' && visual.tablePhoto) {
    auditImageRect = drawDoubleFramedFullBleed(c, visual.tablePhoto, visRect, 0.5);
  } else if (visual.loadedCovers.length >= 4) {
    const topH = Math.floor((galH - gap) / 2);
    const botH = galH - gap - topH;
    const cells: BoxRect[] = [
      { x: rightX, y: galTopY, w: halfW, h: topH },
      { x: rightX + halfW + gap, y: galTopY, w: rightW - halfW - gap, h: topH },
      { x: rightX, y: galTopY + topH + gap, w: halfW, h: botH },
      { x: rightX + halfW + gap, y: galTopY + topH + gap, w: rightW - halfW - gap, h: botH },
    ];
    cells.forEach((cell, idx) => drawCoverCell(c, visual.loadedCovers[idx].image, cell, 0.48, 1.5));
  } else if (visual.loadedCovers.length === 3) {
    const three = visual.loadedCovers.slice(0, 3);
    let topIdx = 0;
    let bestAspect = -1;
    three.forEach((item, idx) => {
      const asp = item.image.naturalWidth / Math.max(1, item.image.naturalHeight);
      if (asp > bestAspect) {
        bestAspect = asp;
        topIdx = idx;
      }
    });
    const ordered = [three[topIdx], ...three.filter((_, idx) => idx !== topIdx)];
    const topH = Math.round(galH * 0.55);
    const botH = galH - topH - gap;
    drawCoverCell(c, ordered[0].image, { x: rightX, y: galTopY, w: rightW, h: topH }, 0.48, 1.5);
    drawCoverCell(c, ordered[1].image, { x: rightX, y: galTopY + topH + gap, w: halfW, h: botH }, 0.48, 1.5);
    drawCoverCell(c, ordered[2].image, { x: rightX + halfW + gap, y: galTopY + topH + gap, w: rightW - halfW - gap, h: botH }, 0.48, 1.5);
  } else if (visual.loadedCovers.length === 2) {
    const topH = Math.floor((galH - gap) / 2);
    const botH = galH - gap - topH;
    drawCoverCell(c, visual.loadedCovers[0].image, { x: rightX, y: galTopY, w: rightW, h: topH }, 0.48, 1.5);
    drawCoverCell(c, visual.loadedCovers[1].image, { x: rightX, y: galTopY + topH + gap, w: rightW, h: botH }, 0.48, 1.5);
  } else if (visual.loadedCovers.length === 1) {
    auditImageRect = drawDoubleFramedFullBleed(c, visual.loadedCovers[0].image, visRect, 0.48);
  } else {
    // Offline fallback double-framed bookplate (transparent aged paper, NO fill)
    c.save();
    c.strokeStyle = VINTAGE_COLORS.ink;
    c.lineWidth = 2;
    c.strokeRect(visRect.x, visRect.y, visRect.w, visRect.h);
    c.lineWidth = 1;
    c.strokeRect(visRect.x + 6, visRect.y + 6, visRect.w - 12, visRect.h - 12);
    c.restore();

    const uniqueTitles: string[] = [];
    const seen = new Set<string>();
    for (const item of sourceLineup) {
      const key = item.gameName.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueTitles.push(item.gameName.trim());
      }
      if (uniqueTitles.length >= 8) break;
    }

    const pad = 26;
    let oy = visRect.y + pad;
    const oLabelF = edFont(VINTAGE_SERIF, 13.5, 700, false, 0.08);
    oy += edDrawLine(c, 'TITLES PLAYED', visRect.x + pad, oy, oLabelF, 'left', VINTAGE_COLORS.burgundy) + 18;
    const oTitleF = edFont(VINTAGE_SERIF, 21, 700);
    const maxItemW = visRect.w - pad * 2;
    const oStep = Math.max(36, Math.min(54, Math.floor((visRect.y + visRect.h - pad - oy) / Math.max(1, uniqueTitles.length))));
    uniqueTitles.forEach((title, idx) => {
      const disp = edTruncate(c, title, maxItemW, oTitleF);
      const tBox = edMeasureBox(c, disp, oTitleF);
      const cy = oy + idx * oStep + oStep / 2;
      if (cy + tBox.height / 2 <= visRect.y + visRect.h - pad) {
        edDrawLine(c, disp, visRect.x + pad, Math.round(cy - tBox.height / 2), oTitleF, 'left', VINTAGE_COLORS.ink);
        if (idx < uniqueTitles.length - 1) {
          drawRule(c, visRect.x + pad, oy + (idx + 1) * oStep, visRect.x + visRect.w - pad, oy + (idx + 1) * oStep, VINTAGE_COLORS.rowRule, 0.9);
        }
      }
    });
  }

  // 6. Shared Vintage Soundtrack Footer
  const footer = drawVintageBroadsheetFooter(c, {
    showMusic: Boolean(d.showMusic && d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `Play-Day Digest · ${d.issueCode}`,
    footerTopY,
  });

  return buildDayDigestMetrics(
    'newspaper',
    visual.kind,
    [
      { name: 'masthead', top: 44, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 44 },
      { name: 'headline', top: headlineTopY, bottom: headlineBottomY, height: headlineBottomY - headlineTopY },
      { name: 'ribbon', top: ribbonY, bottom: ribbonBottom, height: ribbonH },
      { name: 'body', top: bodyTopY, bottom: bodyBottomY, height: bodyBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: auditImageRect, frameRect: visRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
    },
    {
      displayedLineupCount: displayCount,
      displayedOverflowCount: overflow,
    }
  );
}

/**
 * Dispatches drawing by `d.style` (`newspaper` or `magazine`; legacy values normalize to `newspaper`)
 * and returns adaptive geometric metrics for both styles.
 */
export function drawDayDigestByStyle(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  if (normalizeDayDigestStyle(d.style) === 'magazine') return drawDayDigestMagazine(c, d, assets);
  return drawDayDigest(c, d, assets);
}

/**
 * Renders the 1080x1350 Play-Day Digest PNG Blob completely offline-safe.
 * Any missing or failed remote cover/photo falls back cleanly without breaking layout.
 */
export async function renderDayDigestCard(d: DayDigestData): Promise<Blob> {
  const selectedPhotoUrl =
    d.visualMode === 'photo' && d.dayPhotos.length > 0
      ? d.dayPhotos[d.selectedPhotoIndex]
      : undefined;

  const coversToLoad = d.gameCovers.slice(0, 4);
  const honoureesToLoad = d.mvpHonourees.slice(0, 2);

  const [, tablePhoto, loadedCovers, loadedAvatars] = await Promise.all([
    readyEditorialFonts(),
    selectedPhotoUrl ? loadCanvasImageSafe(selectedPhotoUrl, 4000).catch(() => null) : Promise.resolve(null),
    Promise.all(
      coversToLoad.map(async (item) => ({
        gameName: item.gameName,
        image: item.coverUrl ? await loadCanvasImageSafe(item.coverUrl, 3500).catch(() => null) : null,
      }))
    ),
    Promise.all(
      honoureesToLoad.map(async (h) => ({
        key: h.id || h.name,
        name: h.name,
        image: h.avatarUrl
          ? await loadCanvasImageSafe(h.avatarUrl, 3500, { directOnly: true }).catch(() => null)
          : null,
      }))
    ),
  ]);

  const mvpAvatars = new Map<string, HTMLImageElement | null>();
  for (const item of loadedAvatars) {
    mvpAvatars.set(item.key, item.image);
    if (item.name && item.name !== item.key) mvpAvatars.set(item.name, item.image);
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawDayDigestByStyle(ctx, d, {
    tablePhoto,
    covers: loadedCovers,
    mvpAvatars,
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))),
      'image/png'
    )
  );
}
