import type { SessionShareCardData, ShareCardFormat } from './shareCard';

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
