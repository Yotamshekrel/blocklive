import { distanceKm, type Point } from '../../shared/distance.ts';
import { TOWNS, type Town } from './towns.ts';

export interface TownDistance extends Town {
  km: number;
}

export function nearestTowns(point: Point, limit: number, towns: readonly Town[] = TOWNS): TownDistance[] {
  return towns
    .map((town) => ({ ...town, km: distanceKm(point, town.coords) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}
