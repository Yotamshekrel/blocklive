import { afterEach, describe, expect, test, vi } from 'vitest';
import { fromForm, toForm } from '../src/admin/form.ts';
import { decodeBase64, encodeBase64 } from '../src/admin/github.ts';
import { staleSince } from '../src/data.ts';
import { cityOptions, dayName, filterEvents, groupByDay } from '../src/filters.ts';
import { eventIdFrom, eventPath } from '../src/router.tsx';
import type { DataFile } from '../shared/event.ts';
import { applyEdits } from '../shared/overrides.ts';
import { NOW, makeEvent } from './helpers.ts';

afterEach(() => vi.unstubAllGlobals());

describe('list filters', () => {
  const today = makeEvent({ id: 'today' });
  const tomorrow = makeEvent({
    id: 'tomorrow', day: '2026-12-31', start: '2026-12-31T16:00:00.000Z', end: '2026-12-31T19:00:00.000Z', city: 'חדרה',
  });
  const parade = makeEvent({ id: 'parade', kind: 'other' });
  const reported = makeEvent({
    id: 'reported', closure: 'reported', city: null, start: null, end: null, reportedAt: new Date(NOW).toISOString(),
  });
  const all = [today, tomorrow, parade, reported];
  const ids = (tab: 'now' | 'today' | 'tomorrow' | 'week', city: string | null = null, showOther = false) =>
    filterEvents(all, { tab, city, showOther }, NOW).map((event) => event.id);

  test('each tab shows its own time range', () => {
    expect(ids('now')).toEqual(['reported']);
    expect(ids('today')).toEqual(['today', 'reported']);
    expect(ids('tomorrow')).toEqual(['tomorrow']);
    expect(ids('week')).toEqual(['today', 'tomorrow', 'reported']);
  });
  test('other events appear only on request', () => {
    expect(ids('today', null, true)).toContain('parade');
  });
  test('a city filter keeps reports whose city is unknown', () => {
    expect(ids('week', 'חדרה')).toEqual(['tomorrow', 'reported']);
  });
  test('ended events disappear', () => {
    expect(filterEvents([today], { tab: 'today', city: null, showOther: false }, NOW + 6 * 3_600_000)).toEqual([]);
  });
  test('groups by day and keeps the chosen city in the options', () => {
    expect(groupByDay(all).map((group) => group.day)).toEqual(['2026-12-30', '2026-12-31']);
    expect(cityOptions(all, 'אילת')).toEqual(['אילת', 'חדרה', 'תל אביב']);
    expect(dayName('2026-12-31', NOW, (day) => day)).toBe('מחר, 2026-12-31');
    expect(dayName('2027-01-03', NOW, (day) => day)).toBe('2027-01-03');
  });
});

describe('staleSince', () => {
  const file = (updatedAt: string, lastOkAt: string | null): DataFile => ({
    version: 1, updatedAt, events: [],
    health: [{ id: 'police', name: 'משטרה', ok: lastOkAt === updatedAt, checkedAt: updatedAt, lastOkAt, items: 1 }],
  });
  const fresh = new Date(NOW - 60_000).toISOString();
  const old = new Date(NOW - 3 * 3_600_000).toISOString();
  test('is quiet while everything is fresh', () => expect(staleSince(file(fresh, fresh), NOW)).toBeNull());
  test('warns when the scan itself stopped', () => expect(staleSince(file(old, old), NOW)).toBe(old));
  test('warns when only the police list is stuck', () => expect(staleSince(file(fresh, old), NOW)).toBe(old));
  test('warns when the police list was never read', () => expect(staleSince(file(fresh, null), NOW)).not.toBeNull());
});

test('event links survive a round trip and bad links are ignored', () => {
  expect(eventIdFrom(eventPath('news/1 א'))).toBe('news/1 א');
  expect(eventIdFrom('/event/%E0%A4%A')).toBeNull();
  expect(eventIdFrom('/about')).toBeNull();
});

describe('admin form', () => {
  const event = makeEvent();
  test('saves only what changed', () => {
    expect(fromForm(toForm(event), event)).toEqual({ ok: true, edit: null });
    const result = fromForm({ ...toForm(event), end: '', roads: 'קפלן\n\n דרך בגין ' }, event);
    expect(result).toEqual({ ok: true, edit: { end: null, roads: ['קפלן', 'דרך בגין'] } });
  });
  test('rejects an end before the start and empty names', () => {
    expect(fromForm({ ...toForm(event), end: '17:00' }, event).ok).toBe(false);
    expect(fromForm({ ...toForm(event), place: ' ' }, event).ok).toBe(false);
  });
  test('accepts an event that ends after midnight', () => {
    const result = fromForm({ ...toForm(event), endDay: '2026-12-31', end: '01:00' }, event);
    expect(result).toEqual({ ok: true, edit: { end: '2026-12-30T23:00:00.000Z' } });
  });
  test('moving an event drops its old pin', () => {
    const pinned = makeEvent({ coords: [34.78, 32.07], coordsPrecision: 'place' });
    const edits = (edit: object) => applyEdits([pinned], { version: 1, hidden: [], edits: { [pinned.id]: edit } })[0]!;
    expect(edits({ place: 'צומת אחר' }).coords).toBeNull();
    expect(edits({ title: 'שם אחר' }).coords).toEqual([34.78, 32.07]);
  });
  test('Hebrew survives base64', () => expect(decodeBase64(encodeBase64('חסימה "4"'))).toBe('חסימה "4"'));
});
