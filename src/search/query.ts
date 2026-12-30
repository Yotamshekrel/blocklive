import { LONGEST_NAME_WORDS, TOWN_SPELLINGS, isCommonWord, townNamed } from '../places/names.ts';
import type { RegionId } from '../places/towns.ts';
import { takeDate, takeDayWords } from './days.ts';
import { allowedTypos, editDistance, normalize, withoutPrefixes } from './text.ts';

export type Kind = 'closure' | 'demonstration';

export interface Query {
  days: string[] | null;
  kind: Kind | null;
  regions: RegionId[];
  towns: string[];
  /** What is left to look for in names of streets, junctions, events and sources. */
  words: string[];
  /** Typos we fixed, so the reader can see what was searched. */
  guesses: Array<{ typed: string; town: string }>;
}

const CLOSURE = /(?<=^| )[בהלו]{0,2}(?:חסימ(?:ה|ות|ת)|חסומ(?:ה|ים|ות)|חסום|נחסמ(?:ים|ו|ות)|נחסם|סגור(?:ים|ות)?)(?= |$)/g;
const DEMONSTRATION = /(?<=^| )[בהלו]{0,2}(?:הפגנ(?:ה|ות|ת)|מחא(?:ה|ות|ת))(?= |$)/g;
const FILLERS = new Set(
  'של את איפה היכן יש האם ליד באזור אזור בגלל מתי לי אני על עם כל ברחבי או גם מה אין לא בשביל כבישים הכבישים דרכים נוסע נוסעת נוסעים בדרך ב ל ה ו'.split(' '),
);
const REGION_WORDS: ReadonlyMap<string, RegionId> = new Map([
  ['צפון', 'north'], ['גליל', 'north'], ['גולן', 'north'], ['קריות', 'haifa'], ['שרון', 'sharon'],
  ['מרכז', 'center'], ['גוש דן', 'center'], ['שפלה', 'lowland'], ['דרום', 'south'], ['נגב', 'south'], ['שומרון', 'judea'],
]);

type Vocabulary = ReadonlySet<string>;

interface Found<T> {
  found: T[];
  rest: string[];
}

/** Takes out every run of words that "read" recognises, longest runs first. */
function takePhrases<T>(words: readonly string[], maxSize: number, read: (phrase: string, isAll: boolean) => T | null): Found<T> {
  let rest = [...words];
  let found: T[] = [];
  for (let size = Math.min(maxSize, rest.length); size > 0; size -= 1) {
    for (let start = 0; start + size <= rest.length; start += 1) {
      const value = read(rest.slice(start, start + size).join(' '), size === rest.length);
      if (value === null) continue;
      found = [...found, value];
      rest = [...rest.slice(0, start), ...rest.slice(start + size)];
      start -= 1;
    }
  }
  return { found, rest };
}

function readTown(phrase: string, isAll: boolean): string | null {
  const town = withoutPrefixes(phrase).map(townNamed).find((match) => match !== null);
  // "Sderot" is also "boulevards", so next to other words it stays a plain word.
  return town && (isAll || !isCommonWord(town)) ? town.name : null;
}

function readMistypedTown(phrase: string, vocabulary: Vocabulary): Query['guesses'][number] | null {
  const isRealWord = phrase.split(' ').every((word) => isKnownWord(word, vocabulary));
  if (isRealWord || /\d/.test(phrase)) return null;
  const forms = withoutPrefixes(phrase);
  const close = TOWN_SPELLINGS.flatMap(([name, town]) =>
    forms.flatMap((typed) => {
      const limit = Math.min(allowedTypos(typed), allowedTypos(name));
      const typos = Math.abs(name.length - typed.length) > limit ? Infinity : editDistance(typed, name);
      return typos <= limit ? [{ typed, town: town.name, typos }] : [];
    }),
  ).sort((a, b) => a.typos - b.typos);
  const best = close[0];
  const isClear = best && close.every((other) => other.town === best.town || other.typos > best.typos);
  return isClear ? { typed: best.typed, town: best.town } : null;
}

/** True also for the beginning of a word, because the search runs while the reader is typing. */
const isKnownWord = (word: string, vocabulary: Vocabulary): boolean =>
  withoutPrefixes(word).some((form) => [...vocabulary].some((known) => known.startsWith(form)));

export function parseQuery(text: string, now: number, vocabulary: Vocabulary): Query {
  const dated = takeDate(text, now);
  const { days, rest } = takeDayWords(normalize(dated.rest), now);
  const isClosure = rest.search(CLOSURE) >= 0;
  const isDemonstration = rest.search(DEMONSTRATION) >= 0;
  const plain = rest.replace(CLOSURE, ' ').replace(DEMONSTRATION, ' ').split(' ').filter(Boolean);

  const towns = takePhrases(plain, LONGEST_NAME_WORDS, readTown);
  const useful = towns.rest.filter((word) => !FILLERS.has(word));
  const regions = takePhrases(useful, 2, (phrase, isAll) => {
    const region = withoutPrefixes(phrase).map((form) => REGION_WORDS.get(form)).find(Boolean);
    return region && (isAll || phrase.includes(' ') || !/מרכז/.test(phrase)) ? region : null;
  });
  const fixed = takePhrases(regions.rest, LONGEST_NAME_WORDS, (phrase) => readMistypedTown(phrase, vocabulary));
  return {
    days: dated.day ? [dated.day] : days,
    kind: isClosure === isDemonstration ? null : isClosure ? 'closure' : 'demonstration',
    regions: [...new Set(regions.found)],
    towns: [...new Set([...towns.found, ...fixed.found.map((guess) => guess.town)])],
    words: fixed.rest,
    guesses: fixed.found,
  };
}
