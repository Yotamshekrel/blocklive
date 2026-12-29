import type { BlockEvent } from '../shared/event.ts';

export const NOW = Date.parse('2026-12-30T14:00:00Z'); // 16:00 in Israel

export function makeEvent(overrides: Partial<BlockEvent> = {}): BlockEvent {
  return {
    id: 'police-1',
    kind: 'demonstration',
    title: 'מחאה בצומת',
    city: 'תל אביב',
    place: 'רחוב קפלן',
    roads: [],
    intermittent: false,
    day: '2026-12-30',
    start: '2026-12-30T16:00:00.000Z',
    end: '2026-12-30T19:00:00.000Z',
    note: null,
    policeStatus: 'ממתין לאישור',
    closure: 'possible',
    official: true,
    reportedAt: null,
    coords: null,
    coordsPrecision: null,
    sources: [
      { outlet: 'משטרת ישראל', url: 'https://www.gov.il/', publishedAt: null, official: true },
    ],
    ...overrides,
  };
}
