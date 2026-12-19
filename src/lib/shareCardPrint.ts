import type { SessionShareCardData, ShareCardFormat } from './shareCard';
import type { Cameo } from './shareCardOrnaments';
import {
  BROADSHEET_COLORS,
  BROADSHEET_CONTENT_W,
  BROADSHEET_FOOTER_TOP_Y,
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  BROADSHEET_SANS,
  BROADSHEET_SERIF,
  buildLayoutMetrics,
  computeMatchVitals,
  drawBroadsheetMasthead,
  drawBroadsheetSoundtrackFooter,
  drawCircularAvatar,
  drawFullBleedCover,
  drawRule,
  drawRunnerAvatar,
  drawScoreWithUnit,
  edDrawLine,
  edDrawLines,
  edFit,
  edFont,
  edMeasureBox,
  edMeasureLines,
  edSet,
  edTruncate,
  edWidth,
  edWrap,
  partitionSharePlayers,
  type AdaptiveLayoutMetrics,
  type BoxRect,
  type EdFont,
  type RunnerAvatarMap,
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

function wrapDropCapText(
  c: Ink,
  text: string,
  indentW: number,
  fullW: number,
  t: EdFont
): string[] {
  const tokens = text.normalize('NFC').replace(/^\s+/, '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  edSet(c, t);
  const measure = (s: string) => c.measureText(s).width;
  const rows: string[] = [];
  let current = '';

  const lineLimit = (lineIdx: number) => (lineIdx < 2 ? indentW : fullW);

  for (const token of tokens) {
    const limit = lineLimit(rows.length);
    if (!current) {
      if (measure(token) <= limit) {
        current = token;
      } else {
        let chunk = '';
        for (const ch of Array.from(token)) {
          const curLim = lineLimit(rows.length);
          if (chunk && measure(chunk + ch) > curLim) {
            rows.push(chunk);
            chunk = '';
          }
          chunk += ch;
        }
        current = chunk;
      }
      continue;
    }

    const candidate = `${current} ${token}`;
    if (measure(candidate) <= limit) {
      current = candidate;
    } else {
      rows.push(current);
      const nextLim = lineLimit(rows.length);
      if (measure(token) <= nextLim) {
        current = token;
      } else {
        let chunk = '';
        for (const ch of Array.from(token)) {
          const curLim = lineLimit(rows.length);
          if (chunk && measure(chunk + ch) > curLim) {
            rows.push(chunk);
            chunk = '';
          }
          chunk += ch;
        }
        current = chunk;
      }
    }
  }
  if (current) rows.push(current);
  return rows;
}

/**
 * Pure Canvas 2D Modern Broadsheet renderer for Session Share Card (1080x1350).
 * Keeps legacy primitives exported above intact for backwards compatibility and unit tests.
 */
export function drawModernBroadsheet(
  c: Ink,
  d: SessionShareCardData,
  image: HTMLImageElement | null,
  photo: boolean,
  cameos: readonly Cameo[],
  runnerAvatars: RunnerAvatarMap = new Map()
): AdaptiveLayoutMetrics {
  // 1. Clean cream broadsheet paper (#F5F1E8, zero heavy grain)
  c.fillStyle = BROADSHEET_COLORS.paper;
  c.fillRect(0, 0, W, H);

  // 2. Shared single-line masthead + ear boxes + double rule
  const masthead = drawBroadsheetMasthead(c, {
    leftLine1: d.playNumber > 0 ? `ISSUE ${d.playNumber}` : 'SPECIAL EDITION',
    leftLine2: d.dateFormatted.toUpperCase(),
    rightLine1: [d.locationName, d.durationFormatted].filter(Boolean).join(' · ').toUpperCase() || 'TABLETOP SESSION',
    rightLine2: (d.playerCountFormatted || `${d.leaderboard?.length ?? 0} PLAYERS`).toUpperCase(),
  });

  // 3. Full-width Headline Block
  let y = masthead.headerBottomY + 22;
  const kickerRaw = [d.gameTitle?.toUpperCase(), d.calloutBadge?.toUpperCase()].filter(Boolean).join(' · ');
  const kickerF = edFont(BROADSHEET_SANS, 15, 700, false, 0.06);
  const kickerDisplay = edTruncate(c, kickerRaw, BROADSHEET_CONTENT_W, kickerF);
  const kickerH = edDrawLine(c, kickerDisplay, BROADSHEET_PAD_X, y, kickerF, 'left', BROADSHEET_COLORS.brick);
  y += kickerH + 10;

  const headlineText = (d.customHeadline || d.headline || d.gameTitle || '').trim().replace(/!{2,}$/, '!');
  let headSize = headlineText.length > 36 ? 58 : 64;
  let headF = edFont(BROADSHEET_SERIF, headSize, 700, false, 0);
  let headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  while (headRows.length > 3 && headSize > 46) {
    headSize -= 2;
    headF = edFont(BROADSHEET_SERIF, headSize, 700, false, 0);
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
  }
  if (headRows.length > 3) {
    while (headRows.length > 3 && headSize > 38) {
      headSize -= 2;
      headF = edFont(BROADSHEET_SERIF, headSize, 700, false, 0);
      headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { balanced: true });
    }
    headRows = edWrap(c, headlineText, BROADSHEET_CONTENT_W, headF, { maxLines: 3 });
  }
  const headH = edDrawLines(c, headRows, BROADSHEET_PAD_X, y, headF, 'left', BROADSHEET_COLORS.ink, 1.10);
  y += headH;

  const subText = (d.subhead || '').trim();
  if (subText) {
    y += 12;
    let subF = edFont(BROADSHEET_SERIF, 24, 600, true, 0);
    let subRows = edWrap(c, subText, BROADSHEET_CONTENT_W, subF, { balanced: true });
    if (subRows.length > 2) {
      subF = edFont(BROADSHEET_SERIF, 22, 600, true, 0);
      subRows = edWrap(c, subText, BROADSHEET_CONTENT_W, subF, { maxLines: 2 });
    }
    const subH = edDrawLines(c, subRows, BROADSHEET_PAD_X, y, subF, 'left', BROADSHEET_COLORS.inkSoft, 1.24);
    y += subH;
  }

  const headlineBottomY = y;
  y += 20;
  drawRule(c, BROADSHEET_PAD_X, y, BROADSHEET_RIGHT, y, BROADSHEET_COLORS.ruleDark, 1.5);
  const bodyTopY = y + 2;

  // 4. Balanced 2-Column Body: Left Exact-Aspect Cover + MATCH BRIEF | Right Dispatch + WINNER + RUNNERS-UP
  const footerTopY = BROADSHEET_FOOTER_TOP_Y;
  const bodyBottomLimit = footerTopY - 22;
  const bodyStartTopY = bodyTopY + 6;
  const availBodyH = Math.max(420, bodyBottomLimit - bodyStartTopY);
  const part = partitionSharePlayers(d, cameos);
  const vitals = computeMatchVitals(d);

  const imgAspect =
    image && image.naturalWidth > 0 && image.naturalHeight > 0
      ? image.naturalWidth / image.naturalHeight
      : 0;

  const computeCoverSize = (maxCoverH: number): { w: number; h: number } => {
    if (imgAspect > 0) {
      const targetW = imgAspect < 0.86 ? 390 : 440;
      let coverW = targetW;
      let coverH = Math.round(coverW / imgAspect);
      if (coverH > maxCoverH) {
        coverH = maxCoverH;
        coverW = Math.max(340, Math.round(coverH * imgAspect));
      }
      if (coverH < 340) {
        coverW = 440;
        coverH = 340;
      }
      return { w: coverW, h: coverH };
    }
    return { w: 400, h: 440 };
  };

  let coverSize = computeCoverSize(540);
  const colGap = 36;
  const leftX = BROADSHEET_PAD_X;
  const leftColW = coverSize.w;
  const dividerX = leftX + leftColW + 18;
  const rightColX = leftX + leftColW + colGap;
  const rightColW = BROADSHEET_RIGHT - rightColX;

  // Prepare Right Column block measurements
  const isTwoCol = part.boardRows.length >= 6;
  const maxBoardRows = isTwoCol ? (part.boardOverflow > 0 ? 6 : 8) : 5;
  const visibleRows = part.boardRows.slice(0, maxBoardRows);
  const totalOverflow = part.boardOverflow + Math.max(0, part.boardRows.length - visibleRows.length);
  const gridRows = isTwoCol ? Math.ceil(visibleRows.length / 2) : Math.max(1, visibleRows.length);
  const rowH = isTwoCol ? 34 : visibleRows.length <= 3 ? 44 : 36;
  const avR = isTwoCol ? 12 : visibleRows.length <= 3 ? 16 : 13;
  const nameSize = isTwoCol ? 13.5 : 16;
  const rankSize = isTwoCol ? 12 : 13.5;
  const scoreSize = isTwoCol ? 13 : 15.5;

  const winnerCardH = part.heroKind === 'co_winners' ? 140 : part.heroKind === 'single_winner' ? 120 : 108;
  const boardHeaderH = 28;
  const boardH = boardHeaderH + gridRows * rowH + (totalOverflow > 0 ? 22 : 0);

  const dispatchText = (d.customDispatch || d.dispatch || '').trim();
  const loreText = (d.footer || '').trim();

  const measureDispatch = (bodySize: number, dcSize: number) => {
    if (!dispatchText) return null;
    const chars = Array.from(dispatchText);
    const firstChar = chars[0];
    const restText = chars.slice(1).join('');
    const bodyF = edFont(BROADSHEET_SANS, bodySize, 400);
    const dcF = edFont(BROADSHEET_SERIF, dcSize, 700);
    const dcW = Math.ceil(edWidth(c, firstChar, dcF));
    const indentX = rightColX + dcW + 10;
    const indentW = Math.max(160, rightColW - dcW - 10);
    const wrapped = wrapDropCapText(c, restText, indentW, rightColW, bodyF);
    const measured = edMeasureLines(c, wrapped, bodyF, 1.44);
    const height = wrapped.length > 0 ? Math.max(dcSize, measured.height) : dcSize;
    return { firstChar, dcF, dcSize, bodyF, indentX, indentW, wrapped, ascent: measured.ascent, step: measured.step, descent: measured.descent, height };
  };

  const measureQuote = (qSize: number) => {
    if (!loreText) return null;
    const qF = edFont(BROADSHEET_SERIF, qSize, 500, true);
    const qRows = edWrap(c, loreText, rightColW, qF, { balanced: true });
    const qM = edMeasureLines(c, qRows, qF, 1.32);
    return { rows: qRows, f: qF, h: qM.height };
  };

  let gapAfterText = 22;
  let gapAfterRule = 20;
  let gapBeforeBoard = 22;
  let quoteGap = 14;
  let dSize = dispatchText.length > 200 ? 18 : 20;
  let dCapSize = 64;
  let dispatchPlan = measureDispatch(dSize, dCapSize);
  let quotePlan = measureQuote(19.5);

  const calcRightH = () =>
    (dispatchPlan ? dispatchPlan.height : 0) +
    (quotePlan ? (dispatchPlan ? quoteGap : 0) + quotePlan.h : 0) +
    gapAfterText +
    2 +
    gapAfterRule +
    winnerCardH +
    gapBeforeBoard +
    boardH;

  if (calcRightH() > availBodyH) {
    gapAfterText = 16;
    gapAfterRule = 14;
    gapBeforeBoard = 16;
    quoteGap = 10;
    while (calcRightH() > availBodyH && dSize > 16) {
      dSize -= 1;
      dCapSize = dSize <= 17 ? 54 : 60;
      dispatchPlan = measureDispatch(dSize, dCapSize);
    }
    if (calcRightH() > availBodyH && quotePlan) {
      quotePlan = measureQuote(17.5);
    }
    if (calcRightH() > availBodyH) {
      quotePlan = null;
    }
    if (calcRightH() > availBodyH && dispatchPlan) {
      const fixedH = gapAfterText + 2 + gapAfterRule + winnerCardH + gapBeforeBoard + boardH;
      const maxDispH = Math.max(80, availBodyH - fixedH);
      const maxLines = Math.max(1, Math.floor((maxDispH - dispatchPlan.descent) / Math.max(18, dispatchPlan.step)));
      if (dispatchPlan.wrapped.length > maxLines) {
        const clamped = dispatchPlan.wrapped.slice(0, maxLines);
        const lastLim = maxLines <= 2 ? dispatchPlan.indentW : rightColW;
        clamped[maxLines - 1] = edTruncate(c, dispatchPlan.wrapped.slice(maxLines - 1).join(' '), lastLim, dispatchPlan.bodyF);
        const reM = edMeasureLines(c, clamped, dispatchPlan.bodyF, 1.44);
        dispatchPlan = { ...dispatchPlan, wrapped: clamped, height: Math.max(dispatchPlan.dcSize, reM.height) };
      }
    }
  }

  let rightTotalH = calcRightH();
  let briefRowH = 44;
  const briefPadY = 18;
  const briefHeaderH = 26;
  const calcBriefH = (rH: number) => briefPadY * 2 + briefHeaderH + rH * 3;
  const surplus = availBodyH - rightTotalH;
  if (surplus > 36) {
    const addEach = Math.min(12, Math.floor(surplus / 3.5));
    gapAfterText += addEach;
    gapAfterRule += Math.min(10, addEach);
    gapBeforeBoard += addEach;
    rightTotalH = calcRightH();

    const expanded = computeCoverSize(560);
    if (imgAspect > 0 && expanded.w === leftColW && expanded.h + 22 + calcBriefH(briefRowH) <= availBodyH - 8) {
      coverSize = expanded;
    }
    if (10 + coverSize.h + 22 + calcBriefH(50) <= availBodyH) {
      briefRowH = 50;
    }
  }

  const briefH = calcBriefH(briefRowH);

  // 5. Draw Left Column (x = 52, w = leftColW): Exact-Aspect Cover (0px beige matte) + MATCH BRIEF
  const coverRect: BoxRect = {
    x: leftX,
    y: bodyTopY + 10,
    w: leftColW,
    h: coverSize.h,
  };

  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    drawFullBleedCover(c, image, coverRect, 0.5);
    c.save();
    c.strokeStyle = BROADSHEET_COLORS.ink;
    c.lineWidth = 2;
    c.strokeRect(coverRect.x, coverRect.y, coverRect.w, coverRect.h);
    c.restore();
  } else {
    c.save();
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fillRect(coverRect.x, coverRect.y, coverRect.w, coverRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ink;
    c.lineWidth = 2;
    c.strokeRect(coverRect.x, coverRect.y, coverRect.w, coverRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ruleLight;
    c.lineWidth = 1;
    c.strokeRect(coverRect.x + 10, coverRect.y + 10, coverRect.w - 20, coverRect.h - 20);
    c.restore();

    const plateCx = coverRect.x + coverRect.w / 2;
    const plateCy = coverRect.y + coverRect.h / 2;
    const pKickF = edFont(BROADSHEET_SANS, 13, 700, false, 0.12);
    const pTitleF = edFit(c, d.gameTitle, coverRect.w - 56, edFont(BROADSHEET_SERIF, 32, 700), 20);
    const pTitleRows = edWrap(c, d.gameTitle, coverRect.w - 56, pTitleF, { balanced: true, maxLines: 2 });
    const pTitleM = edMeasureLines(c, pTitleRows, pTitleF, 1.15);
    const pMeta = [d.locationName, d.dateFormatted].filter(Boolean).join(' · ');
    const pMetaF = edFont(BROADSHEET_SANS, 14.5, 600);
    const blockH = 26 + pTitleM.height + (pMeta ? 28 : 0);
    let py = Math.round(plateCy - blockH / 2);
    edDrawLine(c, 'EDITION ARCHIVE', plateCx, py, pKickF, 'center', BROADSHEET_COLORS.brick);
    py += 26;
    edDrawLines(c, pTitleRows, plateCx, py, pTitleF, 'center', BROADSHEET_COLORS.ink, 1.15);
    py += pTitleM.height + 12;
    if (pMeta) {
      edDrawLine(c, edTruncate(c, pMeta, coverRect.w - 56, pMetaF), plateCx, py, pMetaF, 'center', BROADSHEET_COLORS.muted);
    }
  }

  // MATCH BRIEF Card (only place PLAY NUMBER / AVG / SPREAD appear!)
  const briefTopY = coverRect.y + coverRect.h + 22;
  c.save();
  c.fillStyle = '#EDE7DA';
  c.fillRect(leftX, briefTopY, leftColW, briefH);
  c.restore();
  drawRule(c, leftX, briefTopY, leftX + leftColW, briefTopY, BROADSHEET_COLORS.ink, 2.5);

  const briefPadX = 20;
  const briefInnerW = leftColW - briefPadX * 2;
  const briefLblF = edFont(BROADSHEET_SANS, 12.5, 700, false, 0.08);
  edDrawLine(c, 'MATCH BRIEF', leftX + briefPadX, briefTopY + briefPadY, briefLblF, 'left', BROADSHEET_COLORS.brick);

  const briefRows: Array<{ label: string; value: string }> =
    d.mode === 'points' && typeof vitals.tableAvg === 'number' && typeof vitals.spread === 'number'
      ? [
          { label: 'PLAY NUMBER', value: vitals.playLabel },
          { label: 'TABLE AVERAGE', value: `${vitals.tableAvg} pts` },
          { label: 'SCORE SPREAD', value: `${vitals.spread} pts` },
        ]
      : d.mode === 'coop'
        ? [
            { label: 'PLAY NUMBER', value: vitals.playLabel },
            { label: 'RESULT', value: d.coopOutcome === 'won' ? 'CO-OP WON' : 'CO-OP LOST' },
            { label: 'PLAYERS', value: d.playerCountFormatted || 'SQUAD' },
          ]
        : [
            { label: 'PLAY NUMBER', value: vitals.playLabel },
            { label: 'MODE', value: 'WIN / LOSS' },
            { label: 'PLAYERS', value: d.playerCountFormatted || 'TABLE' },
          ];

  const bKeyF = edFont(BROADSHEET_SANS, 13, 600, false, 0.04);
  const bValF = edFont(BROADSHEET_SANS, 16, 700);
  const briefRowsStartY = briefTopY + briefPadY + briefHeaderH;
  briefRows.forEach((row, idx) => {
    const rTop = briefRowsStartY + idx * briefRowH;
    const rCy = rTop + briefRowH / 2;
    const kBox = edMeasureBox(c, row.label, bKeyF);
    const vBox = edMeasureBox(c, row.value, bValF);
    edDrawLine(c, row.label, leftX + briefPadX, Math.round(rCy - kBox.height / 2), bKeyF, 'left', BROADSHEET_COLORS.muted);
    edDrawLine(c, edTruncate(c, row.value, Math.max(80, briefInnerW - 140), bValF), leftX + leftColW - briefPadX, Math.round(rCy - vBox.height / 2), bValF, 'right', BROADSHEET_COLORS.ink);
    if (idx < briefRows.length - 1) {
      drawRule(c, leftX + briefPadX, rTop + briefRowH, leftX + leftColW - briefPadX, rTop + briefRowH, '#D4CCBC', 1);
    }
  });
  const leftEndY = briefTopY + briefH;

  // 6. Draw Right Column (x = rightColX, w = rightColW): Dispatch + Lore | Rule | WINNER | RUNNERS-UP
  let ry = bodyStartTopY;
  if (dispatchPlan) {
    edDrawLine(c, dispatchPlan.firstChar, rightColX, ry - 4, dispatchPlan.dcF, 'left', BROADSHEET_COLORS.ink);
    if (dispatchPlan.wrapped.length > 0) {
      edSet(c, dispatchPlan.bodyF);
      c.fillStyle = BROADSHEET_COLORS.ink;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      dispatchPlan.wrapped.forEach((row, idx) => {
        const rx = idx < 2 ? dispatchPlan!.indentX : rightColX;
        c.fillText(row, rx, ry + dispatchPlan!.ascent + idx * dispatchPlan!.step);
      });
    }
    ry += dispatchPlan.height;
  }

  if (quotePlan) {
    ry += dispatchPlan ? quoteGap : 0;
    edDrawLines(c, quotePlan.rows, rightColX, ry, quotePlan.f, 'left', BROADSHEET_COLORS.inkSoft, 1.32);
    ry += quotePlan.h;
  }

  ry += gapAfterText;
  drawRule(c, rightColX, ry, BROADSHEET_RIGHT, ry, BROADSHEET_COLORS.ruleDark, 1.5);
  ry += 2 + gapAfterRule;

  // WINNER Card (#EDE7DA fill + #D4CCBC border)
  const winCardTopY = ry;
  c.save();
  c.fillStyle = '#EDE7DA';
  c.fillRect(rightColX, winCardTopY, rightColW, winnerCardH);
  c.strokeStyle = '#D4CCBC';
  c.lineWidth = 1;
  c.strokeRect(rightColX, winCardTopY, rightColW, winnerCardH);
  c.restore();

  const winPadX = 20;
  const winCenterY = Math.round(winCardTopY + winnerCardH / 2);

  if (part.heroKind === 'single_winner' && part.heroWinners.length === 1) {
    const winner = part.heroWinners[0];
    const wR = 44; // 88px diameter ((44 + 1.5)*2 = 91 >= 90)
    drawCircularAvatar(c, winner.cameo, rightColX + winPadX + wR, winCenterY, wR, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2.5,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: BROADSHEET_COLORS.ink,
    });
    const tx = rightColX + winPadX + wR * 2 + 18;
    const tw = rightColW - winPadX * 2 - wR * 2 - 18;
    const badgeF = edFont(BROADSHEET_SANS, 12.5, 700, false, 0.06);
    const nameF = edFit(c, winner.playerName, tw, edFont(BROADSHEET_SERIF, 30, 700), 20);
    const nameDisp = edTruncate(c, winner.playerName, tw, nameF);
    const badgeBox = edMeasureBox(c, part.heroBadge, badgeF);
    const nameBox = edMeasureBox(c, nameDisp, nameF);

    if (winner.scoreFormatted) {
      const unitF = edFont(BROADSHEET_SANS, 17, 700, false, 0.04);
      const unitW = edWidth(c, 'PTS', unitF);
      const scoreF = edFit(
        c,
        winner.scoreFormatted,
        Math.max(48, tw - unitW - 6),
        edFont(BROADSHEET_SANS, 44, 800),
        28
      );
      const scoreBox = edMeasureBox(c, winner.scoreFormatted, scoreF);
      const blockH = badgeBox.height + 2 + nameBox.height + 2 + scoreBox.height;
      let wy = Math.round(winCenterY - blockH / 2);
      edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
      wy += badgeBox.height + 2;
      edDrawLine(c, nameDisp, tx, wy, nameF, 'left', BROADSHEET_COLORS.ink);
      wy += nameBox.height + 2;
      drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', tx, wy, scoreF, unitF, 'left', BROADSHEET_COLORS.brick, BROADSHEET_COLORS.brick, 6);
    } else {
      const winF = edFont(BROADSHEET_SANS, 19, 700, false, 0.04);
      const winBox = edMeasureBox(c, 'VICTORY', winF);
      const blockH = badgeBox.height + 4 + nameBox.height + 4 + winBox.height;
      let wy = Math.round(winCenterY - blockH / 2);
      edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
      wy += badgeBox.height + 4;
      edDrawLine(c, nameDisp, tx, wy, nameF, 'left', BROADSHEET_COLORS.ink);
      wy += nameBox.height + 4;
      edDrawLine(c, 'VICTORY', tx, wy, winF, 'left', BROADSHEET_COLORS.brick);
    }
  } else if (part.heroKind === 'co_winners' && part.heroWinners.length >= 2) {
    const badgeF = edFont(BROADSHEET_SANS, 12, 700, false, 0.06);
    edDrawLine(c, 'SHARED WIN', rightColX + winPadX, winCardTopY + 12, badgeF, 'left', BROADSHEET_COLORS.brick);
    const coR = 24; // 48px diameter
    const startY = winCardTopY + 34;
    const coGap = 10;
    part.heroWinners.slice(0, 2).forEach((w, idx) => {
      const rowCy = startY + coR + idx * (coR * 2 + coGap);
      drawCircularAvatar(c, w.cameo, rightColX + winPadX + coR, rowCy, coR, {
        ringColor: BROADSHEET_COLORS.ink,
        ringWidth: 2,
        bgColor: BROADSHEET_COLORS.plateBg,
        textColor: BROADSHEET_COLORS.ink,
      });
      const tx = rightColX + winPadX + coR * 2 + 14;
      const tw = rightColW - winPadX * 2 - coR * 2 - 14;
      const nF = edFit(c, w.playerName, tw - 110, edFont(BROADSHEET_SERIF, 22, 700), 16);
      const nDisp = edTruncate(c, w.playerName, Math.max(80, tw - 110), nF);
      const nBox = edMeasureBox(c, nDisp, nF);
      edDrawLine(c, nDisp, tx, Math.round(rowCy - nBox.height / 2), nF, 'left', BROADSHEET_COLORS.ink);
      if (w.scoreFormatted) {
        const uF = edFont(BROADSHEET_SANS, 13, 700, false, 0.04);
        const sF = edFont(BROADSHEET_SANS, 22, 800);
        const sBox = edMeasureBox(c, w.scoreFormatted, sF);
        drawScoreWithUnit(c, w.scoreFormatted, 'PTS', BROADSHEET_RIGHT - winPadX, Math.round(rowCy - sBox.height / 2), sF, uF, 'right', BROADSHEET_COLORS.brick, BROADSHEET_COLORS.brick, 5);
      } else {
        const wF = edFont(BROADSHEET_SANS, 14, 700, false, 0.04);
        const wBox = edMeasureBox(c, 'WIN', wF);
        edDrawLine(c, 'WIN', BROADSHEET_RIGHT - winPadX, Math.round(rowCy - wBox.height / 2), wF, 'right', BROADSHEET_COLORS.brick);
      }
    });
  } else {
    const bR = 32; // 64px diameter
    const cx = rightColX + winPadX + bR;
    c.save();
    c.beginPath();
    c.ellipse(cx, winCenterY, bR, bR, 0, 0, Math.PI * 2);
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fill();
    c.strokeStyle = BROADSHEET_COLORS.ink;
    c.lineWidth = 2;
    c.stroke();
    const badgeGlyph = d.mode === 'coop' ? 'CO' : part.heroKind === 'multi_tie' ? '=' : '★';
    const glyphF = edFont(BROADSHEET_SANS, badgeGlyph.length > 1 ? 19 : 26, 800);
    const gBox = edMeasureBox(c, badgeGlyph, glyphF);
    edDrawLine(
      c,
      badgeGlyph,
      cx,
      Math.round(winCenterY - gBox.height / 2),
      glyphF,
      'center',
      d.mode === 'coop' && d.coopOutcome === 'won' ? '#1E5238' : BROADSHEET_COLORS.brick
    );
    c.restore();

    const tx = rightColX + winPadX + bR * 2 + 16;
    const tw = rightColW - winPadX * 2 - bR * 2 - 16;
    const badgeF = edFont(BROADSHEET_SANS, 12.5, 700, false, 0.06);
    const mainText =
      d.mode === 'coop'
        ? d.coopOutcome === 'won'
          ? 'Team Won'
          : 'Team Lost'
        : part.heroScoreFormatted
          ? `${part.heroScoreFormatted} PTS`
          : part.heroLeadShort || 'VICTORY';
    const mainF = edFit(c, mainText, tw, edFont(BROADSHEET_SERIF, 26, 700), 18);
    const mainDisp = edTruncate(c, mainText, tw, mainF);
    const subF = edFit(c, part.heroLeadText || d.playerCountFormatted, tw, edFont(BROADSHEET_SANS, 14, 600), 11.5);
    const subDisp = edTruncate(c, part.heroLeadText || d.playerCountFormatted, tw, subF);
    const bBox = edMeasureBox(c, part.heroBadge, badgeF);
    const mBox = edMeasureBox(c, mainDisp, mainF);
    const sBox = subDisp ? edMeasureBox(c, subDisp, subF) : null;
    const blockH = bBox.height + 3 + mBox.height + (sBox ? 3 + sBox.height : 0);
    let wy = Math.round(winCenterY - blockH / 2);
    edDrawLine(c, edTruncate(c, part.heroBadge, tw, badgeF), tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
    wy += bBox.height + 3;
    edDrawLine(c, mainDisp, tx, wy, mainF, 'left', BROADSHEET_COLORS.ink);
    if (sBox && subDisp) {
      wy += mBox.height + 3;
      edDrawLine(c, subDisp, tx, wy, subF, 'left', BROADSHEET_COLORS.muted);
    }
  }

  ry += winnerCardH + gapBeforeBoard;

  // RUNNERS-UP / STANDINGS Table (label ONLY — NO duplicate PLAY # / AVG / SPREAD)
  const boardLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.06);
  edDrawLine(c, part.boardTitle, rightColX, ry, boardLabelF, 'left', BROADSHEET_COLORS.brick);

  const listStartY = ry + boardHeaderH;
  if (visibleRows.length === 0) {
    const emptyF = edFont(BROADSHEET_SANS, 15, 500, true);
    edDrawLine(c, 'Solo table chronicle', rightColX, listStartY + 12, emptyF, 'left', BROADSHEET_COLORS.muted);
  } else {
    const rankF = edFont(BROADSHEET_SANS, rankSize, 700);
    const rankColW = Math.ceil(edWidth(c, '00', rankF));
    const nameF = edFont(BROADSHEET_SANS, nameSize, 700);
    const scoreF = edFont(BROADSHEET_SANS, scoreSize, 700);

    const bColGap = 20;
    const bColW = isTwoCol ? Math.floor((rightColW - bColGap) / 2) : rightColW;

    if (isTwoCol && visibleRows.length > gridRows) {
      const midRuleX = rightColX + bColW + Math.floor(bColGap / 2);
      drawRule(c, midRuleX, listStartY + 4, midRuleX, listStartY + gridRows * rowH - 4, BROADSHEET_COLORS.rowRule, 1);
    }

    visibleRows.forEach((row, idx) => {
      const colIdx = isTwoCol ? Math.floor(idx / gridRows) : 0;
      const rowInCol = isTwoCol ? idx % gridRows : idx;
      const cx0 = rightColX + colIdx * (bColW + bColGap);
      const cxRight = colIdx === 0 && isTwoCol ? cx0 + bColW : BROADSHEET_RIGHT;
      const rowTop = listStartY + rowInCol * rowH;
      const rowCy = rowTop + rowH / 2;

      drawRunnerAvatar(c, row, runnerAvatars.get(row.playerId ?? ''), cx0 + avR, rowCy, avR, {
        ringColor: BROADSHEET_COLORS.ruleDark,
        ringWidth: 1.5,
        fallbackBg: BROADSHEET_COLORS.muted,
        textColor: '#FAF9F6',
      });

      const rankX = cx0 + avR * 2 + 8;
      const rBox = edMeasureBox(c, row.rankText, rankF);
      edDrawLine(c, row.rankText, rankX, Math.round(rowCy - rBox.height / 2), rankF, 'left', BROADSHEET_COLORS.muted);

      const rightText =
        row.scoreFormatted && row.deltaText
          ? `${row.scoreFormatted} (${row.deltaText})`
          : row.scoreFormatted
            ? row.scoreFormatted
            : d.mode === 'coop'
              ? d.coopOutcome === 'won'
                ? 'WON'
                : 'LOST'
              : 'PLAYED';
      const rightW = Math.ceil(edWidth(c, rightText, scoreF));
      const sBox = edMeasureBox(c, rightText, scoreF);
      edDrawLine(c, rightText, cxRight, Math.round(rowCy - sBox.height / 2), scoreF, 'right', BROADSHEET_COLORS.ink);

      const nameX = rankX + rankColW + 8;
      const maxNameW = Math.max(40, cxRight - rightW - 10 - nameX);
      const nameDisp = edTruncate(c, row.playerName, maxNameW, nameF);
      const nBox = edMeasureBox(c, nameDisp, nameF);
      edDrawLine(c, nameDisp, nameX, Math.round(rowCy - nBox.height / 2), nameF, 'left', BROADSHEET_COLORS.ink);

      const hasNextInCol =
        rowInCol < gridRows - 1 &&
        idx + 1 < visibleRows.length &&
        (!isTwoCol || Math.floor((idx + 1) / gridRows) === colIdx);
      if (hasNextInCol) {
        drawRule(c, cx0, rowTop + rowH, cxRight, rowTop + rowH, BROADSHEET_COLORS.rowRule, 1);
      }
    });
  }

  let rightEndY = listStartY + gridRows * rowH;
  if (totalOverflow > 0) {
    const overF = edFont(BROADSHEET_SANS, 13, 600, true);
    edDrawLine(c, `+${totalOverflow} more`, rightColX, rightEndY + 4, overF, 'left', BROADSHEET_COLORS.brick);
    rightEndY += 22;
  }

  // Draw vertical column rule cleanly to bottom of taller column (never into footer)
  const finalBodyBottomY = Math.min(bodyBottomLimit, Math.max(leftEndY, rightEndY));
  drawRule(c, dividerX, bodyStartTopY, dividerX, finalBodyBottomY, BROADSHEET_COLORS.ruleMid, 1.2);

  // 7. Shared Soundtrack Footer
  const footer = drawBroadsheetSoundtrackFooter(c, {
    showMusic: Boolean(d.musicTitle?.trim()),
    musicTitle: d.musicTitle,
    musicArtist: d.musicArtist,
    colophonFallback: `THE TABLE CHRONICLE · ${d.dateFormatted}`,
    footerTopY,
  });

  return buildLayoutMetrics(
    [
      { name: 'masthead', top: 40, bottom: masthead.headerBottomY, height: masthead.headerBottomY - 40 },
      { name: 'headline', top: masthead.headerBottomY + 22, bottom: headlineBottomY, height: headlineBottomY - (masthead.headerBottomY + 22) },
      { name: 'body', top: bodyTopY, bottom: finalBodyBottomY, height: finalBodyBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: coverRect, frameRect: coverRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
      heroBottomY: winCardTopY + winnerCardH,
    }
  );
}
