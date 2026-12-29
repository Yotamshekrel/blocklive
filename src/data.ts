import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dataFileSchema, type DataFile } from '../shared/event.ts';
import { EMPTY_OVERRIDES, overridesSchema, type Overrides } from '../shared/overrides.ts';
import { HOUR_MS, MINUTE_MS } from '../shared/time.ts';
import { EVENTS_URL, OVERRIDES_URL } from './config.ts';

const REFRESH_MS = 5 * MINUTE_MS;
export const STALE_AFTER_MS = HOUR_MS;

export interface LoadedData {
  file: DataFile;
  overrides: Overrides;
  /** False when manual fixes exist on GitHub but could not be read, even once. */
  hasOverrides: boolean;
}

export type DataState =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | ({ phase: 'ready' } & LoadedData);

/** Null means "could not read", which is different from "there are no fixes". */
async function loadOverrides(): Promise<Overrides | null> {
  try {
    const response = await fetch(OVERRIDES_URL, { cache: 'no-cache' });
    // Vite answers unknown files with the page itself, so check that this is JSON.
    const isMissing = response.status === 404 || response.headers.get('content-type')?.includes('html');
    if (isMissing) return EMPTY_OVERRIDES;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return overridesSchema.parse(await response.json());
  } catch (error) {
    console.warn('Manual fixes could not be loaded', error);
    return null;
  }
}

export async function loadData(previous: Overrides | null): Promise<LoadedData> {
  const [response, overrides] = await Promise.all([
    fetch(EVENTS_URL, { cache: 'no-cache' }),
    loadOverrides(),
  ]);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  // A failed read must not bring hidden events back, so the last good fixes stay in force.
  const known = overrides ?? previous;
  return {
    file: dataFileSchema.parse(await response.json()),
    overrides: known ?? EMPTY_OVERRIDES,
    hasOverrides: known !== null,
  };
}

export function useData(): DataState {
  const [data, setData] = useState<LoadedData | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const goodOverrides = useRef<Overrides | null>(null);

  const refresh = useCallback(async () => {
    try {
      const loaded = await loadData(goodOverrides.current);
      if (loaded.hasOverrides) goodOverrides.current = loaded.overrides;
      setData(loaded);
      setHasFailed(false);
    } catch (error) {
      console.error('Loading events failed', error);
      setHasFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(onVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // Old data with its own timestamp is more useful than an error page.
  return useMemo(() => {
    if (data) return { phase: 'ready', ...data };
    return hasFailed ? { phase: 'error', retry: () => void refresh() } : { phase: 'loading' };
  }, [data, hasFailed, refresh]);
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS / 2);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** The police list is the backbone: when it stops updating, the reader must know. */
export function staleSince(file: DataFile, now: number): string | null {
  const police = file.health.find((entry) => entry.id === 'police');
  const lastGood = police ? police.lastOkAt : file.updatedAt;
  if (!lastGood) return file.updatedAt;
  const oldest = lastGood < file.updatedAt ? lastGood : file.updatedAt;
  return now - Date.parse(oldest) > STALE_AFTER_MS ? oldest : null;
}
