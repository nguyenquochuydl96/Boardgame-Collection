import type { YearRecapMetricDelta } from '../../lib/yearRecap';
import { formatNumber } from '../../lib/utils';

const VIETNAMESE_MONTH_SHORT = [
  'Th1',
  'Th2',
  'Th3',
  'Th4',
  'Th5',
  'Th6',
  'Th7',
  'Th8',
  'Th9',
  'Th10',
  'Th11',
  'Th12',
] as const;

const VIETNAMESE_MONTH_FULL = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
] as const;

/**
 * Formats a `YYYY-MM-DD` (or ISO) date string into `DD/MM/YYYY` without timezone shifting.
 */
export function formatRecapDateDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Formats a 1-based month number (1..12) to short or full Vietnamese label.
 */
export function formatRecapMonthLabel(month: number, style: 'short' | 'full' = 'short'): string {
  const idx = Math.max(0, Math.min(11, Math.round(month) - 1));
  return style === 'full' ? VIETNAMESE_MONTH_FULL[idx] : VIETNAMESE_MONTH_SHORT[idx];
}

/**
 * Formats total minutes into clean Editorial display text (`1,549g 30p`, `45p`, `2g`)
 * plus a secondary detail string (`92,970 phút`).
 */
export function formatRecapDuration(totalMinutes: number): {
  primary: string;
  secondary: string;
} {
  const safeMinutes = Number.isFinite(totalMinutes) && totalMinutes > 0 ? Math.round(totalMinutes) : 0;
  if (safeMinutes === 0) {
    return { primary: '0p', secondary: '0 phút' };
  }
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  const secondary = `${formatNumber(safeMinutes)} phút`;

  if (hours === 0) {
    return { primary: `${formatNumber(mins)}p`, secondary };
  }
  if (mins === 0) {
    return { primary: `${formatNumber(hours)}g`, secondary };
  }
  return {
    primary: `${formatNumber(hours)}g ${mins}p`,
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
        label: `+${formatNumber(delta.percentChange)}% so với ${previousYear}`,
        direction: 'up',
      };
    }
    if (delta.percentChange < 0) {
      return {
        label: `${formatNumber(delta.percentChange)}% so với ${previousYear}`,
        direction: 'down',
      };
    }
    return {
      label: `Bằng ${previousYear}`,
      direction: 'flat',
    };
  }

  if (delta.delta > 0) {
    return {
      label: `+${formatNumber(delta.delta)} so với ${previousYear}`,
      direction: 'up',
    };
  }
  if (delta.delta < 0) {
    return {
      label: `${formatNumber(delta.delta)} so với ${previousYear}`,
      direction: 'down',
    };
  }
  return {
    label: `Bằng ${previousYear}`,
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
