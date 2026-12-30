import { normalize } from '../search/text.ts';
import { townNamed } from './names.ts';
import type { Town } from './towns.ts';

type Landmarks = ReadonlyArray<readonly [landmark: string, town: string]>;

/** Junctions everybody knows by a name that no town has. */
const NEAR: Landmarks = [
  ['צומת גולני', 'טבריה'],
  ['צלמון', 'כרמיאל'],
  ['עין הנציב', 'בית שאן'],
  ['שער הנגב', 'שדרות'],
  ['יד מרדכי', 'אשקלון'],
  ['צומת יגור', 'חיפה'],
  ['בית ליד', 'נתניה'],
  ['לטרון', 'מודיעין'],
  ['צומת מגידו', 'עפולה'],
  ['צומת להבים', 'באר שבע'],
  ['גלילות', 'רמת השרון'],
  ['צומת הגומא', 'קרית שמונה'],
  ['מחלף שורש', 'מבשרת ציון'],
];
const INSIDE: Landmarks = [
  ['צומת נמיר', 'תל אביב'],
  ['צק פוסט', 'חיפה'],
];

function find(landmarks: Landmarks, place: string): Town | null {
  const text = ` ${normalize(place)} `;
  const match = landmarks.find(([landmark]) => text.includes(` ${normalize(landmark)} `));
  return match ? townNamed(match[1]) : null;
}

export function townByLandmark(place: string): { town: Town; isNear: boolean } | null {
  const inside = find(INSIDE, place);
  if (inside) return { town: inside, isNear: false };
  const near = find(NEAR, place);
  return near ? { town: near, isNear: true } : null;
}
