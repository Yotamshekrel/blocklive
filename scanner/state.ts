import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { geoCacheSchema } from './geocode.ts';
import { reportSchema } from './news/report.ts';

const newsItemSchema = z.object({
  title: z.string(),
  summary: z.string(),
  url: z.string(),
  publishedAt: z.string(),
  outlet: z.string(),
});

/** What one scan leaves for the next: known coordinates and news items already read. */
export const stateSchema = z.object({
  version: z.literal(1),
  geo: geoCacheSchema,
  news: z.record(z.string(), z.object({ item: newsItemSchema, reports: z.array(reportSchema), readBy: z.enum(['ai', 'rules']) })),
});
export type ScanState = z.infer<typeof stateSchema>;

export const EMPTY_STATE: ScanState = { version: 1, geo: {}, news: {} };

export async function readJson<T>(path: string, schema: z.ZodType<T>): Promise<T | null> {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  try {
    return schema.parse(JSON.parse(raw));
  } catch (error) {
    console.warn(`Ignoring unreadable file ${path}:`, error);
    return null;
  }
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value)}\n`);
  await rename(temporary, path);
}
