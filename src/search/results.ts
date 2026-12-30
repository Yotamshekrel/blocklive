import { distanceKm } from '../../shared/distance.ts';
import type { BlockEvent } from '../../shared/event.ts';
import { eventStatus, isInWindow, isRoadClosure } from '../../shared/status.ts';
import { israelDay } from '../../shared/time.ts';
import { locate } from '../places/locate.ts';
import { townNamed } from '../places/names.ts';
import { REGIONS } from '../places/towns.ts';
import { matchesPlace, searchableWords, type PlacedEvent } from './match.ts';
import { parseQuery, type Kind, type Query } from './query.ts';

export type Range = 'today' | 'week';
export type KindChoice = Kind | 'all';

export interface ResultsInput {
  events: readonly BlockEvent[];
  text: string;
  /** Null until the reader chooses. */
  range: Range | null;
  kind: KindChoice;
  showOther: boolean;
  now: number;
}

export interface TownGroup {
  key: string;
  name: string;
  closures: number;
  events: BlockEvent[];
  /** Events outside the town, which is only the closest one. */
  nearIds: ReadonlySet<string>;
}

export interface RegionGroup {
  label: string;
  towns: TownGroup[];
}

export interface NearbyTown {
  name: string;
  km: number;
  count: number;
}

export interface Results {
  query: Query;
  range: Range;
  kind: KindChoice;
  ranges: Record<Range, number>;
  counts: Record<KindChoice, number>;
  events: BlockEvent[];
  regions: RegionGroup[];
  nearby: NearbyTown[];
  /** What the same search finds on other days, when the day asked for has nothing. */
  otherDays: number;
  hiddenOther: number;
}

const UNKNOWN_LABEL = 'מיקום לא מזוהה';
const MAX_NEARBY = 3;
const MAX_NEARBY_KM = 40;

const kindOf = (event: BlockEvent): Kind => (isRoadClosure(event) ? 'closure' : 'demonstration');

const isOfKind = ({ event }: PlacedEvent, kind: KindChoice): boolean => kind === 'all' || kindOf(event) === kind;

function isLive(event: BlockEvent, now: number): boolean {
  return event.closure === 'reported' || isInWindow(event, now);
}

const isToday = ({ event }: PlacedEvent, now: number): boolean =>
  event.day === israelDay(new Date(now)) || isLive(event, now);

function toTowns(placed: readonly PlacedEvent[]): TownGroup[] {
  const names = [...new Set(placed.map(({ where }) => where.town ?? UNKNOWN_LABEL))];
  return names
    .map((name): TownGroup => {
      const own = placed.filter(({ where }) => (where.town ?? UNKNOWN_LABEL) === name);
      const closures = own.filter(({ event }) => isRoadClosure(event));
      const others = own.filter(({ event }) => !isRoadClosure(event));
      return {
        key: name,
        name,
        closures: closures.length,
        events: [...closures, ...others].map(({ event }) => event),
        nearIds: new Set(own.filter(({ where }) => where.isNear).map(({ event }) => event.id)),
      };
    })
    .sort((a, b) => Number(b.closures > 0) - Number(a.closures > 0) || a.name.localeCompare(b.name, 'he'));
}

function toRegions(placed: readonly PlacedEvent[]): RegionGroup[] {
  return [...REGIONS, { id: null, label: UNKNOWN_LABEL }]
    .map(({ id, label }) => ({ label, towns: toTowns(placed.filter(({ where }) => where.region === id)) }))
    .filter((region) => region.towns.length > 0);
}

function findNearby(query: Query, placed: readonly PlacedEvent[]): NearbyTown[] {
  const wanted = townNamed(query.towns[0] ?? '');
  if (!wanted) return [];
  const counts = new Map<string, number>();
  for (const { where } of placed) if (where.town) counts.set(where.town, (counts.get(where.town) ?? 0) + 1);
  return [...counts]
    .flatMap(([name, count]) => {
      const town = townNamed(name);
      return town ? [{ name, count, km: distanceKm(wanted.coords, town.coords) }] : [];
    })
    .filter(({ km }) => km <= MAX_NEARBY_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_NEARBY);
}

export function buildResults({ events, text, range, kind, showOther, now }: ResultsInput): Results {
  const upcoming = events
    .filter((event) => eventStatus(event, now).code !== 'ended')
    .map((event): PlacedEvent => {
      const where = locate(event);
      return { event, where, words: searchableWords(event, where) };
    });
  const query = parseQuery(text, now, new Set(upcoming.flatMap(({ words }) => [...words])));
  const chosenKind = query.kind ?? kind;
  const inDays = (item: PlacedEvent) => !query.days || query.days.includes(item.event.day);
  const isShown = ({ event }: PlacedEvent) => showOther || event.kind === 'demonstration';

  const allowed = upcoming.filter(inDays);
  const shown = allowed.filter(isShown);
  const found = shown.filter((item) => matchesPlace(item, query));
  const ofKind = found.filter((item) => isOfKind(item, chosenKind));
  const todays = ofKind.filter((item) => isToday(item, now));
  const chosenRange = query.days ? 'week' : (range ?? (todays.length > 0 ? 'today' : 'week'));
  const inRange = (item: PlacedEvent) => chosenRange === 'week' || isToday(item, now);

  const listed = ofKind.filter(inRange);
  const countable = found.filter(inRange);
  const closures = countable.filter((item) => isOfKind(item, 'closure')).length;
  const other = allowed.filter((item) => item.event.kind === 'other' && matchesPlace(item, query) && isOfKind(item, chosenKind) && inRange(item));
  const onAnyDay = upcoming.filter((item) => isShown(item) && isOfKind(item, chosenKind) && matchesPlace(item, query));
  return {
    query,
    range: chosenRange,
    kind: chosenKind,
    ranges: { today: todays.length, week: ofKind.length },
    counts: { all: countable.length, closure: closures, demonstration: countable.length - closures },
    events: listed.map(({ event }) => event),
    regions: toRegions(listed),
    nearby: listed.length === 0 ? findNearby(query, shown.filter((item) => isOfKind(item, chosenKind) && inRange(item))) : [],
    otherDays: query.days && listed.length === 0 ? onAnyDay.length : 0,
    hiddenOther: showOther ? 0 : other.length,
  };
}
