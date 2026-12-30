import type { BlockEvent, EventSource } from '../shared/event.ts';
import { DAY_MS, dayAndClockToIso, israelDay } from '../shared/time.ts';
import { statesClosure } from './closure.ts';
import type { NewsItem } from './news/feeds.ts';
import type { Report } from './news/report.ts';
import { comparable, shortHash } from './text.ts';

export interface SourcedReport extends Report {
  item: NewsItem;
}

const MAX_SOURCES = 8;

const placeKey = (report: Pick<Report, 'place' | 'city'>): string =>
  `${report.city ? comparable(report.city) : ''}|${comparable(report.place)}`;

function toSource(item: NewsItem): EventSource {
  return { outlet: item.outlet, url: item.url, publishedAt: item.publishedAt, official: false, ...(item.organizer && { organizer: true }) };
}

function mergeSources(items: readonly NewsItem[]): EventSource[] {
  const newestFirst = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const byOutlet = new Map<string, EventSource>();
  for (const item of newestFirst) {
    if (!byOutlet.has(item.outlet)) byOutlet.set(item.outlet, toSource(item));
  }
  return [...byOutlet.values()].slice(0, MAX_SOURCES);
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups.values()];
}

/** A reopening cancels earlier "blocked" reports about the same road, with or without a city. */
function isReopened(report: SourcedReport, openings: readonly SourcedReport[]): boolean {
  return openings.some(
    (opening) =>
      comparable(opening.place) === comparable(report.place) &&
      (!opening.city || !report.city || opening.city === report.city) &&
      opening.item.publishedAt >= report.item.publishedAt,
  );
}

function toNewsEvent(group: readonly SourcedReport[]): BlockEvent {
  const newestFirst = [...group].sort((a, b) => b.item.publishedAt.localeCompare(a.item.publishedAt));
  const newest = newestFirst[0]!;
  const isBlocking = newest.mode === 'blocking';
  const timed = newestFirst.find((report) => report.startClock) ?? newest;
  const start = !isBlocking && timed.startClock ? dayAndClockToIso(newest.day, timed.startClock) : null;
  const end = start && timed.endClock ? dayAndClockToIso(newest.day, timed.endClock) : null;
  const isClosureStated = group.some((report) => report.closesRoads !== false && statesClosure(report.item));
  const isFromOrganizers = group.every((report) => report.item.organizer);
  const plannedTitle = isFromOrganizers ? 'הפגנה שפרסמו המארגנים' : 'הפגנה שפורסמה בחדשות';
  return {
    id: `news-${shortHash(`${newest.mode}|${newest.day}|${placeKey(newest)}`)}`,
    kind: 'demonstration',
    title: isBlocking ? 'דיווח על חסימה בגלל הפגנה' : plannedTitle,
    city: newest.city,
    place: newest.place,
    roads: [],
    intermittent: false,
    day: newest.day,
    start,
    end: end && start && end > start ? end : null,
    note: null,
    policeStatus: null,
    closure: isBlocking ? 'reported' : isClosureStated ? 'expected' : 'possible',
    official: false,
    reportedAt: isBlocking ? newest.item.publishedAt : null,
    coords: null,
    coordsPrecision: null,
    sources: mergeSources(group.map((report) => report.item)),
  };
}

function isSamePlan(police: BlockEvent, news: BlockEvent): boolean {
  if (news.closure === 'reported' || police.day !== news.day) return false;
  if (!police.city || police.city !== news.city) return false;
  const city = comparable(police.city);
  const policePlaces = [police.place, ...police.roads, police.title];
  // "Nahariya junction" is a place of its own, although only the city's name is left without the word "junction".
  const isCityJunction = /^(צומת|מחלף) /.test(news.place) && comparable(news.place) === city;
  if (isCityJunction) return policePlaces.some((place) => ` ${place} `.includes(` ${news.place} `));
  const newsPlace = ` ${comparable(news.place)} `.replace(` ${city} `, ' ').trim();
  return newsPlace !== '' && policePlaces.some((place) => ` ${comparable(place)} `.includes(` ${newsPlace} `));
}

/** A closure that an outlet announces matters to a driver even when the police record does not mention it. */
function withNews(event: BlockEvent, news: readonly BlockEvent[]): BlockEvent {
  if (news.length === 0) return event;
  const isUpgraded = event.closure !== 'approved' && news.some((item) => item.closure === 'expected');
  const sources = [...event.sources, ...news.flatMap((item) => item.sources)].slice(0, MAX_SOURCES);
  return { ...event, sources, closure: isUpgraded ? 'expected' : event.closure };
}

export function buildNewsEvents(reports: readonly SourcedReport[]): BlockEvent[] {
  const openings = reports.filter((report) => report.mode === 'opened');
  const live = reports.filter(
    (report) =>
      report.mode === 'planned' || (report.mode === 'blocking' && !isReopened(report, openings)),
  );
  return groupBy(live, (report) => `${report.mode}|${report.day}|${placeKey(report)}`).map(toNewsEvent);
}

/** Joins news about a demonstration the police already list, and keeps the rest as separate events. */
export function mergeEvents(police: readonly BlockEvent[], news: readonly BlockEvent[]): BlockEvent[] {
  const matches = new Map(news.map((item) => [item.id, police.find((event) => isSamePlan(event, item))?.id]));
  const enriched = police.map((event) => withNews(event, news.filter((item) => matches.get(item.id) === event.id)));
  return [...enriched, ...news.filter((item) => !matches.get(item.id))];
}

export function withinWindow(events: readonly BlockEvent[], now: number, daysAhead: number): BlockEvent[] {
  const today = israelDay(new Date(now));
  const yesterday = israelDay(new Date(now - DAY_MS));
  const lastDay = israelDay(new Date(now + (daysAhead - 1) * DAY_MS));
  return events
    .filter((event) => {
      if (event.day > lastDay) return false;
      const isStillRunning = event.end !== null && Date.parse(event.end) > now;
      const recentReport = event.day === yesterday && event.closure === 'reported';
      return event.day >= today || isStillRunning || recentReport;
    })
    .sort((a, b) => (a.start ?? `${a.day}T99`).localeCompare(b.start ?? `${b.day}T99`));
}
