import { useId, useRef, type ReactNode } from 'react';

interface SearchBarProps {
  text: string;
  onText: (text: string) => void;
  /** The map button of narrow screens. */
  children?: ReactNode;
}

export function SearchBar({ text, onText, children }: SearchBarProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onText('');
    input.current?.focus();
  };
  return (
    <search className="search-bar">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          input.current?.blur(); // Results are already on screen; this only closes the phone's keyboard.
        }}
      >
        <label htmlFor={id} className="visually-hidden">חיפוש לפי עיר, רחוב, כביש או יום</label>
        <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </svg>
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={100}
          placeholder="עיר, רחוב או כביש"
          value={text}
          onChange={(event) => onText(event.target.value)}
        />
        {text && <button type="button" className="search-clear" onClick={clear}>ניקוי</button>}
      </form>
      {children}
    </search>
  );
}
