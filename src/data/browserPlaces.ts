import type { PLACE_ATTRS as Source } from "./placeAttrs";
import type { PlaceV1 } from "./regionsV1";

export const PLACE_ATTRS: typeof Source = {};
export const ALL_PLACES: PlaceV1[] = [];

export const regions = new Map<string, PlaceV1[]>();
export const placesById = new Map<string, PlaceV1>();

export function installRegion(id: string, rows: PlaceV1[]) {
  if (regions.has(id)) return;
  regions.set(id, rows);
  for (const p of rows) {
    ALL_PLACES.push(p);
    if (!placesById.has(p.id)) placesById.set(p.id, p);
  }
}
