export const TIME_ZONE = 'Asia/Jerusalem';
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function wallClock(date: Date): Record<string, number> {
  return Object.fromEntries(
    partsFormat
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  );
}

function offsetMs(date: Date): number {
  const p = wallClock(date);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Turns a wall-clock time in Israel into a UTC ISO string, or null when the date is impossible. */
export function israelTimeToIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string | null {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(naive);
  const isReal =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day &&
    check.getUTCHours() === hour &&
    check.getUTCMinutes() === minute;
  if (!isReal) return null;
  const firstGuess = naive - offsetMs(new Date(naive));
  return new Date(naive - offsetMs(new Date(firstGuess))).toISOString();
}

/** Calendar day in Israel, as YYYY-MM-DD. */
export function israelDay(date: Date): string {
  const p = wallClock(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function addDays(day: string, amount: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10);
}

export function israelClock(iso: string): string {
  const p = wallClock(new Date(iso));
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

export function dayAndClockToIso(day: string, clock: string): string | null {
  const [year, month, date] = day.split('-').map(Number);
  const [hour, minute] = clock.split(':').map(Number);
  if ([year, month, date, hour, minute].some((n) => n === undefined || Number.isNaN(n))) return null;
  return israelTimeToIso(year!, month!, date!, hour!, minute!);
}

const dayLabelFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
});

export function israelDayLabel(day: string): string {
  return dayLabelFormat.format(new Date(`${day}T12:00:00Z`));
}
