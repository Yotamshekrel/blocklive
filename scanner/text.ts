import { createHash } from 'node:crypto';

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', ndash: '–', mdash: '—',
};
const MAX_CODE_POINT = 0x10ffff;
/** Invisible marks that can reorder text on screen, and control characters. */
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const PHONE =
  /(?<!\d)(?!\d{1,2}[./]\d{1,2}[./]\d{2,4})(?:\+?972|\(?0)(?:[-.\s()]{0,2}\d){8,9}(?!\d)/g;

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, code: string) => {
    if (!code.startsWith('#')) return ENTITIES[code.toLowerCase()] ?? whole;
    const isHex = code[1]?.toLowerCase() === 'x';
    const value = Number.parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    return value > 0 && value <= MAX_CODE_POINT ? String.fromCodePoint(value) : ' ';
  });
}

export function plainText(html: string): string {
  // "[^<>]" and not "[^>]": a run of "<" would otherwise take quadratic time.
  return removeHidden(decodeEntities(html.replace(/<[^<>]*>/g, ' '))).replace(/\s+/g, ' ').trim();
}

export function removeHidden(text: string): string {
  return text.replace(HIDDEN_CHARACTERS, '');
}

export function shortHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/** Phone numbers sometimes slip into free text. They are never published. */
export function removePhones(text: string): string {
  return text.replace(PHONE, '').replace(/\s+/g, ' ').trim();
}

/** Loose form used only to compare names of places. */
export function comparable(text: string): string {
  return text
    .replace(/["'׳״.,()]/g, '')
    .replace(/ככר/g, 'כיכר')
    .replace(/[-–־]/g, ' ')
    .replace(/(^|\s)(רחוב|רח|שדרות|שד|דרך|צומת|כיכר|מחלף)(?=\s)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
