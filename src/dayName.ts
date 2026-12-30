import { addDays, israelDay, israelDayLabel } from '../shared/time.ts';

/** "Today" and "tomorrow" in words, any other day by its date. */
export function shortDay(day: string, now: number): string {
  const today = israelDay(new Date(now));
  if (day === today) return 'היום';
  return day === addDays(today, 1) ? 'מחר' : israelDayLabel(day);
}

export function fullDay(day: string, now: number): string {
  const short = shortDay(day, now);
  const label = israelDayLabel(day);
  return short === label ? label : `${short}, ${label}`;
}
