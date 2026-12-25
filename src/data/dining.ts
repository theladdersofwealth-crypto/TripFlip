import catalog from "../../public/dining/catalog.json";
import verifiedDining from "./verifiedDining.json";
import pendingDining from "./pendingDining.json";
import diningCoordinates from "./diningCoordinates.json";
import guideDining from "./guideDining.json";
import mapDining from "./mapDining.json";
import { REGION_MEAL_NOTES } from "./regionMealNotes";
import type { PlaceV1 } from "./regionsV1";

export const DINING_CATALOG = catalog;
type GuideRow = [string, string, string, "r" | "c", string[], string | null, "저" | "중" | "고" | null, number, number, string, number, string?];
export { isPendingDining, pendingDiningLast } from "./placeRules";
/** 공개 가이드 분류 보정(2026-12-23): 커피·젤라토·빵집은 카페로 본다. */
const GUIDE_CAFE_IDS = new Set(["wv-1c5c0acc904db28cda", "wv-d8808da466e0463c3d", "wv-3c6d366e5f9415e9b5"]);
/** 식사 칸 자동 배치에서 빼는 공개 가이드 항목: 슈퍼마켓·상가 건물(직접 선택은 가능). */
export const GUIDE_NOT_MEAL_IDS: ReadonlySet<string> = new Set(["wv-f4a6ab84031ad76be0", "wv-834a0d609b348077c8"]);
/**
 * 미쉐린 가이드 홍콩·마카오 스타 레스토랑(고가). 어린 자녀 동반 일정에는 자동 배치하지 않는다.
 * 근거: https://guide.michelin.com/hk/en/article/michelin-guide-ceremony/hong-kong-and-macau-full-selection-release-2026
 */
export const GUIDE_FINE_DINING_IDS: ReadonlySet<string> = new Set(["wv-6ea6ff61c8aee645e7", "wv-2fa706f9c96eff55cd",
  // 위키보이지 "Splurge"(고가) 구역에 실린 식당
  ...(guideDining as GuideRow[]).filter((row) => row[6] === "고").map((row) => "wvo-" + row[0])]);
/** 공개 가이드의 상호·위치만 사용한다. 영업·품질·가족 편의시설을 추정해 채우지 않는다. */
export const DINING_PLACES: PlaceV1[] = catalog.places.map((row) => ({
  id: row.id, region: row.region, name: row.name, en: row.name,
  concepts: ["미식"], tags: row.kind === "cafe" || GUIDE_CAFE_IDS.has(row.id) ? ["카페·디저트"] : ["로컬푸드"],
  travel: row.lat == null ? "위치 확인 필요" : "거점에서 직선거리 기준", penalty: 0, grade: null,
  ...(row.lat == null || row.lon == null ? {} : { lat: row.lat, lon: row.lon }),
  dining: { kind: (GUIDE_CAFE_IDS.has(row.id) ? "cafe" : row.kind) as "restaurant" | "cafe", styles: row.styles, cuisine: row.cuisine, address: row.address,
    source: row.source, sourceUrl: row.sourceUrl, checkedAt: row.checkedAt, license: row.license, website: row.website },
}));

/**
 * 위키보이지 도시·구역 문서 "Eat" 항목 중 Overture Maps 장소 자료(2026-12-16.0)에서 같은 이름이
 * 가이드 위치 300m 안(좌표 없는 항목은 권역 안 한 곳)에 영업 중으로 있는 곳만(2026-12-24, src/data/guideDining.json).
 * 좌표는 Overture 위치. 평점·후기·영업시간·가족 편의시설은 넣지 않는다. 기준: docs/guide-dining.md
 */
/** [id 뒷부분, 권역, 이름, r=식당·c=카페, 스타일, 음식 종류, 가이드 가격대, 위도, 경도, 위키보이지 문서, 판 번호, 언어판(12/25 추가분부터, 없으면 12/24 영문판)]. 출처 상세는 data/imports/sources/guide-dining/provenance.json */
export const GUIDE_OPEN_PLACES: PlaceV1[] = (guideDining as GuideRow[]).map(([id, region, name, k, styles, cuisine, , lat, lon, title, oldid, lang]) => ({
  id: "wvo-" + id, region, name, en: name,
  concepts: ["미식"], tags: k === "c" ? ["카페·디저트"] : ["로컬푸드"],
  travel: "거점에서 직선거리 기준", penalty: 0, grade: null, lat, lon,
  dining: { kind: k === "c" ? "cafe" : "restaurant", styles, cuisine, address: null, source: "Wikivoyage · Overture Maps 영업 확인",
    sourceUrl: `https://${lang ?? "en"}.wikivoyage.org/w/index.php?` + new URLSearchParams({ title, oldid: String(oldid) }).toString(),
    checkedAt: lang ? "2026-12-25" : "2026-12-24", license: "CC-BY-SA-4.0", website: null },
}));

/**
 * 지도 등록 식당(2026-12-25, 형님 결정): 가이드 식당이 모자란 인기 권역의 명소 1.5km 안에서
 * Overture Maps places 2026-12-16.0에 영업 중·신뢰도 0.8 이상으로 등록된 식당. 맛·평판 근거는 없어
 * 화면에 "지도 등록 식당"으로 표시하고, 일정에서는 가이드·확인 식당이 없을 때만 넣는다. 미식 점수에는 넣지 않는다.
 * [Overture ID, 권역, 이름, 스타일, 음식 종류(Overture 분류), 위도, 경도]. 기준: docs/guide-dining.md 4차
 */
type MapRow = [string, string, string, string[], string | null, number, number];
export const MAP_ONLY_SOURCE = "지도 등록 식당 · Overture Maps";
export const MAP_ONLY_PLACES: PlaceV1[] = (mapDining as MapRow[]).map(([id, region, name, styles, cuisine, lat, lon]) => ({
  id: "ovm-" + id, region, name, en: name,
  concepts: ["미식"], tags: ["로컬푸드"],
  travel: "거점에서 직선거리 기준", penalty: 0, grade: null, lat, lon,
  dining: { kind: "restaurant", styles, cuisine, address: null, source: MAP_ONLY_SOURCE,
    sourceUrl: "https://docs.overturemaps.org/attribution/", checkedAt: "2026-12-25", license: "Overture Maps 출처별 라이선스", website: null },
}));
export const isMapOnlyDining = (p: PlaceV1 | undefined): boolean => p?.dining?.source === MAP_ONLY_SOURCE;


/** 식당 자료가 없는 권역의 식사 칸 안내(현지에서 실제로 먹는 방법, 출처 문서 그대로). 장소 목록에는 넣지 않고 식사 칸에만 쓴다. */
export const MEAL_NOTE_PREFIX = "mealnote-";
export const MEAL_NOTE_PLACES: ReadonlyMap<string, PlaceV1> = new Map(Object.entries(REGION_MEAL_NOTES).map(([region, note]) => {
  const id = MEAL_NOTE_PREFIX + region;
  return [id, {
    id, region, name: note.text, en: note.text, concepts: ["미식"], tags: ["로컬푸드"],
    travel: "현지 식사 안내", penalty: 0, grade: null,
    dining: { kind: "restaurant", styles: [], cuisine: null, address: null, source: "현지 식사 안내 · Wikivoyage",
      sourceUrl: note.sources[0] ?? null, checkedAt: "2026-12-25", license: "CC-BY-SA-4.0", website: null },
  } satisfies PlaceV1];
}));
export const isMealNote = (p: PlaceV1 | undefined): boolean => !!p?.id.startsWith(MEAL_NOTE_PREFIX);

export function withMapDining(places: PlaceV1[]): PlaceV1[] {
  const merged = [...places];
  const indexById = new Map(places.map((place, index) => [place.id, index]));
  const rows = [
    ...verifiedDining.map((row) => ({ ...row, status: "confirmed" as const })),
    ...pendingDining.map((row) => ({ ...row, status: "pending" as const })),
  ];
  for (const row of rows) {
    const publicSource = "verification" in row && row.verification === "public-source";
    const index = indexById.get(row.id);
    const existing = index == null ? undefined : merged[index];
    const kind = row.kind === "cafe" ? "cafe" : "restaurant";
    // 한글 이름이 없으면 현지 문자(한자·가나 등) 대신 영문 이름을 보여 준다. 원문은 mapRecord.nameLocal에 남는다.
    const name = row.nameKo ?? row.nameEn ?? row.nameLocal;
    const place: PlaceV1 = existing ?? {
      id: row.id, region: row.region, name, en: row.nameEn,
      concepts: ["미식"], tags: [kind === "cafe" ? "카페·디저트" : "로컬푸드"],
      travel: "위치 확인 필요", penalty: 0, grade: null,
    };
    // 기존 시장의 관광 분류와 저장된 장소 ID, 좌표 및 등급은 유지한다.
    const guide = place.dining;
    const updated: PlaceV1 = {
      ...place,
      dining: {
        kind, styles: row.styles, cuisine: row.cuisine, address: null,
        source: row.status === "confirmed" ? (publicSource ? "공개 출처 확인 자료" : "구글 지도 존재·영업 확인 자료") : "구글 지도 확인 중 자료",
        sourceUrl: row.sourceUrl,
        checkedAt: row.checkedAt, license: null, website: null,
        mapRecord: {
          status: row.status,
          ...(publicSource && { verification: "public-source" as const }),
          nameLocal: row.nameLocal, nameEn: row.nameEn, nameKo: row.nameKo,
          area: row.area ?? null,
          signature: row.signature, priceLevel: row.priceLevel,
          confidence: row.confidence ?? null,
          ...(guide?.sourceUrl && guide.license ? {
            guideSource: { name: guide.source, url: guide.sourceUrl, license: guide.license, checkedAt: guide.checkedAt },
          } : {}),
        },
      },
    };
    // 좌표가 없던 검증 식당: Overture Maps 장소 자료에서 이름·권역이 맞는 한 곳만 찾은 좌표(diningCoordinates.json).
    const point = (diningCoordinates as unknown as Record<string, [number, number, string, string]>)[row.id];
    if (point && updated.lat == null) Object.assign(updated, { lat: point[0], lon: point[1], travel: "거점에서 직선거리 기준" });
    if (index == null) merged.push(updated);
    else merged[index] = updated;
  }
  return merged;
}
