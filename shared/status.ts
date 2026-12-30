import type { BlockEvent } from './event.ts';
import { HOUR_MS, addDays, dayAndClockToIso, israelClock } from './time.ts';

export const REPORT_FRESH_MS = 2 * HOUR_MS;
export const REPORT_EXPIRES_MS = 6 * HOUR_MS;

export type StatusCode =
  | 'blocked-now'
  | 'intermittent-now'
  | 'maybe-open'
  | 'approved'
  | 'expected'
  | 'forbidden'
  | 'police-approved'
  | 'pending'
  | 'unofficial'
  | 'ended';

export type Tone = 'closed' | 'expected' | 'protest' | 'ended';

export interface EventStatus {
  code: StatusCode;
  label: string;
  tone: Tone;
}

const STATUS: Record<StatusCode, EventStatus> = {
  'blocked-now': { code: 'blocked-now', label: 'חסום עכשיו', tone: 'closed' },
  'intermittent-now': { code: 'intermittent-now', label: 'נחסם ונפתח לסירוגין עכשיו', tone: 'closed' },
  'maybe-open': { code: 'maybe-open', label: 'ייתכן שנפתח', tone: 'expected' },
  approved: { code: 'approved', label: 'חסימה מאושרת', tone: 'closed' },
  'police-approved': { code: 'police-approved', label: 'הפגנה מאושרת', tone: 'protest' },
  pending: { code: 'pending', label: 'הפגנה, ממתין לאישור', tone: 'protest' },
  unofficial: { code: 'unofficial', label: 'הפגנה, לא רשמי', tone: 'protest' },
  expected: { code: 'expected', label: 'חסימה צפויה', tone: 'expected' },
  forbidden: { code: 'forbidden', label: 'הפגנה, אסור לחסום כבישים', tone: 'protest' },
  ended: { code: 'ended', label: 'הסתיים', tone: 'ended' },
};

const PENDING_POLICE_STATUS = 'ממתין לאישור';

/** Moment after which the event is over. Without a published end, that is the end of its day. */
export function lastMoment(event: BlockEvent): number {
  if (event.end) return Date.parse(event.end);
  if (event.closure === 'reported' && event.reportedAt) {
    return Date.parse(event.reportedAt) + REPORT_EXPIRES_MS;
  }
  const endOfDay = dayAndClockToIso(addDays(event.day, 1), '00:00');
  return endOfDay ? Date.parse(endOfDay) : Number.POSITIVE_INFINITY;
}

/** Everything else is only a demonstration: no source said that a road closes. */
export const isRoadClosure = ({ closure }: Pick<BlockEvent, 'closure'>): boolean =>
  closure === 'approved' || closure === 'reported' || closure === 'expected';

export function isInWindow(event: BlockEvent, now: number): boolean {
  if (!event.start) return false;
  return Date.parse(event.start) <= now && now < lastMoment(event);
}

export function eventStatus(event: BlockEvent, now: number): EventStatus {
  if (now >= lastMoment(event)) return STATUS.ended;
  if (event.closure === 'reported' && event.reportedAt) {
    const age = now - Date.parse(event.reportedAt);
    return age <= REPORT_FRESH_MS ? STATUS['blocked-now'] : STATUS['maybe-open'];
  }
  if (event.closure === 'approved') {
    // Without a published end we cannot claim the road is still closed hours later.
    if (!isInWindow(event, now)) return STATUS.approved;
    const sinceStart = now - Date.parse(event.start!);
    if (!event.end && sinceStart > REPORT_FRESH_MS) return STATUS['maybe-open'];
    return event.intermittent ? STATUS['intermittent-now'] : STATUS['blocked-now'];
  }
  if (event.closure === 'expected' || event.closure === 'forbidden') return STATUS[event.closure];
  if (!event.official) return STATUS.unofficial;
  return event.policeStatus === PENDING_POLICE_STATUS || !event.policeStatus
    ? STATUS.pending
    : STATUS['police-approved'];
}

export function startLabel(event: BlockEvent): string {
  if (isAllDay(event)) return 'כל היום';
  return event.start ? israelClock(event.start) : 'שעה לא פורסמה';
}

export function isAllDay(event: BlockEvent): boolean {
  return Boolean(
    event.start && event.end && israelClock(event.start) === '00:00' && israelClock(event.end) === '23:59',
  );
}

export function timeRangeLabel(event: BlockEvent): string {
  if (event.closure === 'reported' && event.reportedAt) return `דווח ב-${israelClock(event.reportedAt)}`;
  if (isAllDay(event)) return 'כל היום';
  if (event.start && event.end) return `${israelClock(event.start)} עד ${israelClock(event.end)}`;
  if (event.start) return `מ-${israelClock(event.start)}, שעת סיום לא פורסמה`;
  return 'שעות לא פורסמו';
}
