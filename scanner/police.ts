import { z } from 'zod';
import { POLICE_PAGE_URL } from '../shared/config.ts';
import type { BlockEvent } from '../shared/event.ts';
import { DAY_MS, israelDay, israelTimeToIso } from '../shared/time.ts';
import { policeClosure } from './closure.ts';
import { readBody, type Fetcher } from './http.ts';
import { plainText, removeHidden, removePhones, shortHash } from './text.ts';

const API = 'https://www.gov.il/api/police/DynamicCollectors/api/IshurMivtza';
const PAGE_SIZE = 10;
const MAX_PAGES = 60;
const PARALLEL_PAGES = 4;
/** Longer spans in the police list are data-entry slips or open-ended permits. */
const MAX_SPAN_MS = 2 * DAY_MS;
// Same limits as the data file, so one long field cannot block the whole update.
const MAX_STATUS_LENGTH = 60;
const MAX_CITY_LENGTH = 80;

const text = z.string().nullish().transform((value) => removeHidden(value ?? '').trim());

export const policeRecordSchema = z.object({
  name: text,
  Ktovet: text,
  TeurYshuv: text,
  TaarichMe: text,
  TaarichAd: text,
  TaarichIshurMamaz: text,
  MahutErua: text,
  StatusMivtza: text,
  Details: z.object({ DescriptionHtmlString: text }).nullish(),
});
export type PoliceRecord = z.infer<typeof policeRecordSchema>;

const pageSchema = z.object({
  Results: z.array(z.object({ Data: z.unknown() })),
  TotalResults: z.number().int().nonnegative(),
});
const localitiesSchema = z.array(z.object({ Key: z.string(), Value: z.string() }));

const PROTEST_WORDS =
  /הפגנ|מפגינ|מחא|משמרת|כנגד|נגד |איכות השלטון|לדמוקרטיה|חטופ|עומדים ביחד|אם תרצו|שביתה|שיירה/;
const NOT_PROTEST_WORDS = /ספר תורה|שמחת תורה|הקפות|עששיות|לפידים|מרוץ|מירוץ|תפילה|בית ספר|ביה"ס/;

export function classifyKind(record: Pick<PoliceRecord, 'name' | 'MahutErua'>): BlockEvent['kind'] {
  if (record.MahutErua === 'משמרת מחאה' || record.MahutErua === 'שיירה') return 'demonstration';
  if (NOT_PROTEST_WORDS.test(record.name)) return 'other';
  return PROTEST_WORDS.test(record.name) || /^עצרת/.test(record.name) ? 'demonstration' : 'other';
}

export function parsePoliceDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  return israelTimeToIso(year!, month!, day!, hour!, minute!);
}

/** The police write "city street   landmark"; the city repeats the locality field. */
export function cleanPlace(address: string, city: string): string {
  const withoutCity = city && address.startsWith(city) ? address.slice(city.length) : address;
  return removePhones(
    withoutCity
      .trim()
      .replace(/\s{2,}(?=\d)/g, ' ')
      .replace(/\s{2,}/g, ', '),
  );
}

export function parseApprovedRoads(html: string): { roads: string[]; intermittent: boolean } {
  const conditions = plainText(html);
  const match = /שאושרו לחסימה([^:]{0,60}):(.+?)פרט לכבישים אלו/.exec(conditions);
  if (!match) return { roads: [], intermittent: false };
  const roads = match[2]!
    .split(/\s*[–,]\s*|\s+-\s*|\.\s/)
    .map((road) => removePhones(road.replace(/^[\s:–.\-]+|[\s:–.\-]+$/g, '')))
    .filter((road) => road.length > 1);
  return { roads: [...new Set(roads)].slice(0, 40), intermittent: match[1]!.includes('לסירוגין') };
}

export function toEvent(record: PoliceRecord, cityByCode: ReadonlyMap<string, string>): BlockEvent | null {
  const start = parsePoliceDate(record.TaarichMe);
  if (!start || !record.Ktovet) return null;
  const rawEnd = parsePoliceDate(record.TaarichAd);
  const span = rawEnd ? Date.parse(rawEnd) - Date.parse(start) : 0;
  const isEndUsable = rawEnd !== null && span > 0 && span <= MAX_SPAN_MS;
  const cityName = cityByCode.get(record.TeurYshuv) ?? '';
  const place = cleanPlace(record.Ktovet, cityName);
  const conditions = record.Details?.DescriptionHtmlString ?? '';
  const { roads, intermittent } = parseApprovedRoads(conditions);
  const city = cityName.replace('תל אביב - יפו', 'תל אביב').slice(0, MAX_CITY_LENGTH) || null;

  return {
    id: `police-${shortHash([record.name, record.Ktovet, record.TaarichMe].join('|'))}`,
    kind: classifyKind(record),
    title: (removePhones(record.name) || 'אירוע ללא שם').slice(0, 300),
    city,
    place: (place || city || record.Ktovet).slice(0, 300),
    roads: roads.map((road) => road.slice(0, 300)),
    intermittent,
    day: israelDay(new Date(start)),
    start,
    end: isEndUsable ? rawEnd : null,
    note: rawEnd && !isEndUsable ? `ברישום המשטרה מופיע מועד סיום חריג: ${record.TaarichAd}` : null,
    policeStatus: removePhones(record.StatusMivtza).slice(0, MAX_STATUS_LENGTH) || null,
    closure: policeClosure(plainText(conditions), roads),
    official: true,
    reportedAt: null,
    coords: null,
    coordsPrecision: null,
    sources: [
      {
        outlet: 'משטרת ישראל',
        url: POLICE_PAGE_URL,
        publishedAt: parsePoliceDate(record.TaarichIshurMamaz),
        official: true,
      },
    ],
  };
}

export async function fetchPoliceRecords(fetcher: Fetcher): Promise<PoliceRecord[]> {
  const getPage = async (skip: number) => {
    const response = await fetcher(`${API}/mivtzalist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skip }),
    });
    return pageSchema.parse(await readBody(response));
  };
  const first = await getPage(0);
  const pageCount = Math.min(Math.ceil(first.TotalResults / PAGE_SIZE), MAX_PAGES);
  const skips = Array.from({ length: Math.max(pageCount - 1, 0) }, (_, i) => (i + 1) * PAGE_SIZE);
  let pages = [first];
  for (let i = 0; i < skips.length; i += PARALLEL_PAGES) {
    pages = [...pages, ...(await Promise.all(skips.slice(i, i + PARALLEL_PAGES).map(getPage)))];
  }
  return pages.flatMap((page) =>
    page.Results.flatMap(({ Data }) => {
      const parsed = policeRecordSchema.safeParse(Data);
      return parsed.success ? [parsed.data] : [];
    }),
  );
}

export async function fetchLocalities(fetcher: Fetcher): Promise<Map<string, string>> {
  const response = await fetcher(`${API}/Yshuvim`);
  const rows = localitiesSchema.parse(await readBody(response));
  return new Map(rows.filter((row) => row.Value).map((row) => [row.Key, row.Value]));
}

export async function scanPolice(fetcher: Fetcher): Promise<BlockEvent[]> {
  const [records, cities] = await Promise.all([fetchPoliceRecords(fetcher), fetchLocalities(fetcher)]);
  if (records.length === 0) throw new Error('Police list came back empty');
  const events = records.flatMap((record) => toEvent(record, cities) ?? []);
  if (events.length === 0) throw new Error('Police record format has changed');
  return [...new Map(events.map((event) => [event.id, event])).values()];
}
