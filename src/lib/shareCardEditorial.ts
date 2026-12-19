import type { SessionShareCardData } from './shareCard';
import type { Ink } from './shareCardPrint';
import type { Cameo } from './shareCardOrnaments';

export const ED_W = 1080;
export const ED_H = 1350;
export const MAGAZINE_SESSION_HEADER_H = 198;
export const MAGAZINE_DIGEST_HEADER_H = 208;

export const DISPLAY_FONT = '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
export const MASTHEAD_FONT = '"Montserrat", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
export const BODY_FONT = '"Plus Jakarta Sans", "Be Vietnam Pro", system-ui, -apple-system, sans-serif';
export const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

export interface EdFont {
  family: string;
  size: number;
  weight: number;
  italic?: boolean;
  trackingEm?: number;
}

export function edFont(family: string, size: number, weight = 600, italic = false, trackingEm = 0): EdFont {
  return { family, size, weight, italic, trackingEm };
}

function formatCssFont(t: EdFont): string {
  return `${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px ${t.family}`;
}

export function edSet(c: Ink, t: EdFont): void {
  c.font = formatCssFont(t);
  if ('letterSpacing' in c) {
    c.letterSpacing = `${(t.trackingEm ?? 0) * t.size}px`;
  }
}

export function edWidth(c: Ink, text: string, t: EdFont): number {
  edSet(c, t);
  return c.measureText(text).width;
}

export function edFit(c: Ink, text: string, maxW: number, t: EdFont, minSize = 11): EdFont {
  const fitted = { ...t };
  while (fitted.size > minSize && edWidth(c, text, fitted) > maxW) {
    fitted.size -= 1;
  }
  return fitted;
}

export function edTruncate(c: Ink, text: string, maxW: number, t: EdFont): string {
  edSet(c, t);
  const clean = text.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!clean || c.measureText(clean).width <= maxW) return clean;
  const chars = Array.from(clean);
  while (chars.length > 1 && c.measureText(`${chars.join('').trimEnd()}…`).width > maxW) {
    chars.pop();
  }
  return `${chars.join('').trimEnd()}…`;
}

export function edWrap(
  c: Ink,
  text: string,
  maxW: number,
  t: EdFont,
  options: { balanced?: boolean; maxLines?: number } = {}
): string[] {
  edSet(c, t);
  const measure = (s: string) => c.measureText(s).width;
  const tokens = text.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  const words: string[] = [];
  for (const token of tokens) {
    if (measure(token) <= maxW) {
      words.push(token);
      continue;
    }
    let chunk = '';
    for (const ch of Array.from(token)) {
      if (chunk && measure(chunk + ch) > maxW) {
        words.push(chunk);
        chunk = '';
      }
      chunk += ch;
    }
    if (chunk) words.push(chunk);
  }

  const rows: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measure(candidate) > maxW) {
      rows.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) rows.push(current);

  if (options.balanced && rows.length >= 2 && (!options.maxLines || rows.length <= options.maxLines)) {
    for (let i = rows.length - 2; i >= 0; i -= 1) {
      for (;;) {
        const parts = rows[i].split(' ');
        if (parts.length < 2) break;
        const shifted = `${parts.pop()} ${rows[i + 1]}`;
        const trimmed = parts.join(' ');
        if (
          measure(shifted) > maxW ||
          Math.abs(measure(trimmed) - measure(shifted)) >= Math.abs(measure(rows[i]) - measure(rows[i + 1]))
        ) {
          break;
        }
        rows[i] = trimmed;
        rows[i + 1] = shifted;
      }
    }
  }

  if (options.maxLines && rows.length > options.maxLines) {
    const capped = rows.slice(0, options.maxLines);
    const tail = rows.slice(options.maxLines - 1).join(' ');
    capped[options.maxLines - 1] = edTruncate(c, tail, maxW, t);
    return capped;
  }

  return rows;
}

export function edSafeLeading(c: Ink, rows: readonly string[], t: EdFont, nominal: number): number {
  edSet(c, t);
  let step = nominal;
  let prev: TextMetrics | undefined;
  for (const row of rows) {
    const m = c.measureText(row);
    if (prev) {
      step = Math.max(step, Math.ceil(prev.actualBoundingBoxDescent + m.actualBoundingBoxAscent + 4));
    }
    prev = m;
  }
  return step;
}

export function edMeasureLines(
  c: Ink,
  rows: readonly string[],
  t: EdFont,
  leadingRatio = 1.24
): { step: number; ascent: number; descent: number; height: number } {
  if (!rows.length) return { step: 0, ascent: 0, descent: 0, height: 0 };
  edSet(c, t);
  const first = c.measureText(rows[0] || '');
  const last = c.measureText(rows[rows.length - 1] || '');
  const ascent = Math.max(first.actualBoundingBoxAscent, t.size * 0.78);
  const descent = Math.max(last.actualBoundingBoxDescent, t.size * 0.22);
  const step = edSafeLeading(c, rows, t, Math.ceil(t.size * leadingRatio));
  const height = Math.ceil(ascent + Math.max(0, rows.length - 1) * step + descent);
  return { step, ascent, descent, height };
}

export function edDrawLine(
  c: Ink,
  text: string,
  x: number,
  topY: number,
  t: EdFont,
  align: CanvasTextAlign = 'left',
  color = '#111111'
): number {
  edSet(c, t);
  const m = c.measureText(text);
  const ascent = Math.max(m.actualBoundingBoxAscent, t.size * 0.78);
  const descent = Math.max(m.actualBoundingBoxDescent, t.size * 0.22);
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillText(text, x, topY + ascent);
  return Math.ceil(ascent + descent);
}

export function edDrawLines(
  c: Ink,
  rows: readonly string[],
  x: number,
  topY: number,
  t: EdFont,
  align: CanvasTextAlign = 'left',
  color = '#111111',
  leadingRatio = 1.24
): number {
  if (!rows.length) return 0;
  const { step, ascent, height } = edMeasureLines(c, rows, t, leadingRatio);
  edSet(c, t);
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  rows.forEach((row, idx) => {
    c.fillText(row, x, topY + ascent + idx * step);
  });
  return height;
}

export function edMeasureBox(c: Ink, text: string, t: EdFont): { width: number; ascent: number; descent: number; height: number } {
  edSet(c, t);
  const m = c.measureText(text);
  const ascent = Math.max(m.actualBoundingBoxAscent, t.size * 0.78);
  const descent = Math.max(m.actualBoundingBoxDescent, t.size * 0.22);
  return { width: m.width, ascent, descent, height: Math.ceil(ascent + descent) };
}

export function measureTrackedText(
  c: Ink,
  text: string,
  t: EdFont
): { width: number; ascent: number; descent: number; height: number } {
  const glyphs = Array.from(text);
  const noTrack: EdFont = { ...t, trackingEm: 0 };
  edSet(c, noTrack);
  const full = c.measureText(text);
  const ascent = Math.max(full.actualBoundingBoxAscent, t.size * 0.78);
  const descent = Math.max(full.actualBoundingBoxDescent, t.size * 0.22);
  if (!glyphs.length) {
    return { width: 0, ascent, descent, height: Math.ceil(ascent + descent) };
  }
  const trackingPx = (t.trackingEm ?? 0) * t.size;
  let glyphSum = 0;
  for (const ch of glyphs) {
    glyphSum += c.measureText(ch).width;
  }
  return {
    width: glyphSum + trackingPx * Math.max(0, glyphs.length - 1),
    ascent,
    descent,
    height: Math.ceil(ascent + descent),
  };
}

export function drawTrackedText(
  c: Ink,
  text: string,
  x: number,
  topY: number,
  t: EdFont,
  align: CanvasTextAlign = 'left',
  color = '#111111'
): { width: number; height: number } {
  const glyphs = Array.from(text);
  const metrics = measureTrackedText(c, text, t);
  if (!glyphs.length) return { width: 0, height: metrics.height };
  const trackingPx = (t.trackingEm ?? 0) * t.size;
  const noTrack: EdFont = { ...t, trackingEm: 0 };
  c.save();
  edSet(c, noTrack);
  c.fillStyle = color;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  let cursorX = x;
  if (align === 'center') cursorX = x - metrics.width / 2;
  else if (align === 'right' || align === 'end') cursorX = x - metrics.width;
  const baselineY = topY + metrics.ascent;
  for (let i = 0; i < glyphs.length; i++) {
    const ch = glyphs[i];
    c.fillText(ch, cursorX, baselineY);
    cursorX += c.measureText(ch).width + trackingPx;
  }
  c.restore();
  return { width: metrics.width, height: metrics.height };
}

/** Draw a rounded rectangle path using moveTo/lineTo/bezierCurveTo only (mock-canvas compatible). */
export function drawRoundedRectPath(c: Ink, x: number, y: number, w: number, h: number, radius: number): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const k = r * 0.55228475;
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.bezierCurveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.bezierCurveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.bezierCurveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
  c.lineTo(x, y + r);
  c.bezierCurveTo(x, y + r - k, x + r - k, y, x + r, y);
  c.closePath();
}

export function fillRoundedRect(
  c: Ink,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fillStyle: string,
  strokeStyle?: string,
  lineWidth = 1
): void {
  c.save();
  drawRoundedRectPath(c, x, y, w, h, radius);
  c.fillStyle = fillStyle;
  c.fill();
  if (strokeStyle) {
    c.strokeStyle = strokeStyle;
    c.lineWidth = lineWidth;
    c.stroke();
  }
  c.restore();
}

export function drawRule(c: Ink, x1: number, y1: number, x2: number, y2: number, color: string, lineWidth = 1): void {
  c.save();
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = lineWidth;
  c.stroke();
  c.restore();
}

export function drawLinearFill(
  c: Ink,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: ReadonlyArray<[number, string]>,
  horizontal = false
): void {
  c.save();
  if (typeof c.createLinearGradient === 'function') {
    const grad = horizontal ? c.createLinearGradient(x, y, x + w, y) : c.createLinearGradient(x, y, x, y + h);
    if (grad && typeof grad.addColorStop === 'function') {
      for (const [offset, color] of stops) grad.addColorStop(offset, color);
      c.fillStyle = grad;
      c.fillRect(x, y, w, h);
    } else if (stops.length > 0) {
      c.fillStyle = stops[stops.length - 1][1];
      c.fillRect(x, y, w, h);
    }
  } else if (stops.length > 0) {
    c.fillStyle = stops[stops.length - 1][1];
    c.fillRect(x, y, w, h);
  }
  c.restore();
}

/** Mathematically concentric circular avatar using c.ellipse for test bounds & precision. */
export function drawCircularAvatar(
  c: Ink,
  cameo: Cameo,
  cx: number,
  cy: number,
  radius: number,
  options: {
    ringColor: string;
    ringWidth?: number;
    bgColor: string;
    textColor: string;
    glowColor?: string;
    glowBlur?: number;
  }
): void {
  const ringW = options.ringWidth ?? Math.max(2.5, radius * 0.06);
  const innerR = Math.max(4, radius - ringW - 1.5);
  c.save();

  if (options.glowColor && options.glowBlur) {
    c.save();
    c.shadowColor = options.glowColor;
    c.shadowBlur = options.glowBlur;
    c.beginPath();
    c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
    c.fillStyle = options.bgColor;
    c.fill();
    c.restore();
  }

  c.beginPath();
  c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
  c.fillStyle = options.bgColor;
  c.fill();

  c.save();
  c.beginPath();
  c.ellipse(cx, cy, innerR, innerR, 0, 0, Math.PI * 2);
  c.clip();

  if (cameo.image && cameo.image.naturalWidth > 0 && cameo.image.naturalHeight > 0) {
    const { naturalWidth: iw, naturalHeight: ih } = cameo.image;
    const d = innerR * 2;
    const scale = Math.max(d / iw, d / ih);
    const sw = d / scale;
    const sh = d / scale;
    c.drawImage(cameo.image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, cx - innerR, cy - innerR, d, d);
  } else {
    const glyph = cameo.avatarEmoji || cameo.monogram || '?';
    if (cameo.avatarEmoji) {
      c.font = `${Math.round(innerR * 1.1)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    } else {
      const f = edFit(c, glyph, innerR * 1.45, edFont(DISPLAY_FONT, Math.round(innerR * 0.92), 800), 10);
      edSet(c, f);
    }
    c.fillStyle = options.textColor;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const m = c.measureText(glyph);
    const baseline = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    c.fillText(glyph, cx, baseline);
  }
  c.restore();

  c.beginPath();
  c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
  c.strokeStyle = options.ringColor;
  c.lineWidth = ringW;
  c.stroke();

  c.restore();
}

/**
 * Draws the cover or table photo inside (x, y, maxW, maxH).
 * Box covers (photo = false) keep exact natural aspect ratio via 5-arg drawImage (zero title crop).
 * Table photos (photo = true) center-crop cleanly via 9-arg drawImage.
 */
export function drawFittedPlate(
  c: Ink,
  img: HTMLImageElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  photo: boolean,
  options: {
    borderRadius?: number;
    borderColor?: string;
    borderWidth?: number;
    shadowColor?: string;
    shadowBlur?: number;
    padding?: number;
    bgColor?: string;
  } = {}
): { x: number; y: number; w: number; h: number } {
  const pad = options.padding ?? 0;
  const availW = Math.max(10, maxW - pad * 2);
  const availH = Math.max(10, maxH - pad * 2);
  const radius = options.borderRadius ?? 0;

  let dw = availW;
  let dh = availH;
  if (!photo && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    dw = img.naturalWidth * scale;
    dh = img.naturalHeight * scale;
  }

  const dx = x + (maxW - dw) / 2;
  const dy = y + (maxH - dh) / 2;

  c.save();
  if (options.bgColor) {
    fillRoundedRect(c, dx - pad, dy - pad, dw + pad * 2, dh + pad * 2, radius + pad, options.bgColor);
  }
  if (options.shadowColor && options.shadowBlur) {
    c.save();
    c.shadowColor = options.shadowColor;
    c.shadowBlur = options.shadowBlur;
    drawRoundedRectPath(c, dx, dy, dw, dh, radius);
    c.fillStyle = '#000000';
    c.fill();
    c.restore();
  }

  c.save();
  if (radius > 0) {
    drawRoundedRectPath(c, dx, dy, dw, dh, radius);
    c.clip();
  }
  if (photo && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(dw / img.naturalWidth, dh / img.naturalHeight);
    const sw = dw / scale;
    const sh = dh / scale;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, dx, dy, dw, dh);
  } else {
    c.drawImage(img, dx, dy, dw, dh);
  }
  c.restore();

  if (options.borderColor && (options.borderWidth ?? 2) > 0) {
    c.save();
    drawRoundedRectPath(c, dx - pad, dy - pad, dw + pad * 2, dh + pad * 2, radius + pad);
    c.strokeStyle = options.borderColor;
    c.lineWidth = options.borderWidth ?? 2;
    c.stroke();
    c.restore();
  }
  c.restore();

  return { x: dx - pad, y: dy - pad, w: dw + pad * 2, h: dh + pad * 2 };
}

export interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function fitCoverBox(
  img: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>,
  maxX: number,
  maxY: number,
  maxW: number,
  maxH: number,
  align: { x?: 'left' | 'center' | 'right'; y?: 'top' | 'center' | 'bottom' } = {}
): BoxRect {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!(iw > 0 && ih > 0) || maxW <= 0 || maxH <= 0) {
    return { x: maxX, y: maxY, w: Math.max(0, maxW), h: Math.max(0, maxH) };
  }
  const scale = Math.min(maxW / iw, maxH / ih);
  const w = Math.round(iw * scale);
  const h = Math.round(ih * scale);
  const ax = align.x ?? 'center';
  const ay = align.y ?? 'center';
  const x = ax === 'left' ? maxX : ax === 'right' ? maxX + (maxW - w) : maxX + Math.round((maxW - w) / 2);
  const y = ay === 'top' ? maxY : ay === 'bottom' ? maxY + (maxH - h) : maxY + Math.round((maxH - h) / 2);
  return { x, y, w, h };
}

/** Draws an image strictly into `rect`, preserving aspect for covers (5-arg) or center-cropping photos (9-arg). */
export function drawCoverInRect(
  c: Ink,
  img: HTMLImageElement,
  rect: BoxRect,
  photo: boolean,
  options: {
    borderRadius?: number;
    borderColor?: string;
    borderWidth?: number;
    shadowColor?: string;
    shadowBlur?: number;
    padding?: number;
    bgColor?: string;
  } = {}
): BoxRect {
  const pad = options.padding ?? 0;
  const radius = options.borderRadius ?? 0;
  const outer: BoxRect = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };

  c.save();
  if (options.bgColor) {
    fillRoundedRect(c, outer.x, outer.y, outer.w, outer.h, radius + pad, options.bgColor);
  }
  if (options.shadowColor && options.shadowBlur) {
    c.save();
    c.shadowColor = options.shadowColor;
    c.shadowBlur = options.shadowBlur;
    drawRoundedRectPath(c, rect.x, rect.y, rect.w, rect.h, radius);
    c.fillStyle = '#000000';
    c.fill();
    c.restore();
  }

  c.save();
  if (radius > 0) {
    drawRoundedRectPath(c, rect.x, rect.y, rect.w, rect.h, radius);
    c.clip();
  }
  if (photo && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(rect.w / img.naturalWidth, rect.h / img.naturalHeight);
    const sw = rect.w / scale;
    const sh = rect.h / scale;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, rect.x, rect.y, rect.w, rect.h);
  } else {
    c.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  }
  c.restore();

  if (options.borderColor && (options.borderWidth ?? 2) > 0) {
    c.save();
    drawRoundedRectPath(c, outer.x, outer.y, outer.w, outer.h, radius + pad);
    c.strokeStyle = options.borderColor;
    c.lineWidth = options.borderWidth ?? 2;
    c.stroke();
    c.restore();
  }
  c.restore();
  return outer;
}

/**
 * Draw an image edge-to-edge covering `rect` without distortion, shifting the crop
 * window vertically according to `focalY` (`0` = top, `0.5` = center, `1` = bottom).
 */
export function drawFullBleedCover(
  c: Ink,
  img: HTMLImageElement,
  rect: BoxRect,
  focalY = 0.5,
  maxSourceHeightFraction?: number
): BoxRect {
  c.save();
  c.beginPath();
  c.moveTo(rect.x, rect.y);
  c.lineTo(rect.x + rect.w, rect.y);
  c.lineTo(rect.x + rect.w, rect.y + rect.h);
  c.lineTo(rect.x, rect.y + rect.h);
  c.closePath();
  c.clip();
  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(rect.w / img.naturalWidth, rect.h / img.naturalHeight);
    let sw = rect.w / scale;
    let sh = rect.h / scale;
    if (maxSourceHeightFraction && maxSourceHeightFraction > 0 && maxSourceHeightFraction < 1) {
      const maxSh = img.naturalHeight * maxSourceHeightFraction;
      if (sh > maxSh) {
        const zoom = maxSh / sh;
        sh *= zoom;
        sw *= zoom;
      }
    }
    const sx = (img.naturalWidth - sw) / 2;
    const clampedFocal = Math.max(0, Math.min(1, focalY));
    const sy = Math.max(0, Math.min(img.naturalHeight - sh, (img.naturalHeight - sh) * clampedFocal));
    c.drawImage(img, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
  } else {
    c.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  }
  c.restore();
  return rect;
}

export function measureScoreWithUnit(
  c: Ink,
  scoreText: string,
  unitText: string,
  scoreFont: EdFont,
  unitFont: EdFont,
  gapPx = 9
): { width: number; height: number; scoreW: number; unitW: number; ascent: number; descent: number } {
  const sb = edMeasureBox(c, scoreText, scoreFont);
  const ub = edMeasureBox(c, unitText, unitFont);
  const ascent = Math.max(sb.ascent, ub.ascent);
  const descent = Math.max(sb.descent, ub.descent);
  return {
    width: sb.width + gapPx + ub.width,
    height: Math.ceil(ascent + descent),
    scoreW: sb.width,
    unitW: ub.width,
    ascent,
    descent,
  };
}

export function drawScoreWithUnit(
  c: Ink,
  scoreText: string,
  unitText: string,
  x: number,
  topY: number,
  scoreFont: EdFont,
  unitFont: EdFont,
  align: 'left' | 'center' | 'right',
  scoreColor: string,
  unitColor = scoreColor,
  gapPx = 9
): { width: number; height: number } {
  const m = measureScoreWithUnit(c, scoreText, unitText, scoreFont, unitFont, gapPx);
  const startX = align === 'right' ? x - m.width : align === 'center' ? x - m.width / 2 : x;
  const baseline = topY + m.ascent;

  edSet(c, scoreFont);
  c.fillStyle = scoreColor;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(scoreText, startX, baseline);

  edSet(c, unitFont);
  c.fillStyle = unitColor;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(unitText, startX + m.scoreW + gapPx, baseline);

  return { width: m.width, height: m.height };
}

/** Downscales & heavily blurs an image into an ambient color backdrop so box cover text never ghosts behind headlines. */
export function drawBlurredBackdrop(
  c: Ink,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.24
): void {
  if (!(img.naturalWidth > 0 && img.naturalHeight > 0)) return;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const tiny = document.createElement('canvas');
      tiny.width = 24;
      tiny.height = 24;
      const tctx = tiny.getContext('2d');
      if (tctx) {
        tctx.imageSmoothingEnabled = true;
        tctx.imageSmoothingQuality = 'high';
        if ('filter' in tctx) {
          tctx.filter = 'blur(4px)';
        }
        tctx.drawImage(img, 0, 0, tiny.width, tiny.height);
        c.save();
        c.globalAlpha = alpha;
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = 'high';
        c.drawImage(tiny, x, y, w, h);
        c.restore();
        return;
      }
    }
  } catch {
    // Fallback below when offscreen canvas or filter is unavailable (e.g. non-DOM tests).
  }
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  c.save();
  c.globalAlpha = Math.min(0.08, alpha * 0.4);
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  c.restore();
}

export type HeroKind = 'single_winner' | 'co_winners' | 'multi_tie' | 'win_only' | 'coop';

export interface HeroWinnerDisplay {
  playerId: string;
  playerName: string;
  scoreFormatted?: string;
  cameo: Cameo;
}

export interface BoardRowDisplay {
  playerId?: string;
  rankText: string;
  playerName: string;
  scoreFormatted?: string;
  deltaText?: string;
  scorePercentage?: number;
  isWinner?: boolean;
  color?: string;
  monogram?: string;
  avatarEmoji?: string;
  avatarUrl?: string;
}

export type EditorialDensityTier = 'rich' | 'balanced' | 'compact';
export type RunnerAvatarMap = ReadonlyMap<string, HTMLImageElement | null>;

export interface MatchVitalItem {
  label: string;
  value: string;
}

export interface MatchVitals {
  playLabel: string;
  tableAvg?: number;
  spread?: number;
  marginText?: string;
  winModeLabel: string;
  magazineItems: MatchVitalItem[];
  magazineStripItems: MatchVitalItem[];
}

export function pickDispatchTypography(
  dispatchText: string,
  hasDrama: boolean,
  compactMode: boolean
): { size: number; leadRatio: number } {
  const len = dispatchText.trim().length;
  if (!compactMode) {
    if (len <= 165) return { size: hasDrama ? 28 : 30, leadRatio: 1.42 };
    if (len <= 215) return { size: hasDrama ? 25 : 27, leadRatio: 1.40 };
    return { size: hasDrama ? 22 : 23, leadRatio: 1.36 };
  }
  if (len <= 165) return { size: hasDrama ? 22 : 24, leadRatio: 1.36 };
  if (len <= 215) return { size: hasDrama ? 20 : 22, leadRatio: 1.34 };
  return { size: hasDrama ? 19 : 20, leadRatio: 1.30 };
}

export function computeEditorialDensityTier(
  d: SessionShareCardData,
  runnerCount: number
): EditorialDensityTier {
  const dispatchLen = (d.customDispatch || d.dispatch || '').trim().length;
  const dramaLen = d.historicalDrama?.trim().length ?? 0;

  if (
    runnerCount >= 5 ||
    dispatchLen >= 230 ||
    (runnerCount >= 4 && (dispatchLen > 190 || dramaLen > 0))
  ) {
    return 'compact';
  }
  if (runnerCount <= 3 && dispatchLen <= 190 && dramaLen <= 75) {
    return 'rich';
  }
  return 'balanced';
}

export function computeMatchVitals(d: SessionShareCardData): MatchVitals {
  const playLabel = d.playNumber > 0 ? `#${d.playNumber}` : d.playerCountFormatted || '—';
  const winModeLabel = d.lowestScoreWins ? 'LOW WINS' : 'HIGH WINS';

  if (d.mode === 'points' && d.leaderboard && d.leaderboard.length > 0) {
    const valid = d.leaderboard.filter((p) => Number.isFinite(p.score));
    if (valid.length > 0) {
      const scores = valid.map((p) => p.score);
      const sum = scores.reduce((acc, v) => acc + v, 0);
      const tableAvg = Math.round(sum / scores.length);
      const spread = Math.max(0, Math.max(...scores) - Math.min(...scores));
      const winners = valid.filter((p) => p.isWinner);
      const nonWinners = valid.filter((p) => !p.isWinner);

      let marginText = `${spread} PTS`;
      if (winners.length === 1 && nonWinners.length >= 1) {
        const diff = Math.abs(winners[0].score - nonWinners[0].score);
        marginText = `${d.lowestScoreWins ? '-' : '+'}${diff}`;
      } else if (winners.length >= 2) {
        marginText = 'TIED';
      }

      return {
        playLabel,
        tableAvg,
        spread,
        marginText,
        winModeLabel,
        magazineItems: [
          { label: 'PLAY', value: playLabel },
          { label: 'TABLE AVG', value: String(tableAvg) },
          { label: 'SPREAD', value: `${spread} PTS` },
        ],
        magazineStripItems: [
          { label: 'PLAY', value: playLabel },
          { label: 'TABLE AVG', value: String(tableAvg) },
          { label: 'SPREAD', value: `${spread} PTS` },
          { label: 'WIN MODE', value: winModeLabel },
        ],
      };
    }
  }

  if (d.mode === 'coop') {
    const outcomeFull = d.coopOutcome === 'won' ? 'CO-OP WON' : 'CO-OP LOST';
    const durVal = d.durationFormatted || d.playerCountFormatted || '—';
    const squadVal = d.playerCountFormatted || 'SQUAD';
    return {
      playLabel,
      winModeLabel: 'CO-OP',
      magazineItems: [
        { label: 'PLAY', value: playLabel },
        { label: 'STATUS', value: outcomeFull },
        { label: 'TABLE', value: squadVal },
      ],
      magazineStripItems: [
        { label: 'PLAY', value: playLabel },
        { label: 'STATUS', value: outcomeFull },
        { label: 'TIME', value: durVal },
        { label: 'TABLE', value: squadVal },
      ],
    };
  }

  const durVal = d.durationFormatted || 'STANDARD';
  const pVal = d.playerCountFormatted || '—';
  return {
    playLabel,
    winModeLabel: 'WIN / LOSS',
    magazineItems: [
      { label: 'PLAY', value: playLabel },
      { label: 'DURATION', value: durVal },
      { label: 'TABLE', value: pVal },
    ],
    magazineStripItems: [
      { label: 'PLAY', value: playLabel },
      { label: 'DURATION', value: durVal },
      { label: 'TABLE', value: pVal },
      { label: 'MODE', value: 'WIN / LOSS' },
    ],
  };
}

export function drawRunnerAvatar(
  c: Ink,
  row: Pick<BoardRowDisplay, 'playerName' | 'color' | 'monogram' | 'avatarEmoji'>,
  avatarImg: HTMLImageElement | null | undefined,
  cx: number,
  cy: number,
  radius: number,
  options: {
    ringColor: string;
    ringWidth?: number;
    fallbackBg?: string;
    textColor?: string;
  }
): void {
  const ringW = options.ringWidth ?? 2;
  const innerR = Math.max(3, radius - ringW - 1);
  c.save();

  const fillBg = row.color?.trim() || options.fallbackBg || '#475569';
  c.beginPath();
  c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
  c.fillStyle = fillBg;
  c.fill();

  c.save();
  c.beginPath();
  c.ellipse(cx, cy, innerR, innerR, 0, 0, Math.PI * 2);
  c.clip();

  if (avatarImg && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
    const { naturalWidth: iw, naturalHeight: ih } = avatarImg;
    const d = innerR * 2;
    const scale = Math.max(d / iw, d / ih);
    const sw = d / scale;
    const sh = d / scale;
    c.drawImage(avatarImg, (iw - sw) / 2, (ih - sh) / 2, sw, sh, cx - innerR, cy - innerR, d, d);
  } else {
    const fallbackChar = row.playerName.trim().charAt(0).toUpperCase() || '?';
    const glyph = row.monogram || row.avatarEmoji || fallbackChar;
    if (!row.monogram && row.avatarEmoji) {
      c.font = `${Math.round(innerR * 1.05)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    } else {
      const f = edFit(c, glyph, innerR * 1.45, edFont(DISPLAY_FONT, Math.round(innerR * 0.96), 800), 9);
      edSet(c, f);
    }
    c.fillStyle = options.textColor ?? '#FFFFFF';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const m = c.measureText(glyph);
    const baseline = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    c.fillText(glyph, cx, baseline);
  }
  c.restore();

  c.beginPath();
  c.ellipse(cx, cy, radius, radius, 0, 0, Math.PI * 2);
  c.strokeStyle = options.ringColor;
  c.lineWidth = ringW;
  c.stroke();

  c.restore();
}

export interface PartitionedPlayers {
  heroKind: HeroKind;
  heroBadge: string;
  heroWinners: HeroWinnerDisplay[];
  heroScoreFormatted?: string;
  heroLeadText: string;
  heroLeadShort: string;
  coopWon?: boolean;
  boardTitle: string;
  boardRows: BoardRowDisplay[];
  boardOverflow: number;
  twoColumnBoard: boolean;
}

export interface LayoutSectionBox {
  name: string;
  top: number;
  bottom: number;
  height: number;
}

export interface WinnerHeroInput {
  avatarDiameter: number;
  scoreFontSize: number;
  contentWidth: number;
  contentHeight: number;
  boxWidth: number;
  boxHeight: number;
  gapToRunners?: number;
}

export interface WinnerHeroMetrics extends WinnerHeroInput {
  fillWidthRatio: number;
  fillHeightRatio: number;
}

export interface EditorialGeometricAudit {
  winnerCenterX?: number;
  winnerContainerCenterX?: number;
  mastheadWidth?: number;
  mastheadFontSize?: number;
  mastheadTrackingRatio?: number;
  headerBottomY?: number;
  heroBottomY?: number;
  interlocking?: {
    leftTop: number;
    leftBottom: number;
    rightTop: number;
    rightBottom: number;
  };
  runnersBoxWidth?: number;
  winnerHero?: WinnerHeroInput;
}

export interface AdaptiveLayoutMetrics {
  sections: LayoutSectionBox[];
  gaps: Record<string, number>;
  maxGap: number;
  bottomY: number;
  totalUsedHeight: number;
  boxPaddings: Record<string, { padTop: number; padBottom: number }>;
  coverAudit?: {
    imageRect: BoxRect;
    frameRect: BoxRect;
    leftColTop?: number;
    leftColBottom?: number;
    rightColTop?: number;
    rightColBottom?: number;
  };
  winnerCenterX?: number;
  winnerContainerCenterX?: number;
  winnerCenterDelta?: number;
  mastheadWidth?: number;
  mastheadFontSize?: number;
  mastheadTrackingRatio?: number;
  headerBottomY?: number;
  heroBottomY?: number;
  interlocking?: {
    leftTop: number;
    leftBottom: number;
    rightTop: number;
    rightBottom: number;
  };
  runnersBoxWidth?: number;
  winnerHero?: WinnerHeroMetrics;
}

export function buildLayoutMetrics(
  sections: LayoutSectionBox[],
  boxPaddings: Record<string, { padTop: number; padBottom: number }> = {},
  coverAudit?: AdaptiveLayoutMetrics['coverAudit'],
  audit?: EditorialGeometricAudit
): AdaptiveLayoutMetrics {
  const gaps: Record<string, number> = {};
  let maxGap = 0;
  for (let i = 0; i < sections.length - 1; i += 1) {
    const gap = Math.round(sections[i + 1].top - sections[i].bottom);
    gaps[`${sections[i].name}->${sections[i + 1].name}`] = gap;
    if (gap > maxGap) maxGap = gap;
  }
  const bottomY = sections.length ? Math.round(sections[sections.length - 1].bottom) : 0;
  const totalUsedHeight = sections.length ? Math.round(sections[sections.length - 1].bottom - sections[0].top) : 0;
  const winnerCenterDelta =
    typeof audit?.winnerCenterX === 'number' && typeof audit?.winnerContainerCenterX === 'number'
      ? Math.round(Math.abs(audit.winnerCenterX - audit.winnerContainerCenterX) * 10) / 10
      : undefined;
  const wh = audit?.winnerHero;
  const winnerHero: WinnerHeroMetrics | undefined = wh
    ? {
        ...wh,
        fillWidthRatio: Math.round((wh.contentWidth / Math.max(1, wh.boxWidth)) * 1000) / 1000,
        fillHeightRatio: Math.round((wh.contentHeight / Math.max(1, wh.boxHeight)) * 1000) / 1000,
      }
    : undefined;
  return {
    sections,
    gaps,
    maxGap,
    bottomY,
    totalUsedHeight,
    boxPaddings,
    coverAudit,
    winnerCenterX: audit?.winnerCenterX,
    winnerContainerCenterX: audit?.winnerContainerCenterX,
    winnerCenterDelta,
    mastheadWidth: audit?.mastheadWidth,
    mastheadFontSize: audit?.mastheadFontSize,
    mastheadTrackingRatio: audit?.mastheadTrackingRatio,
    headerBottomY: audit?.headerBottomY,
    heroBottomY: audit?.heroBottomY,
    interlocking: audit?.interlocking,
    runnersBoxWidth: audit?.runnersBoxWidth,
    winnerHero,
  };
}

function seedHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function drawVinylDisc(
  c: Ink,
  cx: number,
  cy: number,
  radius: number,
  primaryColor: string,
  accentColor: string
): void {
  const r = Math.max(8, radius);
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2);
  c.fillStyle = primaryColor;
  c.fill();

  c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(cx, cy, Math.max(4, r * 0.66), Math.max(4, r * 0.66), 0, 0, Math.PI * 2);
  c.stroke();

  c.beginPath();
  c.ellipse(cx, cy, Math.max(4, r * 0.36), Math.max(4, r * 0.36), 0, 0, Math.PI * 2);
  c.fillStyle = accentColor;
  c.fill();

  c.beginPath();
  c.ellipse(cx, cy, 2, 2, 0, 0, Math.PI * 2);
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.restore();
}

export function drawVinylAndEqualizer(
  c: Ink,
  x: number,
  y: number,
  w: number,
  h: number,
  primaryColor: string,
  accentColor: string,
  seedText: string
): void {
  if (w < 60 || h < 24) return;
  const r = Math.min(18, Math.floor((h - 6) / 2));
  const cy = y + Math.round(h / 2);
  const discCx = x + w - r - 2;

  c.save();
  // Vinyl disc (concentric rings + coral center label)
  c.beginPath();
  c.ellipse(discCx, cy, r, r, 0, 0, Math.PI * 2);
  c.fillStyle = primaryColor;
  c.fill();

  c.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(discCx, cy, Math.max(4, r * 0.68), Math.max(4, r * 0.68), 0, 0, Math.PI * 2);
  c.stroke();

  c.beginPath();
  c.ellipse(discCx, cy, Math.max(4, r * 0.36), Math.max(4, r * 0.36), 0, 0, Math.PI * 2);
  c.fillStyle = accentColor;
  c.fill();

  c.beginPath();
  c.ellipse(discCx, cy, 2, 2, 0, 0, Math.PI * 2);
  c.fillStyle = '#FFFFFF';
  c.fill();

  // 9 slender equalizer bars immediately left of the vinyl disc
  const bars = 9;
  const barW = 3;
  const gap = 4;
  const eqEndX = discCx - r - 14;
  const maxBarH = Math.min(26, h - 8);
  let state = seedHash(seedText || 'vinyl-eq');
  for (let i = 0; i < bars; i += 1) {
    state = (Math.imul(state ^ (i + 31), 1664525) + 1013904223) >>> 0;
    const bx = eqEndX - (bars - 1 - i) * (barW + gap) - barW;
    if (bx < x) continue;
    const pct = 0.28 + ((state % 72) / 100);
    const bh = Math.max(6, Math.round(maxBarH * pct));
    c.fillStyle = i % 3 === 1 ? accentColor : primaryColor;
    c.fillRect(bx, cy + Math.round(maxBarH / 2) - bh, barW, bh);
  }
  c.restore();
}

export function partitionSharePlayers(d: SessionShareCardData, cameos: readonly Cameo[]): PartitionedPlayers {
  const cameoMap = new Map<string, Cameo>();
  for (const cm of cameos) cameoMap.set(cm.playerId, cm);

  const cameoFor = (p: { playerId: string; monogram: string; avatarEmoji?: string }): Cameo =>
    cameoMap.get(p.playerId) ?? {
      playerId: p.playerId,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      image: null,
    };

  if (d.mode === 'coop') {
    const won = d.coopOutcome === 'won';
    const rows: BoardRowDisplay[] = (d.teamPlayers ?? []).map((p, idx) => ({
      playerId: p.playerId,
      rankText: String(idx + 1).padStart(2, '0'),
      playerName: p.playerName,
      color: p.color,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      avatarUrl: p.avatarUrl,
    }));
    const overflow = d.overflowTeamCount ?? 0;
    return {
      heroKind: 'coop',
      heroBadge: won ? 'CO-OP VICTORY' : 'CO-OP DEFEAT',
      heroWinners: [],
      heroScoreFormatted: d.teamScoreFormatted,
      heroLeadText: won ? 'All players prevailed together' : 'The table fell short together',
      heroLeadShort: won ? 'TEAM WIN' : 'TEAM LOSS',
      coopWon: won,
      boardTitle: 'THE SQUAD',
      boardRows: rows,
      boardOverflow: overflow,
      twoColumnBoard: rows.length >= 4,
    };
  }

  if (d.mode === 'win_only') {
    const winners = d.winners ?? [];
    const others = d.otherPlayers ?? [];
    const overflow = d.overflowOtherCount ?? 0;
    const rows: BoardRowDisplay[] = others.map((p) => ({
      playerId: p.playerId,
      rankText: '—',
      playerName: p.playerName,
      color: p.color,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      avatarUrl: p.avatarUrl,
    }));
    const heroWinners: HeroWinnerDisplay[] = winners.map((w) => ({
      playerId: w.playerId,
      playerName: w.playerName,
      cameo: cameoFor(w),
    }));
    return {
      heroKind: 'win_only',
      heroBadge: winners.length > 1 ? `SHARED WIN · ${winners.length}` : 'WINNER',
      heroWinners,
      heroLeadText: winners.length > 1 ? `${winners.length} players claimed victory` : 'Table victory',
      heroLeadShort: winners.length > 1 ? `${winners.length} WINNERS` : 'VICTORY',
      boardTitle: 'ALSO AT THE TABLE',
      boardRows: rows,
      boardOverflow: overflow,
      twoColumnBoard: rows.length >= 4,
    };
  }

  // Points mode
  const all = d.leaderboard ?? [];
  const winners = all.filter((p) => p.isWinner);
  const nonWinners = all.filter((p) => !p.isWinner);
  const overflow = d.overflowPlayerCount ?? 0;

  if (winners.length >= 3 || winners.length === 0) {
    // 3+ way tie: Hero shows shared win summary only; full standings shown once below (zero duplication).
    const rows: BoardRowDisplay[] = all.map((p) => ({
      playerId: p.playerId,
      rankText: String(p.rank || 1).padStart(2, '0'),
      playerName: p.playerName,
      scoreFormatted: p.scoreFormatted,
      deltaText: p.gapFromLeaderText,
      scorePercentage: p.scorePercentage,
      isWinner: p.isWinner,
      color: p.color,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      avatarUrl: p.avatarUrl,
    }));
    return {
      heroKind: 'multi_tie',
      heroBadge: winners.length >= 3 ? `SHARED WIN · ${winners.length} TIED` : 'FINAL RESULTS',
      heroWinners: [],
      heroScoreFormatted: winners[0]?.scoreFormatted,
      heroLeadText: winners.length >= 3 ? `${winners.length}-way tie for 1st place` : '',
      heroLeadShort: winners.length >= 3 ? `${winners.length}-WAY TIE` : 'FINAL',
      boardTitle: 'STANDINGS',
      boardRows: rows,
      boardOverflow: overflow,
      twoColumnBoard: rows.length >= 4,
    };
  }

  // 1 or 2 winners: showcased in Hero, strictly OMITTED from scoreboard below.
  const firstNonWinnerGap = nonWinners[0]?.gapFromLeaderText ?? '';
  let leadText = winners[0]?.microTag ?? '';
  let leadShort = leadText ? leadText.toUpperCase() : 'VICTORY';
  if (winners.length === 1 && firstNonWinnerGap) {
    if (d.lowestScoreWins && firstNonWinnerGap.startsWith('+')) {
      leadText = `${firstNonWinnerGap.slice(1)} pts lower`;
      leadShort = `-${firstNonWinnerGap.slice(1)} LOW`;
    } else if (!d.lowestScoreWins && firstNonWinnerGap.startsWith('-')) {
      leadText = `${firstNonWinnerGap.slice(1)} pts ahead`;
      leadShort = `+${firstNonWinnerGap.slice(1)} GAP`;
    }
  } else if (winners.length === 2) {
    leadText = 'Shared 1st place';
    leadShort = 'TIED 1ST';
  }

  const startRank = winners.length + 1;
  const sortedRunners = [...nonWinners].sort((a, b) => {
    const aValid = typeof a.score === 'number' && Number.isFinite(a.score);
    const bValid = typeof b.score === 'number' && Number.isFinite(b.score);
    if (!aValid && !bValid) return 0;
    if (!aValid) return 1;
    if (!bValid) return -1;
    return d.lowestScoreWins ? a.score - b.score : b.score - a.score;
  });

  let prevRank = startRank;
  const rows: BoardRowDisplay[] = sortedRunners.map((p, idx) => {
    let rank = startRank + idx;
    if (idx === 0) {
      rank = startRank;
    } else {
      const prev = sortedRunners[idx - 1];
      const bothFinite =
        typeof p.score === 'number' &&
        Number.isFinite(p.score) &&
        typeof prev.score === 'number' &&
        Number.isFinite(prev.score);
      if (bothFinite && p.score === prev.score) {
        rank = prevRank;
      }
    }
    prevRank = rank;
    return {
      playerId: p.playerId,
      rankText: String(rank).padStart(2, '0'),
      playerName: p.playerName,
      scoreFormatted: p.scoreFormatted,
      deltaText: p.gapFromLeaderText,
      scorePercentage: p.scorePercentage,
      color: p.color,
      monogram: p.monogram,
      avatarEmoji: p.avatarEmoji,
      avatarUrl: p.avatarUrl,
    };
  });

  return {
    heroKind: winners.length === 2 ? 'co_winners' : 'single_winner',
    heroBadge: winners.length === 2 ? 'SHARED WIN' : 'WINNER',
    heroWinners: winners.map((w) => ({
      playerId: w.playerId,
      playerName: w.playerName,
      scoreFormatted: w.scoreFormatted,
      cameo: cameoFor(w),
    })),
    heroScoreFormatted: winners[0]?.scoreFormatted,
    heroLeadText: leadText,
    heroLeadShort: leadShort,
    boardTitle: 'RUNNERS-UP',
    boardRows: rows,
    boardOverflow: overflow,
    twoColumnBoard: rows.length >= 4,
  };
}

export function resolveMagazineFocalY(
  img: HTMLImageElement,
  mode: 'session' | 'digest',
  isPhoto: boolean
): number {
  if (isPhoto) return 0.5;
  const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
  if (mode === 'session') {
    return aspect < 0.85 ? 0.98 : aspect <= 1.15 ? 0.62 : 0.5;
  }
  return aspect < 0.85 ? 0.9 : aspect <= 1.15 ? 0.58 : 0.5;
}

export interface MeasuredMastheadLayout {
  size: number;
  width: number;
  trackingRatio: number;
  inkTop: number;
  baselineY: number;
  inkBottom: number;
  pillTop: number;
  pillH: number;
  yCenter: number;
  pillBottom: number;
  headerBottomY: number;
}

export function measureMagazineMasthead(c: Ink, wordmark = 'TABLETOP'): MeasuredMastheadLayout {
  const trackingRatio = 0.03;
  let size = 136;
  let mastF = edFont(MASTHEAD_FONT, size, 800, false, trackingRatio);
  let mastM = measureTrackedText(c, wordmark, mastF);
  while (mastM.width > 965 && size > 120) {
    size -= 1;
    mastF = edFont(MASTHEAD_FONT, size, 800, false, trackingRatio);
    mastM = measureTrackedText(c, wordmark, mastF);
  }

  edSet(c, edFont(MASTHEAD_FONT, size, 800, false, 0));
  const raw = c.measureText(wordmark);
  const inkAscent =
    Number.isFinite(raw.actualBoundingBoxAscent) && raw.actualBoundingBoxAscent > 0
      ? raw.actualBoundingBoxAscent
      : size * 0.72;
  const inkDescent =
    Number.isFinite(raw.actualBoundingBoxDescent) && raw.actualBoundingBoxDescent >= 0
      ? raw.actualBoundingBoxDescent
      : size * 0.02;

  const inkTop = 42;
  const baselineY = Math.round(inkTop + inkAscent);
  const inkBottom = Math.round(baselineY + inkDescent);
  const pillTop = inkBottom + 28;
  const pillH = 38;
  const yCenter = pillTop + Math.round(pillH / 2);
  const pillBottom = pillTop + pillH;
  const headerBottomY = pillBottom + 28;

  return {
    size,
    width: Math.round(mastM.width),
    trackingRatio,
    inkTop,
    baselineY,
    inkBottom,
    pillTop,
    pillH,
    yCenter,
    pillBottom,
    headerBottomY,
  };
}

export function drawMagazineMasthead(
  c: Ink,
  options: {
    bgColor: string | null;
    pillText: string;
    pillBg: string;
    metaText: string;
    padX?: number;
    headerH?: number;
    wordmark?: string;
    textShadow?: boolean;
  }
): { mastheadWidth: number; mastheadFontSize: number; mastheadTrackingRatio: number; headerBottomY: number } {
  const padX = options.padX ?? 52;
  const wordmark = options.wordmark ?? 'TABLETOP';
  const ivory = '#FAF9F6';

  const m = measureMagazineMasthead(c, wordmark);
  const headerH = options.headerH ?? m.headerBottomY;

  if (options.bgColor) {
    c.fillStyle = options.bgColor;
    c.fillRect(0, 0, ED_W, headerH);
  }

  const glyphs = Array.from(wordmark);
  const trackingPx = m.size * m.trackingRatio;
  c.save();
  edSet(c, edFont(MASTHEAD_FONT, m.size, 800, false, 0));
  c.fillStyle = ivory;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  if (options.textShadow) {
    c.shadowColor = 'rgba(0, 0, 0, 0.22)';
    c.shadowBlur = 6;
  }
  let cursorX = ED_W / 2 - m.width / 2;
  for (const ch of glyphs) {
    c.fillText(ch, cursorX, m.baselineY);
    cursorX += c.measureText(ch).width + trackingPx;
  }
  c.restore();

  const pillPadX = 22;
  const pillF = edFont(BODY_FONT, 16, 700, false, 0.04);
  const pillM = edMeasureBox(c, options.pillText, pillF);
  const pillW = Math.min(480, Math.ceil(pillM.width) + pillPadX * 2);
  fillRoundedRect(c, padX, m.pillTop, pillW, m.pillH, 19, options.pillBg);
  const dispPill = edTruncate(c, options.pillText, pillW - pillPadX, pillF);
  const dispPillB = edMeasureBox(c, dispPill, pillF);
  edDrawLine(c, dispPill, padX + Math.round(pillW / 2), m.yCenter - Math.round(dispPillB.height / 2), pillF, 'center', '#FFFFFF');

  const metaMaxW = Math.max(180, ED_W - padX * 2 - pillW - 60);
  const metaF = edFit(c, options.metaText, metaMaxW, edFont(BODY_FONT, 16, 700, false, 0.04), 11.5);
  const dispMeta = edTruncate(c, options.metaText, metaMaxW, metaF);
  const metaB = edMeasureBox(c, dispMeta, metaF);
  c.save();
  if (options.textShadow) {
    c.shadowColor = 'rgba(0, 0, 0, 0.28)';
    c.shadowBlur = 4;
  }
  edDrawLine(c, dispMeta, ED_W - padX, m.yCenter - Math.round(metaB.height / 2), metaF, 'right', ivory);
  c.restore();

  const lineStart = padX + pillW + 22;
  const lineEnd = ED_W - padX - metaB.width - 22;
  if (lineEnd - lineStart >= 40) {
    drawRule(c, lineStart, m.yCenter, lineEnd, m.yCenter, 'rgba(255, 255, 255, 0.42)', 1.5);
  }

  return {
    mastheadWidth: m.width,
    mastheadFontSize: m.size,
    mastheadTrackingRatio: m.trackingRatio,
    headerBottomY: headerH,
  };
}

export const BROADSHEET_SERIF = '"Playfair Display", "Merriweather", Georgia, serif';
export const BROADSHEET_SANS = '"Plus Jakarta Sans", "Be Vietnam Pro", sans-serif';

export const BROADSHEET_COLORS = {
  paper: '#F5F1E8',
  ink: '#1A1918',
  inkSoft: '#2B2926',
  muted: '#5A564F',
  indexMuted: '#7A746A',
  ruleDark: '#22201E',
  ruleMid: '#9E9689',
  ruleLight: '#C9C1B2',
  ruleShort: '#B8B0A0',
  rowRule: '#DFD8C9',
  brick: '#B83A2A',
  plateBg: '#ECE6D9',
} as const;

export const BROADSHEET_PAD_X = 52;
export const BROADSHEET_CONTENT_W = ED_W - BROADSHEET_PAD_X * 2;
export const BROADSHEET_RIGHT = ED_W - BROADSHEET_PAD_X;
export const BROADSHEET_FOOTER_TOP_Y = 1248;

function drawBroadsheetEarBox(
  c: Ink,
  x: number,
  y: number,
  w: number,
  h: number,
  line1: string,
  line2: string
): void {
  c.save();
  c.strokeStyle = BROADSHEET_COLORS.ruleDark;
  c.lineWidth = 1.5;
  c.strokeRect(x, y, w, h);

  const innerW = w - 20;
  const cx = x + w / 2;
  const l1 = line1.trim().toUpperCase();
  const l2 = line2.trim().toUpperCase();
  const rows = [l1, l2].filter(Boolean);

  const fitted = rows.map((text) => {
    const base = edFont(BROADSHEET_SANS, 13, 700, false, 0.04);
    const f = edFit(c, text, innerW, base, 11);
    const display = edTruncate(c, text, innerW, f);
    const box = edMeasureBox(c, display, f);
    return { display, f, h: box.height };
  });

  const gap = fitted.length > 1 ? 6 : 0;
  const blockH = fitted.reduce((sum, r) => sum + r.h, 0) + gap;
  let curY = y + Math.max(4, Math.round((h - blockH) / 2));
  for (const row of fitted) {
    edDrawLine(c, row.display, cx, curY, row.f, 'center', BROADSHEET_COLORS.ink);
    curY += row.h + gap;
  }
  c.restore();
}

export function drawBroadsheetMasthead(
  c: Ink,
  options: {
    leftLine1: string;
    leftLine2: string;
    rightLine1: string;
    rightLine2: string;
    wordmark?: string;
  }
): { headerBottomY: number; mastheadFontSize: number; mastheadWidth: number } {
  const wordmark = options.wordmark ?? 'THE TABLE CHRONICLE';
  const earY = 40;
  const earW = 176;
  const earH = 66;
  const earBottom = earY + earH;
  const earMidY = earY + earH / 2;

  drawBroadsheetEarBox(c, BROADSHEET_PAD_X, earY, earW, earH, options.leftLine1, options.leftLine2);
  drawBroadsheetEarBox(
    c,
    BROADSHEET_RIGHT - earW,
    earY,
    earW,
    earH,
    options.rightLine1,
    options.rightLine2
  );

  // Strictly keep wordmark within x = 248..832 (20px clearance from both ear boxes)
  const centerMinX = BROADSHEET_PAD_X + earW + 20;
  const centerMaxX = BROADSHEET_RIGHT - earW - 20;
  const maxMastW = centerMaxX - centerMinX;

  let mastSize = 56;
  let mastF = edFont(BROADSHEET_SERIF, mastSize, 800, false, 0);
  let mastW = edWidth(c, wordmark, mastF);
  while (mastW > maxMastW && mastSize > 36) {
    mastSize -= 1;
    mastF = edFont(BROADSHEET_SERIF, mastSize, 800, false, 0);
    mastW = edWidth(c, wordmark, mastF);
  }

  c.save();
  edSet(c, mastF);
  const raw = c.measureText(wordmark);
  const asc =
    Number.isFinite(raw.actualBoundingBoxAscent) && raw.actualBoundingBoxAscent > 0
      ? raw.actualBoundingBoxAscent
      : mastSize * 0.72;
  const desc =
    Number.isFinite(raw.actualBoundingBoxDescent) && raw.actualBoundingBoxDescent >= 0
      ? raw.actualBoundingBoxDescent
      : mastSize * 0.18;
  const baselineY = Math.round(earMidY + (asc - desc) / 2);
  c.fillStyle = BROADSHEET_COLORS.ink;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText(wordmark, ED_W / 2, baselineY);
  c.restore();

  // Broadsheet double rule: thick 3.5px + gap 3.5px + thin 1.2px
  const ruleTopY = earBottom + 20;
  c.save();
  c.fillStyle = BROADSHEET_COLORS.ink;
  c.fillRect(BROADSHEET_PAD_X, ruleTopY, BROADSHEET_CONTENT_W, 3.5);
  c.restore();
  drawRule(c, BROADSHEET_PAD_X, ruleTopY + 7.6, BROADSHEET_RIGHT, ruleTopY + 7.6, BROADSHEET_COLORS.ink, 1.2);

  return {
    headerBottomY: Math.round(ruleTopY + 9),
    mastheadFontSize: mastSize,
    mastheadWidth: Math.round(mastW),
  };
}

export function drawBroadsheetSoundtrackFooter(
  c: Ink,
  options: {
    showMusic: boolean;
    musicTitle?: string;
    musicArtist?: string;
    colophonFallback: string;
    footerTopY?: number;
  }
): { top: number; bottom: number } {
  const footerTopY = options.footerTopY ?? BROADSHEET_FOOTER_TOP_Y;

  // Inverted double rule: thin 1.2px + gap 3px + thick 3px
  drawRule(c, BROADSHEET_PAD_X, footerTopY, BROADSHEET_RIGHT, footerTopY, BROADSHEET_COLORS.ink, 1.2);
  c.save();
  c.fillStyle = BROADSHEET_COLORS.ink;
  c.fillRect(BROADSHEET_PAD_X, footerTopY + 3.6, BROADSHEET_CONTENT_W, 3);
  c.restore();

  const hasMusic = Boolean(options.showMusic && options.musicTitle?.trim());
  if (hasMusic && options.musicTitle) {
    const discR = 18;
    const discCx = BROADSHEET_RIGHT - discR;
    const discCy = footerTopY + 46;
    drawVinylDisc(c, discCx, discCy, discR, BROADSHEET_COLORS.ink, BROADSHEET_COLORS.brick);

    const maxTextW = discCx - discR - 22 - BROADSHEET_PAD_X;
    const labelF = edFont(BROADSHEET_SANS, 13.5, 700, false, 0.08);
    edDrawLine(c, 'SOUNDTRACK', BROADSHEET_PAD_X, footerTopY + 18, labelF, 'left', BROADSHEET_COLORS.brick);

    const artist = options.musicArtist?.trim();
    const rawTrack = artist ? `“${options.musicTitle.trim()}” — ${artist}` : `“${options.musicTitle.trim()}”`;
    const trackF = edFit(c, rawTrack, maxTextW, edFont(BROADSHEET_SANS, 20, 600), 15);
    const displayTrack = edTruncate(c, rawTrack, maxTextW, trackF);
    const trackH = edDrawLine(c, displayTrack, BROADSHEET_PAD_X, footerTopY + 40, trackF, 'left', BROADSHEET_COLORS.ink);

    return {
      top: footerTopY,
      bottom: Math.max(discCy + discR, footerTopY + 40 + trackH),
    };
  }

  const colophon = options.colophonFallback.trim().toUpperCase();
  const colF = edFit(c, colophon, BROADSHEET_CONTENT_W, edFont(BROADSHEET_SANS, 14, 700, false, 0.06), 11);
  const displayCol = edTruncate(c, colophon, BROADSHEET_CONTENT_W, colF);
  const colBox = edMeasureBox(c, displayCol, colF);
  const colY = footerTopY + 28;
  edDrawLine(c, displayCol, BROADSHEET_PAD_X, colY, colF, 'left', BROADSHEET_COLORS.muted);
  return {
    top: footerTopY,
    bottom: colY + colBox.height,
  };
}

/**
 * Draw an image into a sharp-bordered Broadsheet frame without distorting or over-cropping box titles.
 * Uses full-bleed cover when aspect mismatch <= maxCoverMismatch (or forceCover is true);
 * otherwise fills with warm matte paper (#EAE3D5) and draws the full uncut cover (contain).
 */
export function drawBroadsheetSafeImage(
  c: Ink,
  img: HTMLImageElement,
  rect: BoxRect,
  options: {
    maxCoverMismatch: number;
    focalY?: number;
    borderWidth?: number;
    containPad?: number;
    forceCover?: boolean;
  }
): { mode: 'cover' | 'contain'; mismatch: number } {
  const iw = Math.max(1, img.naturalWidth);
  const ih = Math.max(1, img.naturalHeight);
  const imgAspect = iw / ih;
  const boxAspect = rect.w / Math.max(1, rect.h);
  const mismatch = Math.max(imgAspect / boxAspect, boxAspect / imgAspect);
  const borderWidth = options.borderWidth ?? 2;

  if (options.forceCover || mismatch <= options.maxCoverMismatch) {
    drawFullBleedCover(c, img, rect, options.focalY ?? 0.5);
    c.save();
    c.strokeStyle = BROADSHEET_COLORS.ruleDark;
    c.lineWidth = borderWidth;
    c.strokeRect(rect.x, rect.y, rect.w, rect.h);
    c.restore();
    return { mode: 'cover', mismatch };
  }

  const pad = options.containPad ?? 12;
  const availW = Math.max(10, rect.w - pad * 2);
  const availH = Math.max(10, rect.h - pad * 2);
  const scale = Math.min(availW / iw, availH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = rect.x + (rect.w - dw) / 2;
  const dy = rect.y + (rect.h - dh) / 2;

  c.save();
  c.fillStyle = '#EAE3D5';
  c.fillRect(rect.x, rect.y, rect.w, rect.h);
  c.drawImage(img, dx, dy, dw, dh);
  c.strokeStyle = BROADSHEET_COLORS.ruleLight;
  c.lineWidth = 1;
  c.strokeRect(dx, dy, dw, dh);
  c.strokeStyle = BROADSHEET_COLORS.ruleDark;
  c.lineWidth = borderWidth;
  c.strokeRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();
  return { mode: 'contain', mismatch };
}

let editorialFontsPromise: Promise<void> | null = null;

/** Preload sans-serif, serif & monospace fonts with full Vietnamese stacked diacritics without touching readyFonts(). */
export async function readyEditorialFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  if (editorialFontsPromise) return editorialFontsPromise;

  const sample = 'Nguyễn Trần Đỗ Bảo Lộc Hằng Thủy Đặng ẮẲẴẶẦỄỒỞỰỴ';
  const load = async () => {
    const sheet = document.querySelector<HTMLLinkElement>('#app-fonts');
    if (sheet && sheet.media === 'print' && !sheet.sheet) {
      await new Promise<void>((resolve, reject) => {
        sheet.addEventListener('load', () => resolve(), { once: true });
        sheet.addEventListener('error', () => reject(new Error('Font stylesheet unavailable')), { once: true });
      });
    }
    const specs = [
      '700 56px "Playfair Display"',
      '800 56px "Playfair Display"',
      'italic 500 24px "Playfair Display"',
      'italic 600 24px "Playfair Display"',
      '700 84px "Montserrat"',
      '800 84px "Montserrat"',
      '800 144px "Montserrat"',
      '600 32px "Be Vietnam Pro"',
      '700 44px "Be Vietnam Pro"',
      '800 64px "Be Vietnam Pro"',
      '400 26px "Plus Jakarta Sans"',
      '600 28px "Plus Jakarta Sans"',
      '700 30px "Plus Jakarta Sans"',
      '800 30px "Plus Jakarta Sans"',
      '400 22px "JetBrains Mono"',
      '600 24px "JetBrains Mono"',
      '700 30px "JetBrains Mono"',
    ];
    await Promise.all(specs.map((spec) => document.fonts.load(spec, sample)));
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  editorialFontsPromise = Promise.race([
    load(),
    new Promise<void>((done) => {
      timer = setTimeout(done, 2500);
    }),
  ])
    .catch(() => {
      /* Offline fallback: system UI sans & monospace */
    })
    .finally(() => {
      clearTimeout(timer);
    });

  return editorialFontsPromise;
}
