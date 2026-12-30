import { describe, expect, test } from 'vitest';
import { locate, withTownPin } from '../src/places/locate.ts';
import { TOWNS } from '../src/places/towns.ts';
import { emptyText, summaryText, understoodText } from '../src/search/phrases.ts';
import { buildResults } from '../src/search/results.ts';
import { makeEvent } from './helpers.ts';

const NOW = Date.parse('2026-12-30T10:00:00Z');
const bare = (place: string, city: string | null = null) => makeEvent({ place, city, coords: null, coordsPrecision: null });
const search = (text: string, events = [bare('כיכר הבימה', 'תל אביב')], kind: 'all' | 'closure' = 'all') =>
  buildResults({ events, text, range: null, kind, showOther: false, now: NOW });

describe('known junctions', () => {
  test('a junction no town is named after is listed near one', () => {
    expect(locate(bare('צומת גולני'))).toMatchObject({ town: 'טבריה', region: 'north', isNear: true });
    expect(locate(bare('צומת נמיר'))).toMatchObject({ town: 'תל אביב', isNear: false });
    expect(locate(bare('צומת לא מוכר'))).toMatchObject({ town: null, region: null });
  });
  test('an event without a position is pinned on its town, but not on a neighbour', () => {
    expect(withTownPin(bare('צומת עכו', 'עכו'))).toMatchObject({ coordsPrecision: 'city', coords: [expect.any(Number), expect.any(Number)] });
    expect(withTownPin(bare('צומת גולני')).coords).toBeNull();
  });
  test('every town is inside the country and appears once', () => {
    expect(new Set(TOWNS.map(({ name }) => name)).size).toBe(TOWNS.length);
    expect(TOWNS.filter(({ coords: [lon, lat] }) => lon < 34.2 || lon > 35.9 || lat < 29.4 || lat > 33.4)).toEqual([]);
  });
});

test('a typo is fixed also after a glued "in" or "to"', () => {
  const events = [bare('מרכז חורב', 'חיפה'), bare('הרברט סמואל', 'חדרה')];
  for (const text of ['בחייפה', 'לחיפא', 'הפגנות בחייפה']) {
    expect(search(text, events).query.towns).toEqual(['חיפה']);
  }
  expect(search('בחייפה', events).query.guesses).toEqual([{ typed: 'חייפה', town: 'חיפה' }]);
});

describe('sentences', () => {
  test('the summary separates closures from demonstrations', () => {
    const say = (closure: number, demonstration: number, kind: 'all' | 'closure' = 'all') =>
      summaryText({ kind, counts: { all: closure + demonstration, closure, demonstration } });
    expect(say(0, 1)).toBe('לא פורסמה חסימה. יש הפגנה אחת.');
    expect(say(2, 0)).toBe('2 חסימות.');
    expect(say(1, 3)).toBe('חסימה אחת, ועוד 3 הפגנות בלי חסימה שפורסמה.');
    expect(say(2, 3, 'closure')).toBe('2 חסימות.');
  });
  test('an empty answer names the day, the kind and the place', () => {
    expect(emptyText(search('חסימות מחר בצפון'), NOW)).toBe('מחר לא מצאנו חסימות בצפון.');
    expect(emptyText(search('רעננה'), NOW)).toMatch(/לא מצאנו הפגנות או חסימות ברעננה\.$/);
  });
  test('understanding is explained only when there is something to explain', () => {
    expect(understoodText(search('הבימה').query, NOW)).toBeNull();
    expect(understoodText(search('חסימות מחר בצפון').query, NOW)).toBe('רק חסימות · צפון · מחר');
  });
});
