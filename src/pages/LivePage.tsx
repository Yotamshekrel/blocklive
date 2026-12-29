import { Suspense, lazy, useMemo, useState } from 'react';
import { visibleEvents } from '../../shared/overrides.ts';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { EventDetails } from '../components/EventDetails.tsx';
import { EventList } from '../components/EventList.tsx';
import { StaleNotice } from '../components/StaleNotice.tsx';
import { staleSince, type DataState } from '../data.ts';
import { filterEvents, type Filters, type TabId } from '../filters.ts';
import { usePreference } from '../preferences.ts';
import type { Theme } from '../theme.ts';

const MapView = lazy(() => import('../components/MapView.tsx'));
const MAP_FAILED = <p className="map-message">המפה לא נטענה. כל המידע נמצא ברשימה.</p>;

interface LivePageProps {
  data: DataState;
  now: number;
  theme: Theme;
  eventId: string | null;
}

export function LivePage({ data, now, theme, eventId }: LivePageProps) {
  const [tab, setTab] = useState<TabId>('today');
  const [city, setCity] = usePreference('city');
  const [showOther, setShowOther] = usePreference('show-other');
  const filters: Filters = { tab, city, showOther: showOther === 'yes' };

  const events = useMemo(
    () => (data.phase === 'ready' ? visibleEvents(data.file.events, data.overrides) : []),
    [data],
  );
  const listed = filterEvents(events, filters, now);
  const selected = eventId ? (events.find((event) => event.id === eventId) ?? null) : null;

  if (data.phase === 'loading') return <p className="message" role="status">טוען את רשימת החסימות…</p>;
  if (data.phase === 'error') {
    return (
      <div className="message" role="alert">
        <h1>המידע לא נטען</h1>
        <p>ייתכן שאין חיבור לאינטרנט. אין לזה קשר למצב הכבישים.</p>
        <button type="button" className="text-button" onClick={data.retry}>לנסות שוב</button>
      </div>
    );
  }

  return (
    <div className="split">
      <div className="pane">
        <StaleNotice since={staleSince(data.file, now)} />
        {!data.hasOverrides && (
          <p className="stale" role="status">התיקונים הידניים לא נטענו, ולכן ייתכנו ברשימה אירועים שגויים.</p>
        )}
        {eventId ? (
          <EventDetails event={selected} now={now} />
        ) : (
          <EventList
            events={events}
            listed={listed}
            filters={filters}
            now={now}
            onTab={setTab}
            onCity={setCity}
            onShowOther={(show) => setShowOther(show ? 'yes' : null)}
          />
        )}
      </div>
      <section className="map" aria-label="מפת החסימות">
        <ErrorBoundary fallback={MAP_FAILED}>
          <Suspense fallback={<p className="map-message">טוען מפה…</p>}>
            <MapView events={listed} selected={selected} theme={theme} now={now} />
          </Suspense>
        </ErrorBoundary>
      </section>
    </div>
  );
}
