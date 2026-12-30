const KM_PER_DEGREE = 111.2;

/** Longitude first, as in the data file. */
export type Point = readonly [number, number];

export function distanceKm([lonA, latA]: Point, [lonB, latB]: Point): number {
  const x = (lonA - lonB) * Math.cos((((latA + latB) / 2) * Math.PI) / 180);
  return Math.hypot(x, latA - latB) * KM_PER_DEGREE;
}
