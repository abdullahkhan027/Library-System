import { format, formatDistanceToNow, isPast, isFuture, differenceInDays } from 'date-fns';

/**
 * Parse a value coming from SQLite.
 * - "YYYY-MM-DD"          → local calendar date (no UTC shift)
 * - "YYYY-MM-DD HH:MM:SS" → UTC timestamp (SQLite CURRENT_TIMESTAMP), shown in local time
 * - ISO strings / Date   → passed through
 */
export function parseDbDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const s = String(value).trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  const iso = s.includes('T') ? s : s.replace(' ', 'T') + 'Z';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

/** Local calendar date as YYYY-MM-DD (safe for DB date columns). */
export function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayLocalDateString(): string {
  return toLocalDateString(new Date());
}

/** Whole days between two YYYY-MM-DD (or DB datetime) values, local calendar arithmetic. */
export function daysBetweenDates(from: string, to: string): number {
  const f = parseDbDate(from);
  const t = parseDbDate(to);
  if (!f || !t) return 0;
  return Math.round((t.getTime() - f.getTime()) / 86400000);
}

/** Format a SQLite date/datetime in local time. */
export function formatDbDate(value: string | null | undefined, pattern: string = 'MMM dd, yyyy'): string {
  const d = parseDbDate(value);
  if (!d) return '-';
  try {
    return format(d, pattern);
  } catch {
    return '-';
  }
}

export function formatDate(date: string | Date | null | undefined, pattern: string = 'MMM dd, yyyy'): string {
  const d = parseDbDate(date);
  if (!d) return '-';
  try {
    return format(d, pattern);
  } catch {
    return '-';
  }
}

export function formatDateShort(date: string | Date | null | undefined): string {
  return formatDate(date, 'MMM dd');
}

export function formatDateTime(date: string | Date | null | undefined): string {
  return formatDate(date, 'MMM dd, yyyy h:mm a');
}

export function formatRelative(date: string | Date | null | undefined): string {
  const d = parseDbDate(date);
  if (!d) return '-';
  try {
    return formatDistanceToNow(d, { addSuffix: true });
  } catch {
    return '-';
  }
}

export function daysUntil(date: string | Date): number {
  const d = parseDbDate(date);
  if (!d) return 0;
  return differenceInDays(d, new Date());
}

export function daysOverdue(date: string | Date): number {
  const d = parseDbDate(date);
  if (!d) return 0;
  if (isPast(d)) {
    return Math.max(0, differenceInDays(new Date(), d));
  }
  return 0;
}

export function isDatePast(date: string | Date): boolean {
  const d = parseDbDate(date);
  return d ? isPast(d) : false;
}

export function isDateFuture(date: string | Date): boolean {
  const d = parseDbDate(date);
  return d ? isFuture(d) : false;
}

export function getDefaultDueDate(daysFromNow: number = 14): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().split('T')[0];
}
