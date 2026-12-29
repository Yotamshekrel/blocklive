import { useEffect, useState } from 'react';
import { usePreference } from './preferences.ts';

export type Theme = 'light' | 'dark';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function useTheme(): [Theme, () => void] {
  const [saved, setSaved] = usePreference('theme');
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia(DARK_QUERY).matches);

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const onChange = () => setPrefersDark(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const theme: Theme = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [theme, () => setSaved(theme === 'dark' ? 'light' : 'dark')];
}
