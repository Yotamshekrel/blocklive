import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { BlockEvent } from '../../shared/event.ts';
import { visibleEvents } from '../../shared/overrides.ts';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { EventDetails } from '../components/EventDetails.tsx';
import { ResultList } from '../components/ResultList.tsx';
import { SearchBar } from '../components/SearchBar.tsx';
import { StaleNotice } from '../components/StaleNotice.tsx';
import { staleSince, type DataState } from '../data.ts';
import { withTownPin } from '../places/locate.ts';
import { usePreference } from '../preferences.ts';
import { isSearchHash, searchFromHash, searchToHash } from '../search/address.ts';
import { buildResults, type KindChoice, type Range } from '../search/results.ts';
import type { Theme } from '../theme.ts';
import { useMedia } from '../useMedia.ts';

const MapView = lazy(() => import('../components/MapView.tsx'));
const MAP_FAILED = <p className="map-message">המפה לא נטענה. כל המידע נמצא ברשימה.</p>;
const WIDE_SCREEN = '(min-width: 900px)';
const NONE_TOGGLED: ReadonlyMap<string, boolean> = new Map();

interface LivePageProps {
  data: DataState;
  now: number;
  theme: Theme;
  eventId: string | null;
}

/** The search text, kept in the address so a search can be sent to a friend. */
function useSearchText(isListOpen: boolean): [string, (text: string) => void] {
  const [text, setText] = useState(() => searchFromHash(window.location.hash));
  useEffect(() => {
    if (isListOpen) window.history.replaceState(window.history.state, '', window.location.pathname + searchToHash(text));
  }, [text, isListOpen]);
  useEffect(() => {
    // Someone pasted another search link into this tab. "#main" of the skip link is not a search.
    const read = () => {
      if (isSearchHash(window.location.hash)) setText(searchFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return [text, setText];
}

export function LivePage({ data, now, theme, eventId }: LivePageProps) {
  const [text, setText] = useSearchText(eventId === null);
  const [range, setRange] = useState<Range | null>(null);
  const [kind, setKind] = useState<KindChoice>('all');
  const [openTowns, setOpenTowns] = useState(NONE_TOGGLED);
  const [focused, setFocused] = useState<readonly BlockEvent[]>([]);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [lastTown, setLastTown] = usePreference('city');
  const [otherChoice, setOtherChoice] = usePreference('show-other');
  const isWide = useMedia(WIDE_SCREEN);
  const showOther = otherChoice === 'yes';

  const events = useMemo(
    () => (data.phase === 'ready' ? visibleEvents(data.file.events, data.overrides).map(withTownPin) : []),
    [data],
  );
  const results = useMemo(
    () => buildResults({ events, text, range, kind, showOther, now }),
    [events, text, range, kind, showOther, now],
  );
  const { towns, guesses } = results.query;
  const searchedTown = towns.length === 1 && guesses.length === 0 ? towns[0]! : null;
  useEffect(() => {
    if (searchedTown) setLastTown(searchedTown);
  }, [searchedTown, setLastTown]);

  const search = (next: string) => {
    setText(next);
    setOpenTowns(NONE_TOGGLED);
    setFocused([]);
  };
  const toggleMap = () => {
    setIsMapOpen(!isMapOpen);
    window.scrollTo(0, 0); // The map opens above the list.
  };
  const toggleTown = (name: string, isOpen: boolean, townEvents: readonly BlockEvent[]) => {
    setOpenTowns(new Map([...openTowns, [name, isOpen]]));
    setFocused(isOpen ? townEvents : []);
  };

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

  const selected = eventId ? (events.find((event) => event.id === eventId) ?? null) : null;
  const isMapShown = isWide || isMapOpen || selected !== null;
  return (
    <>
      {!eventId && (
        <SearchBar text={text} onText={search}>
          {!isWide && (
            <button type="button" className="map-toggle" aria-pressed={isMapOpen} onClick={toggleMap}>מפה</button>
          )}
        </SearchBar>
      )}
      <div className="split" data-page={eventId ? 'event' : 'list'}>
        <div className="pane">
          <StaleNotice since={staleSince(data.file, now)} />
          {!data.hasOverrides && (
            <p className="stale" role="status">התיקונים הידניים לא נטענו, ולכן ייתכנו ברשימה אירועים שגויים.</p>
          )}
          {eventId ? (
            <EventDetails event={selected} now={now} />
          ) : (
            <ResultList
              results={results}
              text={text}
              now={now}
              lastTown={lastTown}
              showOther={showOther}
              openTowns={openTowns}
              onText={search}
              onRange={setRange}
              onKind={setKind}
              onShowOther={(show) => setOtherChoice(show ? 'yes' : null)}
              onToggleTown={toggleTown}
            />
          )}
        </div>
        {isMapShown && (
          <section className="map" aria-label="מפת החסימות וההפגנות">
            <ErrorBoundary fallback={MAP_FAILED}>
              <Suspense fallback={<p className="map-message">טוען מפה…</p>}>
                <MapView events={results.events} selected={selected} focused={focused} theme={theme} now={now} />
              </Suspense>
            </ErrorBoundary>
          </section>
        )}
      </div>
    </>
  );
}
