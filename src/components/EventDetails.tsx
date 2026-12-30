import type { BlockEvent, EventSource } from '../../shared/event.ts';
import { eventStatus, timeRangeLabel } from '../../shared/status.ts';
import { israelClock, israelDay, israelDayLabel } from '../../shared/time.ts';
import { fullDay } from '../dayName.ts';
import { Link } from '../router.tsx';
import { useTitle } from '../useTitle.ts';
import { placeTitle, sourceLabel } from './EventRow.tsx';

const CLOSURE_TEXT: Record<BlockEvent['closure'], string> = {
  approved: 'המשטרה פרסמה את הרחובות שאושרו לחסימה.',
  reported: 'אתר חדשות דיווח שהכביש חסום. אין לנו מועד פתיחה.',
  expected: 'פורסם מראש שכביש ייחסם. זה לא אישור של המשטרה לרחובות מסוימים.',
  possible: 'פורסמה הפגנה, ואף מקור לא כתב שכביש ייחסם. התנועה באזור עלולה להיות איטית.',
  forbidden: 'בתנאי ההפגנה המשטרה אסרה לחסום כבישים. זה לא מבטיח שהכביש יישאר פתוח.',
};

function sourceTime({ publishedAt }: EventSource): string {
  if (!publishedAt) return 'מועד הפרסום לא צוין';
  return `פורסם ב${israelDayLabel(israelDay(new Date(publishedAt)))}, ${israelClock(publishedAt)}`;
}

export function EventDetails({ event, now }: { event: BlockEvent | null; now: number }) {
  useTitle(event ? placeTitle(event) : 'האירוע לא נמצא');
  if (!event) {
    return (
      <div className="message">
        <h1>האירוע לא נמצא</h1>
        <p>ייתכן שהסתיים או שהוסר מהרשימה.</p>
        <Link to="/">לרשימת החסימות</Link>
      </div>
    );
  }
  const status = eventStatus(event, now);
  return (
    <article className="details">
      <Link to="/" className="back">→ חזרה לרשימה</Link>
      <div className="details-head" data-tone={status.tone}>
        <p className="details-status">{status.label}</p>
        <h1>{placeTitle(event)}</h1>
        <p className="details-day">{fullDay(event.day, now)}</p>
        <p className="details-time">{timeRangeLabel(event)}</p>
      </div>
      <p>{CLOSURE_TEXT[event.closure]}</p>
      <RoadList event={event} />
      <Facts event={event} />
      <h2>מקורות</h2>
      <ul className="sources">
        {event.sources.map((source) => (
          <li key={source.url + source.outlet}>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.outlet}
              <span className="visually-hidden"> (נפתח בחלון חדש)</span>
            </a>
            <span>{sourceLabel(source)}. {sourceTime(source)}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

function RoadList({ event }: { event: BlockEvent }) {
  if (event.roads.length === 0) return null;
  return (
    <>
      <h2>רחובות שאושרו לחסימה</h2>
      {event.intermittent && <p>החסימה לסירוגין: הכביש נסגר ונפתח לפי הצורך.</p>}
      <ul className="roads">
        {event.roads.map((road) => <li key={road}>{road}</li>)}
      </ul>
    </>
  );
}

function Facts({ event }: { event: BlockEvent }) {
  const pinNote =
    event.coordsPrecision === 'city'
      ? 'הסימון במפה הוא מרכז העיר, לא המקום המדויק.'
      : event.coords
        ? null
        : 'לא מצאנו מיקום מדויק, ולכן האירוע לא מסומן במפה.';
  return (
    <>
      <dl className="facts">
        <div><dt>האירוע</dt><dd>{event.title}</dd></div>
        {event.policeStatus && <div><dt>סטטוס ברישום המשטרה</dt><dd>{event.policeStatus}</dd></div>}
      </dl>
      {event.note && <p className="quiet">{event.note}</p>}
      {pinNote && <p className="quiet">{pinNote}</p>}
    </>
  );
}
