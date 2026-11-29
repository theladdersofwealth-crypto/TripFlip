export function flightCollectionScope(now: Date): {
  worldMonths: string[];
  routes: { airport: string; name: string; months: string[] }[];
};
