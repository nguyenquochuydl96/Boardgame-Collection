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
  drawBlueprintTickScale,
  drawCircularAvatar,
  drawDottedLeader,
  drawFittedPlate,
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
  partitionSharePlayers,
  type AdaptiveLayoutMetrics,
  type LayoutSectionBox,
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
const CYAN_DIM = 'rgba(56, 189, 248, 0.18)';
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
  c.lineWidth = 1;
  c.strokeRect(36, 36, ED_W - 72, ED_H - 72);
  c.restore();

  drawCrosshair(c, fx, fy, 8, CYAN);
  drawCrosshair(c, fx + fw, fy, 8, CYAN);
  drawCrosshair(c, fx, fy + fh, 8, CYAN);
  drawCrosshair(c, fx + fw, fy + fh, 8, CYAN);

  const axisFont = edFont(MONO_FONT, 13, 600, false, 0.08);
  ['A', 'B', 'C', 'D'].forEach((label, idx) => {
    edDrawLine(c, label, fx + (fw / 4) * (idx + 0.5), 7, axisFont, 'center', CYAN);
  });
  ['01', '02', '03', '04', '05'].forEach((label, idx) => {
    edDrawLine(c, label, 14, fy + (fh / 5) * (idx + 0.5) - 7, axisFont, 'center', CYAN);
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
    const barH = Math.min(26, barSlot * 0.54);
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
  h: number,
  isSpacious: boolean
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
    const radius = isSpacious ? 48 : 44; // 88..96px -> passes >= 85 cameo test bound
    const cx = x + pad + radius + 4;
    const cy = y + h / 2;
    drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
      ringColor: AMBER,
      ringWidth: 3,
      bgColor: NAVY,
      textColor: AMBER,
    });

    const tx = cx + radius + 16;
    const rightX = x + w - pad;
    const labelStr = d.winnerGameStreak && d.winnerGameStreak >= 2
      ? `★ WINNER // ${d.winnerGameStreak}X STREAK`
      : '★ WINNER';
    const labelFont = edFont(MONO_FONT, 13, 700, false, 0.08);

    if (d.mode === 'points' && winner.scoreFormatted) {
      const scoreStr = `${winner.scoreFormatted} PTS`;
      const maxScoreW = Math.round(w * 0.34);
      const scoreFont = edFit(c, scoreStr, maxScoreW, edFont(MONO_FONT, isSpacious ? 36 : 30, 700), 20);
      const scoreW = edWidth(c, scoreStr, scoreFont);
      const gapStr = part.heroLeadShort || '';
      const gapFont = edFit(c, gapStr || ' ', Math.max(90, scoreW + 8), edFont(MONO_FONT, 15, 700, false, 0.06), 11);
      const gapW = gapStr ? edWidth(c, gapStr, gapFont) : 0;
      const rightColW = Math.max(scoreW, gapW);
      const dividerX = rightX - rightColW - 20;

      // Left column: ★ WINNER + bold Name
      const nameMaxW = Math.max(90, dividerX - tx - 14);
      const nFont = edFit(c, winner.playerName, nameMaxW, edFont(DISPLAY_FONT, isSpacious ? 32 : 27, 800), 16);
      const dispName = edTruncate(c, winner.playerName, nameMaxW, nFont);
      const lBox = edMeasureBox(c, labelStr, labelFont);
      const nBox = edMeasureBox(c, dispName, nFont);
      const leftH = lBox.height + 8 + nBox.height;
      const leftTop = y + Math.max(14, (h - leftH) / 2);

      edDrawLine(c, edTruncate(c, labelStr, nameMaxW, labelFont), tx, leftTop, labelFont, 'left', AMBER);
      edDrawLine(c, dispName, tx, leftTop + lBox.height + 8, nFont, 'left', ICE);

      // Vertical cyan-soft separator
      drawRule(c, dividerX, y + 20, dividerX, y + h - 20, CYAN_SOFT, 1.2);

      // Right column: Large Amber Score + Cyan Gap Badge
      const sBox = edMeasureBox(c, scoreStr, scoreFont);
      const gBox = gapStr ? edMeasureBox(c, gapStr, gapFont) : { height: 0 };
      const rightH = sBox.height + (gapStr ? 8 + gBox.height : 0);
      const rightTop = y + Math.max(14, (h - rightH) / 2);

      edDrawLine(c, scoreStr, rightX, rightTop, scoreFont, 'right', AMBER);
      if (gapStr) {
        edDrawLine(c, gapStr, rightX, rightTop + sBox.height + 8, gapFont, 'right', CYAN);
      }
    } else {
      const tw = Math.max(100, rightX - tx);
      edDrawLine(c, labelStr, tx, y + 20, labelFont, 'left', AMBER);
      const nFont = edFit(c, winner.playerName, tw, edFont(DISPLAY_FONT, 30, 800), 17);
      const nH = edDrawLine(c, edTruncate(c, winner.playerName, tw, nFont), tx, y + 46, nFont, 'left', ICE);
      const mf = edFit(c, part.heroLeadShort, tw, edFont(MONO_FONT, 16, 700), 12);
      edDrawLine(c, edTruncate(c, part.heroLeadShort, tw, mf), tx, y + 46 + nH + 10, mf, 'left', CYAN);
    }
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
  const sub = part.heroLeadText || part.heroWinners.map((wItem) => wItem.playerName).join(', ');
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
  w: number,
  rowH: number,
  isSpacious: boolean
): number {
  const isPoints = d.mode === 'points';
  const cols = part.twoColumnBoard ? 2 : 1;
  const colGap = 20;
  const tblW = cols === 2 ? (w - colGap) / 2 : w;
  const rowCount = Math.ceil(part.boardRows.length / cols);
  const headH = 40;
  const showTicks = !part.twoColumnBoard && isPoints;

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
    const rkColW = 58;
    const deltaColW = isPoints ? (showTicks ? 174 : 92) : 0;
    const scoreColW = isPoints ? 96 : 112;
    const playerColX = tx + rkColW + 14;

    edDrawLine(c, isPoints ? 'RK' : 'ID', tx + rkColW / 2, y + 11, hf, 'center', CYAN);
    edDrawLine(c, 'PLAYER', playerColX, y + 11, hf, 'left', CYAN);
    if (isPoints) {
      edDrawLine(c, 'SCORE', tx + tblW - deltaColW - 18, y + 11, hf, 'right', CYAN);
      edDrawLine(c, showTicks ? 'DELTA // SCALE' : 'DELTA', tx + tblW - 14, y + 11, hf, 'right', CYAN);
    } else {
      edDrawLine(c, 'STATUS', tx + tblW - 14, y + 11, hf, 'right', CYAN);
    }

    drawRule(c, tx + rkColW, y, tx + rkColW, y + th, CYAN_SOFT, 1);

    rows.forEach((row, idx) => {
      const ry = y + headH + idx * rowH;
      drawRule(c, tx, ry, tx + tblW, ry, CYAN_SOFT, 1);

      const rkFont = edFont(MONO_FONT, isSpacious ? 18 : 16, 700);
      edDrawLine(c, row.rankText, tx + rkColW / 2, ry + (rowH - rkFont.size * 1.08) / 2, rkFont, 'center', CYAN);

      let rightReserved = 16;
      let scoreLeftX = tx + tblW;

      if (isPoints) {
        const deltaStr = row.deltaText && row.deltaText !== '—' ? row.deltaText.replace('-', '−') : '0';
        const dFont = edFont(MONO_FONT, isSpacious ? 17 : 15, 600);
        if (showTicks) {
          const tickW = 72;
          const tickH = 12;
          const tickX = tx + tblW - 14 - tickW;
          const tickY = ry + (rowH - tickH) / 2;
          const ratio = (row.scorePercentage ?? 50) / 100;
          drawBlueprintTickScale(c, tickX, tickY, tickW, tickH, ratio, row.isWinner ? AMBER : CYAN, CYAN_DIM, 8);
          edDrawLine(c, deltaStr, tickX - 12, ry + (rowH - dFont.size * 1.08) / 2, dFont, 'right', AMBER);
        } else {
          edDrawLine(c, deltaStr, tx + tblW - 14, ry + (rowH - dFont.size * 1.08) / 2, dFont, 'right', AMBER);
        }

        const sFont = edFont(MONO_FONT, isSpacious ? 22 : 18, 700);
        const scoreStr = row.scoreFormatted ?? '—';
        const scoreRightX = tx + tblW - deltaColW - 18;
        scoreLeftX = scoreRightX - edWidth(c, scoreStr, sFont);
        edDrawLine(c, scoreStr, scoreRightX, ry + (rowH - sFont.size * 1.08) / 2, sFont, 'right', row.isWinner ? AMBER : ICE);
        rightReserved = deltaColW + scoreColW + 20;
      } else {
        const statusStr = d.mode === 'coop' ? (part.coopWon ? 'SQUAD WIN' : 'SQUAD') : 'PLAYER';
        const stFont = edFont(MONO_FONT, 14, 600);
        edDrawLine(c, statusStr, tx + tblW - 14, ry + (rowH - stFont.size * 1.08) / 2, stFont, 'right', CYAN);
        rightReserved = scoreColW + 16;
      }

      const maxNameW = Math.max(60, tblW - rkColW - 22 - rightReserved);
      const nf = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, isSpacious ? 21 : 18, 600), 13);
      const dispName = edTruncate(c, row.playerName, maxNameW, nf);
      const nameTop = ry + (rowH - nf.size * 1.1) / 2;
      edDrawLine(c, dispName, playerColX, nameTop, nf, 'left', ICE);

      if (isPoints) {
        const nameEndX = playerColX + edWidth(c, dispName, nf);
        drawDottedLeader(c, nameEndX, scoreLeftX, nameTop + nf.size * 0.72, CYAN_SOFT, 11, 1.4);
      }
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

  const row1H = Math.round(h * 0.24);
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

  edDrawLine(c, 'BOARDGAME VAULT', x + 14, y + Math.max(8, (row1H - 42) / 2), edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  edDrawLine(c, 'THE TABLE CHRONICLE', x + 14, y + Math.max(28, (row1H - 42) / 2 + 22), edFont(DISPLAY_FONT, 18, 800), 'left', ICE);

  const labelFont = edFont(MONO_FONT, 11, 700, false, 0.08);
  const valFont = edFont(MONO_FONT, 14, 600);

  const r2Pad = Math.max(8, (row2H - 38) / 2);
  edDrawLine(c, 'LOCATION', x + 12, y1 + r2Pad, labelFont, 'left', CYAN);
  const locStr = d.locationName || 'HOME TABLE';
  const locFit = edFit(c, locStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, locStr, midX - x - 20, locFit), x + 12, y1 + r2Pad + 19, locFit, 'left', ICE);

  edDrawLine(c, 'DATE', midX + 12, y1 + r2Pad, labelFont, 'left', CYAN);
  const dateFit = edFit(c, d.dateFormatted, x + w - midX - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, d.dateFormatted, x + w - midX - 20, dateFit), midX + 12, y1 + r2Pad + 19, dateFit, 'left', ICE);

  const r3Pad = Math.max(8, (row3H - 38) / 2);
  edDrawLine(c, 'METRICS', x + 12, y2 + r3Pad, labelFont, 'left', CYAN);
  const metricsStr = [d.durationFormatted, d.playerCountFormatted].filter(Boolean).join(' · ') || 'STANDARD';
  const mFit = edFit(c, metricsStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, metricsStr, midX - x - 20, mFit), x + 12, y2 + r3Pad + 19, mFit, 'left', ICE);

  edDrawLine(c, 'SCALE', midX + 12, y2 + r3Pad, labelFont, 'left', CYAN);
  edDrawLine(c, 'SPEC 4:5', midX + 12, y2 + r3Pad + 19, valFont, 'left', AMBER);

  const r4H = y + h - y3;
  edDrawLine(c, d.ticketSerial, x + 12, y3 + Math.max(10, (r4H - 38) / 2), edFont(MONO_FONT, 14, 700), 'left', AMBER);
  edDrawLine(c, d.ticketBarcode, x + 12, y + h - Math.max(20, (r4H - 38) / 2 + 14), edFont(MONO_FONT, 11, 600), 'left', CYAN);
  const barX = x + Math.round(w * 0.48);
  const barW = w - (barX - x) - 14;
  drawVectorBarcode(c, d.ticketBarcode, barX, y3 + 12, barW, Math.max(22, r4H - 24));
}

/** Style 4: Blueprint (almanac) — 2-Pass Adaptive Technical Engineering Blueprint (#0D243A + #38BDF8 + #FBBF24). */
export function drawBlueprint(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): AdaptiveLayoutMetrics {
  const part = partitionSharePlayers(d, cameos);
  const isSpacious = part.boardRows.length <= 3;
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Navy blueprint base, grid & axis coordinates
  drawBlueprintGridAndFrame(c);

  const topY = 56;
  const lowerBottom = 1294;
  const totalInnerH = lowerBottom - topY; // 1238

  const rightW = isSpacious ? 388 : 368;
  const gutter = 28;
  const leftW = CW - rightW - gutter; // 552 spacious / 572 compact
  const rightX = PAD_X + leftW + gutter;

  // ==================== PASS 1: MEASURE LEFT SPEC, TELEMETRY, LOWER NOTES ====================
  const specStr = `SPEC // NO. ${d.playNumber} — ${d.gameTitle.toUpperCase()}`;
  const specFont = edFit(c, specStr, leftW, edFont(MONO_FONT, 15, 700, false, 0.06), 11);
  const specH = edMeasureBox(c, specStr, specFont).height;

  const statusStr = d.calloutBadge ? `${d.calloutBadge.toUpperCase()} // RESOLVED` : 'SESSION RECORD // RESOLVED';
  const statusFont = edFit(c, statusStr, leftW, edFont(MONO_FONT, 14, 700, false, 0.08), 11);
  const statusH = edMeasureBox(c, statusStr, statusFont).height;

  const winnerBoxH = part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)
    ? 138
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 116
    : isSpacious ? 162 : 144;
  const subheadToWinnerGap = 26; // Tightly anchored to subhead (never floats!)

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, isSpacious ? 42 : 36, 800);
  let hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, isSpacious ? 21 : 19, 600, true);
  let sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });

  const measureLeftStackH = () => {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    return specH + 8 + statusH + 12 + hM.height + (sLines.length ? 8 + sM.height : 0) + subheadToWinnerGap + winnerBoxH;
  };
  let leftStackH = measureLeftStackH();
  while (leftStackH > 470 && hFont.size > 20) {
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(13, sFont.size - 1) };
    hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });
    leftStackH = measureLeftStackH();
  }

  // Telemetry measurement
  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(part.boardRows.length / cols) : 0;
  let rowH = hasBoard
    ? isSpacious
      ? rowCount <= 2 ? 68 : 58
      : rowCount >= 4 ? 44 : 50
    : 0;
  const tblHeadH = 40;
  const tblOverflowH = hasBoard && part.boardOverflow > 0 ? 26 : 0;
  const computeTelemetryH = (rH: number) => (hasBoard ? 24 + tblHeadH + rowCount * rH + tblOverflowH : 0);
  let telemetryH = computeTelemetryH(rowH);

  // Lower Split measurement
  const titleBlockW = 376;
  const lowerGutter = 24;
  const notesW = CW - titleBlockW - lowerGutter; // 568
  const audioH = isSpacious ? 84 : 74;
  const audioGap = 12;

  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const dramaClean = d.historicalDrama?.trim();
  const dramaH = dramaClean ? 24 : 0;
  let dFont = edFont(BODY_FONT, isSpacious ? 24 : 19, 500);
  let leadRatio = isSpacious ? 1.38 : 1.26;
  let dLines = edWrap(c, dispatchText, notesW - 36, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);

  // ==================== PASS 2: FLEX ALLOCATION ====================
  let gap1 = hasBoard ? (isSpacious ? 36 : 26) : 0; // upper -> telemetry
  let gap2 = isSpacious ? 36 : 26; // telemetry/upper -> lower

  const upperMin = Math.max(430, leftStackH);
  const upperMax = hasBoard ? (isSpacious ? 580 : 510) : 640;
  const lowerMin = isSpacious ? 286 : 244;
  const lowerMax = isSpacious ? 390 : 320;

  while (
    upperMin + (hasBoard ? gap1 + telemetryH : 0) + gap2 + Math.max(lowerMin, 56 + dramaH + dM.height + audioGap + audioH) > totalInnerH &&
    dFont.size > 13
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.20, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, notesW - 36, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let fieldNotesH = Math.max(lowerMin - audioH - audioGap, 56 + dramaH + dM.height);
  let lowerH = fieldNotesH + audioGap + audioH;

  let upperH = Math.min(upperMax, Math.max(upperMin, totalInnerH - (hasBoard ? gap1 + telemetryH : 0) - gap2 - lowerH));

  if (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH > totalInnerH) {
    gap1 = hasBoard ? 20 : 0;
    gap2 = 20;
    const availForUpperLower = totalInnerH - (hasBoard ? gap1 + telemetryH : 0) - gap2;
    upperH = Math.max(upperMin, Math.min(upperH, Math.round(availForUpperLower * 0.64)));
    lowerH = Math.max(196, availForUpperLower - upperH);
    fieldNotesH = Math.max(110, lowerH - audioH - audioGap);
    const maxCopyH = Math.max(36, fieldNotesH - 44 - dramaH);
    if (dM.height > maxCopyH) {
      const maxL = Math.max(2, Math.floor(maxCopyH / Math.max(15, dM.step)));
      dLines = edWrap(c, dispatchText, notesW - 36, dFont, { maxLines: maxL });
      dM = edMeasureLines(c, dLines, dFont, leadRatio);
    }
  }

  // Eliminate any middle grid void: fill leftover slack cleanly into row height, lowerH, upperH, and gaps (maxGap <= 42)
  let slack = totalInnerH - (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH);
  if (slack > 0 && isSpacious && hasBoard) {
    const rowMax = rowCount <= 2 ? 78 : 68;
    const extraPerRow = Math.min(rowMax - rowH, Math.floor(slack / Math.max(1, rowCount)));
    if (extraPerRow > 0) {
      rowH += extraPerRow;
      telemetryH = computeTelemetryH(rowH);
      slack = totalInnerH - (upperH + gap1 + telemetryH + gap2 + lowerH);
    }
  }
  if (slack > 0) {
    const growUpper = Math.min(upperMax - upperH, Math.round(slack * 0.45));
    upperH += Math.max(0, growUpper);
    slack -= Math.max(0, growUpper);

    const growLower = Math.min(lowerMax - lowerH, slack);
    if (growLower > 0) {
      lowerH += growLower;
      fieldNotesH = lowerH - audioH - audioGap;
      slack -= growLower;
    }

    if (slack > 0) {
      const addGap = Math.min(8, Math.floor(slack / (hasBoard ? 2 : 1)));
      if (hasBoard) gap1 = Math.min(44, gap1 + addGap);
      gap2 = Math.min(44, gap2 + addGap);
      slack = totalInnerH - (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH);
      if (slack > 0) {
        lowerH += slack;
        fieldNotesH = lowerH - audioH - audioGap;
      }
    }
  }

  // ==================== 2. DRAW UPPER 2-COLUMN SPEC ====================
  let ly = topY + Math.max(0, Math.round((upperH - leftStackH) * 0.35));
  ly += edDrawLine(c, edTruncate(c, specStr, leftW, specFont), PAD_X, ly, specFont, 'left', CYAN) + 8;
  ly += edDrawLine(c, edTruncate(c, statusStr, leftW, statusFont), PAD_X, ly, statusFont, 'left', AMBER) + 12;

  // Re-fit headline inside actual budget above Winner Box if needed
  ly += edDrawLines(c, hLines, PAD_X, ly, hFont, 'left', ICE, 1.15);
  if (sLines.length) {
    ly += 8;
    ly += edDrawLines(c, sLines, PAD_X, ly, sFont, 'left', CYAN, 1.2);
  }
  const winnerBoxY = Math.min(topY + upperH - winnerBoxH, ly + subheadToWinnerGap);
  drawBlueprintWinnerBox(c, d, part, PAD_X, winnerBoxY, leftW, winnerBoxH, isSpacious);

  // Right column: Cyan reticle frame + Cover Spec OR Telemetry distribution chart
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

  const upperBottom = topY + upperH;
  const sections: LayoutSectionBox[] = [
    { name: 'upperSpec', top: topY, bottom: upperBottom, height: upperH },
  ];

  // ==================== 3. DRAW TELEMETRY TABLE ====================
  let cursorY = upperBottom;
  if (hasBoard) {
    const tblTop = cursorY + gap1;
    edDrawLine(c, `TELEMETRY // ${part.boardTitle}`, PAD_X, tblTop, edFont(MONO_FONT, 14, 700, false, 0.10), 'left', CYAN);
    const drawnTblH = drawTelemetryTable(c, d, part, PAD_X, tblTop + 24, CW, rowH, isSpacious);
    const tblBottom = tblTop + 24 + drawnTblH;
    sections.push({ name: 'telemetry', top: tblTop, bottom: tblBottom, height: tblBottom - tblTop });
    cursorY = tblBottom;
  }

  // ==================== 4. DRAW LOWER SPLIT (FLUSH AT y = 1294) ====================
  const blockTop = cursorY + gap2;
  const blockH = lowerBottom - blockTop;
  const actualFieldNotesH = blockH - audioH - audioGap;

  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, blockTop, notesW, actualFieldNotesH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, blockTop, notesW, actualFieldNotesH);
  c.restore();

  edDrawLine(c, 'FIELD NOTES // DISPATCH', PAD_X + 18, blockTop + 14, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  let ny = blockTop + 40;
  if (dramaClean) {
    const df = edFit(c, dramaClean, notesW - 36, edFont(MONO_FONT, 14, 700, false, 0.04), 10);
    ny += edDrawLine(c, edTruncate(c, `★ ${dramaClean}`, notesW - 36, df), PAD_X + 18, ny, df, 'left', AMBER) + 8;
  }
  const availNotesCopyH = Math.max(36, blockTop + actualFieldNotesH - 16 - ny);
  const copyTop = ny + Math.max(0, (availNotesCopyH - dM.height) * 0.4);
  edDrawLines(c, dLines, PAD_X + 18, copyTop, dFont, 'left', ICE, leadRatio);

  // Audio Log box (aligned flush to bottom)
  const audioY = blockTop + actualFieldNotesH + audioGap;
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, audioY, notesW, audioH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, audioY, notesW, audioH);
  c.restore();

  edDrawLine(c, 'AUDIO LOG // SOUNDTRACK', PAD_X + 18, audioY + 14, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  const songText = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || 'UNLISTED';
  const songFont = edFit(c, songText, notesW - 36, edFont(BODY_FONT, isSpacious ? 20 : 18, 700), 12);
  edDrawLine(c, edTruncate(c, songText, notesW - 36, songFont), PAD_X + 18, audioY + (isSpacious ? 44 : 40), songFont, 'left', ICE);

  // Architectural Title Block (exact flush at bottom = 1294)
  drawTitleBlock(c, d, PAD_X + notesW + lowerGutter, blockTop, titleBlockW, blockH);

  sections.push({ name: 'lowerSplit', top: blockTop, bottom: lowerBottom, height: blockH });
  return buildLayoutMetrics(sections);
}
