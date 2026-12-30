import { townNamed } from '../places/names.ts';
import { understoodText } from '../search/phrases.ts';
import type { Query } from '../search/query.ts';

const EXAMPLES = ['מחר', 'שבת', 'צפון'];

interface SearchHintsProps {
  text: string;
  query: Query;
  now: number;
  lastTown: string | null;
  onText: (text: string) => void;
}

/** Before a search: ready-made ones. After it: what we understood. */
export function SearchHints({ text, query, now, lastTown, onText }: SearchHintsProps) {
  if (!text.trim()) {
    const saved = lastTown && townNamed(lastTown) ? [lastTown] : [];
    return (
      <div className="hints" role="group" aria-label="חיפושים מהירים">
        <span>למשל:</span>
        {[...saved, ...EXAMPLES].map((example) => (
          <button key={example} type="button" className="text-button" onClick={() => onText(example)}>{example}</button>
        ))}
      </div>
    );
  }
  const understood = understoodText(query, now);
  if (!understood && query.guesses.length === 0) return null;
  return (
    <p className="understood">
      {query.guesses.map(({ typed, town }) => (
        <span key={typed}>חיפשנו <strong>{town}</strong> במקום "{typed}". </span>
      ))}
      {understood && <span>{understood}</span>}
    </p>
  );
}
