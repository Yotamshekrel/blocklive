import { DAYS_AHEAD } from '../shared/config.ts';
import type { BlockEvent, DataFile, SourceHealth } from '../shared/event.ts';
import { DAY_MS, addDays, israelDay } from '../shared/time.ts';
import { addCoordinates } from './geocode.ts';
import { errorMessage, type Fetcher } from './http.ts';
import { buildNewsEvents, mergeEvents, withinWindow, type SourcedReport } from './merge.ts';
import { FEEDS, fetchFeed, type Feed, type NewsItem } from './news/feeds.ts';
import { MAX_ITEMS_PER_CALL, extractWithGemini } from './news/gemini.ts';
import { extractByKeywords, isCandidate } from './news/keywords.ts';
import { ORGANIZERS, readOrganizer, type Organizer } from './organizers/read.ts';
import { scanPolice } from './police.ts';
import type { ScanState } from './state.ts';

export interface ScanInput {
  now: number;
  state: ScanState;
  previous: DataFile | null;
  fetcher: Fetcher;
  geminiKey?: string | undefined;
  geminiModel?: string | undefined;
  feeds?: readonly Feed[];
  organizers?: readonly Organizer[];
  pause?: (ms: number) => Promise<void>;
}

interface SourceResult<T> {
  rows: T[];
  health: SourceHealth;
}

async function readSource<T>(
  { id, name }: Pick<Feed, 'id' | 'name'>,
  input: ScanInput,
  load: () => Promise<T[]>,
): Promise<SourceResult<T>> {
  const checkedAt = new Date(input.now).toISOString();
  try {
    const rows = await load();
    return { rows, health: { id, name, ok: true, checkedAt, lastOkAt: checkedAt, items: rows.length } };
  } catch (error) {
    console.warn(`Source ${id} failed: ${errorMessage(error)}`);
    const lastOkAt = input.previous?.health.find((entry) => entry.id === id)?.lastOkAt ?? null;
    return { rows: [], health: { id, name, ok: false, checkedAt, lastOkAt, items: 0 } };
  }
}

type NewsEntry = ScanState['news'][string];

const readByRules = (item: NewsItem): NewsEntry => ({ item, reports: extractByKeywords(item), readBy: 'rules' });

async function readItems(items: readonly NewsItem[], input: ScanInput): Promise<NewsEntry[]> {
  if (input.geminiKey && items.length > 0) {
    try {
      const reports = await extractWithGemini(items, input.geminiKey, input.fetcher, input.geminiModel);
      return items.map((item, index) => ({ item, reports: reports[index] ?? [], readBy: 'ai' }));
    } catch (error) {
      console.warn(`Gemini failed, using keyword rules: ${errorMessage(error)}`);
    }
  }
  return items.map(readByRules);
}

async function updateNews(items: readonly NewsItem[], input: ScanInput): Promise<ScanState['news']> {
  const candidates = [...new Map(items.filter(isCandidate).map((item) => [item.url, item])).values()];
  // Items the AI could not read last time get another try; the rules' answer is kept until then.
  const isDone = (item: NewsItem): boolean => {
    const known = input.state.news[item.url];
    return known !== undefined && (known.readBy === 'ai' || !input.geminiKey);
  };
  const fresh = candidates
    .filter((item) => !isDone(item))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const forAi = fresh.slice(0, MAX_ITEMS_PER_CALL);
  const entries = [...(await readItems(forAi, input)), ...fresh.slice(MAX_ITEMS_PER_CALL).map(readByRules)];
  const added = Object.fromEntries(entries.map((entry) => [entry.item.url, entry]));
  const today = israelDay(new Date(input.now));
  const isStillUseful = ({ item, reports: known }: NewsEntry): boolean =>
    input.now - Date.parse(item.publishedAt) < 2 * DAY_MS || known.some((report) => report.day >= today);
  return Object.fromEntries(
    Object.entries({ ...input.state.news, ...added }).filter(([, entry]) => isStillUseful(entry)),
  );
}

/** Drops dates the reader could not have learned from the item, such as last year. */
function sourcedReports(news: ScanState['news']): SourcedReport[] {
  return Object.values(news).flatMap(({ item, reports }) => {
    const published = israelDay(new Date(item.publishedAt));
    return reports
      .filter((report) => report.day >= published && report.day <= addDays(published, DAYS_AHEAD))
      .map((report) => ({ ...report, item }));
  });
}

const previousPolice = (previous: DataFile | null): BlockEvent[] =>
  (previous?.events ?? [])
    .filter((event) => event.id.startsWith('police-'))
    .map((event) => ({ ...event, sources: event.sources.filter((source) => source.official) }));

export async function runScan(input: ScanInput): Promise<{ data: DataFile; state: ScanState }> {
  const feeds = input.feeds ?? FEEDS;
  const organizers = input.organizers ?? ORGANIZERS;
  const [police, news, announced] = await Promise.all([
    readSource({ id: 'police', name: 'משטרת ישראל' }, input, () => scanPolice(input.fetcher)),
    Promise.all(feeds.map((feed) => readSource(feed, input, () => fetchFeed(feed, input.fetcher, input.now)))),
    Promise.all(
      organizers.map((entry) => readSource(entry, input, () => readOrganizer(entry, input.fetcher, input.now))),
    ),
  ]);
  const health = [police.health, ...[...news, ...announced].map((result) => result.health)];
  if (health.every((entry) => !entry.ok)) throw new Error('Every source failed; keeping the previous data');

  const newsState = await updateNews(news.flatMap((result) => result.rows), input);
  const policeEvents = police.health.ok ? police.rows : previousPolice(input.previous);
  const reports = [...sourcedReports(newsState), ...announced.flatMap((result) => result.rows)];
  const merged = mergeEvents(policeEvents, buildNewsEvents(reports));
  const { events, cache } = await addCoordinates(
    withinWindow(merged, input.now, DAYS_AHEAD),
    input.state.geo,
    input.fetcher,
    input.now,
    input.pause,
  );
  return {
    data: { version: 1, updatedAt: new Date(input.now).toISOString(), events, health },
    state: { version: 1, geo: cache, news: newsState },
  };
}
