// 식사 칸 표시용 가벼운 판별·안내 자료. 큰 식당 JSON을 import하지 않아 화면 번들에 들어가도 된다.
import type { PlaceV1 } from "./regionsV1";
import { REGION_MEAL_NOTES } from "./regionMealNotes";
import guideDining from "./guideDining.json";

/** 식사 칸 자동 배치에서 빼는 공개 가이드 항목: 슈퍼마켓·상가 건물(직접 선택은 가능). */
export const GUIDE_NOT_MEAL_IDS: ReadonlySet<string> = new Set(["wv-f4a6ab84031ad76be0", "wv-834a0d609b348077c8"]);
/**
 * 미쉐린 가이드 홍콩·마카오 스타 레스토랑(고가). 어린 자녀 동반 일정에는 자동 배치하지 않는다.
 * 근거: https://guide.michelin.com/hk/en/article/michelin-guide-ceremony/hong-kong-and-macau-full-selection-release-2026
 */
export const GUIDE_FINE_DINING_IDS: ReadonlySet<string> = new Set(["wv-6ea6ff61c8aee645e7", "wv-2fa706f9c96eff55cd",
  // 위키보이지 "Splurge"(고가) 구역에 실린 식당
  ...(guideDining as unknown[][]).filter((row) => row[6] === "고").map((row) => "wvo-" + row[0])]);

/** 지도 등록 식당(Overture Maps 영업 중, 맛·평판 근거 없음)의 출처 표기. 자료는 dining.ts의 MAP_ONLY_PLACES(권역별 장소 파일로 내려감). */
export const MAP_ONLY_SOURCE = "지도 등록 식당 · Overture Maps";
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
