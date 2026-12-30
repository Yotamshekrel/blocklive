import { describe, expect, test } from 'vitest';
import { policeClosure, statesClosure } from '../scanner/closure.ts';
import { buildNewsEvents, mergeEvents, type SourcedReport } from '../scanner/merge.ts';
import { organizerReports } from '../scanner/organizers/read.ts';
import { eventStatus, isRoadClosure } from '../shared/status.ts';
import { NOW, makeEvent } from './helpers.ts';

describe('does the text say that a road will be closed', () => {
  test.each([
    ['הפגנה מחר בקפלן: חסימות כבישים מ-18:00', ''],
    ['מחר: מפגינים יחסמו את כביש 4', ''],
    ['נחסום את איילון מחר ב-20:00', ''],
    ['הפגנה מחר בקפלן', 'הרחובות בגין וקפלן ייחסמו לתנועה'],
    ['הפגנה מחר בקפלן', 'צפויות באזור חסימות'],
  ])('yes: %s %s', (title, summary) => expect(statesClosure({ title, summary })).toBe(true));
  test.each([
    ['הפגנה מחר ב-20:00 בכיכר הבימה', ''],
    ['נפגשים בצמתים, יום חמישי 19:30', ''],
    ['הפגנה מחר בקפלן, ללא חסימות כבישים', ''],
    ['הפגנה מחר בקפלן: הכבישים לא ייחסמו', ''],
    ['הפגנה מחר בקפלן', 'בשבוע שעבר נחסמו כבישים'],
  ])('no: %s %s', (title, summary) => expect(statesClosure({ title, summary })).toBe(false));
});

describe('police conditions', () => {
  test('a published street list always wins', () => {
    expect(policeClosure('חל איסור על חסימת צירי תנועה', ['קפלן'])).toBe('approved');
  });
  test.each([
    'חל איסור על חסימת צירי תנועה וכן על ירידה לכביש.',
    'האירוע יתקיים על המדרכה בלבד, חל איסור מוחלט על ירידה לכביש / חסימת כבישים למעט כבישים שאושרו ע"י המשטרה',
    'גבולות גזרת המחאה - לא תותר כל ירידה לכביש או זליגה',
    'תנאים ללא חסימת צירים ללא קריאות גזעניות',
    'אין לרדת לכביש או לחסום את הכביש 4.',
    'לא מאושר לחסום כבישים במהלך האירוע',
    'לא תתאפשר חסימת צירים',
  ])('forbidden: %s', (text) => expect(policeClosure(text, [])).toBe('forbidden'));
  test('a demonstration held on the road itself is an expected closure', () => {
    expect(policeClosure('חל איסור על חסימת צירי תנועה. המחאה תתקיים על הכביש, צומת קפלן', [])).toBe('expected');
  });
  test.each([
    '',
    'צפי משתתפים כ-300',
    'במהלך נשיאת נאומים, אסורה ירידת המפגינים לכביש וחסימת ציר תנועת כלי רכב.',
    'חל איסור על חסימת צירי תנועה. תחילת תהלוכה בשעה 18:00 על כביש אל קודס',
  ])('unknown: %s', (text) => expect(policeClosure(text, [])).toBe('possible'));
});

describe('from report to event', () => {
  const report = (title: string, more: Partial<SourcedReport> = {}): SourcedReport => ({
    mode: 'planned', place: 'רחוב קפלן', city: 'תל אביב', day: '2026-12-30', startClock: '18:00', endClock: null,
    item: { title, summary: '', url: 'https://x.test/1', outlet: 'ynet', publishedAt: '2026-12-30T08:00:00.000Z' }, ...more,
  });
  const news = (title: string, more: Partial<SourcedReport> = {}) => buildNewsEvents([report(title, more)])[0]!;

  test('only a stated closure is one', () => {
    expect(news('הפגנה היום בקפלן').closure).toBe('possible');
    expect(news('הפגנה היום בקפלן: חסימות כבישים').closure).toBe('expected');
    expect(news('הפגנה היום בקפלן: חסימות כבישים', { closesRoads: false }).closure).toBe('possible');
  });
  test('news about closures upgrades the police record', () => {
    const police = makeEvent({ closure: 'forbidden' });
    expect(mergeEvents([police], [news('הפגנה היום בקפלן: חסימות כבישים')])).toMatchObject([{ id: police.id, closure: 'expected' }]);
    expect(mergeEvents([police], [news('הפגנה היום בקפלן')])).toMatchObject([{ closure: 'forbidden' }]);
  });
  test('the same junction from the police and the organisers is one event', () => {
    const pair = (policePlace: string, place: string, city: string) =>
      mergeEvents([makeEvent({ place: policePlace, city, title: 'מחאה' })], [news('הפגנה היום', { place, city })]);
    expect(pair('צומת נהריה קניון סטאר', 'צומת נהריה', 'נהריה')).toHaveLength(1);
    expect(pair('הרברט סמואל, צומת המשטרה', 'כיכר המשטרה חדרה', 'חדרה')).toHaveLength(1);
    expect(pair('צומת נהריה קניון סטאר', 'צומת כברי, נהריה', 'נהריה')).toHaveLength(2);
    expect(pair('רחוב הגעתון', 'נהריה', 'נהריה')).toHaveLength(2);
  });
  test('organisers count as a closure only when they announce one', () => {
    const read = (line: string) =>
      buildNewsEvents(organizerReports([{ lines: ['הפגנה!', line], url: 'https://t.me/x/1', publishedAt: '2026-12-29T18:00:00.000Z' }], 'x'));
    expect(read('מחר 20:00 בכיכר הבימה')[0]!.closure).toBe('possible');
    expect(read('מחר 20:00 חוסמים את איילון')[0]!.closure).toBe('expected');
  });
});

describe('status', () => {
  const code = (closure: 'expected' | 'forbidden' | 'possible', more = {}) => eventStatus(makeEvent({ closure, ...more }), NOW);
  test('a demonstration is never coloured as a closure', () => {
    expect(code('possible')).toMatchObject({ code: 'pending', tone: 'protest' });
    expect(code('forbidden')).toMatchObject({ code: 'forbidden', tone: 'protest' });
    expect(code('possible', { official: false, policeStatus: null })).toMatchObject({ code: 'unofficial', tone: 'protest' });
    expect(code('expected')).toMatchObject({ code: 'expected', tone: 'expected' });
  });
  test('tells closures from demonstrations', () => {
    const closures = (['approved', 'reported', 'expected', 'possible', 'forbidden'] as const).filter((closure) =>
      isRoadClosure(makeEvent({ closure })));
    expect(closures).toEqual(['approved', 'reported', 'expected']);
  });
});
