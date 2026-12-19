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
  drawBroadsheetSafeImage,
  drawBroadsheetSoundtrackFooter,
  drawCircularAvatar,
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

  const headlineText = (d.customHeadline || d.headline || d.gameTitle || '').trim();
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

  // 4. Two-tier body geometry: bottom full-width Sports Box-Score + upper adaptive spread
  const footerTopY = BROADSHEET_FOOTER_TOP_Y;
  const bodyBottomY = footerTopY - 18;
  const part = partitionSharePlayers(d, cameos);
  const vitals = computeMatchVitals(d);

  let statsRaw = `PLAY ${vitals.playLabel}`;
  if (d.mode === 'points' && typeof vitals.tableAvg === 'number' && typeof vitals.spread === 'number') {
    statsRaw = `PLAY ${vitals.playLabel} · AVG ${vitals.tableAvg} · SPREAD ${vitals.spread}`;
  } else if (d.mode === 'coop') {
    statsRaw = `PLAY ${vitals.playLabel} · ${d.coopOutcome === 'won' ? 'CO-OP WON' : 'CO-OP LOST'} · ${d.playerCountFormatted || 'SQUAD'}`;
  } else {
    statsRaw = `PLAY ${vitals.playLabel} · ${d.durationFormatted || 'WIN / LOSS'} · ${d.playerCountFormatted || 'TABLE'}`;
  }

  // Pass 1: Measure full-width Sports Box-Score anchored to bottom
  const isTwoCol = part.boardRows.length >= 5;
  const maxBoardRows = isTwoCol ? (part.boardOverflow > 0 ? 6 : 8) : 4;
  const visibleRows = part.boardRows.slice(0, maxBoardRows);
  const totalOverflow = part.boardOverflow + Math.max(0, part.boardRows.length - visibleRows.length);

  const gridRows = isTwoCol
    ? Math.ceil(visibleRows.length / 2)
    : Math.max(1, visibleRows.length);
  const rowH = isTwoCol ? 34 : visibleRows.length <= 3 ? 38 : 34;
  const avR = isTwoCol ? 12 : visibleRows.length <= 3 ? 15 : 13;
  const nameSize = isTwoCol ? 14 : 16;
  const rankSize = isTwoCol ? 12.5 : 13.5;
  const scoreSize = isTwoCol ? 13.5 : 15.5;

  const listHeaderOffset = 38;
  const rightPaneH = listHeaderOffset + gridRows * rowH + (totalOverflow > 0 ? 22 : 0) + 10;
  const leftPaneH = part.heroKind === 'co_winners' ? 164 : 148;
  const boxScoreH = Math.max(148, Math.min(224, Math.max(leftPaneH, rightPaneH)));
  const boxScoreTopY = bodyBottomY - boxScoreH;

  // Pass 2: Upper spread (Left Editorial Column | Right Adaptive Cover Plate)
  const spreadTopY = bodyTopY + 14;
  const spreadBottomY = boxScoreTopY - 22;
  const spreadH = Math.max(280, spreadBottomY - spreadTopY);

  let photoW = 540;
  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    const imgAspect = image.naturalWidth / image.naturalHeight;
    if (imgAspect < 0.88) {
      photoW = Math.max(360, Math.min(440, Math.round(spreadH * imgAspect)));
    } else if (imgAspect <= 1.15) {
      photoW = Math.max(450, Math.min(530, Math.round(spreadH * 0.98)));
    } else {
      photoW = 540;
    }
  }
  const plateRect: BoxRect = {
    x: BROADSHEET_RIGHT - photoW,
    y: spreadTopY,
    w: photoW,
    h: spreadH,
  };

  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    drawBroadsheetSafeImage(c, image, plateRect, {
      maxCoverMismatch: 1.18,
      focalY: 0.5,
      borderWidth: 2,
      containPad: 14,
      forceCover: photo,
    });
  } else {
    c.save();
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fillRect(plateRect.x, plateRect.y, plateRect.w, plateRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ink;
    c.lineWidth = 2;
    c.strokeRect(plateRect.x, plateRect.y, plateRect.w, plateRect.h);
    c.strokeStyle = BROADSHEET_COLORS.ruleLight;
    c.lineWidth = 1;
    c.strokeRect(plateRect.x + 10, plateRect.y + 10, plateRect.w - 20, plateRect.h - 20);
    c.restore();

    const plateCx = plateRect.x + plateRect.w / 2;
    const plateCy = plateRect.y + plateRect.h / 2;
    const pKickF = edFont(BROADSHEET_SANS, 13, 700, false, 0.12);
    const pTitleF = edFit(c, d.gameTitle, plateRect.w - 64, edFont(BROADSHEET_SERIF, 34, 700), 22);
    const pTitleRows = edWrap(c, d.gameTitle, plateRect.w - 64, pTitleF, { balanced: true, maxLines: 2 });
    const pTitleM = edMeasureLines(c, pTitleRows, pTitleF, 1.15);
    const pMeta = [d.locationName, d.dateFormatted].filter(Boolean).join(' · ');
    const pMetaF = edFont(BROADSHEET_SANS, 15, 600);
    const blockH = 26 + pTitleM.height + (pMeta ? 28 : 0);
    let py = Math.round(plateCy - blockH / 2);
    edDrawLine(c, 'EDITION ARCHIVE', plateCx, py, pKickF, 'center', BROADSHEET_COLORS.brick);
    py += 26;
    edDrawLines(c, pTitleRows, plateCx, py, pTitleF, 'center', BROADSHEET_COLORS.ink, 1.15);
    py += pTitleM.height + 12;
    if (pMeta) {
      edDrawLine(c, edTruncate(c, pMeta, plateRect.w - 64, pMetaF), plateCx, py, pMetaF, 'center', BROADSHEET_COLORS.muted);
    }
  }

  // Vertical rule between left editorial column and adaptive cover plate
  const colDividerX = plateRect.x - 22;
  drawRule(c, colDividerX, spreadTopY, colDividerX, spreadBottomY, BROADSHEET_COLORS.ruleMid, 1.2);

  // 5. Left Editorial Column (x = 52, w = plateRect.x - 44 - 52)
  const leftX = BROADSHEET_PAD_X;
  const leftW = Math.max(260, plateRect.x - 44 - leftX);

  // Bottom-anchored MATCH BRIEF 3-cell strip
  const briefH = 74;
  const briefTopY = spreadBottomY - briefH;
  drawRule(c, leftX, briefTopY, leftX + leftW, briefTopY, BROADSHEET_COLORS.ruleLight, 1.2);
  const briefLabelF = edFont(BROADSHEET_SANS, 12, 700, false, 0.08);
  edDrawLine(c, 'MATCH BRIEF', leftX, briefTopY + 10, briefLabelF, 'left', BROADSHEET_COLORS.brick);

  const briefItems = vitals.magazineItems.slice(0, 3);
  const briefCellW = leftW / Math.max(1, briefItems.length);
  briefItems.forEach((item, idx) => {
    const cx = leftX + Math.round(idx * briefCellW);
    const padL = idx === 0 ? 0 : 12;
    const availW = Math.max(48, Math.floor(briefCellW - padL - 8));
    if (idx > 0) {
      drawRule(c, cx, briefTopY + 30, cx, spreadBottomY - 4, BROADSHEET_COLORS.ruleLight, 1);
    }
    const iLblF = edFont(BROADSHEET_SANS, 11.5, 600, false, 0.05);
    const iValF = edFit(c, item.value, availW, edFont(BROADSHEET_SANS, 18, 700), 13.5);
    edDrawLine(c, edTruncate(c, item.label.toUpperCase(), availW, iLblF), cx + padL, briefTopY + 30, iLblF, 'left', BROADSHEET_COLORS.muted);
    edDrawLine(c, edTruncate(c, item.value, availW, iValF), cx + padL, briefTopY + 48, iValF, 'left', BROADSHEET_COLORS.ink);
  });

  // Measure Drop Cap Dispatch + optional italic Lore quote inside [spreadTopY .. briefTopY - 16]
  const leftMaxY = briefTopY - 16;
  const availLeftH = Math.max(100, leftMaxY - spreadTopY);
  const dispatchText = (d.customDispatch || d.dispatch || '').trim();
  let dispatchPlan: {
    firstChar: string;
    dcF: EdFont;
    dcSize: number;
    bodyF: EdFont;
    indentX: number;
    wrapped: string[];
    ascent: number;
    step: number;
    height: number;
  } | null = null;

  if (dispatchText.length > 0) {
    const chars = Array.from(dispatchText);
    const firstChar = chars[0];
    const restText = chars.slice(1).join('');

    let bodySize = dispatchText.length > 210 ? 19 : 22;
    let bodyF = edFont(BROADSHEET_SANS, bodySize, 400);
    let dcSize = bodySize <= 18 ? 60 : 68;
    let dcF = edFont(BROADSHEET_SERIF, dcSize, 700);
    let dcW = Math.ceil(edWidth(c, firstChar, dcF));
    let indentX = leftX + dcW + 10;
    let indentW = Math.max(140, leftW - dcW - 10);
    let wrapped = wrapDropCapText(c, restText, indentW, leftW, bodyF);
    let measured = edMeasureLines(c, wrapped, bodyF, 1.48);

    while (measured.height > availLeftH && bodySize > 16.5) {
      bodySize -= 1;
      bodyF = edFont(BROADSHEET_SANS, bodySize, 400);
      dcSize = bodySize <= 18 ? 60 : 68;
      dcF = edFont(BROADSHEET_SERIF, dcSize, 700);
      dcW = Math.ceil(edWidth(c, firstChar, dcF));
      indentX = leftX + dcW + 10;
      indentW = Math.max(140, leftW - dcW - 10);
      wrapped = wrapDropCapText(c, restText, indentW, leftW, bodyF);
      measured = edMeasureLines(c, wrapped, bodyF, 1.48);
    }

    if (wrapped.length > 0 && measured.height > availLeftH) {
      const step = Math.max(20, measured.step);
      const maxFit = Math.max(1, Math.floor((availLeftH - measured.descent) / step));
      if (wrapped.length > maxFit) {
        const clamped = wrapped.slice(0, maxFit);
        const lastLimit = maxFit <= 2 ? indentW : leftW;
        clamped[maxFit - 1] = edTruncate(c, wrapped.slice(maxFit - 1).join(' '), lastLimit, bodyF);
        wrapped = clamped;
        measured = edMeasureLines(c, wrapped, bodyF, 1.48);
      }
    }

    const blockH = wrapped.length > 0 ? Math.max(dcSize, measured.height) : dcSize;
    dispatchPlan = {
      firstChar,
      dcF,
      dcSize,
      bodyF,
      indentX,
      wrapped,
      ascent: measured.ascent,
      step: measured.step,
      height: blockH,
    };
  }

  const loreText = (d.footer || '').trim();
  let quotePlan: { rows: string[]; f: EdFont; h: number } | null = null;
  if (loreText) {
    const usedByDispatch = dispatchPlan ? dispatchPlan.height + 40 : 0;
    const availLoreH = availLeftH - usedByDispatch;
    if (availLoreH >= 44) {
      for (const qSize of [21.5, 20, 18.5, 17]) {
        const qF = edFont(BROADSHEET_SERIF, qSize, 500, true);
        const qRows = edWrap(c, loreText, leftW, qF, { balanced: true });
        const qM = edMeasureLines(c, qRows, qF, 1.36);
        if (qM.height <= availLoreH) {
          quotePlan = { rows: qRows, f: qF, h: qM.height };
          break;
        }
      }
    }
  }

  const totalTextContentH =
    (dispatchPlan ? dispatchPlan.height : 0) +
    (quotePlan ? (dispatchPlan ? 36 : 0) + quotePlan.h : 0);
  const slack = Math.max(0, availLeftH - totalTextContentH);
  const topPad = Math.min(34, Math.round(slack * 0.25));
  const midExtra = quotePlan && dispatchPlan ? Math.min(44, Math.round(slack * 0.35)) : 0;
  let leftCursorY = spreadTopY + topPad;

  if (dispatchPlan) {
    edDrawLine(c, dispatchPlan.firstChar, leftX, leftCursorY - 4, dispatchPlan.dcF, 'left', BROADSHEET_COLORS.ink);
    if (dispatchPlan.wrapped.length > 0) {
      edSet(c, dispatchPlan.bodyF);
      c.fillStyle = BROADSHEET_COLORS.ink;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      dispatchPlan.wrapped.forEach((row, idx) => {
        const rx = idx < 2 ? dispatchPlan!.indentX : leftX;
        c.fillText(row, rx, leftCursorY + dispatchPlan!.ascent + idx * dispatchPlan!.step);
      });
    }
    leftCursorY += dispatchPlan.height;
  }

  if (quotePlan) {
    if (dispatchPlan) {
      const ruleY = leftCursorY + Math.round((18 + midExtra) / 2) + 6;
      const shortW = 72;
      drawRule(c, leftX + (leftW - shortW) / 2, ruleY, leftX + (leftW + shortW) / 2, ruleY, BROADSHEET_COLORS.ruleShort, 1.2);
      const quoteY = Math.min(leftMaxY - quotePlan.h, ruleY + 18);
      if (quoteY + quotePlan.h <= leftMaxY + 1) {
        edDrawLines(c, quotePlan.rows, leftX, quoteY, quotePlan.f, 'left', BROADSHEET_COLORS.inkSoft, 1.36);
      }
    } else {
      edDrawLines(c, quotePlan.rows, leftX, leftCursorY, quotePlan.f, 'left', BROADSHEET_COLORS.inkSoft, 1.36);
    }
  }

  // 6. Draw Bottom Full-Width Sports Box-Score (x = 52..1028)
  drawRule(c, BROADSHEET_PAD_X, boxScoreTopY, BROADSHEET_RIGHT, boxScoreTopY, BROADSHEET_COLORS.ruleDark, 1.5);
  const scoreDividerX = 436;
  drawRule(c, scoreDividerX, boxScoreTopY + 12, scoreDividerX, bodyBottomY - 6, BROADSHEET_COLORS.ruleLight, 1.2);

  // Left Box-Score Pane: WINNER (x = 52, w = 364)
  const winX = BROADSHEET_PAD_X;
  const winPaneW = 364;
  const winCenterY = Math.round(boxScoreTopY + 12 + (boxScoreH - 16) / 2);

  if (part.heroKind === 'single_winner' && part.heroWinners.length === 1) {
    const winner = part.heroWinners[0];
    const wR = 48; // 96px diameter
    drawCircularAvatar(c, winner.cameo, winX + wR, winCenterY, wR, {
      ringColor: BROADSHEET_COLORS.ink,
      ringWidth: 2.5,
      bgColor: BROADSHEET_COLORS.plateBg,
      textColor: BROADSHEET_COLORS.ink,
    });
    const tx = winX + wR * 2 + 16;
    const tw = winPaneW - wR * 2 - 16;
    const badgeF = edFont(BROADSHEET_SANS, 13, 700, false, 0.06);
    const nameF = edFit(c, winner.playerName, tw, edFont(BROADSHEET_SERIF, 32, 700), 21);
    const nameDisp = edTruncate(c, winner.playerName, tw, nameF);
    const badgeBox = edMeasureBox(c, part.heroBadge, badgeF);
    const nameBox = edMeasureBox(c, nameDisp, nameF);

    if (winner.scoreFormatted) {
      const unitF = edFont(BROADSHEET_SANS, 18, 700, false, 0.04);
      const unitW = edWidth(c, 'PTS', unitF);
      const scoreF = edFit(
        c,
        winner.scoreFormatted,
        Math.max(48, tw - unitW - 6),
        edFont(BROADSHEET_SANS, 46, 800),
        28
      );
      const scoreBox = edMeasureBox(c, winner.scoreFormatted, scoreF);
      const blockH = badgeBox.height + 4 + nameBox.height + 4 + scoreBox.height;
      let wy = Math.round(winCenterY - blockH / 2);
      edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
      wy += badgeBox.height + 4;
      edDrawLine(c, nameDisp, tx, wy, nameF, 'left', BROADSHEET_COLORS.ink);
      wy += nameBox.height + 4;
      drawScoreWithUnit(c, winner.scoreFormatted, 'PTS', tx, wy, scoreF, unitF, 'left', BROADSHEET_COLORS.brick, BROADSHEET_COLORS.brick, 6);
    } else {
      const winF = edFont(BROADSHEET_SANS, 19, 700, false, 0.04);
      const winBox = edMeasureBox(c, 'VICTORY', winF);
      const blockH = badgeBox.height + 6 + nameBox.height + 6 + winBox.height;
      let wy = Math.round(winCenterY - blockH / 2);
      edDrawLine(c, part.heroBadge, tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
      wy += badgeBox.height + 6;
      edDrawLine(c, nameDisp, tx, wy, nameF, 'left', BROADSHEET_COLORS.ink);
      wy += nameBox.height + 6;
      edDrawLine(c, 'VICTORY', tx, wy, winF, 'left', BROADSHEET_COLORS.brick);
    }
  } else if (part.heroKind === 'co_winners' && part.heroWinners.length >= 2) {
    const badgeF = edFont(BROADSHEET_SANS, 12.5, 700, false, 0.06);
    edDrawLine(c, 'SHARED WIN', winX, boxScoreTopY + 12, badgeF, 'left', BROADSHEET_COLORS.brick);
    const coR = 27; // 54px diameter
    const startY = boxScoreTopY + 38;
    const coGap = 12;
    part.heroWinners.slice(0, 2).forEach((w, idx) => {
      const rowCy = startY + coR + idx * (coR * 2 + coGap);
      drawCircularAvatar(c, w.cameo, winX + coR, rowCy, coR, {
        ringColor: BROADSHEET_COLORS.ink,
        ringWidth: 2,
        bgColor: BROADSHEET_COLORS.plateBg,
        textColor: BROADSHEET_COLORS.ink,
      });
      const tx = winX + coR * 2 + 14;
      const tw = winPaneW - coR * 2 - 14;
      const nF = edFit(c, w.playerName, tw, edFont(BROADSHEET_SERIF, 22, 700), 16);
      const nDisp = edTruncate(c, w.playerName, tw, nF);
      const nBox = edMeasureBox(c, nDisp, nF);
      if (w.scoreFormatted) {
        const uF = edFont(BROADSHEET_SANS, 13, 700, false, 0.04);
        const uW = edWidth(c, 'PTS', uF);
        const sF = edFit(c, w.scoreFormatted, Math.max(36, tw - uW - 5), edFont(BROADSHEET_SANS, 23, 800), 16);
        const sBox = edMeasureBox(c, w.scoreFormatted, sF);
        const bh = nBox.height + 2 + sBox.height;
        const ry = Math.round(rowCy - bh / 2);
        edDrawLine(c, nDisp, tx, ry, nF, 'left', BROADSHEET_COLORS.ink);
        drawScoreWithUnit(c, w.scoreFormatted, 'PTS', tx, ry + nBox.height + 2, sF, uF, 'left', BROADSHEET_COLORS.brick, BROADSHEET_COLORS.brick, 5);
      } else {
        const wF = edFont(BROADSHEET_SANS, 13.5, 700, false, 0.04);
        const wBox = edMeasureBox(c, 'WIN', wF);
        const bh = nBox.height + 2 + wBox.height;
        const ry = Math.round(rowCy - bh / 2);
        edDrawLine(c, nDisp, tx, ry, nF, 'left', BROADSHEET_COLORS.ink);
        edDrawLine(c, 'WIN', tx, ry + nBox.height + 2, wF, 'left', BROADSHEET_COLORS.brick);
      }
    });
  } else {
    const bR = 34; // 68px diameter
    const cx = winX + bR;
    c.save();
    c.beginPath();
    c.ellipse(cx, winCenterY, bR, bR, 0, 0, Math.PI * 2);
    c.fillStyle = BROADSHEET_COLORS.plateBg;
    c.fill();
    c.strokeStyle = BROADSHEET_COLORS.ink;
    c.lineWidth = 2;
    c.stroke();
    const badgeGlyph = d.mode === 'coop' ? 'CO' : part.heroKind === 'multi_tie' ? '=' : '★';
    const glyphF = edFont(BROADSHEET_SANS, badgeGlyph.length > 1 ? 20 : 28, 800);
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

    const tx = winX + bR * 2 + 16;
    const tw = winPaneW - bR * 2 - 16;
    const badgeF = edFont(BROADSHEET_SANS, 13, 700, false, 0.06);
    const mainText =
      d.mode === 'coop'
        ? d.coopOutcome === 'won'
          ? 'Team Won'
          : 'Team Lost'
        : part.heroScoreFormatted
          ? `${part.heroScoreFormatted} PTS`
          : part.heroLeadShort || 'VICTORY';
    const mainF = edFit(c, mainText, tw, edFont(BROADSHEET_SERIF, 27, 700), 18);
    const mainDisp = edTruncate(c, mainText, tw, mainF);
    const subF = edFit(c, part.heroLeadText || d.playerCountFormatted, tw, edFont(BROADSHEET_SANS, 14.5, 600), 11.5);
    const subDisp = edTruncate(c, part.heroLeadText || d.playerCountFormatted, tw, subF);
    const bBox = edMeasureBox(c, part.heroBadge, badgeF);
    const mBox = edMeasureBox(c, mainDisp, mainF);
    const sBox = subDisp ? edMeasureBox(c, subDisp, subF) : null;
    const blockH = bBox.height + 4 + mBox.height + (sBox ? 4 + sBox.height : 0);
    let wy = Math.round(winCenterY - blockH / 2);
    edDrawLine(c, edTruncate(c, part.heroBadge, tw, badgeF), tx, wy, badgeF, 'left', BROADSHEET_COLORS.brick);
    wy += bBox.height + 4;
    edDrawLine(c, mainDisp, tx, wy, mainF, 'left', BROADSHEET_COLORS.ink);
    if (sBox && subDisp) {
      wy += mBox.height + 4;
      edDrawLine(c, subDisp, tx, wy, subF, 'left', BROADSHEET_COLORS.muted);
    }
  }

  // Right Box-Score Pane: RUNNERS-UP / STANDINGS (x = 456, w = 572)
  const boardX = 456;
  const boardW = BROADSHEET_RIGHT - boardX; // 572
  const boardLabelF = edFont(BROADSHEET_SANS, 13, 700, false, 0.06);
  const labelW = edWidth(c, part.boardTitle, boardLabelF);
  edDrawLine(c, part.boardTitle, boardX, boxScoreTopY + 12, boardLabelF, 'left', BROADSHEET_COLORS.brick);

  const metaMaxW = Math.max(120, boardW - labelW - 18);
  const metaF = edFit(c, statsRaw, metaMaxW, edFont(BROADSHEET_SANS, 12.5, 600, false, 0.04), 10.5);
  edDrawLine(c, edTruncate(c, statsRaw, metaMaxW, metaF), BROADSHEET_RIGHT, boxScoreTopY + 12, metaF, 'right', BROADSHEET_COLORS.muted);

  const listStartY = boxScoreTopY + listHeaderOffset;
  if (visibleRows.length === 0) {
    const emptyF = edFont(BROADSHEET_SANS, 15, 500, true);
    edDrawLine(c, 'Solo table chronicle', boardX, listStartY + 12, emptyF, 'left', BROADSHEET_COLORS.muted);
  } else {
    const rankF = edFont(BROADSHEET_SANS, rankSize, 700);
    const rankColW = Math.ceil(edWidth(c, '00', rankF));
    const nameF = edFont(BROADSHEET_SANS, nameSize, 700);
    const scoreF = edFont(BROADSHEET_SANS, scoreSize, 700);

    const colGap = 24;
    const colW = isTwoCol ? Math.floor((boardW - colGap) / 2) : boardW;

    if (isTwoCol && visibleRows.length > gridRows) {
      const midRuleX = boardX + colW + Math.floor(colGap / 2);
      drawRule(c, midRuleX, listStartY + 4, midRuleX, listStartY + gridRows * rowH - 4, BROADSHEET_COLORS.rowRule, 1);
    }

    visibleRows.forEach((row, idx) => {
      const colIdx = isTwoCol ? Math.floor(idx / gridRows) : 0;
      const rowInCol = isTwoCol ? idx % gridRows : idx;
      const cx0 = boardX + colIdx * (colW + colGap);
      const cxRight = colIdx === 0 && isTwoCol ? cx0 + colW : BROADSHEET_RIGHT;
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

      const hasNextInCol = rowInCol < gridRows - 1 && idx + 1 < visibleRows.length && (!isTwoCol || Math.floor((idx + 1) / gridRows) === colIdx);
      if (hasNextInCol) {
        drawRule(c, cx0, rowTop + rowH, cxRight, rowTop + rowH, BROADSHEET_COLORS.rowRule, 1);
      }
    });
  }

  if (totalOverflow > 0) {
    const overF = edFont(BROADSHEET_SANS, 13, 600, true);
    const overY = listStartY + gridRows * rowH + 4;
    edDrawLine(c, `+${totalOverflow} more`, boardX, overY, overF, 'left', BROADSHEET_COLORS.brick);
  }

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
      { name: 'body', top: bodyTopY, bottom: bodyBottomY, height: bodyBottomY - bodyTopY },
      { name: 'footer', top: footer.top, bottom: footer.bottom, height: footer.bottom - footer.top },
    ],
    {},
    { imageRect: plateRect, frameRect: plateRect },
    {
      mastheadWidth: masthead.mastheadWidth,
      mastheadFontSize: masthead.mastheadFontSize,
      headerBottomY: masthead.headerBottomY,
      heroBottomY: boxScoreTopY,
    }
  );
}
