export const PRIORITY_ROUTES: readonly (readonly [string, string])[];
export function flightCollectionScope(now: Date): {
  worldMonths: string[];
  routes: { airport: string; name: string; months: string[] }[];
  slot: number;
  slotCount: number;
};
