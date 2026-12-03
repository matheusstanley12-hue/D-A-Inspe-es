import { format } from 'date-fns';

export function formatSafeDate(value: string | number | Date | undefined | null, pattern: string, fallback = '--'): string {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  if (isNaN(parsed.getTime())) return fallback;
  return format(parsed, pattern);
}
