import type { PlaceV1, Concept } from "./regionsV1";
import { applyCheckedPlaceCoordinates } from "./checkedPlaceCoordinates";
import { isMealPlace } from "./placeRules";

// 컨셉 태그가 관광 위주로 빈약해서, 장소 태그로 빠진 컨셉을 보충한다 (예: 쇼핑몰·시장 → 쇼핑)
const TAG_CONCEPT: Record<string, Concept[]> = {
  "쇼핑몰·아웃렛": ["쇼핑"], 시장: ["쇼핑", "미식"], "야경·야시장": ["쇼핑"], 핫플: ["쇼핑"],
  로컬푸드: ["미식"], "카페·디저트": ["미식"],
  "해변·섬": ["휴양"], 온천: ["휴양"], "마사지·스파": ["휴양"],
  체험: ["액티비티"], 테마파크: ["액티비티"], 해양: ["액티비티"], "트레킹·하이킹": ["액티비티"], 스키: ["액티비티"], 골프: ["액티비티"],
};
/** 복합 태그에서 실제 시장/음식점만 미식으로 보강. 기존 명시 컨셉과 쇼핑 분류는 유지한다. */
export function withConcepts(p: PlaceV1): PlaceV1 {
  p = applyCheckedPlaceCoordinates(p);
  const inferred = p.tags.flatMap((t) => TAG_CONCEPT[t] ?? []);
  const ambiguous = p.tags.includes("야경·야시장") || p.tags.includes("핫플");
  const namedMarket = /야시장|나이트\s*마켓|\bnight[\s-]*market\b|어시장|\bfish\s+market\b/i.test(p.name + " " + p.en);
  if (ambiguous && (namedMarket || isMealPlace(p))) inferred.push("미식");
  const add = inferred.filter((c) => !p.concepts.includes(c));
  return add.length ? { ...p, concepts: [...p.concepts, ...new Set(add)] } : p;
}
