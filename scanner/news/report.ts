import { z } from 'zod';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** One fact taken from one news item. */
export const reportSchema = z.object({
  /** blocking: closed now. planned: announced ahead. opened: reopened to traffic. */
  mode: z.enum(['blocking', 'planned', 'opened']),
  place: z.string().min(2).max(120),
  city: z.string().min(2).max(60).nullable(),
  day: z.iso.date(),
  startClock: clock.nullable(),
  endClock: clock.nullable(),
  /** The AI reader's view. It can only rule a closure out; the text itself must state one. */
  closesRoads: z.boolean().optional(),
});
export type Report = z.infer<typeof reportSchema>;
