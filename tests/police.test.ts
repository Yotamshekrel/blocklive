import { describe, expect, test } from 'vitest';
import {
  classifyKind, cleanPlace, parseApprovedRoads, parsePoliceDate, policeRecordSchema, scanPolice, toEvent,
} from '../scanner/police.ts';
import type { Fetcher } from '../scanner/http.ts';

const CITIES = new Map([['5000', 'תל אביב - יפו'], ['6500', 'חדרה']]);
const record = (fields: Record<string, unknown> = {}) =>
  policeRecordSchema.parse({
    name: 'מחאה בכיכר הבימה', Ktovet: 'תל אביב - יפו ככר הבימה', TeurYshuv: '5000',
    TaarichMe: '30/12/2026 18:00', TaarichAd: '30/12/2026 21:00', TaarichIshurMamaz: '28/12/2026 16:49',
    MahutErua: null, StatusMivtza: 'ממתין לאישור', Details: { DescriptionHtmlString: '<h2>תנאים</h2>' },
    ...fields,
  });

describe('police records', () => {
  test('turns a record into an event with Israeli times', () => {
    const event = toEvent(record(), CITIES)!;
    expect(event).toMatchObject({
      city: 'תל אביב', place: 'ככר הבימה', kind: 'demonstration', closure: 'possible', official: true,
      start: '2026-12-30T16:00:00.000Z', end: '2026-12-30T19:00:00.000Z', note: null,
    });
  });
  test('keeps the same id when only the police status changes', () => {
    expect(toEvent(record({ StatusMivtza: 'אושר' }), CITIES)!.id).toBe(toEvent(record(), CITIES)!.id);
  });
  test('does not trust an end date years away, and says so', () => {
    const event = toEvent(record({ TaarichAd: '24/12/2028 23:59' }), CITIES)!;
    expect(event.end).toBeNull();
    expect(event.note).toContain('24/12/2028');
  });
  test('skips records without a place or a valid start', () => {
    expect(toEvent(record({ Ktovet: null }), CITIES)).toBeNull();
    expect(toEvent(record({ TaarichMe: 'מחר' }), CITIES)).toBeNull();
  });
  test('reads the streets the police approved for closure', () => {
    const html = '<div>8.&nbsp;הכבישים שאושרו לחסימה ע"י המשטרה הם: מעון &ndash; אברבנאל – שלמה – מעון&nbsp; פרט לכבישים אלו, לא יותרו</div>';
    expect(parseApprovedRoads(html)).toEqual({ roads: ['מעון', 'אברבנאל', 'שלמה'], intermittent: false });
    const event = toEvent(record({ Details: { DescriptionHtmlString: html } }), CITIES)!;
    expect(event.closure).toBe('approved');
  });
  test('marks closures that open and close', () => {
    const html = 'שאושרו לחסימה לסירוגין ע"י המשטרה הם: קרן היסוד, ווינגייט. פרט לכבישים אלו';
    expect(parseApprovedRoads(html)).toEqual({ roads: ['קרן היסוד', 'ווינגייט'], intermittent: true });
    expect(parseApprovedRoads('חל איסור על חסימת כבישים').roads).toEqual([]);
  });
  test('tells demonstrations from other events', () => {
    const kind = (name: string, MahutErua = '') => classifyKind({ name, MahutErua });
    expect(kind('תהלוכת הכנסת ספר תורה')).toBe('other');
    expect(kind('תהלוכת לפידים בית דני')).toBe('other');
    expect(kind('תהלוכה כוח לדמוקרטיה')).toBe('demonstration');
    expect(kind('ללא שם', 'משמרת מחאה')).toBe('demonstration');
    expect(kind('עצרת משפחות החטופים')).toBe('demonstration');
    expect(kind('עצרת תפילה')).toBe('other');
  });
  test('cleans addresses and phone numbers', () => {
    expect(cleanPlace('תל אביב - יפו בר כוכבא  54', 'תל אביב - יפו')).toBe('בר כוכבא 54');
    expect(cleanPlace('ירושלים רמב"ן   כיכר פריז', 'ירושלים')).toBe('רמב"ן, כיכר פריז');
    expect(cleanPlace('חדרה כיכר 052-1234567', 'חדרה')).toBe('כיכר');
  });
  test.each(['+972-50-123-4567', '972501234567', '050.123.4567', '050-12-34-567', '(050) 1234567', '03-1234567'])(
    'never publishes the phone number %s', (phone) => {
      const event = toEvent(record({ name: `מחאה ${phone}` }), CITIES)!;
      expect(event.title).toBe('מחאה');
    });
  test('keeps street numbers and road numbers', () => {
    expect(cleanPlace('חדרה כביש 65 קילומטר 12', 'חדרה')).toBe('כביש 65 קילומטר 12');
  });
  test('removes hidden direction marks and shortens long fields', () => {
    const event = toEvent(record({ name: 'מחאה\u202E בכיכר', StatusMivtza: 'א'.repeat(200) }), CITIES)!;
    expect(event.title).toBe('מחאה בכיכר');
    expect(event.policeStatus).toHaveLength(60);
  });
  test('rejects impossible dates', () => {
    expect(parsePoliceDate('31/02/2026 10:00')).toBeNull();
    expect(parsePoliceDate('')).toBeNull();
  });
});

describe('scanPolice', () => {
  const fetcherWith = (total: number): Fetcher => async (url, init) => {
    if (url.endsWith('Yshuvim')) return Response.json([{ Key: '5000', Value: 'תל אביב - יפו' }]);
    const { skip } = JSON.parse(String(init?.body));
    const rows = Array.from({ length: Math.min(10, total - skip) }, (_, i) => ({
      Data: record({ name: `מחאה ${skip + i}` }),
    }));
    return Response.json({ Results: rows, TotalResults: total });
  };
  test('reads every page', async () => {
    expect(await scanPolice(fetcherWith(23))).toHaveLength(23);
  });
  test('a changed record format is a failure, not an empty list', async () => {
    const changed: Fetcher = async (url) =>
      url.endsWith('Yshuvim')
        ? Response.json([])
        : Response.json({ Results: [{ Data: record({ TaarichMe: '2026-12-30' }) }], TotalResults: 1 });
    await expect(scanPolice(changed)).rejects.toThrow('format');
  });
  test('treats an empty list as a failure, not as "no closures"', async () => {
    await expect(scanPolice(fetcherWith(0))).rejects.toThrow('empty');
  });
});
