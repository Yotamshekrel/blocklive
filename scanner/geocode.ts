import { z } from 'zod';
import type { BlockEvent } from '../shared/event.ts';
import { DAY_MS } from '../shared/time.ts';
import { errorMessage, readBody, type Fetcher } from './http.ts';
import { comparable } from './text.ts';

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
/** The free service allows one request per second. */
const PAUSE_MS = 1_100;
const MAX_LOOKUPS_PER_RUN = 25;
/** A service that hangs must not eat the time the scan needs to publish. */
const MAX_FAILURES_IN_A_ROW = 3;
const RETRY_MISS_AFTER_MS = 7 * DAY_MS;
const MAX_KM_FROM_CITY = 15;

const coordsSchema = z.tuple([z.number(), z.number()]);
export const geoCacheSchema = z.record(
  z.string(),
  z.object({ coords: coordsSchema.nullable(), at: z.number() }),
);
export type GeoCache = z.infer<typeof geoCacheSchema>;
type Coords = z.infer<typeof coordsSchema>;

const answerSchema = z.array(
  z.object({ lat: z.coerce.number(), lon: z.coerce.number(), display_name: z.string() }),
);

export function distanceKm([lonA, latA]: Coords, [lonB, latB]: Coords): number {
  const kmPerDegree = 111.2;
  const x = (lonA - lonB) * Math.cos((((latA + latB) / 2) * Math.PI) / 180);
  return Math.hypot(x, latA - latB) * kmPerDegree;
}

/** "Tel Aviv district" covers a dozen other cities, so districts do not count as the city. */
export function isInCity(address: string, city: string): boolean {
  const wanted = comparable(city);
  return address
    .split(',')
    .map((part) => part.trim())
    .filter((part) => !/^(נפת|מחוז)\s/.test(part))
    .some((part) => comparable(part) === wanted || comparable(part).startsWith(`${wanted} `));
}

/** With no city to check against, a similar name elsewhere in the country is a wrong pin. */
const isNamed = (address: string, name: string): boolean =>
  comparable(address.split(',')[0] ?? '') === comparable(name);

/** Search phrases from the most exact to the least. */
export function placeQueries(place: string, city: string | null): string[] {
  const parts = place.split(',').map((part) => part.trim());
  const candidates = [place.replaceAll(',', ' '), ...parts].map((part) =>
    part.replace(/^ככר /, 'כיכר ').replace(/\s+/g, ' ').trim(),
  );
  const useful = [...new Set(candidates)].filter((part) => part.length > 2 && part !== city);
  return useful.slice(0, 3).map((part) => (city ? `${part}, ${city}` : part));
}

type Lookup = (query: string, city: string | null) => Promise<Coords | null>;

export async function addCoordinates(
  events: readonly BlockEvent[],
  cache: GeoCache,
  fetcher: Fetcher,
  now: number,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<{ events: BlockEvent[]; cache: GeoCache }> {
  let nextCache = cache;
  let lookups = 0;
  let failures = 0;

  const lookup: Lookup = async (query, city) => {
    const known = nextCache[query];
    if (known && (known.coords || now - known.at < RETRY_MISS_AFTER_MS)) return known.coords;
    if (lookups >= MAX_LOOKUPS_PER_RUN || failures >= MAX_FAILURES_IN_A_ROW) return null;
    if (lookups > 0) await pause(PAUSE_MS);
    lookups += 1;
    const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '5', countrycodes: 'il,ps' });
    try {
      const response = await fetcher(`${ENDPOINT}?${params}`, { headers: { 'Accept-Language': 'he' } });
      // The service happily answers with a same-named street in the next town.
      const hit = answerSchema
        .parse(await readBody(response))
        .find((row) => (city ? isInCity(row.display_name, city) : isNamed(row.display_name, query)));
      const coords: Coords | null = hit ? [hit.lon, hit.lat] : null;
      failures = 0;
      nextCache = { ...nextCache, [query]: { coords, at: now } };
      return coords;
    } catch (error) {
      failures += 1;
      console.warn(`Geocoding failed for "${query}": ${errorMessage(error)}`);
      return null;
    }
  };

  let located: BlockEvent[] = [];
  for (const event of events) {
    located = [...located, await locate(event, lookup)];
  }
  return { events: located, cache: nextCache };
}

async function locate(event: BlockEvent, lookup: Lookup): Promise<BlockEvent> {
  const cityCoords = event.city ? await lookup(event.city, event.city) : null;
  // A numbered highway has no single point, so without a city it stays off the map.
  const isBareHighway = /^כביש \d+$/.test(event.place);
  if (!isBareHighway) {
    // An approved street is a good second guess when the address itself is unknown.
    const queries = [event.place, ...event.roads.slice(0, 2)].flatMap((name) => placeQueries(name, event.city));
    for (const query of [...new Set(queries)]) {
      const coords = await lookup(query, event.city);
      const isPlausible = coords && (!cityCoords || distanceKm(coords, cityCoords) <= MAX_KM_FROM_CITY);
      if (isPlausible) return { ...event, coords, coordsPrecision: 'place' };
    }
  }
  return cityCoords ? { ...event, coords: cityCoords, coordsPrecision: 'city' } : event;
}
