import type { ShareCardWinnerPlayer } from './shareCard';
import { INK, PAPER, type Ink, fit, set, type } from './shareCardPrint';

export type Cameo = Pick<ShareCardWinnerPlayer, 'playerId' | 'monogram' | 'avatarEmoji'> & {
  image: HTMLImageElement | null;
};

/** The frame follows the oval, not the rectangular source. No player colour enters the print. */
export function drawCameo(c: Ink, p: Cameo, x: number, y: number, w: number, h: number) {
  const outer = 1.5;
  const inner = Math.max(4.5, Math.round(Math.min(w, h) * 0.042));
  const oval = (inset: number) => {
    c.beginPath();
    c.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2 - inset), Math.max(1, h / 2 - inset), 0, 0, 2 * Math.PI);
  };
  c.save();
  oval(outer); c.fillStyle = PAPER; c.fill();
  c.save(); oval(inner); c.clip();
  if (p.image) {
    const { naturalWidth: iw, naturalHeight: ih } = p.image;
    const dw = w - inner * 2, dh = h - inner * 2;
    const scale = Math.max(dw / iw, dh / ih), sw = dw / scale, sh = dh / scale;
    c.drawImage(p.image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x + inner, y + inner, dw, dh);
  } else {
    const glyph = p.avatarEmoji || p.monogram;
    if (p.avatarEmoji) {
      c.font = `${Math.round(w * .58)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    } else set(c, fit(c, glyph, w * .68, type(w * .58, 700), 10));
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const ink = c.measureText(glyph);
    c.fillText(glyph, x + w / 2, y + h / 2 + (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2, w * .76);
  }
  c.restore();
  c.strokeStyle = INK;
  oval(inner); c.lineWidth = Math.max(1, w * 0.008); c.stroke();
  oval(outer); c.lineWidth = Math.max(2, w * 0.017); c.stroke();
  c.restore();
}

/** A decorative fragment, not a transcription. Drawn in ink; no music font required. */
export function engravedMusic(c: Ink, x: number, cy: number, w: number, compact: boolean) {
  if (compact) {
    // At 360 px five reduced hairlines behind tiny heads look like a smudge.
    // Give the two quavers the full height of the kicker, with open paper below the beam.
    c.save(); c.translate(x + w / 2, cy); const s = Math.min(1, w / 48); c.scale(s, s);
    c.fillStyle = INK; c.strokeStyle = INK;
    for (const [cx, base, top] of [[-14, 9, -12], [9, 5, -16]]) {
      c.beginPath(); c.ellipse(cx, base, 6.8, 4.6, -.4, 0, 2 * Math.PI); c.fill();
      c.lineWidth = 2.7; c.beginPath(); c.moveTo(cx + 5.6, base); c.lineTo(cx + 5.6, top); c.stroke();
    }
    c.beginPath(); c.moveTo(-9.7, -12); c.lineTo(16, -16.5); c.lineTo(16, -12); c.lineTo(-9.7, -7.5); c.closePath(); c.fill();
    c.restore(); return;
  }
  const staffW = 246, scale = Math.min(w / staffW, 1.2);
  const space = 8;
  c.save(); c.translate(x + (w - staffW * scale) / 2, cy); c.scale(scale, scale);
  c.strokeStyle = INK; c.fillStyle = INK;
  const stroke = (x1: number, y1: number, x2: number, y2: number, weight: number) => {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineWidth = weight; c.stroke();
  };
  for (let n = -2; n <= 2; n++) stroke(0, n * space, staffW, n * space, 1.1);
  const dot = (at: number, y: number, radius: number) => {
    c.beginPath(); c.arc(at, y, radius, 0, 2 * Math.PI); c.fill();
  };
  const note = (at: number, pitch: number) => {
    const y = pitch * space / 2;
    c.beginPath(); c.ellipse(at, y, space * .74, space * .49, -.38, 0, 2 * Math.PI); c.fill();
    const stem = at + space * .62, tip = y - space * 2.8;
    stroke(stem, y, stem, tip, 2.1); return [stem, tip];
  };
  const beam = (at: number, pitch: number, end: number, next: number) => {
    const [a, b] = note(at, pitch), [e, f] = note(end, next); stroke(a, b, e, f, 4.3);
  };
  // Engraved bass clef and a pair of beamed quavers between bar lines.
  c.beginPath(); c.moveTo(9, -space); c.bezierCurveTo(11, -24, 36, -21, 31, 1);
  c.bezierCurveTo(28, 14, 16, 20, 7, 24); c.bezierCurveTo(20, 15, 27, 6, 26, -6);
  c.bezierCurveTo(26, -20, 13, -20, 11, -9); c.closePath(); c.fill();
  dot(11, -space, 3.5); dot(37, -space * 1.5, 2); dot(37, -space * .5, 2);
  beam(63, 3, 87, 1); note(113, 2); stroke(132, -2 * space, 132, 2 * space, 1.5);
  note(150, 1); beam(177, 2, 201, 0); note(224, 2);
  stroke(staffW - 4, -2 * space, staffW - 4, 2 * space, 1.1);
  stroke(staffW - 1, -2 * space, staffW - 1, 2 * space, 2.3); c.restore();
}
