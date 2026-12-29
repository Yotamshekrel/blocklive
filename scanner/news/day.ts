import { addDays, israelDay, israelTimeToIso } from '../../shared/time.ts';

const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;
const WEEKDAY = /יום (ראשון|שני|שלישי|רביעי|חמישי|שישי)|(שבת|מוצ"ש)/;
const DATE = /(?<![\d:.])(\d{1,2})[./](\d{1,2})(?![\d:])/;
const UNCLEAR_DAY = /חודש הבא|השבוע|שבוע הבא|בקרוב|בימים הקרובים|סוף השבוע|החודש/;

const MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר',
] as const;
const NAMED_DATE = new RegExp(`(?<!\\d)(\\d{1,2})\\s+ב?(${MONTHS.join('|')})`);
const GREETING = /שבת שלום|שבוע טוב/g;
const NEAR_DAY = /הערב|היום|מחר/;

/** Whether the text itself names a day, so nothing has to be assumed. */
export function statesDay(text: string): boolean {
  const clean = text.replace(GREETING, ' ');
  return [NEAR_DAY, WEEKDAY, DATE, NAMED_DATE].some((pattern) => pattern.test(clean));
}

/** The day a headline talks about, or null when it is not clear. Never a guess. */
export function findDay(rawText: string, publishedDay: string): string | null {
  const text = rawText.replace(GREETING, ' ');
  const date = DATE.exec(text);
  if (date) return dateInHeadline(Number(date[1]), Number(date[2]), publishedDay);
  const named = NAMED_DATE.exec(text);
  if (named) {
    const month = MONTHS.indexOf(named[2] as (typeof MONTHS)[number]) + 1;
    return dateInHeadline(Number(named[1]), month, publishedDay);
  }
  if (/מחרתיים/.test(text)) return addDays(publishedDay, 2);
  if (/מחר/.test(text)) return addDays(publishedDay, 1);
  const weekday = WEEKDAY.exec(text);
  if (weekday) {
    const wanted = WEEKDAYS.indexOf((weekday[1] ?? 'שבת') as (typeof WEEKDAYS)[number]);
    const current = new Date(`${publishedDay}T12:00:00Z`).getUTCDay();
    return addDays(publishedDay, (wanted - current + WEEKDAYS.length) % WEEKDAYS.length);
  }
  return UNCLEAR_DAY.test(text) ? null : publishedDay;
}

function dateInHeadline(day: number, month: number, publishedDay: string): string | null {
  const year = Number(publishedDay.slice(0, 4));
  const inYear = (value: number) => {
    const noon = israelTimeToIso(value, month, day, 12, 0);
    return noon ? israelDay(new Date(noon)) : null;
  };
  const thisYear = inYear(year);
  return thisYear && thisYear < publishedDay ? inYear(year + 1) : thisYear;
}
