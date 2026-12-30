import { useEffect, useRef } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { useData, useNow } from './data.ts';
import { AccessibilityPage } from './pages/AccessibilityPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { DisclaimerPage } from './pages/DisclaimerPage.tsx';
import { LivePage } from './pages/LivePage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { eventIdFrom, scrollFor, usePath } from './router.tsx';
import { useTheme } from './theme.ts';

/** Moves keyboard and screen-reader focus to the new page, as a full page load would. */
function useFocusOnNavigation(path: string) {
  const previous = useRef(path);
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    window.scrollTo(0, scrollFor(path));
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [path]);
}

export function App() {
  const path = usePath();
  const data = useData();
  const now = useNow();
  const [theme, toggleTheme] = useTheme();
  useFocusOnNavigation(path);

  const eventId = eventIdFrom(path);
  const isLive = path === '/' || eventId !== null;
  const page = isLive ? (
    <LivePage data={data} now={now} theme={theme} eventId={eventId} />
  ) : path === '/about' ? (
    <DisclaimerPage />
  ) : path === '/accessibility' ? (
    <AccessibilityPage />
  ) : path === '/admin' ? (
    <AdminPage data={data} now={now} />
  ) : (
    <NotFoundPage />
  );

  return (
    <>
      <a className="skip-link" href="#main">דילוג לתוכן</a>
      <Header theme={theme} onToggleTheme={toggleTheme} updatedAt={data.phase === 'ready' ? data.file.updatedAt : null} />
      <main id="main" tabIndex={-1}>
        <ErrorBoundary>{page}</ErrorBoundary>
      </main>
      <Footer />
    </>
  );
}
