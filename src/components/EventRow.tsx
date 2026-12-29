import type { BlockEvent, EventSource } from '../../shared/event.ts';
import { eventStatus, isAllDay } from '../../shared/status.ts';
import { israelClock } from '../../shared/time.ts';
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

function RowTime({ event }: { event: BlockEvent }) {
  if (event.closure === 'reported' && event.reportedAt) {
    return (
      <span className="row-time">
        <span className="row-hint">דווח ב-</span>
        <span className="row-clock">{israelClock(event.reportedAt)}</span>
      </span>
    );
  }
  if (isAllDay(event)) return <span className="row-time row-words">כל היום</span>;
  if (!event.start) return <span className="row-time row-words">שעה לא פורסמה</span>;
  return (
    <span className="row-time">
      <span className="row-clock">{israelClock(event.start)}</span>
      <span className="row-hint">{event.end ? `עד ${israelClock(event.end)}` : 'סיום לא פורסם'}</span>
    </span>
  );
}

export function EventRow({ event, now }: { event: BlockEvent; now: number }) {
  const status = eventStatus(event, now);
  return (
    <li>
      <Link to={eventPath(event.id)} className="row" data-tone={status.tone}>
        <RowTime event={event} />
        <span className="row-body">
          <span className="row-place">{placeTitle(event)}</span>
          <span className="row-status">{status.label}</span>
          <span className="row-source">{sourceSummary(event)}</span>
        </span>
      </Link>
    </li>
  );
}
