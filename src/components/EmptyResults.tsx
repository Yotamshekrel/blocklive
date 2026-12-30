import { emptyText } from '../search/phrases.ts';
import type { KindChoice, Range, Results } from '../search/results.ts';

interface EmptyResultsProps {
  results: Results;
  now: number;
  onText: (text: string) => void;
  onRange: (range: Range) => void;
  onKind: (kind: KindChoice) => void;
}

export function EmptyResults({ results, now, onText, onRange, onKind }: EmptyResultsProps) {
  const { nearby, ranges, range, counts, kind, query, otherDays } = results;
  const place = [...query.towns, ...query.words].join(' ');
  const isSearching = query.towns.length + query.regions.length + query.words.length > 0;
  return (
    <div className="message">
      <p className="message-lead">{emptyText(results, now)}</p>
      <p>זה לא אומר בוודאות שהכבישים פתוחים.</p>
      {range === 'today' && ranges.week > 0 && (
        <button type="button" className="text-button" onClick={() => onRange('week')}>לכל השבוע ({ranges.week})</button>
      )}
      {otherDays > 0 && place && (
        <button type="button" className="text-button" onClick={() => onText(place)}>{place} בימים אחרים ({otherDays})</button>
      )}
      {kind === 'closure' && !query.kind && counts.demonstration > 0 && (
        <button type="button" className="text-button" onClick={() => onKind('all')}>להציג גם הפגנות ({counts.demonstration})</button>
      )}
      {nearby.length > 0 && (
        <>
          <h2>הכי קרוב, בקו אווירי</h2>
          <ul className="nearby">
            {nearby.map(({ name, km, count }) => (
              <li key={name}>
                <button type="button" onClick={() => onText(name)}>
                  <span className="town-name">{name}</span>
                  <span>{Math.max(1, Math.round(km))} ק"מ</span>
                  <span className="quiet">{count === 1 ? 'אירוע אחד' : `${count} אירועים`}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {isSearching && (
        <button type="button" className="text-button" onClick={() => onText('')}>לכל הארץ</button>
      )}
    </div>
  );
}
