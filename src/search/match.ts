import type { BlockEvent } from '../../shared/event.ts';
import type { Whereabouts } from '../places/locate.ts';
import { REGIONS } from '../places/towns.ts';
import type { Query } from './query.ts';
import { allowedTypos, editDistance, withoutPrefixes, wordsOf } from './text.ts';

export interface PlacedEvent {
  event: BlockEvent;
  where: Whereabouts;
  words: ReadonlySet<string>;
}

/** Words that describe a place without naming it. They help only when nothing else was typed. */
const GENERIC = new Set(['כביש', 'רחוב', 'צומת', 'מחלף', 'כיכר', 'דרך', 'שדרות', 'שדרה']);
const ROAD = 'כביש';
const MIN_FUZZY = 5;

export function searchableWords(event: BlockEvent, where: Whereabouts): ReadonlySet<string> {
  const region = REGIONS.find(({ id }) => id === where.region)?.label ?? '';
  const outlets = event.sources.map((source) => source.outlet);
  const words = wordsOf([event.place, event.title, ...event.roads, where.town ?? '', region, ...outlets].join(' '));
  // Kept together, so that "road 30" does not find house number 30.
  const roads = words.flatMap((word, index) => (words[index - 1] === ROAD && /^\d+$/.test(word) ? [`${ROAD} ${word}`] : []));
  return new Set([...words, ...roads]);
}

function matchesWord(word: string, words: ReadonlySet<string>): boolean {
  if (/\d/.test(word)) return words.has(word);
  const forms = withoutPrefixes(word);
  return [...words].some((candidate) =>
    forms.some((form) => {
      if (withoutPrefixes(candidate).some((known) => known.startsWith(form))) return true;
      return form.length >= MIN_FUZZY && editDistance(form, candidate) <= allowedTypos(form);
    }),
  );
}

function wantedWords(words: readonly string[]): string[] {
  const joined = words.flatMap((word, index) => {
    const isRoadNumber = /^\d+$/.test(word) && words[index - 1]?.endsWith(ROAD);
    return isRoadNumber ? [`${ROAD} ${word}`] : [word];
  });
  const naming = joined.filter((word) => !withoutPrefixes(word).some((form) => GENERIC.has(form)));
  return naming.length > 0 ? naming : joined;
}

/** Place and free words only. Day and kind are counted separately on screen. */
export function matchesPlace({ where, words }: PlacedEvent, query: Query): boolean {
  if (query.towns.length > 0 && !(where.town && query.towns.includes(where.town))) return false;
  if (query.regions.length > 0 && !(where.region && query.regions.includes(where.region))) return false;
  return wantedWords(query.words).every((word) => matchesWord(word, words));
}
