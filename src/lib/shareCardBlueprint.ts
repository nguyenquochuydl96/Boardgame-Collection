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
  computeEditorialDensityTier,
  computeMatchVitals,
  drawBlueprintTickScale,
  drawCircularAvatar,
  drawCoverInRect,
  drawDottedLeader,
  drawRunnerAvatar,
  drawScoreWithUnit,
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
  measureScoreWithUnit,
  partitionSharePlayers,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type MatchVitals,
  type PartitionedPlayers,
  type RunnerAvatarMap,
} from './shareCardEditorial';

const NAVY = '#0D243A';
const PANEL = '#102D48';
const PANEL_HEADER = '#143959';
const GRID_MINOR = 'rgba(125, 211, 252, 0.055)';
const GRID_MAJOR = 'rgba(125, 211, 252, 0.14)';
const ICE = '#E0F2FE';
const CYAN = '#38BDF8';
const CYAN_SOFT = 'rgba(56, 189, 248, 0.42)';
const CYAN_MUTED = '#7DD3FC';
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

function drawRule(c: Ink, x1: number, y1: number, x2: number, y2: number, color: string, lineWidth = 1): void {
  c.save();
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = lineWidth;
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
): { padTop: number; padBottom: number } {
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
    if (!winner) return { padTop: 22, padBottom: 22 };
    const radius = 44; // 88px circle -> (44+1.5)*2 = 91 >= 85 test bound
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
      const scoreFont = edFit(c, winner.scoreFormatted, 140, edFont(MONO_FONT, 36, 700), 22);
      const unitFont = edFont(MONO_FONT, Math.round(scoreFont.size * 0.56), 700);
      const sm = measureScoreWithUnit(c, winner.scoreFormatted, 'PTS', scoreFont, unitFont, 8);
      const gapStr = part.heroLeadShort || '';
      const gapFont = edFit(c, gapStr || ' ', Math.max(95, sm.width + 8), edFont(MONO_FONT, 15, 700, false, 0.06), 11);
      const gapW = gapStr ? edWidth(c, gapStr, gapFont) : 0;
      const rightColW = Math.max(sm.width, gapW);
      const dividerX = rightX - rightColW - 18;

      const nameMaxW = Math.max(90, dividerX - tx - 14);
      const nFont = edFit(c, winner.playerName, nameMaxW, edFont(DISPLAY_FONT, 32, 800), 16);
      const dispName = edTruncate(c, winner.playerName, nameMaxW, nFont);
      const lBox = edMeasureBox(c, labelStr, labelFont);
      const nBox = edMeasureBox(c, dispName, nFont);
      const leftH = lBox.height + 6 + nBox.height;
      const leftTop = y + Math.round((h - leftH) / 2);

      edDrawLine(c, edTruncate(c, labelStr, nameMaxW, labelFont), tx, leftTop, labelFont, 'left', AMBER);
      edDrawLine(c, dispName, tx, leftTop + lBox.height + 6, nFont, 'left', ICE);

      drawRule(c, dividerX, y + 18, dividerX, y + h - 18, CYAN_SOFT, 1.2);

      const gBox = gapStr ? edMeasureBox(c, gapStr, gapFont) : { height: 0 };
      const rightH = sm.height + (gapStr ? 6 + gBox.height : 0);
      const rightTop = y + Math.round((h - rightH) / 2);
      drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', rightX, rightTop, scoreFont, unitFont, 'right', AMBER, AMBER, 8);
      if (gapStr) {
        edDrawLine(c, gapStr, rightX, rightTop + sm.height + 6, gapFont, 'right', CYAN);
      }
    } else {
      const tw = Math.max(100, rightX - tx);
      edDrawLine(c, labelStr, tx, y + 20, labelFont, 'left', AMBER);
      const nFont = edFit(c, winner.playerName, tw, edFont(DISPLAY_FONT, 30, 800), 17);
      const nH = edDrawLine(c, edTruncate(c, winner.playerName, tw, nFont), tx, y + 46, nFont, 'left', ICE);
      const mf = edFit(c, part.heroLeadShort, tw, edFont(MONO_FONT, 16, 700), 12);
      edDrawLine(c, edTruncate(c, part.heroLeadShort, tw, mf), tx, y + 46 + nH + 10, mf, 'left', CYAN);
    }
    const vPad = Math.max(14, Math.round((h - radius * 2) / 2));
    return { padTop: vPad, padBottom: vPad };
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    edDrawLine(c, `★ ${part.heroBadge}`, x + pad, y + 14, edFont(MONO_FONT, 14, 700, false, 0.08), 'left', AMBER);
    if (part.heroScoreFormatted) {
      drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - pad, y + 12, edFont(MONO_FONT, 18, 700), edFont(MONO_FONT, 12, 700), 'right', CYAN, CYAN, 6);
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
    return { padTop: 16, padBottom: 16 };
  }

  edDrawLine(c, `★ ${part.heroBadge}`, x + pad, y + 18, edFont(MONO_FONT, 16, 700, false, 0.08), 'left', AMBER);
  if (part.heroScoreFormatted) {
    drawScoreWithUnit(c, part.heroScoreFormatted, 'PTS', x + w - pad, y + 16, edFont(MONO_FONT, 28, 700), edFont(MONO_FONT, 16, 700), 'right', AMBER, AMBER, 7);
  }
  const sub = part.heroLeadText || part.heroWinners.map((wItem) => wItem.playerName).join(', ');
  if (sub) {
    const sf = edFit(c, sub, innerW, edFont(BODY_FONT, 18, 600), 13);
    edDrawLine(c, edTruncate(c, sub, innerW, sf), x + pad, y + h - 38, sf, 'left', ICE);
  }
  return { padTop: 16, padBottom: 16 };
}

function drawMatchMetricsBox(
  c: Ink,
  vitals: MatchVitals,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const headH = 28;
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.fillStyle = PANEL_HEADER;
  c.fillRect(x, y, w, headH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(x, y, w, h);
  c.restore();

  drawRule(c, x, y + headH, x + w, y + headH, CYAN_SOFT, 1);
  edDrawLine(c, 'FIG. 02 // MATCH METRICS', x + 12, y + 7, edFont(MONO_FONT, 12, 700, false, 0.08), 'left', CYAN);

  const items = vitals.blueprintItems.slice(0, 3);
  const bodyY = y + headH;
  const bodyH = Math.max(40, h - headH);
  const cellW = w / 3;
  const lblFont = edFont(MONO_FONT, 11, 700, false, 0.06);
  const lblBox = edMeasureBox(c, 'WIN MODE', lblFont);

  items.forEach((item, idx) => {
    const cx = x + cellW * idx + cellW / 2;
    if (idx > 0) {
      drawRule(c, x + cellW * idx, bodyY + 8, x + cellW * idx, y + h - 8, CYAN_SOFT, 1);
    }
    const valFont = edFit(c, item.value, cellW - 14, edFont(MONO_FONT, 18, 700), 11);
    const valBox = edMeasureBox(c, item.value, valFont);
    const cellContentH = lblBox.height + 6 + valBox.height;
    const cellTop = bodyY + Math.round((bodyH - cellContentH) / 2);

    edDrawLine(c, item.label, cx, cellTop, lblFont, 'center', CYAN_MUTED);
    edDrawLine(c, edTruncate(c, item.value, cellW - 14, valFont), cx, cellTop + lblBox.height + 6, valFont, 'center', idx === 1 ? AMBER : ICE);
  });
}

function drawTelemetryTable(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  rowH: number,
  isSpacious: boolean,
  runnerAvatars?: RunnerAvatarMap
): number {
  const isPoints = d.mode === 'points';
  const cols = part.twoColumnBoard ? 2 : 1;
  const colGap = 20;
  const tblW = cols === 2 ? (w - colGap) / 2 : w;
  const rowCount = Math.ceil(part.boardRows.length / cols);
  const headH = 38;
  const showRatio = !part.twoColumnBoard && isPoints;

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
    const rkColW = cols === 2 ? 48 : 56;
    const ratioColW = showRatio ? 116 : 0;
    const deltaColW = isPoints ? (cols === 2 ? 78 : 92) : 0;
    const scoreColW = isPoints ? (cols === 2 ? 84 : 96) : 112;
    const playerColX = tx + rkColW + 12;

    edDrawLine(c, isPoints ? 'RK' : 'ID', tx + rkColW / 2, y + 10, hf, 'center', CYAN);
    edDrawLine(c, 'PLAYER', playerColX, y + 10, hf, 'left', CYAN);
    if (isPoints) {
      const deltaRightX = tx + tblW - ratioColW - 14;
      const scoreRightX = deltaRightX - deltaColW - 8;
      edDrawLine(c, 'SCORE', scoreRightX, y + 10, hf, 'right', CYAN);
      edDrawLine(c, 'DELTA', deltaRightX, y + 10, hf, 'right', CYAN);
      if (showRatio) {
        edDrawLine(c, 'RATIO', tx + tblW - 14, y + 10, hf, 'right', CYAN);
      }
    } else {
      edDrawLine(c, 'STATUS', tx + tblW - 14, y + 10, hf, 'right', CYAN);
    }

    drawRule(c, tx + rkColW, y, tx + rkColW, y + th, CYAN_SOFT, 1);

    rows.forEach((row, idx) => {
      const ry = y + headH + idx * rowH;
      drawRule(c, tx, ry, tx + tblW, ry, CYAN_SOFT, 1);

      const rkFont = edFont(MONO_FONT, isSpacious ? 17 : 15, 700);
      edDrawLine(c, row.rankText, tx + rkColW / 2, ry + (rowH - rkFont.size * 1.08) / 2, rkFont, 'center', CYAN);

      // Concentric mini runner avatar inside PLAYER cell
      const avatarR = cols === 2 ? Math.min(11, Math.floor((rowH - 12) / 2)) : Math.min(14, Math.floor((rowH - 14) / 2));
      const avatarCx = playerColX + avatarR;
      const avatarCy = ry + rowH / 2;
      const avatarImg = row.playerId ? runnerAvatars?.get(row.playerId) : null;
      drawRunnerAvatar(c, row, avatarImg, avatarCx, avatarCy, avatarR, {
        ringColor: row.isWinner ? AMBER : CYAN,
        ringWidth: 1.5,
        fallbackBg: NAVY,
        textColor: ICE,
      });

      const nameStartX = avatarCx + avatarR + 10;
      let rightReserved = 16;
      let scoreLeftX = tx + tblW;

      if (isPoints) {
        const deltaRightX = tx + tblW - ratioColW - 14;
        const scoreRightX = deltaRightX - deltaColW - 8;

        if (showRatio) {
          const tickW = 78;
          const tickH = 12;
          const tickX = tx + tblW - 14 - tickW;
          const tickY = ry + (rowH - tickH) / 2;
          drawBlueprintTickScale(c, tickX, tickY, tickW, tickH, (row.scorePercentage ?? 50) / 100, row.isWinner ? AMBER : CYAN, CYAN_DIM, 8);
        }

        const deltaStr = row.deltaText && row.deltaText !== '—' ? row.deltaText.replace('-', '−') : '0';
        const dFont = edFont(MONO_FONT, isSpacious ? 17 : 14, 600);
        edDrawLine(c, deltaStr, deltaRightX, ry + (rowH - dFont.size * 1.08) / 2, dFont, 'right', AMBER);

        const sFont = edFont(MONO_FONT, isSpacious ? 21 : 17, 700);
        const scoreStr = row.scoreFormatted ?? '—';
        scoreLeftX = scoreRightX - edWidth(c, scoreStr, sFont);
        edDrawLine(c, scoreStr, scoreRightX, ry + (rowH - sFont.size * 1.08) / 2, sFont, 'right', row.isWinner ? AMBER : ICE);
        rightReserved = ratioColW + deltaColW + scoreColW + 22;
      } else {
        const statusStr = d.mode === 'coop' ? (part.coopWon ? 'SQUAD WIN' : 'SQUAD') : 'PLAYER';
        const stFont = edFont(MONO_FONT, 13, 600);
        edDrawLine(c, statusStr, tx + tblW - 14, ry + (rowH - stFont.size * 1.08) / 2, stFont, 'right', CYAN);
        rightReserved = scoreColW + 16;
      }

      const maxNameW = Math.max(52, tx + tblW - rightReserved - nameStartX - 8);
      const nf = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, isSpacious ? 20 : 17, 600), 12);
      const dispName = edTruncate(c, row.playerName, maxNameW, nf);
      const nameTop = ry + (rowH - nf.size * 1.1) / 2;
      edDrawLine(c, dispName, nameStartX, nameTop, nf, 'left', ICE);

      if (isPoints) {
        const nameEndX = nameStartX + edWidth(c, dispName, nf);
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
    edDrawLine(c, ovStr, x, y + totalH + 6, edFont(MONO_FONT, 13, 600, false, 0.06), 'left', CYAN);
    totalH += 24;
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

  const r1Pad = Math.max(8, Math.round((row1H - 40) / 2));
  edDrawLine(c, 'BOARDGAME VAULT', x + 14, y + r1Pad, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  edDrawLine(c, 'THE TABLE CHRONICLE', x + 14, y + r1Pad + 20, edFont(DISPLAY_FONT, 18, 800), 'left', ICE);

  const labelFont = edFont(MONO_FONT, 11, 700, false, 0.08);
  const valFont = edFont(MONO_FONT, 14, 600);

  const r2Pad = Math.max(8, Math.round((row2H - 36) / 2));
  edDrawLine(c, 'LOCATION', x + 12, y1 + r2Pad, labelFont, 'left', CYAN);
  const locStr = d.locationName || 'HOME TABLE';
  const locFit = edFit(c, locStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, locStr, midX - x - 20, locFit), x + 12, y1 + r2Pad + 18, locFit, 'left', ICE);

  edDrawLine(c, 'DATE', midX + 12, y1 + r2Pad, labelFont, 'left', CYAN);
  const dateFit = edFit(c, d.dateFormatted, x + w - midX - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, d.dateFormatted, x + w - midX - 20, dateFit), midX + 12, y1 + r2Pad + 18, dateFit, 'left', ICE);

  const r3Pad = Math.max(8, Math.round((row3H - 36) / 2));
  edDrawLine(c, 'METRICS', x + 12, y2 + r3Pad, labelFont, 'left', CYAN);
  const metricsStr = [d.durationFormatted, d.playerCountFormatted].filter(Boolean).join(' · ') || 'STANDARD';
  const mFit = edFit(c, metricsStr, midX - x - 20, valFont, 10);
  edDrawLine(c, edTruncate(c, metricsStr, midX - x - 20, mFit), x + 12, y2 + r3Pad + 18, mFit, 'left', ICE);

  edDrawLine(c, 'SCALE', midX + 12, y2 + r3Pad, labelFont, 'left', CYAN);
  edDrawLine(c, 'SPEC 4:5', midX + 12, y2 + r3Pad + 18, valFont, 'left', AMBER);

  const r4H = y + h - y3;
  const r4Pad = Math.max(8, Math.round((r4H - 38) / 2));
  edDrawLine(c, d.ticketSerial, x + 12, y3 + r4Pad, edFont(MONO_FONT, 14, 700), 'left', AMBER);
  edDrawLine(c, d.ticketBarcode, x + 12, y3 + r4Pad + 22, edFont(MONO_FONT, 11, 600), 'left', CYAN);
  const barX = x + Math.round(w * 0.48);
  const barW = w - (barX - x) - 14;
  drawVectorBarcode(c, d.ticketBarcode, barX, y3 + 12, barW, Math.max(20, r4H - 24));
}

/** Style 4: Blueprint (almanac) — 3-Tier Adaptive Blueprint with FIG. 02 Match Metrics & Runner Avatars. */
export function drawBlueprint(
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
  const tier = computeEditorialDensityTier(d, runnerCount);
  const vitals = computeMatchVitals(d);
  const isSpacious = tier === 'rich';
  const showFig2 = tier !== 'compact';
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Navy blueprint base, grid & axis coordinates
  drawBlueprintGridAndFrame(c);

  const baseTop = 54;
  const baseBottom = 1294;
  const totalBudget = baseBottom - baseTop; // 1240

  const rightMaxW = tier === 'compact' ? 356 : 400;
  const gutter = 26;
  const rightRegionX = ED_W - PAD_X - rightMaxW;

  // ==================== PASS 1: ZERO-OFFSET COVER + LEFT FIG. 02 SOLVER ====================
  const maxCoverTarget = hasBoard ? (tier === 'rich' ? 500 : tier === 'balanced' ? 464 : 400) : 548;
  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect;

  if (hasImage && img) {
    imgRect = photo
      ? { x: rightRegionX + 8, y: baseTop + 8, w: rightMaxW - 16, h: maxCoverTarget - 16 }
      : fitCoverBox(img, rightRegionX + 8, baseTop + 8, rightMaxW - 16, maxCoverTarget - 16, { x: 'right', y: 'top' });
    frameRect = { x: imgRect.x - 8, y: imgRect.y - 8, w: imgRect.w + 16, h: imgRect.h + 16 };
  } else {
    frameRect = { x: rightRegionX, y: baseTop, w: rightMaxW, h: maxCoverTarget };
  }

  const leftW = frameRect.x - PAD_X - gutter;
  const capH = 26;
  const rightColTotalH = frameRect.h + 10 + capH;

  const specStr = `SPEC // NO. ${d.playNumber} — ${d.gameTitle.toUpperCase()}`;
  const specFont = edFit(c, specStr, leftW, edFont(MONO_FONT, 15, 700, false, 0.06), 11);
  const specH = edMeasureBox(c, specStr, specFont).height;

  const statusStr = d.calloutBadge ? `${d.calloutBadge.toUpperCase()} // RESOLVED` : 'SESSION RECORD // RESOLVED';
  const statusFont = edFit(c, statusStr, leftW, edFont(MONO_FONT, 14, 700, false, 0.08), 11);
  const statusH = edMeasureBox(c, statusStr, statusFont).height;

  const winnerBoxH = part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)
    ? 130
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 112
    : tier === 'compact'
    ? 120
    : 128;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, tier === 'compact' ? 34 : isSpacious ? 42 : 38, 800);
  let hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, tier === 'compact' ? 18 : 20, 600, true);
  let sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });

  const fig2MinH = showFig2 ? 96 : 0;
  const fig2Gap = showFig2 ? 16 : 0;
  const subToWinMin = 18;

  const measureLeftStack = () => {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    const preWin = specH + 6 + statusH + 12 + hM.height + (sLines.length ? 8 + sM.height : 0) + subToWinMin;
    return { preWin, minTotal: preWin + winnerBoxH + fig2Gap + fig2MinH };
  };

  let leftStack = measureLeftStack();
  while (leftStack.minTotal > Math.max(410, rightColTotalH) && hFont.size > 20) {
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(13, sFont.size - 1) };
    hLines = edWrap(c, rawHeadline, leftW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, leftW, sFont, { maxLines: 2 });
    leftStack = measureLeftStack();
  }

  const upperH = Math.max(leftStack.minTotal, rightColTotalH);

  // Telemetry table measurement
  const cols = part.twoColumnBoard ? 2 : 1;
  const rowCount = hasBoard ? Math.ceil(runnerCount / cols) : 0;
  let rowH = hasBoard
    ? cols === 2
      ? rowCount >= 4 ? 42 : 48
      : isSpacious
      ? rowCount <= 2 ? 68 : 60
      : 54
    : 0;
  const tblHeadH = 38;
  const tblOverflowH = hasBoard && part.boardOverflow > 0 ? 24 : 0;
  const computeTelemetryH = (rH: number) => (hasBoard ? 22 + tblHeadH + rowCount * rH + tblOverflowH : 0);
  let telemetryH = computeTelemetryH(rowH);

  // Content-hugging FIELD NOTES + AUDIO LOG measurement
  const titleBlockW = 376;
  const lowerGutter = 24;
  const notesW = CW - titleBlockW - lowerGutter;
  const audioH = 74;
  const audioGap = 12;
  const fnPadTop = 20;
  const fnPadBottom = 20;
  const fnLabelH = 24;

  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const dramaClean = d.historicalDrama?.trim();
  const dramaH = dramaClean ? 22 : 0;
  let dFont = edFont(BODY_FONT, tier === 'rich' ? 24 : tier === 'balanced' ? 20 : 18, 500);
  let leadRatio = tier === 'rich' ? 1.44 : tier === 'balanced' ? 1.32 : 1.24;
  let dLines = edWrap(c, dispatchText, notesW - 36, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);

  // ==================== PASS 2: VERTICAL DISTRIBUTION SOLVER ====================
  let gap1 = hasBoard ? (tier === 'compact' ? 20 : isSpacious ? 34 : 26) : 0;
  let gap2 = tier === 'compact' ? 20 : isSpacious ? 34 : 26;
  const minTitleBlockH = 224;

  while (
    upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + Math.max(minTitleBlockH, fnPadTop + fnLabelH + dramaH + dM.height + fnPadBottom + audioGap + audioH) > totalBudget &&
    dFont.size > 13
  ) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.18, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, notesW - 36, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  let fieldNotesH = fnPadTop + fnLabelH + dramaH + dM.height + fnPadBottom;
  let lowerH = fieldNotesH + audioGap + audioH;
  if (lowerH < minTitleBlockH) {
    lowerH = minTitleBlockH;
    fieldNotesH = lowerH - audioGap - audioH;
  }

  if (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH > totalBudget) {
    gap1 = hasBoard ? 18 : 0;
    gap2 = 18;
    const availLower = totalBudget - upperH - (hasBoard ? gap1 + telemetryH : 0) - gap2;
    if (lowerH > availLower) {
      lowerH = Math.max(196, availLower);
      fieldNotesH = lowerH - audioGap - audioH;
      const maxCopyH = Math.max(36, fieldNotesH - fnPadTop - fnLabelH - dramaH - fnPadBottom);
      const maxL = Math.max(2, Math.floor(maxCopyH / Math.max(14, dM.step)));
      dLines = edWrap(c, dispatchText, notesW - 36, dFont, { maxLines: maxL });
      dM = edMeasureLines(c, dLines, dFont, leadRatio);
    }
  }

  let slack = totalBudget - (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH);
  if (slack > 20 && isSpacious && dFont.size < 25) {
    const nextFont = { ...dFont, size: 25 };
    const nextLines = edWrap(c, dispatchText, notesW - 36, nextFont);
    const nextM = edMeasureLines(c, nextLines, nextFont, 1.45);
    const nextFnH = fnPadTop + fnLabelH + dramaH + nextM.height + fnPadBottom;
    const nextLowerH = Math.max(minTitleBlockH, nextFnH + audioGap + audioH);
    if (nextLowerH - lowerH <= slack - 8) {
      dFont = nextFont;
      leadRatio = 1.45;
      dLines = nextLines;
      dM = nextM;
      fieldNotesH = nextFnH;
      lowerH = nextLowerH;
      fieldNotesH = lowerH - audioGap - audioH;
      slack = totalBudget - (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH);
    }
  }

  if (slack > 0 && isSpacious && hasBoard && rowH < 78) {
    const extraPerRow = Math.min(78 - rowH, Math.floor((slack * 0.35) / Math.max(1, rowCount)));
    if (extraPerRow > 0) {
      rowH += extraPerRow;
      telemetryH = computeTelemetryH(rowH);
      slack = totalBudget - (upperH + gap1 + telemetryH + gap2 + lowerH);
    }
  }

  let topY = baseTop;
  if (slack > 0) {
    const gapCount = hasBoard ? 2 : 1;
    const perGap = Math.min(8, Math.floor(slack / gapCount));
    if (hasBoard) gap1 = Math.min(42, gap1 + perGap);
    gap2 = Math.min(42, gap2 + perGap);
    slack = totalBudget - (upperH + (hasBoard ? gap1 + telemetryH : 0) + gap2 + lowerH);
    if (slack > 0) {
      topY += Math.round(slack / 2);
    }
  }

  // Re-anchor image & bracket rects onto final topY
  if (hasImage && img && imgRect) {
    imgRect = { ...imgRect, y: topY + 8 };
    frameRect = { x: imgRect.x - 8, y: imgRect.y - 8, w: imgRect.w + 16, h: imgRect.h + 16 };
  } else {
    frameRect = { ...frameRect, y: topY };
  }

  // ==================== 2. DRAW UPPER 2-COLUMN SPEC (+ FIG. 02 FLUSH WITH FIG. 01!) ====================
  let ly = topY;
  ly += edDrawLine(c, edTruncate(c, specStr, leftW, specFont), PAD_X, ly, specFont, 'left', CYAN) + 6;
  ly += edDrawLine(c, edTruncate(c, statusStr, leftW, statusFont), PAD_X, ly, statusFont, 'left', AMBER) + 12;
  ly += edDrawLines(c, hLines, PAD_X, ly, hFont, 'left', ICE, 1.15);
  if (sLines.length) {
    ly += 8;
    ly += edDrawLines(c, sLines, PAD_X, ly, sFont, 'left', CYAN, 1.2);
  }

  const fig1CaptionY = frameRect.y + frameRect.h + 10;
  const fig1CaptionBottom = fig1CaptionY + capH;

  let winnerBoxY: number;
  let actualUpperBottom: number;
  if (showFig2) {
    winnerBoxY = ly + subToWinMin;
    const fig2Y = winnerBoxY + winnerBoxH + fig2Gap;
    const fig2H = Math.max(fig2MinH, fig1CaptionBottom - fig2Y);
    drawMatchMetricsBox(c, vitals, PAD_X, fig2Y, leftW, fig2H);
    actualUpperBottom = Math.max(fig1CaptionBottom, fig2Y + fig2H);
  } else {
    const maxAlignedWinnerY = topY + upperH - winnerBoxH;
    winnerBoxY = Math.min(Math.max(ly + subToWinMin, maxAlignedWinnerY), ly + 36);
    actualUpperBottom = Math.max(winnerBoxY + winnerBoxH, fig1CaptionBottom);
  }

  const winnerPad = drawBlueprintWinnerBox(c, d, part, PAD_X, winnerBoxY, leftW, winnerBoxH);

  // Right column: ZERO-OFFSET 8px L-brackets around imageRect!
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(frameRect.x, frameRect.y, frameRect.w, frameRect.h);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1;
  c.strokeRect(frameRect.x, frameRect.y, frameRect.w, frameRect.h);
  c.restore();
  drawLBrackets(c, frameRect.x, frameRect.y, frameRect.w, frameRect.h, 16, CYAN, 2.8);

  if (hasImage && img && imgRect) {
    drawCoverInRect(c, img, imgRect, photo, {
      borderRadius: 2,
      borderColor: CYAN_SOFT,
      borderWidth: 1,
    });
    edDrawLine(c, photo ? 'FIG. 01 — TABLE CAPTURE' : 'FIG. 01 — COVER SPEC', frameRect.x, fig1CaptionY, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  } else {
    drawScoreTelemetryFallback(c, d, frameRect.x, frameRect.y, frameRect.w, frameRect.h);
    edDrawLine(c, 'FIG. 01 — SCORE TELEMETRY', frameRect.x, fig1CaptionY, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  }

  const sections: LayoutSectionBox[] = [
    { name: 'upperSpec', top: topY, bottom: actualUpperBottom, height: actualUpperBottom - topY },
  ];

  // ==================== 3. DRAW TELEMETRY TABLE ====================
  let cursorY = actualUpperBottom;
  if (hasBoard) {
    const tblTop = cursorY + gap1;
    edDrawLine(c, `TELEMETRY // ${part.boardTitle}`, PAD_X, tblTop, edFont(MONO_FONT, 14, 700, false, 0.10), 'left', CYAN);
    const drawnTblH = drawTelemetryTable(c, d, part, PAD_X, tblTop + 22, CW, rowH, isSpacious, runnerAvatars);
    const tblBottom = tblTop + 22 + drawnTblH;
    sections.push({ name: 'telemetry', top: tblTop, bottom: tblBottom, height: tblBottom - tblTop });
    cursorY = tblBottom;
  }

  // ==================== 4. DRAW FIELD NOTES (+ FOOTER LORE IN RICH TIER) & TITLE BLOCK ====================
  const blockTop = cursorY + gap2;
  const blockBottom = blockTop + lowerH;

  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, blockTop, notesW, fieldNotesH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, blockTop, notesW, fieldNotesH);
  c.restore();

  edDrawLine(c, 'FIELD NOTES // DISPATCH', PAD_X + 18, blockTop + fnPadTop, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  let ny = blockTop + fnPadTop + fnLabelH;
  if (dramaClean) {
    const df = edFit(c, dramaClean, notesW - 36, edFont(MONO_FONT, 14, 700, false, 0.04), 10);
    ny += edDrawLine(c, edTruncate(c, `★ ${dramaClean}`, notesW - 36, df), PAD_X + 18, ny, df, 'left', AMBER) + 6;
  }
  const drawnDispH = edDrawLines(c, dLines, PAD_X + 18, ny, dFont, 'left', ICE, leadRatio);

  let notesContentBottom = ny + drawnDispH;
  const footerLore = tier === 'rich' ? d.footer?.trim() : '';
  const freeBottomRoom = blockTop + fieldNotesH - fnPadBottom - notesContentBottom;
  if (footerLore && freeBottomRoom >= 28) {
    const lf = edFont(BODY_FONT, 14, 500, true);
    const loreStr = `// ${footerLore}`;
    const loreY = blockTop + fieldNotesH - fnPadBottom - 16;
    const lBox = edDrawLine(c, edTruncate(c, loreStr, notesW - 36, lf), PAD_X + 18, loreY, lf, 'left', CYAN_MUTED);
    notesContentBottom = loreY + lBox;
  }

  const actualFnBottomPadding = Math.max(fnPadBottom, Math.round(blockTop + fieldNotesH - notesContentBottom));

  // Audio Log box (bottom flush with Title Block)
  const audioY = blockTop + fieldNotesH + audioGap;
  c.save();
  c.fillStyle = PANEL;
  c.fillRect(PAD_X, audioY, notesW, audioH);
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.4;
  c.strokeRect(PAD_X, audioY, notesW, audioH);
  c.restore();

  edDrawLine(c, 'AUDIO LOG // SOUNDTRACK', PAD_X + 18, audioY + 12, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  const songText = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || 'UNLISTED';
  const songFont = edFit(c, songText, notesW - 36, edFont(BODY_FONT, isSpacious ? 20 : 18, 700), 12);
  edDrawLine(c, edTruncate(c, songText, notesW - 36, songFont), PAD_X + 18, audioY + 38, songFont, 'left', ICE);

  drawTitleBlock(c, d, PAD_X + notesW + lowerGutter, blockTop, titleBlockW, lowerH);
  sections.push({ name: 'lowerSplit', top: blockTop, bottom: blockBottom, height: lowerH });

  return buildLayoutMetrics(
    sections,
    {
      winnerCard: winnerPad,
      fieldNotes: { padTop: fnPadTop, padBottom: actualFnBottomPadding },
    },
    imgRect
      ? {
          imageRect: imgRect,
          frameRect,
          leftColTop: topY,
          leftColBottom: winnerBoxY + winnerBoxH,
          rightColTop: frameRect.y,
          rightColBottom: frameRect.y + frameRect.h,
        }
      : undefined
  );
}
