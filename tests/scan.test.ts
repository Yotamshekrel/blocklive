import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { addCoordinates, placeQueries } from '../scanner/geocode.ts';
import { distanceKm } from '../shared/distance.ts';
import type { Fetcher } from '../scanner/http.ts';
import { buildNewsEvents, mergeEvents, withinWindow, type SourcedReport } from '../scanner/merge.ts';
import type { Feed } from '../scanner/news/feeds.ts';
import { runScan } from '../scanner/scan.ts';
import { EMPTY_STATE, readJson, stateSchema, writeJson } from '../scanner/state.ts';
import { dataFileSchema } from '../shared/event.ts';
import { NOW, makeEvent } from './helpers.ts';

const noPause = async () => {};
const report = (fields: Partial<SourcedReport> = {}, outlet = 'ynet', at = '2026-12-30T10:00:00.000Z'): SourcedReport => ({
  mode: 'blocking', place: 'כביש 4', city: 'בני ברק', day: '2026-12-30', startClock: null, endClock: null,
  item: { title: 't', summary: '', url: `https://example.com/${outlet}`, outlet, publishedAt: at },
  ...fields,
});

describe('news events', () => {
  test('joins outlets that report the same road and keeps the newest time', () => {
    const events = buildNewsEvents([report(), report({}, 'ערוץ 14', '2026-12-30T11:00:00.000Z')]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ closure: 'reported', reportedAt: '2026-12-30T11:00:00.000Z', official: false });
    expect(events[0]!.sources.map((s) => s.outlet)).toEqual(['ערוץ 14', 'ynet']);
  });
  test('a reopening removes earlier reports but not later ones', () => {
    const opened = report({ mode: 'opened', city: null }, 'וואלה', '2026-12-30T12:00:00.000Z');
    expect(buildNewsEvents([report(), opened])).toEqual([]);
    expect(buildNewsEvents([report({}, 'ynet', '2026-12-30T13:00:00.000Z'), opened])).toHaveLength(1);
  });
  test('news about a demonstration the police list becomes one more source', () => {
    const news = buildNewsEvents([report({ mode: 'planned', place: 'רחוב קפלן', city: 'תל אביב' })]);
    const merged = mergeEvents([makeEvent()], news);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.sources.map((s) => s.outlet)).toEqual(['משטרת ישראל', 'ynet']);
  });
  test('road 4 is not road 40', () => {
    const news = buildNewsEvents([report({ mode: 'planned', place: 'כביש 4', city: 'תל אביב' })]);
    expect(mergeEvents([makeEvent({ place: 'כביש 40' })], news)).toHaveLength(2);
  });
  test('a city-wide headline is not glued to one police event', () => {
    const news = buildNewsEvents([report({ mode: 'planned', place: 'תל אביב', city: 'תל אביב' })]);
    expect(mergeEvents([makeEvent()], news)).toHaveLength(2);
  });
});

test('window keeps today, the coming week and events running past midnight', () => {
  const rows = [
    makeEvent({ id: 'old', day: '2026-12-29', end: '2026-12-29T19:00:00.000Z' }),
    makeEvent({ id: 'late', day: '2026-12-29', end: '2026-12-30T18:00:00.000Z', start: '2026-12-29T18:00:00.000Z' }),
    makeEvent({ id: 'long', day: '2026-12-28', start: '2026-12-28T21:00:00.000Z', end: '2026-12-30T17:00:00.000Z' }),
    makeEvent({ id: 'today' }),
    makeEvent({ id: 'far', day: '2027-02-07' }),
  ];
  expect(withinWindow(rows, NOW, 8).map((e) => e.id)).toEqual(['long', 'late', 'today']);
});

describe('coordinates', () => {
  const answer = (rows: Record<string, [number, number, string]>): Fetcher => async (url) => {
    const hit = rows[new URL(url).searchParams.get('q')!];
    return Response.json(hit ? [{ lon: hit[0], lat: hit[1], display_name: hit[2] }] : []);
  };
  test('ignores a same-named street in another town', async () => {
    const fetcher = vi.fn(answer({
      'תל אביב': [34.78, 32.08, 'תל־אביב–יפו, ישראל'],
      'רחוב קפלן, תל אביב': [34.8, 32.17, 'רחוב קפלן, הרצליה, ישראל'],
    }));
    const { events, cache } = await addCoordinates([makeEvent()], {}, fetcher, NOW, noPause);
    expect(events[0]).toMatchObject({ coords: [34.78, 32.08], coordsPrecision: 'city' });
    const calls = fetcher.mock.calls.length;
    await addCoordinates([makeEvent()], cache, fetcher, NOW, noPause);
    expect(fetcher.mock.calls.length).toBe(calls);
  });
  test('without a city, only a place with the same name gets a pin', async () => {
    const fetcher = answer({
      'צומת גולני': [35.32, 32.62, 'צומת עפולה עילית, גולני, עפולה, ישראל'],
      'צומת גומא': [35.57, 33.17, 'צומת גומא, 90, ישראל'],
    });
    const rows = ['צומת גולני', 'צומת גומא'].map((place) => makeEvent({ id: place, place, city: null, roads: [] }));
    const { events } = await addCoordinates(rows, {}, fetcher, NOW, noPause);
    expect(events.map((e) => e.coords)).toEqual([null, [35.57, 33.17]]);
  });
  test('does not mistake the Tel Aviv district for the city', async () => {
    const fetcher = answer({
      'תל אביב': [34.78, 32.08, 'תל־אביב–יפו, נפת תל אביב, מחוז תל אביב, ישראל'],
      'רחוב קפלן, תל אביב': [34.8315, 32.0537, 'רחוב קפלן, רמת גן, נפת תל אביב, מחוז תל אביב, ישראל'],
    });
    const { events } = await addCoordinates([makeEvent()], {}, fetcher, NOW, noPause);
    expect(events[0]!.coordsPrecision).toBe('city');
  });
  test('uses the exact place when it is in the city', async () => {
    const fetcher = answer({
      'תל אביב': [34.78, 32.08, 'תל־אביב–יפו, ישראל'],
      'רחוב קפלן, תל אביב': [34.787, 32.073, 'רחוב קפלן, תל־אביב–יפו, ישראל'],
    });
    const { events } = await addCoordinates([makeEvent()], {}, fetcher, NOW, noPause);
    expect(events[0]!.coordsPrecision).toBe('place');
  });
  test('leaves a bare highway off the map and survives a failing service', async () => {
    const fetcher: Fetcher = async () => { throw new Error('down'); };
    const { events } = await addCoordinates([makeEvent({ place: 'כביש 4', city: null })], {}, fetcher, NOW, noPause);
    expect(events[0]!.coords).toBeNull();
  });
  test('gives up quickly when the service is down', async () => {
    const fetcher = vi.fn(async () => { throw new Error('timeout'); });
    const events = Array.from({ length: 10 }, (_, i) => makeEvent({ id: `e${i}`, city: `עיר ${i}` }));
    await addCoordinates(events, {}, fetcher, NOW, noPause);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  test('helpers', () => {
    expect(placeQueries('הרברט סמואל, צומת המשטרה', 'חדרה')).toEqual([
      'הרברט סמואל צומת המשטרה, חדרה', 'הרברט סמואל, חדרה', 'צומת המשטרה, חדרה',
    ]);
    expect(distanceKm([34.78, 32.08], [34.78, 32.08])).toBe(0);
  });
});

describe('runScan', () => {
  const feeds: Feed[] = [{ id: 'ynet', name: 'ynet', url: 'https://feed.test/ynet' }];
  const rss = `<rss><channel><item><title>הפגנת חרדים: כביש 4 נחסם בבני ברק</title><link>https://news.test/1</link>
    <pubDate>Wed, 30 Dec 2026 13:00:00 GMT</pubDate></item></channel></rss>`;
  const network = (isPoliceUp: boolean, isGeminiUp = true): Fetcher => async (url) => {
    if (url.includes('Yshuvim')) return Response.json([{ Key: '5000', Value: 'תל אביב - יפו' }]);
    if (url.includes('gov.il')) {
      if (!isPoliceUp) throw new Error('HTTP 403');
      return Response.json({ TotalResults: 1, Results: [{ Data: {
        name: 'מחאה', Ktovet: 'תל אביב - יפו ככר הבימה', TeurYshuv: '5000',
        TaarichMe: '30/12/2026 18:00', TaarichAd: '30/12/2026 21:00', StatusMivtza: 'אושר',
      } }] });
    }
    if (url.includes('googleapis') && !isGeminiUp) throw new Error('HTTP 429');
    if (url.includes('nominatim')) return Response.json([]);
    return new Response(rss);
  };
  const base = { now: NOW, state: EMPTY_STATE, previous: null, feeds, pause: noPause };

  test('combines police and news into a valid file', async () => {
    const { data, state } = await runScan({ ...base, fetcher: network(true) });
    expect(dataFileSchema.safeParse(data).success).toBe(true);
    expect(data.events.map((e) => e.closure).sort()).toEqual(['possible', 'reported']);
    expect(Object.keys(state.news)).toEqual(['https://news.test/1']);
  });
  test('keeps the last police events when the police site fails', async () => {
    const good = await runScan({ ...base, fetcher: network(true) });
    const { data } = await runScan({ ...base, previous: good.data, fetcher: network(false) });
    expect(data.events.some((e) => e.id.startsWith('police-'))).toBe(true);
    expect(data.health[0]).toMatchObject({ id: 'police', ok: false, lastOkAt: good.data.updatedAt });
  });
  test('falls back to keyword rules when the AI quota is out', async () => {
    const { data } = await runScan({ ...base, geminiKey: 'k', fetcher: network(true, false) });
    expect(data.events.some((e) => e.closure === 'reported')).toBe(true);
  });
  test('asks the AI again after a failed attempt', async () => {
    const failed = await runScan({ ...base, geminiKey: 'k', fetcher: network(true, false) });
    const asked = vi.fn(network(true, false));
    await runScan({ ...base, geminiKey: 'k', state: failed.state, fetcher: asked });
    expect(asked.mock.calls.some(([url]) => url.includes('googleapis'))).toBe(true);
  });
  test('adds what organisers publish, and one failing channel does not stop the scan', async () => {
    const page = `<div class="tgme_widget_message_wrap"><div data-post="good/1"><div class="js-message_text">הפגנה מחר 20:00 בכיכר החטופים</div>
      <time datetime="2026-12-30T08:00:00+00:00"></time></div></div>`;
    const fetcher: Fetcher = async (url) => (url === 'https://t.me/s/good' ? new Response(page) : network(true)(url));
    const organizers = [{ id: 'org-good', name: 'מארגן', channel: 'good' }, { id: 'org-bad', name: 'אחר', channel: 'bad' }];
    const { data } = await runScan({ ...base, organizers, fetcher });
    expect(dataFileSchema.parse(data).events.find((e) => e.place === 'כיכר החטופים')?.sources[0]).toMatchObject({ organizer: true });
    expect(data.health.filter((h) => h.id.startsWith('org-')).map((h) => h.ok)).toEqual([true, false]);
  });
  test('refuses to publish when every source fails', async () => {
    await expect(runScan({ ...base, fetcher: async () => { throw new Error('x'); } })).rejects.toThrow('Every source');
  });
});

test('state files survive a round trip and a corrupt file', async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'blocklive-')), 'nested', 'state.json');
  expect(await readJson(path, stateSchema)).toBeNull();
  await writeJson(path, EMPTY_STATE);
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(EMPTY_STATE);
  expect(await readJson(path, stateSchema)).toEqual(EMPTY_STATE);
  await writeFile(path, '{broken');
  expect(await readJson(path, stateSchema)).toBeNull();
});
