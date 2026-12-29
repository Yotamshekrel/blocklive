import { useCallback, useState } from 'react';

const PREFIX = 'blocklive.';

/** Private windows and strict settings can block storage; the site works without it. */
export function readPreference(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch (error) {
    console.warn('Saved preferences are not available', error);
    return null;
  }
}

export function writePreference(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(PREFIX + key);
    else window.localStorage.setItem(PREFIX + key, value);
  } catch (error) {
    console.warn('Preference was not saved', error);
  }
}

export function usePreference(key: string): [string | null, (value: string | null) => void] {
  const [value, setValue] = useState(() => readPreference(key));
  const update = useCallback(
    (next: string | null) => {
      writePreference(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, update];
}
