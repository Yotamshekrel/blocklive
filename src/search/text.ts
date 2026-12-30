/** One spelling for names people write in several ways. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/["'׳״`´]/g, '')
    .replace(/[^א-תa-z0-9]+/g, ' ')
    .replace(/קריית/g, 'קרית')
    .replace(/תקוו?ה/g, 'תקווה')
    .trim();
}

export const wordsOf = (text: string): string[] => normalize(text).split(' ').filter(Boolean);

const PREFIX = /^[בלמוהשכ]/;
const MIN_STEM = 3;

/** Hebrew glues "in", "to" and "the" to the next word, so the word is also tried without them. */
export function withoutPrefixes(word: string): string[] {
  const once = PREFIX.test(word) && word.length > MIN_STEM ? word.slice(1) : null;
  const twice = once && PREFIX.test(once) && once.length > MIN_STEM ? once.slice(1) : null;
  return [word, once, twice].filter((form) => form !== null);
}

/** Letters to add, drop, replace or swap to get from one word to the other. */
export function editDistance(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const replace = last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      const swap = isSwap ? beforeLast[j - 2]! + 1 : Infinity;
      row = [...row, Math.min(last[j]! + 1, row[j - 1]! + 1, replace, swap)];
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}

const SHORTEST_FIXABLE = 4;
const LONG_NAME = 8;

/** How many typos are forgiven. Short words have too many neighbours. */
export function allowedTypos(word: string): number {
  if (word.length < SHORTEST_FIXABLE) return 0;
  return word.length < LONG_NAME ? 1 : 2;
}
