import type { BlockEvent } from '../shared/event.ts';
import { eventStatus, isInWindow } from '../shared/status.ts';
import { addDays, israelDay } from '../shared/time.ts';

export const TABS = [
  { id: 'now', label: 'עכשיו' },
  { id: 'today', label: 'היום' },
  { id: 'tomorrow', label: 'מחר' },
  { id: 'week', label: 'השבוע' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

export interface Filters {
  tab: TabId;
  city: string | null;
  showOther: boolean;
}

export function matchesTab(event: BlockEvent, tab: TabId, now: number): boolean {
  const code = eventStatus(event, now).code;
  if (code === 'ended') return false;
  const isLive = code === 'blocked-now' || code === 'intermittent-now' || code === 'maybe-open' || isInWindow(event, now);
  if (tab === 'now') return isLive;
  if (tab === 'week') return true;
  const today = israelDay(new Date(now));
  return tab === 'today' ? event.day === today || isLive : event.day === addDays(today, 1);
}

export function inScope(events: readonly BlockEvent[], filters: Omit<Filters, 'tab'>): BlockEvent[] {
  return events.filter(
    (event) =>
      (filters.showOther || event.kind === 'demonstration') &&
      // An event without a known city could be anywhere, so it is never filtered out.
      (!filters.city || !event.city || event.city === filters.city),
  );
}

export function filterEvents(events: readonly BlockEvent[], filters: Filters, now: number): BlockEvent[] {
  return inScope(events, filters).filter((event) => matchesTab(event, filters.tab, now));
}

export function groupByDay(events: readonly BlockEvent[]): Array<{ day: string; events: BlockEvent[] }> {
  const days = [...new Set(events.map((event) => event.day))].sort();
  return days.map((day) => ({ day, events: events.filter((event) => event.day === day) }));
}

export function cityOptions(events: readonly BlockEvent[], selected: string | null): string[] {
  const cities = [...events.map((event) => event.city), selected].filter((city) => city !== null);
  return [...new Set(cities)].sort((a, b) => a.localeCompare(b, 'he'));
}

export function dayName(day: string, now: number, label: (day: string) => string): string {
  const today = israelDay(new Date(now));
  if (day === today) return `היום, ${label(day)}`;
  if (day === addDays(today, 1)) return `מחר, ${label(day)}`;
  return label(day);
}
