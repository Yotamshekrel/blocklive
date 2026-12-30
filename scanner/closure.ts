import type { BlockEvent } from '../shared/event.ts';
import type { NewsItem } from './news/feeds.ts';

/** Written about roads that will be closed, or are being closed. */
const CLOSURE = /חסימ|נחס[וי]?מ|נחסום|חוסמ|חסמו|חסומ|חסום|לחסום|[יתנ]י?יחס[מו]|יחסמו|ייסגר/;
/** A summary often recalls past demonstrations, so only the future counts there. */
const FUTURE_CLOSURE = /ייחס[מו]|יחסמו|ייסגר|(?:צפוי|ייתכנו|יהיו)\S*(?:\s+\S+){0,3}\s+חסימ|חסימ\S*(?:\s+\S+){0,2}\s+(?:צפוי|מתוכננ)/;
const NO_CLOSURE = /(?:ללא|בלי|אין)\s+(?:\S+\s+)?חסימ|לא\s+(?:צפוי\S*\s+)?(?:ייחס|יחסמ|ייסגר|נחסום|נחסמ|לחסום|חסימ)/;

export function statesClosure({ title, summary }: Pick<NewsItem, 'title' | 'summary'>): boolean {
  if (NO_CLOSURE.test(`${title} ${summary}`)) return false;
  return CLOSURE.test(title) || FUTURE_CLOSURE.test(summary);
}

const HELD_ON_ROAD = /(?:המחאה|ההפגנה|האירוע|העצרת|התהלוכה)\s+[תי]תקיי?ם על הכביש/;
const MARCH_ON_ROAD = /(?:תהלוכה|צעדה)[^.]{0,80} על כביש/;
/** "During speeches, protesters may not step onto the road" says nothing about the rest of the event. */
const ONLY_DURING_SPEECHES = /במהלך נשיאת נאומים[^.]{0,160}/g;
const FORBIDDEN =
  /איסור(?: מוחלט)? (?:על )?(?:ירידה|חסימת|לחסום)|על המדרכ(?:ה|ות) בלבד|לא תותר כל ירידה לכביש|ללא חסימת|אין לרדת לכביש|לא (?:מאושר לחסום|תתאפשר חסימת|תבוצע (?:תהלוכה או )?חסימת)/;

/** What the conditions the police set say about the road. A published street list always wins. */
export function policeClosure(conditions: string, roads: readonly string[]): BlockEvent['closure'] {
  if (roads.length > 0) return 'approved';
  if (HELD_ON_ROAD.test(conditions)) return 'expected';
  if (MARCH_ON_ROAD.test(conditions)) return 'possible';
  return FORBIDDEN.test(conditions.replace(ONLY_DURING_SPEECHES, ' ')) ? 'forbidden' : 'possible';
}
