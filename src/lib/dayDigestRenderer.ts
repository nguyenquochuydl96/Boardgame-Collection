import { normalizeDayDigestStyle, type DayDigestData } from './dayDigestCard';
import { W, H, type Ink } from './shareCardPrint';
import { loadCanvasImageSafe } from './shareCardRenderer';
import {
  BROADSHEET_COLORS,
  BROADSHEET_CONTENT_W,
  BROADSHEET_FOOTER_TOP_Y,
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  BROADSHEET_SANS,
  BROADSHEET_SERIF,
  drawBroadsheetMasthead,
  drawBroadsheetSoundtrackFooter,
  drawFullBleedCover,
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
  readyEditorialFonts,
  type BoxRect,
  type EdFont,
} from './shareCardEditorial';
import {
  buildDayDigestMetrics,
  buildMvpCameos,
  drawDayMvpAvatarGroup,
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
  c.strokeStyle = BROADSHEET_COLORS.ruleDark;
  c.lineWidth = borderWidth;
  c.strokeRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();
}

/**
 * Pure Canvas 2D Modern Broadsheet renderer for Play-Day Digest (1080x1350).
 * Exported so unit tests can verify exact page-bounds safety and anti-"+1 more" invariants.
 */
export function drawDayDigest(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics {
  // 1. Clean cream broadsheet paper (#F5F1E8)
  c.fillStyle = BROADSHEET_COLORS.paper;
  c.fillRect(0, 0, W, H);

  // 2. Shared single-line masthead + ear boxes + double rule
  const masthead = drawBroadsheetMasthead(c, {
    leftLine1: 'PLAY-DAY DIGEST',
    leftLine2: d.dateFormatted.toUpperCase(),
    rightLine1: [`${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`, d.durationFormatted]
      .filter(Boolean)
      .join(' · ')
      .toUpperCase(),
    rightLine2: [d.primaryLocation, `${d.uniquePlayersCount} PLAYERS`]
      .filter(Boolean)
      .join(' · ')
      .toUpperCase(),
  });

  // 3. Full-width Headline (y = 240, max 2 lines)
  const y = masthead.headerBottomY + 28; // 240
  const headlineText = d.headline.trim();
  let headSize = 62;
  let headF = edFont(BROADSHEET_SERIF, headSize, 700);
  let headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  while (headRows.length > 2 && headSize > 44) {
    headSize -= 2;
    headF = edFont(BROADSHEET_SERIF, headSize, 700);
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  }
  if (headRows.length > 2) {
    while (headRows.length > 2 && headSize > 36) {
      headSize -= 2;
      headF = edFont(BROADSHEET_SERIF, headSize, 700);
      headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
    }
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { maxLines: 2 });
  }
  const headH = edDrawLines(c, headRows, BROADSHEET_PAD_X, y, headF, 'left', BROADSHEET_COLORS.ink, 1.08);
  const headlineBottomY = y + headH;

  // 4. Horizontal 3-Column Awards Ribbon (128px tall)
  const ribbonY = headlineBottomY + 26;
  const ribbonH = 128;
  const ribbonBottom = ribbonY + ribbonH;
  drawRule(c, BROADSHEET_PAD_X, ribbonY, BROADSHEET_RIGHT, ribbonY, BROADSHEET_COLORS.ruleDark, 1.5);
  drawRule(c, BROADSHEET_PAD_X, ribbonBottom, BROADSHEET_RIGHT, ribbonBottom, BROADSHEET_COLORS.ruleDark, 1.5);
  drawRule(c, 378, ribbonY + 14, 378, ribbonBottom - 14, BROADSHEET_COLORS.ruleLight, 1.2);
  drawRule(c, 732, ribbonY + 14, 732, ribbonBottom - 14, BROADSHEET_COLORS.ruleLight, 1.2);

  const ribbonLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.06);
  const ribbonMidY = ribbonY + Math.round(ribbonH / 2);

  // Cell 1 — MVP OF THE DAY (x = 52, w = 316)
  const mvpCameos = buildMvpCameos(d, assets);
  let mvpTextX = 134;
  if (mvpCameos.length === 1) {
    const r = 40; // 80px diameter
    drawDayMvpAvatarGroup(c, d, mvpCameos, BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: '#FFFFFF',
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  } else if (mvpCameos.length === 2) {
    const usedW = drawDayMvpAvatarGroup(c, d, mvpCameos, BROADSHEET_PAD_X + 51, ribbonMidY, 40, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: '#FFFFFF',
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + usedW + 12;
  } else {
    const r = 34; // 68px diameter
    drawDayMvpAvatarGroup(c, d, [], BROADSHEET_PAD_X + r, ribbonMidY, r, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: BROADSHEET_COLORS.ink,
      badgeBg: BROADSHEET_COLORS.plateBg,
      badgeText: d.archetype === 'coop' ? '#1E5238' : BROADSHEET_COLORS.brick,
    });
    mvpTextX = BROADSHEET_PAD_X + r * 2 + 14;
  }
  const mvpTextW = Math.max(92, 368 - mvpTextX);
  const mvpLbl = edTruncate(c, d.mvpBox.label.toUpperCase(), mvpTextW, ribbonLabelF);
  const mvpValF = edFit(c, d.mvpBox.value, mvpTextW, edFont(BROADSHEET_SANS, 25, 700), 17);
  const mvpVal = edTruncate(c, d.mvpBox.value, mvpTextW, mvpValF);
  const mvpSubF = edFont(BROADSHEET_SANS, 16.5, 500);
  const mvpSub = d.mvpBox.subtext ? edTruncate(c, d.mvpBox.subtext, mvpTextW, mvpSubF) : '';
  const mvpBlockH =
    edMeasureBox(c, mvpLbl, ribbonLabelF).height +
    5 +
    edMeasureBox(c, mvpVal, mvpValF).height +
    (mvpSub ? 5 + edMeasureBox(c, mvpSub, mvpSubF).height : 0);
  let my = Math.round(ribbonMidY - mvpBlockH / 2);
  my += edDrawLine(c, mvpLbl, mvpTextX, my, ribbonLabelF, 'left', BROADSHEET_COLORS.brick) + 5;
  my += edDrawLine(c, mvpVal, mvpTextX, my, mvpValF, 'left', BROADSHEET_COLORS.ink) + 5;
  if (mvpSub) {
    edDrawLine(c, mvpSub, mvpTextX, my, mvpSubF, 'left', BROADSHEET_COLORS.muted);
  }

  // Cell 2 — CLOSEST FINISH / HIGHLIGHT (x = 388, w = 334)
  const hlX = 388;
  const hlW = 334;
  const hlLbl = edTruncate(c, d.highlightBox.label.toUpperCase(), hlW, ribbonLabelF);
  let hlValF = edFont(BROADSHEET_SANS, 23, 700);
  let hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { balanced: true });
  if (hlValRows.length > 2) {
    hlValF = edFont(BROADSHEET_SANS, 19, 700);
    hlValRows = edWrap(c, d.highlightBox.value, hlW, hlValF, { maxLines: 2 });
  }
  const hlValM = edMeasureLines(c, hlValRows, hlValF, 1.18);
  const hlSubF = edFont(BROADSHEET_SANS, 16.5, 500);
  const hlSub = d.highlightBox.subtext ? edTruncate(c, d.highlightBox.subtext, hlW, hlSubF) : '';
  const hlBlockH =
    edMeasureBox(c, hlLbl, ribbonLabelF).height +
    5 +
    hlValM.height +
    (hlSub ? 5 + edMeasureBox(c, hlSub, hlSubF).height : 0);
  let hy = Math.round(ribbonMidY - hlBlockH / 2);
  hy += edDrawLine(c, hlLbl, hlX, hy, ribbonLabelF, 'left', BROADSHEET_COLORS.brick) + 5;
  hy += edDrawLines(c, hlValRows, hlX, hy, hlValF, 'left', BROADSHEET_COLORS.ink, 1.18) + 5;
  if (hlSub) {
    edDrawLine(c, hlSub, hlX, hy, hlSubF, 'left', BROADSHEET_COLORS.muted);
  }

  // Cell 3 — BY THE NUMBERS (x = 742, w = 286, 3 equal center-aligned columns)
  const numX = 742;
  const numW = 286;
  edDrawLine(c, 'BY THE NUMBERS', numX, ribbonY + 22, ribbonLabelF, 'left', BROADSHEET_COLORS.brick);
  const stats = [
    { value: String(d.totalGames), label: 'Plays' },
    { value: String(d.uniqueGamesCount), label: 'Titles' },
    { value: d.durationFormatted || '—', label: 'Time' },
  ];
  const statColW = numW / 3;
  const statLabelF = edFont(BROADSHEET_SANS, 14.5, 500);
  stats.forEach((st, idx) => {
    const cx = Math.round(numX + (idx + 0.5) * statColW);
    const maxW = Math.floor(statColW - 8);
    const sValF = edFit(c, st.value, maxW, edFont(BROADSHEET_SANS, 25, 700), 16);
    const sDisp = edTruncate(c, st.value, maxW, sValF);
    const vh = edDrawLine(c, sDisp, cx, ribbonY + 54, sValF, 'center', BROADSHEET_COLORS.ink);
    edDrawLine(c, st.label, cx, ribbonY + 54 + vh + 4, statLabelF, 'center', BROADSHEET_COLORS.muted);
  });

  // 5. Continuous 2-Column Body (Left 520px | Divider 588 | Right 424px) flush to footerTopY - 22 = 1214
  const footerTopY = BROADSHEET_FOOTER_TOP_Y; // 1236
  const bodyTopY = ribbonBottom + 26;
  const bodyBottomY = footerTopY - 22; // 1214
  const dividerX = 588;
  drawRule(c, dividerX, bodyTopY, dividerX, bodyBottomY, BROADSHEET_COLORS.ruleMid, 1.2);

  // Left Column (x = 52, w = 520): Commentary + TABLE LINEUP (+ bottom WINNERS TALLY for <= 5 games)
  const leftX = BROADSHEET_PAD_X;
  const leftW = 520;
  const leftRight = leftX + leftW; // 572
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
    let commF = edFont(BROADSHEET_SANS, 24, 600);
    let commRows = edWrap(c, commText, leftW, commF, { balanced: true });
    if (commRows.length > 3) {
      commF = edFont(BROADSHEET_SANS, 21, 600);
      commRows = edWrap(c, commText, leftW, commF, { maxLines: 3 });
    }
    const commH = edDrawLines(c, commRows, leftX, ly, commF, 'left', BROADSHEET_COLORS.ink, 1.38);
    ly += commH + 22;
  }

  const sectionLabelF = edFont(BROADSHEET_SANS, 13.5, 700, false, 0.08);
  ly += edDrawLine(c, 'TABLE LINEUP', leftX, ly, sectionLabelF, 'left', BROADSHEET_COLORS.brick) + 8;

  let noteRows: string[] = [];
  const noteF: EdFont = edFont(BROADSHEET_SANS, 15, 500, true);
  let noteReserveH = 0;
  if (hasNote) {
    const quoted = `“${cleanNote}”`;
    noteRows = edWrap(c, quoted, leftW, noteF, { maxLines: 3 });
    const nM = edMeasureLines(c, noteRows, noteF, 1.32);
    noteReserveH = 18 + nM.height;
  }
  const overflowReserveH = overflow >= 2 ? 26 : 0;
  const noteTopY = hasNote ? bodyBottomY - noteReserveH : bodyBottomY;

  const availListH = Math.max(120, noteTopY - overflowReserveH - ly);
  const rowH = isAiry
    ? Math.max(52, Math.min(60, Math.floor(availListH / Math.max(1, displayCount))))
    : Math.max(36, Math.min(56, Math.floor(availListH / Math.max(1, displayCount))));

  const idxF = edFont(BROADSHEET_SANS, isAiry ? 15.5 : 15, 700);
  const titleF = edFont(BROADSHEET_SANS, isAiry ? 20 : rowH <= 40 ? 16.5 : 17.5, 700);
  const resultF = edFont(BROADSHEET_SANS, isAiry ? 16 : 15.5, 600);

  sourceLineup.slice(0, displayCount).forEach((item, idx) => {
    const rowTop = ly + idx * rowH;
    const rowCy = rowTop + rowH / 2;

    const idxStr = String(idx + 1).padStart(2, '0');
    const idxBox = edMeasureBox(c, idxStr, idxF);
    edDrawLine(c, idxStr, leftX, Math.round(rowCy - idxBox.height / 2), idxF, 'left', BROADSHEET_COLORS.indexMuted);

    const rawResult = [item.winnerLabel, item.summaryLabel].filter(Boolean).join(' · ');
    const resultDisp = edTruncate(c, rawResult, isAiry ? 220 : 215, resultF);
    const resultW = Math.ceil(edWidth(c, resultDisp, resultF));
    const resBox = edMeasureBox(c, resultDisp, resultF);
    const resColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? '#1E5238'
        : BROADSHEET_COLORS.brick
      : BROADSHEET_COLORS.muted;
    edDrawLine(c, resultDisp, leftRight, Math.round(rowCy - resBox.height / 2), resultF, 'right', resColor);

    const nameX = leftX + 32;
    const maxNameW = Math.max(100, leftRight - resultW - 14 - nameX);
    const nameDisp = edTruncate(c, item.gameName, maxNameW, titleF);
    const nameBox = edMeasureBox(c, nameDisp, titleF);
    edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nameBox.height / 2), titleF, 'left', BROADSHEET_COLORS.ink);

    if (idx < displayCount - 1) {
      drawRule(c, leftX, rowTop + rowH, leftRight, rowTop + rowH, BROADSHEET_COLORS.rowRule, 1);
    }
  });

  let afterListY = ly + displayCount * rowH;
  if (overflow >= 2) {
    const overF = edFont(BROADSHEET_SANS, 14.5, 700, true);
    const overText = `+${overflow} more games logged`;
    afterListY += 6;
    edDrawLine(c, overText, leftX, afterListY, overF, 'left', BROADSHEET_COLORS.brick);
    afterListY += 20;
  }

  // Left-column bottom-anchored WINNERS TALLY when <= 5 games and >= 150px remains
  if (isAiry && noteTopY - afterListY >= 150) {
    const winCounts = new Map<string, number>();
    for (const item of sourceLineup) {
      const wLabel = item.winnerLabel?.trim();
      if (!wLabel) continue;
      if (item.isCoop && /lost|defeat/i.test(wLabel)) continue;
      winCounts.set(wLabel, (winCounts.get(wLabel) ?? 0) + 1);
    }
    const entries = Array.from(winCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4);

    const rowStep = entries.length > 0 ? Math.min(44, Math.max(36, Math.floor((noteTopY - afterListY - 56) / entries.length))) : 44;
    const tallyBlockH = 38 + (entries.length > 0 ? entries.length * rowStep : 36);
    const tallyTopY = Math.max(afterListY + 18, noteTopY - tallyBlockH);

    drawRule(c, leftX, tallyTopY, leftRight, tallyTopY, BROADSHEET_COLORS.ruleLight, 1.2);
    const tLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.08);
    edDrawLine(c, 'WINNERS TALLY', leftX, tallyTopY + 12, tLabelF, 'left', BROADSHEET_COLORS.brick);
    const tTagF = edFont(BROADSHEET_SANS, 12, 600, false, 0.04);
    edDrawLine(c, `${d.totalGames} GAMES LOGGED`, leftRight, tallyTopY + 13, tTagF, 'right', BROADSHEET_COLORS.muted);

    const tListStart = tallyTopY + 38;
    if (entries.length === 0) {
      const emptyF = edFont(BROADSHEET_SANS, 15.5, 600);
      edDrawLine(
        c,
        `CO-OP SESSION · ${d.totalGames} PLAY${d.totalGames === 1 ? '' : 'S'}`,
        leftX,
        tListStart + 6,
        emptyF,
        'left',
        BROADSHEET_COLORS.muted
      );
    } else {
      const tNameF = edFont(BROADSHEET_SANS, 17, 700);
      const tStatF = edFont(BROADSHEET_SANS, 14.5, 600);
      entries.forEach(([winner, wins], idx) => {
        const rTop = tListStart + idx * rowStep;
        const pct = Math.round((wins / Math.max(1, sourceLineup.length)) * 100);
        const statStr = `${wins} win${wins === 1 ? '' : 's'} · ${pct}%`;
        const statW = Math.ceil(edWidth(c, statStr, tStatF));
        const maxNameW = Math.max(80, leftW - statW - 14);
        const nameDisp = edTruncate(c, winner, maxNameW, tNameF);

        const nameH = edDrawLine(c, nameDisp, leftX, rTop, tNameF, 'left', BROADSHEET_COLORS.ink);
        const stBox = edMeasureBox(c, statStr, tStatF);
        edDrawLine(c, statStr, leftRight, rTop + Math.max(0, Math.round((nameH - stBox.height) / 2)), tStatF, 'right', BROADSHEET_COLORS.muted);

        const barY = rTop + nameH + 6;
        const barH = 5;
        c.save();
        c.fillStyle = '#E2DACB';
        c.fillRect(leftX, barY, leftW, barH);
        const fillW = Math.max(8, Math.round((wins / Math.max(1, sourceLineup.length)) * leftW));
        c.fillStyle = idx === 0 ? BROADSHEET_COLORS.brick : BROADSHEET_COLORS.ink;
        c.fillRect(leftX, barY, fillW, barH);
        c.restore();
      });
    }
  }

  if (noteRows.length > 0) {
    const nM = edMeasureLines(c, noteRows, noteF, 1.32);
    const noteY = Math.min(bodyBottomY - nM.height, noteTopY + 12);
    if (noteY + nM.height <= bodyBottomY + 1) {
      drawRule(c, leftX, noteY - 8, leftX + 72, noteY - 8, BROADSHEET_COLORS.ruleShort, 1.2);
      edDrawLines(c, noteRows, leftX, noteY, noteF, 'left', BROADSHEET_COLORS.muted, 1.32);
    }
  }

  // Right Column (x = 604, w = 424): Full-height ON THE TABLE covers flush to bodyBottomY = 1214 (0px beige matte)
  const rightX = 604;
  const rightW = BROADSHEET_RIGHT - rightX; // 424
  edDrawLine(c, 'ON THE TABLE', rightX, bodyTopY, sectionLabelF, 'left', BROADSHEET_COLORS.brick);
  const galTopY = bodyTopY + 28;
  const galH = Math.max(280, bodyBottomY - galTopY);
  const visRect: BoxRect = { x: rightX, y: galTopY, w: rightW, h: galH };

  const visual = resolveDayVisualKind(d, assets);
  const gap = 12;
  const halfW = Math.floor((rightW - gap) / 2); // 206

  if (visual.kind === 'photo' && visual.tablePhoto) {
    drawCoverCell(c, visual.tablePhoto, visRect, 0.5, 2);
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
    const topH = Math.round(galH * 0.56);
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
    drawCoverCell(c, visual.loadedCovers[0].image, visRect, 0.48, 2);
  } else {
    // Offline fallback index plaque
    c.save();
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fillRect(visRect.x, visRect.y, visRect.w, visRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ruleDark;
    c.lineWidth = 1.5;
    c.strokeRect(visRect.x, visRect.y, visRect.w, visRect.h);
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

    const pad = 24;
    let oy = visRect.y + pad;
    const oLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.08);
    oy += edDrawLine(c, 'TITLES PLAYED', visRect.x + pad, oy, oLabelF, 'left', BROADSHEET_COLORS.brick) + 18;
    const oTitleF = edFont(BROADSHEET_SERIF, 20, 700);
    const maxItemW = visRect.w - pad * 2;
    const oStep = Math.max(36, Math.min(52, Math.floor((visRect.y + visRect.h - pad - oy) / Math.max(1, uniqueTitles.length))));
    uniqueTitles.forEach((title, idx) => {
      const disp = edTruncate(c, title, maxItemW, oTitleF);
      const tBox = edMeasureBox(c, disp, oTitleF);
      const cy = oy + idx * oStep + oStep / 2;
      if (cy + tBox.height / 2 <= visRect.y + visRect.h - pad) {
        edDrawLine(c, disp, visRect.x + pad, Math.round(cy - tBox.height / 2), oTitleF, 'left', BROADSHEET_COLORS.ink);
        if (idx < uniqueTitles.length - 1) {
          drawRule(c, visRect.x + pad, oy + (idx + 1) * oStep, visRect.x + visRect.w - pad, oy + (idx + 1) * oStep, BROADSHEET_COLORS.ruleLight, 1);
        }
      }
    });
  }

  const finalBodyBottomY = bodyBottomY;

  // 6. Shared Soundtrack Footer
  const footer = drawBroadsheetSoundtrackFooter(c, {
    showMusic: Boolean(d.showMusic && d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `PLAY-DAY DIGEST · ${d.issueCode}`,
    footerTopY,
  });

  return buildDayDigestMetrics(
    'newspaper',
    visual.kind,
    [
      { name: 'masthead', top: 42, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 42 },
      { name: 'headline', top: masthead.headerBottomY + 28, bottom: headlineBottomY, height: headlineBottomY - (masthead.headerBottomY + 28) },
      { name: 'ribbon', top: ribbonY, bottom: ribbonBottom, height: ribbonH },
      { name: 'body', top: bodyTopY, bottom: finalBodyBottomY, height: finalBodyBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: visRect, frameRect: visRect },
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
