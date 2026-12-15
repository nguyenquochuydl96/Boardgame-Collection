import { getMediaImage } from './mediaStorage';
import { buildProxiedImageUrl, getShareCardHonourees, type SessionShareCardData } from './shareCard';
import { W, H, M, INNER, INK, GREEN, RED, TEAM_RESULT, teamVerdict, plateCaption, pressMasthead, FACE, TEXT, LABEL, type Ink, type, set, line, rule, pair, width, fit, wrap, lines, safeLeading, newsprint, readyFonts, dramaWireBlock } from './shareCardPrint';

import { scoreRows } from './shareCardLedger';
import type { Cameo } from './shareCardOrnaments';
import { musicDesk, correspondent, editorial, fitBlock, ledger, companyRoll } from './shareCardFolio';
import { readyEditorialFonts } from './shareCardEditorial';
import { drawMagazine } from './shareCardMagazine';
import { drawPoster } from './shareCardPoster';
import { drawBlueprint } from './shareCardBlueprint';

export interface RenderShareCardOptions { useTablePhoto?: boolean }
type Card = SessionShareCardData;
const center = W/2;
const small = type(21,600,LABEL);

/** Load a canvas-safe image, resolving indexed media and proxying remote covers. */
export async function loadCanvasImageSafe(
  url?: string | null,
  timeoutMs = 4000,
  options: { directOnly?: boolean } = {}
): Promise<HTMLImageElement | null> {
  if (!url?.trim()) return null;
  const source = url.trim();

  if (source.startsWith('idb://')) {
    try {
      const dataUrl = await getMediaImage(source);
      return dataUrl ? loadImage(dataUrl, timeoutMs, options.directOnly) : null;
    } catch {
      return null;
    }
  }
  if (source.startsWith('data:') || source.startsWith('blob:') || source.startsWith('/') || source.startsWith('./')) {
    return loadImage(source, timeoutMs, true);
  }
  if (source.startsWith('http://') || source.startsWith('https://')) {
    // Never disclose private or signed portrait URLs to the public cover proxy.
    if (options.directOnly) return loadImage(source, timeoutMs, true);
    return (
      (await loadImage(buildProxiedImageUrl(source, 900), timeoutMs, true)) ||
      loadImage(source, 3000, true)
    );
  }
  return null;
}

function loadImage(src: string, timeoutMs: number, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    let complete = false;
    const finish = (result: HTMLImageElement | null) => {
      if (complete) return;
      complete = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    if (crossOrigin && !src.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
    image.onerror = () => finish(null);
    image.src = src;
  });
}


function broadsheetHeadline(c: Ink, d: Card, top: number) {
  const headline=d.customHeadline || d.headline;
  let ht=type(56,700,FACE), he=wrap(c,headline,INNER-12,ht,true);
  while (he.length>2 && ht.size>(d.customHeadline ? 30 : 46)){ht={...ht,size:ht.size-2};he=wrap(c,headline,INNER-12,ht,true);}
  const leading = safeLeading(c,he,ht,ht.size*1.19);
  let y=top; lines(c,he,center,y,ht,leading,'center');y+=he.length*leading+8;
  const st=type(31,600,TEXT,true), sl=wrap(c,d.subhead,INNER-20,st,true);
  const subLeading = safeLeading(c,sl,st,39);
  lines(c,sl,center,y,st,subLeading,'center');
  let fold = y + sl.length * subLeading + 8;
  const drama = dramaWireBlock(c, d.historicalDrama, INNER - 12);
  if (drama.h > 0) {
    drama.draw(M + 6, fold);
    fold += drama.h + 8;
  }
  rule(c, M, fold, W - M, fold);
  return fold + 16;
}
function plate(c: Ink,img: HTMLImageElement,x: number,y: number,w: number,h: number, photo:boolean) {
  // The frame fits the actual print, not an empty image slot. Photos may be cropped; covers never are.
  const caption = plateCaption(photo ? 'photo' : 'cover');
  const frameH=h-(caption ? 41 : 0); const maxW=w-14, maxH=frameH-14;
  if (maxH <= 0) return;
  let dw=maxW, dh=maxH;
  if(!photo){const scale=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight);dw=img.naturalWidth*scale;dh=img.naturalHeight*scale;}
  const xx=x+(w-dw)/2, yy=y+(frameH-dh)/2;
  c.strokeStyle=INK;c.lineWidth=1; c.strokeRect(xx-6,yy-6,dw+12,dh+12);c.lineWidth=1.6;c.strokeRect(xx-2,yy-2,dw+4,dh+4);
  if(photo){
    const scale=Math.max(dw/img.naturalWidth,dh/img.naturalHeight), sw=dw/scale,sh=dh/scale;
    c.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,xx,yy,dw,dh);
  } else c.drawImage(img,xx,yy,dw,dh);
  if (caption) line(c,caption,x+w/2,yy+dh+11,fit(c,caption,w-4,type(26,400,TEXT,true),16),'center');
}
function column(c: Ink, d: Card, x: number, y: number, w: number, h: number) {
  const desks = fitBlock(c, 40, h, s => editorial(c, d, w, s));
  desks.draw(x, y + Math.max(0, h - desks.h) / 2);
}
function story(c:Ink,d:Card,img:HTMLImageElement|null,photo:boolean,y:number,h:number) {
  if (!img) {
    // A text-only issue has two editorial columns, not an empty illustration mount.
    const gutter = 38, cw = (INNER - gutter) / 2;
    const article = fitBlock(c, 44, h, s => correspondent(c, d, cw, s));
    const music = fitBlock(c, 44, h, s => musicDesk(c, d, cw, s));
    article.draw(M, y + (h - article.h) / 2); music.draw(center + gutter / 2, y + (h - music.h) / 2);
    rule(c, center, y, center, y + h); return;
  }
  const lead=Math.min(480,Math.max(352,h-26));
  const gutter=37, other=INNER-lead-gutter;
  plate(c,img,M,y,lead,h,photo);rule(c,M+lead+gutter/2,y,M+lead+gutter/2,y+h-4);
  column(c,d,M+lead+gutter,y,other,h);
}
function coopPage(c:Ink,d:Card,img:HTMLImageElement|null,photo:boolean,y:number,bottom:number){
  const won=d.coopOutcome==='won', accent=won?GREEN:RED;
  pair(c,M,y,INNER);y+=12;
  line(c,TEAM_RESULT,M,y,small);
  // Playfair's stacked ắ reaches above the em; fit the ink below the team label.
  const verdict = teamVerdict(won), top = y + small.size + 9, height = y + 106 - top;
  for (let size = 65; size > 0; size--) {
    const t = type(size, 700, FACE); set(c, t);
    const { actualBoundingBoxAscent: a, actualBoundingBoxDescent: b } = c.measureText(verdict);
    if (a + b > height) continue;
    line(c, verdict, M, top + (height - a - b) / 2 + a - size * .94, t, 'left', accent);
    break;
  }
  if (d.teamScoreFormatted !== undefined) {
    const unit = type(33, 500, TEXT, true), right = W - M;
    const numberRight = right - width(c, 'pts', unit) - 12;
    const figures = fit(c, d.teamScoreFormatted, numberRight - center, type(87, 700), 16);
    const baseline = y + 88;
    line(c, d.teamScoreFormatted, numberRight, baseline - figures.size * .94, figures, 'right', accent);
    line(c, 'pts', right, baseline - unit.size * .94, unit, 'right');
  }
  y+=110;pair(c,M,y,INNER);y+=18;
  const roll = fitBlock(c, 36, (bottom - y) * .45, s => companyRoll(c, d, INNER, s, true));
  const rollY = bottom - roll.h;
  story(c, d, img, photo, y, rollY - y - 24); pair(c, M, rollY - 13, INNER); roll.draw(M, rollY);
}
function competitivePage(c: Ink, d: Card, img: HTMLImageElement|null, photo: boolean, y: number, bottom: number, cameos: readonly Cameo[]) {
  const count = scoreRows(d).length, h = bottom - y;
  if (count >= 5) {
    const resultsAt = (s: number) => ledger(c, d, INNER, s, true, cameos, 'compact');
    const results = fitBlock(c, 38, h * .54, resultsAt), ty = bottom - results.h;
    story(c, d, img, photo, y, ty - y - 25);
    pair(c, M, ty - 12, INNER); results.draw(M, ty); return;
  }
  if (!img) {
    const gutter = 38, cw = (INNER - gutter) / 2;
    const results = fitBlock(c, 47, h, s => ledger(c, d, cw, s, false, cameos, 'stacked'));
    results.draw(M, y + (h - results.h) / 2);
    rule(c, center, y, center, bottom); column(c, d, center + gutter / 2, y, cw, h);
    return;
  }
  // Reserve the actual depths of the two desks first. A terse dispatch gives
  // the plate more height, rather than leaving a hole before the music credit.
  const lw = 438, gutter = 32, pw = INNER - lw - gutter, px = M + lw + gutter;
  const resultsAt = (s: number) => ledger(c, d, lw, s, false, cameos, 'stacked');
  const musicAt = (s: number) => musicDesk(c, d, INNER, s, true);
  const song = fitBlock(c, 43, h * .23, musicAt);
  const beforeSong = h - song.h - 22;
  // For one or two at table a short ledger and the dispatch can run in one
  // column next to a tall plate, avoiding a blank half-page underneath a name.
  const inColumn = count <= 2 && resultsAt(35).h + correspondent(c, d, lw, 34).h + 26 <= beforeSong;
  if (inColumn) {
    const results = fitBlock(c, 44, beforeSong - correspondent(c, d, lw, 34).h - 26, resultsAt);
    const article = fitBlock(c, 40, beforeSong - results.h - 26, s => correspondent(c, d, lw, s));
    const space = Math.max(0, beforeSong - results.h - article.h - 26);
    results.draw(M, y + space / 3); article.draw(M, y + results.h + 26 + 2 * space / 3);
    plate(c, img, px, y, pw, beforeSong, photo);
    rule(c, px - gutter / 2, y, px - gutter / 2, y + beforeSong - 3);
  } else {
    const articleAt = (s: number) => correspondent(c, d, INNER, s);
    const article = fitBlock(c, 39, h * .30, articleAt);
    const upper = beforeSong - article.h - 26;
    const results = fitBlock(c, 45, upper, resultsAt);
    results.draw(M, y + Math.max(0, (upper - results.h) / 2));
    plate(c, img, px, y, pw, upper, photo);
    rule(c, px - gutter / 2, y, px - gutter / 2, y + upper - 3);
    pair(c, M, y + upper + 7, INNER); article.draw(M, y + upper + 26);
  }
  const musicY = bottom - song.h;
  rule(c, M, musicY - 12, W - M, musicY - 12); song.draw(M, musicY);
}

export function drawBroadsheet(c: Ink, d: Card, image: HTMLImageElement | null, photo: boolean, bottom: number, cameos: readonly Cameo[]) {
  const y = broadsheetHeadline(c, d, pressMasthead(c, 'broadsheet', d) + 16);
  if (d.mode === 'coop') coopPage(c, d, image, photo, y, bottom);
  else competitivePage(c, d, image, photo, y, bottom, cameos);
}

export async function renderSessionShareCard(d: Card, options: RenderShareCardOptions = {}): Promise<Blob> {
  if(d.resultStatus!=='resolved') throw new Error('This session has no completed result to share.');
  const cover=d.coverUrl?.trim(), table=d.tablePhotoUrl?.trim();
  let photo=Boolean(table && (options.useTablePhoto || !cover));
  const source=photo?table:cover, alt=photo?cover:table;
  const loadPlate = async () => {
    const first = await loadCanvasImageSafe(source);
    if (first || !alt || alt === source) return first;
    photo = !photo; return loadCanvasImageSafe(alt);
  };
  const portraits = new Map<string, Promise<HTMLImageElement | null>>();
  const loadCameos = () => Promise.all(getShareCardHonourees(d).map(async (p): Promise<Cameo> => {
    const url = p.avatarUrl?.trim();
    if (url && !portraits.has(url)) portraits.set(url, loadCanvasImageSafe(url, 3000, { directOnly: true }).catch(() => null));
    return { playerId: p.playerId, monogram: p.monogram, avatarEmoji: url ? undefined : p.avatarEmoji,
      image: (url && await portraits.get(url)) || null };
  }));
  const isNewspaper = !d.format || d.format === 'broadsheet';
  const loadRunnerAvatars = async (): Promise<Map<string, HTMLImageElement | null>> => {
    const map = new Map<string, HTMLImageElement | null>();
    if (isNewspaper) return map;
    const allPlayers = [...(d.leaderboard ?? []), ...(d.otherPlayers ?? []), ...(d.teamPlayers ?? [])];
    await Promise.all(
      allPlayers.map(async (p) => {
        const url = p.avatarUrl?.trim();
        if (!url) {
          map.set(p.playerId, null);
          return;
        }
        if (!portraits.has(url)) {
          portraits.set(url, loadCanvasImageSafe(url, 2500, { directOnly: true }).catch(() => null));
        }
        map.set(p.playerId, (await portraits.get(url)) ?? null);
      })
    );
    return map;
  };
  const [, image, cameos, runnerAvatars] = await Promise.all([
    isNewspaper ? readyFonts() : readyEditorialFonts(),
    loadPlate(),
    loadCameos(),
    loadRunnerAvatars(),
  ]);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});if(!c)throw new Error('Canvas 2D unavailable');
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  if (isNewspaper) {
    newsprint(c);
    const bottom=H-82;
    drawBroadsheet(c,d,image,photo,bottom,cameos);
    pair(c,M,bottom+13,INNER);line(c,d.footer,center,bottom+25,fit(c,d.footer,INNER,type(29,600,TEXT,true),19),'center');
  } else if (d.format === 'cover_extra') {
    drawMagazine(c, d, image, photo, cameos, runnerAvatars);
  } else if (d.format === 'gazette') {
    drawPoster(c, d, image, photo, cameos, runnerAvatars);
  } else {
    drawBlueprint(c, d, image, photo, cameos, runnerAvatars);
  }
  return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('PNG export failed')),'image/png'));
}