import { normalize } from '../search/text.ts';
import { COMMON_WORDS, TOWNS, type Town } from './towns.ts';

const BY_NAME: ReadonlyMap<string, Town> = new Map(
  TOWNS.flatMap((town) => [town.name, ...town.aliases].map((name) => [normalize(name), town] as const)),
);

export const townNamed = (name: string): Town | null => BY_NAME.get(normalize(name)) ?? null;

export const isCommonWord = (town: Town): boolean => COMMON_WORDS.has(town.name);

/** Every spelling a search may contain, for typo fixing. */
export const TOWN_SPELLINGS: ReadonlyArray<readonly [string, Town]> = [...BY_NAME];

export const LONGEST_NAME_WORDS = Math.max(...[...BY_NAME.keys()].map((name) => name.split(' ').length));
