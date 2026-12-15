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
  computeMatchVitals,
  drawAudioWaveform,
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
  pickDispatchTypography,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type LayoutSectionBox,
  type PartitionedPlayers,
  type RunnerAvatarMap,
  type WinnerHeroInput,
} from './shareCardEditorial';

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
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.save();
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.2;
  c.strokeRect(x, y, w, h);
  c.restore();

  edDrawLine(c, 'TELEMETRY // SCORE DISTRIBUTION', x + 16, y + 16, edFont(MONO_FONT, 13, 700, false, 0.06), 'left', CYAN);
  const rows = (d.leaderboard ?? []).slice(0, 6);
  const chartX = x + 18;
  const chartW = w - 36;
  const chartTop = y + 52;
  const chartH = h - 76;

  if (d.mode === 'points' && rows.length > 0) {
    const scores = rows.map((r) => Math.max(0, r.score));
    const maxScore = Math.max(1, ...scores);
    const barSlot = chartH / Math.max(1, rows.length);
    const barH = Math.min(26, barSlot * 0.52);
    rows.forEach((row, idx) => {
      const ry = chartTop + idx * barSlot;
      const label = `${row.rank}. ${row.playerName}`;
      const lf = edFont(MONO_FONT, 14, 600);
      edDrawLine(c, edTruncate(c, label, chartW * 0.65, lf), chartX, ry, lf, 'left', row.isWinner ? AMBER : ICE);
      edDrawLine(c, row.scoreFormatted, chartX + chartW, ry, lf, 'right', row.isWinner ? AMBER : CYAN);

      const barY = ry + 20;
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
}

function drawAvatarCrosshairs(c: Ink, cx: number, cy: number, r: number, color: string): void {
  const tickIn = r + 3;
  const tickOut = r + 10;
  drawRule(c, cx, cy - tickOut, cx, cy - tickIn, color, 1.8);
  drawRule(c, cx, cy + tickIn, cx, cy + tickOut, color, 1.8);
  drawRule(c, cx - tickOut, cy, cx - tickIn, cy, color, 1.8);
  drawRule(c, cx + tickIn, cy, cx + tickOut, cy, color, 1.8);
}

function drawBlueprintReticle(
  c: Ink,
  cx: number,
  cy: number,
  avatarR: number,
  reticleR: number,
  wingHalfW: number,
  color: string,
  dimColor: string
): void {
  c.save();
  // Outer dashed targeting ring via segmented arcs (100% compatible with Canvas & mock ctx bounds)
  const segments = 24;
  c.strokeStyle = dimColor;
  c.lineWidth = 1.4;
  for (let i = 0; i < segments; i += 2) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    c.beginPath();
    c.arc(cx, cy, reticleR, a0, a1);
    c.stroke();
  }
  c.restore();

  // Orthogonal CAD crosshairs at 0/90/180/270 deg + side calibration wings
  const tickIn = avatarR + 4;
  const tickOut = reticleR + 7;
  drawRule(c, cx, cy - tickOut, cx, cy - tickIn, color, 1.8);
  drawRule(c, cx, cy + tickIn, cx, cy + tickOut, color, 1.8);
  drawRule(c, cx - wingHalfW, cy, cx - tickIn, cy, color, 1.6);
  drawRule(c, cx + tickIn, cy, cx + wingHalfW, cy, color, 1.6);
  // End calibration stops on horizontal wings
  drawRule(c, cx - wingHalfW, cy - 5, cx - wingHalfW, cy + 5, dimColor, 1.4);
  drawRule(c, cx + wingHalfW, cy - 5, cx + wingHalfW, cy + 5, dimColor, 1.4);

  // 4 diagonal 45-deg degree ticks
  for (const angle of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    drawRule(
      c,
      cx + cos * (reticleR - 5),
      cy + sin * (reticleR - 5),
      cx + cos * (reticleR + 5),
      cy + sin * (reticleR + 5),
      color,
      1.4
    );
  }
}

function drawCenteredBlueprintWinnerBox(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number,
  gapToRunners?: number
): WinnerHeroInput {
  const cx = x + Math.round(w / 2);

  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.save();
  c.strokeStyle = 'rgba(251, 191, 36, 0.36)';
  c.lineWidth = 1.2;
  c.strokeRect(x, y, w, h);
  c.restore();
  drawLBrackets(c, x, y, w, h, 14, AMBER, 3);

  const labelFont = edFont(MONO_FONT, h >= 390 ? 16 : 13, 700, false, 0.10);

  if (part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1)) {
    const winner = part.heroWinners[0];
    const scale = Math.max(0.56, Math.min(1, (h - 24) / 422));
    const tagText = d.mode === 'win_only' ? '★ WINNER // VERIFIED' : '★ WINNER // RANK 01';
    const tagBox = edMeasureBox(c, tagText, labelFont);
    const avatarR = Math.max(44, Math.round(86 * scale)); // 172px >= 160 on 3p; >= 88px >= 85 on compact
    const reticleExtra = Math.round(21 * scale);
    const reticleR = avatarR + reticleExtra; // ~214px outer dia on 3p
    const wingHalfW = Math.min(Math.round((w - 32) / 2), reticleR + Math.round(48 * scale));

    const nameStr = winner.playerName.normalize('NFC');
    const nameFont = edFit(c, nameStr, w - 32, edFont(DISPLAY_FONT, Math.round(45 * scale), 800), 16);
    const dispName = edTruncate(c, nameStr, w - 32, nameFont);
    const nameBox = edMeasureBox(c, dispName, nameFont);

    const hasScore = winner.scoreFormatted !== undefined;
    let scoreSize = hasScore ? Math.max(38, Math.round(84 * scale)) : 0;
    const unitSize = Math.max(14, Math.round(24 * scale));
    let scoreH = 0;
    let totalScoreW = 0;
    if (hasScore && winner.scoreFormatted !== undefined) {
      let sm = measureScoreWithUnit(
        c,
        winner.scoreFormatted,
        'PTS',
        edFont(MONO_FONT, scoreSize, 900),
        edFont(MONO_FONT, unitSize, 700, false, 0.08),
        8
      );
      while (sm.width > w - 32 && scoreSize > 32) {
        scoreSize -= 2;
        sm = measureScoreWithUnit(
          c,
          winner.scoreFormatted,
          'PTS',
          edFont(MONO_FONT, scoreSize, 900),
          edFont(MONO_FONT, unitSize, 700, false, 0.08),
          8
        );
      }
      scoreH = Math.round(scoreSize * 1.02);
      totalScoreW = sm.width;
    }

    const gapText = part.heroLeadShort ? `▲ ${part.heroLeadShort.toUpperCase()}` : '';
    const gapFont = edFit(c, gapText || ' ', w - 56, edFont(MONO_FONT, Math.max(12, Math.round(16 * scale)), 700, false, 0.04), 10);
    const pillW = gapText ? Math.min(w - 32, edWidth(c, gapText, gapFont) + 26) : 0;
    const pillH = gapText ? Math.max(24, Math.round(30 * scale)) : 0;

    const gapAfterTag = reticleExtra + 6;
    const gapAfterAvatar = reticleExtra + 6;
    const gapAfterName = hasScore ? 4 : 0;
    const gapBeforeLead = gapText ? Math.max(6, Math.round(10 * scale)) : 0;
    const totalContentH =
      tagBox.height + gapAfterTag + avatarR * 2 + gapAfterAvatar + nameBox.height + gapAfterName + scoreH + gapBeforeLead + pillH;

    let cyCursor = y + Math.max(12, Math.round((h - totalContentH) / 2));
    edDrawLine(c, tagText, cx, cyCursor, labelFont, 'center', AMBER);
    cyCursor += tagBox.height + gapAfterTag;

    const avCy = cyCursor + avatarR;
    drawBlueprintReticle(c, cx, avCy, avatarR, reticleR, wingHalfW, CYAN, CYAN_SOFT);
    drawCircularAvatar(c, winner.cameo, cx, avCy, avatarR, {
      ringColor: AMBER,
      ringWidth: 3.4,
      bgColor: '#1D4ED8',
      textColor: ICE,
    });
    cyCursor += avatarR * 2 + gapAfterAvatar;

    edDrawLine(c, dispName, cx, cyCursor, nameFont, 'center', '#FFFFFF');
    cyCursor += nameBox.height;

    if (hasScore && winner.scoreFormatted !== undefined) {
      cyCursor += gapAfterName;
      drawScoreWithUnit(
        c,
        winner.scoreFormatted,
        'PTS',
        cx,
        cyCursor,
        edFont(MONO_FONT, scoreSize, 900),
        edFont(MONO_FONT, unitSize, 700, false, 0.08),
        'center',
        AMBER,
        CYAN_MUTED,
        8
      );
      cyCursor += scoreH;
    }

    if (gapText) {
      cyCursor += gapBeforeLead;
      c.fillStyle = 'rgba(56, 189, 248, 0.12)';
      c.fillRect(cx - pillW / 2, cyCursor, pillW, pillH);
      c.save();
      c.strokeStyle = CYAN;
      c.lineWidth = 1.1;
      c.strokeRect(cx - pillW / 2, cyCursor, pillW, pillH);
      c.restore();
      const gb = edMeasureBox(c, gapText, gapFont);
      edDrawLine(c, edTruncate(c, gapText, pillW - 16, gapFont), cx, cyCursor + Math.round((pillH - gb.height) / 2), gapFont, 'center', ICE);
    }

    const contentWidth = Math.max(wingHalfW * 2, totalScoreW, nameBox.width, pillW, tagBox.width);
    return {
      avatarDiameter: avatarR * 2,
      scoreFontSize: scoreSize,
      contentWidth,
      contentHeight: totalContentH,
      boxWidth: w,
      boxHeight: h,
      gapToRunners,
    };
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const pair = part.heroWinners.slice(0, 2);
    const colW = Math.floor((w - 28) / 2);
    const avatarR = Math.min(62, Math.max(38, Math.floor((h - 156) / 2)));
    let scoreSize = h >= 360 ? 50 : 38;
    const sampleScore = pair[0]?.scoreFormatted ?? '';
    if (sampleScore) {
      while (
        measureScoreWithUnit(c, sampleScore, 'PTS', edFont(MONO_FONT, scoreSize, 800), edFont(MONO_FONT, 13, 700), 6).width >
          colW - 12 &&
        scoreSize > 24
      ) {
        scoreSize -= 2;
      }
    }
    const gapText = part.heroLeadShort ? `▲ ${part.heroLeadShort.toUpperCase()}` : '';
    const scoreBlockH = pair[0]?.scoreFormatted ? Math.round(scoreSize * 1.05) + 6 : 0;
    const totalContentH = 22 + 18 + avatarR * 2 + 12 + 30 + scoreBlockH + (gapText ? 28 : 0);
    let cyCursor = y + Math.max(12, Math.round((h - totalContentH) / 2));

    edDrawLine(c, 'CO-WINNERS // SPLIT RANK 01', cx, cyCursor, labelFont, 'center', AMBER);
    cyCursor += 40;

    const avCy = cyCursor + avatarR;
    const centers = [x + 14 + colW / 2, x + w - 14 - colW / 2];
    pair.forEach((p, idx) => {
      const pcx = centers[idx];
      drawCircularAvatar(c, p.cameo, pcx, avCy, avatarR, {
        ringColor: AMBER,
        ringWidth: 3,
        bgColor: '#1D4ED8',
        textColor: ICE,
      });
      drawAvatarCrosshairs(c, pcx, avCy, avatarR, AMBER);
      const nf = edFit(c, p.playerName.normalize('NFC'), colW - 10, edFont(DISPLAY_FONT, 24, 800), 14);
      edDrawLine(c, edTruncate(c, p.playerName.normalize('NFC'), colW - 10, nf), pcx, avCy + avatarR + 12, nf, 'center', '#FFFFFF');
      if (p.scoreFormatted !== undefined) {
        drawScoreWithUnit(
          c,
          p.scoreFormatted,
          'PTS',
          pcx,
          avCy + avatarR + 44,
          edFont(MONO_FONT, scoreSize, 800),
          edFont(MONO_FONT, 13, 700, false, 0.08),
          'center',
          AMBER,
          CYAN_MUTED,
          6
        );
      }
    });

    if (gapText) {
      const gf = edFit(c, gapText, w - 32, edFont(MONO_FONT, 14, 600), 11);
      edDrawLine(c, edTruncate(c, gapText, w - 32, gf), cx, avCy + avatarR + 48 + scoreBlockH, gf, 'center', CYAN_MUTED);
    }
    return {
      avatarDiameter: avatarR * 2,
      scoreFontSize: scoreSize,
      contentWidth: w - 28,
      contentHeight: totalContentH,
      boxWidth: w,
      boxHeight: h,
      gapToRunners,
    };
  }

  // Co-op or multi-tie hero — centered stack with 76px large score
  const isCoop = part.heroKind === 'coop';
  const accent = isCoop && d.coopOutcome === 'lost' ? '#F87171' : AMBER;
  const tag = isCoop
    ? d.coopOutcome === 'lost'
      ? 'CO-OP // DEFEAT LOG'
      : 'CO-OP // TEAM VICTORY'
    : `SHARED TIER // ${part.heroWinners.length} TIED`;
  const namesStr = part.heroWinners.map((wItem) => wItem.playerName.normalize('NFC')).join(' · ');
  const nf = edFit(c, namesStr, w - 36, edFont(DISPLAY_FONT, 28, 800), 15);
  const nLines = edWrap(c, namesStr, w - 36, nf, { balanced: true, maxLines: 2 });
  const nM = edMeasureLines(c, nLines, nf, 1.15);
  const hasScore = Boolean(part.heroScoreFormatted || part.heroWinners[0]?.scoreFormatted);
  const scoreVal = part.heroScoreFormatted || part.heroWinners[0]?.scoreFormatted || '';
  let teamScoreSize = hasScore ? (h >= 340 ? 76 : 56) : 0;
  if (hasScore) {
    while (
      measureScoreWithUnit(c, scoreVal, isCoop ? 'TEAM PTS' : 'PTS', edFont(MONO_FONT, teamScoreSize, 900), edFont(MONO_FONT, 18, 700), 8)
        .width >
        w - 32 &&
      teamScoreSize > 34
    ) {
      teamScoreSize -= 2;
    }
  }
  const scoreH = hasScore ? Math.round(teamScoreSize * 1.04) + 10 : 0;

  const totalContentH = 22 + 18 + nM.height + scoreH + (part.heroLeadShort ? 28 : 0);
  let cyCursor = y + Math.max(14, Math.round((h - totalContentH) / 2));
  edDrawLine(c, tag, cx, cyCursor, labelFont, 'center', accent);
  cyCursor += 38;
  cyCursor += edDrawLines(c, nLines, cx, cyCursor, nf, 'center', '#FFFFFF', 1.15);
  if (hasScore) {
    cyCursor += 10;
    drawScoreWithUnit(
      c,
      scoreVal,
      isCoop ? 'TEAM PTS' : 'PTS',
      cx,
      cyCursor,
      edFont(MONO_FONT, teamScoreSize, 900),
      edFont(MONO_FONT, 18, 700, false, 0.08),
      'center',
      accent,
      CYAN_MUTED,
      8
    );
    cyCursor += Math.round(teamScoreSize * 1.02);
  }
  if (part.heroLeadShort) {
    const gf = edFit(c, part.heroLeadShort, w - 32, edFont(MONO_FONT, 14, 600), 11);
    edDrawLine(c, edTruncate(c, part.heroLeadShort, w - 32, gf), cx, cyCursor + 8, gf, 'center', CYAN_MUTED);
  }
  return {
    avatarDiameter: 0,
    scoreFontSize: teamScoreSize,
    contentWidth: w - 36,
    contentHeight: totalContentH,
    boxWidth: w,
    boxHeight: h,
    gapToRunners,
  };
}

function drawTelemetryBox(
  c: Ink,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number,
  rowH: number,
  cols: 1 | 2,
  padTop: number,
  titleH: number,
  runnerAvatars?: RunnerAvatarMap
): void {
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.4;
  c.strokeRect(x, y, w, h);
  c.restore();

  const headerBandH = padTop + titleH - 4;
  c.fillStyle = PANEL_HEADER;
  c.fillRect(x + 1, y + 1, w - 2, Math.min(headerBandH, h - 2));
  drawRule(c, x, y + headerBandH, x + w, y + headerBandH, CYAN_SOFT, 1);

  edDrawLine(c, `TELEMETRY // ${part.boardTitle}`, x + 16, y + Math.max(8, padTop - 4), edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  const colHeaderRight = part.boardRows[0]?.scoreFormatted !== undefined ? 'SCORE / DELTA' : 'STATUS';
  edDrawLine(c, colHeaderRight, x + w - 16, y + Math.max(8, padTop - 4), edFont(MONO_FONT, 12, 600, false, 0.08), 'right', CYAN_MUTED);

  const innerPadX = 16;
  const colGap = 24;
  const colW = cols === 2 ? (w - innerPadX * 2 - colGap) / 2 : w - innerPadX * 2;
  const rowCount = Math.ceil(part.boardRows.length / cols);
  const rowsStartY = y + padTop + titleH;

  part.boardRows.forEach((row, idx) => {
    const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
    const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
    const rx = x + innerPadX + colIdx * (colW + colGap);
    const ry = rowsStartY + rIdx * rowH;

    const avR = Math.min(18, Math.floor((rowH - 12) / 2));
    const avCx = rx + avR + 2;
    const avCy = ry + rowH / 2;
    drawRunnerAvatar(c, row, row.playerId ? runnerAvatars?.get(row.playerId) : null, avCx, avCy, avR, {
      ringColor: CYAN,
      ringWidth: 1.5,
      fallbackBg: PANEL_HEADER,
      textColor: ICE,
    });

    const rkStr = row.rankText === '—' ? '--' : row.rankText;
    const rkFont = edFont(MONO_FONT, 15, 700);
    const rkX = avCx + avR + 8;
    edDrawLine(c, rkStr, rkX, ry + (rowH - rkFont.size * 1.1) / 2, rkFont, 'left', CYAN);
    const nameX = rkX + 26;

    let rightReserve = 0;
    if (cols === 1 && row.scorePercentage !== undefined && colW >= 320) {
      const ratioW = 36;
      drawBlueprintTickScale(c, rx + colW - ratioW, ry + (rowH - 8) / 2, ratioW, 8, row.scorePercentage / 100, CYAN, CYAN_DIM, 6);
      rightReserve += ratioW + 10;
    }
    let scoreLeftX = rx + colW - rightReserve;
    if (row.deltaText && row.deltaText !== '—') {
      const dStr = row.deltaText.replace('-', '−');
      const dFont = edFont(MONO_FONT, cols === 1 ? 14 : 13, 600);
      edDrawLine(c, dStr, rx + colW - rightReserve, ry + (rowH - dFont.size * 1.1) / 2, dFont, 'right', CYAN_MUTED);
      rightReserve += edWidth(c, dStr, dFont) + 8;
    }
    if (row.scoreFormatted !== undefined) {
      const sFont = edFont(MONO_FONT, cols === 1 ? 21 : 17, 700);
      const sw = edWidth(c, row.scoreFormatted, sFont);
      scoreLeftX = rx + colW - rightReserve - sw;
      edDrawLine(c, row.scoreFormatted, rx + colW - rightReserve, ry + (rowH - sFont.size * 1.1) / 2, sFont, 'right', row.isWinner ? AMBER : ICE);
      rightReserve += sw + 10;
    }

    const maxNW = Math.max(40, rx + colW - rightReserve - nameX);
    const nFont = edFit(c, row.playerName, maxNW, edFont(BODY_FONT, cols === 1 ? 20 : 16, 700), 12);
    const dispName = edTruncate(c, row.playerName, maxNW, nFont);
    const nameTop = ry + (rowH - nFont.size * 1.1) / 2;
    edDrawLine(c, dispName, nameX, nameTop, nFont, 'left', ICE);

    if (row.scoreFormatted !== undefined) {
      drawDottedLeader(c, nameX + edWidth(c, dispName, nFont), scoreLeftX, nameTop + nFont.size * 0.72, CYAN_DIM, 8, 1.3);
    }

    if (rIdx < rowCount - 1) {
      drawRule(c, rx, ry + rowH - 1, rx + colW, ry + rowH - 1, GRID_MAJOR, 1);
    }
  });

  if (part.boardOverflow > 0) {
    edDrawLine(
      c,
      `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''}`,
      x + innerPadX,
      rowsStartY + rowCount * rowH + 4,
      edFont(MONO_FONT, 12, 600),
      'left',
      CYAN_MUTED
    );
  }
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

  const r1Pad = Math.max(8, Math.round((row1H - 42) / 2));
  edDrawLine(c, 'BOARDGAME VAULT', x + 14, y + r1Pad, edFont(MONO_FONT, 13, 700, false, 0.10), 'left', CYAN);
  edDrawLine(c, 'THE TABLE CHRONICLE', x + 14, y + r1Pad + 20, edFont(DISPLAY_FONT, 19, 800), 'left', ICE);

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
  drawVectorBarcode(c, d.ticketBarcode, barX, y3 + 12, barW, Math.max(22, r4H - 24));
}

/** Style 4: Blueprint (almanac) — Interlocking 2-Col CAD Spec Sheet with Centered Winner, Spec Vitals & Audio Waveform. */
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
  const vitals = computeMatchVitals(d);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);
  const isInterlocking = runnerCount <= 3 && part.heroKind !== 'multi_tie';

  // 1. Navy blueprint base, grid & axis coordinates
  drawBlueprintGridAndFrame(c);

  const baseTop = 44;
  const baseBottom = 1310;
  const totalBudget = baseBottom - baseTop; // 1266

  // ==================== A. MEASURE TOP SPEC BANNER (~70% LEFT + ~27% COMPACT SPEC VITALS) ====================
  const bannerGutter = 22;
  const specVitalsW = 268;
  const specLeftW = CW - specVitalsW - bannerGutter; // 678px

  const specStr = `SPEC // NO. ${d.playNumber} — ${d.gameTitle.toUpperCase()}`;
  const specFont = edFit(c, specStr, specLeftW, edFont(MONO_FONT, 14, 700, false, 0.06), 11);
  const specH = edMeasureBox(c, specStr, specFont).height;

  const statusStr = d.calloutBadge ? `${d.calloutBadge.toUpperCase()} // RESOLVED` : 'SESSION RECORD // RESOLVED';
  const statusFont = edFit(c, statusStr, specLeftW - 24, edFont(MONO_FONT, 12, 700, false, 0.08), 10);
  const statusH = 24;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC');
  let hFont = edFont(DISPLAY_FONT, isInterlocking ? 42 : 36, 800);
  let hLines = edWrap(c, rawHeadline, specLeftW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 24) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, specLeftW, hFont, { balanced: true, maxLines: 2 });
  }
  const hM = edMeasureLines(c, hLines, hFont, 1.12);

  const sFont = edFont(BODY_FONT, isInterlocking ? 19 : 17, 600, true);
  const sLines = edWrap(c, d.subhead, specLeftW, sFont, { maxLines: 2 });
  const sM = edMeasureLines(c, sLines, sFont, 1.18);

  const topTextH = specH + 8 + statusH + 10 + hM.height + (sLines.length ? 8 + sM.height : 0);
  const minVitalsBoxH = 26 + 10 + vitals.specVitalsLines.length * 26 + 10; // ~150px
  const topBannerH = Math.max(topTextH, minVitalsBoxH);

  // ==================== B. PASS 1: MEASURE LOWER SPLIT (FIELD NOTES + AUDIO LOG | TITLE BLOCK) ====================
  const titleBlockW = 396;
  const lowerGutter = 24;
  const notesW = CW - titleBlockW - lowerGutter; // 548px
  let audioH = isInterlocking ? 104 : 86;
  const audioGap = 14;
  const fnPadTop = 20;
  let fnPadBottom = 20;
  const fnLabelH = 22;

  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const dramaClean = d.historicalDrama?.trim() ?? '';
  let showDrama = dramaClean.length > 0;
  let dramaFont = edFont(MONO_FONT, 12, 700, false, 0.04);
  let dramaLines = showDrama ? edWrap(c, `NOTE: ${dramaClean}`, notesW - 36, dramaFont, { maxLines: 2 }) : [];
  let dramaH = showDrama && dramaLines.length ? 8 + edMeasureLines(c, dramaLines, dramaFont, 1.24).height : 0;

  const typo = pickDispatchTypography(dispatchText, showDrama, !isInterlocking);
  let dFont = edFont(BODY_FONT, typo.size, 500);
  let leadRatio = typo.leadRatio;
  let dLines = edWrap(c, dispatchText, notesW - 36, dFont);
  let dM = edMeasureLines(c, dLines, dFont, leadRatio);

  const calcFieldNotesH = () => fnPadTop + fnLabelH + dM.height + dramaH + fnPadBottom;
  let fieldNotesH = calcFieldNotesH();
  let lowerH = Math.max(228, fieldNotesH + audioGap + audioH);
  fieldNotesH = lowerH - audioGap - audioH;

  // ==================== C. PASS 1: MEASURE FULL-WIDTH TELEMETRY IF !isInterlocking ====================
  const multiCols: 1 | 2 = !isInterlocking && part.twoColumnBoard ? 2 : 1;
  const multiRowCount = !isInterlocking && hasBoard ? Math.ceil(runnerCount / multiCols) : 0;
  let multiRowH = !isInterlocking && hasBoard ? (multiRowCount >= 4 ? 42 : 46) : 0;
  const multiPadTop = 14;
  const multiTitleH = 26;
  const multiPadBottom = 14;
  const multiOverflowH = !isInterlocking && hasBoard && part.boardOverflow > 0 ? 22 : 0;
  const calcMultiTelH = (rH: number) =>
    !isInterlocking && hasBoard ? multiPadTop + multiTitleH + multiRowCount * rH + multiOverflowH + multiPadBottom : 0;
  let multiTelH = calcMultiTelH(multiRowH);

  // ==================== D. PASS 2: INTERLOCKING 2-COL HEIGHT SOLVER ====================
  const techGutter = 24;
  const rightMaxW = Math.round(CW * (isInterlocking ? 0.515 : 0.45)); // 499px interlocking (~51.5%), left ~445px (<=540)
  const leftW = CW - rightMaxW - techGutter;
  const naturalFrameH =
    hasImage && img
      ? fitCoverBox(img, 0, 0, rightMaxW - 16, 690 - 16).h + 16
      : isInterlocking
      ? 650
      : 350;
  const minTechH = isInterlocking ? Math.min(440, Math.max(410, naturalFrameH)) : 280;
  const maxTechH = isInterlocking ? Math.max(580, Math.min(685, naturalFrameH)) : Math.min(350, naturalFrameH);

  let gap1 = 22;
  let gap2 = 22;
  let gapMid = multiTelH > 0 ? 18 : 0;

  const belowTechH = () => (multiTelH > 0 ? gapMid + multiTelH : 0) + gap2 + lowerH;

  while (topBannerH + gap1 + minTechH + belowTechH() > totalBudget && dFont.size > 14) {
    dFont = { ...dFont, size: dFont.size - 1 };
    leadRatio = Math.max(1.18, leadRatio - 0.02);
    dLines = edWrap(c, dispatchText, notesW - 36, dFont);
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
    fieldNotesH = calcFieldNotesH();
    lowerH = Math.max(206, fieldNotesH + audioGap + audioH);
    fieldNotesH = lowerH - audioGap - audioH;
  }

  if (topBannerH + gap1 + minTechH + belowTechH() > totalBudget && showDrama) {
    showDrama = false;
    dramaLines = [];
    dramaH = 0;
    fieldNotesH = calcFieldNotesH();
    lowerH = Math.max(198, fieldNotesH + audioGap + audioH);
    fieldNotesH = lowerH - audioGap - audioH;
  }

  if (topBannerH + gap1 + minTechH + belowTechH() > totalBudget && multiTelH > 0 && multiRowH > 36) {
    multiRowH = 36;
    multiTelH = calcMultiTelH(multiRowH);
  }

  if (topBannerH + gap1 + minTechH + belowTechH() > totalBudget) {
    gap1 = 16;
    gap2 = 16;
    if (gapMid > 0) gapMid = 14;
  }

  const availTechH = totalBudget - topBannerH - gap1 - belowTechH();
  const techH = Math.max(minTechH, Math.min(maxTechH, availTechH));

  if (availTechH < techH) {
    const maxLowerH = Math.max(176, totalBudget - topBannerH - gap1 - techH - (multiTelH > 0 ? gapMid + multiTelH : 0) - gap2);
    lowerH = maxLowerH;
    audioH = Math.min(audioH, 76);
    fieldNotesH = lowerH - audioGap - audioH;
    const maxCopyH = Math.max(36, fieldNotesH - fnPadTop - fnLabelH - dramaH - fnPadBottom);
    const maxL = Math.max(2, Math.floor(maxCopyH / Math.max(14, dM.step)));
    dLines = edWrap(c, dispatchText, notesW - 36, dFont, { maxLines: maxL });
    dM = edMeasureLines(c, dLines, dFont, leadRatio);
  }

  // Consume slack thoughtfully without bloated gaps (>34) or bloated padding (>32)
  let slack = totalBudget - (topBannerH + gap1 + techH + belowTechH());
  if (slack > 18 && dFont.size < 30) {
    const targetSize = Math.min(30, dFont.size + (slack > 80 ? 6 : 3));
    const nextFont = { ...dFont, size: targetSize };
    const nextLines = edWrap(c, dispatchText, notesW - 36, nextFont);
    const nextM = edMeasureLines(c, nextLines, nextFont, 1.44);
    const nextFnH = fnPadTop + fnLabelH + nextM.height + dramaH + fnPadBottom;
    const nextLowerH = Math.max(lowerH, nextFnH + audioGap + audioH);
    if (nextLowerH - lowerH <= slack - 6) {
      dFont = nextFont;
      leadRatio = 1.44;
      dLines = nextLines;
      dM = nextM;
      fieldNotesH = nextFnH;
      lowerH = nextLowerH;
      fieldNotesH = lowerH - audioGap - audioH;
      slack = totalBudget - (topBannerH + gap1 + techH + belowTechH());
    }
  }
  if (slack > 14 && audioH < 126) {
    const addAudio = Math.min(126 - audioH, Math.floor(slack * 0.35));
    if (addAudio > 0) {
      audioH += addAudio;
      lowerH += addAudio;
      slack -= addAudio;
    }
  }
  if (slack > 10 && !isInterlocking && hasBoard && multiRowH < 56) {
    const addRow = Math.min(56 - multiRowH, Math.floor((slack * 0.4) / Math.max(1, multiRowCount)));
    if (addRow > 0) {
      multiRowH += addRow;
      multiTelH = calcMultiTelH(multiRowH);
      slack -= addRow * multiRowCount;
    }
  }
  if (slack > 10) {
    const addPad = Math.min(10, Math.floor(slack * 0.28));
    if (addPad > 0) {
      fnPadBottom += addPad;
      fieldNotesH += addPad;
      lowerH += addPad;
      slack -= addPad;
    }
  }

  const slotCount = multiTelH > 0 ? 3 : 2;
  if (slack > 0) {
    const perGap = Math.min(10, Math.floor(slack / slotCount));
    gap1 = Math.min(32, gap1 + perGap);
    gap2 = Math.min(32, gap2 + perGap);
    if (gapMid > 0) gapMid = Math.min(30, gapMid + perGap);
    slack = totalBudget - (topBannerH + gap1 + techH + belowTechH());
  }
  let topY = baseTop;
  if (slack > 0) {
    const absorbLower = Math.min(slack, Math.max(0, 390 - lowerH));
    if (absorbLower > 0) {
      const addA = Math.min(16, Math.floor(absorbLower * 0.35));
      audioH += addA;
      fieldNotesH += absorbLower - addA;
      lowerH += absorbLower;
      slack -= absorbLower;
    }
    if (slack > 0) {
      topY += Math.min(14, Math.round(slack / 2));
    }
  }

  // ==================== E. DRAW TOP SPEC BANNER + COMPACT SPEC VITALS ====================
  let y = topY;
  edDrawLine(c, edTruncate(c, specStr, specLeftW, specFont), PAD_X, y, specFont, 'left', CYAN);
  y += specH + 8;

  const stW = Math.min(specLeftW, edWidth(c, statusStr, statusFont) + 22);
  c.fillStyle = PANEL_HEADER;
  c.fillRect(PAD_X, y, stW, statusH);
  c.save();
  c.strokeStyle = d.isNewRecord || d.isNewRecordLow ? AMBER : CYAN;
  c.lineWidth = 1.2;
  c.strokeRect(PAD_X, y, stW, statusH);
  c.restore();
  edDrawLine(c, edTruncate(c, statusStr, stW - 18, statusFont), PAD_X + 11, y + 5, statusFont, 'left', d.isNewRecord || d.isNewRecordLow ? AMBER : ICE);
  y += statusH + 10;

  y += edDrawLines(c, hLines, PAD_X, y, hFont, 'left', ICE, 1.12);
  if (sLines.length) {
    edDrawLines(c, sLines, PAD_X, y + 8, sFont, 'left', CYAN_MUTED, 1.18);
  }

  const svX = PAD_X + specLeftW + bannerGutter;
  c.fillStyle = PANEL;
  c.fillRect(svX, topY, specVitalsW, topBannerH);
  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.4;
  c.strokeRect(svX, topY, specVitalsW, topBannerH);
  c.restore();
  c.fillStyle = PANEL_HEADER;
  c.fillRect(svX + 1, topY + 1, specVitalsW - 2, 26);
  drawRule(c, svX, topY + 27, svX + specVitalsW, topY + 27, CYAN_SOFT, 1);
  edDrawLine(c, 'SPEC VITALS', svX + 12, topY + 6, edFont(MONO_FONT, 12, 700, false, 0.1), 'left', CYAN);
  edDrawLine(c, `NO.${d.playNumber}`, svX + specVitalsW - 12, topY + 6, edFont(MONO_FONT, 12, 700), 'right', AMBER);

  const svAvail = topBannerH - 36;
  const svStep = Math.floor(svAvail / Math.max(1, vitals.specVitalsLines.length));
  vitals.specVitalsLines.forEach((line, idx) => {
    const ry = topY + 34 + idx * svStep + Math.max(0, Math.round((svStep - 16) / 2));
    edDrawLine(c, line.label, svX + 12, ry, edFont(MONO_FONT, 12, 600, false, 0.08), 'left', CYAN_MUTED);
    const vf = edFit(c, line.value, specVitalsW - 96, edFont(MONO_FONT, 13, 700), 10);
    edDrawLine(c, edTruncate(c, line.value, specVitalsW - 96, vf), svX + specVitalsW - 12, ry, vf, 'right', idx === 0 ? AMBER : ICE);
    if (idx < vitals.specVitalsLines.length - 1) {
      drawRule(c, svX + 10, topY + 34 + (idx + 1) * svStep, svX + specVitalsW - 10, topY + 34 + (idx + 1) * svStep, GRID_MAJOR, 1);
    }
  });

  const topBannerBottom = topY + topBannerH;
  const sections: LayoutSectionBox[] = [
    { name: 'header', top: topY, bottom: topBannerBottom, height: topBannerH },
  ];

  // ==================== F. INTERLOCKING TECHNICAL ZONE ====================
  const techY = topBannerBottom + gap1;
  const rightX = ED_W - PAD_X - rightMaxW;
  let imgRect: BoxRect | null = null;
  let frameRect: BoxRect;

  if (hasImage && img) {
    imgRect = photo
      ? { x: rightX + 8, y: techY + 8, w: rightMaxW - 16, h: techH - 16 }
      : fitCoverBox(img, rightX + 8, techY + 8, rightMaxW - 16, techH - 16, { x: 'right', y: 'top' });
    // Keep right column flush to techY..techY+techH
    frameRect = { x: imgRect.x - 8, y: imgRect.y - 8, w: imgRect.w + 16, h: imgRect.h + 16 };
    drawCoverInRect(c, img, imgRect, photo, { borderRadius: 2, padding: 0, borderWidth: 0 });
    drawLBrackets(c, frameRect.x, frameRect.y, frameRect.w, frameRect.h, 16, CYAN, 3);
    // Compact CAD figure stamp anchored cleanly inside top-left frame margin
    c.fillStyle = 'rgba(13, 36, 58, 0.88)';
    c.fillRect(frameRect.x + 12, frameRect.y + 12, 186, 22);
    c.save();
    c.strokeStyle = CYAN_SOFT;
    c.lineWidth = 1;
    c.strokeRect(frameRect.x + 12, frameRect.y + 12, 186, 22);
    c.restore();
    edDrawLine(c, 'FIG. 01 // COVER SPEC', frameRect.x + 20, frameRect.y + 16, edFont(MONO_FONT, 11, 700, false, 0.08), 'left', CYAN);
  } else {
    frameRect = { x: rightX, y: techY, w: rightMaxW, h: techH };
    drawScoreTelemetryFallback(c, d, frameRect.x, frameRect.y, frameRect.w, frameRect.h);
    drawLBrackets(c, frameRect.x, frameRect.y, frameRect.w, frameRect.h, 16, CYAN, 3);
  }

  const colTop = frameRect.y;
  const colBottom = frameRect.y + frameRect.h;
  const colH = colBottom - colTop;
  const actualLeftW = frameRect.x - PAD_X - techGutter;
  const cx = PAD_X + Math.round(actualLeftW / 2);

  let iTelPadTop = 14;
  let iTelPadBottom = 16;
  let winnerHeroAudit: WinnerHeroInput;

  if (isInterlocking && hasBoard) {
    const iGap = 16;
    const iRowCount = part.boardRows.length;
    const iRowH = iRowCount === 1 ? 76 : iRowCount === 2 ? 60 : 52;
    const iTitleH = 26;
    const iOverflowH = part.boardOverflow > 0 ? 20 : 0;
    const telBoxH = Math.min(Math.round(colH * 0.44), iTelPadTop + iTitleH + iRowCount * iRowH + iOverflowH + iTelPadBottom);
    const winBoxH = Math.max(250, colH - iGap - telBoxH);
    const actualTelH = colH - iGap - winBoxH;

    winnerHeroAudit = drawCenteredBlueprintWinnerBox(c, d, part, PAD_X, colTop, actualLeftW, winBoxH, iGap);
    drawTelemetryBox(
      c,
      part,
      PAD_X,
      colTop + winBoxH + iGap,
      actualLeftW,
      actualTelH,
      iRowH,
      1,
      iTelPadTop,
      iTitleH,
      runnerAvatars
    );
  } else {
    winnerHeroAudit = drawCenteredBlueprintWinnerBox(c, d, part, PAD_X, colTop, actualLeftW, colH, !isInterlocking && hasBoard ? gapMid : undefined);
  }

  sections.push({ name: 'showcase', top: colTop, bottom: colBottom, height: colH });

  // ==================== G. FULL-WIDTH TELEMETRY TABLE (IF !isInterlocking) ====================
  let cursorY = colBottom;
  if (!isInterlocking && hasBoard) {
    const tblTop = cursorY + gapMid;
    drawTelemetryBox(
      c,
      part,
      PAD_X,
      tblTop,
      CW,
      multiTelH,
      multiRowH,
      multiCols,
      multiPadTop,
      multiTitleH,
      runnerAvatars
    );
    const tblBottom = tblTop + multiTelH;
    sections.push({ name: 'telemetry', top: tblTop, bottom: tblBottom, height: multiTelH });
    cursorY = tblBottom;
  }

  // ==================== H. LOWER SPLIT (FIELD NOTES + AUDIO LOG | TITLE BLOCK) ====================
  const lowerY = cursorY + gap2;
  const fieldNotesX = PAD_X;
  const titleX = fieldNotesX + notesW + lowerGutter;

  // FIELD NOTES // DISPATCH
  c.fillStyle = PANEL;
  c.fillRect(fieldNotesX, lowerY, notesW, fieldNotesH);
  c.save();
  c.strokeStyle = CYAN;
  c.lineWidth = 1.4;
  c.strokeRect(fieldNotesX, lowerY, notesW, fieldNotesH);
  c.restore();

  edDrawLine(c, 'FIELD NOTES // DISPATCH', fieldNotesX + 18, lowerY + fnPadTop, edFont(MONO_FONT, 13, 700, false, 0.08), 'left', CYAN);
  const drawnDispH = edDrawLines(c, dLines, fieldNotesX + 18, lowerY + fnPadTop + fnLabelH, dFont, 'left', ICE, leadRatio);
  if (showDrama && dramaLines.length) {
    edDrawLines(
      c,
      dramaLines,
      fieldNotesX + 18,
      Math.min(lowerY + fieldNotesH - fnPadBottom - 16, lowerY + fnPadTop + fnLabelH + drawnDispH + 10),
      dramaFont,
      'left',
      AMBER,
      1.24
    );
  }

  // AUDIO LOG // SOUNDTRACK (+ drawAudioWaveform on right 38%)
  const audioY = lowerY + fieldNotesH + audioGap;
  c.fillStyle = PANEL_DEEP;
  c.fillRect(fieldNotesX, audioY, notesW, audioH);
  c.save();
  c.strokeStyle = CYAN_SOFT;
  c.lineWidth = 1.2;
  c.strokeRect(fieldNotesX, audioY, notesW, audioH);
  c.restore();

  const waveW = Math.round(notesW * 0.36); // ~197px
  const audioTextW = notesW - waveW - 40;
  const audioTopPad = Math.max(12, Math.round((audioH - (d.musicQuote?.trim() ? 64 : 44)) / 2));

  edDrawLine(c, 'AUDIO LOG // SOUNDTRACK', fieldNotesX + 16, audioY + audioTopPad, edFont(MONO_FONT, 12, 700, false, 0.08), 'left', CYAN);
  const trackText = d.musicTitle
    ? `${d.musicTitle}${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || 'TABLETOP ARCHIVE';
  const trackFit = edFit(c, trackText, audioTextW, edFont(BODY_FONT, 17, 700), 12);
  edDrawLine(c, edTruncate(c, trackText, audioTextW, trackFit), fieldNotesX + 16, audioY + audioTopPad + 20, trackFit, 'left', ICE);

  if (d.musicQuote?.trim()) {
    const qStr = `“${d.musicQuote.trim()}”`;
    const qFit = edFit(c, qStr, audioTextW, edFont(BODY_FONT, 13, 500, true), 11);
    edDrawLine(c, edTruncate(c, qStr, audioTextW, qFit), fieldNotesX + 16, audioY + audioTopPad + 44, qFit, 'left', CYAN_MUTED);
  }

  drawAudioWaveform(
    c,
    fieldNotesX + notesW - waveW - 14,
    audioY + 14,
    waveW,
    Math.max(28, audioH - 28),
    CYAN,
    CYAN_DIM,
    `${d.musicTitle || d.gameTitle}-${d.playNumber}`
  );

  // TITLE BLOCK (aligned top & bottom with FIELD NOTES + AUDIO LOG!)
  drawTitleBlock(c, d, titleX, lowerY, titleBlockW, lowerH);

  sections.push({ name: 'lowerSplit', top: lowerY, bottom: lowerY + lowerH, height: lowerH });

  return buildLayoutMetrics(
    sections,
    {
      ...(isInterlocking && hasBoard ? { telemetry: { padTop: iTelPadTop, padBottom: iTelPadBottom } } : {}),
      ...(!isInterlocking && hasBoard ? { telemetry: { padTop: multiPadTop, padBottom: multiPadBottom } } : {}),
      fieldNotes: { padTop: fnPadTop, padBottom: fnPadBottom },
    },
    imgRect
      ? {
          imageRect: imgRect,
          frameRect,
          leftColTop: colTop,
          leftColBottom: colBottom,
          rightColTop: frameRect.y,
          rightColBottom: frameRect.y + frameRect.h,
        }
      : undefined,
    {
      winnerCenterX: cx,
      winnerContainerCenterX: cx,
      interlocking: isInterlocking
        ? {
            leftTop: colTop,
            leftBottom: colBottom,
            rightTop: frameRect.y,
            rightBottom: frameRect.y + frameRect.h,
          }
        : undefined,
      runnersBoxWidth: isInterlocking && hasBoard ? actualLeftW : hasBoard ? CW : undefined,
      winnerHero: winnerHeroAudit,
    }
  );
}
