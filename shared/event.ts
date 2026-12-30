import { z } from 'zod';

const isoDate = z.iso.datetime();
const httpUrl = z.url({ protocol: /^https?$/ });

export const sourceSchema = z.object({
  outlet: z.string().min(1).max(80),
  url: httpUrl,
  publishedAt: isoDate.nullable(),
  official: z.boolean(),
  /** Published by the organisers of the demonstration. */
  organizer: z.boolean().optional(),
});

/**
 * How sure we are that a road is closed:
 * approved - the police published the exact streets.
 * reported - a news outlet says the road is blocked right now.
 * expected - a source says ahead of time that a road will be blocked.
 * possible - only a demonstration was published, with nothing about roads.
 * forbidden - only a demonstration, and the police forbid blocking roads.
 */
export const closureSchema = z.enum(['approved', 'reported', 'expected', 'possible', 'forbidden']);

export const eventSchema = z.object({
  id: z.string().min(1).max(80),
  kind: z.enum(['demonstration', 'other']),
  title: z.string().min(1).max(300),
  city: z.string().max(80).nullable(),
  place: z.string().min(1).max(300),
  roads: z.array(z.string().max(300)).max(40),
  intermittent: z.boolean(),
  /** Day in Israel (YYYY-MM-DD) the event belongs to, known even when the hour is not. */
  day: z.iso.date(),
  start: isoDate.nullable(),
  end: isoDate.nullable(),
  /** Extra fact worth showing, such as an odd end date in the police record. */
  note: z.string().max(300).nullable(),
  policeStatus: z.string().max(60).nullable(),
  closure: closureSchema,
  official: z.boolean(),
  /** Last time a source said the road is blocked. Only for closure "reported". */
  reportedAt: isoDate.nullable(),
  coords: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).nullable(),
  coordsPrecision: z.enum(['place', 'city']).nullable(),
  sources: z.array(sourceSchema).min(1).max(20),
});

export const sourceHealthSchema = z.object({
  id: z.string(),
  name: z.string(),
  ok: z.boolean(),
  checkedAt: isoDate,
  lastOkAt: isoDate.nullable(),
  items: z.number().int().nonnegative(),
});

export const dataFileSchema = z.object({
  version: z.literal(1),
  updatedAt: isoDate,
  events: z.array(eventSchema),
  health: z.array(sourceHealthSchema),
});

export type EventSource = z.infer<typeof sourceSchema>;
export type BlockEvent = z.infer<typeof eventSchema>;
export type SourceHealth = z.infer<typeof sourceHealthSchema>;
export type DataFile = z.infer<typeof dataFileSchema>;
