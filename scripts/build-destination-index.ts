import { travelAreaOf } from "@/data/travelAreas";
import { createHash } from "node:crypto";
import { WORLD_REGIONS, WORLD_PLACES } from "@/data/worldV1";
import { APPROVED_RECORDS } from "@/data/approvedCatalog";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import PLACE_PHOTOS from "@/data/placePhotos.json";
// 목적지 직접 선택용 정적 색인을 만든다(빌드·개발 서버 시작 전 실행).
//   public/search/destinations.json        권역 358곳(시범 5곳과 세계 권역 중복 제거)
//   public/search/destination-places.json  등록 장소 이름 → 권역(미지원 도시의 '근처 권역' 안내용)
// 앱 자료에 있는 값과 널리 쓰는 줄임말·표기 차이(src/data/destinationAliases.ts)만 쓴다. 공항을 손으로 지어내지 않는다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_PLACES, ALL_REGIONS, PILOT_TWIN_OF, isMealPlace } from "@/services/regionScore";
import { buildDestinationIndex, type DestinationPlaceRow } from "@/lib/destinationSearch";
import { DESTINATION_ALIASES } from "@/data/destinationAliases";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const world = JSON.parse(readFileSync(join(root, "scripts/world-regions.json"), "utf8")) as { id: string; country: string; countryEn?: string; name: string; query?: string }[];

const countryEn: Record<string, string> = {};
for (const w of world) if (w.countryEn && !countryEn[w.country]) countryEn[w.country] = w.countryEn;
const aliases: Record<string, string[]> = {};
const worldById = new Map(world.map((w) => [w.id, w]));
for (const r of ALL_REGIONS) {
  const w = worldById.get(PILOT_TWIN_OF[r.id] ?? r.id);
  const city = w?.query?.split(",")[0]?.trim();
  const list = [...(city ? [city] : []), ...(DESTINATION_ALIASES[r.id] ?? [])];
  if (list.length) aliases[r.id] = list;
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

// Emit the same normalized places and attributes used by the scoring engine.
const folder = join(out, "places");
mkdirSync(folder, { recursive: true });
const byRegion = new Map<string, typeof ALL_PLACES>();
for (const place of ALL_PLACES) {
  const group = byRegion.get(place.region);
  if (group) group.push(place);
  else byRegion.set(place.region, [place]);
}
const scopes = new Map<string, string[]>([["all", [...ids]]]);
for (const region of ALL_REGIONS) {
  scopes.set(region.id, [region.id]);
  const area = travelAreaOf(region.country);
  if (area) {
    const key = "area-" + area;
    scopes.set(key, [...(scopes.get(key) ?? []), region.id]);
  }
}
const version = createHash("sha256").update(JSON.stringify([ALL_PLACES, PLACE_ATTRS, [...scopes], PLACE_PHOTOS])).digest("hex").slice(0, 16);
for (const [id, regionIds] of scopes) {
  const groups = Object.fromEntries(regionIds.map(key => [key, byRegion.get(key) ?? []]));
  const rows = Object.values(groups).flat();
  const attrs = Object.fromEntries(rows.filter(p => PLACE_ATTRS[p.id]).map(p => [p.id, PLACE_ATTRS[p.id]]));
  writeFileSync(join(folder, id + ".json"), JSON.stringify({ version, id, groups, attrs }));
}

// 명소 사진 주소(scripts/photos/collect-place-photos.py로 미리 찾은 위키미디어 공용 사진)를 권역별로 나눠 둔다.
// 권역 화면에서 사진이 필요할 때만 받는다(전체·지역 묶음 장소 파일은 가볍게 유지). 식당은 넣지 않는다.
const photoFolder = join(out, "photos");
mkdirSync(photoFolder, { recursive: true });
const photoMap = PLACE_PHOTOS as unknown as Record<string, [string, string, string, string]>;
let photoCount = 0;
for (const [region, rows] of byRegion) {
  const entries = rows.filter(p => !p.dining && photoMap[p.id]).map(p => [p.id, photoMap[p.id]] as const);
  if (!entries.length) continue;
  photoCount += entries.length;
  writeFileSync(join(photoFolder, region + ".json"), JSON.stringify(Object.fromEntries(entries)));
}
console.log(`place photos: ${photoCount} places`);

// The browser needs legacy names only for exact approved aliases.
const aliasesInUse = new Set(APPROVED_RECORDS.flatMap(r => [r.id, ...r.aliases]));
const generated = join(root, "data/generated/client");
mkdirSync(generated, { recursive: true });
const legacy = WORLD_PLACES.filter(p => aliasesInUse.has(p.id));
writeFileSync(join(generated, "world.js"),
  "export const WORLD_REGIONS = " + JSON.stringify(WORLD_REGIONS) +
  ";export const WORLD_PLACES = " + JSON.stringify(legacy) + ";");
writeFileSync(join(generated, "version.json"), JSON.stringify({ version }));
