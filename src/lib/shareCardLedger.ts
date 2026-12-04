import type { SessionShareCardData as Card } from './shareCard';
import { type Ink, INK, RED, line, type, width } from './shareCardPrint';

export interface Row {name:string; pos:string; gap:string; value:string; winner:boolean}
export function scoreRows(d:Card):Row[] {
  if(d.mode==='points') return (d.leaderboard||[]).map(p=>({name:p.playerName,pos:String(p.rank),gap:p.gapFromLeaderText||'—',value:p.scoreFormatted,winner:p.isWinner}));
  return [...(d.winners||[]).map(p=>({name:p.playerName,winner:true})),...(d.otherPlayers||[]).map(p=>({name:p.playerName,winner:false}))].map(p=>({...p,pos:p.winner?'I':'—',gap:'',value:''}));
}
/** Ink seal for the citation, independent of winner count. The thin lozenge and
 * serif numeral are line work, so they remain distinct without a solid badge. */
export function honoursSeal(c: Ink, x: number, y: number) {
  c.save(); c.strokeStyle = RED; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(x, y - 17); c.lineTo(x + 14, y - 6);
  c.lineTo(x + 14, y + 6); c.lineTo(x, y + 17); c.lineTo(x - 14, y + 6);
  c.lineTo(x - 14, y - 6); c.closePath(); c.stroke();
  line(c, 'I', x, y - 13, type(22, 700), 'center', RED); c.restore();
}

// Canvas has no font-variant-numeric property. Give each numeral the same advance
// even if the system fallback has proportional digits. Punctuation retains its own width.
export function ledgerFigures(c: Ink, font: ReturnType<typeof type>) {
  const digit = Math.max(...Array.from('0123456789', n => width(c, n, font)));
  const advance = (ch: string) => /[0-9]/.test(ch) ? digit : width(c, ch, font);
  const measure = (s: string) => Array.from(s).reduce((total, ch) => total + advance(ch), 0);
  const draw = (s: string, right: number, y: number) => {
    let x = right - measure(s);
    for (const ch of s) { const a = advance(ch); line(c, ch, x + a / 2, y, font, 'center'); x += a; }
  };
  return { measure, draw };
}

const DOT_STEP = 9, DOT_CLEARANCE = 8, MIN_DOTS = 4;
export const DOT_RADIUS = 1.9;
// Four dots occupy 30 print pixels from ink edge to ink edge; protect both margins too.
export const LEDGER_NAME_RESERVE = (MIN_DOTS - 1) * DOT_STEP + 2 * (DOT_RADIUS + DOT_CLEARANCE);
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;

/** `available` is the entire distance from the name origin to the score's left edge. */
export function wrapLedgerName(name: string, available: number, measure: (s: string) => number): string[] {
  const words = name.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const rows: string[] = [];
  let row = '';
  for (const [i, word] of words.entries()) {
    // Only the final line shares its baseline with the leader and figures.
    const limit = i === words.length - 1 ? available - LEDGER_NAME_RESERVE : available;
    const candidate = row ? `${row} ${word}` : word;
    if (measure(candidate) <= limit) { row = candidate; continue; }
    if (row) rows.push(row);
    if (measure(word) <= limit) { row = word; continue; }
    // Imported names needn't contain spaces. Break a token only when necessary,
    // without truncation or breaking a Vietnamese accent from its base letter.
    const glyphs = segmenter ? Array.from(segmenter.segment(word), g => g.segment) : Array.from(word);
    row = '';
    for (const glyph of glyphs) {
      if (row && measure(row + glyph) > limit) { rows.push(row); row = ''; }
      row += glyph;
    }
  }
  if (row) rows.push(row);
  return rows;
}

export function leaders(c: Ink, nameEnd: number, scoreStart: number, baseline: number) {
  const last = scoreStart - DOT_CLEARANCE - DOT_RADIUS;
  const span = last - (nameEnd + DOT_CLEARANCE + DOT_RADIUS);
  const count = 1 + Math.floor((span + 1e-6) / DOT_STEP); // tolerate translated subpixel origins
  if (count < MIN_DOTS) return;
  c.fillStyle = INK; c.beginPath();
  for (let n = 0; n < count; n++) {
    const at = last - n * DOT_STEP;
    c.moveTo(at + DOT_RADIUS, baseline); c.arc(at, baseline, DOT_RADIUS, 0, Math.PI * 2);
  }
  c.fill();
}
