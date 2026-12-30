const START = '#q=';
const MAX_LENGTH = 100;

export const isSearchHash = (hash: string): boolean => hash.startsWith(START);

/** The search stays after the "#", a part of the address that browsers never send to the server. */
export function searchFromHash(hash: string): string {
  if (!isSearchHash(hash)) return '';
  try {
    return decodeURIComponent(hash.slice(START.length)).slice(0, MAX_LENGTH);
  } catch {
    return ''; // A malformed link simply opens the full list.
  }
}

export const searchToHash = (text: string): string => (text.trim() ? `${START}${encodeURIComponent(text.trim())}` : '');
