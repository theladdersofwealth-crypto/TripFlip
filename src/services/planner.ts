// 나트랑 가족 플래너 구조를 전 권역에 옮긴 일정판.
// 일자별 오전·점심·오후·저녁 칸, 칸마다 후보 점수순, 고정·재최적화.
// 점수는 실측이 아니라 등급·동행 적합·이동·날씨·컨디션으로 낸 추정값이다.
import { familyDiningPrice } from "@/services/diningScore";
import { hasYoungChild } from "@/lib/travelParty";
import { CONCEPTS } from "@/data/regionsV1";
import { isPendingDining, pendingDiningLast } from "@/data/placeRules";
import { GUIDE_FINE_DINING_IDS, GUIDE_NOT_MEAL_IDS, MEAL_NOTE_PLACES, MEAL_NOTE_PREFIX, isMapOnlyDining } from "@/data/diningFlags";
import savedDiningLookup from "@/data/savedDiningLookup.json";
import type { Concept, PlaceV1, WeatherJudge } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import { NIGHT_ONLY_IDS, isDawnOnly, placeSlot } from "@/data/placeTiming";
import { COURSE_CORE, COURSE_FLAGS } from "@/data/koreaCourses";
import { openOn } from "@/data/seasonal";
import { WORLD_REGIONS } from "@/data/worldV1";
import { WORLD_WEATHER } from "@/data/worldWeather";
import { verifiedRegionCenter } from "@/data/approvedCatalog";
import { indexedPlace, regionPlaces, MACAU_DAY_TRIP_PLACES, PILOT_TWIN_OF, admissionFor, judgeWeather, tripDays, weatherMonth } from "@/services/regionScore";
import type { Companion, RegionQuery } from "@/services/regionScore";
import { addDays, isNight, rainFit } from "@/services/itineraryV1";
import type { DayPlan } from "@/services/itineraryV1";
import { conceptWeight, coreInterests, dayVisitCapacity, membersOf, normalizeParty, placeFatigue, plannedVisitCount } from "@/lib/travelParty";
import { LANDMARK_ORDER } from "@/data/landmarkOrder";
import { SAME_SITE_GROUPS } from "@/data/sameSite";
import { wikiViewsK } from "@/data/wikiBoost";
import { sameDiningVenue } from "@/services/diningIdentity";
import { isSeaPlace, sightScore } from "@/services/placeScore";
import { kindCounter } from "@/services/visitKind";
import { dwellKind } from "@/services/dwell";
export { isSeaPlace };
import { ARRIVAL_READY_MIN, DAY_END_MIN, DEPARTURE_RETURN_BY_MIN, SIGHT_ROUTES, dayTripDistanceKm, hasCheckedPoint, isDayTripPlace, legMinutes, roundTripFeasible, routeMinutes, stayMinutes, travelMin, type Stop } from "@/services/travelTime";
import { km as kmBetween, pointOf, regionCenter } from "@/lib/geo";
import { withoutSearchFields } from "@/lib/destinationSearch";

export { SIGHT_ROUTES, travelMin };

export type SlotKey = "오전" | "점심" | "오후" | "저녁" | "야간" | "디저트";
export const SLOT_KEYS: SlotKey[] = ["오전", "점심", "오후", "저녁", "디저트", "야간"];
export type MealStyle = "any" | "local" | "asian" | "western" | "fastfood";
export const MEAL_STYLES: { value: MealStyle; label: string }[] = [{ value: "any", label: "종류 무관" }, { value: "local", label: "현지식" }, { value: "asian", label: "아시아식" }, { value: "western", label: "서양식" }, { value: "fastfood", label: "패스트푸드" }];
export type Condition = "보통" | "피곤" | "매우 피곤";
export type DayWeather = "맑음" | "비" | "강풍";

/** 장소가 아닌 칸 값 */
export const REST = "rest"; // 숙소 휴식
export const ARRIVE = "arrive"; // 도착·체크인
export const LEAVE = "leave"; // 공항 이동
/** 공항 이동(LEAVE)이 들어간 날인지. 비행 시각에 따라 오전·오후·저녁·야간 칸 중 하나에 들어간다. */
export const isLeaveDay = (d: Pick<BoardDay, "cells">) => (["오전", "오후", "저녁", "야간"] as const).some((k) => d.cells[k]?.v === LEAVE);

// ---------- 귀국일 비행 시각 (12/27) ----------
/** 가정: 비행기 출발 3시간 30분 전에 숙소를 나선다(공항 2시간 전 도착 + 공항까지 이동·여유 90분). 공항까지 실제 거리는 미확인. */
export const FLIGHT_LEAVE_BEFORE_MIN = 210;
const FLIGHT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** 귀국 비행 시각을 분으로(00~04시는 그날 밤 자정 넘은 비행이라 +24시간). 없거나 형식이 틀리면 null. */
export function returnFlightMin(order?: ScheduleOrder): number | null {
  const v = order?.returnFlight;
  if (!v || !FLIGHT_TIME.test(v)) return null;
  const m = Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  return m < 5 * 60 ? m + 24 * 60 : m;
}
/** 귀국일 숙소 출발(공항 이동) 시각(분). 비행 시각이 없으면 기존 가정(13:30). */
export function departureLeaveMin(order?: ScheduleOrder): number {
  const flight = returnFlightMin(order);
  return flight == null ? DEPARTURE_RETURN_BY_MIN : flight - FLIGHT_LEAVE_BEFORE_MIN;
}
/** 숙소 출발 시각 표시("20:40", 자정 넘으면 "새벽 00:10") */
export function leaveTimeLabel(order?: ScheduleOrder): string {
  const m = departureLeaveMin(order);
  const hhmm = `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return m >= 24 * 60 ? `새벽 ${hhmm}` : hhmm;
}
/** 귀국일 칸 모양: 숙소 출발 시각으로 어느 칸부터 공항 이동인지 정한다. */
export const LEAVE_LUNCH_MIN = 13 * 60 + 30; // 이때 이후 출발이면 점심을 먹고 간다
export const LEAVE_AFTERNOON_MIN = 16 * 60; // 이때 이후 출발이면 오후 관광까지
export const LEAVE_DINNER_MIN = 19 * 60 + 30; // 이때 이후 출발이면 저녁까지 먹고 간다
const LEAVE_MORNING_MIN = 11 * 60 + 30; // 이보다 이른 출발이면 오전 관광 없이 바로 공항
function shapeLeaveDay(d: BoardDay, leave: number) {
  const c = d.cells;
  (["오전", "점심", "오후", "저녁", "디저트", "야간"] as const).forEach((k) => { if (c[k]?.v === LEAVE) c[k] = { v: null, lock: false }; });
  const set = (k: SlotKey, cont = false) => { c[k] = { v: LEAVE, lock: true, ...(cont ? { cont: true } : {}) }; };
  if (leave >= LEAVE_DINNER_MIN) { set("야간"); return; }
  if (leave >= LEAVE_AFTERNOON_MIN) { set("저녁"); c["야간"] = { v: null, lock: false }; return; }
  set("오후"); set("저녁", true); c["야간"] = { v: null, lock: false };
  if (leave < LEAVE_LUNCH_MIN) set("점심", true);
  if (leave < LEAVE_MORNING_MIN) { c["오전"] = { v: LEAVE, lock: true, cont: true }; }
}
/** 8km 안에 식당이 없을 때 넓혀 찾는 거리(km). */
export const MEAL_FAR_KM = 30;
export const NEARBY_MEAL = "meal"; // 주변 식당 (식당 데이터 없음)
export const PARK_MEAL = "parkmeal"; // 테마파크 종일: 파크 안에서 식사
export const TRIP_MEAL = "tripmeal"; // 근교 당일치기: 현지에서 식사
const SPECIAL_STOP = new Set(["rest", "arrive", "leave", "meal", "parkmeal", "tripmeal"]);

/** cont = 종일 장소의 오후 이어짐. more = 같은 반나절에 이어서 들르는 장소(동선 순서, v 다음). 예전 저장 일정에는 없다. */
export interface Cell { v: string | null; lock: boolean; cont?: boolean; more?: string[] }
/** 반나절 칸에 들어간 관광지 ID(동선 순서). 특수 칸·종일 이어짐은 빈 목록. */
export function cellStops(c: Cell | undefined): string[] {
  if (!c?.v || c.cont || SPECIAL_STOP.has(c.v)) return [];
  return [c.v, ...(c.more ?? []).filter((id) => id && id !== c.v)];
}
export interface BoardDay { date: string; condition: Condition; weather: DayWeather; cells: Record<SlotKey, Cell>; mealStyle?: MealStyle; dessert?: boolean }
/** returnFlight: 귀국 비행기 현지 출발 시각 "HH:MM"(00~04시는 귀국일 밤 자정 넘은 비행으로 본다) */
export interface ScheduleOrder { themes?: [Concept, Concept?]; perDay?: RegionQuery["perDay"]; returnFlight?: string }
// 4: 하루 동선(한 칸 여러 곳·성격별 체류, 12/26). 예전 자동 일정은 열 때 고정 칸을 두고 다시 짠다.
export const CURRENT_BOARD_REVISION = 4;
export interface Board { key: string; days: BoardDay[]; order?: ScheduleOrder; revision?: number }

/** 일정 전용 변경. 원래 검색 조건(여행지 순위·경비·예약)은 바꾸지 않는다. */
export function scheduleQuery(q: RegionQuery, order?: ScheduleOrder): RegionQuery {
  const [main, sub] = Array.isArray(order?.themes) ? order.themes : [];
  const perDay = order?.perDay === 1 || order?.perDay === 2 || order?.perDay === 3 ? order.perDay : q.perDay;
  if (!main || !CONCEPTS.includes(main)) return { ...q, perDay };
  const subs = sub && sub !== main && CONCEPTS.includes(sub) ? [sub] : [];
  return { ...q, main, subs, interests: [main, ...subs], perDay };
}

const isDessert = (p: PlaceV1) => p.tags.includes("카페·디저트");
export const isFood = (p: PlaceV1) => isDessert(p) || p.tags.includes("로컬푸드") || /레스토랑|식당|씨푸드|Restaurant|Seafood/i.test(p.name + p.en);
/** 낮에만 여는 시장(야시장 제외). 저녁 식사 칸에는 넣지 않는다. */
export const isDayMarket = (p: PlaceV1) => {
  const text = `${p.name} ${p.en} ${p.dining?.cuisine ?? ""}`;
  return /시장|Market|市場|市场/i.test(text) && !/야시장|Night|夜市/i.test(text);
};
/** 종일 놀이공원은 아이·10대가 있거나 액티비티를 고른 일행에게만 자동으로 넣는다. 직접 넣는 것은 막지 않는다. */
export function themeParkFits(p: PlaceV1, q: RegionQuery) {
  if (!p.tags.includes("테마파크") || !isAllDay(p)) return true;
  const comps = companionsOf(q);
  return comps.includes("영유아") || comps.includes("아이") || comps.includes("10대") || coreInterests(q).includes("액티비티");
}
const areaKey = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const GENERIC_AREA = new Set(["시장", "해변", "중심부", "센터", "시내", "구시가지", "올드타운", "거리", "일대", "주변", "인근", "역", "공항"]);
/**
 * 좌표가 없는 검증 식당: 등록된 동네(area)가 그날 일정 장소 이름에 들어 있으면 그 장소를 위치 기준으로 쓴다.
 * 식당 좌표를 지어내지 않고, 같은 동네라는 근거만 쓴다.
 */
export function sameAreaAnchor(p: PlaceV1, day: Partial<BoardDay>): PlaceV1 | undefined {
  const area = p.dining?.mapRecord?.status === "confirmed" ? p.dining.mapRecord.area : null;
  if (!area || p.lat != null) return undefined;
  const regionName = areaKey(WORLD_REGIONS.find((r) => r.id === p.region)?.name ?? "");
  const tokens = [area, ...area.split(/[·,/\s]+/)].map(areaKey)
    .filter((t, i, all) => t.length >= 2 && !GENERIC_AREA.has(t) && t !== regionName && all.indexOf(t) === i);
  if (!tokens.length) return undefined;
  for (const id of (["오전", "오후", "야간"] as const).flatMap((k) => cellStops(day.cells?.[k]))) {
    if (SPECIAL_IDS.has(id)) continue;
    const anchor = byId(id);
    if (!anchor || anchor.dining) continue;
    const name = areaKey(anchor.name);
    if (tokens.some((t) => name.includes(t))) return anchor;
  }
  return undefined;
}
const SPECIAL_IDS = new Set([REST, ARRIVE, LEAVE, NEARBY_MEAL, PARK_MEAL, TRIP_MEAL]);
/**
 * 하루 전체 일정 판정. 좌표가 있으면 원본 거리 감점 대신 좌표 거리(권역 반경 밖 = 근교 코스)로 다시 판정한다.
 * 근교 코스 반경은 travelTime.REGION_CORE_RADIUS_KM(가정값)이다.
 */
export const isAllDay = (p: PlaceV1) => placeSlot(p.id) === "종일" || p.tags.includes("테마파크") ||
  (hasCheckedPoint(p) && !SIGHT_ROUTES[p.id] ? isDayTripPlace(p) : p.penalty > 0);
/** 이 거리 안의 관광지는 같은 곳으로 본다(레기스탄 광장과 그 광장을 둘러싼 마드라사 세 곳 등). */
export const SAME_SITE_METERS = 150;
const SAME_SITE_MANUAL = new Map<string, string[]>();
for (const group of SAME_SITE_GROUPS) for (const id of group) SAME_SITE_MANUAL.set(id, [...(SAME_SITE_MANUAL.get(id) ?? []), ...group.filter((x) => x !== id)]);
const sameSiteCache = new Map<string, Map<string, string[]>>();
/** 같은 곳으로 묶여 하루 일정에 따로 넣지 않을 다른 장소 ID(직접 이웃만, 거리 사슬로 넓히지 않음). */
export function sameSiteIds(p: PlaceV1): readonly string[] {
  let map = sameSiteCache.get(p.region);
  if (!map) {
    map = new Map();
    // 좌표가 확인된 반나절 관광지끼리만 본다. 종일·테마파크·야간·체험·식당은 붙어 있어도 따로 간다.
    const pool = placesOf(p.region).filter((x) => !x.dining && !isFood(x) && hasCheckedPoint(x) && !SIGHT_ROUTES[x.id] &&
      !isAllDay(x) && !isNight(x) && !x.concepts.includes("액티비티") && !x.concepts.includes("쇼핑"));
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i], b = pool[j];
      const pa = pointOf(a), pb = pointOf(b);
      const meters = pa && pb ? kmBetween(pa, pb) * 1000 : Infinity;
      // 좌표가 완전히 같은 쌍은 같은 대표 좌표를 나눠 쓴 경우가 많아(진짜 중복은 placeExclusions) 묶지 않는다.
      if (meters < 1 || meters > SAME_SITE_METERS) continue;
      map.set(a.id, [...(map.get(a.id) ?? []), b.id]);
      map.set(b.id, [...(map.get(b.id) ?? []), a.id]);
    }
    sameSiteCache.set(p.region, map);
  }
  const auto = map.get(p.id) ?? [];
  const manual = SAME_SITE_MANUAL.get(p.id) ?? [];
  return manual.length ? [...new Set([...auto, ...manual])] : auto;
}
/** 근교 코스(좌표상 권역 반경 밖) */
export const isNearbyCourse = (p: PlaceV1) => isDayTripPlace(p);
function administrativeArea(p: PlaceV1) {
  // 도시와 같은 이름의 명소와 선박명(USS Stark County)이 있어 이름만으로 제외하지 않는다.
  return p.tags.some(tag => tag === "행정구역" || tag === "지역명");
}
/**
 * 자동 배정 가능한 후보: 좌표가 확인되고, 하루 안 거점 왕복이 가능한 곳.
 * 좌표 미확인·왕복 불가 후보는 수동 선택 목록에만 남긴다.
 */
export const autoAssignable = (p: PlaceV1) => !administrativeArea(p) && hasCheckedPoint(p) && roundTripFeasible(p);
/**
 * 대표 명소(S·A·패키지 필수)는 좌표가 미확인이어도 자동 배정한다(12/25 형님 결정).
 * 이동시간은 원본 거리 감점으로 잡고 화면에 "좌표 미확인"으로 표시한다. 좌표상 왕복 불가는 그대로 뺀다.
 */
export const landmarkAssignable = (p: PlaceV1) => !administrativeArea(p) && roundTripFeasible(p);

/** 예전 4칸 저장본도 읽는다. 추가된 칸은 비어 있는 상태로 시작한다. */
export function completeBoard(board: Board): Board {
  return { ...board, days: board.days.map((d) => ({ ...d, cells: Object.fromEntries(SLOT_KEYS.map((k) => [k, d.cells[k] ? { ...d.cells[k] } : { v: null, lock: false }])) as Record<SlotKey, Cell> })) };
}
export const slotsForDay = (d: BoardDay, q: RegionQuery) => SLOT_KEYS.filter((k) => k === "디저트" ? (d.dessert && !isLeaveDay(d)) || d.cells[k]?.lock : k === "야간" ? ((q.perDay === 3 || !!d.cells[k]?.v) && !isLeaveDay(d)) || d.cells[k]?.lock : true);
const culinaryStyle = (p: PlaceV1): MealStyle | null => {
  const text = `${p.name} ${p.en} ${p.tags.join(" ")}`;
  if (/패스트푸드|fast.?food|burger|버거|맥도날드|McDonald|KFC/i.test(text)) return "fastfood";
  if (/스테이크|steak|이탈리안|italian|pasta|피자|pizza|프렌치|french/i.test(text)) return "western";
  if (p.tags.includes("로컬푸드")) return "local";
  return null;
};
const fitsCuisine = (p: PlaceV1, style: MealStyle) => {
  if (style === "any") return true;
  if (p.dining) return p.dining.styles.includes(style);
  const actual = culinaryStyle(p);
  if (actual === style) return true;
  // 아시아 권역의 현지식만 아시아식으로 함께 취급한다. 그 밖의 미확인 분류는 추정하지 않는다.
  return style === "asian" && actual === "local" && /베트남|일본|한국|태국|홍콩|중국|대만|싱가포르|말레이시아|인도네시아|필리핀|인도|캄보디아|라오스/.test(WORLD_REGIONS.find((r) => r.id === (PILOT_TWIN_OF[p.region] ?? p.region))?.country ?? "");
};

// ---------- 거리·피로·동행 적합 ----------
const center = (regionId: string) => regionCenter(regionId);
const km = (a: number, b: number, c: number, d: number) => kmBetween({ lat: a, lon: b }, { lat: c, lon: d });
/** 피로 1~5. 데이터 없으면 체류시간·태그로 계산 */
export const fatigue = placeFatigue;
export function companionsOf(q: RegionQuery): Companion[] {
  if (q.members?.length) return normalizeParty(q).companions ?? [];
  if (q.companions?.length) return q.companions;
  const out: Companion[] = [q.adults === 1 && !q.children.length ? "혼자" : "부부"];
  if (q.elders) out.push("부모님");
  if (q.children.some((c) => c.band === "영아")) out.push("영유아");
  if (q.children.some((c) => c.band === "유아" || c.band === "초등")) out.push("아이");
  if (q.children.some((c) => c.band === "중고등")) out.push("10대");
  return out;
}

// ---------- 점수 (나트랑앱 100점제 구조) ----------
export interface Eval { total: number; label: string; blockedBy?: Companion; parts: string[] }
export function diningDistance(p: PlaceV1, day: Partial<BoardDay>, slot?: SlotKey): { km: number | null; from: "일정" | "거점" } {
  if (p.lat == null || p.lon == null) return { km: null, from: "일정" };
  // 점심은 오전 마지막 장소(없으면 오후 첫 장소), 저녁은 오후 마지막 장소(없으면 오전 마지막 장소) 옆에서 찾는다.
  const am = cellStops(day.cells?.["오전"]), pm = cellStops(day.cells?.["오후"]);
  const order = slot === "점심" ? [am.at(-1), pm[0]] : [pm.at(-1), am.at(-1)];
  const anchors = order.map((id) => {
    if (!id) return undefined;
    const route = SIGHT_ROUTES[id];
    return indexedPlace(route ? (slot === "점심" ? route[1] : route.at(-1)!) : id);
  }).filter((a): a is PlaceV1 => a?.lat != null && a.lon != null);
  const anchor = anchors[0];
  if (anchor?.lat != null && anchor.lon != null) return { km: km(p.lat, p.lon, anchor.lat, anchor.lon), from: "일정" };
  const c = center(p.region);
  return c ? { km: km(p.lat, p.lon, c.lat, c.lon), from: "거점" } : { km: null, from: "거점" };
}

function evaluateDining(p: PlaceV1, q: RegionQuery, day: Partial<BoardDay>, slot?: SlotKey): Eval {
  const distance = diningDistance(p, day, slot);
  // 식당 품질·가족 편의시설 점수는 만들지 않는다. 동선 점수와 확인된 가격대는 구분한다.
  const total = distance.km == null ? 25 : Math.max(10, Math.min(95, 85 - distance.km * 5 + (day.mealStyle && day.mealStyle !== "any" && fitsCuisine(p, day.mealStyle) ? 10 : 0)));
  const young = hasYoungChild(q);
  const price = young ? familyDiningPrice(p) : null;
  const notes = young ? [price === "고" ? "고가 · 어린 자녀 동행 후순위" : price ? "가격대 " + price : "가격대 미확인"] : [];
  // 별도 가중치 없이 고가 식당의 동선 가산을 제외한다. 직접 선택은 허용한다.
  return { total: price === "고" ? 0 : Math.round(total), label: price === "고" ? "고가 · 직접 선택 가능" : distance.km == null ? "위치 확인 필요" : "동선 후보", parts: [...notes, "영업시간·가격 확인 필요", ...(q.children.length ? ["아기의자·키즈메뉴 미확인"] : []), ...(q.pet ? ["반려동물 출입 미확인"] : [])] };
}
export function scoreLabel(t: number) {
  return t >= 85 ? "매우 적합" : t >= 75 ? "적합" : t >= 60 ? "가능" : t >= 45 ? "비추천" : "현재조건 부적합";
}
/** 장소 점수의 그날 맥락: 그 달 기후 판정과 칸(혹서기 오후 판단용) */
export interface EvalContext { seasonJudge?: WeatherJudge; slot?: SlotKey }

/** 방문장소 점수(placeScore.sightScore)에 화면 설명을 붙인다. 컨디션은 점수에 넣지 않는다(피곤한 날은 후보 거르기). */
export function evaluate(p: PlaceV1, q: RegionQuery, day: Pick<BoardDay, "condition" | "weather"> & Partial<BoardDay>, ctx: EvalContext = {}): Eval {
  if (isFood(p)) return evaluateDining(p, q, day);
  const s = sightScore(p, q, day.weather, ctx);
  const parts: string[] = [...s.flags];
  if (s.blockedBy) return { total: 0, label: `${s.blockedBy} 동행 불가`, blockedBy: s.blockedBy, parts };
  parts.push(p.grade != null ? "관광 등급 " + p.grade + " · AI 임시 평가" : "관광 등급 미확인");
  parts.push(...s.notes);
  if (s.minutes > 60) parts.push(`이동 약 ${s.minutes}분`);
  if (s.factor < 1) parts.push(`동행 계수 ×${s.factor.toFixed(2)}`);
  return { total: s.total, label: scoreLabel(s.total), parts };
}
/**
 * 일정 칸의 "왜 이 장소인지" 한 줄(로직안 12/23 테크트리 5). 확인된 자료로 말할 수 있는 이유만 최대 2개.
 * 화면 문구에 "추정"을 쓰지 않는다.
 */
export function whyLine(p: PlaceV1, q: RegionQuery, day?: Pick<BoardDay, "weather">): string | null {
  if (isFood(p) || p.dining) return null;
  const out: string[] = [];
  if (LANDMARK_ORDER[p.region]?.includes(p.id) || ((COURSE_FLAGS[p.id] ?? 0) & COURSE_CORE && (p.grade === "S" || p.grade === "A"))) out.push("대표 명소");
  const order = q.interests?.length ? q.interests : [q.main, ...q.subs];
  const theme = order.find((c) => p.concepts.includes(c));
  if (theme) out.push(`${theme} 테마`);
  if (membersOf(q).some((m) => m.relationship === "child" || (m.age != null && m.age < 13)) && PLACE_ATTRS[p.id]?.[2] === "상") out.push("아이와 가기 좋음");
  if (day?.weather === "비" && rainFit(p) === "○") out.push("비 와도 괜찮음");
  if (out.length < 2 && hasCheckedPoint(p) && travelMin(p) <= 30) out.push("숙소에서 가까움");
  return out.length ? out.slice(0, 2).join(" · ") : null;
}

/** S/A/B/C 가족 등급 = 이번 동행·보통 컨디션·맑음 기준 점수 */
export function familyGrade(p: PlaceV1, q: RegionQuery) {
  const e = evaluate(p, q, { condition: "보통", weather: "맑음" });
  return e.blockedBy ? "불가" : e.total >= 85 ? "S" : e.total >= 75 ? "A" : e.total >= 60 ? "B" : "C";
}

// ---------- 후보 ----------
export const placesOf = regionPlaces;
// Preserve lookup of manually saved places; new Hong Kong candidates exclude Macau.
// Display-only fallback for already saved IDs; never add these to the recommendation catalog.
const savedDiningById = new Map<string, PlaceV1>(savedDiningLookup.map((row) => [row.id, {
  ...row, concepts: [], tags: [], travel: "", penalty: 0, grade: null,
}]));
export const byId = (id: string) => indexedPlace(id) ?? MACAU_DAY_TRIP_PLACES.find(p=>p.id===id) ?? savedDiningById.get(id) ?? MEAL_NOTE_PLACES.get(id);
const VISIT_SLOTS = ["오전", "오후", "야간"] as const;
interface SightOrderContext {
  covered?: ReadonlyMap<PlaceV1["concepts"][number], number>;
  anchors?: PlaceV1[];
}

function regionSeasonJudge(regionId: string, q: RegionQuery): WeatherJudge {
  const key = PILOT_TWIN_OF[regionId] ?? regionId;
  const month = weatherMonth(q.startDate, q.endDate);
  const mw = WORLD_WEATHER[key]?.[month];
  if (!mw) return "미확인";
  const year = Number(q.startDate.slice(0, 4)) || 2026;
  const w = judgeWeather(mw, month, year);
  // 우기에 더위가 겹친 달도 한낮 실외 감점(혹서기 기준)은 그대로 쓴다.
  return w.hot ? "혹서기" : w.judge;
}

/**
 * 배치 순서 = 장소 점수 + 배치 규칙만 더한다(점수 항목을 다시 더하지 않는다).
 * - 같은 날 동선(V2): 그날 넣은 곳에서 5km 이내 +8, 15km 초과 −10
 * - 테마 최소 보장: 아직 한 번도 안 넣은 고른 테마 +15, 그 뒤로 +8/(1+n)
 * - 첫날·마지막 날(V2): 이동 35분 초과 첫날 −15, 마지막 날 −25
 * - 칸 시간대 맞춤: 야간 장소 +14, 시간대 일치 +5
 * - 국내 패키지 코스는 점수에 더하지 않고 대표 명소 판정(reserveLandmarks)에만 쓴다
 */
function sightPriority(p: PlaceV1, base: number, regionId: string, slot: SlotKey, q: RegionQuery, day: BoardDay, edge: boolean, dayNo: number, anchors: PlaceV1[], comps: Companion[], context: SightOrderContext) {
  const travel = travelMin(p);
  const totalDays = tripDays(q.startDate, q.endDate);
  const slotHint = placeSlot(p.id);
  const distance = p.lat != null && p.lon != null ? anchors.flatMap((a) =>
    a.lat != null && a.lon != null ? [km(p.lat!, p.lon!, a.lat, a.lon)] : []) : [];
  const nearest = distance.length ? Math.min(...distance) : null;
  const cluster = nearest == null ? 0 : nearest <= 5 ? 8 : nearest > 15 ? -10 : 0;
  const balance = Math.max(0, ...p.concepts.map((g) => {
    const n = context.covered?.get(g);
    return n == null ? 0 : n === 0 ? 15 : 8 / (1 + n);
  }));
  const edgeCost = edge && travel > 35 ? (dayNo >= totalDays ? 25 : 15) : 0;
  const preferredSlot = slot === "야간" ? "저녁" : slot;
  return base + balance + cluster
    + (slot === "야간" && isNight(p) ? 14 : slotHint === preferredSlot ? 5 : 0)
    - edgeCost;
}

/**
 * 낮에 가도 되는 저녁 명소(도톤보리·호이안 올드타운·전망대 등)는 오후 칸 후보로도 둔다(야간 칸이 없거나 밤 복귀가 너무 늦을 때).
 * 야시장·쇼·크루즈·야경 투어처럼 밤에만 의미 있는 곳은 그대로 야간 전용이다.
 */
const NIGHT_ONLY = /야시장|나이트|야경|불꽃|조명|빛의|라이트|크루즈|카바레|쇼\b|쇼$|바\b|클럽|선셋|일몰|오로라|반딧불|공연|night|market|bar\b|club|cabaret|show|cruise|light|firework|lantern|sunset|aurora|firefl/i;
function daytimeOkNight(p: PlaceV1) {
  return !NIGHT_ONLY_IDS.has(p.id) && !NIGHT_ONLY.test(`${p.name} ${p.en}`) && !p.tags.includes("시장");
}
/**
 * 하루를 통째로 쓰는 근교 코스로 넣으면 아침에 출발해 낮에 보는 일정이 된다.
 * 테마파크(밤 공연 포함)가 아니면서 밤에 봐야 하는 곳(야경·일몰 명소)은 종일 코스로 자동 배치하지 않는다.
 */
const nightAllDayMisfit = (p: PlaceV1) => isNight(p) && !p.tags.includes("테마파크");

export function candidates(regionId: string, slot: SlotKey, q: RegionQuery, day: BoardDay, context: SightOrderContext = {}) {
  const meal = slot === "점심" || slot === "저녁" || slot === "디저트";
  const edge = day.date === q.startDate || day.date === q.endDate || day.cells["오전"]?.v === ARRIVE || isLeaveDay(day);
  const dayNo = Math.max(1, Math.round((Date.parse(day.date) - Date.parse(q.startDate)) / 86400000) + 1 || 1);
  const anchors = context.anchors ?? VISIT_SLOTS.flatMap((k) => {
    const ids = k === slot ? [] : cellStops(day.cells[k]);
    return ids.flatMap((id) => { const p = byId(id); return p ? [p] : []; });
  }).filter((p, i, all) => all.findIndex((a) => a.id === p.id) === i);
  const comps = meal ? [] : companionsOf(q);
  const seasonJudge = meal ? "미확인" : regionSeasonJudge(regionId, q);
  const members = meal ? [] : membersOf(q);
  const fullDayFits = slot === "오전" && !edge && day.condition !== "매우 피곤" && day.weather !== "강풍";
  const normalize = (name: string) => name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const places = placesOf(regionId);
  const freshNames = new Set((meal ? places : []).filter((p) => p.dining).flatMap((p) => [normalize(p.name), normalize(p.en)]));
  return places
    .filter((p) => !day.date || openOn(p, day.date))
    .filter((p) => !meal || slot === "저녁" || !isNight(p))
    .filter((p) => slot !== "저녁" || !isDayMarket(p))
    .filter((p) => !SIGHT_ROUTES[p.id] || (day.weather === "맑음" &&
      SIGHT_ROUTES[p.id].every(id => { const part = byId(id); return !!part && openOn(part, day.date) && admissionFor(part, members) !== "blocked"; })))
    .filter((p) => meal || admissionFor(p, members) !== "blocked")
    // 강풍인 날 바다 활동, 피곤한 날 힘든 곳(피로 4 이상)은 거른다. 이미 고른 칸은 유지한다.
    .filter((p) => meal || day.cells[slot]?.v === p.id || !(day.weather === "강풍" && isSeaPlace(p)))
    .filter((p) => meal || day.cells[slot]?.v === p.id || day.condition === "보통" || !day.condition || fatigue(p) < 4)
    .filter((p) => !meal || p.dining || !freshNames.has(normalize(p.name)) && !freshNames.has(normalize(p.en)))
    .filter((p) => slot === "디저트" ? isDessert(p) : meal ? (isFood(p) || p.dining) && !isDessert(p) && fitsCuisine(p, day.mealStyle ?? "any") : !isFood(p))
    .filter((p) => meal || !isAllDay(p) || (fullDayFits && (!day.cells["오후"]?.lock || day.cells["오후"].v === p.id)) || day.cells[slot]?.v === p.id)
    // 일출·열기구·탁발·아침시장은 오전 칸에만 넣는다.
    .filter((p) => meal || slot === "오전" || !isDawnOnly(p.id) || day.cells[slot]?.v === p.id)
    .filter((p) => meal || (slot === "야간" ? isNight(p) || placeSlot(p.id) === "아무때나" : !isNight(p) || (slot === "오후" && q.perDay !== 3 && daytimeOkNight(p))))
    .map((p) => {
      const e = meal ? evaluateDining(p, q, day, slot) : evaluate(p, q, day, { seasonJudge, slot });
      if (meal) e.parts.push("음식 분류·편의시설은 방문 전 확인");
      if (slot === "야간") e.parts.push("야간 운영시간 확인 필요");
      if (!meal) {
        if (!hasCheckedPoint(p)) e.parts.push(isLandmark(p) ? "좌표 미확인 · 대표 명소라 일정에 넣음(이동시간 참고)" : "좌표 미확인 · 자동 배정 제외(직접 선택 가능)");
        else if (!roundTripFeasible(p)) e.parts.push("직선거리상 하루 왕복이 어려워 자동 배정 제외");
        else if (isDayTripPlace(p)) e.parts.push(`근교 코스 · 권역 중심에서 직선 약 ${Math.round(dayTripDistanceKm(p) ?? 0)}km`);
      }
      const priority = meal ? e.total : sightPriority(p, e.total, regionId, slot, q, day, edge, dayNo, anchors, comps, context);
      return { p, e, priority, allDay: isAllDay(p), distance: meal ? diningDistance(p, day, slot) : undefined };
    })
    .sort((a, b) => (meal ? pendingDiningLast(a.p, b.p) || Number(a.distance?.km == null) - Number(b.distance?.km == null) : 0) || b.priority - a.priority || (meal ? 0 : wikiViewsK(b.p.id) - wikiViewsK(a.p.id) || a.p.id.localeCompare(b.p.id)));
}

// ---------- 일정판 만들기·재최적화 (나트랑앱 smartOptimize 이식) ----------
export function boardKey(regionId: string, q: RegionQuery) {
  // 검색 전용 값(목적지 직접 선택)은 키에서 뺀다. 넣으면 같은 조건의 기존 저장 일정·고정 칸이 복원되지 않는다.
  return `v3|${regionId}|${JSON.stringify(normalizeParty(withoutSearchFields(q) as RegionQuery))}`;
}
export function emptyBoard(regionId: string, q: RegionQuery): Board {
  const D = tripDays(q.startDate, q.endDate);
  const days: BoardDay[] = Array.from({ length: D }, (_, i) => {
    const cells = Object.fromEntries(SLOT_KEYS.map((k) => [k, { v: null, lock: false }])) as Record<SlotKey, Cell>;
    if (i === 0) cells["오전"] = { v: ARRIVE, lock: true };
    if (i === D - 1) {
      cells["오후"] = { v: LEAVE, lock: true };
      cells["저녁"] = { v: LEAVE, lock: true, cont: true };
    }
    return { date: addDays(q.startDate, i), condition: "보통", weather: "맑음", cells };
  });
  return optimize({ key: boardKey(regionId, q), days }, regionId, q);
}

const SPECIAL = new Set([REST, ARRIVE, LEAVE, NEARBY_MEAL, PARK_MEAL, TRIP_MEAL]);
const PUB_LIKE = /\bpub\b|\bbar\b|brewhouse|brewery|beer|tavern|izakaya|펍|바\b|브루|비어|맥주|이자카야/i;

/** Core editorial candidates precede routine ranking. Explicit orders refine the shared catalogue. */
const landmarkIdCache = new Map<string, Set<string>>();
function isLandmark(p: PlaceV1) {
  let ids = landmarkIdCache.get(p.region);
  if (!ids) { ids = new Set(landmarkCandidates(p.region).map((x) => x.id)); landmarkIdCache.set(p.region, ids); }
  return ids.has(p.id);
}
export function landmarkCandidates(regionId: string): PlaceV1[] {
  const pool = new Map(placesOf(regionId).filter((p) => !isFood(p) && !p.dining).map((p) => [p.id, p]));
  const curated = LANDMARK_ORDER[regionId];
  const ids = curated ?? Object.keys(COURSE_FLAGS).filter((id) => COURSE_FLAGS[id] & COURSE_CORE);
  return ids.flatMap((id) => {
    const p = pool.get(id);
    return p && !administrativeArea(p) ? [p] : [];
  });
}

/** Discovery is intentionally broader than the limited set used for automatic itinerary anchors. */
const LANDMARK_DISCOVERY_EXTRAS: Readonly<Record<string, readonly string[]>> = {
  "jap-tokyo": ["jap-tokyo-593", "jap-tokyo-tc1", "jap-tokyo-tc2"],
  HK: ["hk-oceanpark", "hk-ngongping"],
  "chi-shanghai": ["chi-shanghai-700", "chi-shanghai-705"],
  // New Taipei tourism: https://newtaipei.travel/en/regional/sightseeing/37
  "tai-taipei": ["tai-taipei-854", "tai-taipei-jinguashi-gold-museum"],
};
const LANDMARK_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  "jap-tokyo-594": "아사쿠사 센소지·가미나리몬",
  "jap-tokyo-595": "시부야 스크램블 교차로",
};

export function landmarkOverview(regionId: string, board: Board) {
  const core = placesOf(regionId).filter((p) => COURSE_FLAGS[p.id] & COURSE_CORE).map(p => p.id);
  const ids = new Set([...landmarkCandidates(regionId).map(p => p.id), ...(LANDMARK_DISCOVERY_EXTRAS[regionId] ?? []), ...core]);
  const days = new Map<string, number>();
  board.days.forEach((day, i) => VISIT_SLOTS.forEach((slot) => {
    for (const v of cellStops(day.cells[slot])) [v, ...(SIGHT_ROUTES[v] ?? [])].forEach(id => { if (!days.has(id)) days.set(id, i + 1); });
  }));
  return [...ids].flatMap(id => {
    const place = byId(id);
    if (!place || place.region !== regionId || administrativeArea(place) || isFood(place) || place.dining) return [];
    return [{ id, name: LANDMARK_DISPLAY_NAMES[id] ?? place.name, day: days.get(id) ?? null }];
  });
}

/** 그날 이미 배정된 관광지(오전·오후·야간 순) */
function dayVisits(d: BoardDay): PlaceV1[] {
  return VISIT_SLOTS.flatMap((k) => cellStops(d.cells[k]).flatMap((id) => {
    const p = byId(id);
    return p ? [p] : [];
  }));
}
/**
 * 후보를 그날 마지막 관광으로 더해도 거점 왕복 동선이 하루 시간 창에 들어가는지.
 * 일정판은 개인 설정(교통수단·기상 시각)을 모르므로 택시·기본 시각으로 보수적으로 계산하고,
 * 시간표는 같은 이동 함수(legMinutes)에 실제 설정을 넣어 다시 계산한다.
 * 출국일은 공항 출발 전 거점 복귀(DEPARTURE_RETURN_BY_MIN)까지 포함한다.
 */
function dayRouteFits(d: BoardDay, dayIndex: number, totalDays: number, p: PlaceV1, fullDay = false, leave = DEPARTURE_RETURN_BY_MIN): boolean {
  const last = dayIndex === totalDays - 1;
  const start = dayIndex === 0 ? ARRIVAL_READY_MIN : DEFAULT_DAY_START_MIN;
  const end = last ? leave : DAY_END_MIN;
  // 점심·저녁 각 60분. 출국일은 숙소 출발 시각에 따라 점심·저녁을 먹고 가는지가 다르다.
  const meals = (last ? Number(leave >= LEAVE_LUNCH_MIN) + Number(leave >= LEAVE_DINNER_MIN) : 2) * 60;
  const visits = [...dayVisits(d).filter((x) => x.id !== p.id), p];
  return start + meals + routeMinutes(visits, { fullDay }) <= end;
}
/** 하루 칸 수. 출국일이라도 오후 늦게 숙소를 나서면 오전+오후 두 칸을 쓴다. */
function leaveDayCapacity(perDay: RegionQuery["perDay"], dayIndex: number, totalDays: number, leave: number) {
  const base = dayVisitCapacity(perDay, dayIndex, totalDays);
  return totalDays > 1 && dayIndex === totalDays - 1 && leave >= LEAVE_AFTERNOON_MIN && perDay >= 2 ? 2 : base;
}
/** 가운데 날이 통째로 빌 때만 쓰는 종일 코스 최소 점수(평소 기준은 70점) */
const EMPTY_DAY_FULL_MIN = 50;
/** 시간표 기준 저녁 식사(17:30~18:30) 뒤 야간 관광 시작 시각 */
const NIGHT_START_MIN = 18 * 60 + 30;
/**
 * 야간 칸 후보가 저녁 식사 뒤 시간 창(18:30~22:30)에 들어가는지.
 * 시간표(buildTimetable)는 이 창을 넘는 야간 장소를 "시간 재조정 필요"로 빼므로, 일정판도 같은 기준으로 거른다.
 */
function nightFits(d: BoardDay, p: PlaceV1, sensitive = false): boolean {
  const night = d.cells["야간"]?.v;
  const prev = dayVisits(d).filter((x) => x.id !== p.id && x.id !== night).at(-1) ?? "base";
  // 시간표는 저녁 식당에서 이어서 가므로 식당 오가는 여유 15분을 더 본다.
  const end = NIGHT_START_MIN + 15 + legMinutes(prev, p).minutes + stayMinutes(p, false);
  // 숙소 복귀까지: 어린 아이·부모님·보행 불편 일행은 22:00, 그 외 23:00 안에 들어오게 한다.
  return end <= DAY_END_MIN && end + legMinutes(p, "base").minutes <= (sensitive ? NIGHT_HOME_SENSITIVE_MIN : NIGHT_HOME_MIN);
}
/** 이미 정해진 야간 장소가 있을 때, 오후 후보를 넣어도 야간 시간 창이 지켜지는지 */
function nightStillFits(d: BoardDay, afternoon: PlaceV1, sensitive: boolean): boolean {
  const id = d.cells["야간"]?.v;
  const night = id && !SPECIAL.has(id) ? byId(id) : undefined;
  if (!night || night.id === afternoon.id) return true;
  const end = NIGHT_START_MIN + 15 + legMinutes(afternoon, night).minutes + stayMinutes(night, false);
  return end <= DAY_END_MIN && end + legMinutes(night, "base").minutes <= (sensitive ? NIGHT_HOME_SENSITIVE_MIN : NIGHT_HOME_MIN);
}
const NIGHT_HOME_MIN = 23 * 60;
const NIGHT_HOME_SENSITIVE_MIN = 22 * 60;
/** 기본 설정(07:30 기상, 08:00 조식 45분, 30분 준비) 기준 첫 출발 시각 */
const DEFAULT_DAY_START_MIN = 9 * 60 + 15;

/** 어린 아이(만 5세 미만)·부모님·보행 불편 구성원이 있으면 체력 규칙을 쓴다(로직안 12/23 ③-6). */
function staminaSensitive(q: RegionQuery) {
  return hasYoungChild(q) || membersOf(q).some((m) => m.relationship === "parent" || m.relationship === "parentInLaw" || m.mobility === "limited");
}
/** 체력 규칙: 힘든 곳(피로 4 이상)은 하루 1곳, 종일 장소 다음 날 오전은 피로 2 이하만 */
function staminaFits(days: BoardDay[], di: number, slot: SlotKey, p: PlaceV1, sensitive: boolean) {
  if (!sensitive) return true;
  const effort = fatigue(p);
  const d = days[di];
  const sameDay = VISIT_SLOTS.flatMap((k) => cellStops(d.cells[k]).filter((id) => id !== p.id && (k !== slot || id !== d.cells[k].v)).map((id) => byId(id)));
  if (effort >= 4 && sameDay.some((x) => x && fatigue(x) >= 4)) return false;
  const prev = days[di - 1];
  if (slot === "오전" && prev?.cells["오후"]?.cont && !SPECIAL.has(prev.cells["오후"].v ?? "") && effort > 2) return false;
  return true;
}

/**
 * 대표 명소 먼저(로직안 12/23 ③-2): 국내 패키지 필수 코스(편집 순서가 있으면 그 순서)를
 * 점수순(S·A 우선)으로 관광 칸의 절반(3일 이하 여행은 3분의 2)까지 먼저 넣는다.
 */
export function landmarkQuota(q: RegionQuery) {
  const days = tripDays(q.startDate, q.endDate);
  const total = plannedVisitCount(q);
  return days <= 3 ? Math.ceil(total * 2 / 3) : Math.ceil(total / 2);
}
function rankedLandmarks(regionId: string, q: RegionQuery): PlaceV1[] {
  const pool = landmarkCandidates(regionId);
  if (LANDMARK_ORDER[regionId]) return pool;
  const seasonJudge = regionSeasonJudge(regionId, q);
  // S·A가 점수상 먼저 오고, 부족하면 다른 패키지 필수 코스가 뒤를 잇는다.
  return pool
    .map((p) => ({ p, score: evaluate(p, q, { condition: "보통", weather: "맑음" }, { seasonJudge }).total }))
    .sort((a, b) => b.score - a.score || wikiViewsK(b.p.id) - wikiViewsK(a.p.id) || a.p.id.localeCompare(b.p.id))
    .map((x) => x.p);
}

function reserveLandmarks(days: BoardDay[], regionId: string, q: RegionQuery, free: (c: Cell) => boolean, used: Set<string>, cover: (p: PlaceV1) => void, kinds: ReturnType<typeof kindCounter>, leave = DEPARTURE_RETURN_BY_MIN) {
  const limit = days.length < 2 ? 0 : landmarkQuota(q);
  if (!limit) return;
  const last = days.length - 1;
  const members = membersOf(q);
  const sensitive = staminaSensitive(q);
  const dailyOrder = [...days.keys()];
  let count = 0;
  let fullDays = days.filter((d) => d.cells["오후"].cont && !!byId(d.cells["오후"].v ?? "")).length;
  for (const p of rankedLandmarks(regionId, q)) {
    if (count >= limit) break;
    if (admissionFor(p, members) === "blocked") continue;
    const scored = evaluate(p, q, { condition: "보통", weather: "맑음" });
    if (scored.blockedBy) continue;
    if (used.has(p.id)) { count++; continue; }
    if (!themeParkFits(p, q)) continue;
    if (!landmarkAssignable(p)) continue;
    // 대표 명소라도 같은 종류(스파·온천·해변 등)가 이미 찼으면 넣지 않는다.
    if (kinds.full(p)) continue;
    const route = SIGHT_ROUTES[p.id];
    if (route?.some(id => used.has(id))) continue;
    const all = isAllDay(p);
    if (all && nightAllDayMisfit(p)) continue;
    // 종일(V2): 여행 전체 최대 2번, 점수 70 이상, 연속 금지는 아래 날짜 판정에서
    // 편집 순서 권역의 묶음 코스(등급 없음)는 70점 기준 대신 편집 판단을 따른다.
    if (all && (fullDays >= 2 || (!LANDMARK_ORDER[regionId] && scored.total < 70))) continue;
    const hint = placeSlot(p.id);
    const slots: SlotKey[] = all ? ["오전"] : isNight(p) ? (daytimeOkNight(p) ? ["야간", "오후"] : ["야간"]) :
      hint === "오전" ? ["오전"] : hint === "오후" ? ["오후"] : ["오전", "오후"];
    // 밤 명소는 모든 날의 야간 칸을 먼저 본다(어느 날 오후에 넣어 오전이 비고 밤 명소가 낮에 가는 일을 막는다).
    const tiers: SlotKey[][] = slots.length > 1 && slots[0] === "야간" ? slots.map((k) => [k]) : [slots];
    let placed = false;
    for (const tier of tiers) {
    if (placed) break;
    for (const i of nearDaysFirst(days, p, dailyOrder)) {
      const d = days[i], c = d.cells;
      // 출국일에는 숙소에서 35분 넘게 떨어진 대표 명소를 넣지 않는다(오후 늦게 나가는 비행이면 평소처럼).
      if (i === last && days.length > 1 && leave < LEAVE_AFTERNOON_MIN && travelMin(p) > 35) continue;
      if (d.condition === "매우 피곤" || !openOn(p, d.date)) continue;
      if (route && (d.weather !== "맑음" || route.some(id => {
        const part = byId(id);
        return !part || !openOn(part, d.date) || admissionFor(part, members) === "blocked";
      }))) continue;
      if (d.weather === "강풍" && (all || p.tags.some((tag) => tag === "해양" || tag === "해변·섬"))) continue;
      if (d.weather === "비" && rainFit(p) === "×") continue;
      const occupied = new Set(VISIT_SLOTS.map((k) => c[k].v).filter((v): v is string => !!v && !SPECIAL.has(v))).size;
      const cap = leaveDayCapacity(q.perDay, i, days.length, leave);
      // 야간 칸 대표 명소(야시장·야경)는 낮 칸 수와 따로 센다: 낮 동선은 시간으로 채우므로(12/26) 밤 명소가 밀려나지 않게.
      if (occupied >= cap && !(tier.length === 1 && tier[0] === "야간" && !c["야간"].v)) continue;
      if (all && (i === 0 || i === last || d.condition !== "보통" || !free(c["오후"]) || c["오후"].v || occupied)) continue;
      if (all && [days[i - 1], days[i + 1]].some((x) => x?.cells["오후"].cont && !SPECIAL.has(x.cells["오후"].v ?? ""))) continue;
      if (d.condition !== "보통" && fatigue(p) >= 4) continue;
      const slot = tier.find((k) => free(c[k]) && !c[k].v &&
        (k !== "오후" || (d.condition === "보통" && nightStillFits(d, p, sensitive))) &&
        (k !== "야간" || (i !== last && d.condition === "보통" && !c["오후"].cont && nightFits(d, p, sensitive))));
      if (!slot) continue;
      if (!staminaFits(days, i, slot, p, sensitive)) continue;
      if (!dayRouteFits(d, i, days.length, p, all, leave)) continue;
      c[slot] = { v: p.id, lock: false };
      if (all) { c["오후"] = { v: p.id, cont: true, lock: false }; fullDays++; }
      cover(p);
      count++;
      placed = true;
      break;
    }
    }
  }
}

/**
 * 대표 명소를 넣을 날: 이미 가까운 곳(6km 안)이 들어간 날을 먼저, 그다음 빈 날, 나머지 순.
 * 같은 동네 명소를 하루에 모으고, 먼 명소끼리 한날에 섞여 왔다 갔다 하지 않게 한다.
 */
function nearDaysFirst(days: BoardDay[], p: PlaceV1, order: number[]): number[] {
  const pt = pointOf(p);
  const nearest = (i: number) => {
    const stops = dayVisits(days[i]);
    if (!stops.length) return null;
    if (!pt) return Infinity;
    return Math.min(...stops.map((x) => { const q = pointOf(x); return q ? kmBetween(pt, q) : Infinity; }));
  };
  const info = order.map((i) => ({ i, d: nearest(i) }));
  const near = info.filter((x) => x.d != null && x.d <= ROUTE_NEAR_KM + 1).sort((a, b) => a.d! - b.d!);
  const empty = info.filter((x) => x.d == null);
  const rest = info.filter((x) => x.d != null && x.d > ROUTE_NEAR_KM + 1);
  return [...near, ...empty, ...rest].map((x) => x.i);
}

// ---------- 하루 동선 (형님 나트랑 일정 원리, 12/26) ----------
// ① 하루는 숙소에서 나가 한 방향으로 돌고 돌아온다(되돌아가는 이동 최소). ② 체류는 장소 성격별(dwell.ts).
// ③ 개수가 아니라 시간으로 채운다: 오전(점심 전)·오후(저녁 전) 남는 시간에 가까운 곳을 더 넣는다.
/** 이어서 들를 곳으로 볼 거리(km): 그날 들르는 곳 중 하나에서 이 안 */
export const ROUTE_NEAR_KM = 5;
/** 점심은 11:30 이후 장소 사이에서 먹고, 늦어도 13:00에는 시작한다. 저녁은 17:30. */
const LUNCH_FROM_MIN = 11 * 60 + 30;
const LUNCH_LATEST_MIN = 13 * 60;
const LUNCH_IDEAL_MIN = 12 * 60 + 15;
const MEAL_BLOCK_MIN = 70; // 식사 60분 + 식당 오가는 10분
const DINNER_MIN = 17 * 60 + 30;
/** 이어서 들를 곳 최소 점수(대표 명소·고른 칸보다 낮은 기준은 쓰지 않는다) */
const ROUTE_FILL_MIN = 50;

interface RouteSegment { from: Stop; to: Stop; start: number; end: number; joint: boolean; homeAfter: boolean }
interface RoutePlan { order: PlaceV1[]; startAt: number[]; lunchAt: number; fits: boolean; cost: number }

function simulateRoute(order: PlaceV1[], seg: RouteSegment): RoutePlan {
  // 점심을 어느 장소 사이에 넣을지(split)는 모든 자리를 비교해 고른다. 11:30 전이면 기다리고, 13:00 넘으면 안 된다.
  const splits = seg.joint ? order.map((_, k) => k).concat(order.length) : [-1];
  let best: RoutePlan | undefined;
  for (const split of splits) {
    let t = seg.start, prev: Stop = seg.from, travel = 0, penalty = 0, lunchAt = -1;
    const startAt: number[] = [];
    const eat = () => {
      lunchAt = Math.max(t, LUNCH_FROM_MIN);
      penalty += (LUNCH_FROM_MIN - Math.min(t, LUNCH_FROM_MIN)) * 0.5; // 점심 기다리는 시간
      penalty += Math.max(0, lunchAt - LUNCH_IDEAL_MIN) * 0.5; // 늦은 점심
      t = lunchAt + MEAL_BLOCK_MIN;
    };
    order.forEach((p, i) => {
      if (i === split) eat();
      const leg = legMinutes(prev, p).minutes;
      travel += leg;
      t += leg;
      startAt.push(t);
      t += stayMinutes(p, false);
      prev = p;
      // 시간대 표시(오전·오후)는 AI 추정이라 동선보다 약하게: 오전 장소를 오후로 미루면 10분 손해로만 본다.
      if (placeSlot(p.id) === "오전" && seg.joint && lunchAt >= 0) penalty += 10;
      if (isDawnOnly(p.id) && i > 0) penalty += 60;
      // 저녁 명소(도톤보리 같은 곳)는 그날 낮 동선의 맨 끝, 점심 뒤에만 둔다.
      if (isNight(p) && i < order.length - 1) penalty += 30;
      if (isNight(p) && seg.joint && lunchAt < 0) penalty += 200;
    });
    if (seg.joint && lunchAt < 0) eat();
    // 오전에 몰아 넣고 오후를 통째로 비우지 않는다.
    if (seg.joint && order.length >= 2 && split >= order.length) penalty += 40;
    const tail = legMinutes(prev, seg.to).minutes;
    if (seg.homeAfter) t += tail;
    const fits = t <= seg.end && (lunchAt < 0 || lunchAt <= LUNCH_LATEST_MIN);
    const plan = { order, startAt, lunchAt, fits, cost: travel + tail + penalty };
    if (!best || (plan.fits && !best.fits) || (plan.fits === best.fits && plan.cost < best.cost)) best = plan;
  }
  return best!;
}
function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}
/** 들를 곳의 순서: 6곳 이하는 모든 순서를 비교, 그 이상은 가까운 곳 먼저 + 2-opt. 시간 안에 드는 것 중 이동이 가장 짧은 순서. */
export function arrangeRoute(stops: PlaceV1[], seg: RouteSegment): RoutePlan {
  if (stops.length <= 6) {
    let best: RoutePlan | undefined;
    for (const order of permutations(stops)) {
      const plan = simulateRoute(order, seg);
      if (!best || (plan.fits && !best.fits) || (plan.fits === best.fits && plan.cost < best.cost)) best = plan;
    }
    return best ?? simulateRoute([], seg);
  }
  const left = [...stops];
  const order: PlaceV1[] = [];
  let prev: Stop = seg.from;
  while (left.length) {
    left.sort((a, b) => legMinutes(prev, a).minutes - legMinutes(prev, b).minutes);
    prev = left.shift()!;
    order.push(prev);
  }
  let best = simulateRoute(order, seg);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) for (let j = i + 1; j < order.length; j++) {
      const next = [...best.order.slice(0, i), ...best.order.slice(i, j + 1).reverse(), ...best.order.slice(j + 1)];
      const plan = simulateRoute(next, seg);
      if ((plan.fits && !best.fits) || (plan.fits === best.fits && plan.cost < best.cost - 0.5)) { best = plan; improved = true; }
    }
  }
  return best;
}

export function optimize(board: Board, regionId: string, query: RegionQuery): Board {
  const q = scheduleQuery(query, board.order);
  const days = completeBoard(board).days;
  const leave = departureLeaveMin(board.order);
  if (days.length > 1) shapeLeaveDay(days[days.length - 1], leave);
  const pairedLocks = new WeakSet<Cell>();
  const free = (c: Cell) => !c.lock && !pairedLocks.has(c);
  // 한쪽만 고정한 종일 일정도 연결된 두 칸 전체를 보존한다.
  days.forEach((d) => {
    const morning = d.cells["오전"], afternoon = d.cells["오후"];
    if (morning.v && morning.v === afternoon.v && afternoon.cont && (morning.lock || afternoon.lock)) {
      pairedLocks.add(morning);
      pairedLocks.add(afternoon);
    }
    SLOT_KEYS.forEach((k) => { if (free(d.cells[k])) d.cells[k] = { v: null, lock: false }; });
  });
  const used = new Set<string>();
  const usedFood = new Set<string>();
  const previousMeals: PlaceV1[] = [];
  const previousVisits: PlaceV1[] = [];
  const diningLike = (p: PlaceV1) => !!p.dining || isFood(p) || p.tags.includes("야경·야시장");
  const isRepeat = (p: PlaceV1, prior: PlaceV1[]) => prior.some(earlier => sameDiningVenue(p, earlier));
  const rememberMeal = (p: PlaceV1) => { usedFood.add(p.id); previousMeals.push(p); };
  const usedCuisine = new Set<string>();
  const kinds = kindCounter(q, days.length);
  const allDayOn = days.map((d) => d.cells["오후"].cont === true && !SPECIAL.has(d.cells["오후"].v ?? ""));
  days.forEach((d) => SLOT_KEYS.forEach((k) => (k === "점심" || k === "저녁" || k === "디저트" ? [d.cells[k].v] : d.cells[k].cont ? [d.cells[k].v] : cellStops(d.cells[k])).forEach((v) => {
    if (v && !SPECIAL.has(v)) {
      const p = byId(v);
      if (k === "점심" || k === "저녁" || k === "디저트") {
        if (p) rememberMeal(p);
        else usedFood.add(v);
      } else {
        if (p && !used.has(v) && !(d.cells[k].cont)) kinds.add(p);
        used.add(v);
        if (p && diningLike(p)) previousVisits.push(p);
      }
      SIGHT_ROUTES[v]?.forEach(id => used.add(id));
      if (p && k !== "점심" && k !== "저녁" && k !== "디저트") sameSiteIds(p).forEach(id => used.add(id));
    }
  })));
  const goals = coreInterests(q);
  const diningWeight = conceptWeight(["미식"], q);
  const covered = new Map(goals.map((g) => [g, 0]));
  const cover = (p: PlaceV1) => p.concepts.forEach((g) => { if (covered.has(g)) covered.set(g, covered.get(g)! + 1); });
  for (const id of used) { const p = byId(id); if (p) cover(p); }
  const usePlace = (p: PlaceV1) => {
    if (!used.has(p.id)) { cover(p); kinds.add(p); if (diningLike(p)) previousVisits.push(p); }
    used.add(p.id);
    SIGHT_ROUTES[p.id]?.forEach(id => used.add(id));
    sameSiteIds(p).forEach(id => used.add(id));
  };
  reserveLandmarks(days, regionId, q, free, used, usePlace, kinds, leave);
  days.forEach((d, i) => { allDayOn[i] = d.cells["오후"].cont === true && !SPECIAL.has(d.cells["오후"].v ?? ""); });
  let allCount = allDayOn.filter(Boolean).length;
  const last = days.length - 1;
  const light = q.perDay === 1;

  const sensitive = staminaSensitive(q);
  const sightOptions = (di: number, slot: SlotKey, anchors: PlaceV1[], query = q) =>
    candidates(regionId, slot, query, days[di], { anchors, covered })
      .filter((x) => !x.e.blockedBy && !used.has(x.p.id) && !usedFood.has(x.p.id) && autoAssignable(x.p) && themeParkFits(x.p, q) &&
        !kinds.blocked(x.p) &&
        staminaFits(days, di, slot, x.p, sensitive) &&
        dayRouteFits(days[di], di, days.length, x.p, x.allDay, leave) &&
        (slot !== "야간" || nightFits(days[di], x.p, sensitive)) &&
        (slot !== "오후" || nightStillFits(days[di], x.p, sensitive)) &&
        !SIGHT_ROUTES[x.p.id]?.some(id => used.has(id)) &&
        (!diningLike(x.p) || !isRepeat(x.p, previousMeals) && !isRepeat(x.p, previousVisits)));
  // 같은 종류(해변·쇼핑몰·시장)가 찬 곳은 다른 후보가 하나도 없을 때만 쓴다.
  const preferVaried = <T extends { p: PlaceV1 }>(list: T[]) => list.find((x) => !kinds.full(x.p)) ?? list[0];
  const dayPick = (di: number, slot: SlotKey, anchors: PlaceV1[]) => {
    const list = sightOptions(di, slot, anchors).filter((x) => !x.allDay);
    // 출국일 오전은 숙소에서 30분 안쪽만 고른다(먼 고개·근교로 나가지 않게). 없으면 숙소 휴식.
    return preferVaried(di === last && days.length > 1 && leave < LEAVE_AFTERNOON_MIN ? list.filter((x) => travelMin(x.p) <= 30) : list);
  };
  const young = hasYoungChild(q);
  const mealPick = (di: number, slot: SlotKey, anchors: PlaceV1[], maxKm = 8) =>
    candidates(regionId, slot, q, days[di])
      .filter((x) => !x.e.blockedBy && !isPendingDining(x.p) && !GUIDE_NOT_MEAL_IDS.has(x.p.id) && !usedFood.has(x.p.id) && !used.has(x.p.id) &&
        !isRepeat(x.p, previousMeals) && !isRepeat(x.p, previousVisits))
      .map((x) => ({ ...x, area: x.distance?.km == null ? sameAreaAnchor(x.p, days[di]) : undefined }))
      .filter((x) => x.area || (x.distance?.km != null && x.distance.km <= maxKm))
      .filter((x) => !x.area || !young || familyDiningPrice(x.p) !== "고")
      // 만 5세 미만 동반: 미쉐린 스타 고급 레스토랑(공개 가이드 항목)은 자동으로 넣지 않는다.
      .filter((x) => !young || !GUIDE_FINE_DINING_IDS.has(x.p.id))
      // 만 5세 미만 동반: 펍·바·브루어리는 자동으로 넣지 않는다(직접 선택은 가능).
      .filter((x) => !young || !PUB_LIKE.test(`${x.p.name} ${x.p.en} ${x.p.dining?.cuisine ?? ""}`))
      .filter((x) => slot !== "디저트" || !isMapOnlyDining(x.p))
      .map((x) => {
        // 같은 동네 식당은 1km 안쪽과 같은 동선 점수로 본다(좌표는 만들지 않음).
        let adj = x.area ? 80 : x.e.total;
        if (x.p.dining?.mapRecord?.status === "confirmed") adj += 8 * diningWeight;
        // 지도 등록 식당(맛·평판 근거 없음)은 아래에서 가이드·확인 식당이 없을 때만 고른다.
        else if (isMapOnlyDining(x.p)) adj -= 10;
        // 공개 가이드에만 있고 구글 지도 영업 확인이 없는 곳은 확인된 곳 뒤로.
        else if (x.p.dining) adj -= 10;
        const cuisine = x.p.dining?.cuisine ?? x.p.tags[0] ?? "";
        if (usedCuisine.has(cuisine)) adj -= 8;
        const a = anchors[anchors.length - 1] as (PlaceV1 & { lat?: number; lon?: number }) | undefined;
        const b = x.p as PlaceV1 & { lat?: number; lon?: number };
        if (x.area) adj += 15;
        else if (a?.lat != null && b.lat != null && a.lon != null && b.lon != null) adj += km(a.lat, a.lon, b.lat, b.lon) <= 3 ? 15 : km(a.lat, a.lon, b.lat, b.lon) <= 8 ? 6 : 0;
        return { ...x, adj, cuisine };
      })
      .sort((a, b) => (young ? Number(familyDiningPrice(a.p) === "고") - Number(familyDiningPrice(b.p) === "고") : 0) || b.adj - a.adj);
  const pickMeal = (di: number, slot: SlotKey, anchors: PlaceV1[]) => {
    const list = mealPick(di, slot, anchors);
    const best = list.find((x) => !isMapOnlyDining(x.p));
    // 종일 테마파크·근교 당일치기 날은 파크 안·현지에서 먹으니 지도 등록 식당·먼 식당을 넣지 않는다(기존 동작).
    // 종일 테마파크 날: 파크 밖으로 나가 먹지 않는다. 파크 바로 옆(1.5km) 식당만, 없으면 "파크 안에서 식사".
    if (anchors.some((p) => p.tags.includes("테마파크") && isAllDay(p))) return best && best.distance?.km != null && best.distance.km <= 1.5 ? best : undefined;
    if (anchors.some((p) => isNearbyCourse(p))) return best;
    const pick = best && best.adj >= 40 ? best : list.find((x) => isMapOnlyDining(x.p));
    if (pick || slot === "디저트") return pick ?? best;
    // 8km 안에 식당이 없는 자연·섬 일정: 30km 안에서 가장 가까운 식당(가는 길·돌아오는 길 식사).
    const far = mealPick(di, slot, anchors, MEAL_FAR_KM).filter((x) => x.distance?.km != null)
      .sort((a, b) => (a.distance?.km ?? MEAL_FAR_KM) - (b.distance?.km ?? MEAL_FAR_KM))[0];
    return far ? { ...far, adj: Math.max(far.adj, 40) } : best;
  };

  /**
   * 그날 고른 장소(대표 명소·테마 칸)를 바탕으로 동선을 짠다.
   * 오전·오후가 모두 열려 있으면 한 줄로 이어 순서를 정하고, 점심 시각 기준으로 오전·오후로 나눈다.
   * 남는 시간에는 그날 들르는 곳 5km 안의 후보를 점수순으로 더한다(시간 안에 들 때만).
   * 고정한 칸은 건드리지 않고, 열린 칸만 다시 짠다.
   */
  const routeDay = (di: number) => {
    const d = days[di], c = d.cells;
    if (allDayOn[di] || d.condition === "매우 피곤") return;
    const isLast = di === last;
    // 출국일: 숙소 출발이 16:00 이후면 오후까지, 19:30 이후면 저녁까지 먹고 공항으로 간다.
    const lateLeave = isLast && leave >= LEAVE_AFTERNOON_MIN;
    const amOpen = di !== 0 && free(c["오전"]) && c["오전"].v !== ARRIVE && c["오전"].v !== LEAVE;
    const pmOpen = (!isLast || lateLeave) && free(c["오후"]) && !c["오후"].cont && c["오후"].v !== LEAVE && d.condition === "보통" && !(light && di !== 0);
    if (!amOpen && !pmOpen) return;
    const toPlaces = (ids: string[]) => ids.flatMap((id) => { const p = byId(id); return p ? [p] : []; });
    const stops = [...(amOpen ? toPlaces(cellStops(c["오전"])) : []), ...(pmOpen ? toPlaces(cellStops(c["오후"])) : [])];
    const night = toPlaces(cellStops(c["야간"]))[0];
    const lockedAm = !amOpen ? toPlaces(cellStops(c["오전"])).at(-1) : undefined;
    const lockedPm = !pmOpen ? toPlaces(cellStops(c["오후"]))[0] : undefined;
    const seg: RouteSegment = {
      from: lockedAm ?? "base",
      to: pmOpen ? night ?? "base" : lockedPm ?? "base",
      start: amOpen ? DEFAULT_DAY_START_MIN : di === 0 ? ARRIVAL_READY_MIN : LUNCH_LATEST_MIN,
      // 알차게(하루 3칸)는 오후를 30분 더 쓰고 한 곳 더 넣을 수 있다.
      end: isLast
        ? pmOpen ? (leave >= LEAVE_DINNER_MIN ? DINNER_MIN : leave) : leave - (leave >= LEAVE_LUNCH_MIN ? MEAL_BLOCK_MIN : 0)
        : pmOpen ? DINNER_MIN + (q.perDay === 3 ? 30 : 0) : LUNCH_LATEST_MIN - 45,
      joint: amOpen && pmOpen,
      // 출국일은 공항 가기 전에 숙소(짐)로 돌아온다. 저녁까지 먹고 가는 날은 저녁 뒤에 돌아온다.
      homeAfter: isLast && !(pmOpen && leave >= LEAVE_DINNER_MIN),
    };
    let plan = arrangeRoute(stops, seg);
    // 도착일 오후는 2곳까지(이동 피로), 나머지는 시간이 허락하는 만큼.
    // 어린 아이·부모님 동행은 하루 6곳, 그 외 7곳까지(형님 나트랑 일정: 아이 둘과 낮 7곳 + 야시장).
    const maxStops = di === 0 ? 2 : seg.joint ? (sensitive ? 6 : 7) + (q.perDay === 3 ? 1 : 0) : 4;
    // 같은 날 스파·물놀이·쇼핑몰·박물관·긴 활동은 한 번만(머드배스 두 곳, 박물관 두 곳 같은 날 금지).
    const ONCE_A_DAY = new Set(["스파", "물놀이", "쇼핑", "박물관", "긴 활동"]);
    const sameKindToday = (p: PlaceV1) => ONCE_A_DAY.has(dwellKind(p)) && plan.order.some((x) => dwellKind(x) === dwellKind(p));
    const slot: SlotKey = pmOpen ? "오후" : "오전";
    while (plan.fits && plan.order.length < maxStops) {
      // 그날 들르는 곳과 숙소(권역 중심) 근처: 돌아오는 길에 들를 수 있는 곳까지 본다.
      const points = [...plan.order.map(pointOf), center(regionId)].filter((x): x is NonNullable<typeof x> => !!x);
      const near = (p: PlaceV1) => { const pt = pointOf(p); return !!pt && points.some((x) => kmBetween(pt, x) <= ROUTE_NEAR_KM); };
      // 알차게(하루 3칸)도 낮에 가도 되는 저녁 명소를 오후 동선 끝에 이어 붙일 수 있게 보통 기준으로 찾는다.
      const options = sightOptions(di, slot, plan.order, q.perDay === 3 ? { ...q, perDay: 2 } : q)
        .filter((x) => !x.allDay && !isNearbyCourse(x.p) && (!isNight(x.p) || (pmOpen && daytimeOkNight(x.p))) && !kinds.full(x.p) && !sameKindToday(x.p) && x.e.total >= ROUTE_FILL_MIN && near(x.p) &&
          // 이어서 들르는 곳은 고른 테마 안에서 고르고, 테마 밖은 점수가 높은 곳(60점 이상, 예: 롯데마트 키즈 팜)만.
          (!goals.length || x.p.concepts.some((g) => goals.includes(g)) || x.e.total >= 60))
        .slice(0, 12);
      const next = options.map((x) => arrangeRoute([...plan.order, x.p], seg)).find((r) => r.fits);
      if (!next) break;
      usePlace(next.order.find((p) => !plan.order.includes(p))!);
      plan = next;
    }
    const cell = (list: PlaceV1[]): Cell => list.length
      ? { v: list[0].id, lock: false, ...(list.length > 1 ? { more: list.slice(1).map((p) => p.id) } : {}) }
      : { v: REST, lock: false };
    const am = seg.joint ? plan.order.filter((_, i) => plan.startAt[i] < plan.lunchAt) : amOpen ? plan.order : [];
    const pm = seg.joint ? plan.order.filter((_, i) => plan.startAt[i] >= plan.lunchAt) : pmOpen ? plan.order : [];
    if (amOpen) c["오전"] = cell(am);
    if (pmOpen) c["오후"] = cell(pm);
  };

  for (let di = 0; di < days.length; di++) {
    const d = days[di];
    const c = d.cells;
    const anchors: PlaceV1[] = [];
    (["오전", "오후", "야간"] as SlotKey[]).forEach((k) => {
      const p = c[k].v && !SPECIAL.has(c[k].v!) ? byId(c[k].v!) : undefined;
      if (p) anchors.push(p);
    });
    // 종일: 가운데 날만, 최대 2번, 연속 금지(고정된 종일 포함), 매우 피곤·강풍이면 안 함
    const middle = di > 0 && di < last;
    const prevAll = di > 0 && allDayOn[di - 1];
    const nextAll = di < last && allDayOn[di + 1];
    if (free(c["오전"]) && !c["오전"].v && free(c["오후"]) && !c["오후"].v && !c["야간"].v && middle && !light && allCount < 2 && !prevAll && !nextAll && d.condition !== "매우 피곤" && d.weather !== "강풍") {
      // 종일 일정도 짧은 후보와 같은 기준으로 경쟁한다.
      const best = preferVaried(sightOptions(di, "오전", anchors).filter((x) => !x.allDay || x.e.total >= 70));
      if (best?.allDay) {
        c["오전"] = { v: best.p.id, lock: false };
        c["오후"] = { v: best.p.id, lock: false, cont: true };
        usePlace(best.p);
        anchors.push(best.p);
        allDayOn[di] = true;
        allCount++;
      }
    }
    const capacity = leaveDayCapacity(q.perDay, di, days.length, leave);
    const atCapacity = () => new Set(anchors.map((p) => p.id)).size >= capacity;
    if (free(c["오전"]) && !c["오전"].v) {
      if (atCapacity() || d.condition === "매우 피곤") c["오전"] = { v: REST, lock: false };
      else {
        const p = dayPick(di, "오전", anchors);
        c["오전"] = { v: p?.p.id ?? REST, lock: false };
        if (p) (usePlace(p.p), anchors.push(p.p));
      }
    }
    if (free(c["오후"]) && !c["오후"].v) {
      if (atCapacity() || (light && di !== 0) || d.condition !== "보통") c["오후"] = { v: REST, lock: false };
      else {
        const p = dayPick(di, "오후", anchors);
        c["오후"] = { v: p?.p.id ?? REST, lock: false };
        if (p) (usePlace(p.p), anchors.push(p.p));
      }
    }
    // 가운데 날이 통째로 비면(반나절 후보가 다 떨어진 자연·섬 권역) 70점 기준 아래 종일 코스라도 50점 이상이면 넣는다.
    // 종일 최대 2번·연속 금지·피곤/강풍 제외 규칙은 그대로다.
    if (middle && !light && allCount < 2 && !prevAll && !nextAll && d.condition === "보통" && d.weather !== "강풍" &&
        !c["야간"].v && (["오전", "오후"] as const).every((k) => free(c[k]) && c[k].v === REST)) {
      const best = preferVaried(sightOptions(di, "오전", []).filter((x) => x.allDay && x.e.total >= EMPTY_DAY_FULL_MIN));
      if (best) {
        c["오전"] = { v: best.p.id, lock: false };
        c["오후"] = { v: best.p.id, lock: false, cont: true };
        usePlace(best.p);
        anchors.push(best.p);
        allDayOn[di] = true;
        allCount++;
      }
    }
    // 저녁 식사와 분리한 세 번째 관광 칸. 첫날은 오후+야간, 마지막 날은 오전만 쓴다.
    if (free(c["야간"]) && !c["야간"].v) {
      const selected = new Set(anchors.map((p) => p.id)).size;
      if (q.perDay === 3 && di < last && d.condition === "보통" && !allDayOn[di] && selected < capacity) {
        const p = dayPick(di, "야간", anchors);
        c["야간"] = { v: p?.p.id ?? null, lock: false };
        if (p) (usePlace(p.p), anchors.push(p.p));
      }
    }
    routeDay(di);
    const stopsOf = (k: SlotKey) => cellStops(c[k]).flatMap((id) => { const p = byId(id); return p ? [p] : []; });
    const dayStops = [...stopsOf("오전"), ...stopsOf("오후")];
    const lunchAnchors = stopsOf("오전").length ? stopsOf("오전") : stopsOf("오후").slice(0, 1);
    (["점심", "저녁"] as SlotKey[]).forEach((k) => {
      if (!free(c[k]) || c[k].v) return;
      if (di === last && k === "저녁" && leave < LEAVE_DINNER_MIN) return;
      const mealAnchors = allDayOn[di] ? anchors : k === "점심" ? lunchAnchors : dayStops.length ? dayStops : anchors;
      const p = pickMeal(di, k, mealAnchors);
      if (p && p.adj >= 40) {
        c[k] = { v: p.p.id, lock: false };
        rememberMeal(p.p);
        usedCuisine.add(p.cuisine);
      } else c[k] = { v: noMealCell(mealAnchors.length ? mealAnchors : anchors, allDayOn[di], regionId), lock: false };
    });
    if (d.dessert && di < last && free(c["디저트"])) {
      const p = pickMeal(di, "디저트", anchors);
      c["디저트"] = { v: p && p.adj >= 40 ? p.p.id : null, lock: false };
      if (p && p.adj >= 40) rememberMeal(p.p);
    }
  }
  return { ...board, days, revision: CURRENT_BOARD_REVISION };
}

/** 이전 자동 일정의 잘못된 오전·오후 배치만 화면에 열 때 교정한다. */
export function repairDaytimeNightVisits(board: Board, regionId: string, query: RegionQuery): Board {
  const daytime = ["오전", "오후"] as const;
  const needsRepair = (d: BoardDay, k: typeof daytime[number]) => {
    const cell = d.cells[k];
    const p = cell?.v ? byId(cell.v) : undefined;
    if (p && k === "오후" && daytimeOkNight(p)) return false;
    return !!(p && !cell.lock && isNight(p) && !daytime.some((other) => other !== k && d.cells[other]?.lock && d.cells[other]?.v === cell.v));
  };
  if (!board.days.some((d) => daytime.some((k) => needsRepair(d, k)))) return board;
  const fixed = completeBoard(board);
  const q = scheduleQuery(query, board.order);
  const used = new Set(fixed.days.flatMap((d) => VISIT_SLOTS.flatMap((k) => d.cells[k].v ? [d.cells[k].v!, ...(d.cells[k].more ?? [])] : [])));
  for (const [i, day] of fixed.days.entries()) {
    const wrong = daytime.filter((k) => needsRepair(day, k));
    const prior = wrong.map((k) => day.cells[k].v!);
    wrong.forEach((k) => { day.cells[k] = { v: REST, lock: false }; });
    // 기존 종일 일정이 두 칸을 차지했더라도 시간대가 맞는 일반 명소로만 보완한다.
    for (const k of wrong) {
      if (k === "오후" && q.perDay === 1 && i > 0 || day.condition === "매우 피곤") continue;
      const pick = candidates(regionId, k, q, day).find((x) => !x.allDay && !x.e.blockedBy && !used.has(x.p.id) && autoAssignable(x.p) && dayRouteFits(day, i, fixed.days.length, x.p, false, departureLeaveMin(board.order)));
      if (pick) {
        day.cells[k] = { v: pick.p.id, lock: false };
        used.add(pick.p.id);
      }
    }
    if (q.perDay === 3 && wrong.length && i < fixed.days.length - 1 && !day.cells["야간"].v && !day.cells["야간"].lock &&
        !day.cells["오후"].cont && day.condition === "보통") {
      const available = new Set(candidates(regionId, "야간", q, day).map(({ p }) => p.id));
      const remaining = new Set(fixed.days.flatMap((d) => VISIT_SLOTS.flatMap((k) => d.cells[k].v ? [d.cells[k].v!] : [])));
      const night = prior.find((id) => available.has(id) && !remaining.has(id));
      if (night) day.cells["야간"] = { v: night, lock: false };
    }
  }
  return fixed;
}

/** 근처 검증 식당이 없을 때: 종일 테마파크 날은 파크 안, 근교 당일치기 날은 현지 식사로 표시한다. */
function noMealCell(anchors: PlaceV1[], allDay: boolean, regionId: string): string {
  if (allDay && anchors.some((p) => p.tags.includes("테마파크") && isAllDay(p))) return PARK_MEAL;
  if (anchors.some((p) => isNearbyCourse(p))) return TRIP_MEAL;
  // 식당 자료가 없는 권역: 현지에서 실제로 먹는 방법(출처 문서 기준)을 보여 준다.
  if (MEAL_NOTE_PLACES.has(MEAL_NOTE_PREFIX + regionId)) return MEAL_NOTE_PREFIX + regionId;
  return NEARBY_MEAL;
}

export function cellLabel(v: string | null): string {
  if (!v) return "선택 필요";
  if (v === REST) return "숙소 휴식";
  if (v === ARRIVE) return "도착·체크인";
  if (v === LEAVE) return "공항 이동";
  if (v === NEARBY_MEAL) return "근처 식당 자유식";
  if (v === PARK_MEAL) return "파크 안에서 식사";
  if (v === TRIP_MEAL) return "근교 현지에서 식사";
  const p = byId(v);
  if (p && isMapOnlyDining(p)) return `${p.name} (지도 등록 식당)`;
  return p?.name ?? "알 수 없는 장소";
}
export const isSpecial = (v: string | null) => !v || SPECIAL.has(v);

/** 일정판 하루 → 시간표용 DayPlan (식당은 점심·저녁 칸 그대로) */
export function toDayPlan(d: BoardDay, dayNo: number, order?: ScheduleOrder): DayPlan {
  const pl = (v: string | null) => (v && !SPECIAL.has(v) ? byId(v) : undefined);
  const am = pl(d.cells["오전"].v);
  const pm = d.cells["오후"].cont ? undefined : pl(d.cells["오후"].v);
  const fullDay = !!(am && d.cells["오후"].cont && d.cells["오후"].v === d.cells["오전"].v);
  const slots: DayPlan["slots"] = [];
  const extra = (k: SlotKey) => (d.cells[k]?.more ?? []).flatMap((id) => { const p = pl(id); return p ? [p] : []; });
  if (am) slots.push({ label: fullDay ? "하루" : "오전", place: am });
  if (am && !fullDay) extra("오전").forEach((place) => slots.push({ label: "오전", place }));
  if (pm) slots.push({ label: "오후", place: pm }, ...extra("오후").map((place) => ({ label: "오후", place })));
  const night = pl(d.cells["야간"]?.v ?? null);
  if (night) slots.push({ label: "저녁", place: night }, ...extra("야간").map((place) => ({ label: "저녁", place })));
  const note = (k: "점심" | "저녁") => { const v = d.cells[k]?.v ?? null; return v && SPECIAL.has(v) && v !== LEAVE ? cellLabel(v) : undefined; };
  return { day: dayNo, date: d.date, slots, fullDay, arrival: d.cells["오전"].v === ARRIVE, departure: isLeaveDay(d), ...(isLeaveDay(d) ? { leaveAt: departureLeaveMin(order), flight: returnFlightMin(order) != null ? order!.returnFlight : undefined } : {}), meals: { 점심: pl(d.cells["점심"].v), 저녁: pl(d.cells["저녁"].v) }, mealNotes: { 점심: note("점심"), 저녁: note("저녁") }, dessert: pl(d.cells["디저트"]?.v ?? null) };
}

/**
 * 저장된 일정을 열 때 "알 수 없는 장소"(지금 자료에서 빠진 장소)와 "근처 식당 자유식" 칸만 새 자료로 다시 채운다.
 * 나머지 칸은 직접 고른 것이든 자동이든 그대로 두고, 고정 여부도 원래대로 돌려놓는다.
 * 권역 장소 자료가 아직 안 들어온 상태(브라우저 지연 로딩)면 아무것도 바꾸지 않는다.
 */
export function refillMissingCells(board: Board, regionId: string, query: RegionQuery): Board {
  if (!Array.isArray(board.days) || !placesOf(regionId).length) return board;
  const meal = (k: SlotKey) => k === "점심" || k === "저녁";
  const isHole = (k: SlotKey, c: Cell | undefined) => !!c?.v && ((!SPECIAL.has(c.v) && !byId(c.v)) || (meal(k) && c.v === NEARBY_MEAL));
  const full = completeBoard(board);
  // 이어서 들르는 곳 중 지금 자료에서 빠진 장소는 조용히 뺀다(대표 장소가 아니라 칸을 비울 필요는 없다).
  let strippedMore = false;
  full.days.forEach((d) => SLOT_KEYS.forEach((k) => {
    const more = d.cells[k].more;
    if (!more?.length) return;
    const kept = more.filter((id) => !!byId(id));
    if (kept.length !== more.length) { strippedMore = true; d.cells[k] = { ...d.cells[k], more: kept.length ? kept : undefined }; }
  }));
  const holes = full.days.map((d) => new Set(SLOT_KEYS.filter((k) => isHole(k, d.cells[k]))));
  full.days.forEach((d, i) => {
    // 빠진 종일 장소는 오전·오후 두 칸을 함께 비운다.
    if (holes[i].has("오전") && d.cells["오후"].cont && d.cells["오후"].v === d.cells["오전"].v) holes[i].add("오후");
    if (holes[i].has("오후") && d.cells["오후"].cont && d.cells["오전"].v === d.cells["오후"].v) holes[i].add("오전");
  });
  if (!holes.some((h) => h.size)) return strippedMore ? full : board;
  const locks = full.days.map((d) => Object.fromEntries(SLOT_KEYS.map((k) => [k, d.cells[k].lock])) as Record<SlotKey, boolean>);
  const draft: Board = { ...full, days: full.days.map((d, i) => ({ ...d, cells: Object.fromEntries(SLOT_KEYS.map((k) =>
    [k, holes[i].has(k) ? { v: null, lock: false } : { ...d.cells[k], lock: true }])) as Record<SlotKey, Cell> })) };
  const filled = optimize(draft, regionId, query);
  return { ...filled, revision: board.revision, days: filled.days.map((d, i) => ({ ...d, cells: Object.fromEntries(SLOT_KEYS.map((k) =>
    [k, { ...d.cells[k], lock: holes[i].has(k) ? false : locks[i][k] }])) as Record<SlotKey, Cell> })) };
}
