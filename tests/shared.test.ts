import { describe, expect, test } from 'vitest';
import { dataFileSchema, eventSchema } from '../shared/event.ts';
import { EMPTY_OVERRIDES, setEdit, setHidden, visibleEvents } from '../shared/overrides.ts';
import { eventStatus, startLabel, timeRangeLabel } from '../shared/status.ts';
import { addDays, dayAndClockToIso, israelClock, israelDay, israelTimeToIso } from '../shared/time.ts';
import { NOW, makeEvent } from './helpers.ts';

const HOUR = 3_600_000;

describe('Israel time', () => {
  test('uses +02:00 in winter and +03:00 in summer', () => {
    expect(israelTimeToIso(2026, 12, 30, 18, 0)).toBe('2026-12-30T16:00:00.000Z');
    expect(israelTimeToIso(2026, 7, 18, 19, 0)).toBe('2026-07-18T16:00:00.000Z');
  });
  test('rejects impossible dates', () => {
    expect(israelTimeToIso(2026, 2, 30, 10, 0)).toBeNull();
    expect(israelTimeToIso(2026, 1, 1, 25, 0)).toBeNull();
    expect(dayAndClockToIso('2026-01-01', 'abc')).toBeNull();
  });
  test('reads the Israeli day and clock near midnight', () => {
    const lateUtc = new Date('2026-12-30T22:30:00Z');
    expect(israelDay(lateUtc)).toBe('2026-12-31');
    expect(israelClock(lateUtc.toISOString())).toBe('00:30');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('eventStatus', () => {
  test('pending police request stays pending even while it is running', () => {
    expect(eventStatus(makeEvent(), NOW).code).toBe('pending');
    expect(eventStatus(makeEvent(), NOW + 3 * HOUR).code).toBe('pending');
  });
  test('approved streets become blocked-now only inside the published window', () => {
    const event = makeEvent({ closure: 'approved', roads: ['קפלן'] });
    expect(eventStatus(event, NOW).code).toBe('approved');
    expect(eventStatus(event, NOW + 3 * HOUR).code).toBe('blocked-now');
    expect(eventStatus(event, NOW + 6 * HOUR).code).toBe('ended');
  });
  test('approved closure without an end is not claimed as blocked for hours', () => {
    const event = makeEvent({ closure: 'approved', end: null });
    expect(eventStatus(event, NOW + 3 * HOUR).code).toBe('blocked-now');
    expect(eventStatus(event, NOW + 5 * HOUR).code).toBe('maybe-open');
  });
  test('news report goes stale after two hours and ends after six', () => {
    const event = makeEvent({
      closure: 'reported', official: false, start: null, end: null,
      reportedAt: new Date(NOW).toISOString(),
    });
    expect(eventStatus(event, NOW + HOUR).code).toBe('blocked-now');
    expect(eventStatus(event, NOW + 3 * HOUR).code).toBe('maybe-open');
    expect(eventStatus(event, NOW + 7 * HOUR).code).toBe('ended');
  });
  test('an intermittent closure is not shown as constantly blocked', () => {
    const event = makeEvent({ closure: 'approved', roads: ['קפלן'], intermittent: true });
    expect(eventStatus(event, NOW + 3 * HOUR).code).toBe('intermittent-now');
  });
  test('an end time set by hand closes a news report', () => {
    const event = makeEvent({
      closure: 'reported', official: false, start: null,
      reportedAt: new Date(NOW).toISOString(), end: new Date(NOW + HOUR / 2).toISOString(),
    });
    expect(eventStatus(event, NOW + HOUR).code).toBe('ended');
  });
  test('separates approved demonstrations and unofficial ones', () => {
    expect(eventStatus(makeEvent({ policeStatus: 'אושר' }), NOW).code).toBe('police-approved');
    expect(eventStatus(makeEvent({ official: false, policeStatus: null }), NOW).code).toBe('unofficial');
  });
});

describe('labels', () => {
  test('never invents a missing time', () => {
    expect(timeRangeLabel(makeEvent({ end: null }))).toBe('מ-18:00, שעת סיום לא פורסמה');
    expect(timeRangeLabel(makeEvent({ start: null, end: null }))).toBe('שעות לא פורסמו');
    expect(startLabel(makeEvent({ start: null }))).toBe('שעה לא פורסמה');
  });
  test('shows a whole-day record as all day', () => {
    const event = makeEvent({ start: '2026-12-29T22:00:00.000Z', end: '2026-12-30T21:59:00.000Z' });
    expect(timeRangeLabel(event)).toBe('כל היום');
    expect(startLabel(event)).toBe('כל היום');
  });
  test('shows a normal range and a report time', () => {
    expect(timeRangeLabel(makeEvent())).toBe('18:00 עד 21:00');
    expect(startLabel(makeEvent())).toBe('18:00');
    const reported = makeEvent({ closure: 'reported', reportedAt: '2026-12-30T14:00:00.000Z' });
    expect(timeRangeLabel(reported)).toBe('דווח ב-16:00');
  });
});

describe('schemas', () => {
  test('rejects links that are not http', () => {
    const bad = makeEvent({
      sources: [{ outlet: 'x', url: 'javascript:alert(1)', publishedAt: null, official: false }],
    });
    expect(eventSchema.safeParse(bad).success).toBe(false);
    expect(eventSchema.safeParse(makeEvent()).success).toBe(true);
  });
  test('rejects a broken data file', () => {
    expect(dataFileSchema.safeParse({ version: 1, events: [] }).success).toBe(false);
  });
});

describe('overrides', () => {
  test('hides, edits and restores without mutating the input', () => {
    const events = [makeEvent(), makeEvent({ id: 'police-2' })];
    const edited = setEdit(setHidden(EMPTY_OVERRIDES, 'police-2', true), 'police-1', { place: 'צומת חדש' });
    expect(visibleEvents(events, edited).map((e) => e.place)).toEqual(['צומת חדש']);
    const restored = setEdit(setHidden(edited, 'police-2', false), 'police-1', null);
    expect(visibleEvents(events, restored)).toEqual(events);
    expect(EMPTY_OVERRIDES).toEqual({ version: 1, hidden: [], edits: {} });
  });
});
