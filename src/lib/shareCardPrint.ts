import type { SessionShareCardData, ShareCardFormat } from './shareCard';
import type { Cameo } from './shareCardOrnaments';
import {
  BROADSHEET_CONTENT_W,
  BROADSHEET_PAD_X,
  BROADSHEET_RIGHT,
  VINTAGE_COLORS,
  VINTAGE_FOOTER_TOP_Y,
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
  drawVintageNewsprintPaper,
  drawVintageRunnerAvatar,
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
  t: EdFont,
  indentLines = 2
): string[] {
  const tokens = text.normalize('NFC').replace(/^\s+/, '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  edSet(c, t);
  const measure = (s: string) => c.measureText(s).width;
  const rows: string[] = [];
  let current = '';

  const lineLimit = (lineIdx: number) => (lineIdx < indentLines ? indentW : fullW);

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
 * Pure Canvas 2D Authentic Vintage Letterpress Broadsheet renderer for Session Share Card (1080x1350).
 * Uses IM Fell English SC for the masthead and Newsreader exclusively for all remaining typography.
 * Keeps legacy primitives exported above intact for backwards compatibility and unit tests.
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

  // 3. Tier 1 — Centered Editorial Header (Kicker, Headline, Italic Subhead, Crisp Rule — NO diamond)
  let y = masthead.headerBottomY + 24; // 208
  const kickerRaw = [d.gameTitle?.toUpperCase(), d.calloutBadge?.toUpperCase()].filter(Boolean).join(' · ');
  const kickerF = edFont(VINTAGE_SERIF, 14.5, 700, false, 0.08);
  const kickerDisplay = edTruncate(c, kickerRaw, 960, kickerF);
  const kickerH = edDrawLine(c, kickerDisplay, W / 2, y, kickerF, 'center', VINTAGE_COLORS.burgundy);
  y += Math.max(18, kickerH) + 8;

  const headlineTopY = y;
  const headlineText = (d.customHeadline || d.headline || d.gameTitle || '').trim().replace(/!{2,}$/, '!');
  let headF = edFont(VINTAGE_SERIF, 62, 700, false, 0);
  let headRows: string[] = [];
  let fittedSingle = false;
  for (let s = 62; s >= 56; s -= 1) {
    const candidate = edFont(VINTAGE_SERIF, s, 700, false, 0);
    if (edWidth(c, headlineText, candidate) <= 960) {
      headF = candidate;
      headRows = [headlineText];
      fittedSingle = true;
      break;
    }
  }
  if (!fittedSingle) {
    let headSize = 54;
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
  y += 16;
  drawRule(c, BROADSHEET_PAD_X, y, BROADSHEET_RIGHT, y, VINTAGE_COLORS.ink, 1.5);
  const bodyTopY = y + 2;

  // 4. Tier 3 (Pass 1) — Full-width RUNNERS-UP anchored flush above footer (1226)
  const footerTopY = VINTAGE_FOOTER_TOP_Y; // 1244
  const runnersBottomY = 1226;
  const part = partitionSharePlayers(d, cameos);
  const vitals = computeMatchVitals(d);

  const isTwoCol = part.boardRows.length >= 5;
  const maxBoardRows = isTwoCol ? (part.boardOverflow > 0 ? 6 : 8) : 4;
  const visibleRows = part.boardRows.slice(0, maxBoardRows);
  const totalOverflow = part.boardOverflow + Math.max(0, part.boardRows.length - visibleRows.length);
  const gridRows = isTwoCol ? Math.ceil(visibleRows.length / 2) : Math.max(1, visibleRows.length);
  const headerBandH = 44;
  const baseRowH = isTwoCol ? 38 : visibleRows.length <= 2 ? 46 : 42;
  const rawRunnersH = headerBandH + gridRows * baseRowH + (totalOverflow > 0 ? 24 : 0) + 12;
  const runnersH = Math.max(120, Math.min(240, rawRunnersH));
  const runnersTopY = runnersBottomY - runnersH;

  // 5. Tier 2 (Pass 2) — Left Toned Cover (x = 52, w = 396) | Divider (468) | Right 4-Block Column (x = 490, w = 538)
  const midTopY = bodyTopY + 14;
  const midBottomY = runnersTopY - 20;
  const availMidH = Math.max(320, midBottomY - midTopY);
  const midCenterY = Math.round((midTopY + midBottomY) / 2);
  const dividerX = 468;

  // Measure Right Column (x = 490, w = 538) with FIXED tight inter-block gaps (22–24px)
  const rightX = 490;
  const rightW = BROADSHEET_RIGHT - rightX; // 538
  const winBoxH = part.heroKind === 'co_winners' ? 166 : 140;
  const ledgerH = 68;
  const gapWinToDispatch = 24;
  const gapDispatchToQuote = 22;
  const gapToLedger = 24;

  const dispatchText = (d.customDispatch || d.dispatch || '').trim();
  const loreText = (d.footer || '').trim();

  // Measure Pull Quote block (left burgundy bar, italic Newsreader)
  let quoteLines: string[] = [];
  let quoteF = edFont(VINTAGE_SERIF, 21, 400, true);
  let quoteBlockH = 0;
  if (loreText) {
    const cleanQuote = `“${loreText.replace(/^[“"]+|[”"]+$/g, '')}”`;
    for (const qSize of [21, 19.5, 18.5, 17]) {
      const candidateF = edFont(VINTAGE_SERIF, qSize, 400, true);
      const candidateRows = edWrap(c, cleanQuote, rightW - 20, candidateF, { balanced: true, maxLines: 3 });
      const qM = edMeasureLines(c, candidateRows, candidateF, 1.30);
      quoteF = candidateF;
      quoteLines = candidateRows;
      quoteBlockH = qM.height + 6;
      if (winBoxH + gapWinToDispatch + 110 + gapDispatchToQuote + quoteBlockH + gapToLedger + ledgerH <= availMidH) {
        break;
      }
    }
    if (winBoxH + gapWinToDispatch + 84 + gapDispatchToQuote + quoteBlockH + gapToLedger + ledgerH > availMidH) {
      quoteLines = [];
      quoteBlockH = 0;
    }
  }

  // Measure Dispatch with solid inverted woodcut Drop Cap (52x52px #221B15)
  const dcBoxSize = 52;
  const dcGap = 12;
  const reservedH =
    winBoxH +
    gapWinToDispatch +
    (quoteBlockH > 0 ? gapDispatchToQuote + quoteBlockH : 0) +
    gapToLedger +
    ledgerH;
  const maxDispatchH = Math.max(76, availMidH - reservedH);
  let bodyF = edFont(VINTAGE_SERIF, 22, 400);
  let wrappedDispatch: string[] = [];
  let dispatchM = { step: 30, ascent: 17, descent: 5, height: 0 };
  let firstChar = '';
  let indentLines = 2;

  if (dispatchText.length > 0) {
    const chars = Array.from(dispatchText);
    firstChar = chars[0];
    const restText = chars.slice(1).join('');
    const indentW = Math.max(180, rightW - dcBoxSize - dcGap);
    let bodySize = dispatchText.length > 210 ? 19.5 : 22;
    for (; bodySize >= 16.5; bodySize -= 0.5) {
      bodyF = edFont(VINTAGE_SERIF, bodySize, 400);
      const approxStep = Math.ceil(bodySize * 1.42);
      indentLines = Math.max(2, Math.ceil((dcBoxSize + 4) / approxStep));
      wrappedDispatch = wrapDropCapText(c, restText, indentW, rightW, bodyF, indentLines);
      dispatchM = edMeasureLines(c, wrappedDispatch, bodyF, 1.42);
      if (Math.max(dcBoxSize, dispatchM.height) <= maxDispatchH) break;
    }
    const finalH = Math.max(dcBoxSize, dispatchM.height);
    if (finalH > maxDispatchH && wrappedDispatch.length > 0) {
      const maxFit = Math.max(1, Math.floor((maxDispatchH - dispatchM.descent) / Math.max(18, dispatchM.step)));
      if (wrappedDispatch.length > maxFit) {
        const clamped = wrappedDispatch.slice(0, maxFit);
        const lastLim = maxFit <= indentLines ? indentW : rightW;
        clamped[maxFit - 1] = edTruncate(c, wrappedDispatch.slice(maxFit - 1).join(' '), lastLim, bodyF);
        wrappedDispatch = clamped;
        dispatchM = edMeasureLines(c, wrappedDispatch, bodyF, 1.42);
      }
    }
  }
  const actualDispatchH = dispatchText.length > 0 ? Math.max(dcBoxSize, dispatchM.height) : 0;

  const rightContentH =
    winBoxH +
    (actualDispatchH > 0 ? gapWinToDispatch + actualDispatchH : 0) +
    (quoteBlockH > 0 ? (actualDispatchH > 0 ? gapDispatchToQuote : gapWinToDispatch) + quoteBlockH : 0) +
    gapToLedger +
    ledgerH;
  const rightTopY = midTopY + Math.max(0, Math.round((availMidH - rightContentH) / 2));
  const rightBottomY = rightTopY + rightContentH;

  // Measure Left Column (x = 52, w = 396) — Toned Cover sized to natural aspect (zero title crop, zero matte)
  const leftX = BROADSHEET_PAD_X;
  const leftW = 396;
  const captionRaw = d.playNumber > 0 ? `Play #${d.playNumber} · ${d.gameTitle}` : d.gameTitle;
  const captionF = edFont(VINTAGE_SERIF, 16.5, 400, true, 0);
  const captionDisp = edTruncate(c, captionRaw, leftW, captionF);
  const captionBox = edMeasureBox(c, captionDisp, captionF);
  const captionGap = 10;
  const maxCoverH = Math.max(320, availMidH - 54);

  let coverW = leftW;
  let coverH = Math.min(maxCoverH, Math.max(340, Math.min(rightContentH, maxCoverH)));
  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    const imgAspect = image.naturalWidth / image.naturalHeight;
    coverW = leftW;
    coverH = Math.round(leftW / imgAspect);
    if (coverH > maxCoverH) {
      coverH = maxCoverH;
      coverW = Math.max(300, Math.round(coverH * imgAspect));
    }
    if (coverH < 320) {
      coverH = 320;
      coverW = leftW;
    }
  }
  const leftBlockH = coverH + captionGap + captionBox.height;
  const leftTopY = Math.max(midTopY, midCenterY - Math.round(leftBlockH / 2));
  const leftBottomY = leftTopY + leftBlockH;
  const dx = leftX + Math.round((leftW - coverW) / 2);
  const dy = leftTopY;
  const imageRect: BoxRect = { x: dx, y: dy, w: coverW, h: coverH };
  const frameRect: BoxRect = imageRect;

  // Draw vertical hairline divider spanning natural height of the two columns
  const divTop = Math.min(leftTopY, rightTopY);
  const divBottom = Math.max(leftBottomY, rightBottomY);
  drawRule(c, dividerX, divTop, dividerX, divBottom, VINTAGE_COLORS.divider, 1.2);

  // Draw Left Cover Plate (newsprint-toned + crisp single 1.5px border) or Archive Bookplate
  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    drawNewsprintTonedImage(c, image, dx, dy, coverW, coverH, {
      focalY: 0.50,
      borderWidth: 1.5,
      borderColor: VINTAGE_COLORS.ink,
    });
  } else {
    c.save();
    c.fillStyle = VINTAGE_COLORS.panelBg;
    c.fillRect(dx, dy, coverW, coverH);
    c.strokeStyle = VINTAGE_COLORS.ink;
    c.lineWidth = 1.5;
    c.strokeRect(dx, dy, coverW, coverH);
    c.restore();

    const cx = dx + coverW / 2;
    const cy = dy + coverH / 2;
    const pKickF = edFont(VINTAGE_SERIF, 13.5, 700, false, 0.12);
    const pTitleF = edFit(c, d.gameTitle, coverW - 52, edFont(VINTAGE_SERIF, 34, 700), 22);
    const pTitleRows = edWrap(c, d.gameTitle, coverW - 52, pTitleF, { balanced: true, maxLines: 2 });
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
      drawRule(c, dx + 68, py - 4, dx + coverW - 68, py - 4, VINTAGE_COLORS.divider, 1);
      edDrawLine(c, edTruncate(c, pMeta, coverW - 52, pMetaF), cx, py + 6, pMetaF, 'center', VINTAGE_COLORS.muted);
    }
  }
  edDrawLine(c, captionDisp, leftX + leftW / 2, dy + coverH + captionGap, captionF, 'center', VINTAGE_COLORS.muted);

  // --- Right Column Block 1: Two-Part Formatted WINNER Panel (#E6DAC2, 3.5px top / 1.5px bottom) ---
  const winBoxY = rightTopY;
  c.save();
  c.fillStyle = VINTAGE_COLORS.panelBg;
  c.fillRect(rightX, winBoxY, rightW, winBoxH);
  c.fillStyle = VINTAGE_COLORS.ink;
  c.fillRect(rightX, winBoxY, rightW, 3.5);
  c.restore();
  drawRule(c, rightX, winBoxY + winBoxH, BROADSHEET_RIGHT, winBoxY + winBoxH, VINTAGE_COLORS.ink, 1.5);

  const winCenterY = Math.round(winBoxY + winBoxH / 2 + 1);

  if (part.heroKind === 'single_winner' && part.heroWinners.length === 1) {
    const winner = part.heroWinners[0];
    const splitX = rightX + 324; // 814 (left 324px | right 214px)
    drawRule(c, splitX, winBoxY + 18, splitX, winBoxY + winBoxH - 16, VINTAGE_COLORS.panelRule, 1);

    // Left pane: 88px circular avatar + WINNER label + bold name + italic subtitle (no duplicate PLAY #)
    const wR = 44; // 88px diameter ((44 + 1.5)*2 = 91 >= 90 legacy check)
    const avCx = rightX + 18 + wR;
    drawVintageCircularAvatar(c, winner.cameo, avCx, winCenterY, wR, {
      ringColor: VINTAGE_COLORS.ink,
      ringWidth: 2,
      bgColor: VINTAGE_COLORS.ledgerBg,
      textColor: VINTAGE_COLORS.ink,
    });
    const tx = rightX + 18 + wR * 2 + 16;
    const tw = Math.max(100, splitX - 14 - tx);
    const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.10);
    const nameF = edFit(c, winner.playerName, tw, edFont(VINTAGE_SERIF, 36, 700), 22);
    const nameDisp = edTruncate(c, winner.playerName, tw, nameF);
    const rawSub = part.heroLeadText || (d.lowestScoreWins ? 'Lowest score wins' : d.playerCountFormatted || 'Table champion');
    const subF = edFont(VINTAGE_SERIF, 16, 400, true);
    const subDisp = edTruncate(c, rawSub, tw, subF);
    const bBox = edMeasureBox(c, part.heroBadge, badgeF);
    const nBox = edMeasureBox(c, nameDisp, nameF);
    const sBox = edMeasureBox(c, subDisp, subF);
    const blockH = bBox.height + 5 + nBox.height + 5 + sBox.height;
    let wy = Math.round(winCenterY - blockH / 2);
    edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', VINTAGE_COLORS.burgundy);
    wy += bBox.height + 5;
    edDrawLine(c, nameDisp, tx, wy, nameF, 'left', VINTAGE_COLORS.ink);
    wy += nBox.height + 5;
    edDrawLine(c, subDisp, tx, wy, subF, 'left', VINTAGE_COLORS.muted);

    // Right pane: Huge score + PTS + uppercase delta badge (centered in 214px)
    const rPaneCx = Math.round((splitX + BROADSHEET_RIGHT) / 2);
    const rPaneMaxW = BROADSHEET_RIGHT - splitX - 20;
    const badgeText = (part.heroLeadShort || 'VICTORY').toUpperCase();
    const tagF = edFit(c, badgeText, rPaneMaxW, edFont(VINTAGE_SERIF, 13.5, 700, false, 0.08), 11);
    const tagDisp = edTruncate(c, badgeText, rPaneMaxW, tagF);
    const tagBox = edMeasureBox(c, tagDisp, tagF);

    if (winner.scoreFormatted) {
      const unitF = edFont(VINTAGE_SERIF, 17, 700, false, 0.05);
      const unitW = edWidth(c, 'PTS', unitF);
      const scoreF = edFit(c, winner.scoreFormatted, Math.max(54, rPaneMaxW - unitW - 6), edFont(VINTAGE_SERIF, 54, 800), 34);
      const scoreBox = edMeasureBox(c, winner.scoreFormatted, scoreF);
      const rH = scoreBox.height + 8 + tagBox.height;
      const ry = Math.round(winCenterY - rH / 2);
      drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', rPaneCx, ry, scoreF, unitF, 'center', VINTAGE_COLORS.burgundy, VINTAGE_COLORS.burgundy, 6);
      edDrawLine(c, tagDisp, rPaneCx, ry + scoreBox.height + 8, tagF, 'center', VINTAGE_COLORS.ink);
    } else {
      const winF = edFont(VINTAGE_SERIF, 30, 800, false, 0.04);
      const winBox = edMeasureBox(c, 'VICTORY', winF);
      const rH = winBox.height + 8 + tagBox.height;
      const ry = Math.round(winCenterY - rH / 2);
      edDrawLine(c, 'VICTORY', rPaneCx, ry, winF, 'center', VINTAGE_COLORS.burgundy);
      edDrawLine(c, tagDisp, rPaneCx, ry + winBox.height + 8, tagF, 'center', VINTAGE_COLORS.ink);
    }
  } else if (part.heroKind === 'co_winners' && part.heroWinners.length >= 2) {
    const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.12);
    edDrawLine(c, 'SHARED WIN', rightX + rightW / 2, winBoxY + 18, badgeF, 'center', VINTAGE_COLORS.burgundy);
    drawRule(c, rightX + 20, winBoxY + 40, BROADSHEET_RIGHT - 20, winBoxY + 40, VINTAGE_COLORS.panelRule, 0.8);
    const coR = 25;
    const startCoY = winBoxY + 49;
    const coGap = 12;
    part.heroWinners.slice(0, 2).forEach((w, idx) => {
      const rowCy = startCoY + coR + idx * (coR * 2 + coGap);
      drawVintageCircularAvatar(c, w.cameo, rightX + 20 + coR, rowCy, coR, {
        ringColor: VINTAGE_COLORS.ink,
        ringWidth: 2,
        bgColor: VINTAGE_COLORS.ledgerBg,
        textColor: VINTAGE_COLORS.ink,
      });
      const tx = rightX + 20 + coR * 2 + 16;
      const tw = BROADSHEET_RIGHT - 20 - tx - 120;
      const nF = edFit(c, w.playerName, Math.max(100, tw), edFont(VINTAGE_SERIF, 27, 700), 18);
      const nDisp = edTruncate(c, w.playerName, Math.max(100, tw), nF);
      const nBox = edMeasureBox(c, nDisp, nF);
      edDrawLine(c, nDisp, tx, Math.round(rowCy - nBox.height / 2), nF, 'left', VINTAGE_COLORS.ink);
      if (w.scoreFormatted) {
        const uF = edFont(VINTAGE_SERIF, 15, 700, false, 0.05);
        const sF = edFont(VINTAGE_SERIF, 30, 800);
        const sBox = edMeasureBox(c, w.scoreFormatted, sF);
        drawScoreWithUnit(c, w.scoreFormatted, 'PTS', BROADSHEET_RIGHT - 20, Math.round(rowCy - sBox.height / 2), sF, uF, 'right', VINTAGE_COLORS.burgundy, VINTAGE_COLORS.burgundy, 6);
      } else {
        const wF = edFont(VINTAGE_SERIF, 18, 700, false, 0.06);
        const wBox = edMeasureBox(c, 'WIN', wF);
        edDrawLine(c, 'WIN', BROADSHEET_RIGHT - 20, Math.round(rowCy - wBox.height / 2), wF, 'right', VINTAGE_COLORS.burgundy);
      }
    });
  } else {
    const splitX = rightX + 332;
    drawRule(c, splitX, winBoxY + 18, splitX, winBoxY + winBoxH - 16, VINTAGE_COLORS.panelRule, 1);
    const bR = 36;
    const cx = rightX + 20 + bR;
    const accent = d.mode === 'coop' && d.coopOutcome === 'won' ? VINTAGE_COLORS.coopGreen : VINTAGE_COLORS.burgundy;
    c.save();
    c.beginPath();
    c.ellipse(cx, winCenterY, bR, bR, 0, 0, Math.PI * 2);
    c.fillStyle = VINTAGE_COLORS.ledgerBg;
    c.fill();
    c.strokeStyle = VINTAGE_COLORS.ink;
    c.lineWidth = 2;
    c.stroke();
    const badgeGlyph = d.mode === 'coop' ? 'CO' : part.heroKind === 'multi_tie' ? '=' : '★';
    const glyphF = edFont(VINTAGE_SERIF, badgeGlyph.length > 1 ? 23 : 30, 700);
    const gBox = edMeasureBox(c, badgeGlyph, glyphF);
    edDrawLine(c, badgeGlyph, cx, Math.round(winCenterY - gBox.height / 2), glyphF, 'center', accent);
    c.restore();

    const tx = rightX + 20 + bR * 2 + 18;
    const tw = Math.max(100, splitX - 14 - tx);
    const badgeF = edFont(VINTAGE_SERIF, 13, 700, false, 0.09);
    const mainText =
      d.mode === 'coop'
        ? d.coopOutcome === 'won'
          ? 'Team Victory'
          : 'Team Defeat'
        : part.heroLeadShort || 'SHARED WIN';
    const mainF = edFit(c, mainText, tw, edFont(VINTAGE_SERIF, 30, 700), 20);
    const mainDisp = edTruncate(c, mainText, tw, mainF);
    const subF = edFont(VINTAGE_SERIF, 16, 400, true);
    const subDisp = edTruncate(c, part.heroLeadText || d.playerCountFormatted, tw, subF);
    const bBox = edMeasureBox(c, part.heroBadge, badgeF);
    const mBox = edMeasureBox(c, mainDisp, mainF);
    const sBox = subDisp ? edMeasureBox(c, subDisp, subF) : null;
    const blockH = bBox.height + 5 + mBox.height + (sBox ? 5 + sBox.height : 0);
    let wy = Math.round(winCenterY - blockH / 2);
    edDrawLine(c, edTruncate(c, part.heroBadge, tw, badgeF), tx, wy, badgeF, 'left', accent);
    wy += bBox.height + 5;
    edDrawLine(c, mainDisp, tx, wy, mainF, 'left', VINTAGE_COLORS.ink);
    if (sBox && subDisp) {
      wy += mBox.height + 5;
      edDrawLine(c, subDisp, tx, wy, subF, 'left', VINTAGE_COLORS.muted);
    }

    const rPaneCx = Math.round((splitX + BROADSHEET_RIGHT) / 2);
    const rPaneMaxW = BROADSHEET_RIGHT - splitX - 20;
    const rightMain = part.heroScoreFormatted ? part.heroScoreFormatted : d.mode === 'coop' ? (d.coopOutcome === 'won' ? 'WON' : 'LOST') : 'TIE';
    const rightSub = part.heroScoreFormatted ? 'PTS' : (d.playerCountFormatted || 'TABLE').toUpperCase();
    const rScoreF = edFit(c, rightMain, rPaneMaxW, edFont(VINTAGE_SERIF, part.heroScoreFormatted ? 46 : 30, 800), 22);
    const rScoreBox = edMeasureBox(c, rightMain, rScoreF);
    const rSubF = edFont(VINTAGE_SERIF, 13, 700, false, 0.08);
    const rSubDisp = edTruncate(c, rightSub, rPaneMaxW, rSubF);
    const rSubBox = edMeasureBox(c, rSubDisp, rSubF);
    const rH = rScoreBox.height + 6 + rSubBox.height;
    const ry = Math.round(winCenterY - rH / 2);
    edDrawLine(c, rightMain, rPaneCx, ry, rScoreF, 'center', accent);
    edDrawLine(c, rSubDisp, rPaneCx, ry + rScoreBox.height + 6, rSubF, 'center', VINTAGE_COLORS.ink);
  }

  let rightCursorY = winBoxY + winBoxH;

  // --- Right Column Block 2: Inverted Woodcut Drop Cap (52x52px #221B15) + Upright Newsreader Dispatch ---
  if (actualDispatchH > 0) {
    const dispatchY = rightCursorY + gapWinToDispatch;
    c.save();
    c.fillStyle = VINTAGE_COLORS.ink;
    c.fillRect(rightX, dispatchY, dcBoxSize, dcBoxSize);
    c.restore();

    const dcF = edFont(VINTAGE_SERIF, 38, 700);
    const dcBox = edMeasureBox(c, firstChar, dcF);
    edDrawLine(c, firstChar, rightX + dcBoxSize / 2, Math.round(dispatchY + (dcBoxSize - dcBox.height) / 2), dcF, 'center', VINTAGE_COLORS.paper);

    if (wrappedDispatch.length > 0) {
      const indentX = rightX + dcBoxSize + dcGap;
      edSet(c, bodyF);
      c.fillStyle = VINTAGE_COLORS.ink;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      wrappedDispatch.forEach((row, idx) => {
        const rx = idx < indentLines ? indentX : rightX;
        c.fillText(row, rx, dispatchY + dispatchM.ascent + idx * dispatchM.step);
      });
    }
    rightCursorY = dispatchY + actualDispatchH;
  }

  // --- Right Column Block 3: Pull Quote with Left Burgundy Accent Bar (NO diamond rules) ---
  if (quoteBlockH > 0 && quoteLines.length > 0) {
    const quoteGap = actualDispatchH > 0 ? gapDispatchToQuote : gapWinToDispatch;
    const quoteTopY = rightCursorY + quoteGap;
    c.save();
    c.fillStyle = VINTAGE_COLORS.burgundy;
    c.fillRect(rightX, quoteTopY + 2, 3.5, Math.max(24, quoteBlockH - 4));
    c.restore();
    edDrawLines(c, quoteLines, rightX + 18, quoteTopY + 3, quoteF, 'left', VINTAGE_COLORS.subInk, 1.30);
    rightCursorY = quoteTopY + quoteBlockH;
  }

  // --- Right Column Block 4: 3-Cell MATCH LEDGER Bar (h = 68px, #EAE0CC) ---
  const ledgerY = rightCursorY + gapToLedger;
  c.save();
  c.fillStyle = VINTAGE_COLORS.ledgerBg;
  c.fillRect(rightX, ledgerY, rightW, ledgerH);
  c.restore();
  drawRule(c, rightX, ledgerY, BROADSHEET_RIGHT, ledgerY, VINTAGE_COLORS.divider, 1);
  drawRule(c, rightX, ledgerY + ledgerH, BROADSHEET_RIGHT, ledgerY + ledgerH, VINTAGE_COLORS.divider, 1);

  const ledgerCells =
    d.mode === 'points' && typeof vitals.tableAvg === 'number' && typeof vitals.spread === 'number'
      ? [
          { label: 'PLAY', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
          { label: 'TABLE AVG', value: `${vitals.tableAvg} pts` },
          { label: 'SPREAD', value: `${vitals.spread} pts` },
        ]
      : d.mode === 'coop'
        ? [
            { label: 'PLAY', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
            { label: 'MODE', value: d.coopOutcome === 'won' ? 'CO-OP WON' : 'CO-OP LOST' },
            { label: 'PLAYERS', value: (d.playerCountFormatted || 'SQUAD').replace(/\s+players?$/i, '') },
          ]
        : [
            { label: 'PLAY', value: d.playNumber > 0 ? `#${d.playNumber}` : '—' },
            { label: 'MODE', value: 'WIN / LOSS' },
            { label: 'PLAYERS', value: (d.playerCountFormatted || 'TABLE').replace(/\s+players?$/i, '') },
          ];

  const cellW = rightW / 3;
  const lLblF = edFont(VINTAGE_SERIF, 11.5, 700, false, 0.08);
  ledgerCells.forEach((cell, idx) => {
    const cx0 = rightX + idx * cellW;
    const cellCx = Math.round(cx0 + cellW / 2);
    if (idx > 0) {
      drawRule(c, cx0, ledgerY + 12, cx0, ledgerY + ledgerH - 12, VINTAGE_COLORS.panelRule, 1);
    }
    const maxW = Math.floor(cellW - 16);
    const valF = edFit(c, cell.value, maxW, edFont(VINTAGE_SERIF, 23, 700), 15);
    const valDisp = edTruncate(c, cell.value, maxW, valF);
    const lbBox = edMeasureBox(c, cell.label, lLblF);
    const vbBox = edMeasureBox(c, valDisp, valF);
    const ch = lbBox.height + 4 + vbBox.height;
    const cy = Math.round(ledgerY + (ledgerH - ch) / 2);
    edDrawLine(c, cell.label, cellCx, cy, lLblF, 'center', VINTAGE_COLORS.burgundy);
    edDrawLine(c, valDisp, cellCx, cy + lbBox.height + 4, valF, 'center', VINTAGE_COLORS.ink);
  });

  // 6. Tier 3 — Full-width RUNNERS-UP with dot leaders (y = runnersTopY .. 1226)
  c.save();
  c.fillStyle = VINTAGE_COLORS.ink;
  c.fillRect(BROADSHEET_PAD_X, runnersTopY, BROADSHEET_CONTENT_W, 2.5);
  c.restore();
  drawRule(c, BROADSHEET_PAD_X, runnersTopY + 5.5, BROADSHEET_RIGHT, runnersTopY + 5.5, VINTAGE_COLORS.ink, 1);

  const boardLabelF = edFont(VINTAGE_SERIF, 14, 700, false, 0.08);
  edDrawLine(c, part.boardTitle, BROADSHEET_PAD_X, runnersTopY + 14, boardLabelF, 'left', VINTAGE_COLORS.burgundy);

  const totalRunners = part.boardRows.length + part.boardOverflow;
  if (totalRunners > 0 && d.mode !== 'coop') {
    const cntText = `${totalRunners} CONTENDER${totalRunners === 1 ? '' : 'S'}`;
    const cntF = edFont(VINTAGE_SERIF, 12.5, 600, false, 0.06);
    edDrawLine(c, cntText, BROADSHEET_RIGHT, runnersTopY + 15, cntF, 'right', VINTAGE_COLORS.muted);
  }

  drawRule(c, BROADSHEET_PAD_X, runnersTopY + 37, BROADSHEET_RIGHT, runnersTopY + 37, VINTAGE_COLORS.rowRule, 1);

  const listAvailTop = runnersTopY + headerBandH;
  const listAvailBottom = runnersBottomY - (totalOverflow > 0 ? 24 : 8);
  const listAvailH = Math.max(40, listAvailBottom - listAvailTop);

  if (visibleRows.length === 0) {
    const emptyF = edFont(VINTAGE_SERIF, 18.5, 400, true);
    const eBox = edMeasureBox(c, 'Solo table chronicle', emptyF);
    edDrawLine(c, 'Solo table chronicle', W / 2, Math.round(listAvailTop + (listAvailH - eBox.height) / 2), emptyF, 'center', VINTAGE_COLORS.muted);
  } else {
    const effectiveRowH = isTwoCol
      ? Math.min(44, Math.max(32, Math.floor(listAvailH / gridRows)))
      : Math.min(48, Math.max(38, Math.floor(listAvailH / gridRows)));
    const listBlockH = effectiveRowH * gridRows;
    const listStartY = listAvailTop + Math.max(0, Math.round((listAvailH - listBlockH) / 2));

    const avR = isTwoCol ? 11.5 : 14; // 28px single-col, 23px two-col
    const rankF = edFont(VINTAGE_SERIF, isTwoCol ? 14 : 16, 600);
    const rankColW = Math.ceil(edWidth(c, '00', rankF));
    const nameF = edFont(VINTAGE_SERIF, isTwoCol ? 17.5 : 21, 600);
    const scoreF = edFont(VINTAGE_SERIF, isTwoCol ? 17 : 21, 700);

    const colGap = 36;
    const colW = isTwoCol ? Math.floor((BROADSHEET_CONTENT_W - colGap) / 2) : BROADSHEET_CONTENT_W;

    if (isTwoCol && visibleRows.length > gridRows) {
      const midRuleX = BROADSHEET_PAD_X + colW + Math.floor(colGap / 2);
      drawRule(c, midRuleX, listStartY + 4, midRuleX, listStartY + listBlockH - 4, VINTAGE_COLORS.rowRule, 1);
    }

    visibleRows.forEach((row, idx) => {
      const colIdx = isTwoCol ? Math.floor(idx / gridRows) : 0;
      const rowInCol = isTwoCol ? idx % gridRows : idx;
      const cx0 = BROADSHEET_PAD_X + colIdx * (colW + colGap);
      const cxRight = colIdx === 0 && isTwoCol ? cx0 + colW : BROADSHEET_RIGHT;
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
            : d.mode === 'coop'
              ? d.coopOutcome === 'won'
                ? 'WON'
                : 'LOST'
              : 'PLAYED';
      const rightW = Math.ceil(edWidth(c, rightText, scoreF));
      const sBox = edMeasureBox(c, rightText, scoreF);
      edDrawLine(c, rightText, cxRight, Math.round(rowCy - sBox.height / 2), scoreF, 'right', VINTAGE_COLORS.ink);

      const nameX = rankX + rankColW + 12;
      const maxNameW = Math.max(48, cxRight - rightW - 14 - nameX);
      const nameDisp = edTruncate(c, row.playerName, maxNameW, nameF);
      const nameW = Math.ceil(edWidth(c, nameDisp, nameF));
      const nBox = edMeasureBox(c, nameDisp, nameF);
      const nameTop = Math.round(rowCy - nBox.height / 2);
      edDrawLine(c, nameDisp, nameX, nameTop, nameF, 'left', VINTAGE_COLORS.ink);

      // Authentic letterpress dot leader bridging player name to score
      drawVintageDottedLeader(c, nameX + nameW + 10, cxRight - rightW - 10, rowCy + Math.round(nBox.height * 0.18), VINTAGE_COLORS.ruleLight);

      const hasNextInCol =
        rowInCol < gridRows - 1 &&
        idx + 1 < visibleRows.length &&
        (!isTwoCol || Math.floor((idx + 1) / gridRows) === colIdx);
      if (hasNextInCol) {
        drawRule(c, cx0, rowTop + effectiveRowH, cxRight, rowTop + effectiveRowH, VINTAGE_COLORS.rowRuleSoft, 0.8);
      }
    });
  }

  if (totalOverflow > 0) {
    const overF = edFont(VINTAGE_SERIF, 14.5, 500, true);
    edDrawLine(c, `+${totalOverflow} more`, BROADSHEET_PAD_X, runnersBottomY - 22, overF, 'left', VINTAGE_COLORS.burgundy);
  }

  // 7. Shared Vintage Soundtrack Footer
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
      { name: 'body', top: bodyTopY, bottom: runnersBottomY, height: runnersBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect, frameRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
      heroBottomY: runnersBottomY,
    }
  );
}
