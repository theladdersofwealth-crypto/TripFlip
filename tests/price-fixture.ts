import type { LiveSummary } from "../src/lib/livePrices";

export function freshNhaTrang(flightDates?: LiveSummary["flightDates"]): LiveSummary {
  const now = new Date().toISOString();
  const hotels: LiveSummary["hotels"] = { NT: [30,40,50,60,70].map(usd => [usd, 1, String(usd)]) };
  return {
    v: 2, flightMode: "nonstop", updatedAt: now, windowDays: 14,
    days: { flight: 1, hotel: 1 }, counts: { flightSnapshots: 1, hotelBatches: 1 },
    flights: { NHA: { "2027-01": [300000, 1] } }, hotels, flightDates,
    observed: Object.fromEntries(["NHA|2027-01", ...Object.keys(flightDates?.NHA ?? {}).map(pair => "NHA|" + pair),
      ...hotels.NT.map(row => "NT|" + row[2])].map(key => [key, now])),
  };
}
