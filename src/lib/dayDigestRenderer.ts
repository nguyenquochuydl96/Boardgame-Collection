import type { DayDigestData } from './dayDigestCard';
import {
  W,
  H,
  M,
  INNER,
  PAPER,
  INK,
  RED,
  GREEN,
  FACE,
  TEXT,
  LABEL,
  NAMEPLATE,
  type Ink,
  type Type,
  type,
  set,
  line,
  lines,
  rule,
  pair,
  width,
  fit,
  wrap,
  safeLeading,
  newsprint,
  readyFonts,
  diamond,
  die,
  truncateCanvasText,
} from './shareCardPrint';
import { engravedMusic } from './shareCardOrnaments';
import { loadCanvasImageSafe } from './shareCardRenderer';
import { readyEditorialFonts } from './shareCardEditorial';
import {
  type DayDigestLayoutMetrics,
  type DayDigestRenderAssets,
} from './dayDigestEditorial';
import { drawDayDigestMagazine } from './dayDigestMagazine';
import { drawDayDigestPoster } from './dayDigestPoster';
import { drawDayDigestBlueprint } from './dayDigestBlueprint';

export type { DayDigestRenderAssets };

const CENTER = W / 2;

function measureVerticalRows(c: Ink, rows: string[], t: Type, top: number, bottom: number) {
  set(c, t);
  const first = c.measureText(rows[0] || '');
  const last = c.measureText(rows.at(-1) || '');
  const ascent = Math.max(first.actualBoundingBoxAscent, t.size * 0.72);
  const descent = Math.max(last.actualBoundingBoxDescent, t.size * 0.2);
  const step = safeLeading(c, rows, t, Math.ceil(t.size * 1.12));
  const depth = ascent + Math.max(0, rows.length - 1) * step + descent;
  return { ascent, step, depth, firstBaseline: top + (bottom - top - depth) / 2 + ascent };
}

function drawDigestMasthead(c: Ink, d: DayDigestData): number {
  const kickerLabel = 'Play-Day Digest · Day Edition';
  const kicker = type(22, 600, TEXT, true);
  const half = width(c, kickerLabel, kicker) / 2 + 16;
  const sideW = Math.max(16, CENTER - half - M);
  pair(c, M, 31, sideW);
  pair(c, CENTER + half, 31, sideW);
  const labelInk = measureVerticalRows(c, [kickerLabel], kicker, 22, 45);
  line(c, kickerLabel, CENTER, labelInk.firstBaseline - kicker.size * 0.94, kicker, 'center', RED);

  const [left, right] = NAMEPLATE;
  const gutter = 76;
  const title = fit(c, left + right, INNER - gutter - 12, type(65, 900, FACE), 38);
  const crest = CENTER + (width(c, left, title) - width(c, right, title)) / 2;
  set(c, title);
  const m = c.measureText(left + right);
  const cy = 83;
  const top = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - title.size * 0.94;
  line(c, left, crest - gutter / 2, top, title, 'right');
  line(c, right, crest + gutter / 2, top, title);
  die(c, crest, cy - 1, 22);

  rule(c, M, 127, W - M, 127, 1.8);
  const datelineTop = 127;
  const datelineBottom = 168;
  let chosen = type(25, 600);
  let rows = wrap(c, d.datelineText, INNER, chosen, true);
  for (let size = 25; size >= 12; size -= 1) {
    const candidate = type(size, 600);
    const candidateRows = wrap(c, d.datelineText, INNER, candidate, true);
    const measured = measureVerticalRows(c, candidateRows, candidate, datelineTop, datelineBottom);
    if (measured.depth <= datelineBottom - datelineTop - 8 || size === 12) {
      chosen = candidate;
      rows = candidateRows;
      break;
    }
  }
  const measured = measureVerticalRows(c, rows, chosen, datelineTop, datelineBottom);
  lines(c, rows, CENTER, measured.firstBaseline - chosen.size * 0.94, chosen, measured.step, 'center');
  rule(c, M, datelineBottom, W - M, datelineBottom);
  return datelineBottom;
}

function drawDigestHeadline(c: Ink, d: DayDigestData, top: number): number {
  let ht = type(54, 700, FACE);
  let hRows = wrap(c, d.headline, INNER - 16, ht, true);
  while (hRows.length > 2 && ht.size > 32) {
    ht = { ...ht, size: ht.size - 2 };
    hRows = wrap(c, d.headline, INNER - 16, ht, true);
  }
  if (hRows.length > 2) {
    hRows = [hRows[0], truncateCanvasText(c, hRows.slice(1).join(' '), INNER - 16, ht)];
  }
  const hLeading = safeLeading(c, hRows, ht, Math.ceil(ht.size * 1.16));
  let y = top;
  lines(c, hRows, CENTER, y, ht, hLeading, 'center');
  y += hRows.length * hLeading + 8;

  let ct = type(27, 600, TEXT, true);
  let cRows = wrap(c, d.commentary, INNER - 28, ct, true);
  while (cRows.length > 3 && ct.size > 19) {
    ct = { ...ct, size: ct.size - 1 };
    cRows = wrap(c, d.commentary, INNER - 28, ct, true);
  }
  if (cRows.length > 3) {
    cRows = [cRows[0], cRows[1], truncateCanvasText(c, cRows.slice(2).join(' '), INNER - 28, ct)];
  }
  const cLeading = safeLeading(c, cRows, ct, Math.ceil(ct.size * 1.24));
  lines(c, cRows, CENTER, y, ct, cLeading, 'center');
  const fold = y + cRows.length * cLeading + 10;
  pair(c, M, fold, INNER);
  return fold + 18;
}

function drawSectionHeader(c: Ink, title: string, x: number, y: number, w: number): number {
  const font = fit(c, title, w - 24, type(22, 700, LABEL), 15);
  set(c, font);
  const m = c.measureText(title);
  const asc = Math.max(m.actualBoundingBoxAscent, font.size * 0.78);
  const desc = Math.max(m.actualBoundingBoxDescent, font.size * 0.2);
  const h = Math.ceil(asc + desc + 4);
  line(c, title, x, y + asc - font.size * 0.94, font, 'left', INK);
  const start = width(c, title, font) + 14;
  if (start < w - 12) {
    const mid = y + h * 0.52;
    rule(c, x + start, mid, x + w, mid, 1.2);
    diamond(c, x + w - 3, mid, 3.2);
  }
  return h;
}

function drawAwardCard(
  c: Ink,
  box: DayDigestData['mvpBox'],
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor = RED
) {
  const cx = x + w / 2;
  const labelFont = fit(c, box.label, w - 40, type(20, 700, LABEL), 14);
  const labelText = truncateCanvasText(c, box.label, w - 40, labelFont);
  const labelW = width(c, labelText, labelFont);

  const valFont = fit(c, box.value, w - 20, type(36, 700, FACE), 21);
  const valText = truncateCanvasText(c, box.value, w - 20, valFont);

  const subFont = box.subtext ? fit(c, box.subtext, w - 20, type(22, 600, TEXT, true), 15) : null;
  const subText = box.subtext && subFont ? truncateCanvasText(c, box.subtext, w - 20, subFont) : '';

  const totalTextH = labelFont.size + 10 + valFont.size + (subFont ? 8 + subFont.size : 0);
  let curY = y + Math.max(4, (h - totalTextH) / 2);

  line(c, labelText, cx, curY, labelFont, 'center', accentColor);
  const diamondY = curY + labelFont.size * 0.56;
  const dOff = labelW / 2 + 11;
  if (dOff + 4 <= w / 2) {
    diamond(c, cx - dOff, diamondY, 2.8, accentColor);
    diamond(c, cx + dOff, diamondY, 2.8, accentColor);
  }
  curY += labelFont.size + 10;

  line(c, valText, cx, curY, valFont, 'center', INK);
  curY += valFont.size + 8;

  if (subFont && subText) {
    line(c, subText, cx, curY, subFont, 'center', INK);
  }
}

function drawCenterVisual(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (h < 70) return;

  // 1. Table Photo Mode (when enabled & image loaded successfully)
  if (d.visualMode === 'photo' && assets.tablePhoto) {
    const img = assets.tablePhoto;
    const caption =
      d.dayPhotos.length > 1
        ? `Table memory (${d.selectedPhotoIndex + 1} of ${d.dayPhotos.length})`
        : 'Photo from the table.';
    const capH = 30;
    const availH = Math.max(60, h - capH - 14);
    const naturalRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const targetRatio = Math.min(2.15, Math.max(1.25, naturalRatio));
    let dw = Math.min(w - 16, availH * targetRatio);
    let dh = Math.min(availH, dw / targetRatio);
    if (dw > w - 16) {
      dw = w - 16;
      dh = Math.min(availH, dw / targetRatio);
    }
    const xx = x + (w - dw) / 2;
    const yy = y + (h - capH - dh) / 2;

    c.strokeStyle = INK;
    c.lineWidth = 1;
    c.strokeRect(xx - 6, yy - 6, dw + 12, dh + 12);
    c.lineWidth = 1.8;
    c.strokeRect(xx - 2, yy - 2, dw + 4, dh + 4);

    // Central aspect-preserving crop (never stretched)
    const scale = Math.max(dw / img.naturalWidth, dh / img.naturalHeight);
    const sw = dw / scale;
    const sh = dh / scale;
    c.drawImage(
      img,
      (img.naturalWidth - sw) / 2,
      (img.naturalHeight - sh) / 2,
      sw,
      sh,
      xx,
      yy,
      dw,
      dh
    );

    const capFont = fit(c, caption, w - 16, type(22, 500, TEXT, true), 15);
    line(c, caption, x + w / 2, yy + dh + 10, capFont, 'center', INK);
    return;
  }

  // 2. Game Cover Gallery (up to 4 unique boxes, aspect-preserving, never cropped)
  const visibleCovers = assets.covers.slice(0, 4);
  const loadedCovers = visibleCovers.filter((item) => item.image !== null);

  if (loadedCovers.length > 0) {
    const count = loadedCovers.length;
    const gap = count >= 4 ? 22 : count === 3 ? 28 : 34;
    const maxSlotW = Math.min(280, Math.floor((w - gap * (count - 1) - 16) / count));
    const maxSlotH = Math.max(60, h - 18);

    const measured = loadedCovers.map((item) => {
      const img = item.image!;
      const scale = Math.min(maxSlotW / img.naturalWidth, maxSlotH / img.naturalHeight);
      const dw = Math.max(24, Math.round(img.naturalWidth * scale));
      const dh = Math.max(24, Math.round(img.naturalHeight * scale));
      return { img, dw, dh };
    });

    const totalRowW = measured.reduce((sum, item) => sum + item.dw, 0) + gap * (count - 1);
    let curX = x + (w - totalRowW) / 2;

    for (const item of measured) {
      const yy = y + (h - item.dh) / 2;
      c.strokeStyle = INK;
      c.lineWidth = 1;
      c.strokeRect(curX - 5, yy - 5, item.dw + 10, item.dh + 10);
      c.lineWidth = 1.6;
      c.strokeRect(curX - 1.5, yy - 1.5, item.dw + 3, item.dh + 3);
      c.drawImage(item.img, curX, yy, item.dw, item.dh);
      curX += item.dw + gap;
    }
    return;
  }

  // 3. 100% Offline Typographic Fallback Plaques (when images are missing/offline)
  const fallbackGames = d.gameCovers.slice(0, 4);
  if (fallbackGames.length === 0) return;
  const count = fallbackGames.length;
  const gap = 20;
  const cardW = Math.min(230, Math.floor((w - gap * (count - 1) - 12) / count));
  const cardH = Math.min(Math.max(96, h - 22), 188);
  const totalW = cardW * count + gap * (count - 1);
  let curX = x + (w - totalW) / 2;
  const yy = y + (h - cardH) / 2;

  for (const item of fallbackGames) {
    c.fillStyle = PAPER;
    c.fillRect(curX, yy, cardW, cardH);
    c.strokeStyle = INK;
    c.lineWidth = 1;
    c.strokeRect(curX - 4, yy - 4, cardW + 8, cardH + 8);
    c.lineWidth = 1.6;
    c.strokeRect(curX, yy, cardW, cardH);

    die(c, curX + cardW / 2, yy + 32, 13);
    let titleFont = type(22, 700, FACE);
    let titleRows = wrap(c, item.gameName, cardW - 22, titleFont, true);
    while (titleRows.length > 3 && titleFont.size > 14) {
      titleFont = { ...titleFont, size: titleFont.size - 1 };
      titleRows = wrap(c, item.gameName, cardW - 22, titleFont, true);
    }
    if (titleRows.length > 3) {
      titleRows = [
        titleRows[0],
        titleRows[1],
        truncateCanvasText(c, titleRows.slice(2).join(' '), cardW - 22, titleFont),
      ];
    }
    const leading = safeLeading(c, titleRows, titleFont, Math.ceil(titleFont.size * 1.18));
    const blockH = titleRows.length * leading;
    const textTop = yy + 56 + Math.max(0, (cardH - 64 - blockH) / 2);
    lines(c, titleRows, curX + cardW / 2, textTop, titleFont, leading, 'center', INK);
    curX += cardW + gap;
  }
}

function drawDottedLeaders(c: Ink, startX: number, endX: number, baselineY: number) {
  if (endX - startX < 18) return;
  c.save();
  c.fillStyle = INK;
  c.globalAlpha = 0.52;
  const step = 9;
  for (let px = Math.ceil(startX / step) * step; px < endX - 6; px += step) {
    c.beginPath();
    c.arc(px, baselineY - 3, 1.35, 0, 2 * Math.PI);
    c.fill();
  }
  c.restore();
}

function drawMicroBarcode(c: Ink, code: string, rightX: number, topY: number, height: number): number {
  const barCount = 26;
  let seed = 7331;
  for (let i = 0; i < code.length; i += 1) {
    seed = (Math.imul(seed, 31) + code.charCodeAt(i)) >>> 0;
  }
  const widths: number[] = [];
  let totalW = 0;
  for (let i = 0; i < barCount; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const bw = (seed & 3) === 0 ? 3 : (seed & 1) === 0 ? 2 : 1.2;
    widths.push(bw);
    totalW += bw + 2.2;
  }
  let x = rightX - totalW;
  c.save();
  c.fillStyle = INK;
  c.globalAlpha = 0.78;
  for (const bw of widths) {
    c.fillRect(x, topY, bw, height);
    x += bw + 2.2;
  }
  c.restore();
  return totalW;
}

/**
 * Pure Canvas 2D drawing routine for Play-Day Digest (1080x1350).
 * Exported so unit tests can verify exact page-bounds safety across 2-game and 6+ game days.
 */
export function drawDayDigest(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
) {
  newsprint(c);

  // 1. Masthead + Headline
  const mastheadBottom = drawDigestMasthead(c, d);
  const bodyTop = drawDigestHeadline(c, d, mastheadBottom + 14);

  // 2. Measure Footer Stack from Bottom Upward (guarantees zero overlap/overflow)
  const footerBottom = H - 28;
  const colophonH = 44;
  const colophonTop = footerBottom - colophonH;

  let cursorBottom = colophonTop - 12;

  // Soundtrack 1-line strip
  const soundtrackH = d.showMusic && d.musicTitle ? 50 : 0;
  let soundtrackTop = cursorBottom;
  if (soundtrackH > 0) {
    soundtrackTop = cursorBottom - soundtrackH;
    cursorBottom = soundtrackTop - 10;
  }

  // Optional Custom Closing Note (up to 2 lines, full Vietnamese diacritics)
  let noteRows: string[] = [];
  let noteFont = type(24, 600, TEXT, true);
  let noteLeading = 28;
  let noteH = 0;
  let noteTop = cursorBottom;
  if (d.customClosingNote) {
    const quotedNote = `“${d.customClosingNote}”`;
    noteRows = wrap(c, quotedNote, INNER - 40, noteFont, true);
    while (noteRows.length > 2 && noteFont.size > 17) {
      noteFont = { ...noteFont, size: noteFont.size - 1 };
      noteRows = wrap(c, quotedNote, INNER - 40, noteFont, true);
    }
    if (noteRows.length > 2) {
      noteRows = [noteRows[0], truncateCanvasText(c, noteRows.slice(1).join(' '), INNER - 40, noteFont)];
    }
    noteLeading = safeLeading(c, noteRows, noteFont, Math.ceil(noteFont.size * 1.24));
    noteH = noteRows.length * noteLeading + 8;
    noteTop = cursorBottom - noteH;
    cursorBottom = noteTop - 10;
  }

  // 3. Measure TABLE LINEUP block above footer
  const rowCount = d.lineup.length;
  const rowFontSize = rowCount >= 5 ? 27 : rowCount === 4 ? 29 : 31;
  const rowStep = rowCount >= 5 ? 41 : rowCount === 4 ? 44 : 48;
  const lineupHeaderH = 34;
  const overflowH = d.overflowCount > 0 ? 32 : 0;
  const lineupTotalH = lineupHeaderH + 10 + rowCount * rowStep + overflowH;
  const lineupTop = cursorBottom - lineupTotalH;

  // 4. Measure Parallel Award Boxes (MVP OF THE DAY | DAY HIGHLIGHT)
  const awardH = 128;
  const awardGapBelow = 22;
  const awardTop = lineupTop - awardGapBelow - awardH;

  // 5. Centerpiece Visual fills exact remaining vertical band [bodyTop, awardTop - 16]
  const visualTop = bodyTop;
  const visualH = Math.max(80, awardTop - visualTop - 16);
  drawCenterVisual(c, d, assets, M, visualTop, INNER, visualH);

  // 6. Draw Parallel Award Boxes
  rule(c, M, awardTop, W - M, awardTop, 1.8);
  const colW = (INNER - 24) / 2;
  drawAwardCard(c, d.mvpBox, M, awardTop + 6, colW, awardH - 12, d.archetype === 'coop' ? GREEN : RED);
  rule(c, CENTER, awardTop + 14, CENTER, awardTop + awardH - 14, 1.2);
  drawAwardCard(c, d.highlightBox, CENTER + 12, awardTop + 6, colW, awardH - 12, RED);
  rule(c, M, awardTop + awardH, W - M, awardTop + awardH, 1.8);

  // 7. Draw TABLE LINEUP (strictly 1 line per game, safe truncation for long Vietnamese names)
  let ly = lineupTop;
  ly += drawSectionHeader(c, 'TABLE LINEUP', M, ly, INNER) + 10;

  const gameFont = type(rowFontSize, 700, TEXT);
  const winnerFont = type(rowFontSize - 2, 600, TEXT);
  const summaryFont = type(rowFontSize - 3, 500, TEXT, true);

  d.lineup.forEach((item, index) => {
    const numPrefix = `${index + 1}. `;
    const rightSummary = item.summaryLabel ? ` · ${item.summaryLabel}` : '';
    const maxRightW = INNER * 0.45;
    const summaryW = rightSummary ? width(c, rightSummary, summaryFont) : 0;
    const maxWinnerW = Math.max(70, maxRightW - summaryW);
    const fittedWinner = truncateCanvasText(c, item.winnerLabel, maxWinnerW, winnerFont);
    const winnerW = width(c, fittedWinner, winnerFont);
    const totalRightW = winnerW + summaryW;

    const maxLeftW = Math.max(120, INNER - totalRightW - 34);
    const numW = width(c, numPrefix, gameFont);
    const fittedGame = truncateCanvasText(c, item.gameName, Math.max(80, maxLeftW - numW), gameFont);
    const leftText = `${numPrefix}${fittedGame}`;
    const leftW = width(c, leftText, gameFont);

    const baselineY = ly + gameFont.size * 0.94;
    line(c, leftText, M, ly, gameFont, 'left', INK);

    const rightStartX = W - M - totalRightW;
    drawDottedLeaders(c, M + leftW + 10, rightStartX - 10, baselineY);

    const winnerColor = item.isCoop
      ? item.winnerLabel === 'Co-op Won'
        ? GREEN
        : RED
      : INK;
    line(c, fittedWinner, rightStartX, baselineY - winnerFont.size * 0.94, winnerFont, 'left', winnerColor);
    if (rightSummary) {
      line(
        c,
        rightSummary,
        rightStartX + winnerW,
        baselineY - summaryFont.size * 0.94,
        summaryFont,
        'left',
        INK
      );
    }

    ly += rowStep;
  });

  if (d.overflowCount > 0) {
    const moreText = `+${d.overflowCount} more ${d.overflowCount === 1 ? 'game' : 'games'} logged`;
    const moreFont = type(22, 600, TEXT, true);
    line(c, moreText, CENTER, ly + 2, moreFont, 'center', RED);
  }

  // 8. Draw Custom Closing Note (if provided)
  if (noteRows.length > 0) {
    rule(c, M + 120, noteTop - 5, W - M - 120, noteTop - 5, 0.9);
    lines(c, noteRows, CENTER, noteTop + 4, noteFont, noteLeading, 'center', INK);
  }

  // 9. Draw 1-line Soundtrack Strip (when enabled)
  if (soundtrackH > 0) {
    rule(c, M, soundtrackTop, W - M, soundtrackTop, 1.2);
    const midY = soundtrackTop + soundtrackH / 2 + 2;
    const iconW = 42;
    engravedMusic(c, M, midY, iconW, true);

    const trackStr = d.musicQuote
      ? `“${d.musicQuote}” — ${d.musicArtist} (“${d.musicTitle}”)`
      : `“${d.musicTitle}” — ${d.musicArtist}`;
    const textMaxW = INNER - iconW - 14;
    const tFont = fit(c, trackStr, textMaxW, type(24, 600, TEXT, true), 16);
    const fittedTrack = truncateCanvasText(c, trackStr, textMaxW, tFont);
    line(c, fittedTrack, M + iconW + 12, midY - tFont.size * 0.56, tFont, 'left', INK);
  }

  // 10. Draw Footer Colophon & Local-Date Barcode
  pair(c, M, colophonTop, INNER);
  const colophonMidY = colophonTop + 16;
  const barcodeW = drawMicroBarcode(c, d.issueCode, W - M, colophonTop + 13, 24);
  const issueFont = fit(c, d.issueNumber, 220, type(19, 700, LABEL), 14);
  line(c, d.issueNumber, W - M - barcodeW - 14, colophonMidY, issueFont, 'right', INK);

  const leftColophon = `PLAY-DAY DIGEST · ${d.dateFormatted.toUpperCase()}`;
  const leftMaxW = Math.max(120, INNER - barcodeW - width(c, d.issueNumber, issueFont) - 36);
  const leftFont = fit(c, leftColophon, leftMaxW, type(20, 700, LABEL), 14);
  const fittedLeft = truncateCanvasText(c, leftColophon, leftMaxW, leftFont);
  line(c, fittedLeft, M, colophonMidY, leftFont, 'left', INK);
}

/**
 * Dispatches drawing by `d.style` (`newspaper`, `magazine`, `poster`, or `blueprint`)
 * and returns adaptive geometric metrics for the 3 editorial styles.
 */
export function drawDayDigestByStyle(
  c: Ink,
  d: DayDigestData,
  assets: DayDigestRenderAssets = { tablePhoto: null, covers: [] }
): DayDigestLayoutMetrics | undefined {
  if (d.style === 'magazine') return drawDayDigestMagazine(c, d, assets);
  if (d.style === 'poster') return drawDayDigestPoster(c, d, assets);
  if (d.style === 'blueprint') return drawDayDigestBlueprint(c, d, assets);
  drawDayDigest(c, d, assets);
  return undefined;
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
  const isEditorial = d.style !== 'newspaper';
  const honoureesToLoad = isEditorial ? d.mvpHonourees.slice(0, 2) : [];

  const [, tablePhoto, loadedCovers, loadedAvatars] = await Promise.all([
    isEditorial ? readyEditorialFonts() : readyFonts(),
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
