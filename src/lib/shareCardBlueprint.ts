import type { SessionShareCardData } from './shareCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';
import {
  BODY_FONT,
  DISPLAY_FONT,
  ED_H,
  ED_W,
  MONO_FONT,
  drawCircularAvatar,
  drawFittedPlate,
  drawRule,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureLines,
  edTruncate,
  edWidth,
  edWrap,
  partitionSharePlayers,
  type PartitionedPlayers,
} from './shareCardEditorial';

const NAVY = '#0D243A';
const PANEL = '#102D48';
const PANEL_HEADER = '#143959';
const GRID_MINOR = 'rgba(125, 211, 252, 0.055)';
const GRID_MAJOR = 'rgba(125, 211, 252, 0.14)';
const ICE = '#E0F2FE';
const CYAN = '#38BDF8';
const CYAN_SOFT = 'rgba(56, 189, 248, 0.42)';
const AMBER = '#FBBF24';

const PAD_X = 56;
const CW = ED_W - PAD_X * 2; // 968

function drawLBrackets(c: Ink, x: number, y: number, w: number, h: number, arm: number, color: string, lw = 3): void {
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
  drawRule(c, cx - r, cy, cx + r, cy, color, 1.3);
  drawRule(c, cx, cy - r, cx, cy + r, color, 1.3);
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, r * 0.55, r * 0.55, 0, 0, Math.PI * 2);
  c.strokeStyle = color;
  c.lineWidth = 1.2;
  c.stroke();
  c.restore();
}

function drawBlueprintGridAndFrame(c: Ink): void {
  c.fillStyle = NAVY;
  c.fillRect(0, 0, ED_W, ED_H);

  // Minor 18px grid & Major 90px grid inside outer drawing frame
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

  // Double border
  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.6;
  c.strokeRect(fx, fy, fw, fh);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1;
  c.strokeRect(36, 36, ED_W - 72, ED_H - 72);
  c.restore();

  // Registration crosshairs at 4 corners
  drawCrosshair(c, fx, fy, 8, CYAN);
  drawCrosshair(c, fx + fw, fy, 8, CYAN);
  drawCrosshair(c, fx, fy + fh, 8, CYAN);
  drawCrosshair(c, fx + fw, fy + fh, 8, CYAN);

  // Axis coordinates A-D (top) and 01-05 (left)
  const axisFont = edFont(MONO_FONT, 13, 600, false, 0.08);
  const cols = ['A', 'B', 'C', 'D'];
  cols.forEach((label, idx) => {
    const x = fx + (fw / 4) * (idx + 0.5);
    edDrawLine(c, label, x, 7, axisFont, 'center', CYAN);
  });
  const rows = ['01', '02', '03', '04', '05'];
  rows.forEach((label, idx) => {
    const y = fy + (fh / 5) * (idx + 0.5) - 7;
    edDrawLine(c, label, 14, y, axisFont, 'center', CYAN);
  });
}

function drawScoreTelemetryFallback(
  c: Ink,
  d: SessionShareCardData,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  edDrawLine(c, 'TELEMETRY // SCORE DISTRIBUTION', x + 14, y + 14, edFont(MONO_FONT, 13, 700, false, 0.06), 'left', CYAN);
  const rows = (d.leaderboard ?? []).slice(0, 6);
  const chartX = x + 16;
  const chartW = w - 32;
  const chartTop = y + 48;
  const chartH = h - 76;

  if (d.mode === 'points' && rows.length > 0) {
    const scores = rows.map((r) => Math.max(0, r.score));
    const maxScore = Math.max(1, ...scores);
    const barSlot = chartH / Math.max(1, rows.length);
    const barH = Math.min(24, barSlot * 0.54);
    rows.forEach((row, idx) => {
      const ry = chartTop + idx * barSlot;
      const label = `${row.rank}. ${row.playerName}`;
      const lf = edFont(MONO_FONT, 13, 600);
      edDrawLine(c, edTruncate(c, label, chartW * 0.65, lf), chartX, ry, lf, 'left', row.isWinner ? AMBER : ICE);
      edDrawLine(c, row.scoreFormatted, chartX + chartW, ry, lf, 'right', row.isWinner ? AMBER : CYAN);

      const barY = ry + 18;
      c.fillStyle = 'rgba(56, 189, 248, 0.14)';
      c.fillRect(chartX, barY, chartW, barH);
      const ratio = Math.max(0.08, Math.min(1, Math.max(0, row.score) / maxScore));
      c.fillStyle = row.isWinner ? AMBER : CYAN;
      c.fillRect(chartX, barY, chartW * ratio, barH);
    });
    return;
  }

  // Geometric crosshair emblem for win_only / coop without plate image
  const cx = x + w / 2;
  const cy = y + h / 2 + 8;
  const r = Math.min(w, h) * 0.28;
  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.4;
  c.beginPath();
  c.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = CYAN_SOFT;
  c.beginPath();
  c.ellipse(cx, cy, r * 0.62, r * 0.62, 0, 0, Math.PI * 2);
  c.stroke();
  drawRule(c, cx - r * 1.25, cy, cx + r * 1.25, cy, CYAN_SOFT, 1);
  drawRule(c, cx, cy - r * 1.25, cx, cy + r * 1.25, CYAN_SOFT, 1);
  c.restore();
  const modeTag = d.mode === 'coop' ? (d.coopOutcome === 'won' ? 'STATUS: VICTORY' : 'STATUS: DEFEAT') : 'MODE: WIN / LOSS';
  edDrawLine(c, modeTag, cx, cy + r + 18, edFont(MONO_FONT, 14, 700, false, 0.08), 'center', AMBER);
}

function drawBlueprintWinnerBox(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.strokeStyle = AMBER;
  c.lineWidth = 1.5;
  c.strokeRect(x, y, w, h);
  c.restore();
  drawLBrackets(c, x, y, w, h, 14, AMBER, 3);

  const pad = 16;
  const innerW = w - pad * 2;

  if (part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1)) {
    const winner = part.heroWinners[0];
    if (!winner) return;
    const radius = 44; // 88px circle -> (44+1.5)*2 = 91 >= 85 test bound
    const cx = x + pad + radius + 4;
    const cy = y + h / 2;
    drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
      ringColor: AMBER,
      ringWidth: 3,
      bgColor: NAVY,
      textColor: AMBER,
    });

    const tx = cx + radius + 18;
    const tw = Math.max(100, x + w - pad - tx);
    const labelStr = d.winnerGameStreak && d.winnerGameStreak >= 2
      ? `★ WINNER // ${d.winnerGameStreak}X STREAK`
      : '★ WINNER';
    edDrawLine(c, labelStr, tx, y + 16, edFont(MONO_FONT, 14, 700, false, 0.08), 'left', AMBER);

    const nFont = edFit(c, winner.playerName, tw, edFont(DISPLAY_FONT, 30, 800), 17);
    const nH = edDrawLine(c, edTruncate(c, winner.playerName, tw, nFont), tx, y + 40, nFont, 'left', ICE);

    const metricLine = d.mode === 'points' && winner.scoreFormatted
      ? [ `${winner.scoreFormatted} PTS`, part.heroLeadText ].filter(Boolean).join(' · ')
      : part.heroLeadText || 'VICTORY LOGGED';
    const mf = edFit(c, metricLine, tw, edFont(MONO_FONT, 18, 700), 12);
    edDrawLine(c, edTruncate(c, metricLine, tw, mf), tx, y + 40 + nH + 10, mf, 'left', CYAN);
    return;
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    edDrawLine(c, `★ ${part.heroBadge}`, x + pad, y + 12, edFont(MONO_FONT, 14, 700, false, 0.08), 'left', AMBER);
    if (part.heroScoreFormatted) {
      edDrawLine(c, `${part.heroScoreFormatted} PTS`, x + w - pad, y + 12, edFont(MONO_FONT, 16, 700), 'right', CYAN);
    }
    const radius = 30;
    const colGap = 12;
    const colW = (innerW - colGap) / 2;
    const cy = y + 40 + Math.max(radius + 4, (h - 48) / 2);
    part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
      const cx = x + pad + idx * (colW + colGap) + radius;
      drawCircularAvatar(c, wItem.cameo, cx, cy, radius, {
        ringColor: AMBER,
        ringWidth: 2.5,
        bgColor: NAVY,
        textColor: AMBER,
      });
      const tx = cx + radius + 10;
      const mw = Math.max(50, x + pad + idx * (colW + colGap) + colW - tx);
      const nf = edFit(c, wItem.playerName, mw, edFont(DISPLAY_FONT, 20, 700), 13);
      edDrawLine(c, edTruncate(c, wItem.playerName, mw, nf), tx, cy - 12, nf, 'left', ICE);
    });
    return;
  }

  // Co-op or 3+ way tie
  edDrawLine(c, `★ ${part.heroBadge}`, x + pad, y + 18, edFont(MONO_FONT, 16, 700, false, 0.08), 'left', AMBER);
  if (part.heroScoreFormatted) {
    edDrawLine(c, `${part.heroScoreFormatted} PTS`, x + w - pad, y + 16, edFont(MONO_FONT, 28, 700), 'right', AMBER);
  }
  const sub = part.heroLeadText || (part.heroWinners.map((wItem) => wItem.playerName).join(', '));
  if (sub) {
    const sf = edFit(c, sub, innerW, edFont(BODY_FONT, 18, 600), 13);
    edDrawLine(c, edTruncate(c, sub, innerW, sf), x + pad, y + h - 40, sf, 'left', ICE);
  }
}

function drawTelemetryTable(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number
): number {
  const isPoints = d.mode === 'points';
  const cols = part.twoColumnBoard ? 2 : 1;
  const colGap = 20;
  const tblW = cols === 2 ? (w - colGap) / 2 : w;
  const rowCount = Math.ceil(part.boardRows.length / cols);
  const headH = 38;
  const rowH = rowCount >= 4 ? 42 : 52;

  const drawSingleTable = (tx: number, rows: typeof part.boardRows) => {
    const th = headH + rows.length * rowH;
    c.save();
    c.fillStyle = PANEL;
    c.fillRect(tx, y, tblW, th);
    c.fillStyle = PANEL_HEADER;
    c.fillRect(tx, y, tblW, headH);
    c.strokeStyle = CYAN;
    c.lineWidth = 1.4;
    c.strokeRect(tx, y, tblW, th);
    c.restore();

    const hf = edFont(MONO_FONT, 13, 700, false, 0.08);
    const rkColW = 54;
    const deltaColW = isPoints ? 90 : 0;
    const scoreColW = isPoints ? 96 : 112;
    const playerColX = tx + rkColW + 12;

    edDrawLine(c, isPoints ? 'RK' : 'ID', tx + rkColW / 2, y + 9, hf, 'center', CYAN);
    edDrawLine(c, 'PLAYER', playerColX, y + 9, hf, 'left', CYAN);
    if (isPoints) {
      edDrawLine(c, 'SCORE', tx + tblW - deltaColW - 14, y + 9, hf, 'right', CYAN);
      edDrawLine(c, 'DELTA', tx + tblW - 12, y + 9, hf, 'right', CYAN);
    } else {
      edDrawLine(c, 'STATUS', tx + tblW - 14, y + 9, hf, 'right', CYAN);
    }

    drawRule(c, tx + rkColW, y, tx + rkColW, y + th, CYAN_SOFT, 1);

    rows.forEach((row, idx) => {
      const ry = y + headH + idx * rowH;
      drawRule(c, tx, ry, tx + tblW, ry, CYAN_SOFT, 1);
      edDrawLine(c, row.rankText, tx + rkColW / 2, ry + (rowH - 17) / 2, edFont(MONO_FONT, 16, 700), 'center', CYAN);

      let rightReserved = 14;
      if (isPoints) {
        const deltaStr = row.deltaText && row.deltaText !== '—' ? row.deltaText.replace('-', '−') : '0';
        edDrawLine(c, deltaStr, tx + tblW - 12, ry + (rowH - 16) / 2, edFont(MONO_FONT, 15, 600), 'right', AMBER);
        edDrawLine(
          c,
          row.scoreFormatted ?? '—',
          tx + tblW - deltaColW - 14,
          ry + (rowH - 18) / 2,
          edFont(MONO_FONT, 18, 700),
          'right',
          row.isWinner ? AMBER : ICE
        );
        rightReserved = deltaColW + scoreColW + 16;
      } else {
        const statusStr = d.mode === 'coop' ? (part.coopWon ? 'SQUAD WIN' : 'SQUAD') : 'PLAYER';
        edDrawLine(c, statusStr, tx + tblW - 14, ry + (rowH - 15) / 2, edFont(MONO_FONT, 14, 600), 'right', CYAN);
        rightReserved = scoreColW + 14;
      }

      const maxNameW = Math.max(60, tblW - rkColW - 20 - rightReserved);
      const nf = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, 18, 600), 13);
      edDrawLine(c, edTruncate(c, row.playerName, maxNameW, nf), playerColX, ry + (rowH - nf.size * 1.1) / 2, nf, 'left', ICE);
    });
  };

  if (cols === 2) {
    drawSingleTable(x, part.boardRows.slice(0, rowCount));
    drawSingleTable(x + tblW + colGap, part.boardRows.slice(rowCount));
  } else {
    drawSingleTable(x, part.boardRows);
  }

  let totalH = headH + rowCount * rowH;
  if (part.boardOverflow > 0) {
    const ovStr = `+${part.boardOverflow} MORE UNIT${part.boardOverflow > 1 ? 'S' : ''} NOT SHOWN`;
    edDrawLine(c, ovStr, x, y + totalH + 8, edFont(MONO_FONT, 13, 600, false, 0.06), 'left', CYAN);
    totalH += 26;
  }
  return totalH;
}

function drawVectorBarcode(c: Ink, seedText: string, x: number, y: number, w: number, h: number): void {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  c.save();
  c.fillStyle = ICE;
  let cx = x;
  let step = 0;
  while (cx + 2 <= x + w) {
    hash = (Math.imul(hash ^ (step + 17), 1664525) + 1013904223) >>> 0;
    const barW = (hash % 3) + 1.5;
    const gap = ((hash >> 3) % 3) + 2;
    if (cx + barW <= x + w) {
      c.fillRect(cx, y, barW, h);
    }
    cx += barW + gap;
    step += 1;
  }
  c.restore();
}

function drawTitleBlock(c: Ink, d: SessionShareCardData, x: number, y: number, w: number, h: number): void {
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.strokeStyle = CYAN;
  c.lineWidth = 1.6;
  c.strokeRect(x, y, w, h);
  c.restore();

  const row1H = Math.round(h * 0.25);
  const row2H = Math.round(h * 0.24);
  const row3H = Math.round(h * 0.24);
  const y1 = y + row1H;
  const y2 = y1 + row2H;
  const y3 = y2 + row3H;
  const midX = x + Math.round(w * 0.52);

  drawRule(c, x, y1, x + w, y1, CYAN, 1.2);
  drawRule(c, x, y2, x + w, y2, CYAN_SOFT, 1);
  drawRule(c, x, y3, x + w, y3, CYAN_SOFT, 1);
  drawRule(c, midX, y1, midX, y3, CYAN_SOFT, 1);

  // Row 1: Org & Title
  edDrawLine(c, 'BOARDGAME VAULT', x + 14, y + 10, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  edDrawLine(c, 'THE TABLE CHRONICLE', x + 14, y + 32, edFont(DISPLAY_FONT, 18, 800), 'left', ICE);

  const labelFont = edFont(MONO_FONT, 11, 700, false, 0.08);
  const valFont = edFont(MONO_FONT, 14, 600);

  // Row 2: Location | Date
  edDrawLine(c, 'LOCATION', x + 12, y1 + 8, labelFont, 'left', CYAN);
  const locStr = d.locationName || 'HOME TABLE';
  const locFit = edFit(c, locStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, locStr, midX - x - 20, locFit), x + 12, y1 + 27, locFit, 'left', ICE);

  edDrawLine(c, 'DATE', midX + 12, y1 + 8, labelFont, 'left', CYAN);
  const dateFit = edFit(c, d.dateFormatted, x + w - midX - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, d.dateFormatted, x + w - midX - 20, dateFit), midX + 12, y1 + 27, dateFit, 'left', ICE);

  // Row 3: Metrics | Scale
  edDrawLine(c, 'METRICS', x + 12, y2 + 8, labelFont, 'left', CYAN);
  const metricsStr = [d.durationFormatted, d.playerCountFormatted].filter(Boolean).join(' · ') || 'STANDARD';
  const mFit = edFit(c, metricsStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, metricsStr, midX - x - 20, mFit), x + 12, y2 + 27, mFit, 'left', ICE);

  edDrawLine(c, 'SCALE', midX + 12, y2 + 8, labelFont, 'left', CYAN);
  edDrawLine(c, 'SPEC 4:5', midX + 12, y2 + 27, valFont, 'left', AMBER);

  // Row 4: Serial + Barcode
  edDrawLine(c, d.ticketSerial, x + 12, y3 + 10, edFont(MONO_FONT, 14, 700), 'left', AMBER);
  edDrawLine(c, d.ticketBarcode, x + 12, y + h - 22, edFont(MONO_FONT, 11, 600), 'left', CYAN);
  const barX = x + Math.round(w * 0.48);
  const barW = w - (barX - x) - 14;
  drawVectorBarcode(c, d.ticketBarcode, barX, y3 + 10, barW, Math.max(20, y + h - y3 - 20));
}

/** Style 4: Blueprint (almanac) — Technical Engineering Blueprint (#0D243A + #38BDF8 + #FBBF24). */
export function drawBlueprint(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): void {
  const part = partitionSharePlayers(d, cameos);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;

  // 1. Navy blueprint base, coordinate grid & registration frame
  drawBlueprintGridAndFrame(c);

  // 2. Upper 2-Column Spec (y = 54..526)
  const topY = 56;
  const upperH = hasBoard ? 452 : 540;
  const rightW = 368;
  const gutter = 28;
  const leftW = CW - rightW - gutter; // 572
  const rightX = PAD_X + leftW + gutter;

  // Left column: spec header, status, headline, subhead, amber L-bracket winner spec box
  const specStr = `SPEC // NO. ${d.playNumber} — ${d.gameTitle.toUpperCase()}`;
  const specFont = edFit(c, specStr, leftW, edFont(MONO_FONT, 15, 700, false, 0.06), 11);
  let ly = topY + edDrawLine(c, edTruncate(c, specStr, leftW, specFont), PAD_X, topY, specFont, 'left', CYAN) + 8;

  const statusStr = d.calloutBadge ? `${d.calloutBadge.toUpperCase()} // RESOLVED` : 'SESSION RECORD // RESOLVED';
  const statusFont = edFit(c, statusStr, leftW, edFont(MONO_FONT, 14, 700, false, 0.08), 11);
  ly += edDrawLine(c, edTruncate(c, statusStr, leftW, statusFont), PAD_X, ly, statusFont, 'left', AMBER) + 12;

  const winnerBoxH = part.heroKind === 'co_winners' || part.heroKind === 'win_only' && part.heroWinners.length === 2
    ? 136
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 112
    : 148;
  const winnerBoxY = topY + upperH - winnerBoxH;
  const headAvailH = Math.max(84, winnerBoxY - ly - 16);

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, 38, 800);
  let hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, 20, 600, true);
  let sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });

  while (hFont.size > 20) {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    if (hM.height + 8 + sM.height <= headAvailH) break;
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(13, sFont.size - 1) };
    hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });
  }
  ly += edDrawLines(c, hLines, PAD_X, ly, hFont, 'left', ICE, 1.15) + 8;
  if (ly + 18 < winnerBoxY) {
    edDrawLines(c, sLines, PAD_X, ly, sFont, 'left', CYAN, 1.2);
  }

  drawBlueprintWinnerBox(c, d, part, PAD_X, winnerBoxY, leftW, winnerBoxH);

  // Right column: Cyan reticle frame + cover plate OR vector score telemetry schematic
  const capH = 26;
  const frameH = upperH - capH - 6;
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(rightX, topY, rightW, frameH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.2;
  c.strokeRect(rightX, topY, rightW, frameH);
  c.restore();
  drawLBrackets(c, rightX, topY, rightW, frameH, 16, CYAN, 2.6);

  if (hasImage && img) {
    drawFittedPlate(c, img, rightX + 12, topY + 12, rightW - 24, frameH - 24, photo, {
      borderRadius: 4,
      borderColor: CYAN_SOFT,
      borderWidth: 1,
    });
    edDrawLine(c, photo ? 'FIG. 01 — TABLE CAPTURE' : 'FIG. 01 — COVER SPEC', rightX, topY + frameH + 8, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  } else {
    drawScoreTelemetryFallback(c, d, rightX, topY, rightW, frameH);
    edDrawLine(c, 'FIG. 01 — SCORE TELEMETRY', rightX, topY + frameH + 8, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  }

  // 3. Telemetry Table (ZERO winner duplication)
  const lowerBottom = 1294;
  const lowerH = 264;
  const lowerTop = lowerBottom - lowerH;
  const specBottom = topY + upperH;
  let cursorY = specBottom + 28;

  if (hasBoard) {
    const cols = part.twoColumnBoard ? 2 : 1;
    const rowCount = Math.ceil(part.boardRows.length / cols);
    const estTblH = 24 + 38 + rowCount * (rowCount >= 4 ? 42 : 52) + (part.boardOverflow > 0 ? 26 : 0);
    const middleSlack = Math.max(0, lowerTop - specBottom - estTblH);
    cursorY = specBottom + Math.min(72, Math.max(24, Math.round(middleSlack * 0.42)));
    edDrawLine(c, `TELEMETRY // ${part.boardTitle}`, PAD_X, cursorY, edFont(MONO_FONT, 14, 700, false, 0.10), 'left', CYAN);
    cursorY += 24;
    const tblH = drawTelemetryTable(c, d, part, PAD_X, cursorY, CW);
    cursorY += tblH + 18;
  }

  // 4. Lower Split — Field Notes + Audio Log (left) & Title Block (right)
  const blockTop = Math.max(cursorY, lowerTop);
  const blockH = Math.max(190, lowerBottom - blockTop);
  const titleBlockW = 376;
  const lowerGutter = 24;
  const notesW = CW - titleBlockW - lowerGutter; // 568

  const audioH = 76;
  const audioGap = 12;
  const fieldNotesH = Math.max(96, blockH - audioH - audioGap);

  // Field Notes box
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, blockTop, notesW, fieldNotesH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, blockTop, notesW, fieldNotesH);
  c.restore();

  let ny = blockTop + 12;
  ny += edDrawLine(c, 'FIELD NOTES // DISPATCH', PAD_X + 16, ny, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN) + 6;
  if (d.historicalDrama?.trim()) {
    const df = edFit(c, d.historicalDrama.trim(), notesW - 32, edFont(MONO_FONT, 13, 700, false, 0.04), 10);
    ny += edDrawLine(c, edTruncate(c, `★ ${d.historicalDrama.trim()}`, notesW - 32, df), PAD_X + 16, ny, df, 'left', AMBER) + 6;
  }

  const dispAvailH = Math.max(36, blockTop + fieldNotesH - 12 - ny);
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  let dFont = edFont(BODY_FONT, 18, 500);
  let dLines = edWrap(c, dispatchText, notesW - 32, dFont);
  let dM = edMeasureLines(c, dLines, dFont, 1.24);
  while (dM.height > dispAvailH && dFont.size > 12) {
    dFont = { ...dFont, size: dFont.size - 1 };
    dLines = edWrap(c, dispatchText, notesW - 32, dFont);
    dM = edMeasureLines(c, dLines, dFont, 1.22);
  }
  if (dM.height > dispAvailH) {
    const maxL = Math.max(1, Math.floor(dispAvailH / Math.max(15, dM.step)));
    dLines = edWrap(c, dispatchText, notesW - 32, dFont, { maxLines: maxL });
  }
  edDrawLines(c, dLines, PAD_X + 16, ny, dFont, 'left', ICE, 1.22);

  // Audio Log box
  const audioY = blockTop + fieldNotesH + audioGap;
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, audioY, notesW, audioH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, audioY, notesW, audioH);
  c.restore();

  edDrawLine(c, 'AUDIO LOG // SOUNDTRACK', PAD_X + 16, audioY + 12, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  const songText = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || 'UNLISTED';
  const songFont = edFit(c, songText, notesW - 32, edFont(BODY_FONT, 18, 700), 12);
  edDrawLine(c, edTruncate(c, songText, notesW - 32, songFont), PAD_X + 16, audioY + 38, songFont, 'left', ICE);

  // Architectural Title Block (lower right)
  drawTitleBlock(c, d, PAD_X + notesW + lowerGutter, blockTop, titleBlockW, blockH);
}
