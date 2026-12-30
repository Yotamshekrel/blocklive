import { useId } from 'react';
import type { BlockEvent } from '../../shared/event.ts';
import { startLabel } from '../../shared/status.ts';
import { shortDay } from '../dayName.ts';
import { countOf, demonstrationsText } from '../search/phrases.ts';
import type { TownGroup } from '../search/results.ts';
import { EventRow, placeWithin } from './EventRow.tsx';

/** Hours in one line: the hour itself when there is one, or how many different ones. */
function whenText(events: readonly BlockEvent[], now: number): string {
  const times = [...new Set(events.map((event) => `${shortDay(event.day, now)}, ${startLabel(event)}`))];
  return times.length > 1 ? `${times[0]} ועוד ${countOf(times.length - 1, 'מועד', 'מועדים')}` : times[0]!;
}

interface TownRowProps {
  town: TownGroup;
  isOpen: boolean;
  now: number;
  onToggle: () => void;
}

export function TownRow({ town, isOpen, now, onToggle }: TownRowProps) {
  const id = useId();
  const demonstrations = town.events.length - town.closures;
  const closure = town.closures > 0 ? town.events[0]! : null;
  return (
    <li className="town" data-closed={town.closures > 0 || undefined}>
      <h3>
        <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={onToggle}>
          <span className="town-name">{town.name}</span>
          <span className="town-counts">
            {town.closures > 0 && <span className="town-closures">{countOf(town.closures, 'חסימה אחת', 'חסימות')}</span>}
            {demonstrations > 0 && <span>{demonstrationsText(demonstrations)}</span>}
          </span>
          <span className="town-when">
            {closure ? `${placeWithin(closure, town.name)}, ${whenText([closure], now)}` : whenText(town.events, now)}
          </span>
          <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h3>
      <ul id={id} className="rows" hidden={!isOpen}>
        {isOpen && town.events.map((event) => (
          <EventRow key={event.id} event={event} now={now} town={town.name} isNear={town.nearIds.has(event.id)} />
        ))}
      </ul>
    </li>
  );
}
