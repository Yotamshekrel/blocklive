import { REGIONS, type RegionId } from '../places/towns.ts';
import { shortDay } from '../dayName.ts';
import type { Query } from './query.ts';
import type { Results } from './results.ts';

const regionLabel = (id: RegionId): string => REGIONS.find((region) => region.id === id)!.label;

export const countOf = (count: number, one: string, many: string): string => (count === 1 ? one : `${count} ${many}`);

const closuresText = (count: number): string => countOf(count, 'חסימה אחת', 'חסימות');
export const demonstrationsText = (count: number): string => countOf(count, 'הפגנה אחת', 'הפגנות');

/** The answer to "is anything closed", in one sentence. */
export function summaryText({ counts, kind }: Pick<Results, 'counts' | 'kind'>): string {
  const { closure, demonstration } = counts;
  if (kind === 'closure') return `${closuresText(closure)}.`;
  if (kind === 'demonstration') return `${demonstrationsText(demonstration)} בלי חסימה שפורסמה.`;
  if (closure === 0) return `לא פורסמה חסימה. יש ${demonstrationsText(demonstration)}.`;
  if (demonstration === 0) return `${closuresText(closure)}.`;
  return `${closuresText(closure)}, ועוד ${demonstrationsText(demonstration)} בלי חסימה שפורסמה.`;
}

/** What the search understood, shown only when it did more than look for the typed words. */
export function understoodText(query: Query, now: number): string | null {
  const { days, kind, regions, towns, words } = query;
  if (!days && !kind && regions.length === 0 && towns.length < 2) return null;
  const parts = [
    ...(kind ? [kind === 'closure' ? 'רק חסימות' : 'רק הפגנות'] : []),
    ...towns,
    ...regions.map(regionLabel),
    ...(words.length > 0 ? [`"${words.join(' ')}"`] : []),
    ...(days ?? []).map((day) => shortDay(day, now)),
  ];
  return parts.join(' · ');
}

const KIND_TEXT = { all: 'הפגנות או חסימות', closure: 'חסימות', demonstration: 'הפגנות' } as const;

export function emptyText({ query, kind, range }: Pick<Results, 'query' | 'kind' | 'range'>, now: number): string {
  const { days, towns, regions, words } = query;
  const when = days ? days.map((day) => shortDay(day, now)).join(' או ') : range === 'today' ? 'היום' : 'השבוע';
  const places = [...towns, ...regions.map((id) => regionLabel(id).replace(/^ה/, ''))].map((name) => ` ב${name}`);
  const about = words.length > 0 ? ` עם "${words.join(' ')}"` : '';
  return `${when} לא מצאנו ${KIND_TEXT[kind]}${places.join(' או')}${about}.`;
}
