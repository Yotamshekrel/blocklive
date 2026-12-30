import type { BlockEvent } from '../../shared/event.ts';
import { summaryText } from '../search/phrases.ts';
import type { KindChoice, Range, Results } from '../search/results.ts';
import { useTitle } from '../useTitle.ts';
import { Controls } from './Controls.tsx';
import { EmptyResults } from './EmptyResults.tsx';
import { SearchHints } from './SearchHints.tsx';
import { TownRow } from './TownRow.tsx';

/** A narrow search opens its towns by itself. */
const MAX_OPENED_BY_SEARCH = 3;

interface ResultListProps {
  results: Results;
  text: string;
  now: number;
  lastTown: string | null;
  showOther: boolean;
  openTowns: ReadonlyMap<string, boolean>;
  onText: (text: string) => void;
  onRange: (range: Range) => void;
  onKind: (kind: KindChoice) => void;
  onShowOther: (show: boolean) => void;
  onToggleTown: (name: string, isOpen: boolean, events: readonly BlockEvent[]) => void;
}

export function ResultList(props: ResultListProps) {
  const { results, text, now, lastTown, showOther, openTowns, onText, onShowOther, onToggleTown } = props;
  useTitle(null);
  const townCount = results.regions.reduce((sum, region) => sum + region.towns.length, 0);
  const opensAll = townCount === 1 || (text.trim() !== '' && townCount <= MAX_OPENED_BY_SEARCH);
  return (
    <>
      <h1 className="visually-hidden">חסימות כבישים בגלל הפגנות</h1>
      <SearchHints text={text} query={results.query} now={now} lastTown={lastTown} onText={onText} />
      <Controls {...props} />
      <p className={townCount > 0 ? 'summary' : 'visually-hidden'} role="status">
        {townCount > 0 ? summaryText(results) : 'אין תוצאות'}
      </p>
      {townCount === 0 && <EmptyResults {...props} />}
      {results.regions.map((region) => (
        <section key={region.label} className="region">
          <h2>{region.label}</h2>
          <ul>
            {region.towns.map((town) => {
              const isOpen = openTowns.get(town.key) ?? opensAll;
              return (
                <TownRow
                  key={town.key}
                  town={town}
                  isOpen={isOpen}
                  now={now}
                  onToggle={() => onToggleTown(town.key, !isOpen, town.events)}
                />
              );
            })}
          </ul>
        </section>
      ))}
      {(showOther || results.hiddenOther > 0) && (
        <label className="other">
          <input type="checkbox" checked={showOther} onChange={(change) => onShowOther(change.target.checked)} />
          <span>
            להציג גם תהלוכות ואירועים שאינם הפגנה
            {!showOther && ` (${results.hiddenOther})`}
          </span>
        </label>
      )}
    </>
  );
}
