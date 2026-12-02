import type { SessionShareCardData as Card } from './shareCard';
import { W, M, INNER, FACE, TEXT, LABEL, INK, RED, GREEN, type Ink, type Type, type, line, lines, width, fit, wrap, safeLeading, rule, pair, dateline, diamond, die } from './shareCardPrint';
import { scoreRows, type Row, honoursSeal, ledgerFigures, leaders, wrapLedgerName } from './shareCardLedger';

// A block is measured using the same line breaks and font as its final impression.
// In particular, measuring a long roll never writes a second set of names to the canvas.
export interface Block { h: number; draw: (x: number, y: number) => void }
const blank: Block = { h: 0, draw() {} };
function stack(gap: number, ...items: Block[]): Block {
  const blocks = items.filter(b => b.h > 0);
  return { h: blocks.reduce((a, b, i) => a + b.h + (i ? gap : 0), 0), draw(x, y) {
    for (const b of blocks) { b.draw(x, y); y += b.h + gap; }
  } };
}
function paragraph(c: Ink, s: string, w: number, font: Type, align: 'left'|'center' = 'left', leading = 1.22, color = INK): Block {
  const rows = wrap(c, s, w - 4, font, align === 'center'), step = safeLeading(c, rows, font, Math.ceil(font.size * leading));
  return { h: rows.length * step, draw(x, y) {
    lines(c, rows, x + (align === 'center' ? w / 2 : 0), y, font, step, align, color);
  } };
}
export function fitBlock(max: number, height: number, make: (size: number) => Block): Block {
  let block = make(max);
  // The small sizes are a safety net for imported copy/rosters, not a fixed card scale.
  for (let size = max - 1; block.h > height && size >= 14; size--) block = make(size);
  return block;
}
function section(c: Ink, title: string, w: number, size = 21): Block {
  const t = fit(c, title, w, type(size, 700, LABEL), 16);
  return { h: t.size + 7, draw(x, y) {
    line(c, title, x, y, t);
    const start = x + width(c, title, t) + 13, end = x + w, mid = y + t.size * .56;
    if (start < end - 10) { rule(c, start, mid, end, mid); diamond(c, end - 3, mid, 3); }
  } };
}
const quoted = (s: string) => `“${s.trim().replace(/^[“"](.*)[”"]$/us, '$1')}”`;
export function musicDesk(c: Ink, d: Card, w: number, size: number): Block {
  const quote = d.musicQuote?.trim();
  const credit = [d.musicArtist?.trim(), d.musicTitle?.trim() && quoted(d.musicTitle)].filter(Boolean).join(' — ');
  if (!credit) return blank;
  const words = quote ? paragraph(c, quoted(quote), w, type(size, 400, TEXT, true)) : blank;
  return stack(7, section(c, 'MUSICAL ACCOMPANIMENT', w), words,
    paragraph(c, credit, w, type(quote ? Math.max(21, size - 4) : size, 600)));
}
export function correspondent(c: Ink, d: Card, w: number, size: number): Block {
  return stack(8, section(c, 'FROM OUR CORRESPONDENT', w), paragraph(c, d.dispatch, w, type(size), 'left', 1.31));
}
function field(c: Ink, rows: Row[], w: number, size: number, points: boolean): Block {
  const font = type(size), note = type(Math.round(size * .83)), leading = Math.ceil(size * 1.25);
  const score = ledgerFigures(c, font), delta = ledgerFigures(c, note);
  const gap = (p: Row) => p.gap && p.gap !== '—' ? `(${p.gap.replace('-', '−')})` : '';
  const noteW = Math.max(0, ...rows.map(p => delta.measure(gap(p))));
  const right = w - (noteW ? noteW + 12 : 0);
  const indent = points ? Math.max(...rows.map(p => width(c, `${p.pos}.`, font))) + 10 : 20;
  const items = rows.map(p => {
    const left = points ? right - score.measure(p.value) : w;
    const names = points ? wrapLedgerName(p.name, left - indent, s => width(c, s, font))
      : wrap(c, p.name, w - indent - 2, font);
    return { h: names.length * leading, draw(x: number, y: number) {
      if (points) line(c, `${p.pos}.`, x + indent - 10, y, font, 'right');
      else diamond(c, x + 6, y + size * .60, 3);
      lines(c, names, x + indent, y, font, leading);
      if (!points) return;
      const last = y + (names.length - 1) * leading;
      leaders(c, x + indent + width(c, names.at(-1) || '', font), x + left, last + size * .94 - 3);
      score.draw(p.value, x + right, last); delta.draw(gap(p), x + w, last + (size - note.size) * .94);
    } };
  });
  return stack(Math.ceil(size * .24), ...items);
}
function roll(c: Ink, rows: Row[], w: number, size: number, points: boolean, broad: boolean): Block {
  if (!rows.length) return blank;
  if (!broad || rows.length < 2) return field(c, rows, w, size, points);
  const gutter = 38, cw = (w - gutter) / 2, half = Math.ceil(rows.length / 2);
  const a = field(c, rows.slice(0, half), cw, size, points), b = field(c, rows.slice(half), cw, size, points);
  return { h: Math.max(a.h, b.h), draw(x, y) { a.draw(x, y); b.draw(x + cw + gutter, y); } };
}
export function ledger(c: Ink, d: Card, w: number, size: number, broad = false): Block {
  const gap = Math.max(8, Math.round(size * .32));
  const sectionSize = Math.min(23, Math.max(18, size - 4));
  const overflow = d.overflowPlayerCount || d.overflowOtherCount || d.overflowTeamCount;
  const further = overflow ? paragraph(c, `And ${overflow} further at table.`, w, type(size * .8, 400, TEXT, true)) : blank;
  if (d.mode === 'coop') {
    const players = (d.teamPlayers || []).map(p => ({ name: p.playerName, pos: '', gap: '', value: '', winner: false }));
    const victory = d.coopOutcome === 'won';
    return stack(gap, section(c, 'THE COMPANY’S VERDICT', w, sectionSize),
      paragraph(c, victory ? 'Victory' : 'Defeat', w, type(size * 1.72, 700, FACE), 'left', 1.19, victory ? GREEN : RED),
      d.teamScoreFormatted !== undefined ? paragraph(c, `Team score: ${d.teamScoreFormatted}`, w, type(size, 600)) : blank,
      section(c, 'COMPANY ROLL', w, sectionSize), roll(c, players, w, size, false, broad && players.length >= 4), further);
  }
  const rows = scoreRows(d), winners = rows.filter(p => p.winner), others = rows.filter(p => !p.winner);
  const points = d.mode === 'points', same = winners.every(p => p.value === winners[0]?.value);
  const nameFont = type(Math.round(size * (winners.length > 2 ? 1.04 : 1.23)), 700);
  const name = (p: Row) => p.name + (points && !same ? ` (${p.value})` : '');
  // Give tied winners separate entries. An eight-way tie may use two equal columns
  // on a broad page; a narrow page wraps names, never the list of people as prose.
  const namesAt = (group: Row[], cw: number) => stack(2, ...group.map(p => paragraph(c, name(p), cw, nameFont, 'center')));
  let names = namesAt(winners, w);
  if (broad && winners.length >= 4) {
    const gutter = 34, cw = (w - gutter) / 2, half = Math.ceil(winners.length / 2);
    const a = namesAt(winners.slice(0, half), cw), b = namesAt(winners.slice(half), cw);
    names = { h: Math.max(a.h, b.h), draw(x, y) { a.draw(x, y); b.draw(x + cw + gutter, y); } };
  }
  const award = winners.length > 1 ? 'JOINT HONOURS' : 'FIRST HONOURS', af = type(sectionSize, 600);
  const awardHead: Block = { h: 38, draw(x, y) {
    const span = width(c, award, af) + 39, left = x + (w - span) / 2;
    honoursSeal(c, left + 14, y + 18); line(c, award, left + 39, y + (34 - af.size) / 2, af, 'left', RED);
  } };
  const unit = Math.abs(d.leaderboard?.[0]?.score ?? 0) === 1 ? 'pt' : 'pts';
  const result = points && same && winners[0] ? `${winners[0].value} ${unit}${winners.length > 1 ? ' each' : ''}` : '';
  const margin = others[0]?.gap || '';
  const note = points && winners.length === 1 && margin.startsWith(d.lowestScoreWins ? '+' : '-')
    ? `${margin.slice(1)} ${d.lowestScoreWins ? 'below the next' : 'clear of the field'}` : '';
  return stack(gap, awardHead, names, paragraph(c, result, w, type(size * 1.29, 600), 'center'),
    paragraph(c, note, w, type(size * .81, 400, TEXT, true), 'center'),
    others.length ? section(c, points ? 'THE FIELD' : 'ALSO AT TABLE', w, sectionSize) : blank,
    roll(c, others, w, size, points, broad && rows.length >= 5), further);
}

function headline(c: Ink, d: Card, w: number, h: number, size: number, align: 'left'|'center'): Block {
  return fitBlock(size, h, s => stack(12,
    paragraph(c, d.customHeadline || d.headline, w, type(s, 700, FACE), align, 1.19),
    paragraph(c, d.subhead, w, type(Math.min(34, Math.max(25, s * .54)), 400, TEXT, true), align, 1.24)));
}
function picture(c: Ink, img: HTMLImageElement, photo: boolean, x: number, y: number, w: number, h: number) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const scale = Math.min((w - 12) / iw, (h - 12) / ih);
  const dw = photo ? w - 12 : iw * scale, dh = photo ? h - 12 : ih * scale;
  const xx = x + (w - dw) / 2, yy = y + (h - dh) / 2;
  c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(xx - 5, yy - 5, dw + 10, dh + 10);
  if (photo) {
    const factor = Math.max(dw / iw, dh / ih), sw = dw / factor, sh = dh / factor;
    c.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, xx, yy, dw, dh);
  } else c.drawImage(img, xx, yy, dw, dh); // No cover is ever cropped, not even a wide box.
  c.lineWidth = 1.5; c.strokeRect(xx - 1, yy - 1, dw + 2, dh + 2);
  return yy + dh;
}
const caption = (photo: boolean) => photo ? 'Plate I.  A view from the table.' : 'Plate I.  The publisher’s cover.';
// Mount the illustration and its catalogue caption as a single group. The mount
// follows the actual box, not a half-page slot that a tall box can never fill.
function coverPlate(c: Ink, d: Card, img: HTMLImageElement, y: number, h: number) {
  const aspect = img.naturalWidth / img.naturalHeight;
  const w = Math.min(INNER * .52, (h - 12) * aspect + 12);
  const gap = 34, cw = Math.min(364, INNER - w - gap);
  const legend = fitBlock(43, h - 12, s => stack(8, section(c, 'PLATE I', cw),
    paragraph(c, d.gameTitle, cw, type(s, 600)),
    paragraph(c, 'The publisher’s box front.', cw, type(30, 400, TEXT, true))));
  const x = (W - w - gap - cw) / 2;
  picture(c, img, false, x, y, w, h);
  legend.draw(x + w + gap, y + (h - legend.h) / 2);
}
function coverExtra(c: Ink, d: Card, img: HTMLImageElement, photo: boolean, bottom: number) {
  pair(c, M, 28, INNER);
  const title = 'The Table Chronicle', titleFont = fit(c, title, INNER - 356, type(64, 900, FACE), 42);
  line(c, title, W / 2, 43, titleFont, 'center');
  line(c, 'ILLUSTRATED', M, 68, type(21, 700, LABEL));
  line(c, 'COVER EXTRA', W - M, 68, type(21, 700, LABEL), 'right', RED);
  rule(c, M, 119, W - M, 119); dateline(c, d, 126); pair(c, M, 160, INNER);
  const top = 181;
  const wide = photo || img.naturalWidth / img.naturalHeight >= 1.7;
  const head = fitBlock(56, 155, s => paragraph(c, d.customHeadline || d.headline, INNER, type(s, 700, FACE), 'center', 1.18));
  head.draw(M, top);
  const deckY = top + head.h + 16;
  const deck = fitBlock(31, 70, s => paragraph(c, d.subhead, INNER, type(s, 400, TEXT, true), 'center'));
  deck.draw(M, deckY);
  const py = deckY + deck.h + 12;
  const fold = 715;
  if (wide) {
    const end = picture(c, img, photo, M, py, INNER, fold - py - 44);
    line(c, caption(photo), W / 2, end + 9, type(23, 400, TEXT, true), 'center');
  } else {
    rule(c, M, py, W - M, py);
    coverPlate(c, d, img, py + 14, fold - py - 28);
  }
  pair(c, M, fold, INNER);
  const gutter = 38, lw = 469, rw = INNER - lw - gutter, rx = M + lw + gutter;
  const y = fold + 22, h = bottom - y;
  rule(c, rx - gutter / 2, y, rx - gutter / 2, bottom);
  const results = fitBlock(39, h, s => ledger(c, d, lw, s));
  results.draw(M, y + Math.min(18, Math.max(0, (h - results.h) / 3)));
  const story = fitBlock(36, h, s => stack(23, correspondent(c, d, rw, s), musicDesk(c, d, rw, s)));
  story.draw(rx, y + Math.min(18, Math.max(0, (h - story.h) / 3)));
}

function gazette(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number) {
  pair(c, M, 28, INNER);
  const brand = 'The Table Chronicle';
  line(c, brand, M, 38, fit(c, brand, INNER - 296, type(73, 900, FACE), 48));
  const right = W - M;
  line(c, 'Evening Edition', right, 63, type(37, 600, TEXT, true), 'right', RED);
  rule(c, M, 128, right, 128); dateline(c, d, 135); pair(c, M, 170, INNER);
  const head = headline(c, d, INNER, 207, 66, 'left'); head.draw(M, 188);
  const topRule = 206 + head.h; rule(c, M, topRule, right, topRule, 2);
  const y = topRule + 21, h = bottom - y, gutter = 42, cw = (INNER - gutter) / 2, rx = M + cw + gutter;
  rule(c, W / 2, y, W / 2, bottom);
  // A short company roll has room for larger type. Fit both desks to the
  // actual column rather than leaving the lower third of a short roll blank.
  const left = fitBlock(d.mode === 'coop' ? 59 : 49, h, s => stack(36, ledger(c, d, cw, s), musicDesk(c, d, cw, s)));
  left.draw(M, y);
  const article = fitBlock(39, h - (img ? 285 : 100), s => correspondent(c, d, cw, s));
  if (img) {
    const frameH = Math.min(cw + 52, h - article.h - 64);
    const end = picture(c, img, photo, rx, y, cw, frameH);
    line(c, caption(photo), rx + cw / 2, end + 12, type(24, 400, TEXT, true), 'center');
    article.draw(rx, end + 60);
  } else { die(c, rx + cw / 2, y + 46, 32); article.draw(rx, y + 108); }
}
function almanac(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number) {
  const inset = 24, left = M + inset, w = INNER - 2 * inset, right = left + w;
  pair(c, left, 32, w);
  line(c, 'THE TABLE CHRONICLE', left, 42, type(21, 700, LABEL));
  line(c, 'THE ANNUAL REGISTER', right, 42, type(21, 700, LABEL), 'right');
  rule(c, left, 78, right, 78);
  line(c, 'The Table Almanac', W / 2, 83, type(78, 700, FACE), 'center');
  dateline(c, d, 183); pair(c, left, 221, w);
  const top = 247, tiny = 102, gap = 30, cw = w - tiny - gap;
  const head = headline(c, d, cw, 192, 55, 'left');
  const headH = Math.max(tiny, head.h);
  if (img) picture(c, img, photo, left, top + (headH - tiny) / 2, tiny, tiny);
  else die(c, left + tiny / 2, top + headH / 2, 32);
  head.draw(left + tiny + gap, top + (headH - head.h) / 2);
  const ledgerTop = top + headH + 21; pair(c, left, ledgerTop, w);
  const y = ledgerTop + 22, h = bottom - y;
  const build = (s: number) => {
    const standings = ledger(c, d, w, s, true), body = correspondent(c, d, w, s), music = musicDesk(c, d, w, s);
    const gap = 22;
    return { h: standings.h + body.h + music.h + gap * 2, draw(x: number, yy: number) {
      const spacing = Math.max(gap, Math.min(45, (h - standings.h - body.h - music.h) / 2));
      standings.draw(x, yy); yy += standings.h + spacing;
      body.draw(x, yy); yy += body.h + spacing; music.draw(x, yy);
    } };
  };
  fitBlock(44, h, build).draw(left, y);
}
export function drawFolio(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number) {
  if (d.format === 'cover_extra' && img) coverExtra(c, d, img, photo, bottom);
  else if (d.format === 'gazette') gazette(c, d, img, photo, bottom);
  else almanac(c, d, img, photo, bottom); // A failed hero plate is reset as a literary page.
}
