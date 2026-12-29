import { israelClock, israelDay, israelDayLabel } from '../../shared/time.ts';
import { Link } from '../router.tsx';
import type { Theme } from '../theme.ts';

interface HeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  updatedAt: string | null;
}

export function updatedLabel(updatedAt: string, now = Date.now()): string {
  const day = israelDay(new Date(updatedAt));
  const isToday = day === israelDay(new Date(now));
  return `עודכן ${isToday ? '' : `ב${israelDayLabel(day)} `}בשעה ${israelClock(updatedAt)}`;
}

export function Header({ theme, onToggleTheme, updatedAt }: HeaderProps) {
  return (
    <header className="site-header">
      <Link to="/" className="brand" dir="ltr">BlockLive</Link>
      <span className="updated">{updatedAt && updatedLabel(updatedAt)}</span>
      <button type="button" className="text-button" onClick={onToggleTheme}>
        {theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
      </button>
    </header>
  );
}
