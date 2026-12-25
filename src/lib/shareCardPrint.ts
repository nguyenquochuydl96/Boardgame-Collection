import type { SessionShareCardData, ShareCardFormat } from './shareCard';
import type { Cameo } from './shareCardOrnaments';
import {
  VINTAGE_COLORS,
  VINTAGE_CONTENT_W,
  VINTAGE_FOOTER_TOP_Y,
  VINTAGE_PAD_X,
  VINTAGE_RIGHT,
  VINTAGE_SERIF,
  buildLayoutMetrics,
  computeMatchVitals,
  drawNewsprintTonedImage,
  drawRule,
  drawScoreWithUnit,
  drawVintageBroadsheetFooter,
  drawVintageBroadsheetMasthead,
  drawVintageCircularAvatar,
  drawVintageDottedLeader,
  drawVintageDottedTableBox,
  drawVintageDropCapParagraph,
  drawVintageNewsprintPaper,
  drawVintageRunnerAvatar,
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
  type BoxRect,
  type PartitionedPlayers,
  type RunnerAvatarMap,
  type VintageDottedTableRow,
} from './shareCardEditorial';

// Primitives in print pixels; no dependency on viewport, theme or device pixel ratio.
export const W = 1080, H = 1350, M = 38, INNER = W - 2 * M;
export const PAPER = '#F1E9D6', INK = '#15120F', RED = '#8A231B', GREEN = '#1E5238';
const serif = 'Georgia, "Times New Roman", serif';
export const FACE = { family: `"Playfair Display", ${serif}`, trackingEm: 0 };
export const TEXT = { family: `"EB Garamond", ${serif}`, trackingEm: 0 };
export const LABEL = { ...TEXT, trackingEm: 0.055 };
export const NAMEPLATE = ['THE TABLE', 'CHRONICLE'] as const;
const editionLabel: Record<ShareCardFormat, string> = {
  broadsheet: 'Front Page', cover_extra: 'Photo Edition', gazette: 'Special Edition', almanac: 'Almanac',
};
export const TEAM_RESULT = 'TEAM RESULT';
export const teamVerdict = (won: boolean) => won ? 'Team Victory' : 'Team Defeat';
export const plateCaption = (kind: 'photo' | 'cover' | 'dice') => kind === 'photo' ? 'Photo from the table.' : '';
export type Ink = CanvasRenderingContext2D;
export interface Type { size: number; weight: number; italic: boolean; face: typeof TEXT }
export function type(size: number, weight = 500, face = TEXT, italic = false): Type {
  // Map the renderer’s requested emphasis to actual cuts, never a synthetic weight or slant.
  const cut = face === FACE ? (weight >= 900 ? 900 : 700)
    : face === LABEL || weight >= 700 ? 700 : weight >= 600 ? 600 : 500;
  return { size, weight: cut, face, italic: face === TEXT && italic };
}
const font = (t: Type) => `${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px ${t.face.family}`;
export function set(c: Ink, t: Type) {
  c.font = font(t);
  // Native spacing keeps kerning and Vietnamese clusters intact in both measureText and fillText.
  // Older canvases without letterSpacing measure and paint the same untracked text.
  if ('letterSpacing' in c) c.letterSpacing = `${t.face.trackingEm * t.size}px`;
}
export function line(c: Ink, s: string, x: number, y: number, t: Type, align: CanvasTextAlign = 'left', color = INK) {
  set(c,t); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s,x,y+t.size*.94);
}
export function rule(c: Ink, x: number, y: number, x2: number, y2: number, thickness = 1, color = INK) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2); c.lineWidth = thickness; c.strokeStyle = color; c.stroke();
}
export function pair(c: Ink,x: number,y: number,w: number) {
  rule(c,x,y,x+w,y,2.6); rule(c,x,y+5,x+w,y+5);
}
export function width(c: Ink,s: string,t: Type) { set(c,t); return c.measureText(s).width; }
export function fit(c: Ink,s: string,w: number,t: Type,min: number) {
  // Optical sizes and hinting can make a font non-linear: measure the final size.
  const fitted = { ...t };
  while (fitted.size > min && width(c,s,fitted) > w) fitted.size--;
  return fitted;
}
export function wrap(c: Ink,s: string,w: number,t: Type,balanced = false): string[] {
  set(c,t); const measure = (a: string) => c.measureText(a).width;
  const words: string[] = [];
  for (const token of s.normalize('NFC').trim().split(/\s+/).filter(Boolean)) {
    if (measure(token) <= w) { words.push(token); continue; }
    let p = ''; for (const ch of token) { if (p && measure(p+ch)>w) { words.push(p); p=''; } p+=ch; } if(p) words.push(p);
  }
  const lines: string[] = []; let p = '';
  for (const word of words) { const v = p ? `${p} ${word}` : word; if(p && measure(v)>w) { lines.push(p); p=word; } else p=v; }
  if(p) lines.push(p);
  if (!balanced || lines.length<2) return lines;
  // Shift a trailing word to a short next line only if it actually improves the pair.
  for(let i=lines.length-2;i>=0;i--) {
    for(;;) { const a=lines[i].split(' '); if(a.length<2) break;
      const b=a.pop()+' '+lines[i+1], next=a.join(' ');
      if(measure(b)>w || Math.abs(measure(next)-measure(b)) >= Math.abs(measure(lines[i])-measure(lines[i+1]))) break;
      lines[i]=next; lines[i+1]=b;
    }
  }
  return lines;
}
// Playfair's stacked Vietnamese accents can rise above the normal em box.
// Reserve actual descent + next ascent; only loosen the leading where ink needs it.
export function safeLeading(c: Ink, rows: string[], t: Type, nominal: number) {
  set(c, t);
  let step = nominal, prev: TextMetrics | undefined;
  for (const row of rows) {
    const m = c.measureText(row);
    if (prev) step = Math.max(step, Math.ceil(prev.actualBoundingBoxDescent + m.actualBoundingBoxAscent + 3));
    prev = m;
  }
  return step;
}
export function lines(c: Ink, rows: string[], x: number, y: number, t: Type, leading: number, align: CanvasTextAlign = 'left', color = INK) {
  rows.forEach((row,i)=>line(c,row,x,y+i*leading,t,align,color));
}
export async function readyFonts() {
  if (!document.fonts) return;
  const sample='Nguyễn Trần Đỗ Bảo Lộc Hằng Thủy Đặng ẮẲẴẶẦỄỒỞỰỴ';
  const load = async () => {
    // An export may start before the non-blocking stylesheet has registered its faces.
    // FontFaceSet.load would otherwise resolve successfully with *no* matching FontFaces.
    const sheet = document.querySelector<HTMLLinkElement>('#app-fonts');
    if (sheet && sheet.media === 'print' && !sheet.sheet) {
      await new Promise<void>((resolve, reject) => {
        sheet.addEventListener('load', () => resolve(), { once: true });
        sheet.addEventListener('error', () => reject(new Error('Font stylesheet unavailable')), { once: true });
      });
    }
    const cuts = [type(64,900,FACE), type(52,700,FACE), type(32,500), type(30,600,TEXT), type(30,600,TEXT,true), type(22,700,LABEL)];
    await Promise.all(cuts.map(cut => document.fonts.load(font(cut), sample)));
  };
  let id: ReturnType<typeof setTimeout> | undefined;
  try { await Promise.race([load(),new Promise<void>(done=>{id=setTimeout(done,2500);})]); } catch { /* Offline: use system serif. */ }
  finally { clearTimeout(id); }
}
let cachedNewsprintCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;

function paintNewsprint(c: Ink) {
  c.fillStyle=PAPER; c.fillRect(0,0,W,H);
  // Repeatable grain, tiny enough not to muddy letters at phone scale.
  let seed=1884; const rnd=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  c.save(); c.fillStyle=INK; c.globalAlpha=.055;
  for(let i=0;i<17500;i++) c.fillRect(rnd()*W,rnd()*H,rnd()*1.3+.35,rnd()*1.4+.45);
  c.globalAlpha=.055; for(let i=0;i<950;i++){const x=rnd()*W,y=rnd()*H;rule(c,x,y,x+2+rnd()*5,y+rnd()*2,.65);} c.restore();
}

function getCachedNewsprintCanvas(): HTMLCanvasElement | OffscreenCanvas | null {
  if (cachedNewsprintCanvas) return cachedNewsprintCanvas;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const offscreen = document.createElement('canvas');
      offscreen.width = W;
      offscreen.height = H;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        paintNewsprint(ctx);
        cachedNewsprintCanvas = offscreen;
        return cachedNewsprintCanvas;
      }
    } else if (typeof OffscreenCanvas !== 'undefined') {
      const offscreen = new OffscreenCanvas(W, H);
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        paintNewsprint(ctx as unknown as Ink);
        cachedNewsprintCanvas = offscreen;
        return cachedNewsprintCanvas;
      }
    }
  } catch {
    // Non-DOM test environments without offscreen canvas support fall back to direct paint.
  }
  return null;
}

export function newsprint(c: Ink) {
  const cached = typeof c.drawImage === 'function' ? getCachedNewsprintCanvas() : null;
  if (cached) {
    c.drawImage(cached as CanvasImageSource, 0, 0);
    return;
  }
  paintNewsprint(c);
}
export function diamond(c: Ink, x: number, y: number, r: number, color = INK) {
  c.fillStyle = color; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill();
}

/** Truncate a single line to fit maxW in print pixels using Unicode-safe characters. */
export function truncateCanvasText(c: Ink, text: string, maxW: number, t: Type): string {
  set(c, t);
  const clean = text.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!clean || c.measureText(clean).width <= maxW) return clean;
  const chars = Array.from(clean);
  while (chars.length > 1 && c.measureText(`${chars.join('').trimEnd()}…`).width > maxW) {
    chars.pop();
  }
  return `${chars.join('').trimEnd()}…`;
}

/** Single-line archive wire flash ("Tin Vắn Hồ Sơ"), auto-fitted with safe truncation and zero wrap. */
export function dramaWireBlock(c: Ink, text: string | undefined, w: number): { h: number; draw: (x: number, y: number) => void } {
  const clean = text?.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!clean || w <= 40) return { h: 0, draw() {} };
  const diamondR = 3.2;
  const flankGap = 12;
  const maxTextW = Math.max(60, w - (diamondR * 2 + flankGap) * 2 - 4);
  const font = fit(c, clean, maxTextW, type(22, 700, LABEL), 15);
  const display = truncateCanvasText(c, clean, maxTextW, font);
  set(c, font);
  const metrics = c.measureText(display);
  const textW = metrics.width;
  const ascent = Math.max(metrics.actualBoundingBoxAscent, font.size * 0.76);
  const descent = Math.max(metrics.actualBoundingBoxDescent, font.size * 0.22);
  const padY = 4;
  const h = Math.ceil(ascent + descent + padY * 2);

  return {
    h,
    draw(x: number, y: number) {
      const cx = x + w / 2;
      const baseline = y + padY + ascent;
      line(c, display, cx, baseline - font.size * 0.94, font, 'center', RED);
      const midY = baseline - font.size * 0.30;
      const offset = textW / 2 + flankGap;
      if (offset + diamondR <= w / 2) {
        diamond(c, cx - offset, midY, diamondR, RED);
        diamond(c, cx + offset, midY, diamondR, RED);
      }
    },
  };
}
function verticallyCentreRows(c: Ink, rows: string[], t: Type, top: number, bottom: number) {
  set(c, t);
  const first = c.measureText(rows[0] || '');
  const last = c.measureText(rows.at(-1) || '');
  const ascent = Math.max(first.actualBoundingBoxAscent, t.size * .72);
  const descent = Math.max(last.actualBoundingBoxDescent, t.size * .20);
  const step = safeLeading(c, rows, t, Math.ceil(t.size * 1.12));
  const depth = ascent + Math.max(0, rows.length - 1) * step + descent;
  return { ascent, step, depth, firstBaseline: top + (bottom - top - depth) / 2 + ascent };
}

/** Centre the dateline's measured ink between its two enclosing rules. */
export function dateline(c: Ink, d: SessionShareCardData, top = 127, bottom = 168, w = INNER) {
  const ruleName = d.mode === 'coop' ? 'Co-op' : d.mode === 'win_only' ? 'Win only'
    : d.lowestScoreWins ? 'Low wins' : 'High wins';
  const text = [d.gameTitle, d.locationName, d.durationFormatted, d.playerCountFormatted, d.dateFormatted, d.issueLabel, ruleName]
    .filter(Boolean).join(' · ');
  let chosen = type(27, 600), rows = wrap(c, text, w, chosen, true);
  for (let size = 27; size >= 1; size--) {
    const candidate = type(size, 600), candidateRows = wrap(c, text, w, candidate, true);
    const measured = verticallyCentreRows(c, candidateRows, candidate, top, bottom);
    if (measured.depth <= bottom - top - 8 || size === 1) {
      chosen = candidate; rows = candidateRows; break;
    }
  }
  const measured = verticallyCentreRows(c, rows, chosen, top, bottom);
  lines(c, rows, W / 2, measured.firstBaseline - chosen.size * .94, chosen, measured.step, 'center');
}

/** Print the complete running head, including the dateline's closing rule. */
export function pressMasthead(c: Ink, format: ShareCardFormat, d: SessionShareCardData): number {
  const mid = W / 2, label = editionLabel[format], kicker = type(23, 600, TEXT, true);
  const half = width(c, label, kicker) / 2 + 15;
  pair(c, M, 31, mid - half - M); pair(c, mid + half, 31, mid - half - M);
  // The label sits on the 31/36 double-rule axis, not in the paper margin above it.
  const labelInk = verticallyCentreRows(c, [label], kicker, 22, 45);
  line(c, label, mid, labelInk.firstBaseline - kicker.size * .94, kicker, 'center', RED);

  const [left, right] = NAMEPLATE, gutter = 76;
  const title = fit(c, left + right, INNER - gutter - 12, type(65, 900, FACE), 38);
  const crest = mid + (width(c, left, title) - width(c, right, title)) / 2;
  // Centre the actual capitals (including the stacked accents) around the engraved mark.
  const m = c.measureText(left + right), cy = 83;
  const top = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - title.size * .94;
  line(c, left, crest - gutter / 2, top, title, 'right');
  line(c, right, crest + gutter / 2, top, title);
  die(c, crest, cy - 1, 22);

  rule(c, M, 127, W - M, 127, 1.8);
  const datelineTop = 127, bottom = 168;
  dateline(c, d, datelineTop, bottom);
  rule(c, M, bottom, W - M, bottom);
  return bottom;
}

// An engraved die, drawn as three facets rather than an emoji or an avatar sticker.
export function die(c: Ink,x: number,y: number,r: number) {
  c.save(); c.translate(x,y); c.scale(r,r); c.strokeStyle=INK;c.lineWidth=.055;
  const faces=[[[0,-1],[.94,-.48],[0,.07],[-.94,-.48]], [[-.94,-.48],[0,.07],[0,1.12],[-.94,.53]], [[0,.07],[.94,-.48],[.94,.53],[0,1.12]]];
  for(const f of faces){c.beginPath(); f.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.closePath();c.fillStyle=PAPER;c.fill();c.stroke();}
  for(let i=0;i<6;i++)rule(c,.68+i*.04,-.22-i*.023,.68+i*.04,.68-i*.023,.014);
  c.fillStyle=INK; for(const [a,b,angle] of [[0,-.48,0],[-.65,-.08,.52],[-.28,.55,.52],[.23,.33,-.52],[.46,.2,-.52],[.26,.7,-.52],[.49,.57,-.52]]){c.beginPath();c.ellipse(a,b,.105,.075,angle,0,2*Math.PI);c.fill();} c.restore();
}

const clampVintage = (val: number, min: number, max: number): number => Math.max(min, Math.min(max, val));

interface MarginSummary {
  rightBadge: string;
  ledgerValue: string;
  isTieBreaker: boolean;
}

function resolveWinnerMargin(d: SessionShareCardData, part: PartitionedPlayers): MarginSummary {
  if (d.mode === 'coop') {
    return {
      rightBadge: d.coopOutcome === 'won' ? 'TEAM WIN' : 'TEAM LOSS',
      ledgerValue: d.coopOutcome === 'won' ? 'Won' : 'Lost',
      isTieBreaker: false,
    };
  }
  if (d.mode === 'win_only') {
    return {
      rightBadge: part.heroWinners.length > 1 ? 'TIED 1ST' : 'VICTORY',
      ledgerValue: part.heroWinners.length > 1 ? 'Shared' : 'Win Only',
      isTieBreaker: false,
    };
  }
  const all = d.leaderboard ?? [];
  const winners = all.filter((p) => p.isWinner);
  const runners = all.filter((p) => !p.isWinner);
  if (winners.length >= 2) {
    return {
      rightBadge: winners.length >= 3 ? `${winners.length}-WAY TIE` : 'TIED 1ST',
      ledgerValue: 'Shared',
      isTieBreaker: false,
    };
  }
  const wScore = winners[0]?.score;
  const rScore = runners[0]?.score;
  if (typeof wScore === 'number' && Number.isFinite(wScore) && typeof rScore === 'number' && Number.isFinite(rScore)) {
    const diff = Math.abs(wScore - rScore);
    if (diff === 0) {
      return { rightBadge: 'TIE-BREAKER', ledgerValue: 'Tie-break', isTieBreaker: true };
    }
    return {
      rightBadge: d.lowestScoreWins ? `-${diff} LOW` : `+${diff} AHEAD`,
      ledgerValue: d.lowestScoreWins ? `-${diff} pts` : `+${diff} pts`,
      isTieBreaker: false,
    };
  }
  return { rightBadge: 'VICTORY', ledgerValue: '—', isTieBreaker: false };
}

function drawVintageWinnerPanel(
  c: Ink,
  d: SessionShareCardData,
  part: PartitionedPlayers,
  margin: MarginSummary,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const rightEdge = x + w;
  c.save();
  c.fillStyle = VINTAGE_COLORS.panelBg;
  c.fillRect(x, y, w, h);
  c.fillStyle = VINTAGE_COLORS.ink;
  c.fillRect(x, y, w, 3.5);
  c.restore();
  drawRule(c, x, y + h, rightEdge, y + h, VINTAGE_COLORS.ink, 1.5);

  const centerY = Math.round(y + h / 2 + 1);

  if ((part.heroKind === 'single_winner' || part.heroKind === 'win_only') && part.heroWinners.length === 1) {
    const winner = part.heroWinners[0];
    const splitX = x + 310; // left 310px | right 208px
    drawRule(c, splitX, y + 18, splitX, y + h - 16, VINTAGE_COLORS.panelRule, 1);

    const wR = 44; // 88px diameter ((44 + 1.5)*2 = 91 >= 90 legacy check)
    drawVintageCircularAvatar(c, winner.cameo, x + 16 + wR, centerY, wR, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.ledgerBg,
      textColor: VINTAGE_COLORS.ink,
    });
    const tx = x + 16 + wR * 2 + 14;
    const tw = Math.max(92, splitX - 12 - tx);
    const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.10);
    const nameF = edFit(c, winner.playerName, tw, edFont(VINTAGE_SERIF, 34, 700), 22);
    const nameDisp = edTruncate(c, winner.playerName, tw, nameF);
    // Subtitle NEVER repeats the margin and NEVER repeats "Play #"
    const rawSub = margin.isTieBreaker
      ? 'Tie-breaker Winner'
      : d.locationName
        ? `Champion · ${d.locationName}`
        : 'Table Champion';
    const subF = edFont(VINTAGE_SERIF, 15.5, 400, true);
    const subDisp = edTruncate(c, rawSub, tw, subF);
    const bBox = edMeasureBox(c, part.heroBadge, badgeF);
    const nBox = edMeasureBox(c, nameDisp, nameF);
    const sBox = edMeasureBox(c, subDisp, subF);
    const blockH = bBox.height + 5 + nBox.height + 5 + sBox.height;
    let wy = Math.round(centerY - blockH / 2);
    edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', VINTAGE_COLORS.burgundy);
    wy += bBox.height + 5;
    edDrawLine(c, nameDisp, tx, wy, nameF, 'left', VINTAGE_COLORS.ink);
    wy += nBox.height + 5;
    edDrawLine(c, subDisp, tx, wy, subF, 'left', VINTAGE_COLORS.muted);

    const rPaneCx = Math.round((splitX + rightEdge) / 2);
    const rPaneMaxW = rightEdge - splitX - 18;
    const tagF = edFit(c, margin.rightBadge, rPaneMaxW, edFont(VINTAGE_SERIF, 13.5, 700, false, 0.08), 11);
    const tagDisp = edTruncate(c, margin.rightBadge, rPaneMaxW, tagF);
    const tagBox = edMeasureBox(c, tagDisp, tagF);

    if (winner.scoreFormatted) {
      const unitF = edFont(VINTAGE_SERIF, 17, 700, false, 0.05);
      const unitW = edWidth(c, 'PTS', unitF);
      const scoreF = edFit(c, winner.scoreFormatted, Math.max(52, rPaneMaxW - unitW - 6), edFont(VINTAGE_SERIF, 52, 800), 34);
      const scoreBox = edMeasureBox(c, winner.scoreFormatted, scoreF);
      const rH = scoreBox.height + 8 + tagBox.height;
      const ry = Math.round(centerY - rH / 2);
      drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', rPaneCx, ry, scoreF, unitF, 'center', VINTAGE_COLORS.burgundy, VINTAGE_COLORS.burgundy, 6);
      edDrawLine(c, tagDisp, rPaneCx, ry + scoreBox.height + 8, tagF, 'center', VINTAGE_COLORS.ink);
    } else {
      const winF = edFont(VINTAGE_SERIF, 30, 800, false, 0.04);
      const winBox = edMeasureBox(c, 'VICTORY', winF);
      const rH = winBox.height + 8 + tagBox.height;
      const ry = Math.round(centerY - rH / 2);
      edDrawLine(c, 'VICTORY', rPaneCx, ry, winF, 'center', VINTAGE_COLORS.burgundy);
      edDrawLine(c, tagDisp, rPaneCx, ry + winBox.height + 8, tagF, 'center', VINTAGE_COLORS.ink);
    }
    return;
  }

  if ((part.heroKind === 'co_winners' || part.heroKind === 'win_only') && part.heroWinners.length === 2) {
    const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.12);
    const coBadge = d.mode === 'win_only' ? 'CO-WINNERS · SHARED WIN' : 'CO-WINNERS · SHARED 1ST';
    edDrawLine(c, coBadge, x + w / 2, y + 18, badgeF, 'center', VINTAGE_COLORS.burgundy);
    drawRule(c, x + 20, y + 40, rightEdge - 20, y + 40, VINTAGE_COLORS.panelRule, 0.8);
    const coR = 25;
    const startCoY = y + 49;
    const coGap = 12;
    part.heroWinners.slice(0, 2).forEach((wn, idx) => {
      const rowCy = startCoY + coR + idx * (coR * 2 + coGap);
      drawVintageCircularAvatar(c, wn.cameo, x + 20 + coR, rowCy, coR, {
        ringColor: VINTAGE_COLORS.ink,
        ringWidth: 2,
        bgColor: VINTAGE_COLORS.ledgerBg,
        textColor: VINTAGE_COLORS.ink,
      });
      const tx = x + 20 + coR * 2 + 16;
      const tw = rightEdge - 20 - tx - 120;
      const nF = edFit(c, wn.playerName, Math.max(96, tw), edFont(VINTAGE_SERIF, 27, 700), 18);
      const nDisp = edTruncate(c, wn.playerName, Math.max(96, tw), nF);
      const nBox = edMeasureBox(c, nDisp, nF);
      edDrawLine(c, nDisp, tx, Math.round(rowCy - nBox.height / 2), nF, 'left', VINTAGE_COLORS.ink);
      if (wn.scoreFormatted) {
        const uF = edFont(VINTAGE_SERIF, 15, 700, false, 0.05);
        const sF = edFont(VINTAGE_SERIF, 30, 800);
        const sBox = edMeasureBox(c, wn.scoreFormatted, sF);
        drawScoreWithUnit(c, wn.scoreFormatted, 'PTS', rightEdge - 20, Math.round(rowCy - sBox.height / 2), sF, uF, 'right', VINTAGE_COLORS.burgundy, VINTAGE_COLORS.burgundy, 6);
      } else {
        const wF = edFont(VINTAGE_SERIF, 18, 700, false, 0.06);
        const wBox = edMeasureBox(c, 'WIN', wF);
        edDrawLine(c, 'WIN', rightEdge - 20, Math.round(rowCy - wBox.height / 2), wF, 'right', VINTAGE_COLORS.burgundy);
      }
    });
    return;
  }

  const splitX = x + 318;
  drawRule(c, splitX, y + 18, splitX, y + h - 16, VINTAGE_COLORS.panelRule, 1);
  const bR = 36;
  const cx = x + 18 + bR;
  const accent = d.mode === 'coop' && d.coopOutcome === 'won' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.burgundy;
  c.save();
  c.beginPath();
  c.ellipse(cx, centerY, bR, bR, 0, 0, Math.PI * 2);
  c.fillStyle = VINTAGE_COLORS.ledgerBg;
  c.fill();
  c.strokeStyle = VINTAGE_COLORS.ink;
  c.lineWidth = 2;
  c.stroke();
  const badgeGlyph = d.mode === 'coop' ? 'CO' : part.heroKind === 'multi_tie' ? '=' : '★';
  const glyphF = edFont(VINTAGE_SERIF, badgeGlyph.length > 1 ? 23 : 30, 700);
  const gBox = edMeasureBox(c, badgeGlyph, glyphF);
  edDrawLine(c, badgeGlyph, cx, Math.round(centerY - gBox.height / 2), glyphF, 'center', accent);
  c.restore();

  const tx = x + 18 + bR * 2 + 16;
  const tw = Math.max(96, splitX - 12 - tx);
  const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.09);
  const mainText =
    d.mode === 'coop'
      ? d.coopOutcome === 'won'
        ? 'Team Victory'
        : 'Team Defeat'
      : part.heroWinners.length > 1
        ? 'Co-Winners'
        : part.heroLeadShort || 'SHARED WIN';
  const mainF = edFit(c, mainText, tw, edFont(VINTAGE_SERIF, 30, 700), 20);
  const mainDisp = edTruncate(c, mainText, tw, mainF);
  const subRaw =
    d.mode === 'win_only' && part.heroWinners.length >= 3
      ? part.heroWinners.map((w) => w.playerName).join(' · ')
      : d.locationName || d.playerCountFormatted || 'Table Session';
  const subF = edFont(VINTAGE_SERIF, 15.5, 400, true);
  const subDisp = edTruncate(c, subRaw, tw, subF);
  const bBox = edMeasureBox(c, part.heroBadge, badgeF);
  const mBox = edMeasureBox(c, mainDisp, mainF);
  const sBox = edMeasureBox(c, subDisp, subF);
  const blockH = bBox.height + 5 + mBox.height + 5 + sBox.height;
  let wy = Math.round(centerY - blockH / 2);
  edDrawLine(c, edTruncate(c, part.heroBadge, tw, badgeF), tx, wy, badgeF, 'left', accent);
  wy += bBox.height + 5;
  edDrawLine(c, mainDisp, tx, wy, mainF, 'left', VINTAGE_COLORS.ink);
  wy += mBox.height + 5;
  edDrawLine(c, subDisp, tx, wy, subF, 'left', VINTAGE_COLORS.muted);

  const rPaneCx = Math.round((splitX + rightEdge) / 2);
  const rPaneMaxW = rightEdge - splitX - 18;
  const rightMain = part.heroScoreFormatted
    ? part.heroScoreFormatted
    : d.mode === 'coop'
      ? (d.coopOutcome === 'won' ? 'WON' : 'LOST')
      : d.mode === 'win_only'
        ? 'WIN'
        : 'TIE';
  const rightSub = part.heroScoreFormatted ? 'PTS' : margin.rightBadge;
  const rScoreF = edFit(c, rightMain, rPaneMaxW, edFont(VINTAGE_SERIF, part.heroScoreFormatted ? 46 : 30, 800), 22);
  const rScoreBox = edMeasureBox(c, rightMain, rScoreF);
  const rSubF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
  const rSubDisp = edTruncate(c, rightSub, rPaneMaxW, rSubF);
  const rSubBox = edMeasureBox(c, rSubDisp, rSubF);
  const rH = rScoreBox.height + 6 + rSubBox.height;
  const ry = Math.round(centerY - rH / 2);
  edDrawLine(c, rightMain, rPaneCx, ry, rScoreF, 'center', accent);
  edDrawLine(c, rSubDisp, rPaneCx, ry + rScoreBox.height + 6, rSubF, 'center', VINTAGE_COLORS.ink);
}

function drawVintagePullQuote(
  c: Ink,
  lines: readonly string[],
  quoteF: ReturnType<typeof edFont>,
  x: number,
  y: number,
  w: number,
  padY = 12
): number {
  if (!lines.length) return 0;
  const qM = edMeasureLines(c, lines, quoteF, 1.30);
  const totalH = padY * 2 + qM.height;
  drawRule(c, x, y, x + w, y, VINTAGE_COLORS.panelRule, 0.9);
  drawRule(c, x, y + totalH, x + w, y + totalH, VINTAGE_COLORS.panelRule, 0.9);
  c.save();
  c.fillStyle = VINTAGE_COLORS.burgundy;
  c.fillRect(x, y + padY, 3.5, Math.max(20, qM.height));
  c.restore();
  edDrawLines(c, lines, x + 16, y + padY, quoteF, 'left', VINTAGE_COLORS.subInk, 1.30);
  return totalH;
}

function drawArchiveBookplate(c: Ink, d: SessionShareCardData, dx: number, dy: number, w: number, h: number): void {
  c.save();
  c.fillStyle = VINTAGE_COLORS.panelBg;
  c.fillRect(dx, dy, w, h);
  c.strokeStyle = VINTAGE_COLORS.ink;
  c.lineWidth = 1.5;
  c.strokeRect(dx, dy, w, h);
  c.restore();

  const cx = dx + w / 2;
  const cy = dy + h / 2;
  const pKickF = edFont(VINTAGE_SERIF, 13.5, 700, false, 0.12);
  const pTitleF = edFit(c, d.gameTitle, w - 52, edFont(VINTAGE_SERIF, 34, 700), 22);
  const pTitleRows = edWrap(c, d.gameTitle, w - 52, pTitleF, { balanced: true, maxLines: 2 });
  const pTitleM = edMeasureLines(c, pTitleRows, pTitleF, 1.15);
  const pMeta = [d.locationName, d.dateFormatted].filter(Boolean).join(' · ');
  const pMetaF = edFont(VINTAGE_SERIF, 15.5, 400, true);
  const innerH = 28 + pTitleM.height + (pMeta ? 30 : 0);
  let py = Math.round(cy - innerH / 2);
  edDrawLine(c, 'EDITION ARCHIVE', cx, py, pKickF, 'center', VINTAGE_COLORS.burgundy);
  py += 28;
  edDrawLines(c, pTitleRows, cx, py, pTitleF, 'center', VINTAGE_COLORS.ink, 1.15);
  py += pTitleM.height + 12;
  if (pMeta) {
    drawRule(c, dx + 68, py - 4, dx + w - 68, py - 4, VINTAGE_COLORS.divider, 1);
    edDrawLine(c, edTruncate(c, pMeta, w - 52, pMetaF), cx, py + 6, pMetaF, 'center', VINTAGE_COLORS.muted);
  }
}

function resolveModeLabel(d: SessionShareCardData): string {
  if (d.mode === 'coop') return d.coopOutcome === 'won' ? 'Co-op Victory' : 'Co-op Defeat';
  if (d.mode === 'win_only') return 'Win / Loss';
  return d.lowestScoreWins ? 'Low Score Wins' : 'High Score Wins';
}

function resolveTopShareLabel(d: SessionShareCardData): string | null {
  if (d.mode !== 'points' || !d.leaderboard?.length) return null;
  const winner = d.leaderboard.find((p) => p.isWinner);
  if (!winner || winner.score <= 0) return null;
  const totalPos = d.leaderboard.reduce((sum, p) => sum + (Number.isFinite(p.score) && p.score > 0 ? p.score : 0), 0);
  if (totalPos <= 0) return null;
  return `${Math.round((winner.score / totalPos) * 100)}% of pts`;
}

/**
 * Pure Canvas 2D Authentic Vintage Letterpress Broadsheet renderer for Session Share Card (1080x1350).
 * Top-anchored, flush-bottom 2-branch layout eliminating dead space for both sparse (1–3p / Co-op)
 * and dense (4–8+p) tables. Uses IM Fell English SC + Newsreader exclusively.
 */
export function drawModernBroadsheet(
  c: Ink,
  d: SessionShareCardData,
  image: HTMLImageElement | null,
  _photo: boolean,
  cameos: readonly Cameo[],
  runnerAvatars: RunnerAvatarMap = new Map()
): AdaptiveLayoutMetrics {
  // 1. Aged letterpress newsprint background (#EFE6D2 + vignette + deterministic grain)
  drawVintageNewsprintPaper(c, W, H);

  // 2. Single-line IM Fell English SC masthead ('The Table Chronicle') + top rule + folio strip
  const leftFolio = d.playNumber > 0
    ? `ISSUE ${d.playNumber} · ${(d.locationName || 'TABLETOP').toUpperCase()} EDITION`
    : d.locationName
      ? `${d.locationName.toUpperCase()} EDITION`
      : 'SPECIAL EDITION';
  const rightFolio = [d.durationFormatted, d.playerCountFormatted || `${d.leaderboard?.length ?? 0} PLAYERS`]
    .filter(Boolean)
    .join(' · ');
  const masthead = drawVintageBroadsheetMasthead(c, {
    leftText: leftFolio,
    centerText: d.dateFormatted,
    rightText: rightFolio,
  });

  // 3. Tier 1 — Compact Centered Editorial Header (y = 184 .. bodyRuleY)
  let y = masthead.headerBottomY + 20; // 204
  const kickerRaw = [d.gameTitle?.toUpperCase(), d.calloutBadge?.toUpperCase()].filter(Boolean).join(' · ');
  const kickerF = edFont(VINTAGE_SERIF, 14.5, 700, false, 0.08);
  const kickerDisplay = edTruncate(c, kickerRaw, 960, kickerF);
  const kickerH = edDrawLine(c, kickerDisplay, W / 2, y, kickerF, 'center', VINTAGE_COLORS.burgundy);
  y += Math.max(18, kickerH) + 6;

  const headlineTopY = y;
  const headlineText = (d.customHeadline || d.headline || d.gameTitle || '').trim().replace(/!{2,}$/, '!');
  let headF = edFont(VINTAGE_SERIF, 64, 700, false, 0);
  let headRows: string[] = [];
  let fittedSingle = false;
  for (let s = 64; s >= 58; s -= 1) {
    const candidate = edFont(VINTAGE_SERIF, s, 700, false, 0);
    if (edWidth(c, headlineText, candidate) <= 960) {
      headF = candidate;
      headRows = [headlineText];
      fittedSingle = true;
      break;
    }
  }
  if (!fittedSingle) {
    let headSize = 56;
    headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
    headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    while (headRows.length > 2 && headSize > 42) {
      headSize -= 2;
      headF = edFont(VINTAGE_SERIF, headSize, 700, false, 0);
      headRows = edWrap(c, headlineText, 960, headF, { balanced: true });
    }
    if (headRows.length > 2) {
      headRows = edWrap(c, headlineText, 960, headF, { maxLines: 2 });
    }
  }
  const headH = edDrawLines(c, headRows, W / 2, y, headF, 'center', VINTAGE_COLORS.ink, 1.08);
  y += headH;

  const subText = (d.subhead || '').trim();
  if (subText) {
    y += 10;
    let subF = edFont(VINTAGE_SERIF, 23, 400, true, 0);
    let subRows = edWrap(c, subText, 920, subF, { balanced: true });
    if (subRows.length > 2) {
      subF = edFont(VINTAGE_SERIF, 20, 400, true, 0);
      subRows = edWrap(c, subText, 920, subF, { maxLines: 2 });
    }
    const subH = edDrawLines(c, subRows, W / 2, y, subF, 'center', VINTAGE_COLORS.subInk, 1.24);
    y += subH;
  }

  const headlineBottomY = y;
  const bodyRuleY = y + 16;
  drawRule(c, VINTAGE_PAD_X, bodyRuleY, VINTAGE_RIGHT, bodyRuleY, VINTAGE_COLORS.ink, 1.5);
  // STRICTLY top-anchored body (NO vertical centering float!)
  const colTopY = bodyRuleY + 18;
  const footerTopY = VINTAGE_FOOTER_TOP_Y; // 1244
  const bodyBottomY = 1226;

  const part = partitionSharePlayers(d, cameos);
  const vitals = computeMatchVitals(d);
  const margin = resolveWinnerMargin(d, part);
  const isLargeTable = d.mode !== 'coop' && part.boardRows.length >= 3;

  const leftX = VINTAGE_PAD_X; // 48
  const leftW = 430; // 48..478
  const dividerX = 496;
  const rightX = 514;
  const rightW = VINTAGE_RIGHT - rightX; // 518 (514..1032)

  const captionRaw = d.playNumber > 0 ? `Play #${d.playNumber} · ${d.gameTitle}` : d.gameTitle;
  const captionF = edFont(VINTAGE_SERIF, 16.5, 400, true, 0);
  const captionDisp = edTruncate(c, captionRaw, leftW, captionF);
  const captionBox = edMeasureBox(c, captionDisp, captionF);
  const captionGap = 8;

  const dispatchText = (d.customDispatch || d.dispatch || '').trim();
  const loreText = (d.footer || '').trim();
  const hasImage = Boolean(image && image.naturalWidth > 0 && image.naturalHeight > 0);
  const imgAspect = hasImage && image ? image.naturalWidth / image.naturalHeight : 0.72;

  let imageRect: BoxRect;
  let frameRect: BoxRect;

  if (isLargeTable) {
    // =========================================================================
    // BRANCH 1 — Dense Table (4–8+ players): Full-width RUNNERS-UP at bottom
    // + flush 2-column spread from colTopY to midBottomY = runnersTopY - 18
    // =========================================================================
    const isTwoCol = part.boardRows.length >= 5;
    const maxBoardRows = isTwoCol ? (part.boardOverflow > 0 ? 6 : 8) : 4;
    const visibleRows = part.boardRows.slice(0, maxBoardRows);
    const totalOverflow = part.boardOverflow + Math.max(0, part.boardRows.length - visibleRows.length);
    const gridRows = isTwoCol ? Math.ceil(visibleRows.length / 2) : Math.max(1, visibleRows.length);
    const headerBandH = 42;
    const rowH = isTwoCol ? 40 : 46;
    const runnersH = clampVintage(headerBandH + gridRows * rowH + (totalOverflow > 0 ? 24 : 0) + 10, 184, 265);
    const runnersTopY = bodyBottomY - runnersH;
    const midBottomY = runnersTopY - 18;
    const midH = Math.max(360, midBottomY - colTopY);

    drawRule(c, dividerX, colTopY, dividerX, midBottomY, VINTAGE_COLORS.divider, 1.2);

    // Left Column (starts AT colTopY!)
    const maxCoverHNoBox = Math.max(300, midH - 34);
    let coverW = leftW;
    let coverH: number;
    if (hasImage && image) {
      coverH =
        imgAspect < 0.85
          ? Math.min(maxCoverHNoBox, Math.round(leftW / imgAspect))
          : clampVintage(Math.round(leftW / imgAspect), 320, Math.min(430, Math.max(320, midH - 120)));
      imageRect = { x: leftX, y: colTopY, w: coverW, h: coverH };
      drawNewsprintTonedImage(c, image, leftX, colTopY, coverW, coverH, {
        focalY: 0.50,
        borderWidth: 1.5,
        borderColor: VINTAGE_COLORS.ink,
      });
    } else {
      coverH = Math.min(maxCoverHNoBox, 420);
      imageRect = { x: leftX, y: colTopY, w: coverW, h: coverH };
      drawArchiveBookplate(c, d, leftX, colTopY, coverW, coverH);
    }
    frameRect = imageRect;
    const capY = colTopY + coverH + captionGap;
    edDrawLine(c, captionDisp, leftX + leftW / 2, capY, captionF, 'center', VINTAGE_COLORS.muted);
    const captionBottom = capY + captionBox.height;

    const leftRem = midBottomY - captionBottom;
    if (leftRem >= 90) {
      const boxTop = captionBottom + 16;
      const editionRows: VintageDottedTableRow[] = [
        ...(d.locationName ? [{ label: 'Venue', value: d.locationName }] : []),
        ...(d.durationFormatted ? [{ label: 'Duration', value: d.durationFormatted }] : []),
        ...(d.playerCountFormatted ? [{ label: 'Players', value: d.playerCountFormatted }] : []),
        { label: 'Mode', value: resolveModeLabel(d) },
      ];
      drawVintageDottedTableBox(c, {
        x: leftX,
        y: boxTop,
        w: leftW,
        h: midBottomY - boxTop,
        title: 'EDITION DETAILS',
        rows: editionRows,
        bgColor: VINTAGE_COLORS.panelBg,
        topBarWidth: 2,
        bottomRuleWidth: 1.2,
      });
    }

    // Right Column (FLUSH colTopY .. midBottomY)
    const winBoxH = part.heroKind === 'co_winners' ? 166 : 146;
    drawVintageWinnerPanel(c, d, part, margin, rightX, colTopY, rightW, winBoxH);
    let rY = colTopY + winBoxH;

    // Reserve minimum height for Quote + 1-row Ledger (68px); 2-pass tight spacing gives surplus to DISPATCH & PULL QUOTE
    const quoteF = edFont(VINTAGE_SERIF, 21, 400, true);
    let quoteLines: string[] = [];
    let quoteTextH = 0;
    let quotePadY = 12;
    if (loreText) {
      const cleanQ = `“${loreText.replace(/^[“"]+|[”"]+$/g, '')}”`;
      quoteLines = edWrap(c, cleanQ, rightW - 18, quoteF, { balanced: true, maxLines: 3 });
      quoteTextH = edMeasureLines(c, quoteLines, quoteF, 1.30).height;
    }
    const baseQuoteH = quoteLines.length > 0 ? quoteTextH + quotePadY * 2 : 0;
    const minLedgerH = 68;
    const dispatchBodySize = dispatchText.length > 220 ? 20.5 : dispatchText.length > 175 ? 23 : 24;
    const dispatchLeading = 1.50;
    const maxDispatchH = Math.max(84, midBottomY - rY - 20 - (baseQuoteH > 0 ? 18 + baseQuoteH : 0) - 20 - minLedgerH);

    const measuredDispatchH = dispatchText
      ? drawVintageDropCapParagraph(c, {
          text: dispatchText,
          x: rightX,
          y: rY + 20,
          w: rightW,
          boxSize: 54,
          capFontSize: 38,
          bodySize: dispatchBodySize,
          bodyMinSize: 16.5,
          bodyWeight: 400,
          leadingRatio: dispatchLeading,
          maxHeight: maxDispatchH,
          measureOnly: true,
        })
      : 0;

    let dispatchGap = 20;
    let quoteGap = 18;
    let ledgerGap = 20;
    const canShowQuote =
      quoteLines.length > 0 &&
      midBottomY - (rY + (dispatchText ? dispatchGap + measuredDispatchH : 0) + quoteGap + baseQuoteH + ledgerGap) >= minLedgerH;

    const baseRemForLedger =
      midBottomY -
      (rY + (dispatchText ? dispatchGap + measuredDispatchH : 0) + (canShowQuote ? quoteGap + baseQuoteH : 0) + ledgerGap);
    if (baseRemForLedger > 136) {
      let surplus = baseRemForLedger - 136;
      const addDispatchGap = Math.min(6, surplus);
      dispatchGap += addDispatchGap;
      surplus -= addDispatchGap;
      if (canShowQuote && surplus > 0) {
        const addPad = Math.min(4, Math.floor(surplus / 2));
        quotePadY += addPad;
        surplus -= addPad * 2;
        const addQuoteGap = Math.min(10, surplus);
        quoteGap += addQuoteGap;
        surplus -= addQuoteGap;
      }
      if (surplus > 0) {
        ledgerGap += Math.min(8, surplus);
      }
    }

    if (dispatchText) {
      const dH = drawVintageDropCapParagraph(c, {
        text: dispatchText,
        x: rightX,
        y: rY + dispatchGap,
        w: rightW,
        boxSize: 54,
        capFontSize: 38,
        bodySize: dispatchBodySize,
        bodyMinSize: 16.5,
        bodyWeight: 400,
        leadingRatio: dispatchLeading,
        maxHeight: maxDispatchH,
      });
      rY += dispatchGap + dH;
    }

    if (canShowQuote && midBottomY - (rY + quoteGap + quoteTextH + quotePadY * 2 + ledgerGap) >= minLedgerH) {
      const qDrawnH = drawVintagePullQuote(c, quoteLines, quoteF, rightX, rY + quoteGap, rightW, quotePadY);
      rY += quoteGap + qDrawnH;
    }

    // Flush MATCH LEDGER box expanding cleanly to 2 rows (6 cells) whenever space >= 124px
    const ledgerTopY = rY + ledgerGap;
    const ledgerH = Math.max(minLedgerH, midBottomY - ledgerTopY);
    c.save();
    c.fillStyle = VINTAGE_COLORS.panelBg;
    c.fillRect(rightX, ledgerTopY, rightW, ledgerH);
    c.fillStyle = VINTAGE_COLORS.ink;
    c.fillRect(rightX, ledgerTopY, rightW, 2);
    c.restore();
    drawRule(c, rightX, ledgerTopY + ledgerH, VINTAGE_RIGHT, ledgerTopY + ledgerH, VINTAGE_COLORS.ink, 1.2);

    const row1Cells =
      d.mode === 'points' && typeof vitals.tableAvg === 'number' && typeof vitals.spread === 'number'
        ? [
            { label: 'PLAY', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
            { label: 'TABLE AVG', value: `${vitals.tableAvg} pts` },
            { label: 'SPREAD', value: `${vitals.spread} pts` },
          ]
        : [
            { label: 'PLAY', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
            { label: 'MODE', value: d.mode === 'coop' ? (d.coopOutcome === 'won' ? 'CO-OP WON' : 'CO-OP LOST') : 'WIN / LOSS' },
            { label: 'PLAYERS', value: (d.playerCountFormatted || 'TABLE').replace(/\s+players?$/i, '') },
          ];

    const expandTwoRows = ledgerH >= 124;
    const topShare = resolveTopShareLabel(d);
    const finiteScores = d.mode === 'points'
      ? (d.leaderboard ?? []).map((p) => p.score).filter((s) => Number.isFinite(s))
      : [];
    const lowOrModeCell = finiteScores.length > 0
      ? { label: 'LOW SCORE', value: `${new Intl.NumberFormat('en-US').format(Math.min(...finiteScores))} pts` }
      : { label: 'MODE', value: d.mode === 'coop' ? 'CO-OP' : 'WIN / LOSS' };
    const row2Cells = [
      { label: 'MARGIN', value: margin.ledgerValue },
      topShare
        ? { label: 'TOP SHARE', value: topShare }
        : { label: 'PLAYERS', value: (d.playerCountFormatted || '—').replace(/\s+players?$/i, '') },
      lowOrModeCell,
    ];

    const drawLedgerRow = (cells: Array<{ label: string; value: string }>, ry: number, rh: number) => {
      const cellW = rightW / 3;
      const lblF = edFont(VINTAGE_SERIF, 11.5, 700, false, 0.08);
      cells.forEach((cell, idx) => {
        const cx0 = rightX + idx * cellW;
        const cellCx = Math.round(cx0 + cellW / 2);
        if (idx > 0) drawRule(c, cx0, ry + 10, cx0, ry + rh - 10, VINTAGE_COLORS.panelRule, 1);
        const maxW = Math.floor(cellW - 14);
        const valF = edFit(c, cell.value, maxW, edFont(VINTAGE_SERIF, 22, 700), 14);
        const valDisp = edTruncate(c, cell.value, maxW, valF);
        const lbBox = edMeasureBox(c, cell.label, lblF);
        const vbBox = edMeasureBox(c, valDisp, valF);
        const ch = lbBox.height + 4 + vbBox.height;
        const cy = Math.round(ry + (rh - ch) / 2);
        edDrawLine(c, cell.label, cellCx, cy, lblF, 'center', VINTAGE_COLORS.burgundy);
        edDrawLine(c, valDisp, cellCx, cy + lbBox.height + 4, valF, 'center', VINTAGE_COLORS.ink);
      });
    };

    if (expandTwoRows) {
      const rh = Math.floor(ledgerH / 2);
      drawLedgerRow(row1Cells, ledgerTopY, rh);
      drawRule(c, rightX + 14, ledgerTopY + rh, VINTAGE_RIGHT - 14, ledgerTopY + rh, VINTAGE_COLORS.panelRule, 0.9);
      drawLedgerRow(row2Cells, ledgerTopY + rh, ledgerH - rh);
    } else {
      drawLedgerRow(row1Cells, ledgerTopY, ledgerH);
    }

    // Bottom Full-Width RUNNERS-UP Table (x = 48..1032, flush to 1226)
    c.save();
    c.fillStyle = VINTAGE_COLORS.ink;
    c.fillRect(VINTAGE_PAD_X, runnersTopY, VINTAGE_CONTENT_W, 2.5);
    c.restore();
    drawRule(c, VINTAGE_PAD_X, runnersTopY + 5.5, VINTAGE_RIGHT, runnersTopY + 5.5, VINTAGE_COLORS.ink, 1);

    const boardLabelF = edFont(VINTAGE_SERIF, 14, 700, false, 0.08);
    edDrawLine(c, part.boardTitle, VINTAGE_PAD_X, runnersTopY + 14, boardLabelF, 'left', VINTAGE_COLORS.burgundy);
    const totalRunners = part.boardRows.length + part.boardOverflow;
    const cntText = `${totalRunners} CONTENDER${totalRunners === 1 ? '' : 'S'}`;
    const cntF = edFont(VINTAGE_SERIF, 12.5, 600, false, 0.06);
    edDrawLine(c, cntText, VINTAGE_RIGHT, runnersTopY + 15, cntF, 'right', VINTAGE_COLORS.muted);
    drawRule(c, VINTAGE_PAD_X, runnersTopY + 36, VINTAGE_RIGHT, runnersTopY + 36, VINTAGE_COLORS.rowRule, 1);

    const listAvailTop = runnersTopY + headerBandH;
    const listAvailBottom = bodyBottomY - (totalOverflow > 0 ? 24 : 8);
    const listAvailH = Math.max(40, listAvailBottom - listAvailTop);
    const effectiveRowH = isTwoCol
      ? clampVintage(Math.floor(listAvailH / gridRows), 34, 46)
      : clampVintage(Math.floor(listAvailH / gridRows), 38, 50);
    const listBlockH = effectiveRowH * gridRows;
    const listStartY = listAvailTop + Math.max(0, Math.round((listAvailH - listBlockH) / 2));

    const avR = isTwoCol ? 11.5 : 14;
    const rankF = edFont(VINTAGE_SERIF, isTwoCol ? 14.5 : 16, 600);
    const rankColW = Math.ceil(edWidth(c, '00', rankF));
    const nameF = edFont(VINTAGE_SERIF, isTwoCol ? 17.5 : 21, 600);
    const scoreF = edFont(VINTAGE_SERIF, isTwoCol ? 17.5 : 21, 700);
    const colGap = 36;
    const colW = isTwoCol ? Math.floor((VINTAGE_CONTENT_W - colGap) / 2) : VINTAGE_CONTENT_W;

    if (isTwoCol && visibleRows.length > gridRows) {
      const midRuleX = VINTAGE_PAD_X + colW + Math.floor(colGap / 2);
      drawRule(c, midRuleX, listStartY + 4, midRuleX, listStartY + listBlockH - 4, VINTAGE_COLORS.rowRule, 1);
    }

    visibleRows.forEach((row, idx) => {
      const colIdx = isTwoCol ? Math.floor(idx / gridRows) : 0;
      const rowInCol = isTwoCol ? idx % gridRows : idx;
      const cx0 = VINTAGE_PAD_X + colIdx * (colW + colGap);
      const cxRight = colIdx === 0 && isTwoCol ? cx0 + colW : VINTAGE_RIGHT;
      const rowTop = listStartY + rowInCol * effectiveRowH;
      const rowCy = rowTop + effectiveRowH / 2;

      drawVintageRunnerAvatar(c, row, runnerAvatars.get(row.playerId ?? ''), cx0 + avR, rowCy, avR, {
        ringColor: VINTAGE_COLORS.ink,
        ringWidth: 1.5,
        fallbackBg: VINTAGE_COLORS.muted,
        textColor: VINTAGE_COLORS.paper,
      });

      const rankX = cx0 + avR * 2 + 12;
      const rBox = edMeasureBox(c, row.rankText, rankF);
      edDrawLine(c, row.rankText, rankX, Math.round(rowCy - rBox.height / 2), rankF, 'left', VINTAGE_COLORS.muted);

      const rightText =
        row.scoreFormatted && row.deltaText
          ? `${row.scoreFormatted} (${row.deltaText})`
          : row.scoreFormatted
            ? row.scoreFormatted
            : 'PLAYED';
      const rightW = Math.ceil(edWidth(c, rightText, scoreF));
      const sBox = edMeasureBox(c, rightText, scoreF);
      edDrawLine(c, rightText, cxRight, Math.round(rowCy - sBox.height / 2), scoreF, 'right', VINTAGE_COLORS.ink);

      const nameX = rankX + rankColW + 12;
      const maxNameW = Math.max(48, cxRight - rightW - 14 - nameX);
      const nameDisp = edTruncate(c, row.playerName, maxNameW, nameF);
      const nameW = Math.ceil(edWidth(c, nameDisp, nameF));
      const nBox = edMeasureBox(c, nameDisp, nameF);
      edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nBox.height / 2), nameF, 'left', VINTAGE_COLORS.ink);

      drawVintageDottedLeader(c, nameX + nameW + 10, cxRight - rightW - 10, rowCy + Math.round(nBox.height * 0.18), VINTAGE_COLORS.ruleLight);

      const hasNextInCol =
        rowInCol < gridRows - 1 &&
        idx + 1 < visibleRows.length &&
        (!isTwoCol || Math.floor((idx + 1) / gridRows) === colIdx);
      if (hasNextInCol) {
        drawRule(c, cx0, rowTop + effectiveRowH, cxRight, rowTop + effectiveRowH, VINTAGE_COLORS.rowRuleSoft, 0.8);
      }
    });

    if (totalOverflow > 0) {
      const overF = edFont(VINTAGE_SERIF, 14.5, 500, true);
      edDrawLine(c, `+${totalOverflow} more`, VINTAGE_PAD_X, bodyBottomY - 22, overF, 'left', VINTAGE_COLORS.burgundy);
    }
  } else {
    // =========================================================================
    // BRANCH 2 — Sparse Table (1–3 players or Co-op): Full 2-col spread
    // FLUSH from colTopY straight down to bodyBottomY = 1226!
    // =========================================================================
    drawRule(c, dividerX, colTopY, dividerX, bodyBottomY, VINTAGE_COLORS.divider, 1.2);

    // Left Column: Large Toned Cover + Caption + MATCH REPORT flush to 1226
    const coverW = leftW;
    const coverH = hasImage && image
      ? clampVintage(Math.round(leftW / imgAspect), 360, 560)
      : 440;
    imageRect = { x: leftX, y: colTopY, w: coverW, h: coverH };
    frameRect = imageRect;

    if (hasImage && image) {
      drawNewsprintTonedImage(c, image, leftX, colTopY, coverW, coverH, {
        focalY: 0.50,
        borderWidth: 1.5,
        borderColor: VINTAGE_COLORS.ink,
      });
    } else {
      drawArchiveBookplate(c, d, leftX, colTopY, coverW, coverH);
    }
    const capY = colTopY + coverH + captionGap;
    edDrawLine(c, captionDisp, leftX + leftW / 2, capY, captionF, 'center', VINTAGE_COLORS.muted);
    const reportTopY = capY + captionBox.height + 18;

    const reportRows: VintageDottedTableRow[] = [
      { label: 'Play Number', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
      ...(d.mode === 'points' && typeof vitals.tableAvg === 'number'
        ? [{ label: 'Table Average', value: `${vitals.tableAvg} pts` }]
        : []),
      ...(d.mode === 'points' && typeof vitals.spread === 'number'
        ? [{ label: 'Score Spread', value: `${vitals.spread} pts` }]
        : []),
      { label: d.mode === 'coop' ? 'Outcome' : 'Winning Margin', value: margin.ledgerValue },
      ...(d.durationFormatted ? [{ label: 'Session Time', value: d.durationFormatted }] : []),
      ...(d.locationName ? [{ label: 'Location', value: d.locationName }] : []),
      ...(d.playerCountFormatted ? [{ label: 'Players', value: d.playerCountFormatted }] : []),
    ];
    drawVintageDottedTableBox(c, {
      x: leftX,
      y: reportTopY,
      w: leftW,
      h: Math.max(80, bodyBottomY - reportTopY),
      title: 'MATCH REPORT',
      rightTag: d.dateFormatted,
      rows: reportRows,
      bgColor: VINTAGE_COLORS.panelBg,
      topBarWidth: 2.5,
      bottomRuleWidth: 1.2,
    });

    // Right Column: WINNER + DISPATCH + PULL QUOTE + RUNNERS-UP/TABLE ROSTER + SCORE SHARE/TABLE BREAKDOWN
    const winBoxH = part.heroKind === 'co_winners' ? 166 : 150;
    drawVintageWinnerPanel(c, d, part, margin, rightX, colTopY, rightW, winBoxH);
    let rY = colTopY + winBoxH;

    // Reserve minimum height for standings & optional pull quote
    const isCoopRoster = d.mode === 'coop';
    const rosterRows = part.boardRows;
    const isRosterTwoCol = isCoopRoster && rosterRows.length >= 5;
    const shownRoster = rosterRows.slice(0, isRosterTwoCol ? 8 : Math.max(1, rosterRows.length));
    const rosterGridRows = shownRoster.length === 0 ? 1 : isRosterTwoCol ? Math.ceil(shownRoster.length / 2) : shownRoster.length;
    const rosterRowH = isRosterTwoCol ? 36 : 44;
    const rosterBlockH = 34 + rosterGridRows * rosterRowH + 8;

    const quoteF = edFont(VINTAGE_SERIF, 21, 400, true);
    let quoteLines: string[] = [];
    let quoteEstH = 0;
    if (loreText) {
      const cleanQ = `“${loreText.replace(/^[“"]+|[”"]+$/g, '')}”`;
      quoteLines = edWrap(c, cleanQ, rightW - 18, quoteF, { balanced: true, maxLines: 3 });
      quoteEstH = edMeasureLines(c, quoteLines, quoteF, 1.30).height + 20;
    }

    const minBreakdownH = 112;
    const maxDispatchH = Math.max(
      76,
      bodyBottomY - rY - 20 - (quoteEstH > 0 ? 18 + quoteEstH : 0) - 20 - rosterBlockH - 18 - minBreakdownH
    );
    if (dispatchText) {
      const dH = drawVintageDropCapParagraph(c, {
        text: dispatchText,
        x: rightX,
        y: rY + 20,
        w: rightW,
        boxSize: 54,
        capFontSize: 38,
        bodySize: 23.5,
        bodyMinSize: 17.5,
        bodyWeight: 400,
        leadingRatio: 1.48,
        maxHeight: Math.max(110, maxDispatchH),
      });
      rY += 20 + dH;
    }

    if (quoteLines.length > 0 && bodyBottomY - (rY + 18 + quoteEstH + 20 + rosterBlockH) >= 0) {
      const qDrawnH = drawVintagePullQuote(c, quoteLines, quoteF, rightX, rY + 18, rightW);
      rY += 18 + qDrawnH;
    }

    // Inline RUNNERS-UP / TABLE ROSTER inside Right Column
    const standingsTop = rY + 20;
    drawRule(c, rightX, standingsTop, VINTAGE_RIGHT, standingsTop, VINTAGE_COLORS.ink, 2);
    const stTitle = isCoopRoster ? 'TABLE ROSTER' : part.boardTitle;
    const stLabelF = edFont(VINTAGE_SERIF, 13.5, 700, false, 0.08);
    edDrawLine(c, stTitle, rightX, standingsTop + 9, stLabelF, 'left', VINTAGE_COLORS.burgundy);
    drawRule(c, rightX, standingsTop + 30, VINTAGE_RIGHT, standingsTop + 30, VINTAGE_COLORS.rowRule, 0.9);

    const listTop = standingsTop + 34;
    if (shownRoster.length === 0) {
      const emptyF = edFont(VINTAGE_SERIF, 18, 400, true);
      edDrawLine(c, 'Solo table chronicle', rightX, listTop + 10, emptyF, 'left', VINTAGE_COLORS.muted);
    } else {
      const colGap = 24;
      const colW = isRosterTwoCol ? Math.floor((rightW - colGap) / 2) : rightW;
      const avR = isRosterTwoCol ? 11.5 : 15; // 30px diameter single-col
      const rankF = edFont(VINTAGE_SERIF, isRosterTwoCol ? 13.5 : 15.5, 600);
      const rankColW = Math.ceil(edWidth(c, '00', rankF));
      const nF = edFont(VINTAGE_SERIF, isRosterTwoCol ? 17 : 20.5, 600);
      const sF = edFont(VINTAGE_SERIF, isRosterTwoCol ? 15.5 : 19.5, 700);

      shownRoster.forEach((row, idx) => {
        const colIdx = isRosterTwoCol ? Math.floor(idx / rosterGridRows) : 0;
        const rowInCol = isRosterTwoCol ? idx % rosterGridRows : idx;
        const cx0 = rightX + colIdx * (colW + colGap);
        const cxRight = colIdx === 0 && isRosterTwoCol ? cx0 + colW : VINTAGE_RIGHT;
        const rowCy = listTop + rowInCol * rosterRowH + Math.round(rosterRowH / 2);

        drawVintageRunnerAvatar(c, row, runnerAvatars.get(row.playerId ?? ''), cx0 + avR, rowCy, avR, {
          ringColor: VINTAGE_COLORS.ink,
          ringWidth: 1.5,
          fallbackBg: VINTAGE_COLORS.muted,
          textColor: VINTAGE_COLORS.paper,
        });

        const rankX = cx0 + avR * 2 + 12;
        const rBox = edMeasureBox(c, row.rankText, rankF);
        edDrawLine(c, row.rankText, rankX, Math.round(rowCy - rBox.height / 2), rankF, 'left', VINTAGE_COLORS.muted);

        const rightText =
          row.scoreFormatted && row.deltaText
            ? `${row.scoreFormatted} (${row.deltaText})`
            : row.scoreFormatted
              ? row.scoreFormatted
              : isCoopRoster
                ? d.coopOutcome === 'won'
                  ? 'WON'
                  : 'LOST'
                : 'PLAYED';
        const rightWpx = Math.ceil(edWidth(c, rightText, sF));
        const sBox = edMeasureBox(c, rightText, sF);
        edDrawLine(
          c,
          rightText,
          cxRight,
          Math.round(rowCy - sBox.height / 2),
          sF,
          'right',
          isCoopRoster && d.coopOutcome === 'won' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.ink
        );

        const nameX = rankX + rankColW + 10;
        const maxNameW = Math.max(48, cxRight - rightWpx - 12 - nameX);
        const nameDisp = edTruncate(c, row.playerName, maxNameW, nF);
        const nameW = Math.ceil(edWidth(c, nameDisp, nF));
        const nBox = edMeasureBox(c, nameDisp, nF);
        edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nBox.height / 2), nF, 'left', VINTAGE_COLORS.ink);

        drawVintageDottedLeader(c, nameX + nameW + 8, cxRight - rightWpx - 8, rowCy + Math.round(nBox.height * 0.18), VINTAGE_COLORS.ruleLight);
        if (rowInCol < rosterGridRows - 1 && idx + 1 < shownRoster.length && (!isRosterTwoCol || Math.floor((idx + 1) / rosterGridRows) === colIdx)) {
          drawRule(c, cx0, listTop + (rowInCol + 1) * rosterRowH, cxRight, listTop + (rowInCol + 1) * rosterRowH, VINTAGE_COLORS.rowRuleSoft, 0.8);
        }
      });
    }
    const standingsBottom = listTop + rosterGridRows * rosterRowH + 8;

    // Bottom Right: SCORE SHARE (vintage economic bars) or TABLE BREAKDOWN flush to 1226
    const breakdownTop = standingsBottom + 18;
    const breakdownH = bodyBottomY - breakdownTop;
    if (breakdownH >= 105) {
      const pointsPlayers = d.mode === 'points' ? (d.leaderboard ?? []) : [];
      const totalPos = pointsPlayers.reduce((sum, p) => sum + (Number.isFinite(p.score) && p.score > 0 ? p.score : 0), 0);

      if (pointsPlayers.length >= 2 && totalPos > 0) {
        c.save();
        c.fillStyle = VINTAGE_COLORS.ledgerBg;
        c.fillRect(rightX, breakdownTop, rightW, breakdownH);
        c.fillStyle = VINTAGE_COLORS.ink;
        c.fillRect(rightX, breakdownTop, rightW, 2);
        c.restore();
        drawRule(c, rightX, breakdownTop + breakdownH, VINTAGE_RIGHT, breakdownTop + breakdownH, VINTAGE_COLORS.ink, 1.2);

        const padX = 18;
        const innerL = rightX + padX;
        const innerR = VINTAGE_RIGHT - padX;
        const innerW = innerR - innerL;
        const hF = edFont(VINTAGE_SERIF, 12.5, 700, false, 0.08);
        edDrawLine(c, 'SCORE SHARE', innerL, breakdownTop + 14, hF, 'left', VINTAGE_COLORS.burgundy);
        const tagF = edFont(VINTAGE_SERIF, 12, 600, false, 0.05);
        edDrawLine(c, 'POINTS DISTRIBUTION', innerR, breakdownTop + 14, tagF, 'right', VINTAGE_COLORS.muted);
        drawRule(c, innerL, breakdownTop + 34, innerR, breakdownTop + 34, VINTAGE_COLORS.panelRule, 0.9);

        const bars = pointsPlayers.slice(0, 3);
        const barAreaTop = breakdownTop + 42;
        const barAreaH = Math.max(48, breakdownH - 54);
        const slotH = Math.floor(barAreaH / bars.length);
        const bNameF = edFont(VINTAGE_SERIF, 17, 600, false);
        const bValF = edFont(VINTAGE_SERIF, 16.5, 700, false);

        bars.forEach((p, idx) => {
          const posScore = Math.max(0, p.score);
          const share = Math.round((posScore / totalPos) * 100);
          const slotTop = barAreaTop + idx * slotH;
          const labelY = slotTop + Math.max(2, Math.round((slotH - 34) / 2));
          const valStr = `${p.scoreFormatted} pts (${share}%)`;
          const valW = Math.ceil(edWidth(c, valStr, bValF));
          const nDisp = edTruncate(c, p.playerName, Math.max(80, innerW - valW - 14), bNameF);
          edDrawLine(c, nDisp, innerL, labelY, bNameF, 'left', VINTAGE_COLORS.ink);
          edDrawLine(c, valStr, innerR, labelY, bValF, 'right', p.isWinner ? VINTAGE_COLORS.burgundy : VINTAGE_COLORS.ink);

          const barY = labelY + 24;
          const barH = 8;
          c.save();
          c.fillStyle = VINTAGE_COLORS.rowRuleSoft;
          c.fillRect(innerL, barY, innerW, barH);
          const fillW = Math.max(6, Math.round((posScore / totalPos) * innerW));
          c.fillStyle = p.isWinner ? VINTAGE_COLORS.burgundy : VINTAGE_COLORS.ink;
          c.fillRect(innerL, barY, fillW, barH);
          c.restore();
        });
      } else {
        drawVintageDottedTableBox(c, {
          x: rightX,
          y: breakdownTop,
          w: rightW,
          h: breakdownH,
          title: 'TABLE BREAKDOWN',
          rows: [
            { label: 'Mode', value: resolveModeLabel(d) },
            { label: 'Result', value: d.mode === 'coop' ? (d.coopOutcome === 'won' ? 'Victory' : 'Defeat') : part.heroLeadShort || 'Recorded' },
            ...(d.durationFormatted ? [{ label: 'Session Time', value: d.durationFormatted }] : []),
            ...(d.locationName ? [{ label: 'Location', value: d.locationName }] : []),
          ],
          bgColor: VINTAGE_COLORS.ledgerBg,
          topBarWidth: 2,
          bottomRuleWidth: 1.2,
        });
      }
    }
  }

  // 7. Shared Vintage Soundtrack Footer (anchored at y = 1244)
  const footer = drawVintageBroadsheetFooter(c, {
    showMusic: Boolean(d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `The Table Chronicle · ${d.dateFormatted}`,
    footerTopY,
  });

  return buildLayoutMetrics(
    [
      { name: 'masthead', top: 32, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 32 },
      { name: 'headline', top: headlineTopY, bottom: headlineBottomY, height: headlineBottomY - headlineTopY },
      { name: 'body', top: colTopY, bottom: bodyBottomY, height: bodyBottomY - colTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect, frameRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
      heroBottomY: bodyBottomY,
    }
  );
}
