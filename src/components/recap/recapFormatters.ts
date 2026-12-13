import type { YearRecapMetricDelta } from '../../lib/yearRecap';
import { formatNumber } from '../../lib/utils';

const ENGLISH_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ENGLISH_MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Formats a `YYYY-MM-DD` (or ISO) date string into `Dec 11, 2026` without timezone shifting.
 */
export function formatRecapDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = match[1];
    const monthIdx = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${ENGLISH_MONTH_SHORT[monthIdx]} ${day}, ${year}`;
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return `${ENGLISH_MONTH_SHORT[parsed.getMonth()]} ${parsed.getDate()}, ${parsed.getFullYear()}`;
}

/**
 * Formats a start/end date pair into a compact readable range:
 * - Same calendar day: `Dec 11, 2026`
 * - Same calendar year: `Mar 15 – Apr 16, 2026`
 * - Different years: `Dec 28, 2025 – Jan 4, 2026`
 */
export function formatRecapDateRange(
  startDate?: string | null,
  endDate?: string | null
): string {
  const startRaw = startDate ? String(startDate).trim() : '';
  const endRaw = endDate ? String(endDate).trim() : '';
  if (!startRaw && !endRaw) return '';
  if (!startRaw) return formatRecapDate(endRaw);
  if (!endRaw || startRaw === endRaw) return formatRecapDate(startRaw);

  const startMatch = startRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const endMatch = endRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (startMatch && endMatch) {
    const startYear = startMatch[1];
    const startMonthIdx = Number(startMatch[2]) - 1;
    const startDay = Number(startMatch[3]);
    const endYear = endMatch[1];
    const endMonthIdx = Number(endMatch[2]) - 1;
    const endDay = Number(endMatch[3]);

    if (
      startMonthIdx >= 0 &&
      startMonthIdx < 12 &&
      startDay >= 1 &&
      startDay <= 31 &&
      endMonthIdx >= 0 &&
      endMonthIdx < 12 &&
      endDay >= 1 &&
      endDay <= 31
    ) {
      if (startYear === endYear) {
        if (startMonthIdx === endMonthIdx && startDay === endDay) {
          return `${ENGLISH_MONTH_SHORT[startMonthIdx]} ${startDay}, ${startYear}`;
        }
        return `${ENGLISH_MONTH_SHORT[startMonthIdx]} ${startDay} – ${ENGLISH_MONTH_SHORT[endMonthIdx]} ${endDay}, ${endYear}`;
      }
      return `${ENGLISH_MONTH_SHORT[startMonthIdx]} ${startDay}, ${startYear} – ${ENGLISH_MONTH_SHORT[endMonthIdx]} ${endDay}, ${endYear}`;
    }
  }

  return `${formatRecapDate(startRaw)} – ${formatRecapDate(endRaw)}`;
}

/**
 * Formats a 1-based month number (1..12) to short or full English label.
 */
export function formatRecapMonthLabel(month: number, style: 'short' | 'full' = 'short'): string {
  const idx = Math.max(0, Math.min(11, Math.round(month) - 1));
  return style === 'full' ? ENGLISH_MONTH_FULL[idx] : ENGLISH_MONTH_SHORT[idx];
}

/**
 * Formats total minutes into clean Editorial display text (`1,549h 30m`, `45m`, `2h`)
 * plus a secondary detail string (`92,970 mins`).
 */
export function formatRecapDuration(totalMinutes: number): {
  primary: string;
  secondary: string;
} {
  const safeMinutes = Number.isFinite(totalMinutes) && totalMinutes > 0 ? Math.round(totalMinutes) : 0;
  if (safeMinutes === 0) {
    return { primary: '0m', secondary: '0 mins' };
  }
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  const secondary = `${formatNumber(safeMinutes)} ${safeMinutes === 1 ? 'min' : 'mins'}`;

  if (hours === 0) {
    return { primary: `${formatNumber(mins)}m`, secondary };
  }
  if (mins === 0) {
    return { primary: `${formatNumber(hours)}h`, secondary };
  }
  return {
    primary: `${formatNumber(hours)}h ${mins}m`,
    secondary,
  };
}

export interface FormattedDeltaBadge {
  label: string;
  direction: 'up' | 'down' | 'flat';
}

/**
 * Formats a Year-over-Year delta metric into a compact sign-prefixed string.
 */
export function formatYoYDelta(delta: YearRecapMetricDelta, previousYear: number): FormattedDeltaBadge {
  if (delta.percentChange !== null) {
    if (delta.percentChange > 0) {
      return {
        label: `+${formatNumber(delta.percentChange)}% vs ${previousYear}`,
        direction: 'up',
      };
    }
    if (delta.percentChange < 0) {
      return {
        label: `${formatNumber(delta.percentChange)}% vs ${previousYear}`,
        direction: 'down',
      };
    }
    return {
      label: `Same as ${previousYear}`,
      direction: 'flat',
    };
  }

  if (delta.delta > 0) {
    return {
      label: `+${formatNumber(delta.delta)} vs ${previousYear}`,
      direction: 'up',
    };
  }
  if (delta.delta < 0) {
    return {
      label: `${formatNumber(delta.delta)} vs ${previousYear}`,
      direction: 'down',
    };
  }
  return {
    label: `Same as ${previousYear}`,
    direction: 'flat',
  };
}

/**
 * Anti-blank-slot grid helper for 2-column responsive grids (`grid-cols-1 sm:grid-cols-2`).
 * When the count of non-null items is odd (1, 3, 5, ...), expands the lead item (`index === 0`)
 * across both columns on `sm+` viewports so no half-empty orphan row ever appears.
 */
export function isOddLeadFullWidth(index: number, totalItems: number): boolean {
  return totalItems > 0 && totalItems % 2 === 1 && index === 0;
}

/**
 * Copies text to clipboard safely across desktop browsers and mobile in-app webviews (e.g., Zalo).
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for restricted webviews
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Builds a shareable Year-in-Review URL.
 * When `publicSlug` is available, generates a hash-free URL (`bg-crew/?recap=...` or `?view=<slug>&recap=...`)
 * so Messenger/Facebook link previews and tracking params (`fbclid`) never strip `#/view/...` routes.
 */
export function buildRecapShareUrl({
  origin = '',
  pathname = '/',
  publicSlug,
  year,
  playerId,
}: {
  origin?: string;
  pathname?: string;
  publicSlug?: string | null;
  year: number;
  playerId?: string | null;
}): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  let basePath = (pathname || '/')
    .replace(/\/bg-crew(?:\/(?:index\.html)?)?$/i, '/')
    .replace(/\/index\.html$/i, '/');
  if (!basePath.startsWith('/')) basePath = `/${basePath}`;
  if (!basePath.endsWith('/')) basePath += '/';

  const cleanSlug = String(publicSlug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  const cleanPlayerId = String(playerId || '').trim();
  const prefix = `${cleanOrigin}${basePath}`;

  if (cleanSlug === 'bg-crew') {
    const playerPart = cleanPlayerId ? `&player=${encodeURIComponent(cleanPlayerId)}` : '';
    return `${prefix}bg-crew/?recap=${year}${playerPart}`;
  }

  if (cleanSlug) {
    const playerPart = cleanPlayerId ? `&player=${encodeURIComponent(cleanPlayerId)}` : '';
    return `${prefix}?view=${encodeURIComponent(cleanSlug)}&recap=${year}${playerPart}`;
  }

  const hashQuery = cleanPlayerId ? `?player=${encodeURIComponent(cleanPlayerId)}` : '';
  return `${prefix}#/recap/${year}${hashQuery}`;
}
