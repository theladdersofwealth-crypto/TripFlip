// 목적지 직접 선택용 정적 색인을 만든다(빌드·개발 서버 시작 전 실행).
//   public/search/destinations.json        권역 358곳(시범 5곳과 세계 권역 중복 제거)
//   public/search/destination-places.json  등록 장소 이름 → 권역(미지원 도시의 '근처 권역' 안내용)
// 앱 자료에 있는 값만 쓴다. 별칭·공항을 손으로 지어내지 않는다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_PLACES, ALL_REGIONS, PILOT_TWIN_OF, isMealPlace } from "@/services/regionScore";
import { buildDestinationIndex, type DestinationPlaceRow } from "@/lib/destinationSearch";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const world = JSON.parse(readFileSync(join(root, "scripts/world-regions.json"), "utf8")) as { id: string; country: string; countryEn?: string; name: string; query?: string }[];

const countryEn: Record<string, string> = {};
for (const w of world) if (w.countryEn && !countryEn[w.country]) countryEn[w.country] = w.countryEn;
const aliases: Record<string, string[]> = {};
const worldById = new Map(world.map((w) => [w.id, w]));
for (const r of ALL_REGIONS) {
  const w = worldById.get(PILOT_TWIN_OF[r.id] ?? r.id);
  const city = w?.query?.split(",")[0]?.trim();
  if (city) aliases[r.id] = [city];
}

const index = buildDestinationIndex(ALL_REGIONS, countryEn, aliases);
const ids = new Set(index.entries.map((e) => e.id));
if (ids.size !== index.entries.length) throw new Error("duplicate region id in destination index");

const seen = new Set<string>();
const places: DestinationPlaceRow[] = [];
for (const p of ALL_PLACES) {
  if (!ids.has(p.region) || isMealPlace(p) || p.dining) continue;
  const k = `${p.region}|${p.name}`;
  if (seen.has(k)) continue;
  seen.add(k);
  places.push([p.name, p.en ?? "", p.region]);
}

const out = join(root, "public/search");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "destinations.json"), JSON.stringify(index));
writeFileSync(join(out, "destination-places.json"), JSON.stringify({ version: index.version, rows: places }));
console.log(`destination index: ${index.entries.length} regions, ${places.length} places`);
