import { findCity, findPlace } from '../news/keywords.ts';
import type { Report } from '../news/report.ts';
import { plainText, removePhones } from '../text.ts';

export type Junction = Pick<Report, 'place' | 'city'>;

const PLACE_PARAM = 'custom_field_04';
const MAX_JUNCTIONS = 150;
const MAX_NAME_LENGTH = 80;
/** A bare word such as "הרצל" could be a street, a school or a person. */
const SITE_WORD = /צומת|מחלף|כיכר|כביש|גשר|קניון|מרכז|משכן|הבימה/;

function toJunction(rawName: string): Junction | null {
  const name = removePhones(plainText(rawName))
    .replace(/[״”]/g, '"')
    .replace(/[׳’]/g, "'")
    .replace(/ב"ש/g, 'באר שבע')
    .replace(/ר"ג/g, 'רמת גן');
  const place = name
    .replace(/\s*\(([^()]*)\)/g, ', $1')
    .replace(/\s*[-–]\s+|\s+[-–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  // Well-known squares have one city. Street names do not: every town may have a "Kaplan junction".
  const square = name.startsWith('כיכר ') ? findPlace(name) : null;
  const city = findCity(name) ?? square?.city ?? null;
  if (place.length < 3 || place.length > MAX_NAME_LENGTH) return null;
  return SITE_WORD.test(place) || city ? { place, city } : null;
}

/** The campaign page has one link per junction, with the junction's name inside the address. */
export function parseJunctions(html: string): Junction[] {
  const links = [...html.matchAll(/href="(https:[^"]{1,2000})"/g)].map((match) => plainText(match[1]!));
  const names = links.flatMap((link) =>
    link.includes(PLACE_PARAM) && URL.canParse(link) ? (new URL(link).searchParams.get(PLACE_PARAM) ?? []) : [],
  );
  const junctions = names.map(toJunction).filter((junction) => junction !== null);
  return [...new Map(junctions.map((junction) => [junction.place, junction])).values()].slice(0, MAX_JUNCTIONS);
}
