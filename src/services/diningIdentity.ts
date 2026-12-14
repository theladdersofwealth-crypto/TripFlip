import type { PlaceV1 } from "@/data/regionsV1";

const normalize = (s?: string | null) => (s ?? "").normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const identityCache = new WeakMap<PlaceV1, { names: Set<string>; address: string; area: string }>();
function identity(p: PlaceV1) {
  let found = identityCache.get(p);
  if (!found) {
    const names = p.dining?.mapRecord;
    found = {
      names: new Set([p.name, p.en, names?.nameLocal, names?.nameEn, names?.nameKo].map(normalize).filter(Boolean)),
      address: normalize(p.dining?.address),
      area: normalize(names?.area),
    };
    identityCache.set(p, found);
  }
  return found;
}

/** Compare venue aliases, but never collapse a chain's separate branches on name alone
 * when branch evidence (address, distance, or area) separates them. */
export function sameDiningVenue(a: PlaceV1, b: PlaceV1) {
  if (a.id === b.id) return true;
  if (a.region !== b.region) return false;
  const x = identity(a), y = identity(b);
  if (![...x.names].some(name => y.names.has(name))) return false;
  if (x.address && y.address) return x.address === y.address;
  const coords = [a.lat, a.lon, b.lat, b.lon];
  if (coords.every((v): v is number => typeof v === "number" && Number.isFinite(v))) {
    const [alat, alon, blat, blon] = coords;
    const north = (alat - blat) * 111.2;
    const east = (alon - blon) * 111.2 * Math.cos((alat + blat) * Math.PI / 360);
    return Math.hypot(north, east) <= 0.25;
  }
  // Unpinned aliases are safe to combine only with matching branch-level location evidence.
  return !!x.area && x.area === y.area;
}
