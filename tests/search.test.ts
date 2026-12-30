import { describe, expect, test } from 'vitest';
import type { BlockEvent } from '../shared/event.ts';
import { locate } from '../src/places/locate.ts';
import { nearestTowns } from '../src/places/nearest.ts';
import { editDistance } from '../src/search/text.ts';
import { buildResults, type ResultsInput } from '../src/search/results.ts';
import { NOW, makeEvent } from './helpers.ts';

const at = (id: string, more: Partial<BlockEvent>) => makeEvent({ id, title: 'הפגנה', ...more });
const tomorrow = { day: '2026-12-31', start: '2026-12-31T17:30:00.000Z', end: null };
const saturday = { day: '2027-01-02', start: '2027-01-02T17:30:00.000Z', end: null };
const EVENTS = [
  at('kaplan', { place: 'רחוב קפלן', city: 'תל אביב', closure: 'approved', roads: ['דרך בגין'] }),
  at('habima', { place: 'כיכר הבימה', city: 'תל אביב', ...saturday }),
  at('horev', { place: 'מרכז חורב', city: 'חיפה', ...tomorrow }),
  at('road4', { place: 'כביש 4, מחלף גן יבנה', city: null, closure: 'expected', ...tomorrow }),
  at('road40', { place: 'כביש 40', city: 'באר שבע', ...tomorrow }),
  at('goma', { place: 'צומת גומא', city: null, coords: [35.5706, 33.1702], ...tomorrow }),
  at('katzrin', { place: 'צומת הכניסה לקצרין', city: null, ...tomorrow }),
  at('lost', { place: 'צומת האלמונים', city: null, ...tomorrow }),
  at('boulevard', { place: 'שדרות רוטשילד', city: 'ראשון לציון', ...tomorrow }),
  at('parade', { kind: 'other', place: 'רחוב השקד', city: 'תל אביב' }),
];
const input = (text: string, more: Partial<ResultsInput> = {}): ResultsInput => ({
  events: EVENTS, text, range: 'week', kind: 'all', showOther: false, now: NOW, ...more,
});
const search = (text: string, more: Partial<ResultsInput> = {}) => buildResults(input(text, more));
const ids = (text: string, more: Partial<ResultsInput> = {}) =>
  search(text, more).regions.flatMap((region) => region.towns.flatMap((town) => town.events.map((event) => event.id))).sort();

describe('where an event is', () => {
  const where = (id: string) => locate(EVENTS.find((event) => event.id === id)!);
  test('uses the city, then the name in the place, then the closest town', () => {
    expect(where('kaplan')).toMatchObject({ town: 'תל אביב', region: 'center', isNear: false });
    expect(where('katzrin')).toMatchObject({ town: 'קצרין', region: 'north', isNear: false });
    expect(where('road4')).toMatchObject({ town: 'גן יבנה' });
    expect(where('goma')).toMatchObject({ town: 'קרית שמונה', region: 'north', isNear: true });
  });
  test('never guesses when nothing tells', () => expect(where('lost')).toMatchObject({ town: null, region: null }));
  test('a boulevard is not the city of Sderot', () => {
    expect(locate(makeEvent({ city: null, place: 'שדרות רוטשילד' })).town).toBeNull();
    expect(locate(makeEvent({ city: 'שדרות', place: 'כיכר העיר' })).town).toBe('שדרות');
  });
  test('a small place keeps its own name and gets a region from its pin', () => {
    expect(locate(makeEvent({ city: 'חנתון', coords: [35.245, 32.784] }))).toMatchObject({ town: 'חנתון', region: 'north' });
    expect(locate(makeEvent({ city: 'קריית שמונה' })).town).toBe('קרית שמונה');
  });
});

describe('smart search', () => {
  test.each([
    ['תל אביב', ['habima', 'kaplan']],
    ['בתל אביב', ['habima', 'kaplan']],
    ['ת"א', ['habima', 'kaplan']],
    ['תל אביב שבת', ['habima']],
    ['האם יש חסימות היום בתל אביב?', ['kaplan']],
    ['חסימות', ['kaplan', 'road4']],
    ['הפגנות בחיפה', ['horev']],
    ['קפלן', ['kaplan']],
    ['בגין', ['kaplan']],
    ['כביש 4', ['road4']],
    ['4', ['road4']],
    ['מחר בצפון', ['goma', 'katzrin']],
    ['2.1', ['habima']],
    ['מרכז חורב', ['horev']],
    ['ראשון', ['boulevard']],
    ['שדרות רוטשילד', ['boulevard']],
    ['קריית שמונה', ['goma']],
    ['תל אביב חיפה', ['habima', 'horev', 'kaplan']],
    ['הבי', ['habima']],
  ])('%s', (text, expected) => expect(ids(text)).toEqual(expected));
  test('an empty search shows everything about demonstrations', () => expect(ids('  ')).toHaveLength(9));

  test.each([['חייפה', 'חיפה'], ['תל אבב', 'תל אביב'], ['באר שבא', 'באר שבע']])('a typo is understood and told: %s', (typed, town) => {
    const { query } = search(typed);
    expect(query.towns).toEqual([town]);
    expect(query.guesses).toEqual([{ typed, town }]);
  });
  test('a correct street name is not "corrected" to a town', () => expect(search('קפלן').query.guesses).toEqual([]));
  test('day words follow the calendar', () => {
    const days = (text: string) => search(text).query.days;
    expect(days('מחרתיים')).toEqual(['2027-01-01']);
    expect(days('יום רביעי')).toEqual(['2026-12-30']);
    expect(days('ביום ראשון')).toEqual(['2027-01-03']);
    expect(days('סוף השבוע')).toEqual(['2027-01-01', '2027-01-02']);
    expect(days('ראשון לציון')).toBeNull();
    expect(days('31/12')).toEqual(['2026-12-31']);
    expect(days('כביש 99.99')).toBeNull();
  });
  test('typing symbols does not break it', () => expect(() => search('(*[\\ .+')).not.toThrow());
});

describe('results', () => {
  test('counts closures apart from demonstrations', () => {
    expect(search('').counts).toEqual({ all: 9, closure: 2, demonstration: 7 });
    expect(search('').ranges).toEqual({ today: 1, week: 9 });
    expect(ids('', { kind: 'closure' })).toEqual(['kaplan', 'road4']);
    expect(ids('', { range: 'today' })).toEqual(['kaplan']);
  });
  test('without a choice, an empty today opens on the week', () => {
    expect(search('', { range: null }).range).toBe('today');
    expect(search('חיפה', { range: null }).range).toBe('week');
    expect(search('אילת', { range: null }).range).toBe('week');
  });
  test('towns with a closure come first, and unknown places last', () => {
    const events = [at('a', { city: 'בני ברק' }), at('b', { city: 'תל אביב', closure: 'approved' }), at('c', { city: null, place: 'צומת האלמונים' })];
    const { regions } = search('', { events });
    expect(regions.map((region) => region.label)).toEqual(['תל אביב והמרכז', 'מיקום לא מזוהה']);
    expect(regions[0]!.towns.map((town) => [town.name, town.closures])).toEqual([['תל אביב', 1], ['בני ברק', 0]]);
  });
  test('other events are counted but shown only on request', () => {
    expect(search('תל אביב').hiddenOther).toBe(1);
    expect(ids('תל אביב', { showOther: true })).toContain('parade');
  });
  test('ended events disappear', () => expect(ids('קפלן', { now: NOW + 9 * 3_600_000 })).toEqual([]));
  test('a town without events points to the closest ones', () => {
    const { nearby } = search('רעננה');
    expect(nearby.map((town) => town.name)).toEqual(['תל אביב', 'ראשון לציון']);
    expect(nearby[0]!.km).toBeGreaterThan(8);
    expect(search('תל אביב').nearby).toEqual([]);
  });
});

test('distances and edits', () => {
  expect(nearestTowns([34.782, 32.085], 1)[0]).toMatchObject({ name: 'תל אביב', km: 0 });
  expect([editDistance('חיפה', 'חיפה'), editDistance('חייפה', 'חיפה'), editDistance('חפיה', 'חיפה')]).toEqual([0, 1, 1]);
});
