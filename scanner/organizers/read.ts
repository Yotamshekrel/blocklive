import { israelDay } from '../../shared/time.ts';
import { readText, type Fetcher } from '../http.ts';
import type { SourcedReport } from '../merge.ts';
import type { NewsItem } from '../news/feeds.ts';
import { findDay, statesDay } from '../news/day.ts';
import { findPlace, isAbroad, isCancelled, padClock } from '../news/keywords.ts';
import { comparable } from '../text.ts';
import { parseJunctions, type Junction } from './junctions.ts';
import { parsePosts, type Post } from './telegram.ts';

export interface Organizer {
  id: string;
  name: string;
  channel: string;
  /** Page listing the junctions of a weekly demonstration the channel announces. */
  junctionsUrl?: string;
}

/** Public channels of organisers, whatever their politics. All are shown the same way. */
export const ORGANIZERS: readonly Organizer[] = [
  { id: 'org-imtirtzu', name: 'אם תרצו', channel: 'imtirtzu', junctionsUrl: 'https://imti.org.il/project/85327/' },
  { id: 'org-kaplan', name: 'כוח קפלן', channel: 'kaplanforce' },
  { id: 'org-standing', name: 'עומדים ביחד', channel: 'standingtogether' },
];

const PROTEST = /הפגנ|מפגין|נפגין|מפגינים|עצרת|מחאה|צעדה|צעדת/;
const CLOCK = /(?<![\d:])(\d{1,2}:\d{2})(?![\d:])/;
const NOT_THE_EVENT = /הסע|איסוף|אוטובוס|רכבת|זום|שידור/;
const LOOKING_BACK = /תודה|אמש|אתמול|היה |הייתה |היו |הגיע|השתתפו|עמדו|שעמד|סיכום/;
/** The plural: a post about one junction says nothing about the others. */
const ALL_JUNCTIONS = /צמתים/;
const WEEKLY_DAY =
  /יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי)(?: הזה| הקרוב)?(?:[\s,|]+(?:ה-?)?\d{1,2}[./]\d{1,2}(?![\d:]))?/g;
const COMING_ROUND = /כל יום|יום \S+ (?:הזה|הקרוב)/;

const toItem = (post: Post, name: string, text: string, url = post.url): NewsItem => ({
  title: text.slice(0, 1000),
  summary: '',
  url,
  publishedAt: post.publishedAt,
  outlet: name,
  organizer: true,
});

const publishedDay = (post: Post): string => israelDay(new Date(post.publishedAt));

/** A cancellation covers the place it names, or everything the organiser announced before it. */
function isCalledOff(report: SourcedReport, posts: readonly Post[]): boolean {
  return posts.some((post) => {
    const text = post.lines.join(' ');
    if (post.publishedAt < report.item.publishedAt || !isCancelled(text)) return false;
    const cancelled = findPlace(text);
    if (!cancelled) return true;
    if (cancelled.place === cancelled.city) return report.city === cancelled.city;
    return ` ${comparable(report.place)} `.includes(` ${comparable(cancelled.place)} `);
  });
}

/** Only a line that states a day, an hour and a place counts. Nothing is pieced together. */
export function organizerReports(posts: readonly Post[], name: string): SourcedReport[] {
  const announced = posts.flatMap((post) => {
    if (!PROTEST.test(post.lines.join(' '))) return [];
    return post.lines.flatMap((line): SourcedReport[] => {
      const startClock = padClock(CLOCK.exec(line)?.[1]);
      const isSkipped = NOT_THE_EVENT.test(line) || LOOKING_BACK.test(line) || isAbroad(line);
      if (!startClock || !statesDay(line) || isSkipped) return [];
      const place = findPlace(line);
      const day = findDay(line, publishedDay(post));
      return place && day ? [{ mode: 'planned', ...place, day, startClock, endClock: null, item: toItem(post, name, line) }] : [];
    });
  });
  return announced.filter((report) => !isCalledOff(report, posts));
}

function announcesRound(post: Post): boolean {
  const text = post.lines.join(' ');
  const isAboutRound = PROTEST.test(text) && ALL_JUNCTIONS.test(text) && COMING_ROUND.test(text);
  return isAboutRound && CLOCK.test(text) && !LOOKING_BACK.test(text);
}

/** The list itself has no date, so it counts only when a recent post announces the coming round. */
export function weeklyJunctionReports(
  posts: readonly Post[],
  junctions: readonly Junction[],
  name: string,
  pageUrl: string,
): SourcedReport[] {
  const newest = posts.filter(announcesRound).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  if (!newest) return [];
  const text = newest.lines.join(' ');
  const days = text.match(WEEKLY_DAY) ?? [];
  const statedDay = days.find((value) => /\d/.test(value)) ?? days[0];
  const day = statedDay ? findDay(statedDay, publishedDay(newest)) : null;
  const startClock = padClock(CLOCK.exec(text)?.[1]);
  if (!day || !startClock) return [];
  const item = toItem(newest, name, text, pageUrl);
  return junctions
    .map((junction): SourcedReport => ({ mode: 'planned', ...junction, day, startClock, endClock: null, item }))
    .filter((report) => !isCalledOff(report, posts));
}

export async function readOrganizer(organizer: Organizer, fetcher: Fetcher, now: number): Promise<SourcedReport[]> {
  const { name, channel, junctionsUrl } = organizer;
  const posts = parsePosts(await readText(await fetcher(`https://t.me/s/${channel}`)), now);
  const announced = organizerReports(posts, name);
  if (!junctionsUrl) return announced;
  const junctions = parseJunctions(await readText(await fetcher(junctionsUrl)));
  if (junctions.length === 0) throw new Error('The junction list is empty or changed its format');
  return [...announced, ...weeklyJunctionReports(posts, junctions, name, junctionsUrl)];
}
