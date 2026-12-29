import { z } from 'zod';
import { eventSchema, type BlockEvent } from './event.ts';

export const eventEditSchema = eventSchema
  .pick({ title: true, city: true, place: true, roads: true, day: true, start: true, end: true, closure: true })
  .partial();

export const overridesSchema = z.object({
  version: z.literal(1),
  hidden: z.array(z.string()),
  edits: z.record(z.string(), eventEditSchema),
});

export type EventEdit = z.infer<typeof eventEditSchema>;
export type Overrides = z.infer<typeof overridesSchema>;

export const EMPTY_OVERRIDES: Overrides = { version: 1, hidden: [], edits: {} };

export function applyEdits(events: readonly BlockEvent[], overrides: Overrides): BlockEvent[] {
  return events.map((event) => {
    const edit = overrides.edits[event.id];
    if (!edit) return event;
    const edited = { ...event, ...edit };
    // The pin was found for the old address, so it would now point at the wrong spot.
    const hasMoved = edited.place !== event.place || edited.city !== event.city;
    return hasMoved ? { ...edited, coords: null, coordsPrecision: null } : edited;
  });
}

export function visibleEvents(events: readonly BlockEvent[], overrides: Overrides): BlockEvent[] {
  const hidden = new Set(overrides.hidden);
  return applyEdits(events, overrides).filter((event) => !hidden.has(event.id));
}

export function setHidden(overrides: Overrides, id: string, hide: boolean): Overrides {
  const others = overrides.hidden.filter((hiddenId) => hiddenId !== id);
  return { ...overrides, hidden: hide ? [...others, id] : others };
}

export function setEdit(overrides: Overrides, id: string, edit: EventEdit | null): Overrides {
  const { [id]: _removed, ...others } = overrides.edits;
  return { ...overrides, edits: edit ? { ...others, [id]: edit } : others };
}
