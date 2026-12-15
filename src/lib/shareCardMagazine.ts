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
  edMeasureBox,
  edMeasureLines,
  edTruncate,
  edWidth,
  edWrap,
  fillRoundedRect,
  partitionSharePlayers,
  type PartitionedPlayers,
} from './shareCardEditorial';

const BG = '#FFFFFF';
const EMERALD = '#133C32';
const CORAL = '#E8503A';
const INK = '#111111';
const MUTED = '#52525B';
const CARD_BG = '#F4F7F6';
const BORDER = '#E2E8E5';
const MINT = '#A7C4BC';

const PAD_X = 44;
const CW = ED_W - PAD_X * 2; // 992

function drawWinnerHeroCard(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  fillRoundedRect(c, x, y, w, h, 18, BG);
  const innerPadX = 20;
  const innerW = w - innerPadX * 2;

  if (part.heroKind === 'coop') {
    const won = Boolean(part.coopWon);
    const labelColor = won ? EMERALD : CORAL;
    const tagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
    edDrawLine(c, 'CO-OP SESSION', x + innerPadX, y + 18, tagFont, 'left', MUTED);
    const verdictFont = edFit(c, part.heroBadge, innerW - 140, edFont(DISPLAY_FONT, 34, 800), 20);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 46, verdictFont, 'left', labelColor);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      const ptsFont = edFit(c, pts, 170, edFont(MONO_FONT, 28, 700), 16);
      edDrawLine(c, pts, x + w - innerPadX, y + 48, ptsFont, 'right', CORAL);
    }
    const leadFont = edFit(c, part.heroLeadText, innerW, edFont(BODY_FONT, 19, 600), 14);
    edDrawLine(c, part.heroLeadText, x + innerPadX, y + h - 38, leadFont, 'left', MUTED);
    return;
  }

  if (part.heroKind === 'multi_tie' || (part.heroKind === 'win_only' && part.heroWinners.length > 2)) {
    const label = edFont(MONO_FONT, 15, 700, false, 0.08);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 18, label, 'left', CORAL);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS EACH`;
      const ptsFont = edFit(c, pts, innerW, edFont(MONO_FONT, 34, 700), 20);
      edDrawLine(c, pts, x + innerPadX, y + 48, ptsFont, 'left', EMERALD);
    } else {
      const names = part.heroWinners.map((wItem) => wItem.playerName).join(', ');
      const nf = edFit(c, names, innerW, edFont(DISPLAY_FONT, 24, 700), 15);
      edDrawLine(c, edTruncate(c, names, innerW, nf), x + innerPadX, y + 52, nf, 'left', INK);
    }
    const sub = part.heroLeadText || 'Full shared standings listed below';
    edDrawLine(c, sub, x + innerPadX, y + h - 38, edFit(c, sub, innerW, edFont(BODY_FONT, 18, 600), 13), 'left', MUTED);
    return;
  }

  if (part.heroKind === 'co_winners' || (part.heroKind === 'win_only' && part.heroWinners.length === 2)) {
    const badgeFont = edFont(MONO_FONT, 14, 700, false, 0.08);
    edDrawLine(c, part.heroBadge, x + innerPadX, y + 14, badgeFont, 'left', CORAL);
    if (part.heroScoreFormatted) {
      const pts = `${part.heroScoreFormatted} PTS`;
      edDrawLine(c, pts, x + w - innerPadX, y + 12, edFit(c, pts, 180, edFont(MONO_FONT, 20, 700), 14), 'right', EMERALD);
    }
    const radius = 34; // 68px circle
    const colGap = 14;
    const colW = (innerW - colGap) / 2;
    const cy = y + 42 + Math.max(radius + 4, (h - 50) / 2);
    part.heroWinners.slice(0, 2).forEach((winner, idx) => {
      const cx = x + innerPadX + idx * (colW + colGap) + radius;
      drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
        ringColor: EMERALD,
        ringWidth: 3,
        bgColor: CARD_BG,
        textColor: EMERALD,
      });
      const textX = cx + radius + 12;
      const maxNameW = Math.max(60, x + innerPadX + idx * (colW + colGap) + colW - textX);
      const nameFont = edFit(c, winner.playerName, maxNameW, edFont(DISPLAY_FONT, 22, 800), 14);
      const dispName = edTruncate(c, winner.playerName, maxNameW, nameFont);
      edDrawLine(c, dispName, textX, cy - 16, nameFont, 'left', INK);
      if (winner.scoreFormatted && d.mode === 'points') {
        edDrawLine(c, `${winner.scoreFormatted} pts`, textX, cy + 12, edFont(MONO_FONT, 15, 600), 'left', MUTED);
      }
    });
    return;
  }

  // Single winner (points or win_only)
  const winner = part.heroWinners[0];
  if (!winner) return;
  const radius = 50; // 100px circle -> satisfies >= 90 cameo test bound cleanly
  const cx = x + innerPadX + radius;
  const cy = y + h / 2;
  drawCircularAvatar(c, winner.cameo, cx, cy, radius, {
    ringColor: EMERALD,
    ringWidth: 3.5,
    bgColor: CARD_BG,
    textColor: EMERALD,
  });

  const infoX = cx + radius + 20;
  const infoW = Math.max(120, x + w - innerPadX - infoX);
  const tagText = d.winnerGameStreak && d.winnerGameStreak >= 2
    ? `WINNER · ${d.winnerGameStreak}-WIN STREAK`
    : 'WINNER';
  const tagFont = edFont(MONO_FONT, 14, 700, false, 0.08);
  edDrawLine(c, tagText, infoX, y + 20, tagFont, 'left', EMERALD);

  const nameFont = edFit(c, winner.playerName, infoW, edFont(DISPLAY_FONT, 30, 800), 18);
  const dispName = edTruncate(c, winner.playerName, infoW, nameFont);
  const nameH = edDrawLine(c, dispName, infoX, y + 46, nameFont, 'left', INK);

  if (d.mode === 'points' && winner.scoreFormatted) {
    const scoreStr = `${winner.scoreFormatted} PTS`;
    const scoreFont = edFit(c, scoreStr, infoW, edFont(MONO_FONT, 32, 700), 20);
    const scoreTop = y + 46 + nameH + 10;
    edDrawLine(c, scoreStr, infoX, scoreTop, scoreFont, 'left', CORAL);
    if (part.heroLeadText) {
      const leadFont = edFit(c, part.heroLeadText, infoW, edFont(BODY_FONT, 17, 600), 13);
      edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, leadFont), infoX, y + h - 32, leadFont, 'left', MUTED);
    }
  } else if (part.heroLeadText) {
    const leadFont = edFit(c, part.heroLeadText, infoW, edFont(BODY_FONT, 20, 600), 14);
    edDrawLine(c, edTruncate(c, part.heroLeadText, infoW, leadFont), infoX, y + 46 + nameH + 16, leadFont, 'left', CORAL);
  }
}

/** Style 2: Magazine (cover_extra) — Glossy Modern Editorial (#FFFFFF + #133C32 + #E8503A). */
export function drawMagazine(
  c: Ink,
  d: SessionShareCardData,
  img: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[] = []
): void {
  const part = partitionSharePlayers(d, cameos);

  // 1. Pure white background
  c.fillStyle = BG;
  c.fillRect(0, 0, ED_W, ED_H);

  // 2. Masthead (y = 26..182)
  const mastheadFont = edFit(c, 'TABLETOP', CW, edFont(DISPLAY_FONT, 82, 800, false, 0.10), 54);
  const mastH = edDrawLine(c, 'TABLETOP', ED_W / 2, 24, mastheadFont, 'center', INK);

  const metaY = 24 + mastH + 14;
  const issueText = `ISSUE ${d.playNumber} · ${d.dateFormatted.toUpperCase()}`;
  const pillFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  const pillBox = edMeasureBox(c, issueText, pillFont);
  const pillW = Math.min(CW * 0.48, pillBox.width + 26);
  const pillH = 34;
  fillRoundedRect(c, PAD_X, metaY, pillW, pillH, 17, CORAL);
  edDrawLine(c, edTruncate(c, issueText, pillW - 20, pillFont), PAD_X + pillW / 2, metaY + 8, pillFont, 'center', '#FFFFFF');

  const metaItems = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted].filter(Boolean);
  const metaText = metaItems.join(' · ');
  const maxMetaW = Math.max(120, CW - pillW - 20);
  const metaFont = edFit(c, metaText, maxMetaW, edFont(BODY_FONT, 18, 600), 13);
  edDrawLine(
    c,
    edTruncate(c, metaText, maxMetaW, metaFont),
    ED_W - PAD_X,
    metaY + 7,
    metaFont,
    'right',
    MUTED
  );

  const bandY = metaY + pillH + 18;
  drawRule(c, PAD_X, bandY - 1, ED_W - PAD_X, bandY - 1, BORDER, 1.5);

  // 3. Emerald Feature Band — size depends gracefully on whether runners-up exist below
  const hasBoard = part.boardRows.length > 0 || part.boardOverflow > 0;
  const bandH = hasBoard ? (part.boardRows.length >= 4 && !part.twoColumnBoard ? 470 : 498) : 640;
  c.fillStyle = EMERALD;
  c.fillRect(0, bandY, ED_W, bandH);

  const bandPadY = 28;
  const hasImage = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);
  const artW = hasImage ? Math.round(CW * 0.36) : 0; // ~357px
  const gutter = hasImage ? 34 : 0;
  const rightX = PAD_X + artW + gutter;
  const rightW = CW - artW - gutter;

  if (hasImage && img) {
    drawFittedPlate(c, img, PAD_X, bandY + bandPadY, artW, bandH - bandPadY * 2, photo, {
      borderRadius: 8,
      padding: 6,
      bgColor: '#FFFFFF',
      shadowColor: 'rgba(0, 0, 0, 0.28)',
      shadowBlur: 18,
    });
  }

  // Right side inside emerald band
  const tagLabel = (d.calloutBadge || 'COVER STORY').toUpperCase();
  const tagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  const tagBox = edMeasureBox(c, tagLabel, tagFont);
  const tagW = Math.min(rightW, tagBox.width + 24);
  const tagH = 30;
  fillRoundedRect(c, rightX, bandY + bandPadY, tagW, tagH, 6, CORAL);
  edDrawLine(c, edTruncate(c, tagLabel, tagW - 18, tagFont), rightX + 12, bandY + bandPadY + 6, tagFont, 'left', '#FFFFFF');

  const headlineText = (d.customHeadline || d.headline).normalize('NFC');
  const winnerCardH = part.heroKind === 'co_winners' || part.heroKind === 'win_only' && part.heroWinners.length === 2
    ? 156
    : part.heroKind === 'coop' || part.heroKind === 'multi_tie'
    ? 136
    : 172;
  const headlineZoneTop = bandY + bandPadY + tagH + 16;
  const winnerCardY = bandY + bandH - bandPadY - winnerCardH;
  const textAvailH = Math.max(90, winnerCardY - headlineZoneTop - 16);

  let hFont = edFont(DISPLAY_FONT, 40, 800);
  let hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
  let sFont = edFont(BODY_FONT, 22, 600);
  let sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });

  while (hFont.size > 22) {
    const hM = edMeasureLines(c, hLines, hFont, 1.15);
    const sM = edMeasureLines(c, sLines, sFont, 1.2);
    if (hM.height + 10 + sM.height <= textAvailH) break;
    hFont = { ...hFont, size: hFont.size - 2 };
    sFont = { ...sFont, size: Math.max(15, sFont.size - 1) };
    hLines = edWrap(c, headlineText, rightW, hFont, { maxLines: 3 });
    sLines = edWrap(c, d.subhead, rightW, sFont, { maxLines: 2 });
  }

  const drawnHeadlineH = edDrawLines(c, hLines, rightX, headlineZoneTop, hFont, 'left', '#FFFFFF', 1.15);
  const subTop = headlineZoneTop + drawnHeadlineH + 10;
  if (subTop + 20 < winnerCardY) {
    edDrawLines(c, sLines, rightX, subTop, sFont, 'left', MINT, 1.2);
  }

  drawWinnerHeroCard(c, d, part, rightX, winnerCardY, rightW, winnerCardH);

  // 4. Runners-up Scoreboard (white background, ZERO winner duplication)
  let cursorY = bandY + bandH + 26;
  const footerTop = 1244;

  if (hasBoard) {
    const boardHeadFont = edFont(MONO_FONT, 16, 700, false, 0.10);
    const bhH = edDrawLine(c, part.boardTitle, PAD_X, cursorY, boardHeadFont, 'left', EMERALD);
    drawRule(c, PAD_X + edWidth(c, part.boardTitle, boardHeadFont) + 16, cursorY + bhH * 0.55, ED_W - PAD_X, cursorY + bhH * 0.55, BORDER, 1.5);
    cursorY += bhH + 14;

    const cols = part.twoColumnBoard ? 2 : 1;
    const colGap = 16;
    const cardW = cols === 2 ? (CW - colGap) / 2 : CW;
    const rowCount = Math.ceil(part.boardRows.length / cols);
    const rowH = rowCount >= 4 ? 54 : 60;
    const rowGap = 10;

    part.boardRows.forEach((row, idx) => {
      const colIdx = cols === 2 ? (idx < rowCount ? 0 : 1) : 0;
      const rIdx = cols === 2 ? (idx < rowCount ? idx : idx - rowCount) : idx;
      const rx = PAD_X + colIdx * (cardW + colGap);
      const ry = cursorY + rIdx * (rowH + rowGap);

      fillRoundedRect(c, rx, ry, cardW, rowH, 12, CARD_BG, BORDER, 1.2);

      // Rank pill
      const badgeSize = rowH - 16;
      fillRoundedRect(c, rx + 8, ry + 8, badgeSize + 6, badgeSize, 8, BORDER);
      const rkFont = edFont(MONO_FONT, 17, 700);
      edDrawLine(c, row.rankText, rx + 8 + (badgeSize + 6) / 2, ry + (rowH - 18) / 2, rkFont, 'center', EMERALD);

      const rightPad = 14;
      let reservedRight = rightPad;
      if (row.deltaText && row.deltaText !== '—') {
        const dStr = `(${row.deltaText.replace('-', '−')})`;
        const dFont = edFont(MONO_FONT, 16, 600);
        const dw = edWidth(c, dStr, dFont);
        edDrawLine(c, dStr, rx + cardW - reservedRight, ry + (rowH - 17) / 2, dFont, 'right', MUTED);
        reservedRight += dw + 8;
      }
      if (row.scoreFormatted !== undefined) {
        const sFont = edFont(MONO_FONT, 22, 700);
        const sw = edWidth(c, row.scoreFormatted, sFont);
        edDrawLine(c, row.scoreFormatted, rx + cardW - reservedRight, ry + (rowH - 24) / 2, sFont, 'right', row.isWinner ? CORAL : INK);
        reservedRight += sw + 14;
      }

      const nameX = rx + 8 + badgeSize + 6 + 14;
      const maxNameW = Math.max(60, cardW - (nameX - rx) - reservedRight);
      const nFont = edFit(c, row.playerName, maxNameW, edFont(BODY_FONT, 20, 700), 14);
      edDrawLine(c, edTruncate(c, row.playerName, maxNameW, nFont), nameX, ry + (rowH - nFont.size * 1.1) / 2, nFont, 'left', INK);
    });

    cursorY += rowCount * rowH + Math.max(0, rowCount - 1) * rowGap;
    if (part.boardOverflow > 0) {
      cursorY += 10;
      const ovText = `+${part.boardOverflow} more player${part.boardOverflow > 1 ? 's' : ''} at the table`;
      const ovH = edDrawLine(c, ovText, PAD_X, cursorY, edFont(BODY_FONT, 16, 600, true), 'left', MUTED);
      cursorY += ovH;
    }
    cursorY += 24;
  }

  // 5. Editorial Dispatch & Drama (remaining space above footer)
  const dispatchAvailH = Math.max(70, footerTop - cursorY - 18);
  const dispatchText = (d.customDispatch || d.dispatch).normalize('NFC').trim();
  const barX = PAD_X;
  const copyX = PAD_X + 20;
  const copyW = CW - 20;

  let dramaH = 0;
  const dramaClean = d.historicalDrama?.trim();
  const dramaFont = edFont(MONO_FONT, 15, 700, false, 0.06);
  if (dramaClean && dispatchAvailH >= 96) {
    dramaH = 26;
  }

  let dFont = edFont(BODY_FONT, hasBoard ? 22 : 26, 500);
  let dLines = edWrap(c, dispatchText, copyW, dFont);
  let dMetrics = edMeasureLines(c, dLines, dFont, 1.32);
  while (dMetrics.height + dramaH > dispatchAvailH && dFont.size > 14) {
    dFont = { ...dFont, size: dFont.size - 1 };
    dLines = edWrap(c, dispatchText, copyW, dFont);
    dMetrics = edMeasureLines(c, dLines, dFont, 1.3);
  }
  if (dMetrics.height + dramaH > dispatchAvailH) {
    const maxL = Math.max(2, Math.floor((dispatchAvailH - dramaH) / Math.max(18, dMetrics.step)));
    dLines = edWrap(c, dispatchText, copyW, dFont, { maxLines: maxL });
    dMetrics = edMeasureLines(c, dLines, dFont, 1.26);
  }

  const totalDispatchH = dramaH + dMetrics.height;
  const dispatchY = cursorY + Math.max(0, (dispatchAvailH - totalDispatchH) / 2);
  fillRoundedRect(c, barX, dispatchY, 5, Math.max(36, totalDispatchH), 2.5, EMERALD);
  if (dramaH > 0 && dramaClean) {
    edDrawLine(c, edTruncate(c, `◆ ${dramaClean}`, copyW, dramaFont), copyX, dispatchY, dramaFont, 'left', CORAL);
  }
  edDrawLines(c, dLines, copyX, dispatchY + dramaH, dFont, 'left', INK, 1.3);

  // 6. Soundtrack & Footer (y = 1244..1332)
  drawRule(c, PAD_X, footerTop, ED_W - PAD_X, footerTop, BORDER, 1.5);
  const trackTagFont = edFont(MONO_FONT, 15, 700, false, 0.08);
  edDrawLine(c, 'SOUNDTRACK', PAD_X, footerTop + 18, trackTagFont, 'left', CORAL);

  const trackLabel = d.musicTitle
    ? `“${d.musicTitle}”${d.musicArtist ? ` — ${d.musicArtist}` : ''}`
    : d.musicArtist || '';
  if (trackLabel) {
    const tagW = edWidth(c, 'SOUNDTRACK', trackTagFont);
    const maxTrackW = CW - tagW - 24;
    const trackFont = edFit(c, trackLabel, maxTrackW, edFont(BODY_FONT, 20, 700), 14);
    edDrawLine(c, edTruncate(c, trackLabel, maxTrackW, trackFont), ED_W - PAD_X, footerTop + 15, trackFont, 'right', INK);
  }

  const colophon = d.footer || d.colophonText;
  if (colophon) {
    const fFont = edFit(c, colophon, CW, edFont(BODY_FONT, 15, 500, true), 12);
    edDrawLine(c, edTruncate(c, colophon, CW, fFont), PAD_X, footerTop + 52, fFont, 'left', MUTED);
  }
}
