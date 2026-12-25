// Build and Node consumers assemble the same places, independent of planner import order.
import type { PlaceV1 } from "./regionsV1";
import { PLACES_V1 } from "./regionsV1";
import { WORLD_PLACES } from "./worldV1";
import { applyWikiBoost } from "./wikiBoost";
import { applyGradeFix } from "./gradeFixes";
import { applyApprovedFacts } from "./approvedCatalog";
import { CHECKED_SUPPLEMENTAL_SIGHTS } from "./checkedPlaceCoordinates";
import { EXTRA_PLACE_ATTRS, EXTRA_SIGHTS } from "./extraSights";
import { NHATRANG_SUPPLEMENT, NHATRANG_SUPPLEMENT_ATTRS } from "./nhatrangSupplement";
import { LANDMARK_ADDITIONS, LANDMARK_ADDITION_ATTRS } from "./landmarkAdditions";
import { DINING_PLACES, GUIDE_OPEN_PLACES, MAP_ONLY_PLACES, withMapDining } from "./dining";
import { PLACE_ATTRS } from "./placeAttrs";
import { withConcepts } from "./placeConcepts";
import { MACAU_DAY_TRIP_PLACES, PILOT_TWIN_OF } from "./placeRules";
import { isExcludedPlace } from "./placeExclusions";

// 시범 권역은 손으로 넣은 장소(PLACES_V1)가 기본이고, 전세계 데이터의 같은 권역 장소 중 이름이 겹치지 않는 곳을 더한다
const PILOT_OF = Object.fromEntries(Object.entries(PILOT_TWIN_OF).map(([k, v]) => [v, k]));
const pilotKeys = new Set(PLACES_V1.map((p) => `${p.region}|${p.en.toLowerCase()}`));
export const ALL_PLACES: PlaceV1[] = withMapDining([
  ...PLACES_V1,
  ...WORLD_PLACES.flatMap((p) => {
    const pilot = PILOT_OF[p.region];
    if (!pilot) return [p];
    if (pilotKeys.has(`${pilot}|${p.en.toLowerCase()}`)) return [];
    if (PLACES_V1.some((q) => q.region === pilot && (q.name.startsWith(p.name) || p.name.startsWith(q.name)))) return [];
    return [{ ...p, region: pilot }];
  }),
  ...DINING_PLACES,
  ...GUIDE_OPEN_PLACES,
  ...MAP_ONLY_PLACES,
]).map(withConcepts).map(applyApprovedFacts).map(applyWikiBoost).map(applyGradeFix).filter(p=>!MACAU_DAY_TRIP_PLACES.some((m) => m.id === p.id) && !isExcludedPlace(p));

const TAIPEI_ROUTE: PlaceV1 = {
  id: "tai-taipei-yehliu-shifen-jinguashi-jiufen", region: "tai-taipei",
  name: "예스진지 택시투어: 예류 → 스펀 → 진과스 → 지우펀", en: "Yehliu Shifen Jinguashi Jiufen private car day tour",
  concepts: ["관광"], tags: ["자연경관", "체험"], travel: "차량 이동이 포함된 종일 코스",
  penalty: 0, grade: null,
};

Object.assign(PLACE_ATTRS, EXTRA_PLACE_ATTRS, NHATRANG_SUPPLEMENT_ATTRS, LANDMARK_ADDITION_ATTRS, { [TAIPEI_ROUTE.id]: ["종일", 480, "상"] });
ALL_PLACES.push(...[...EXTRA_SIGHTS, ...CHECKED_SUPPLEMENTAL_SIGHTS, ...NHATRANG_SUPPLEMENT, ...LANDMARK_ADDITIONS, TAIPEI_ROUTE].filter((p) => !isExcludedPlace(p)).map(withConcepts));
