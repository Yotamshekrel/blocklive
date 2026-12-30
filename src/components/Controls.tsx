import type { KindChoice, Range, Results } from '../search/results.ts';

const RANGES: ReadonlyArray<{ id: Range; label: string }> = [
  { id: 'today', label: 'היום' },
  { id: 'week', label: 'השבוע' },
];

interface ControlsProps {
  results: Results;
  onRange: (range: Range) => void;
  onKind: (kind: KindChoice) => void;
}

/** A day or a kind typed in the search replaces the matching control. */
export function Controls({ results, onRange, onKind }: ControlsProps) {
  const { query, range, kind, ranges, counts } = results;
  if (query.days && query.kind) return null;
  return (
    <div className="controls">
      {!query.days && (
        <div className="tabs" role="group" aria-label="מתי">
          {RANGES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={range === id} onClick={() => onRange(id)}>
              {label} <span className="count">{ranges[id]}</span>
            </button>
          ))}
        </div>
      )}
      {!query.kind && (
        <label className="only-closures">
          <input
            type="checkbox"
            checked={kind === 'closure'}
            onChange={(change) => onKind(change.target.checked ? 'closure' : 'all')}
          />
          <span>רק חסימות <span className="count">{counts.closure}</span></span>
        </label>
      )}
    </div>
  );
}
