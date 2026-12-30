import type { BlockEvent } from '../../shared/event.ts';
import { withoutPrefixes, wordsOf } from '../search/text.ts';
import { townByLandmark } from './landmarks.ts';
import { LONGEST_NAME_WORDS, isCommonWord, townNamed } from './names.ts';
import { nearestTowns } from './nearest.ts';
import type { RegionId, Town } from './towns.ts';

export interface Whereabouts {
  town: string | null;
  region: RegionId | null;
  coords: readonly [number, number] | null;
  /** The event is outside the town, which is only the closest one. */
  isNear: boolean;
}

const MAX_KM_TO_TOWN = 20;
const UNKNOWN: Whereabouts = { town: null, region: null, coords: null, isNear: false };

const inTown = (town: Town): Whereabouts => ({ town: town.name, region: town.region, coords: town.coords, isNear: false });

/** Short forms such as "ראשון" mean something else inside an address, so only full names count. */
function townInPlace(place: string): Town | null {
  const words = wordsOf(place);
  for (let size = LONGEST_NAME_WORDS; size > 0; size -= 1) {
    for (let start = 0; start + size <= words.length; start += 1) {
      const phrase = words.slice(start, start + size).join(' ');
      const town = withoutPrefixes(phrase).map(townNamed).find((found) => found !== null);
      const isShortForm = size === 1 && town?.name.includes(' ') && town.name !== 'מבשרת ציון';
      if (town && !isCommonWord(town) && !isShortForm) return town;
    }
  }
  return null;
}

export function locate(event: Pick<BlockEvent, 'city' | 'place' | 'coords'>): Whereabouts {
  const known = event.city ? townNamed(event.city) : townInPlace(event.place);
  if (known) return inTown(known);
  const closest = event.coords ? nearestTowns(event.coords, 1)[0] : undefined;
  const isClose = closest !== undefined && closest.km <= MAX_KM_TO_TOWN;
  if (event.city) {
    return { town: event.city, region: isClose ? closest.region : null, coords: event.coords, isNear: false };
  }
  if (isClose) return { ...inTown(closest), isNear: true };
  const landmark = townByLandmark(event.place);
  return landmark ? { ...inTown(landmark.town), isNear: landmark.isNear } : UNKNOWN;
}

/** Without an exact position the event is shown on its town, never on a town it is only close to. */
export function withTownPin(event: BlockEvent): BlockEvent {
  if (event.coords) return event;
  const { coords, isNear } = locate(event);
  return coords && !isNear ? { ...event, coords: [...coords], coordsPrecision: 'city' } : event;
}
