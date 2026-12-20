import type { PlaceV1 } from "./regionsV1";
import { PLACES_V1 } from "./regionsV1";

export const PILOT_TWIN_OF: Record<string, string> = { OS: "jap-osaka", NT: "vie-nhatrang", HK: "hon-hongkong", DN: "vie-danang", PQ: "vie-phuquoc" };
export const isPendingDining = (place: PlaceV1) => place.dining?.mapRecord?.status === "pending";
export const pendingDiningLast = (a: PlaceV1, b: PlaceV1) => Number(isPendingDining(a)) - Number(isPendingDining(b));

export function isMealPlace(p: PlaceV1): boolean {
  return p.tags.includes("로컬푸드") || p.tags.includes("카페·디저트") || /레스토랑|식당|씨푸드|Restaurant|Seafood/i.test(p.name + p.en);
}

// Existing pilot Macau records are optional cross-border day-trip references, not Hong Kong sights.
const MACAU_IDS=new Set(["hk-senado","hk-venetian","hk-macautower"]);
export const MACAU_DAY_TRIP_PLACES=PLACES_V1.filter(p=>p.region==="HK"&&MACAU_IDS.has(p.id));
