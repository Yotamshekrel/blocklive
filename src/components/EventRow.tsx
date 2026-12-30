import type { BlockEvent, EventSource } from '../../shared/event.ts';
import { eventStatus, isAllDay } from '../../shared/status.ts';
import { israelClock } from '../../shared/time.ts';
import { shortDay } from '../dayName.ts';
import { Link, eventPath } from '../router.tsx';

export function sourceLabel(source: EventSource): string {
  if (source.official) return 'מקור רשמי';
  return source.organizer ? 'מארגני המחאה, לא רשמי' : 'לא רשמי';
}

function eventLabel(event: BlockEvent): string {
  if (event.official) return 'מקור רשמי';
  return event.sources.every((source) => source.organizer) ? 'מארגני המחאה, לא רשמי' : 'לא רשמי';
}

export function sourceSummary(event: BlockEvent): string {
  const outlets = event.sources.map((source) => source.outlet);
  const shown = outlets.slice(0, 2).join(', ');
  const more = outlets.length > 2 ? ` ועוד ${outlets.length - 2}` : '';
  return `${eventLabel(event)}: ${shown}${more}`;
}

export function placeTitle(event: BlockEvent): string {
  const repeatsCity = event.city === null || event.place.includes(event.city);
  return repeatsCity ? event.place : `${event.place}, ${event.city}`;
}

/** Under the town's own heading its name is not repeated. "Nahariya junction" keeps it. */
export function placeWithin(event: BlockEvent, town: string): string {
  if (event.place === town) return 'מקום מדויק לא פורסם';
  const parts = event.place.split(', ').filter((part) => part !== town);
  return parts.join(', ');
}

function clockText(event: BlockEvent): { clock: string | null; hint: string } {
  if (event.closure === 'reported' && event.reportedAt) return { clock: israelClock(event.reportedAt), hint: 'שעת הדיווח' };
  if (isAllDay(event)) return { clock: null, hint: 'כל היום' };
  if (!event.start) return { clock: null, hint: 'שעה לא פורסמה' };
  return { clock: israelClock(event.start), hint: event.end ? `עד ${israelClock(event.end)}` : 'סיום לא פורסם' };
}

interface EventRowProps {
  event: BlockEvent;
  now: number;
  town: string;
  /** The place is outside the town it is listed under. */
  isNear: boolean;
}

export function EventRow({ event, now, town, isNear }: EventRowProps) {
  const status = eventStatus(event, now);
  const { clock, hint } = clockText(event);
  return (
    <li>
      <Link to={eventPath(event.id)} className="row" data-tone={status.tone}>
        <span className="row-time">
          <span className="row-day">{shortDay(event.day, now)}</span>
          {clock && <span className="row-clock">{clock}</span>}
          <span className="row-hint">{hint}</span>
        </span>
        <span className="row-body">
          <span className="row-place">{placeWithin(event, town)}</span>
          <span className="row-status">{status.label}</span>
          {isNear && <span className="row-source">מחוץ לעיר, באזור {town}</span>}
          <span className="row-source">{sourceSummary(event)}</span>
        </span>
      </Link>
    </li>
  );
}
