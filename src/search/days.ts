import { addDays, israelDay } from '../../shared/time.ts';

const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DATE = /(?<![\d./])(\d{1,2})[./](\d{1,2})(?:[./]\d{2,4})?(?![\d./])/;
const WEEK = 7;

const weekday = (today: string): number => new Date(`${today}T12:00:00Z`).getUTCDay();
const coming = (today: string, day: number): string => addDays(today, (day - weekday(today) + WEEK) % WEEK);

const word = (pattern: string): RegExp => new RegExp(`(?<=^| )[בלמ]?(?:${pattern})(?= |$)`);

/** "Rishon" and "Sheni" have other meanings, so they need the word "day" before them. */
const RULES: ReadonlyArray<readonly [RegExp, (today: string, match: RegExpExecArray) => string[] | null]> = [
  [word('סוף ה?שבוע|סופש'), (today) => [coming(today, 5), coming(today, 6)]],
  [word('ה?שבוע'), () => null],
  [word('היום|הערב|הלילה|עכשיו|כרגע'), (today) => [today]],
  [word('מחרתיים'), (today) => [addDays(today, 2)]],
  [word('מחר'), (today) => [addDays(today, 1)]],
  [word('(?:מוצאי |יום )?שבת|מוצש'), (today) => [coming(today, 6)]],
  [word('יום (ראשון|שני|שלישי|רביעי|חמישי|שישי)'), (today, match) => [coming(today, WEEKDAYS.indexOf(match[1]!))]],
  [word('(שלישי|רביעי|חמישי|שישי)'), (today, match) => [coming(today, WEEKDAYS.indexOf(match[1]!))]],
];

function fromDate(match: RegExpExecArray, today: string): string | null {
  const [day, month] = [Number(match[1]), Number(match[2])];
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const inYear = (year: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const year = Number(today.slice(0, 4));
  return inYear(year) < today ? inYear(year + 1) : inYear(year);
}

/** Reads a date such as 2.1 out of the raw text, before its dot is lost. */
export function takeDate(text: string, now: number): { day: string | null; rest: string } {
  const match = DATE.exec(text);
  const day = match ? fromDate(match, israelDay(new Date(now))) : null;
  return day ? { day, rest: text.replace(match![0], ' ') } : { day: null, rest: text };
}

export function takeDayWords(text: string, now: number): { days: string[] | null; rest: string } {
  const today = israelDay(new Date(now));
  for (const [pattern, resolve] of RULES) {
    const match = pattern.exec(text);
    if (match) return { days: resolve(today, match), rest: text.replace(pattern, ' ').replace(/ +/g, ' ').trim() };
  }
  return { days: null, rest: text };
}
