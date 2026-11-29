// Keep the 36 existing requests and add at most eight targeted queries per run.
const BASE_MONTHS = 6;
const TARGET_MONTHS = 8;
export const PILOT_DESTINATIONS = Object.freeze({
  HKG: "홍콩", KIX: "오사카", DAD: "다낭", CXR: "나트랑", PQC: "푸꾸옥",
});
const EUROPE = [
  ["PRG", "프라하"], ["BUD", "부다페스트"], ["FRA", "프랑크푸르트"],
];
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function departureMonths(now, count) {
  return Array.from({ length: count }, (_, i) => new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1),
  ).toISOString().slice(0, 7));
}

export function flightCollectionScope(now) {
  const worldMonths = departureMonths(now, BASE_MONTHS);
  // Absolute time slot, not hour-of-day modulo 3: each route is queried every 18 hours.
  const [airport, name] = EUROPE[Math.floor(+now / SIX_HOURS_MS) % EUROPE.length];
  const routes = Object.entries(PILOT_DESTINATIONS).map(([airport, name]) => ({
    airport, name, months: worldMonths,
  }));
  routes.push({ airport, name, months: departureMonths(now, TARGET_MONTHS) });
  return { worldMonths, routes };
}
