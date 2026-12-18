// Generate a CDN-independent reference from a verified collector raw snapshot.
import { readFile, writeFile } from "node:fs/promises";
import { buildSummary, mergeFlightAgg } from "../workers/collector/src/summary.js";
const raw = JSON.parse(await readFile(process.argv[2], "utf8"));
const date = new Date(raw.collectedAt);
if (!Number.isFinite(+date) || raw.origin !== "ICN" || raw.currency !== "KRW") throw new Error("Expected an ICN/KRW collection snapshot");
const { flights, flightDates } = buildSummary([mergeFlightAgg(null, raw)], [], date);
if (!Object.keys(flights).length) throw new Error("No verified nonstop round trips");
await writeFile(new URL("../src/data/directFlightReference.json", import.meta.url), JSON.stringify({ collectedAt: raw.collectedAt, flights, ...(Object.keys(flightDates).length ? { dates: flightDates } : {}) }) + "\n");
console.log(Object.keys(flights).length, "verified nonstop destinations");
