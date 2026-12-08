import type { SessionShareCardData as Card } from './shareCard';
import { W, M, INNER, FACE, TEXT, LABEL, INK, RED, GREEN, TEAM_RESULT, teamVerdict, pressMasthead, type Ink, type Type, type, set, line, lines, width, fit, wrap, safeLeading, rule, pair, diamond, dramaWireBlock } from './shareCardPrint';
import { drawCameo, engravedMusic, type Cameo } from './shareCardOrnaments';
import { scoreRows, type Row, honoursSeal, ledgerFigures, leaders, wrapLedgerName } from './shareCardLedger';

// A block owns its ink bounds. Measuring a second possible setting never paints a
// second impression; a long roster and an unusually tall accent are both real space.
export interface Block { h: number; draw: (x: number, y: number) => void }
const blank: Block = { h: 0, draw() {} };
function stack(gap: number, ...items: Block[]): Block {
  const blocks = items.filter(b => b.h > 0);
  return { h: blocks.reduce((a, b, i) => a + b.h + (i ? gap : 0), 0), draw(x, y) {
    for (const b of blocks) { b.draw(x, y); y += b.h + gap; }
  } };
}
function inset(block: Block, dx: number): Block {
  return { h: block.h, draw(x, y) { block.draw(x + dx, y); } };
}
function paragraph(c: Ink, s: string, w: number, font: Type, align: 'left'|'center' = 'left', leading = 1.19, color = INK, balanced = align === 'center'): Block {
  const rows = wrap(c, s, w - 4, font, balanced);
  if (!rows.length) return blank;
  const step = safeLeading(c, rows, font, Math.ceil(font.size * leading));
  const ascent = Math.max(c.measureText(rows[0]).actualBoundingBoxAscent, font.size * .79);
  const descent = Math.max(c.measureText(rows[rows.length - 1]).actualBoundingBoxDescent, font.size * .15);
  return { h: Math.ceil(ascent + (rows.length - 1) * step + descent), draw(x, y) {
    lines(c, rows, x + (align === 'center' ? w / 2 : 0), y + ascent - font.size * .94, font, step, align, color);
  } };
}
export function fitBlock(c: Ink, max: number, height: number, make: (size: number) => Block): Block {
  let block = make(max);
  for (let size = max - 1; block.h > height && size >= 14; size--) block = make(size);
  if (block.h <= height || !block.h) return block;
  // For pathological imports retain every line at the same aspect ratio.
  const scale = Math.max(0, height) / block.h;
  return { h: block.h * scale, draw(x, y) {
    c.save(); c.translate(x, y); c.scale(scale, scale); block.draw(0, 0); c.restore();
  } };
}
function section(c: Ink, title: string, w: number, size = 23): Block {
  const t = fit(c, title, w - 4, type(size, 700, LABEL), 14);
  const heading = paragraph(c, title, w, t), start = width(c, title, t) + 14;
  return { h: heading.h, draw(x, y) {
    heading.draw(x, y);
    if (start < w - 12) {
      const mid = y + heading.h * .54;
      rule(c, x + start, mid, x + w, mid); diamond(c, x + w - 3, mid, 3);
    }
  } };
}
const quoted = (s: string) => `“${s.trim().replace(/^[“"](.*)[”"]$/us, '$1')}”`;
export function musicDesk(c: Ink, d: Card, w: number, size: number, wide = false): Block {
  const title = d.musicTitle?.trim(), artist = d.musicArtist?.trim(), lyric = d.musicQuote?.trim();
  if (!title && !artist && !lyric) return blank;
  // In a column put notation beside the kicker so the title gets the entire measure.
  const noteW = wide ? Math.min(w * .26, 260) : 46;
  const measure = wide ? w - noteW - 26 : w;
  const heading = section(c, 'SOUNDTRACK', wide ? measure : w - noteW - 12, Math.min(24, Math.max(19, size * .72)));
  const primary = lyric ? quoted(lyric) : title ? quoted(title) : undefined;
  const credit = lyric ? [artist, title && quoted(title)].filter(Boolean).join(' — ') : artist;
  let titleSize = Math.min(wide ? 48 : 42, size * 1.08);
  // Keep an ordinary title in one or two phrases, not a tower of single words.
  if (primary && !lyric) while (titleSize > 26 && wrap(c, primary, measure - 4, type(titleSize, 700)).length > 2) titleSize--;
  const gap = Math.max(5, Math.round(size * .20));
  const labelH = Math.max(heading.h, wide ? 0 : 34);
  const label: Block = { h: labelH, draw(x, y) {
    heading.draw(x, y + (labelH - heading.h) / 2);
    if (!wide) engravedMusic(c, x + w - noteW, y + labelH / 2, noteW, true);
  } };
  const music = stack(gap, label,
    primary ? paragraph(c, primary, measure, type(titleSize, 700), 'left', 1.14, INK, true) : blank,
    credit ? paragraph(c, credit, measure, type(Math.round(size * .80), 600, TEXT, true)) : blank);
  if (!wide) return music;
  const h = Math.max(80, music.h);
  return { h, draw(x, y) {
    music.draw(x, y + (h - music.h) / 2);
    engravedMusic(c, x + w - noteW, y + h / 2, noteW, false);
  } };
}
export function correspondent(c: Ink, d: Card, w: number, size: number): Block {
  if (!d.dispatch.trim()) return blank;
  return stack(10, section(c, 'DISPATCH', w), paragraph(c, d.dispatch, w, type(size)));
}
export function editorial(c: Ink, d: Card, w: number, size: number): Block {
  return stack(24, correspondent(c, d, w, size), musicDesk(c, d, w, size));
}

function field(c: Ink, rows: Row[], w: number, size: number, points: boolean): Block {
  const font = type(size), note = type(Math.round(size * .79));
  // The overhanging 7 in the print face can touch an adjacent 4 when
  // individually centred in tabular cells. Reserve a little sidebearing.
  const figures = (t: Type) => ledgerFigures(c, { ...t, face: { ...t.face, trackingEm: .06 } });
  const score = figures(font), delta = figures(note);
  const gap = (p: Row) => p.gap && p.gap !== '—' ? `(${p.gap.replace('-', '−')})` : '';
  const noteW = Math.max(0, ...rows.map(p => delta.measure(gap(p))));
  const right = w - (noteW ? noteW + 12 : 0);
  const indent = points ? Math.max(...rows.map(p => width(c, `${p.pos}.`, font))) + 10 : 19;
  const items = rows.map(p => {
    const left = points ? right - score.measure(p.value) : w;
    const names = points ? wrapLedgerName(p.name, left - indent, s => width(c, s, font)) : wrap(c, p.name, w - indent - 2, font);
    const leading = safeLeading(c, names, font, size * 1.16);
    const ascent = Math.max(size * .85, c.measureText(names[0] || '').actualBoundingBoxAscent);
    const descent = Math.max(size * .23, c.measureText(names.at(-1) || '').actualBoundingBoxDescent);
    return { h: ascent + Math.max(0, names.length - 1) * leading + descent, draw(x: number, y: number) {
      const top = y + ascent - size * .94;
      if (points) line(c, `${p.pos}.`, x + indent - 10, top, font, 'right');
      else diamond(c, x + 5, y + ascent - size * .27, 3);
      lines(c, names, x + indent, top, font, leading);
      if (!points) return;
      const last = top + (names.length - 1) * leading;
      leaders(c, x + indent + width(c, names.at(-1) || '', font), x + left, last + size * .94 - 3);
      score.draw(p.value, x + right, last); delta.draw(gap(p), x + w, last + (size - note.size) * .94);
    } };
  });
  return stack(Math.ceil(size * .36), ...items);
}
function roll(c: Ink, rows: Row[], w: number, size: number, points: boolean, broad: boolean): Block {
  if (!rows.length) return blank;
  if (!broad || rows.length < 2) return field(c, rows, w, size, points);
  const gutter = 38, cw = (w - gutter) / 2, half = Math.ceil(rows.length / 2);
  const a = field(c, rows.slice(0, half), cw, size, points), b = field(c, rows.slice(half), cw, size, points);
  return { h: Math.max(a.h, b.h), draw(x, y) { a.draw(x, y); b.draw(x + cw + gutter, y); } };
}
export function companyRoll(c: Ink, d: Card, w: number, size: number, columns: boolean): Block {
  const players = (d.teamPlayers || []).map(p => ({ name: p.playerName, pos: '', gap: '', value: '', winner: false }));
  return stack(14, section(c, 'PLAYERS', w), roll(c, players, w, size, false, columns),
    d.overflowTeamCount ? paragraph(c, `Plus ${d.overflowTeamCount} more.`, w, type(size * .8, 500, TEXT, true)) : blank);
}
function standings(c: Ink, d: Card, w: number, size: number, broad = false): Block {
  if (d.mode === 'coop') return companyRoll(c, d, w, size, broad && (d.teamPlayers?.length || 0) >= 4);
  const rows = scoreRows(d), others = rows.filter(p => !p.winner);
  const overflow = d.overflowPlayerCount || d.overflowOtherCount;
  if (!others.length && !overflow) return blank;
  // Even on a broad page a small field is a short ledger, never a metre of dots.
  const columns = broad && rows.length >= 5 && others.length > 1;
  const measure = columns ? w : Math.min(w, 555);
  return inset(stack(14, section(c, 'SCOREBOARD', measure),
    roll(c, others, measure, Math.min(size, 42), d.mode === 'points', columns),
    overflow ? paragraph(c, `Plus ${overflow} more.`, measure, type(size * .8, 500, TEXT, true)) : blank), (w - measure) / 2);
}

/** One baseline for the score and its unit, independent of the fonts' em boxes. */
function scoreLine(c: Ink, value: string, w: number, size: number, each = false): Block {
  const unit = each ? 'pts each' : 'pts';
  let digits: Type, small: Type, dw: number, sw: number, space: number;
  do {
    digits = type(size, 700); small = type(Math.round(size * .47)); space = Math.max(4, size * .13);
    dw = width(c, value, digits); sw = width(c, unit, small);
    if (dw + space + sw <= w - 4) break;
    size--;
  } while (size >= 8);
  set(c, digits); const a = c.measureText(value); set(c, small); const b = c.measureText(unit);
  const asc = Math.max(a.actualBoundingBoxAscent, b.actualBoundingBoxAscent), desc = Math.max(a.actualBoundingBoxDescent, b.actualBoundingBoxDescent);
  return { h: asc + desc + 4, draw(x, y) {
    const left = x + (w - dw - space - sw) / 2, baseline = y + 2 + asc;
    line(c, value, left, baseline - digits.size * .94, digits); line(c, unit, left + dw + space, baseline - small.size * .94, small);
  } };
}
export type PortraitLayout = 'hero' | 'stacked' | 'compact';

function honours(c: Ink, d: Card, w: number, size: number, broad: boolean, cameos: readonly Cameo[], portraitLayout: PortraitLayout = 'stacked'): Block {
  const gap = Math.max(7, Math.round(size * .22));
  if (d.mode === 'coop') {
    const won = d.coopOutcome === 'won';
    return stack(gap, paragraph(c, TEAM_RESULT, w, type(Math.min(24, size * .72), 700, LABEL), 'center'),
      paragraph(c, teamVerdict(won), w, type(size * 1.84, 700, FACE), 'center', 1.2, won ? GREEN : RED),
      d.teamScoreFormatted !== undefined ? scoreLine(c, d.teamScoreFormatted, w, size * 1.65) : blank);
  }
  const rows = scoreRows(d), winners = rows.filter(p => p.winner);
  if (!winners.length) return blank;
  const points = d.mode === 'points', same = winners.every(p => p.value === winners[0].value);
  const award = winners.length > 1 ? 'SHARED WIN' : 'WINNER';
  const af = fit(c, award, w - 44, type(Math.min(25, Math.max(18, size * .70)), 700, LABEL), 14);
  const span = width(c, award, af) + 42, sealHead: Block = { h: 38, draw(x, y) {
    const left = x + (w - span) / 2; honoursSeal(c, left + 15, y + 19);
    line(c, award, left + 42, y + 19 - af.size * .55, af, 'left', RED);
  } };
  const multi = winners.length > 2;
  const singleStacked = winners.length === 1 && portraitLayout !== 'compact' && Boolean(cameos[0]);
  const font = type(Math.round(size * (multi ? 1.07 : winners.length === 2 ? 1.18 : singleStacked ? 1.44 : 1.54)), 700);
  const namesAt = (group: Row[], cw: number, index: number) => stack(gap, ...group.map((p, i) => {
    // The order is that of getShareCardHonourees, including in win-only games;
    // two people with the same printed name are still distinct portraits.
    const portrait = cameos[index + i];
    const isVisual = Boolean(portrait?.image || portrait?.avatarEmoji);
    if (winners.length === 1 && portrait && portraitLayout !== 'compact') {
      const hero = portraitLayout === 'hero';
      const ph = Math.round(Math.min(
        hero ? (isVisual ? 204 : 144) : (isVisual ? 176 : 124),
        Math.max(hero ? 72 : 62, size * (hero ? (isVisual ? 5.2 : 3.2) : (isVisual ? 5.0 : 3.1)))
      ));
      const pw = Math.min(cw - 8, Math.round(ph * 0.88));
      const ovalBlock: Block = { h: ph, draw(x, y) { drawCameo(c, portrait, x + (cw - pw) / 2, y, pw, ph); } };
      const name = paragraph(c, p.name, cw, font, 'center', 1.15);
      const entry = stack(Math.max(6, Math.round(gap * 0.75)), ovalBlock, name);
      return stack(5, entry, points && !same ? scoreLine(c, p.value, cw, size * 1.24) : blank);
    }
    const ph = Math.round(Math.min(
      winners.length === 1 ? (isVisual ? 128 : 104) : 108,
      Math.max(44, size * (winners.length === 1 ? 2.75 : 2.25))
    ));
    const pw = Math.round(ph * 0.88), gutter = 14;
    const textW = portrait ? Math.min(cw - pw - gutter, Math.ceil(width(c, p.name, font)) + 5) : cw;
    const name = paragraph(c, p.name, textW, font, 'center', 1.15);
    const h = Math.max(portrait ? ph : 0, name.h);
    const entry: Block = { h, draw(x, y) {
      if (!portrait) { name.draw(x, y); return; }
      const left = x + (cw - pw - gutter - textW) / 2;
      drawCameo(c, portrait, left, y + (h - ph) / 2, pw, ph);
      name.draw(left + pw + gutter, y + (h - name.h) / 2);
    } };
    return stack(5, entry, points && !same ? scoreLine(c, p.value, cw, size * 1.24) : blank);
  }));
  let names: Block;
  if (winners.length === 2 && portraitLayout !== 'compact' && w >= 380 && cameos.length >= 2) {
    const gutter = 18, cw = (w - gutter) / 2;
    const cards = winners.map((p, i) => {
      const portrait = cameos[i];
      const isVisual = Boolean(portrait?.image || portrait?.avatarEmoji);
      const ph = Math.round(Math.min(isVisual ? 136 : 104, Math.max(52, size * (isVisual ? 3.0 : 2.3))));
      const pw = Math.min(cw - 8, Math.round(ph * 0.88));
      const ovalBlock: Block = portrait ? { h: ph, draw(x, y) { drawCameo(c, portrait, x + (cw - pw) / 2, y, pw, ph); } } : blank;
      const name = paragraph(c, p.name, cw, font, 'center', 1.15);
      return stack(5, stack(Math.max(6, Math.round(gap * 0.75)), ovalBlock, name), points && !same ? scoreLine(c, p.value, cw, size * 1.24) : blank);
    });
    names = { h: Math.max(cards[0].h, cards[1].h), draw(x, y) { cards[0].draw(x, y); cards[1].draw(x + cw + gutter, y); } };
  } else if (winners.length >= 2 && (broad || (multi && w >= 420 && winners.length >= 5))) {
    const gutter = 22, cw = (w - gutter) / 2, half = Math.ceil(winners.length / 2);
    const a = namesAt(winners.slice(0, half), cw, 0), b = namesAt(winners.slice(half), cw, half);
    names = { h: Math.max(a.h, b.h), draw(x, y) { a.draw(x, y); b.draw(x + cw + gutter, y); } };
  } else names = namesAt(winners, w, 0);
  const margin = rows.find(p => !p.winner)?.gap || '';
  const note = points && winners.length === 1 && margin.startsWith(d.lowestScoreWins ? '+' : '-')
    ? `${margin.slice(1)} ${d.lowestScoreWins ? 'pts lower' : 'pts ahead'}` : '';
  return stack(gap, sealHead, names, points && same ? scoreLine(c, winners[0].value, w, size * 1.84, winners.length > 1) : blank,
    note ? paragraph(c, note, w, type(Math.round(size * .74), 600, TEXT, true), 'center') : blank);
}
/** The broadsheet can use the entire ledger; the other editions can set each half once. */
export function ledger(c: Ink, d: Card, w: number, size: number, broad = false, cameos: readonly Cameo[] = [], portraitLayout: PortraitLayout = broad ? 'compact' : 'stacked'): Block {
  return stack(broad ? 18 : 22, honours(c, d, w, size, broad, cameos, portraitLayout), standings(c, d, w, size, broad));
}

function headline(c: Ink, d: Card, w: number, h: number, size: number, align: 'left'|'center'): Block {
  const head = fitBlock(c, size, h, s => stack(12,
    paragraph(c, d.customHeadline || d.headline, w, type(s, 700, FACE), align, 1.14, INK, true),
    paragraph(c, d.subhead, w, type(Math.min(35, s * .55), 600, TEXT, true), align)));
  const drama = dramaWireBlock(c, d.historicalDrama, w);
  return drama.h > 0 ? stack(8, head, drama) : head;
}
// All plates use the original aspect ratio. Their block height follows the actual
// mounted print: the next story isn't laid out against an invisible slot or caption.
function plate(c: Ink, img: HTMLImageElement, w: number, maxH: number, photo = false): Block {
  const maxW = w - 12, frameH = Math.max(1, maxH - 12);
  if (!photo) {
    const scale = Math.min(maxW / img.naturalWidth, frameH / img.naturalHeight);
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    return { h: dh + 12, draw(x, y) {
      const left = x + (w - dw) / 2, top = y + 6;
      c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(left - 5, top - 5, dw + 10, dh + 10);
      c.drawImage(img, left, top, dw, dh);
      c.lineWidth = 1.5; c.strokeRect(left - 1, top - 1, dw + 2, dh + 2);
    } };
  }
  // Table photographs fill a purposeful frame. Crop centrally, never stretch.
  const scale = Math.max(maxW / img.naturalWidth, frameH / img.naturalHeight);
  const sw = maxW / scale, sh = frameH / scale, sx = (img.naturalWidth - sw) / 2, sy = (img.naturalHeight - sh) / 2;
  return { h: frameH + 12, draw(x, y) {
    const left = x + 6, top = y + 6;
    c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(left - 5, top - 5, maxW + 10, frameH + 10);
    c.drawImage(img, sx, sy, sw, sh, left, top, maxW, frameH);
    c.lineWidth = 1.5; c.strokeRect(left - 1, top - 1, maxW + 2, frameH + 2);
  } };
}
function columns(a: Block, b: Block, offset: number, middle = false): Block {
  const h = Math.max(a.h, b.h);
  return { h, draw(x, y) {
    a.draw(x, y + (middle ? (h - a.h) / 2 : 0));
    b.draw(x + offset, y + (middle ? (h - b.h) / 2 : 0));
  } };
}
function coverExtra(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number, cameos: readonly Cameo[]) {
  const top = pressMasthead(c, 'cover_extra', d) + 14;
  const head = headline(c, d, INNER, 176, 65, 'center'); head.draw(M, top);
  const y = top + head.h + 18, h = bottom - y, gutter = 40;
  // A landscape table gets a wider uninterrupted print; the box itself is never cropped.
  // A portrait cover needs a narrow, tall column. Giving it banner width leaves paper either side.
  const split = photo && img && img.naturalWidth / img.naturalHeight >= 1.42 ? .65 : .50;
  const pw = Math.round((INNER - gutter) * split), aw = img ? INNER - pw - gutter : INNER;
  const hasField = standings(c, d, 450, 32).h > 0;
  const standingsRows = d.teamPlayers?.length ?? scoreRows(d).filter(r => !r.winner).length;
  // Four-player scoreboards need enough measure for a two-word Vietnamese name plus its score.
  const wideLedger = standingsRows >= 3;
  const lw = Math.round((INNER - gutter) * (hasField ? wideLedger ? .47 : .40 : .51)), rw = INNER - gutter - lw;
  const first = (s: number) => hasField ? standings(c, d, lw, s) : correspondent(c, d, lw, s);
  const second = (s: number) => hasField ? editorial(c, d, rw, s) : musicDesk(c, d, rw, s);
  const lowerNeed = Math.max(first(39).h, second(36).h);
  // Let the actual score, dispatch and soundtrack depth set this band. Portrait
  // covers receive the remaining height instead of losing it to an empty minimum.
  const lowerRoom = Math.min(h * .56, lowerNeed);
  const upperRoom = h - lowerRoom - 31;
  const award = fitBlock(c, 54, upperRoom, s => honours(c, d, aw, s, !img, cameos, 'hero'));
  const upper = img ? columns(plate(c, img, pw, upperRoom, photo), award, pw + gutter, true) : award;
  upper.draw(M, y);
  const fold = y + upper.h + 16; pair(c, M, fold, INNER);
  const start = fold + 21, room = bottom - start;
  const a = fitBlock(c, 44, room, first), b = fitBlock(c, 40, room, second);
  const lower = columns(a, b, lw + gutter, true);
  const lowerY = start + Math.max(0, room - lower.h) * .50;
  lower.draw(M, lowerY);
  rule(c, M + lw + gutter / 2, lowerY, M + lw + gutter / 2, lowerY + lower.h);
}
function gazette(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number, cameos: readonly Cameo[]) {
  const top = pressMasthead(c, 'gazette', d) + 14;
  const head = headline(c, d, INNER, 178, 65, 'center'); head.draw(M, top);
  const fold = top + head.h + 14; rule(c, M, fold, W - M, fold, 2);
  const y = fold + 20, h = bottom - y, gutter = 42;
  const lw = Math.round((INNER - gutter) * .50), rw = INNER - lw - gutter;
  if (!img) {
    const a = fitBlock(c, 44, h, s => ledger(c, d, lw, s, false, cameos, 'stacked'));
    const b = fitBlock(c, 40, h, s => editorial(c, d, rw, s));
    const group = columns(a, b, lw + gutter, true); group.draw(M, y + (h - group.h) / 2); return;
  }
  // Balance both columns cleanly: stack ledger + ruled soundtrack in the left
  // column, and center cover plate + dispatch in the right column without voids.
  const song = (s: number) => musicDesk(c, d, lw, Math.min(42, s));
  const left = fitBlock(c, 49, h, s => {
    const l = ledger(c, d, lw, s, false, cameos, 'stacked');
    const m = song(s);
    if (!m.h) return l;
    const slack = Math.max(0, h - l.h - m.h);
    const dividerGap = Math.min(52, Math.max(26, slack * 0.45));
    return {
      h: l.h + dividerGap + m.h,
      draw(x, yy) {
        l.draw(x, yy);
        rule(c, x, yy + l.h + dividerGap / 2, x + lw, yy + l.h + dividerGap / 2);
        m.draw(x, yy + l.h + dividerGap);
      },
    };
  });
  const article = fitBlock(c, 43, h * .42, s => correspondent(c, d, rw, s));
  const art = plate(c, img, rw, h - article.h - 32, photo);
  const rightSlack = Math.max(0, h - art.h - article.h);
  const rightGap = Math.min(rightSlack, Math.min(48, Math.max(28, rightSlack * 0.45)));
  const rightY = y + Math.max(0, (h - art.h - rightGap - article.h) / 2);
  const rx = M + lw + gutter;
  left.draw(M, y + Math.max(0, (h - left.h) / 2));
  art.draw(rx, rightY);
  article.draw(rx, rightY + art.h + rightGap);
  rule(c, M + lw + gutter / 2, y, M + lw + gutter / 2, bottom);
}
function almanac(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number, cameos: readonly Cameo[]) {
  const left = M + 20, w = INNER - 40, gutter = 44;
  const top = pressMasthead(c, 'almanac', d) + 14;
  const head = headline(c, d, w, 168, 59, 'center'); head.draw(left, top);
  const fold = top + head.h + 14; pair(c, left, fold, w);
  const y = fold + 20, h = bottom - y;
  // Balanced hero split so winner cameo and cover share commanding visual weight.
  const artW = 390, aw = img ? w - artW - gutter : w;
  const fieldW = Math.round((w - gutter) * .51), storyW = w - gutter - fieldW;
  const build = (s: number) => {
    const award = honours(c, d, aw, s * 1.16, aw >= 620, cameos, 'hero');
    const art = img ? plate(c, img, artW, Math.min(450, Math.round(s * 10.6)), photo) : blank;
    const upper = columns(award, art, aw + gutter, true);
    const field = standings(c, d, fieldW, s);
    const report = correspondent(c, d, field.h ? storyW : w, Math.min(40, s));
    const middle = field.h ? columns(field, report, fieldW + gutter) : report;
    const music = musicDesk(c, d, w, Math.min(43, s + 3), true);
    const bands = [upper, middle, music].filter(b => b.h);
    const inkHeight = bands.reduce((n, b) => n + b.h, 0);
    // Spread concise copy through the page instead of leaving a vacant footer well.
    const bandGap = bands.length > 1 ? Math.min(72, Math.max(28, (h - inkHeight) / (bands.length - 1))) : 0;
    return { h: inkHeight + (bands.length - 1) * bandGap, draw(x: number, yy: number) {
      for (const [i, b] of bands.entries()) {
        if (i) { rule(c, x, yy + bandGap / 2, x + w, yy + bandGap / 2); yy += bandGap; }
        b.draw(x, yy); yy += b.h;
      }
    } };
  };
  const page = fitBlock(c, 54, h, build); page.draw(left, y);
}
export function drawFolio(c: Ink, d: Card, img: HTMLImageElement | null, photo: boolean, bottom: number, cameos: readonly Cameo[] = []) {
  if (d.format === 'cover_extra') coverExtra(c, d, img, photo, bottom, cameos);
  else if (d.format === 'gazette') gazette(c, d, img, photo, bottom, cameos);
  else almanac(c, d, img, photo, bottom, cameos);
}
