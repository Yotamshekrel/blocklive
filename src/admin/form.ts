import type { BlockEvent } from '../../shared/event.ts';
import type { EventEdit } from '../../shared/overrides.ts';
import { dayAndClockToIso, israelClock, israelDay } from '../../shared/time.ts';

export interface EditForm {
  title: string;
  city: string;
  place: string;
  roads: string;
  day: string;
  start: string;
  endDay: string;
  end: string;
  closure: BlockEvent['closure'];
}

export function toForm(event: BlockEvent): EditForm {
  return {
    title: event.title,
    city: event.city ?? '',
    place: event.place,
    roads: event.roads.join('\n'),
    day: event.day,
    start: event.start ? israelClock(event.start) : '',
    endDay: event.end ? israelDay(new Date(event.end)) : event.day,
    end: event.end ? israelClock(event.end) : '',
    closure: event.closure,
  };
}

export type FormResult = { ok: true; edit: EventEdit | null } | { ok: false; message: string };

/** Keeps only what differs from the scanned event, so later scans still update the rest. */
export function fromForm(form: EditForm, original: BlockEvent): FormResult {
  const place = form.place.trim();
  const title = form.title.trim();
  if (!place || !title) return { ok: false, message: 'צריך למלא שם אירוע ומקום.' };
  const before = toForm(original);
  // An untouched time keeps its exact original value.
  const isSameStart = form.day === before.day && form.start === before.start;
  const isSameEnd = form.endDay === before.endDay && form.end === before.end;
  const start = isSameStart ? original.start : form.start ? dayAndClockToIso(form.day, form.start) : null;
  const end = isSameEnd ? original.end : form.end ? dayAndClockToIso(form.endDay, form.end) : null;
  if ((form.start && !start) || (form.end && !end)) return { ok: false, message: 'התאריך או השעה לא תקינים.' };
  if (start && end && end <= start) return { ok: false, message: 'שעת הסיום צריכה להיות אחרי ההתחלה.' };

  const next: Required<EventEdit> = {
    title,
    city: form.city.trim() || null,
    place,
    roads: form.roads.split('\n').map((road) => road.trim()).filter(Boolean),
    day: form.day,
    start,
    end,
    closure: form.closure,
  };
  const changed = Object.entries(next).filter(
    ([key, value]) => JSON.stringify(value) !== JSON.stringify(original[key as keyof BlockEvent]),
  );
  return { ok: true, edit: changed.length ? (Object.fromEntries(changed) as EventEdit) : null };
}
