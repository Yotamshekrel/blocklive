import type { BlockEvent } from '../../shared/event.ts';
import { israelDayLabel } from '../../shared/time.ts';
import { TABS, cityOptions, dayName, groupByDay, inScope, type Filters, type TabId } from '../filters.ts';
import { useTitle } from '../useTitle.ts';
import { EventRow } from './EventRow.tsx';

const EMPTY_TEXT: Record<TabId, string> = {
  now: 'לא מצאנו דיווח על חסימה בגלל הפגנה כרגע.',
  today: 'לא מצאנו הפגנות או חסימות נוספות להיום.',
  tomorrow: 'לא מצאנו הפגנות או חסימות למחר.',
  week: 'לא מצאנו הפגנות או חסימות לשבוע הקרוב.',
};

interface EventListProps {
  events: readonly BlockEvent[];
  listed: readonly BlockEvent[];
  filters: Filters;
  now: number;
  onTab: (tab: TabId) => void;
  onCity: (city: string | null) => void;
  onShowOther: (show: boolean) => void;
}

export function EventList(props: EventListProps) {
  const { events, listed, filters, now, onTab } = props;
  useTitle(null);
  return (
    <>
      <h1 className="visually-hidden">חסימות כבישים בגלל הפגנות</h1>
      <div className="tabs" role="group" aria-label="מתי">
        {TABS.map((tab) => (
          <button key={tab.id} type="button" aria-pressed={filters.tab === tab.id} onClick={() => onTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
      <FilterBar {...props} />
      <p className="visually-hidden" role="status">
        {listed.length === 1 ? 'אירוע אחד ברשימה' : `${listed.length} אירועים ברשימה`}
      </p>
      {listed.length === 0 ? (
        <EmptyList {...props} total={inScope(events, filters).length} />
      ) : (
        groupByDay(listed).map((group) => (
          <section key={group.day}>
            <h2 className="day-heading">{dayName(group.day, now, israelDayLabel)}</h2>
            <ul className="rows">
              {group.events.map((event) => (
                <EventRow key={event.id} event={event} now={now} />
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

function FilterBar({ events, filters, onCity, onShowOther }: EventListProps) {
  return (
    <div className="filters">
      <label>
        <span>עיר</span>
        <select value={filters.city ?? ''} onChange={(change) => onCity(change.target.value || null)}>
          <option value="">כל הארץ</option>
          {cityOptions(events, filters.city).map((city) => (
            <option key={city} value={city}>{city}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={filters.showOther}
          onChange={(change) => onShowOther(change.target.checked)}
        />
        <span>גם תהלוכות ואירועים אחרים</span>
      </label>
    </div>
  );
}

function EmptyList({ filters, onTab, onCity, now, events, total }: EventListProps & { total: number }) {
  const upcoming = filters.tab !== 'week' && inScope(events, filters).some((event) => Date.parse(event.start ?? '') > now);
  return (
    <div className="message">
      <p>{EMPTY_TEXT[filters.tab]}</p>
      <p>זה לא אומר בוודאות שהכבישים פתוחים.</p>
      {total > 0 && upcoming && (
        <button type="button" className="text-button" onClick={() => onTab('week')}>לכל השבוע</button>
      )}
      {filters.city && (
        <button type="button" className="text-button" onClick={() => onCity(null)}>לכל הארץ</button>
      )}
    </div>
  );
}
