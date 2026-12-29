import { addDays, israelDay, israelTimeToIso } from '../../shared/time.ts';
import type { NewsItem } from './feeds.ts';
import type { Report } from './report.ts';

const ROAD_WORDS = /חסימ|חסמ|נחסם|חוסמ|לחסום|חסום|חסומ|ייחס|ייסגר|פקק|עומסי|שיבושי תנועה|נפתח/;
const PROTEST_WORDS = /הפגנ|מפגינ|הפגינו|מחא|מוחים|עצרת|תהלוכ|הפלג|רצ"פניק|פורעים/;
const ABROAD =
  /בריטניה|לונדון|אתונה|יוון|(?<!כיכר )פריז|צרפת|גרמניה|ברלין|ספרד|איטליה|ארה"ב|ארצות הברית|ניו יורק|אירן|איראן|טהרן|טורקיה|איסטנבול|גאורגיה|סרביה|הולנד|אמסטרדם|בלגיה|קנדה|אוסטרליה/;

export const OPENED = /נפתח|פונתה|פונו|פוזרה|הסתיימה|חזרה לשני הכיוונים|שבה לסדרה/;
const REOPENED_ROAD = /נפתח\S* (?:מחדש )?לתנועה|נפתח\S* מחדש/;
const PLANNED =
  /ייחס|יחסמ|ייסגר|צפי|צפוי|עשוי|עלול|מחר|ייתכנו|יתקיימ|תתקיים|לקראת|היערכות|הערכות|נערכ|יפגינ|מתוכננ|במוצ/;
const BLOCKING = /נחסם|נחסמ|חוסמ|חסמו|חסומ|חסום|לחסום|חסימ/;

const CITIES = [
  'תל אביב', 'ירושלים', 'חיפה', 'בני ברק', 'רמת גן', 'גבעתיים', 'חולון', 'בת ים', 'ראשון לציון',
  'פתח תקווה', 'נתניה', 'הרצליה', 'רעננה', 'כפר סבא', 'הוד השרון', 'רחובות', 'נס ציונה', 'אשדוד',
  'אשקלון', 'באר שבע', 'חדרה', 'נהריה', 'עכו', 'כרמיאל', 'עפולה', 'טבריה', 'נצרת', 'בית שמש',
  'מודיעין', 'קיסריה', 'אילת', 'גן יבנה', 'קרית גת', 'אום אל-פחם', 'טייבה', 'קרית אונו', 'לוד',
  'רמלה', 'יבנה', 'צפת', 'קרית שמונה', 'דימונה', 'נתיבות', 'פרדס חנה', 'אור עקיבא',
] as const;
const CITY_ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|[\s"(])[בלמו]*ת"א(?=$|[\s,;:.)])/, 'תל אביב'],
  [/(^|[\s"(])[בלמו]*(י-ם|ירושלם)(?=$|[\s,;:.)])/, 'ירושלים'],
  [/פתח תקוה/, 'פתח תקווה'],
  [/קריית גת/, 'קרית גת'],
  [/קריית אונו/, 'קרית אונו'],
  [/קריית שמונה/, 'קרית שמונה'],
  // "שדרות" is also the word for a boulevard, so it counts only when no name follows.
  [/(^|\s)[בלמ]שדרות(?=$|[,;:.!?)])/, 'שדרות'],
];

const SPOTS: ReadonlyArray<readonly [RegExp, string, string | null]> = [
  [/איילון/, 'נתיבי איילון', 'תל אביב'],
  [/קפלן/, 'רחוב קפלן', 'תל אביב'],
  [/עזריאלי/, 'צומת עזריאלי', 'תל אביב'],
  [/כיכר הבימה|ככר הבימה/, 'כיכר הבימה', 'תל אביב'],
  [/כיכר החטופים/, 'כיכר החטופים', 'תל אביב'],
  [/כיכר פריז/, 'כיכר פריז', 'ירושלים'],
  [/גשר המיתרים/, 'גשר המיתרים', 'ירושלים'],
  [/הכניסה לירושלים|כניסה לירושלים/, 'הכניסה לעיר', 'ירושלים'],
  [/ז'?בוטינסקי/, "ציר ז'בוטינסקי", null],
];
const JUNCTION = /(?:ב|ל|מ|ה)?(צומת|מחלף)\s+([א-ת"'-]{2,}(?:\s(?:יבנה|חנה|שמונה|עקיבא|סבא|תקווה))?)/;
const ROAD_NUMBER = /כביש\s+(?:מס(?:פר)?'?\s*)?(\d{1,4})(?!\d)/;
const CLOCK_RANGE = /(?:בין|מ-?|החל מ-?|משעה|בשעה|שעות)\s*(\d{1,2}:\d{2})(?:\s*(?:ל-?|עד|ועד|-|–)\s*(\d{1,2}:\d{2}))?/;

export function isCandidate(item: Pick<NewsItem, 'title' | 'summary'>): boolean {
  const text = `${item.title} ${item.summary}`;
  // A reopening only cancels an earlier report, so it needs no mention of a protest.
  const isRelevant = PROTEST_WORDS.test(text) || REOPENED_ROAD.test(item.title);
  return ROAD_WORDS.test(text) && isRelevant && !ABROAD.test(item.title);
}

export function findCity(text: string): string | null {
  const alias = CITY_ALIASES.find(([pattern]) => pattern.test(text));
  if (alias) return alias[1];
  return (
    CITIES.find((city) => new RegExp(`(^|[\\s"(])[בלמוה]{0,2}${city}(?=$|[\\s,;:.!?)|])`).test(text)) ?? null
  );
}

export function findPlace(text: string): Pick<Report, 'place' | 'city'> | null {
  const city = findCity(text);
  const spot = SPOTS.find(([pattern]) => pattern.test(text));
  if (spot) return { place: spot[1], city: spot[2] ?? city };
  const road = ROAD_NUMBER.exec(text);
  const junction = JUNCTION.exec(text);
  const junctionName = junction ? `${junction[1]} ${junction[2]}` : null;
  if (road) return { place: [`כביש ${road[1]}`, junctionName].filter(Boolean).join(', '), city };
  if (junctionName) return { place: junctionName, city };
  return city ? { place: city, city } : null;
}

const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;
const WEEKDAY = /יום (ראשון|שני|שלישי|רביעי|חמישי|שישי)|(שבת|מוצ"ש)/;
const DATE = /(?<![\d:.])(\d{1,2})[./](\d{1,2})(?![\d:])/;
const UNCLEAR_DAY = /השבוע|שבוע הבא|בקרוב|בימים הקרובים|סוף השבוע|החודש/;

/** The day a headline talks about, or null when it is not clear. Never a guess. */
function findDay(text: string, publishedDay: string): string | null {
  const date = DATE.exec(text);
  if (date) return dateInHeadline(Number(date[1]), Number(date[2]), publishedDay);
  if (/מחרתיים/.test(text)) return addDays(publishedDay, 2);
  if (/מחר/.test(text)) return addDays(publishedDay, 1);
  const named = WEEKDAY.exec(text);
  if (named) {
    const wanted = WEEKDAYS.indexOf((named[1] ?? 'שבת') as (typeof WEEKDAYS)[number]);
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

const padClock = (value: string | undefined): string | null => {
  if (!value) return null;
  const padded = value.padStart(5, '0');
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(padded) ? padded : null;
};

/** Rule-based reading of a headline. Used when the AI quota is out or no key is set. */
export function extractByKeywords(item: NewsItem): Report[] {
  const { title, summary } = item;
  const mode = OPENED.test(title)
    ? 'opened'
    : PLANNED.test(title)
      ? 'planned'
      : BLOCKING.test(title)
        ? 'blocking'
        : null;
  const place = findPlace(title) ?? findPlace(summary);
  if (!mode || !place) return [];
  const isPlanned = mode === 'planned';
  const publishedDay = israelDay(new Date(item.publishedAt));
  const day = isPlanned ? findDay(title, publishedDay) : publishedDay;
  if (!day) return [];
  const clocks = isPlanned ? (CLOCK_RANGE.exec(title) ?? CLOCK_RANGE.exec(summary)) : null;
  return [
    {
      mode,
      ...place,
      day,
      startClock: padClock(clocks?.[1]),
      endClock: padClock(clocks?.[2]),
    },
  ];
}
