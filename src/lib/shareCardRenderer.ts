import { getMediaImage } from './mediaStorage';
import { buildProxiedImageUrl, type SessionShareCardData } from './shareCard';
import { W, H, M, INNER, INK, GREEN, RED, dateline, FACE, TEXT, LABEL, type Ink, type, line, rule, pair, width, fit, wrap, lines, safeLeading, newsprint, readyFonts, diamond, die } from './shareCardPrint';

import { scoreRows, type Row, honoursSeal, ledgerFigures, leaders, wrapLedgerName } from './shareCardLedger';
import { drawFolio, musicDesk, correspondent, fitBlock, type Block, ledger } from './shareCardFolio';

export interface RenderShareCardOptions { useTablePhoto?: boolean }
type Card = SessionShareCardData;
const center = W/2;
const small = type(21,600,LABEL);

/** Load a canvas-safe image, resolving indexed media and proxying remote covers. */
export async function loadCanvasImageSafe(
  url?: string | null,
  timeoutMs = 4000
): Promise<HTMLImageElement | null> {
  if (!url?.trim()) return null;
  const source = url.trim();

  if (source.startsWith('idb://')) {
    try {
      const dataUrl = await getMediaImage(source);
      return dataUrl ? loadImage(dataUrl, timeoutMs) : null;
    } catch {
      return null;
    }
  }
  if (source.startsWith('data:') || source.startsWith('blob:') || source.startsWith('/') || source.startsWith('./')) {
    return loadImage(source, timeoutMs, true);
  }
  if (source.startsWith('http://') || source.startsWith('https://')) {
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
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = src;
  });
}


const scoreFace = type(98,600);
function masthead(c: Ink,d: Card) {
  const f=type(66,900,FACE), left='The Table', right='Chronicle';
  const a=width(c,left,f), b=width(c,right,f), crest=(W+a-b)/2;
  const x=crest-47-a, end=crest+47+b;
  rule(c,M,26,W-M,26,3);rule(c,M,32,W-M,32);
  line(c,left,crest-46,34,f,'right');line(c,right,crest+46,34,f);
  die(c,crest,71,23);
  for(const [start,stop] of [[M,x-14],[end+14,W-M]]) if(stop-start>12){rule(c,start,70,stop,70);diamond(c,(start+stop)/2,70,3.5);}
  pair(c,M,113,INNER);dateline(c,d,122);rule(c,M,157,W-M,157);
  const headline=d.customHeadline || d.headline;
  let ht=type(56,700,FACE), he=wrap(c,headline,INNER-12,ht,true);
  while (he.length>2 && ht.size>(d.customHeadline ? 30 : 46)){ht={...ht,size:ht.size-2};he=wrap(c,headline,INNER-12,ht,true);}
  const leading = d.customHeadline ? safeLeading(c,he,ht,ht.size*1.19) : ht.size*1.19;
  let y=171; lines(c,he,center,y,ht,leading,'center');y+=he.length*leading+8;
  const st=type(31,400,TEXT,true), sl=wrap(c,d.subhead,INNER-20,st,true);
  lines(c,sl,center,y,st,39,'center');return y+sl.length*39+20;
}
function deskTitle(c: Ink,title: string,x: number,y: number,w: number) {
  const t=type(21,700,LABEL), text=title.toUpperCase();line(c,text,x,y,t);
  const end=x+width(c,text,t)+12;
  if(end<x+w-10){rule(c,end,y+12,x+w,y+12);diamond(c,x+w-3,y+12,3);}
}
function plate(c: Ink,img: HTMLImageElement|null,x: number,y: number,w: number,h: number, photo:boolean) {
  // The frame fits the actual print, not an empty image slot. Photos may be cropped; covers never are.
  const frameH=h-35; const maxW=w-14, maxH=frameH-14;
  let dw=maxW, dh=maxH;
  if(img && !photo){const scale=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight);dw=img.naturalWidth*scale;dh=img.naturalHeight*scale;}
  const xx=x+(w-dw)/2, yy=y+(frameH-dh)/2;
  c.strokeStyle=INK;c.lineWidth=1; c.strokeRect(xx-6,yy-6,dw+12,dh+12);c.lineWidth=1.6;c.strokeRect(xx-2,yy-2,dw+4,dh+4);
  if(img){
    const scale=Math.max(dw/img.naturalWidth,dh/img.naturalHeight), sw=dw/scale,sh=dh/scale;
    c.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,xx,yy,dw,dh);
  } else {
    // An original line engraving: a pair of dice on a hatched cloth.
    c.save();c.beginPath();c.rect(xx,yy,dw,dh);c.clip(); const cx=xx+dw*.51, cy=yy+dh*.50, r=Math.min(dw,dh)*.205;
    for(let i=-12;i<=13;i++) {const dy=i*r*.095,span=r*2.05*Math.sqrt(Math.max(0,1-(i/14)**2));rule(c,cx-span,cy+r*.64+dy,cx+span,cy+r*.68+dy,.9);}
    die(c,cx+r*.57,cy-r*.36,r*.92);die(c,cx-r*.62,cy+r*.08,r);c.restore();
  }
  line(c,img ? photo ? 'Plate I.  A view from the table.' : 'Plate I.  The publisher’s cover.' : 'Plate I.  A study in chance.',x+w/2,yy+dh+11,type(26,400,TEXT,true),'center');
}
function championCitation(c: Ink, d: Card, winners: Row[], field: Row[], y: number, w: number) {
  const cx = M + w / 2, joint = winners.length > 1;
  const title = joint ? 'JOINT HONOURS' : 'FIRST HONOURS', kicker = type(23, 600, TEXT);
  pair(c, M, y, w);
  const titleLeft = cx - (width(c, title, kicker) + 40) / 2;
  honoursSeal(c, titleLeft + 14, y + 36);
  line(c, title, titleLeft + 40, y + 23, kicker, 'left', RED);
  y += 64;

  const nameFace = type(38, 700), results = d.mode === 'points';
  const uniform = winners.every(p => p.value === winners[0]?.value);
  const shortList = winners.length > 2; // keep many-way ties on the page
  const names = shortList
    ? wrap(c, winners.map(p => !uniform && results ? `${p.name} (${p.value})` : p.name).join('  ·  '), w - 14, nameFace, true)
    : winners.flatMap(p => wrap(c, !uniform && results ? `${p.name} (${p.value})` : p.name, w - 14, nameFace, true));
  lines(c, names, cx, y, nameFace, 45, 'center');
  y += names.length * 45 + 5;
  if (results && uniform && winners[0]) {
    const val = winners[0].value, unit = Math.abs(d.leaderboard?.[0]?.score ?? 0) === 1 ? 'pt' : 'pts';
    const score = `${val} ${unit}${joint ? ' each' : ''}`;
    // Only print a margin when the *recorded winner* actually led in the recorded direction.
    const gap = field[0]?.gap || '';
    const clear = d.lowestScoreWins ? gap.startsWith('+') : gap.startsWith('-');
    const note = !joint && clear ? ` · ${gap.slice(1)} ${d.lowestScoreWins ? 'below the next' : 'clear of the field'}` : '';
    const scoreType = type(46, 600), noteType = type(28, 400, TEXT, true);
    const sw = width(c, score, scoreType), nw = width(c, note, noteType);
    if (sw + nw <= w - 8) {
      const x = cx - (sw + nw) / 2;
      line(c, score, x, y, scoreType); line(c, note, x + sw, y + (scoreType.size - noteType.size) * .94, noteType);
      y += 53;
    } else {
      line(c, score, cx, y, scoreType, 'center'); y += 53;
      if (note) { line(c, note.slice(3), cx, y, noteType, 'center'); y += 36; }
    }
  }
  return y + 12;
}

function fieldColumn(c: Ink, rows: Row[], x: number, y: number, w: number, twoColumns: boolean, points: boolean) {
  const face = type(33), note = type(28), leading = face.size + 8;
  const score = ledgerFigures(c, face), delta = ledgerFigures(c, note);
  const gapText = (p: Row) => p.gap && p.gap !== '—' ? `(${p.gap.replace('-', '−')})` : '';
  const reserve = Math.max(0, ...rows.map(p => delta.measure(gapText(p))));
  const scoreRight = x + w - (reserve ? reserve + 14 : 0);
  const nameX = x + (points ? width(c, '8.', face) + 12 : 0);
  for (const p of rows) {
    const scoreLeft = scoreRight - score.measure(p.value);
    const names = points ? wrapLedgerName(p.name, scoreLeft - nameX, s => width(c, s, face))
      : wrap(c, p.name, x + w - nameX, face);
    if (points) line(c, `${p.pos}.`, nameX - 10, y, face, 'right');
    lines(c, names, nameX, y, face, leading);
    const lastY = y + (names.length - 1) * leading;
    if (points) {
      leaders(c, nameX + width(c, names.at(-1) || '', face), scoreLeft, lastY + face.size * .94 - 3);
      score.draw(p.value, scoreRight, lastY);
      delta.draw(gapText(p), x + w, lastY + (face.size - note.size) * .94);
    }
    y += names.length * leading + (twoColumns ? 24 : 12);
  }
  return y;
}

function standings(c: Ink, d: Card, y: number, broad: boolean, w = INNER) {
  const rows = scoreRows(d), first = rows.filter(p => p.winner), field = rows.filter(p => !p.winner);
  y = championCitation(c, d, first, field, y, w);
  if (field.length) {
    pair(c, M, y, w); y += 15;
    line(c, 'THE FIELD', M, y, type(23, 700, TEXT)); y += 40;
    if (broad && field.length > 1) {
      const gutter = 42, cw = (w - gutter) / 2, split = Math.ceil(field.length / 2);
      const a = fieldColumn(c, field.slice(0, split), M, y, cw, true, d.mode === 'points');
      const b = fieldColumn(c, field.slice(split), M + cw + gutter, y, cw, true, d.mode === 'points');
      rule(c, M + w / 2, y, M + w / 2, Math.max(a, b) - 10);
      y = Math.max(a, b);
    } else {
      y = fieldColumn(c, field, M, y, w, false, d.mode === 'points');
    }
  }
  const overflow = d.overflowPlayerCount || d.overflowOtherCount;
  if (overflow) { line(c, `And ${overflow} further at table.`, M, y + 3, small); y += 33; }
  return y;
}

// Set both desks from their actual wrapped depths. A quotation is a paragraph of
// its own, never a suffix on the dispatch or a substitute for the song credit.
function column(c:Ink,d:Card,x:number,y:number,w:number,h:number) {
  let article: Block = correspondent(c,d,w,38), music: Block = musicDesk(c,d,w,36);
  for (let size=38; article.h+music.h+18>h && size>17;) {
    size--; article=correspondent(c,d,w,size); music=musicDesk(c,d,w,Math.min(36,size));
  }
  const room=Math.max(0,h-article.h-music.h), inset=Math.min(19,room/5);
  article.draw(x,y+inset); music.draw(x,y+inset+article.h+Math.min(48,room-inset));
}
function story(c:Ink,d:Card,img:HTMLImageElement|null,photo:boolean,y:number,h:number) {
  const lead=Math.min(480,Math.max(352,h-26));
  const gutter=37, other=INNER-lead-gutter;
  plate(c,img,M,y,lead,h,photo);rule(c,M+lead+gutter/2,y,M+lead+gutter/2,y+h-4);
  column(c,d,M+lead+gutter,y,other,h);
}
function coopRoll(c:Ink,d:Card,y:number){
  const players=d.teamPlayers||[], cols=players.length===1?1:2, cw=INNER/cols, nt=type(34,600,TEXT);
  pair(c,M,y,INNER);y+=14;deskTitle(c,'Company roll',M,y,INNER);y+=39;
  for(let i=0;i<players.length;i+=cols){const row=players.slice(i,i+cols).map(p=>wrap(c,p.playerName,cw-38,nt));
    for(let j=0;j<row.length;j++){const x=M+j*cw;diamond(c,x+7,y+19,3);lines(c,row[j],x+24,y,nt,42);}
    y+=Math.max(...row.map(a=>a.length))*42+10;
  }
  if(d.overflowTeamCount){line(c,`And ${d.overflowTeamCount} further members.`,M,y,small);y+=30;}
  return y;
}
function coopPage(c:Ink,d:Card,img:HTMLImageElement|null,photo:boolean,y:number,bottom:number){
  const won=d.coopOutcome==='won', accent=won?GREEN:RED;
  pair(c,M,y,INNER);y+=12;
  line(c,'THE COMPANY’S VERDICT',M,y,small);const verdict=won?'Victory':'Defeat';
  line(c,verdict,M,y+24,type(65,700,FACE),'left',accent);
  if(d.teamScoreFormatted!==undefined){const score=d.teamScoreFormatted, st=fit(c,score,285,scoreFace,84);
    line(c,'TEAM SCORE',W-M-width(c,score,st)-16,y+50,small,'right');line(c,score,W-M,y-4,st,'right',accent);}
  y+=110;pair(c,M,y,INNER);y+=18;
  // Place the roll at the foot of the illustration. Measure its real wrapped depth off-canvas.
  const rollH=measureDepth(c,()=>coopRoll(c,d,0)); const rollY=bottom-rollH;
  story(c,d,img,photo,y,rollY-y-14);coopRoll(c,d,rollY);
}
function measureDepth(c:Ink,paint:()=>number){c.save();c.translate(-W*3,0);try{return paint();}finally{c.restore();}}
function competitivePage(c:Ink,d:Card,img:HTMLImageElement|null,photo:boolean,y:number,bottom:number) {
  const count=scoreRows(d).length, compact=count>=5;
  if(compact){
    // Keep the approved plate and dispatch at their existing scale. Allow the ledger
    // to grow for unusually long names rather than squeezing either column's type.
    const reserved = 470, depth = measureDepth(c,()=>standings(c,d,0,true));
    // Eight long joint names can consume a whole citation. In that case set the
    // same honours/field in measured type rather than printing into the dispatch.
    const room = Math.max(reserved, (bottom-y)*.54);
    if (depth>room) {
      const roll=fitBlock(34,room,s=>ledger(c,d,INNER,s,true)), ty=bottom-roll.h;
      story(c,d,img,photo,y,ty-y-18); pair(c,M,ty-7,INNER);roll.draw(M,ty);return;
    }
    const ty=bottom-Math.max(reserved,depth);
    story(c,d,img,photo,y,ty-y-15);standings(c,d,ty,true);return;}
  // On a small table, set the plate beside the ledger rather than stretching two names across a page.
  const tableW=555,gutter=38,plateW=INNER-tableW-gutter;
  const ledgerH=measureDepth(c,()=>standings(c,d,0,false,tableW));
  const topH=Math.max(ledgerH,Math.min(plateW+47,(bottom-y)*.57));
  standings(c,d,y,false,tableW);plate(c,img,M+tableW+gutter,y,plateW,topH,photo);
  rule(c,M+tableW+gutter/2,y,M+tableW+gutter/2,y+topH-4);y+=topH+12;
  pair(c,M,y,INNER);y+=16;
  // This desk runs across the folio: no short song left marooned in a tall sidebar.
  const songW=INNER*.74, music=fitBlock(37,Math.max(115,(bottom-y)*.43),s=>musicDesk(c,d,songW,s));
  const musicY=bottom-music.h;
  deskTitle(c,'From our correspondent',M,y,INNER);y+=36;
  let body=type(42),bt=wrap(c,d.dispatch,INNER,body);const h=musicY-y-18;
  while(bt.length*body.size*1.33>h && body.size>24){body={...body,size:body.size-1};bt=wrap(c,d.dispatch,INNER,body);}
  const bodyInset=Math.max(0,Math.min(18,(h-bt.length*body.size*1.33)/2));
  lines(c,bt,M,y+bodyInset,body,body.size*1.33);
  rule(c,M,musicY-11,W-M,musicY-11); music.draw(M,musicY);
  staff(c,M+songW+24,musicY+Math.max(28,music.h/2-13),INNER-songW-24,54);
}
// Engraved ornament for the music desk (decorative notes, not a transcription of the song).
function staff(c:Ink,x:number,y:number,w:number,h:number){
  const gap=Math.max(5,Math.min(9,h/6));for(let i=0;i<5;i++)rule(c,x,y+i*gap,x+w,y+i*gap,.9);
  c.fillStyle=INK;
  for(const [i,p] of [2,3,1,0,2,4,3,2].entries()){const xx=x+(i+.6)*w/8, yy=y+(p*.5+1.4)*gap;
    c.beginPath();c.ellipse(xx,yy,gap*.75,gap*.48,-.33,0,Math.PI*2);c.fill();rule(c,xx+gap*.64,yy,xx+gap*.64,yy-gap*2.5,1.7);}
}
export async function renderSessionShareCard(d: Card, options: RenderShareCardOptions = {}): Promise<Blob> {
  if(d.resultStatus!=='resolved') throw new Error('This session has no completed result to share.');
  const cover=d.coverUrl?.trim(), table=d.tablePhotoUrl?.trim();
  let photo=Boolean(table && (options.useTablePhoto || !cover));
  const source=photo?table:cover, alt=photo?cover:table;
  const [,loaded]=await Promise.all([readyFonts(),loadCanvasImageSafe(source)]);
  let image=loaded;
  if(!image && alt && alt!==source){image=await loadCanvasImageSafe(alt);photo=!photo;}
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});if(!c)throw new Error('Canvas 2D unavailable');
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';newsprint(c);
  const bottom=H-82;
  if(d.format==='gazette' || d.format==='almanac' || d.format==='cover_extra') drawFolio(c,d,image,photo,bottom);
  else {
    const y=masthead(c,d);
    if(d.mode==='coop') coopPage(c,d,image,photo,y,bottom);else competitivePage(c,d,image,photo,y,bottom);
  }
  pair(c,M,bottom+13,INNER);line(c,d.footer,center,bottom+25,fit(c,d.footer,INNER,type(29,400,TEXT,true),19),'center');
  return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('PNG export failed')),'image/png'));
}