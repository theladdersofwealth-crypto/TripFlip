// 나트랑 가족 플래너 구조를 전 권역에 옮긴 일정판.
// 일자별 오전·점심·오후·저녁 칸, 칸마다 후보 점수순, 고정·재최적화.
// 점수는 실측이 아니라 등급·동행 적합·이동·날씨·컨디션으로 낸 추정값이다.
import { familyDiningPrice } from "@/services/diningScore";
import { hasYoungChild } from "@/lib/travelParty";
import { CONCEPTS, GRADE_SCORE } from "@/data/regionsV1";
import { isPendingDining, pendingDiningLast } from "@/data/dining";
import savedDiningLookup from "@/data/savedDiningLookup.json";
import type { Concept, PlaceV1, WeatherJudge } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import { PLACE_FIT } from "@/data/placeFit";
import { COURSE_CORE, COURSE_COUPLE, COURSE_FILIAL, COURSE_FLAGS, COURSE_FREE, COURSE_INDOOR, COURSE_KIDS, DAY_CLUSTERS } from "@/data/koreaCourses";
import { EXTRA_PLACE_ATTRS, EXTRA_SIGHTS } from "@/data/extraSights";
import { CHECKED_SUPPLEMENTAL_SIGHTS } from "@/data/checkedPlaceCoordinates";
import { openOn } from "@/data/seasonal";
import { WORLD_REGIONS } from "@/data/worldV1";
import { WORLD_WEATHER } from "@/data/worldWeather";
import { verifiedRegionCenter } from "@/data/approvedCatalog";
import { ALL_REGIONS, ALL_PLACES, MACAU_DAY_TRIP_PLACES, PILOT_TWIN_OF, admissionFor, judgeWeather, tripDays, weatherMonth, withConcepts } from "@/services/regionScore";
import type { Companion, RegionQuery } from "@/services/regionScore";
import { addDays, isNight, rainFit } from "@/services/itineraryV1";
import type { DayPlan } from "@/services/itineraryV1";
import { conceptWeight, coreInterests, dayVisitCapacity, membersOf, normalizeParty, personalFit } from "@/lib/travelParty";
import { perTravelerKrw } from "@/lib/travelBudget";
import { LANDMARK_ORDER } from "@/data/landmarkOrder";
import { sameDiningVenue } from "@/services/diningIdentity";
import { ARRIVAL_READY_MIN, DAY_END_MIN, DEPARTURE_RETURN_BY_MIN, SIGHT_ROUTES, dayTripDistanceKm, hasCheckedPoint, isDayTripPlace, legMinutes, roundTripFeasible, routeMinutes, travelMin } from "@/services/travelTime";
import { km as kmBetween, regionCenter } from "@/lib/geo";

export { SIGHT_ROUTES, travelMin };

const TAIPEI_ROUTE: PlaceV1 = {
  id: "tai-taipei-yehliu-shifen-jinguashi-jiufen", region: "tai-taipei",
  name: "예스진지 택시투어: 예류 → 스펀 → 진과스 → 지우펀", en: "Yehliu Shifen Jinguashi Jiufen private car day tour",
  concepts: ["관광"], tags: ["자연경관", "체험"], travel: "차량 이동이 포함된 종일 코스",
  penalty: 0, grade: null,
};

// 국내 여행사 패키지·자유여행 리서치로 보강한 핵심 방문지를 한 번만 등록한다(추천·일정 화면이 항상 이 모듈을 거친다).
if (EXTRA_SIGHTS.length && !ALL_PLACES.some((p) => p.id === EXTRA_SIGHTS[0].id)) {
  Object.assign(PLACE_ATTRS, EXTRA_PLACE_ATTRS, { [TAIPEI_ROUTE.id]: ["종일", 480, "상"] });
  ALL_PLACES.push(...[...EXTRA_SIGHTS, ...CHECKED_SUPPLEMENTAL_SIGHTS, TAIPEI_ROUTE].map(withConcepts));
}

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
export const NEARBY_MEAL = "meal"; // 주변 식당 (식당 데이터 없음)

export interface Cell { v: string | null; lock: boolean; cont?: boolean } // cont = 종일 장소의 오후 이어짐
export interface BoardDay { date: string; condition: Condition; weather: DayWeather; cells: Record<SlotKey, Cell>; mealStyle?: MealStyle; dessert?: boolean }
export interface ScheduleOrder { themes?: [Concept, Concept?]; perDay?: RegionQuery["perDay"] }
export const CURRENT_BOARD_REVISION = 3;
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
/**
 * 하루 전체 일정 판정. 좌표가 있으면 원본 거리 감점 대신 좌표 거리(권역 반경 밖 = 근교 코스)로 다시 판정한다.
 * 근교 코스 반경은 travelTime.REGION_CORE_RADIUS_KM(가정값)이다.
 */
export const isAllDay = (p: PlaceV1) => PLACE_ATTRS[p.id]?.[0] === "종일" || p.tags.includes("테마파크") ||
  (hasCheckedPoint(p) && !SIGHT_ROUTES[p.id] ? isDayTripPlace(p) : p.penalty > 0);
/** 근교 코스(좌표상 권역 반경 밖) */
export const isNearbyCourse = (p: PlaceV1) => isDayTripPlace(p);
/**
 * 자동 배정 가능한 후보: 좌표가 확인되고, 하루 안 거점 왕복이 가능한 곳.
 * 좌표 미확인·왕복 불가 후보는 수동 선택 목록에만 남긴다.
 */
const regionNames = new Map(ALL_REGIONS.map(r => [r.id, [r.name, r.searchName?.toLowerCase()]]));
function administrativeArea(p: PlaceV1) {
  const names = regionNames.get(p.region);
  return names?.includes(p.name.trim()) || names?.includes(p.en.trim().toLowerCase()) ||
    /\b(province|prefecture|municipality|administrative district|county)$/i.test(p.en.trim()) ||
    /행정구역$|특별행정구$|자치구$|광역시$|특별시$/.test(p.name.trim());
}
export const autoAssignable = (p: PlaceV1) => !administrativeArea(p) && hasCheckedPoint(p) && roundTripFeasible(p);

/** 예전 4칸 저장본도 읽는다. 추가된 칸은 비어 있는 상태로 시작한다. */
export function completeBoard(board: Board): Board {
  return { ...board, days: board.days.map((d) => ({ ...d, cells: Object.fromEntries(SLOT_KEYS.map((k) => [k, d.cells[k] ? { ...d.cells[k] } : { v: null, lock: false }])) as Record<SlotKey, Cell> })) };
}
export const slotsForDay = (d: BoardDay, q: RegionQuery) => SLOT_KEYS.filter((k) => k === "디저트" ? (d.dessert && d.cells["오후"].v !== LEAVE) || d.cells[k]?.lock : k === "야간" ? ((q.perDay === 3 || !!d.cells[k]?.v) && d.cells["오후"].v !== LEAVE) || d.cells[k]?.lock : true);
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
/** 피로 1~5. 데이터 없으면 체류시간·태그로 추정 */
export function fatigue(p: PlaceV1): number {
  const f = PLACE_FIT[p.id]?.[0];
  if (f) return f;
  if (p.tags.some((t) => ["트레킹·하이킹", "스키"].includes(t))) return 4;
  const stay = PLACE_ATTRS[p.id]?.[1] ?? 120;
  return stay >= 300 ? 4 : stay >= 180 ? 3 : stay >= 90 ? 2 : 1;
}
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
  const order = slot === "점심" ? ["오전", "오후"] as const : ["오후", "오전"] as const;
  const anchors = order.map((k) => {
    const id = day.cells?.[k]?.v;
    const route = id ? SIGHT_ROUTES[id] : undefined;
    return ALL_PLACES.find((place) => place.id === (route ? (slot === "점심" ? route[1] : route.at(-1)) : id));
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
  return { total: price === "고" ? 0 : Math.round(total), label: distance.km == null ? "위치 확인 필요" : "동선 후보", parts: [...notes, "영업시간·가격 확인 필요", ...(q.children.length ? ["아기의자·키즈메뉴 미확인"] : []), ...(q.pet ? ["반려동물 출입 미확인"] : [])] };
}
export function scoreLabel(t: number) {
  return t >= 85 ? "매우 적합" : t >= 75 ? "적합" : t >= 60 ? "가능" : t >= 45 ? "비추천" : "현재조건 부적합";
}
export function evaluate(p: PlaceV1, q: RegionQuery, day: Pick<BoardDay, "condition" | "weather"> & Partial<BoardDay>): Eval {
  if (isFood(p)) return evaluateDining(p, q, day);
  const fit = personalFit(p, q);
  const parts: string[] = [...fit.flags];
  if (p.grade != null) parts.push("관광 등급 " + p.grade + " · AI 임시 평가");
  const exp = (p.grade == null ? 0 : GRADE_SCORE[p.grade] / 5) * 30;
  const comp = fit.factor * 25;
  const weight = conceptWeight(p.concepts, q);
  const concept = weight > 0 ? Math.round(5 + 10 * weight) : 4; // 메인 15 · 서브 순서대로 줄어듦
  const tm = travelMin(p);
  const move = tm <= 20 ? 15 : tm <= 40 ? 12 : tm <= 60 ? 8 : tm <= 100 ? 4 : 0;
  const rain = rainFit(p);
  let weather = 10;
  if (day.weather === "비") weather = rain === "○" ? 10 : rain === "△" ? 5 : 0;
  if (day.weather === "강풍" && (p.tags.includes("해양") || p.tags.includes("해변·섬"))) weather = 0;
  const fat = fatigue(p);
  let cond = 5;
  if (day.condition === "피곤" && fat >= 4) cond = -10;
  if (day.condition === "매우 피곤" && fat >= 3) cond = -20;
  let total = exp + comp + concept + move + weather + cond;
  if (tm > 60) total -= 4;
  if (tm > 100) total -= 8;
  if (weather === 0) parts.push(day.weather === "비" ? "비 오면 실외라 감점" : "강풍 시 바다 감점");
  if (cond < 0) parts.push("컨디션 대비 힘듦");
  if (tm > 60) parts.push(`이동 약 ${tm}분`);
  // AI 추정 0점은 이용 금지가 아니다. 확인된 제한이 없는 현재 데이터에서는 점수·안내에만 반영한다.
  total = Math.max(0, Math.min(100, Math.round(total)));
  return { total, label: scoreLabel(total), parts };
}
/** S/A/B/C 가족 등급 = 이번 동행·보통 컨디션·맑음 기준 점수 */
export function familyGrade(p: PlaceV1, q: RegionQuery) {
  const e = evaluate(p, q, { condition: "보통", weather: "맑음" });
  return e.blockedBy ? "불가" : e.total >= 85 ? "S" : e.total >= 75 ? "A" : e.total >= 60 ? "B" : "C";
}

/** 국내 패키지·자유여행 핵심 코스 리서치 기반 내부 배치 보너스(화면의 0~100 적합도에는 더하지 않는다) */
export function courseBonus(
  p: PlaceV1,
  regionId: string,
  comps: Companion[],
  weather: DayWeather,
  dayNo: number,
  anchors: PlaceV1[],
  ctx?: { totalDays?: number; partySize?: number; perDay?: 1 | 2 | 3; themeMatch?: boolean },
): number {
  const fl = COURSE_FLAGS[p.id] ?? 0;
  const totalDays = ctx?.totalDays ?? 4;
  const partySize = ctx?.partySize ?? 2;
  const perDay = ctx?.perDay ?? 2;
  let b = 0;

  // 1) 기간 × 강도 × 컨셉 일치율에 따른 코어 집중 vs 자유일정 확장
  const themeScale = ctx?.themeMatch === false ? 0.5 : 1;
  if (fl & COURSE_CORE) {
    const shortBonus = totalDays <= 2 ? 18 : totalDays === 3 ? 12 : 0;
    const relaxedBonus = perDay === 1 ? 8 : 0;
    b += Math.round(((dayNo <= 1 ? 10 : 6) + shortBonus + relaxedBonus) * themeScale);
  }
  if (fl & COURSE_FREE) {
    // 1~2박은 핵심 랜드마크 우선, 3박4일 이상 또는 혼자 여행에서 자유일정·숨은 명소 가산
    b += Math.round((totalDays >= 4 || dayNo >= 3 ? 6 : 2) * themeScale);
    if (partySize === 1) b += 6;
  }

  // 2) 구성원 종류 + 복합 3세대 시너지
  const hasParent = comps.includes("부모님");
  const hasChild = comps.includes("아이") || comps.includes("영유아");
  if (fl & COURSE_FILIAL && hasParent) b += 12;
  if (fl & COURSE_KIDS && hasChild) b += 12;
  if (hasParent && hasChild && (fl & COURSE_FILIAL) && (fl & COURSE_KIDS)) b += 10;
  const adultsOnly = !hasChild && !comps.includes("10대");
  if (fl & COURSE_COUPLE && adultsOnly && (comps.includes("부부") || comps.includes("연인"))) b += partySize === 2 ? 10 : 6;
  if (fl & COURSE_INDOOR && weather === "비") b += 14;

  // 3) 같은 날 묶어 도는 황금 동선 (기본 +12 유지, 다인원·알찬 일정은 클러스터 밀착 보너스 추가)
  if (anchors.length && DAY_CLUSTERS[regionId]?.some((c) => c.includes(p.id) && anchors.some((a) => c.includes(a.id)))) {
    b += 12 + (ctx ? (partySize >= 5 ? 10 : perDay === 3 ? 6 : 2) : 0);
  }
  return b;
}

// ---------- 후보 ----------
export const placesOf = (regionId: string) => ALL_PLACES.filter((p) => p.region === regionId);
// Preserve lookup of manually saved places; new Hong Kong candidates exclude Macau.
// Display-only fallback for already saved IDs; never add these to the recommendation catalog.
const savedDiningById = new Map<string, PlaceV1>(savedDiningLookup.map((row) => [row.id, {
  ...row, concepts: [], tags: [], travel: "", penalty: 0, grade: null,
}]));
export const byId = (id: string) => ALL_PLACES.find((p) => p.id === id) ?? MACAU_DAY_TRIP_PLACES.find(p=>p.id===id) ?? savedDiningById.get(id);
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
  return judgeWeather(mw, month, year).judge;
}

function seasonPlaceBonus(p: PlaceV1, judge: WeatherJudge, weather: DayWeather): number {
  if (weather !== "맑음") return 0; // 사용자가 하루 날씨를 직접 바꿨으면 그 날씨 우선
  const rf = rainFit(p);
  const fl = COURSE_FLAGS[p.id] ?? 0;
  if (judge === "지속형 우기") {
    if (rf === "○" || (fl & COURSE_INDOOR)) return 10;
    if (rf === "×") return -10;
  } else if (judge === "스콜성 우기") {
    if (rf === "○" || (fl & COURSE_INDOOR)) return 5;
    if (p.tags.some((t) => t === "트레킹·하이킹" || t === "해양")) return -4;
  } else if (judge === "혹서기") {
    if (p.tags.some((t) => ["박물관", "쇼핑몰·아웃렛", "마사지·스파", "해양", "야경·야시장"].includes(t))) return 6;
    if (p.tags.includes("트레킹·하이킹")) return -10;
  } else if (judge === "혹한기") {
    if (p.tags.some((t) => ["온천", "박물관", "쇼핑몰·아웃렛"].includes(t))) return 8;
    if (p.tags.some((t) => ["해변·섬", "해양"].includes(t))) return -12;
  }
  return 0;
}

function budgetPlaceBonus(p: PlaceV1, q: RegionQuery, partySize: number): number {
  const perPerson = q.totalBudgetKrw != null ? perTravelerKrw(q.totalBudgetKrw, partySize) : null;
  const tight = q.stay === "실속형" || (perPerson != null && perPerson <= 900000);
  if (tight) {
    if (p.tags.includes("골프")) return -12;
    if (p.tags.includes("테마파크")) return -6;
    if (p.tags.some((t) => ["시장", "해변·섬", "자연경관", "역사·문화"].includes(t))) return 4;
  } else if (q.stay === "고급형") {
    if (p.tags.some((t) => ["마사지·스파", "테마파크", "전망대", "골프"].includes(t))) return 4;
  }
  return 0;
}

function sightPriority(p: PlaceV1, base: number, regionId: string, slot: SlotKey, q: RegionQuery, day: BoardDay, edge: boolean, dayNo: number, anchors: PlaceV1[], comps: Companion[], context: SightOrderContext, seasonJudge: WeatherJudge) {
  const effort = fatigue(p);
  const travel = travelMin(p);
  const totalDays = tripDays(q.startDate, q.endDate);
  const partySize = q.members?.length ?? (q.adults + q.children.length);
  const cw = conceptWeight(p.concepts, q);
  // 밀도·인원 수·구성원에 따라 체력 및 이동 부담 민감도를 다르게 반영한다.
  const paceCost = q.perDay === 1 ? 8 : q.perDay === 2 ? 3 : 1;
  const partyFatiguePenalty =
    (partySize >= 5 ? Math.max(0, effort - 2) * 6 : 0)
    + (comps.includes("부모님") && effort >= 4 ? 10 : 0)
    + ((comps.includes("아이") || comps.includes("영유아")) && effort >= 4 ? 8 : 0)
    - (partySize === 1 ? Math.max(0, effort - 2) * 2 : 0);
  const travelFactor = partySize >= 5 ? 0.25 : partySize === 1 ? 0.06 : q.perDay === 1 ? 0.24 : 0.1;
  const knownStay = PLACE_ATTRS[p.id]?.[1];
  const slotHint = PLACE_ATTRS[p.id]?.[0];
  const distance = p.lat != null && p.lon != null ? anchors.flatMap((a) =>
    a.lat != null && a.lon != null ? [km(p.lat!, p.lon!, a.lat, a.lon)] : []) : [];
  const cluster = distance.length ? Math.max(-14, 10 - (distance.reduce((sum, d) => sum + d, 0) / distance.length) * 2) : 0;
  const balance = Math.max(0, ...p.concepts.map((g) => {
    const n = context.covered?.get(g);
    return n == null ? 0 : 8 / (1 + n);
  }));
  const preferredSlot = slot === "야간" ? "저녁" : slot;
  return base + 22 * cw + balance + cluster
    + courseBonus(p, regionId, comps, day.weather, dayNo, anchors, { totalDays, partySize, perDay: q.perDay, themeMatch: cw > 0 })
    + seasonPlaceBonus(p, seasonJudge, day.weather)
    + budgetPlaceBonus(p, q, partySize)
    + (slot === "야간" && isNight(p) ? 14 : slotHint === preferredSlot ? 5 : 0)
    - paceCost * Math.max(0, effort - 1)
    - partyFatiguePenalty
    - Math.min(24, Math.max(0, travel - 20) * travelFactor)
    - (edge ? Math.min(32, Math.max(0, travel - 25) * 0.8 + Math.max(0, (knownStay ?? 90) - 90) * 0.12) : 0);
}

export function candidates(regionId: string, slot: SlotKey, q: RegionQuery, day: BoardDay, context: SightOrderContext = {}) {
  const meal = slot === "점심" || slot === "저녁" || slot === "디저트";
  const edge = day.date === q.startDate || day.date === q.endDate || day.cells["오전"]?.v === ARRIVE || day.cells["오후"]?.v === LEAVE;
  const dayNo = Math.max(1, Math.round((Date.parse(day.date) - Date.parse(q.startDate)) / 86400000) + 1 || 1);
  const anchors = context.anchors ?? VISIT_SLOTS.flatMap((k) => {
    const id = k === slot ? null : day.cells[k]?.v;
    const p = id ? byId(id) : undefined;
    return p ? [p] : [];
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
    .filter((p) => !SIGHT_ROUTES[p.id] || (day.weather === "맑음" &&
      SIGHT_ROUTES[p.id].every(id => { const part = byId(id); return !!part && openOn(part, day.date) && admissionFor(part, members) !== "blocked"; })))
    .filter((p) => meal || admissionFor(p, members) !== "blocked")
    .filter((p) => !meal || p.dining || !freshNames.has(normalize(p.name)) && !freshNames.has(normalize(p.en)))
    .filter((p) => slot === "디저트" ? isDessert(p) : meal ? (isFood(p) || p.dining) && !isDessert(p) && fitsCuisine(p, day.mealStyle ?? "any") : !isFood(p))
    .filter((p) => meal || !isAllDay(p) || (fullDayFits && (!day.cells["오후"]?.lock || day.cells["오후"].v === p.id)) || day.cells[slot]?.v === p.id)
    .filter((p) => meal || (slot === "야간" ? isNight(p) || PLACE_ATTRS[p.id]?.[0] === "아무때나" : !isNight(p)))
    .map((p) => {
      const e = meal ? evaluateDining(p, q, day, slot) : evaluate(p, q, day);
      if (meal) e.parts.push("음식 분류·편의시설은 방문 전 확인");
      if (slot === "야간") e.parts.push("야간 운영시간 확인 필요");
      if (!meal) {
        if (!hasCheckedPoint(p)) e.parts.push("좌표 미확인 · 자동 배정 제외(직접 선택 가능)");
        else if (!roundTripFeasible(p)) e.parts.push("직선거리상 하루 왕복이 어려워 자동 배정 제외");
        else if (isDayTripPlace(p)) e.parts.push(`근교 코스 · 권역 중심에서 직선 약 ${Math.round(dayTripDistanceKm(p) ?? 0)}km`);
      }
      const priority = meal ? e.total : sightPriority(p, e.total, regionId, slot, q, day, edge, dayNo, anchors, comps, context, seasonJudge);
      return { p, e, priority, allDay: isAllDay(p), distance: meal ? diningDistance(p, day, slot) : undefined };
    })
    .sort((a, b) => (meal ? pendingDiningLast(a.p, b.p) || Number(a.distance?.km == null) - Number(b.distance?.km == null) : 0) || b.priority - a.priority || (meal ? 0 : a.p.id.localeCompare(b.p.id)));
}

// ---------- 일정판 만들기·재최적화 (나트랑앱 smartOptimize 이식) ----------
export function boardKey(regionId: string, q: RegionQuery) {
  return `v3|${regionId}|${JSON.stringify(normalizeParty(q))}`;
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

const SPECIAL = new Set([REST, ARRIVE, LEAVE, NEARBY_MEAL]);

/** Core editorial candidates precede routine ranking. Explicit orders refine the shared catalogue. */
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
    const c = day.cells[slot];
    if (c?.v && !c.cont) [c.v, ...(SIGHT_ROUTES[c.v] ?? [])].forEach(id => { if (!days.has(id)) days.set(id, i + 1); });
  }));
  return [...ids].flatMap(id => {
    const place = byId(id);
    if (!place || place.region !== regionId || administrativeArea(place) || isFood(place) || place.dining) return [];
    return [{ id, name: LANDMARK_DISPLAY_NAMES[id] ?? place.name, day: days.get(id) ?? null }];
  });
}

/** 그날 이미 배정된 관광지(오전·오후·야간 순) */
function dayVisits(d: BoardDay): PlaceV1[] {
  return VISIT_SLOTS.flatMap((k) => {
    const c = d.cells[k];
    const p = c?.v && !c.cont && !SPECIAL.has(c.v) ? byId(c.v) : undefined;
    return p ? [p] : [];
  });
}
/**
 * 후보를 그날 마지막 관광으로 더해도 거점 왕복 동선이 하루 시간 창에 들어가는지.
 * 일정판은 개인 설정(교통수단·기상 시각)을 모르므로 택시·기본 시각으로 보수적으로 계산하고,
 * 시간표는 같은 이동 함수(legMinutes)에 실제 설정을 넣어 다시 계산한다.
 * 출국일은 공항 출발 전 거점 복귀(DEPARTURE_RETURN_BY_MIN)까지 포함한다.
 */
function dayRouteFits(d: BoardDay, dayIndex: number, totalDays: number, p: PlaceV1, fullDay = false): boolean {
  const last = dayIndex === totalDays - 1;
  const start = dayIndex === 0 ? ARRIVAL_READY_MIN : DEFAULT_DAY_START_MIN;
  const end = last ? DEPARTURE_RETURN_BY_MIN : DAY_END_MIN;
  const meals = (last ? 1 : 2) * 60; // 점심·저녁 각 60분(출국일은 점심만)
  const visits = [...dayVisits(d).filter((x) => x.id !== p.id), p];
  return start + meals + routeMinutes(visits, { fullDay }) <= end;
}
/** 기본 설정(07:30 기상, 08:00 조식 45분, 30분 준비) 기준 첫 출발 시각 */
const DEFAULT_DAY_START_MIN = 9 * 60 + 15;

function reserveLandmarks(days: BoardDay[], regionId: string, q: RegionQuery, free: (c: Cell) => boolean, used: Set<string>, cover: (p: PlaceV1) => void) {
  const limit = Math.max(0, Math.min(3, days.length - 1));
  if (!limit) return;
  const last = days.length - 1;
  const members = membersOf(q);
  const dailyOrder = [...days.keys()];
  let count = 0;
  let fullDay = days.some((d) => d.cells["오후"].cont && !!byId(d.cells["오후"].v ?? ""));
  for (const p of landmarkCandidates(regionId)) {
    if (count >= limit) break;
    if (admissionFor(p, members) === "blocked") continue;
    if (used.has(p.id)) { count++; continue; }
    if (!autoAssignable(p)) continue;
    const route = SIGHT_ROUTES[p.id];
    if (route?.some(id => used.has(id))) continue;
    const all = isAllDay(p);
    if (all && fullDay) continue;
    const hint = PLACE_ATTRS[p.id]?.[0];
    const slots: SlotKey[] = all ? ["오전"] : isNight(p) ? ["야간"] :
      hint === "오전" ? ["오전"] : hint === "오후" ? ["오후"] : ["오전", "오후"];
    for (const i of dailyOrder) {
      const d = days[i], c = d.cells;
      if (d.condition === "매우 피곤" || !openOn(p, d.date)) continue;
      if (route && (d.weather !== "맑음" || route.some(id => {
        const part = byId(id);
        return !part || !openOn(part, d.date) || admissionFor(part, members) === "blocked";
      }))) continue;
      if (d.weather === "강풍" && (all || p.tags.some((tag) => tag === "해양" || tag === "해변·섬"))) continue;
      if (d.weather === "비" && rainFit(p) === "×") continue;
      const occupied = new Set(VISIT_SLOTS.map((k) => c[k].v).filter((v): v is string => !!v && !SPECIAL.has(v))).size;
      const cap = dayVisitCapacity(q.perDay, i, days.length);
      if (occupied >= cap) continue;
      if (all && (i === 0 || i === last || d.condition !== "보통" || !free(c["오후"]) || c["오후"].v || occupied)) continue;
      const slot = slots.find((k) => free(c[k]) && !c[k].v &&
        (k !== "오후" || d.condition === "보통") &&
        (k !== "야간" || (i !== last && d.condition === "보통" && !c["오후"].cont)));
      if (!slot) continue;
      if (!dayRouteFits(d, i, days.length, p, all)) continue;
      c[slot] = { v: p.id, lock: false };
      if (all) { c["오후"] = { v: p.id, cont: true, lock: false }; fullDay = true; }
      cover(p);
      count++;
      break;
    }
  }
}

export function optimize(board: Board, regionId: string, query: RegionQuery): Board {
  const q = scheduleQuery(query, board.order);
  const days = completeBoard(board).days;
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
  const allDayOn = days.map((d) => d.cells["오후"].cont === true && !SPECIAL.has(d.cells["오후"].v ?? ""));
  days.forEach((d) => SLOT_KEYS.forEach((k) => {
    const v = d.cells[k].v;
    if (v && !SPECIAL.has(v)) {
      const p = byId(v);
      if (k === "점심" || k === "저녁" || k === "디저트") {
        if (p) rememberMeal(p);
        else usedFood.add(v);
      } else {
        used.add(v);
        if (p && diningLike(p)) previousVisits.push(p);
      }
      SIGHT_ROUTES[v]?.forEach(id => used.add(id));
    }
  }));
  const goals = coreInterests(q);
  const diningWeight = conceptWeight(["미식"], q);
  const covered = new Map(goals.map((g) => [g, 0]));
  const cover = (p: PlaceV1) => p.concepts.forEach((g) => { if (covered.has(g)) covered.set(g, covered.get(g)! + 1); });
  for (const id of used) { const p = byId(id); if (p) cover(p); }
  const usePlace = (p: PlaceV1) => {
    if (!used.has(p.id)) { cover(p); if (diningLike(p)) previousVisits.push(p); }
    used.add(p.id);
    SIGHT_ROUTES[p.id]?.forEach(id => used.add(id));
  };
  reserveLandmarks(days, regionId, q, free, used, usePlace);
  days.forEach((d, i) => { allDayOn[i] = d.cells["오후"].cont === true && !SPECIAL.has(d.cells["오후"].v ?? ""); });
  let allCount = allDayOn.filter(Boolean).length;
  const last = days.length - 1;
  const light = q.perDay === 1;

  const sightOptions = (di: number, slot: SlotKey, anchors: PlaceV1[]) =>
    candidates(regionId, slot, q, days[di], { anchors, covered })
      .filter((x) => !x.e.blockedBy && !used.has(x.p.id) && !usedFood.has(x.p.id) && autoAssignable(x.p) &&
        dayRouteFits(days[di], di, days.length, x.p, x.allDay) &&
        !SIGHT_ROUTES[x.p.id]?.some(id => used.has(id)) &&
        (!diningLike(x.p) || !isRepeat(x.p, previousMeals) && !isRepeat(x.p, previousVisits)));
  const dayPick = (di: number, slot: SlotKey, anchors: PlaceV1[]) =>
    sightOptions(di, slot, anchors).find((x) => !x.allDay);
  const young = hasYoungChild(q);
  const mealPick = (di: number, slot: SlotKey, anchors: PlaceV1[]) =>
    candidates(regionId, slot, q, days[di])
      .filter((x) => !x.e.blockedBy && !isPendingDining(x.p) && !usedFood.has(x.p.id) && !used.has(x.p.id) &&
        !isRepeat(x.p, previousMeals) && !isRepeat(x.p, previousVisits))
      .filter((x) => x.distance?.km != null && x.distance.km <= 8)
      .map((x) => {
        let adj = x.e.total;
        if (x.p.dining?.mapRecord?.status === "confirmed") adj += 8 * diningWeight;
        const cuisine = x.p.dining?.cuisine ?? x.p.tags[0] ?? "";
        if (usedCuisine.has(cuisine)) adj -= 8;
        const a = anchors[anchors.length - 1] as (PlaceV1 & { lat?: number; lon?: number }) | undefined;
        const b = x.p as PlaceV1 & { lat?: number; lon?: number };
        if (a?.lat != null && b.lat != null && a.lon != null && b.lon != null) adj += km(a.lat, a.lon, b.lat, b.lon) <= 3 ? 15 : km(a.lat, a.lon, b.lat, b.lon) <= 8 ? 6 : 0;
        return { ...x, adj, cuisine };
      })
      .sort((a, b) => (young ? Number(familyDiningPrice(a.p) === "고") - Number(familyDiningPrice(b.p) === "고") : 0) || b.adj - a.adj)[0];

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
      const best = sightOptions(di, "오전", anchors).find((x) => !x.allDay || x.e.total >= 70);
      if (best?.allDay) {
        c["오전"] = { v: best.p.id, lock: false };
        c["오후"] = { v: best.p.id, lock: false, cont: true };
        usePlace(best.p);
        anchors.push(best.p);
        allDayOn[di] = true;
        allCount++;
      }
    }
    const capacity = dayVisitCapacity(q.perDay, di, days.length);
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
    // 저녁 식사와 분리한 세 번째 관광 칸. 첫날은 오후+야간, 마지막 날은 오전만 쓴다.
    if (free(c["야간"]) && !c["야간"].v) {
      const selected = new Set(anchors.map((p) => p.id)).size;
      if (q.perDay === 3 && di < last && d.condition === "보통" && !allDayOn[di] && selected < capacity) {
        const p = dayPick(di, "야간", anchors);
        c["야간"] = { v: p?.p.id ?? null, lock: false };
        if (p) (usePlace(p.p), anchors.push(p.p));
      }
    }
    (["점심", "저녁"] as SlotKey[]).forEach((k) => {
      if (!free(c[k]) || c[k].v) return;
      if (di === last && k === "저녁") return;
      const p = mealPick(di, k, anchors);
      if (p && p.adj >= 40) {
        c[k] = { v: p.p.id, lock: false };
        rememberMeal(p.p);
        usedCuisine.add(p.cuisine);
      } else c[k] = { v: NEARBY_MEAL, lock: false };
    });
    if (d.dessert && di < last && free(c["디저트"])) {
      const p = mealPick(di, "디저트", anchors);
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
    return !!(p && !cell.lock && isNight(p) && !daytime.some((other) => other !== k && d.cells[other]?.lock && d.cells[other]?.v === cell.v));
  };
  if (!board.days.some((d) => daytime.some((k) => needsRepair(d, k)))) return board;
  const fixed = completeBoard(board);
  const q = scheduleQuery(query, board.order);
  const used = new Set(fixed.days.flatMap((d) => VISIT_SLOTS.flatMap((k) => d.cells[k].v ? [d.cells[k].v!] : [])));
  for (const [i, day] of fixed.days.entries()) {
    const wrong = daytime.filter((k) => needsRepair(day, k));
    const prior = wrong.map((k) => day.cells[k].v!);
    wrong.forEach((k) => { day.cells[k] = { v: REST, lock: false }; });
    // 기존 종일 일정이 두 칸을 차지했더라도 시간대가 맞는 일반 명소로만 보완한다.
    for (const k of wrong) {
      if (k === "오후" && q.perDay === 1 && i > 0 || day.condition === "매우 피곤") continue;
      const pick = candidates(regionId, k, q, day).find((x) => !x.allDay && !x.e.blockedBy && !used.has(x.p.id) && autoAssignable(x.p) && dayRouteFits(day, i, fixed.days.length, x.p));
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

export function cellLabel(v: string | null): string {
  if (!v) return "선택 필요";
  if (v === REST) return "숙소 휴식";
  if (v === ARRIVE) return "도착·체크인";
  if (v === LEAVE) return "공항 이동";
  if (v === NEARBY_MEAL) return "식당 추천 필요";
  return byId(v)?.name ?? "알 수 없는 장소";
}
export const isSpecial = (v: string | null) => !v || SPECIAL.has(v);

/** 일정판 하루 → 시간표용 DayPlan (식당은 점심·저녁 칸 그대로) */
export function toDayPlan(d: BoardDay, dayNo: number): DayPlan {
  const pl = (v: string | null) => (v && !SPECIAL.has(v) ? byId(v) : undefined);
  const am = pl(d.cells["오전"].v);
  const pm = d.cells["오후"].cont ? undefined : pl(d.cells["오후"].v);
  const fullDay = !!(am && d.cells["오후"].cont && d.cells["오후"].v === d.cells["오전"].v);
  const slots: DayPlan["slots"] = [];
  if (am) slots.push({ label: fullDay ? "하루" : "오전", place: am });
  if (pm) slots.push({ label: "오후", place: pm });
  const night = pl(d.cells["야간"]?.v ?? null);
  if (night) slots.push({ label: "저녁", place: night });
  return { day: dayNo, date: d.date, slots, fullDay, arrival: d.cells["오전"].v === ARRIVE, departure: d.cells["오후"].v === LEAVE, meals: { 점심: pl(d.cells["점심"].v), 저녁: pl(d.cells["저녁"].v) }, dessert: pl(d.cells["디저트"]?.v ?? null) };
}
