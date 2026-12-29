import { join } from 'node:path';
import { dataFileSchema } from '../shared/event.ts';
import { fetchWithTimeout } from './http.ts';
import { runScan } from './scan.ts';
import { EMPTY_STATE, readJson, stateSchema, writeJson } from './state.ts';

const dataDir = process.env.DATA_DIR ?? 'public/data';
const dataPath = join(dataDir, 'events.json');
const statePath = join(dataDir, 'state.json');

const [previous, state] = await Promise.all([
  readJson(dataPath, dataFileSchema),
  readJson(statePath, stateSchema),
]);

const result = await runScan({
  now: Date.now(),
  previous,
  state: state ?? EMPTY_STATE,
  fetcher: fetchWithTimeout,
  geminiKey: process.env.GEMINI_API_KEY || undefined,
  geminiModel: process.env.GEMINI_MODEL || undefined,
});

await writeJson(dataPath, dataFileSchema.parse(result.data));
await writeJson(statePath, result.state);

const failed = result.data.health.filter((entry) => !entry.ok).map((entry) => entry.name);
console.info(`Saved ${result.data.events.length} events. Failed sources: ${failed.join(', ') || 'none'}`);
