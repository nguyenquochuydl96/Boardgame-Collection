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
  drawLinearFill,
  drawRadialFill,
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
  partitionSharePlayers,
} from './shareCardEditorial';

const BG = '#0B0D12';
const CARD = '#141923';
const BORDER = 'rgba(255, 255, 255, 0.10)';
const INK = '#F8FAFC';
const MUTED = '#94A3B8';
const AMBER = '#F59E0B';
const AMBER_SOFT = 'rgba(245, 158, 11, 0.16)';
const AMBER_BORDER = 'rgba(245, 158, 11, 0.45)';
const RED = '#EF4444';
const RED_SOFT = 'rgba(239, 68, 68, 0.18)';

const PAD_X = 48;
const CW = ED_W - PAD_X * 2; // 984

/** Style 3: Poster (gazette) — Dark-Mode Drama Poster (#0B0D12 + #141923 + #F59E0B + #EF4444). */
export function drawPoster(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): void {
  const part = partitionSharePlayers(d, cameos);
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // 1. Deep dark base + cinematic cover backdrop + warm spotlight
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  if (hasImage && img) {
    const bdH = 560;
    const scale = Math.max(ED_W / img.naturalWidth, bdH / img.naturalHeight);
    const sw = ED_W / scale;
    const sh = bdH / scale;
    c.save();
    c.globalAlpha = 0.16;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, ED_W, bdH);
    c.restore();

    drawLinearFill(c, 0, 0, ED_W, bdH, [
      [0, 'rgba(11, 13, 18, 0.45)'],
      [0.55, 'rgba(11, 13, 18, 0.78)'],
      [1, BG],
    ]);
  }

  drawRadialFill(
    c,
    ED_W / 2,
    80,
    560,
    [
      [0, 'rgba(245, 158, 11, 0.22)'],
      [0.45, 'rgba(245, 158, 11, 0.07)'],
      [1, 'rgba(11, 13, 18, 0)'],
    ],
    { x: 0, y: 0, w: ED_W, h: 660 }
  );

  // 2. Poster Header (pills + subtitle + giant uppercase headline + drama + subhead)
  let y = 38;
  const gamePillText = `${d.gameTitle.toUpperCase()} · NO. ${d.playNumber}`;
  const badgeText = d.calloutBadge ? d.calloutBadge.toUpperCase() : '';
  const pillFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const isRedDrama = d.isNewRecord || d.isNewRecordLow || (d.mode === 'coop' && d.coopOutcome === 'lost');

  const gBox = edMeasureBox(c, gamePillText, pillFont);
  const bBox = badgeText ? edMeasureBox(c, badgeText, pillFont) : { width: 0 };
  const pillGap = badgeText ? 12 : 0;
  const maxTotalPillW = CW;
  let gPillW = Math.min(badgeText ? maxTotalPillW * 0.62 : maxTotalPillW, gBox.width + 28);
  const bPillW = badgeText ? Math.min(maxTotalPillW - gPillW - pillGap, bBox.width + 26) : 0;
  const totalPillsW = gPillW + (bPillW ? pillGap + bPillW : 0);
  const startPillX = (ED_W - totalPillsW) / 2;

  fillRoundedRect(c, startPillX, y, gPillW, 34, 17, AMBER_SOFT, AMBER_BORDER, 1.4);
  edDrawLine(c, edTruncate(c, gamePillText, gPillW - 20, pillFont), startPillX + gPillW / 2, y + 8, pillFont, 'center', AMBER);

  if (badgeText && bPillW > 0) {
    const bx = startPillX + gPillW + pillGap;
    fillRoundedRect(
      c,
      bx,
      y,
      bPillW,
      34,
      17,
      isRedDrama ? RED_SOFT : AMBER_SOFT,
      isRedDrama ? RED : AMBER_BORDER,
      1.4
    );
    edDrawLine(
      c,
      edTruncate(c, badgeText, bPillW - 18, pillFont),
      bx + bPillW / 2,
      y + 8,
      pillFont,
      'center',
      isRedDrama ? RED : INK
    );
  }
  y += 48;

  const kicker = 'THE TABLE CHRONICLE · SESSION RECAP';
  const kFont = edFit(c, kicker, CW, edFont(MONO_FONT, 14, 600, false, 0.14), 11);
  y += edDrawLine(c, kicker, ED_W / 2, y, kFont, 'center', MUTED) + 12;

  const rawHeadline = (d.customHeadline || d.headline).normalize('NFC').toUpperCase();
  let hFont = edFont(DISPLAY_FONT, 48, 800, false, 0.02);
  let hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 2 });
  while (hLines.length > 2 && hFont.size > 30) {
    hFont = { ...hFont, size: hFont.size - 2 };
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  if (hFont.size <= 30) {
    hLines = edWrap(c, rawHeadline, CW, hFont, { balanced: true, maxLines: 3 });
  }
  y += edDrawLines(c, hLines, ED_W / 2, y, hFont, 'center', INK, 1.14) + 10;

  if (d.historicalDrama?.trim()) {
    const dStr = `★ ${d.historicalDrama.trim().toUpperCase()} ★`;
    const df = edFit(c, dStr, CW, edFont(MONO_FONT, 16, 700, false, 0.08), 12);
    y += edDrawLine(c, edTruncate(c, dStr, CW, df), ED_W / 2, y, df, 'center', RED) + 8;
  }

  const sFont = edFont(BODY_FONT, 21, 600, true);
  const sLines = edWrap(c, d.subhead, CW - 40, sFont, { balanced: true, maxLines: 2 });
  y += edDrawLines(c, sLines, ED_W / 2, y, sFont, 'center', AMBER, 1.2) + 20;

  // 3. Centerpiece Winner & Cover Showcase
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;
  const showcaseH = hasBoard ? 290 : 350;
  const plateW = hasImage ? 268 : 0;
  const gutter = hasImage ? 32 : 0;
  const heroX = PAD_X;
  const heroW = CW - plateW - gutter;

  if (hasImage && img) {
    drawFittedPlate(c, img, ED_W - PAD_X - plateW, y, plateW, showcaseH, photo, {
      borderRadius: 12,
      padding: 6,
      bgColor: CARD,
      borderColor: AMBER_BORDER,
      borderWidth: 1.8,
      shadowColor: 'rgba(245, 158, 11, 0.22)',
      shadowBlur: 24,
    });
  }

  // Draw Hero Winner section on left/center
  const heroCenterX = heroX + heroW / 2;
  if (part.heroKind === 'single_winner' || (part.heroKind === 'win_only' && part.heroWinners.length === 1)) {
    const winner = part.heroWinners[0];
    if (winner) {
      const avatarR = 74; // 148px diameter -> passes >= 135 cameo bound
      const avatarX = heroX + avatarR + 10;
      const avatarY = y + showcaseH / 2;
      drawCircularAvatar(c, winner.cameo, avatarX, avatarY, avatarR, {
        ringColor: AMBER,
        ringWidth: 4,
        bgColor: CARD,
        textColor: AMBER,
        glowColor: 'rgba(245, 158, 11, 0.35)',
        glowBlur: 22,
      });

      const infoX = avatarX + avatarR + 28;
      const infoW = Math.max(120, heroX + heroW - infoX);
      const roleLabel = d.winnerGameStreak && d.winnerGameStreak >= 2
        ? `CHAMPION · ${d.winnerGameStreak}-WIN STREAK`
        : 'CHAMPION';
      const roleFont = edFont(MONO_FONT, 14, 700, false, 0.08);
      const roleBox = edMeasureBox(c, roleLabel, roleFont);
      const rPillW = Math.min(infoW, roleBox.width + 20);
      fillRoundedRect(c, infoX, y + 32, rPillW, 28, 6, AMBER);
      edDrawLine(c, edTruncate(c, roleLabel, rPillW - 12, roleFont), infoX + 10, y + 37, roleFont, 'left', '#0B0D12');

      const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, 40, 800), 22);
      const nameTop = y + 72;
      const nameH = edDrawLine(c, edTruncate(c, winner.playerName, infoW, nameFont), infoX, nameTop, nameFont, 'left', INK);

      if (d.mode === 'points' && winner.scoreFormatted) {
        const scoreStr = `${winner.scoreFormatted} PTS`;
        const scoreFont = edFit(c, scoreStr, infoW, edFont(MONO_FONT, 46, 700), 24);
        const sTop = nameTop + nameH + 10;
        const sH = edDrawLine(c, scoreStr, infoX, sTop, scoreFont, 'left', AMBER);
        if (part.heroLeadText) {
          const lf = edFit(c, part.heroLeadText, infoW, edFont(BODY_FONT, 19, 600), 14);
          edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, lf), infoX, sTop + sH + 8, lf, 'left', MUTED);
        }
      } else if (part.heroLeadText) {
        const lf = edFit(c, part.heroLeadText, infoW, edFont(BODY_FONT, 20, 600), 14);
        edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, lf), infoX, nameTop + nameH + 14, lf, 'left', AMBER);
      }
    }
  } else if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const pill = part.heroBadge;
    const pf = edFont(MONO_FONT, 15, 700, false, 0.08);
    const pBox = edMeasureBox(c, pill, pf);
    const pw = Math.min(heroW, pBox.width + 24);
    fillRoundedRect(c, heroCenterX - pw / 2, y + 10, pw, 28, 6, AMBER);
    edDrawLine(c, pill, heroCenterX, y + 15, pf, 'center', '#0B0D12');

    const radius = 50; // 100px each
    const gap = 24;
    const colW = (heroW - gap) / 2;
    const cy = y + 114;
    part.heroWinners.slice(0, 2).forEach((wItem, idx) => {
      const cx = heroX + colW * idx + colW / 2 + gap * idx;
      drawCircularAvatar(c, wItem.cameo, cx, cy, radius, {
        ringColor: AMBER,
        ringWidth: 3.5,
        bgColor: CARD,
        textColor: AMBER,
        glowColor: 'rgba(245, 158, 11, 0.25)',
        glowBlur: 16,
      });
      const nf = edFit(c, wItem.playerName, colW - 8, edFont(DISPLAY_FONT, 25, 800), 16);
      edDrawLine(c, edTruncate(c, wItem.playerName, colW - 8, nf), cx, cy + radius + 12, nf, 'center', INK);
    });
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      edDrawLine(c, pts, heroCenterX, y + showcaseH - 44, edFont(MONO_FONT, 30, 700), 'center', AMBER);
    }
  } else {
    // Coop or 3+ way tie
    const isCoopLoss = part.heroKind === 'coop' && !part.coopWon;
    const accent = isCoopLoss ? RED : AMBER;
    fillRoundedRect(c, heroX, y + 16, heroW, showcaseH - 32, 18, CARD, isCoopLoss ? RED : AMBER_BORDER, 1.5);
    edDrawLine(
      c,
      part.heroKind === 'coop' ? 'CO-OP VERDICT' : 'SHARED VICTORY',
      heroCenterX,
      y + 42,
      edFont(MONO_FONT, 15, 700, false, 0.10),
      'center',
      MUTED
    );
    const titleStr = part.heroBadge;
    const tf = edFit(c, titleStr, heroW - 40, edFont(DISPLAY_FONT, 42, 800), 22);
    const tH = edDrawLine(c, titleStr, heroCenterX, y + 74, tf, 'center', accent);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      edDrawLine(c, pts, heroCenterX, y + 74 + tH + 14, edFit(c, pts, heroW - 40, edFont(MONO_FONT, 42, 700), 24), 'center', INK);
    }
    if (part.heroLeadText) {
      const lf = edFit(c, part.heroLeadText, heroW - 40, edFont(BODY_FONT, 19, 600), 14);
      edDrawLine(c, edTruncate(c, part.heroLeadText, heroW - 40, lf), heroCenterX, y + showcaseH - 64, lf, 'center', MUTED);
    }
  }

  y += showcaseH + 22;

  // Footer reservation
  const creditsTop = 1208;

  // 4. Dark Scoreboard Card (ZERO winner duplication)
  if (hasBoard) {
    const cols = part.twoColumnBoard ? 2 : 1;
    const rowCount = Math.ceil(part.boardRows.length / cols);
    const rowH = rowCount >= 4 ? 42 : 46;
    const headerH = 44;
    const overflowH = part.boardOverflow > 0 ? 28 : 0;
    const boardH = headerH + rowCount * rowH + overflowH + 14;

    fillRoundedRect(c, PAD_X, y, CW, boardH, 18, CARD, BORDER, 1.2);
    edDrawLine(c, part.boardTitle, PAD_X + 22, y + 14, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);

    const colGap = 28;
    const colW = cols === 2 ? (CW - 44 - colGap) / 2 : CW - 44;
    const rowsStartY = y + headerH;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + 22 + colIdx * (colW + colGap);
      const ry = rowsStartY + rIdx * rowH;

      const prefix = row.rankText === '—' ? '•' : `${Number(row.rankText)}.`;
      const rkFont = edFont(MONO_FONT, 17, 700);
      edDrawLine(c, prefix, rx, ry + 11, rkFont, 'left', AMBER);

      let rightReserve = 0;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, 16, 500);
        edDrawLine(c, dStr, rx + colW, ry + 12, dFont, 'right', MUTED);
        rightReserve += edWidth(c, dStr, dFont) + 10;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, 20, 700);
        edDrawLine(c, row.scoreFormatted, rx + colW - rightReserve, ry + 9, sFont, 'right', row.isWinner ? AMBER : INK);
        rightReserve += edWidth(c, row.scoreFormatted, sFont) + 12;
      }

      const nameX = rx + 36;
      const maxNameW = Math.max(60, colW - 36 - rightReserve);
      const nFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, 20, 600), 14);
      edDrawLine(c, edTruncate(c, row.playerName, maxNameW, nFont), nameX, ry + 9, nFont, 'left', INK);

      if (rIdx < rowCount - 1) {
        drawRule(c, rx, ry + rowH - 2, rx + colW, ry + rowH - 2, 'rgba(255,255,255,0.06)', 1);
      }
    });

    if (part.boardOverflow > 0) {
      const ov = `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''}`;
      edDrawLine(c, ov, PAD_X + 22, rowsStartY + rowCount * rowH + 2, edFont(BODY_FONT, 15, 600, true), 'left', MUTED);
    }

    y += boardH + 18;
  }

  // 5. Dark Dispatch Card (proportionally sized, never a stretched empty box)
  const availForDispatch = Math.max(110, creditsTop - y - 20);
  const dispX = PAD_X + 34;
  const dispW = CW - 54;
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  let dFont = edFont(BODY_FONT, hasBoard ? 22 : 26, 500);
  let dLines = edWrap(c, dispatchText, dispW, dFont);
  let dM = edMeasureLines(c, dLines, dFont, 1.3);
  const maxCopyH = Math.max(44, availForDispatch - 64);
  while (dM.height > maxCopyH && dFont.size > 14) {
    dFont = { ...dFont, size: dFont.size - 1 };
    dLines = edWrap(c, dispatchText, dispW, dFont);
    dM = edMeasureLines(c, dLines, dFont, 1.28);
  }
  if (dM.height > maxCopyH) {
    const maxL = Math.max(2, Math.floor(maxCopyH / Math.max(18, dM.step)));
    dLines = edWrap(c, dispatchText, dispW, dFont, { maxLines: maxL });
    dM = edMeasureLines(c, dLines, dFont, 1.28);
  }
  const idealCardH = Math.min(availForDispatch, Math.max(132, dM.height + 68));
  const dispatchY = y + Math.max(0, (availForDispatch - idealCardH) * 0.4);
  fillRoundedRect(c, PAD_X, dispatchY, CW, idealCardH, 16, CARD, BORDER, 1.2);
  fillRoundedRect(c, PAD_X + 16, dispatchY + 18, 4, idealCardH - 36, 2, AMBER);
  edDrawLine(c, 'DISPATCH', dispX, dispatchY + 16, edFont(MONO_FONT, 14, 700, false, 0.12), 'left', AMBER);
  edDrawLines(c, dLines, dispX, dispatchY + 44, dFont, 'left', INK, 1.28);

  // 6. Movie Credits Footer (y = 1208..1326)
  drawRule(c, PAD_X, creditsTop, ED_W - PAD_X, creditsTop, BORDER, 1.2);

  const soundtrackStr = d.musicTitle
    ? `SOUNDTRACK: “${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist
    ? `SOUNDTRACK: ${d.musicArtist}`
    : '';
  if (soundtrackStr) {
    const sf = edFit(c, soundtrackStr, CW, edFont(BODY_FONT, 18, 600), 13);
    edDrawLine(c, edTruncate(c, soundtrackStr, CW, sf), ED_W / 2, creditsTop + 16, sf, 'center', INK);
  }

  const metaCredit = [d.locationName, d.durationFormatted, d.playerCountFormatted, d.dateFormatted].filter(Boolean).join(' · ');
  if (metaCredit) {
    const mf = edFit(c, metaCredit, CW, edFont(MONO_FONT, 15, 600, false, 0.04), 11);
    edDrawLine(c, edTruncate(c, metaCredit, CW, mf), ED_W / 2, creditsTop + 48, mf, 'center', MUTED);
  }

  const brand = 'BOARDGAME VAULT // THE TABLE CHRONICLE';
  edDrawLine(c, brand, ED_W / 2, creditsTop + 80, edFont(MONO_FONT, 13, 700, false, 0.14), 'center', AMBER);
}
