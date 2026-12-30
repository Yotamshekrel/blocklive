import { afterEach, describe, expect, test, vi } from 'vitest';
import { fromForm, toForm } from '../src/admin/form.ts';
import { decodeBase64, encodeBase64 } from '../src/admin/github.ts';
import { staleSince } from '../src/data.ts';
import { fullDay, shortDay } from '../src/dayName.ts';
import { eventIdFrom, eventPath } from '../src/router.tsx';
import { searchFromHash, searchToHash } from '../src/search/address.ts';
import type { DataFile } from '../shared/event.ts';
import { applyEdits } from '../shared/overrides.ts';
import { NOW, makeEvent } from './helpers.ts';

afterEach(() => vi.unstubAllGlobals());

test('days are named by how close they are', () => {
  expect(shortDay('2026-12-30', NOW)).toBe('היום');
  expect(shortDay('2026-12-31', NOW)).toBe('מחר');
  expect(fullDay('2026-12-31', NOW)).toMatch(/^מחר, .*31/);
  expect(fullDay('2027-01-03', NOW)).toBe(shortDay('2027-01-03', NOW));
});

test('a search survives a round trip through the address', () => {
  expect(searchFromHash(searchToHash(' תל אביב 100% '))).toBe('תל אביב 100%');
  expect(searchToHash('  ')).toBe('');
  expect([searchFromHash('#main'), searchFromHash('#q=%E0%A4%A'), searchFromHash('')]).toEqual(['', '', '']);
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
