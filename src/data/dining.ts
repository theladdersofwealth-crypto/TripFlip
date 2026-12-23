import catalog from "../../public/dining/catalog.json";
import verifiedDining from "./verifiedDining.json";
import pendingDining from "./pendingDining.json";
import diningCoordinates from "./diningCoordinates.json";
import type { PlaceV1 } from "./regionsV1";

export const DINING_CATALOG = catalog;
export { isPendingDining, pendingDiningLast } from "./placeRules";
/** 공개 가이드 분류 보정(2026-12-23): 커피·젤라토·빵집은 카페로 본다. */
const GUIDE_CAFE_IDS = new Set(["wv-1c5c0acc904db28cda", "wv-d8808da466e0463c3d", "wv-3c6d366e5f9415e9b5"]);
/** 식사 칸 자동 배치에서 빼는 공개 가이드 항목: 슈퍼마켓·상가 건물(직접 선택은 가능). */
export const GUIDE_NOT_MEAL_IDS: ReadonlySet<string> = new Set(["wv-f4a6ab84031ad76be0", "wv-834a0d609b348077c8"]);
/**
 * 미쉐린 가이드 홍콩·마카오 스타 레스토랑(고가). 어린 자녀 동반 일정에는 자동 배치하지 않는다.
 * 근거: https://guide.michelin.com/hk/en/article/michelin-guide-ceremony/hong-kong-and-macau-full-selection-release-2026
 */
export const GUIDE_FINE_DINING_IDS: ReadonlySet<string> = new Set(["wv-6ea6ff61c8aee645e7", "wv-2fa706f9c96eff55cd"]);
/** 공개 가이드의 상호·위치만 사용한다. 영업·품질·가족 편의시설을 추정해 채우지 않는다. */
export const DINING_PLACES: PlaceV1[] = catalog.places.map((row) => ({
  id: row.id, region: row.region, name: row.name, en: row.name,
  concepts: ["미식"], tags: row.kind === "cafe" || GUIDE_CAFE_IDS.has(row.id) ? ["카페·디저트"] : ["로컬푸드"],
  travel: row.lat == null ? "위치 확인 필요" : "거점에서 직선거리 기준", penalty: 0, grade: null,
  ...(row.lat == null || row.lon == null ? {} : { lat: row.lat, lon: row.lon }),
  dining: { kind: (GUIDE_CAFE_IDS.has(row.id) ? "cafe" : row.kind) as "restaurant" | "cafe", styles: row.styles, cuisine: row.cuisine, address: row.address,
    source: row.source, sourceUrl: row.sourceUrl, checkedAt: row.checkedAt, license: row.license, website: row.website },
}));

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
