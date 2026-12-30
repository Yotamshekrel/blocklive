import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

const NAVIGATE = 'blocklive:navigate';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAVIGATE, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAVIGATE, onChange);
  };
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}

let listScroll = 0;

/** Where the reader was in the list before opening an event. */
export const scrollFor = (path: string): number => (path === '/' ? listScroll : 0);

export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  if (window.location.pathname === '/') listScroll = window.scrollY;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(NAVIGATE));
}

export const eventPath = (id: string): string => `/event/${encodeURIComponent(id)}`;

export function eventIdFrom(path: string): string | null {
  const match = /^\/event\/([^/]+)\/?$/.exec(path);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return null; // A malformed link is simply not an event page.
  }
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({ to, onClick, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const opensElsewhere = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || opensElsewhere) return;
    event.preventDefault();
    navigate(to);
  };
  return <a {...rest} href={to} onClick={handleClick} />;
}
