// 권역 추천 결과(상위 N곳)를 날짜별 일정과 하루 타임테이블로 펼친다.
// 이동·체류 시간은 실측 전 예상값이다. 화면에 "예상"으로 표시할 것.
import { GRADE_SCORE } from "@/data/regionsV1";
import type { PlaceV1 } from "@/data/regionsV1";
import type { RegionQuery, RegionResult } from "@/services/regionScore";
import { regionPlaces, tripDays } from "@/services/regionScore";
import type { DayPrefs, Transport } from "@/lib/flow";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import { isDawnOnly, placeSlot } from "@/data/placeTiming";
import { openDuring } from "@/data/seasonal";
import { dayVisitCapacity, hasYoungChild, needsYoungChildConfirmation } from "@/lib/travelParty";
import { addCalendarDays } from "@/lib/travelDates";
import { effectivePenalty } from "@/lib/geo";
import { DEPARTURE_RETURN_BY_MIN, DAY_END_MIN, legMinutes, stayMinutes, type Stop } from "@/services/travelTime";
import { isMapOnlyDining, isMealNote } from "@/data/diningFlags";

export { stayMinutes };

export const SLOT_LABELS: Record<number, string[]> = { 1: ["하루"], 2: ["오전", "오후"], 3: ["오전", "오후", "저녁"] };

export interface DayPlan {
  day: number;
  date: string; // YYYY-MM-DD
  slots: { label: string; place: PlaceV1; extra?: boolean }[];
  fullDay: boolean;
  /** 일정판에서 칸별로 고른 식당 (있으면 이 값을 쓴다) */
  meals?: { 점심?: PlaceV1; 저녁?: PlaceV1 };
  /** 식당 대신 들어간 안내(파크 안에서 식사·근교 현지 식사 등) */
  mealNotes?: { 점심?: string; 저녁?: string };
  dessert?: PlaceV1;
  arrival?: boolean;
  departure?: boolean;
  /** 출국일 숙소 출발(공항 이동) 시각(분). 없으면 기본 가정(13:30). */
  leaveAt?: number;
  /** 귀국 비행기 현지 출발 시각(입력한 경우만) */
  flight?: string;
}

// 시간대·체류·아이친화는 GPT·제미나이 추정값(PLACE_ATTRS). 없으면 태그로 판단한다.
const slotOf = (p: PlaceV1) => placeSlot(p.id);
export const kidFit = (p: PlaceV1) => PLACE_ATTRS[p.id]?.[2];
/** 일출·열기구·탁발·아침시장: 표 시각보다 일찍 나가야 하는 곳 */
const dawnNote = (p: PlaceV1) => isDawnOnly(p.id) ? " · 일출·이른 아침 일정이라 시작 시각을 앞당겨 확인" : "";
export const isNight = (p: PlaceV1) => slotOf(p) === "저녁" || p.tags.includes("야경·야시장");
const ORDER = { 오전: 0, 아무때나: 1, 오후: 2, 저녁: 3, 종일: 1 } as const;
/** 테마파크·먼 당일 명소는 하루를 통째로 쓴다 */
// 거리 감점은 좌표가 있으면 좌표 거리로 다시 계산한 값(effectivePenalty)을 쓴다.
export const isFullDay = (p: PlaceV1) => slotOf(p) === "종일" || effectivePenalty(p) > 0 || p.travel.includes("페리") || (!slotOf(p) && p.tags.includes("테마파크"));

export { fmtDate } from "@/lib/travelDates";

export function addDays(date: string, n: number) {
  return addCalendarDays(date, n);
}

/**
 * 장소가 모자랄 때 고객이 고르는 방식
 * - spread: 있는 장소를 날짜에 고루 퍼뜨려 빈 날을 없앤다 (하루 개수가 줄어든다)
 * - fill: 고른 컨셉 밖 장소까지 등급 순으로 더해 하루 개수를 채운다 (점수에는 안 들어간다)
 */
export type FillMode = "spread" | "fill";

/** 컨셉 밖이지만 같은 권역에 있는 장소 (등급 높은 순) */
function extraPlaces(r: RegionResult, need: number, q: RegionQuery): PlaceV1[] {
  const used = new Set([...r.top.map((t) => t.place.id), ...r.excluded.map((e) => e.place.id)]);
  return regionPlaces(r.region.id).filter((p) => !used.has(p.id))
    .filter((p) => p.grade != null && openDuring(p, q.startDate, q.endDate))
    .sort((a, b) => (b.grade == null ? 0 : GRADE_SCORE[b.grade]) - effectivePenalty(b) - ((a.grade == null ? 0 : GRADE_SCORE[a.grade]) - effectivePenalty(a)))
    .slice(0, need);
}

export function buildDays(r: RegionResult, q: RegionQuery, mode: FillMode = "spread"): { days: DayPlan[]; unplaced: PlaceV1[] } {
  const D = tripDays(q.startDate, q.endDate);
  const per = q.perDay;
  const days: DayPlan[] = Array.from({ length: D }, (_, i) => ({ day: i + 1, date: addDays(q.startDate, i), slots: [], fullDay: false }));
  const pool: PlaceV1[] = [];
  const unplaced: PlaceV1[] = [];

  // 하루짜리를 먼저 빈 날에 배치 (첫날·마지막 날은 이동일이라 가능한 피한다)
  const order = days.length > 2 ? [...days.slice(1, -1), days[0], days[days.length - 1]] : days;
  for (const { place } of r.top) {
    if (!isFullDay(place)) {
      pool.push(place);
      continue;
    }
    const free = order.find((d) => d.day > 1 && d.day < D && !d.fullDay && d.slots.length === 0);
    if (free) {
      free.fullDay = true;
      free.slots.push({ label: "하루", place });
    } else unplaced.push(place);
  }
  const extra = new Set<PlaceV1>();
  if (mode === "fill") {
    const room = days.filter((d) => !d.fullDay).reduce((n, d) => n + dayVisitCapacity(per, d.day - 1, D), 0) - pool.length;
    for (const p of extraPlaces(r, room, q).filter((p) => !isFullDay(p))) {
      pool.push(p);
      extra.add(p);
    }
  }
  for (const place of pool) {
    // 채우기: 앞에서부터 하루 개수만큼 / 퍼뜨리기: 가장 덜 찬 날에 하나씩
    const open = days.filter((x) => !x.fullDay && x.slots.length < dayVisitCapacity(per, x.day - 1, D));
    const d = mode === "fill" ? open[0] : open.reduce<DayPlan | undefined>((a, b) => (!a || b.slots.length < a.slots.length ? b : a), undefined);
    if (d) d.slots.push({ label: "", place, extra: extra.has(place) });
    else unplaced.push(place);
  }
  // 야경 장소는 그날 마지막 순서로, 시간대 라벨 붙이기
  for (const d of days) {
    if (d.fullDay) continue;
    d.slots.sort((a, b) => (isNight(a.place) ? 3 : ORDER[slotOf(a.place) ?? "아무때나"]) - (isNight(b.place) ? 3 : ORDER[slotOf(b.place) ?? "아무때나"]));
    // 하루를 통째로 쓰지 않는 장소 하나만 있는 날은 "하루"가 아니라 오전 일정 + 자유 시간이다
    d.slots.forEach((s, i) => (s.label = d.day === 1 ? i === 0 ? "오후" : "저녁" : d.slots.length === 1 ? (isNight(s.place) ? "저녁" : "오전") : (SLOT_LABELS[per][i] ?? "")));
    d.arrival = d.day === 1;
    d.departure = d.day === D;
  }
  return { days, unplaced };
}

// ---------- 타임테이블 ----------

export interface TimeRow {
  time: string;
  end?: string;
  kind: "wake" | "meal" | "move" | "visit" | "rest";
  title: string;
  sub?: string;
}

/** 숙소(거점) → 장소 편도 예상 분(택시 기준). 일정판과 같은 legMinutes를 쓴다. */
export function baseMinutes(p: PlaceV1, transport: Transport = "택시·그랩") {
  return legMinutes("base", p, transport).minutes;
}

/** 비 오는 날 적합도: 태그로 판정 (○ 실내 위주 / △ 반반 / × 실외) */
const RAIN_OK = ["쇼핑몰·아웃렛", "카페·디저트", "로컬푸드", "마사지·스파"];
const RAIN_NO = ["해변·섬", "자연경관", "트레킹·하이킹", "해양", "스키", "골프"];
export function rainFit(p: PlaceV1): "○" | "△" | "×" {
  if (p.tags.some((t) => RAIN_NO.includes(t))) return "×";
  if (p.tags.some((t) => RAIN_OK.includes(t))) return "○";
  return "△";
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * 하루 시간표: 숙소 → 장소들(동선 순서) → 숙소를 한 줄로 잇는다(12/26 형님 원칙).
 * 장소마다 숙소로 돌아가지 않고, 식당도 직전 장소에서 이어서 간다. 체류는 장소 성격별 기준(dwell.ts).
 * 어린 아이 동반은 설정한 식사 시각을 쓰고, 낮잠 시각을 넣은 경우에만 점심 뒤 숙소에서 쉬었다가 다시 나간다.
 */
export function buildTimetable(day: DayPlan, prefs: DayPrefs, query?: RegionQuery, confirmedYoungChild = false): TimeRow[] {
  const rows: TimeRow[] = [];
  // 이른 비행기: 공항 출발 1시간 전에는 일어나고, 조식이 출발 전에 끝나지 않으면 넣지 않는다.
  const earlyLeave = day.departure && day.leaveAt != null ? day.leaveAt : null;
  const wake = earlyLeave != null ? Math.min(toMin(prefs.wake), earlyLeave - 60) : toMin(prefs.wake);
  let t = wake + 30;
  rows.push({ time: toTime(wake), kind: "wake", title: "기상" });
  const breakfastEnd = Math.max(toMin(prefs.breakfast), wake + 15) + prefs.breakfastMin;
  if (prefs.breakfastEnabled !== false && (earlyLeave == null || breakfastEnd + 15 <= earlyLeave)) {
    const start = Math.max(toMin(prefs.breakfast), wake + 15);
    rows.push({ time: toTime(start), end: toTime(start + prefs.breakfastMin), kind: "meal", title: "조식", sub: "조식 제공 여부·식사 장소는 별도 확인" });
    t = start + prefs.breakfastMin + 30;
  }
  if (day.arrival) {
    rows.push({ time: toTime(t), end: toTime(Math.max(t, 13 * 60)), kind: "move", title: "도착·체크인 시간 확보", sub: "항공편 미확정: 오전 이동·오후 관광을 가정한 초안" });
    t = Math.max(t, 13 * 60);
  }
  const young = !!query && (hasYoungChild(query) || (confirmedYoungChild && needsYoungChildConfirmation(query)));
  const familyTime = (key: keyof typeof DEFAULT_FAMILY_TIMES) => {
    const value = young ? prefs.familyTimes?.[key] || DEFAULT_FAMILY_TIMES[key] : "";
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? toMin(value) : null;
  };
  const lunchFrom = familyTime("lunch") ?? 11 * 60 + 30;
  const dinnerAt = familyTime("dinner") ?? 17 * 60 + 30;
  const napStart = familyTime("napStart"), napEnd = familyTime("napEnd");
  const leaveAt = day.leaveAt ?? DEPARTURE_RETURN_BY_MIN;
  // 출국일: 숙소 출발이 13:30 이후면 점심을, 19:30 이후면 저녁까지 먹고 공항으로 간다.
  const leaveLunch = !day.departure || leaveAt >= 13 * 60 + 30;
  const leaveDinner = day.departure && leaveAt >= 19 * 60 + 30;
  const napping = napStart != null && napEnd != null && napEnd > napStart && !day.departure && !day.fullDay;
  let lunch = false;
  let dinner = false;
  let dessert = false;
  let visitCount = 0;
  let previous: Stop = "base";
  const legNote = (leg: { minutes: number; km: number | null; estimated: boolean }) =>
    leg.estimated ? `약 ${leg.minutes}분 (좌표 미확인 · 참고)` : `약 ${leg.minutes}분 (직선 약 ${leg.km! < 1 ? "1km 미만" : `${Math.round(leg.km!)}km`} 기준 예상)`;
  const isFood = (p: PlaceV1) => p.tags.includes("로컬푸드") || p.tags.includes("카페·디저트") || /레스토랑|식당|씨푸드|Restaurant|Seafood/i.test(p.name + p.en);
  const food = day.slots.filter((s) => isFood(s.place)).map((s) => s.place);
  const moveTo = (to: Stop, title = `이동 · ${prefs.transport}`) => {
    const leg = legMinutes(previous, to, prefs.transport);
    if (previous === to || (previous === "base" && to === "base")) return;
    rows.push({ time: toTime(t), end: toTime(t + leg.minutes), kind: "move", title, sub: legNote(leg) });
    t += leg.minutes;
    previous = to;
  };
  const meal = (title: "점심" | "저녁", near = "동선 주변 식당 · 영업·메뉴 확인 필요", earliest = 0) => {
    const restaurant = day.meals ? day.meals[title] : food.shift();
    const note = day.mealNotes?.[title];
    // 식당 좌표가 있으면 직전 장소에서 식당까지 이어서 간다(숙소를 거치지 않음). 식사 시각에 맞춰 도착하게 출발한다.
    const goes = !!restaurant && restaurant.lat != null && restaurant.lon != null && previous !== "base";
    const legMin = goes ? legMinutes(previous, restaurant!, prefs.transport).minutes : 0;
    if (t + legMin < earliest) {
      if (earliest - legMin - t >= 20) rows.push({ time: toTime(t), end: toTime(earliest - legMin), kind: "rest", title: "자유 시간", sub: "휴식·산책 등 선택" });
      t = earliest - legMin;
    }
    if (goes) moveTo(restaurant!, `식당 이동 · ${prefs.transport}`);
    const mealSub = !restaurant
      ? note ? `${note} · 영업·메뉴 확인 필요` : near
      : isMealNote(restaurant)
        ? "현지 식사 안내 · 위키보이지 등 여행 안내 문서 기준, 영업·메뉴 확인 필요"
      : restaurant.dining && restaurant.lat == null
        ? restaurant.dining.mapRecord
          ? `${restaurant.dining.mapRecord.area ? `${restaurant.dining.mapRecord.area} · ` : ""}좌표 미등록 후보 · 위치·이동시간·영업 확인 필요`
          : "주소만 등록된 후보 · 위치·이동시간·영업 확인 필요"
        : isMapOnlyDining(restaurant)
          ? "지도 등록 식당 · 맛·평판 근거 없음, 영업·메뉴 확인 필요"
          : "추천 후보 · 운영시간·편의시설 확인 필요";
    rows.push({ time: toTime(t), end: toTime(t + 60), kind: "meal", title: restaurant ? `${title} · ${restaurant.name}` : note ? `${title} · ${note}` : `${title} · 식당 미정`, sub: mealSub });
    t += 60;
    if (title === "점심") {
      lunch = true;
      if (napping && t <= napStart! + 60) {
        moveTo("base", `숙소 복귀 · ${prefs.transport}`);
        const from = Math.max(t, napStart!);
        rows.push({ time: toTime(from), end: toTime(Math.max(from, napEnd!)), kind: "rest", title: "숙소 휴식 · 낮잠", sub: "설정한 낮잠 시간" });
        t = Math.max(from, napEnd!);
      }
    } else dinner = true;
  };
  const addDessert = () => {
    if (!day.dessert || dessert || day.departure) return;
    rows.push({ time: toTime(t), end: toTime(t + 15), kind: "move", title: `디저트 가게 이동 · ${prefs.transport}`, sub: "약 15분 (동선 확인 전 예상)" });
    t += 15;
    rows.push({ time: toTime(t), end: toTime(t + 30), kind: "meal", title: `디저트 · ${day.dessert.name}`, sub: "선택한 카페·디저트 후보 · 운영시간 확인 필요" });
    t += 30;
    dessert = true;
  };
  const hasMorning = day.slots.some((s) => s.label === "오전" || s.label === "하루");
  for (const slot of day.slots.filter((s) => !isFood(s.place))) {
    const night = slot.label === "저녁" || slot.label === "야간";
    const leg = legMinutes(previous, slot.place, prefs.transport);
    const stay = stayMinutes(slot.place, day.fullDay);
    // 점심: 11:30(설정 시각) 이후 장소 사이, 또는 다음 장소를 마치면 13:00을 넘길 때, 야간 장소 전에는 반드시.
    // 오후 칸 장소라도 점심까지 한참 남았으면 기다리지 않고 먼저 들른다.
    // 오전을 숙소 휴식으로 둔 날은 점심 뒤에 오후 장소로 나간다.
    if (!lunch && !day.fullDay && (t >= lunchFrom || (slot.label === "오후" && (t >= lunchFrom - 30 || !hasMorning)) || night || t + leg.minutes + stay > Math.max(lunchFrom, 13 * 60))) {
      meal("점심", undefined, lunchFrom);
    }
    if (night && !dinner) {
      meal("저녁", undefined, dinnerAt);
      addDessert();
    }
    const move = legMinutes(previous, slot.place, prefs.transport);
    // 출국일은 관광 뒤 거점 복귀까지 공항 출발 시각 안에 끝나야 한다.
    const back = day.departure ? legMinutes(slot.place, "base", prefs.transport).minutes : 0;
    const deadline = day.departure ? leaveAt : DAY_END_MIN;
    if (t + move.minutes + stay + back + (day.fullDay && !lunch ? 60 : 0) > deadline) {
      rows.push({ time: toTime(t), kind: "rest", title: `${slot.place.name} · 시간 재조정 필요`, sub: day.departure ? "출국일 공항 이동 전까지 숙소 복귀가 어려워 배치를 보류했어요. 장소를 바꾸거나 시작시간을 조정해 주세요." : "예상 이동·체류시간이 가용시간을 넘어 배치를 보류했어요. 장소를 바꾸거나 시작시간을 조정해 주세요." });
      continue;
    }
    moveTo(slot.place);
    const details = `${slot.label} · ${slot.place.tags.join(" · ")} · 체류 ${stay}분 (예상) · 운영시간 미확인${dawnNote(slot.place)}`;
    if (day.fullDay && !lunch && t < 12 * 60) {
      const morning = Math.min(stay, 12 * 60 - t);
      rows.push({ time: toTime(t), end: toTime(t + morning), kind: "visit", title: slot.place.name, sub: details });
      t += morning;
      meal("점심", "종일 장소 안·주변 식당 확인 필요");
      if (stay > morning) {
        rows.push({ time: toTime(t), end: toTime(t + stay - morning), kind: "visit", title: `${slot.place.name} · 계속`, sub: "종일 일정의 오후 구간" });
        t += stay - morning;
      }
    } else {
      rows.push({ time: toTime(t), end: toTime(t + stay), kind: "visit", title: slot.place.name, sub: details });
      t += stay;
    }
    visitCount++;
  }
  if (!visitCount && !(day.departure && leaveAt < 11 * 60 + 30)) rows.push({ time: toTime(t), kind: "rest", title: "자유 일정", sub: "이날 배정된 관광이 없거나 시간 조정이 필요해요." });
  if (!lunch && leaveLunch) meal("점심", undefined, lunchFrom);
  if (day.departure) {
    if (leaveDinner && !dinner) {
      const restaurant = day.meals?.저녁;
      const back = restaurant && restaurant.lat != null ? legMinutes(restaurant, "base", prefs.transport).minutes : 15;
      if (Math.max(t, dinnerAt) + 60 + back <= leaveAt) meal("저녁", undefined, dinnerAt);
    }
    moveTo("base", `숙소 복귀 · ${prefs.transport}`);
    if (leaveAt - t >= 30) rows.push({ time: toTime(t), end: toTime(leaveAt), kind: "rest", title: "숙소·주변 자유 시간", sub: "체크아웃 뒤 짐 보관·라운지 이용 여부는 숙소에 확인" });
    rows.push(day.flight
      ? { time: toTime(Math.max(t, leaveAt)), kind: "move", title: "공항으로 출발", sub: `${day.flight} 비행기 · 공항 2시간 전 도착 기준으로 3시간 30분 전 출발 · 공항까지 실제 이동 시간은 미확인` }
      : { time: toTime(Math.max(t, leaveAt)), kind: "move", title: "공항 이동 시간 확보", sub: "비행 시각 미입력: 오후 출국을 가정한 초안 · 일정판에서 귀국 비행 시각을 넣으면 맞춰 다시 짜요" });
    return rows;
  }
  if (dinner) {
    addDessert();
    moveTo("base", `숙소 복귀 · ${prefs.transport}`);
    return rows;
  }
  const back = previous === "base" ? 0 : legMinutes(previous, "base", prefs.transport).minutes;
  if (dinnerAt - (t + back) >= 30) {
    moveTo("base", `숙소 복귀 · ${prefs.transport}`);
    rows.push({ time: toTime(t), end: toTime(dinnerAt), kind: "rest", title: "숙소 휴식", sub: "수영장·휴식 등 자유 시간" });
    t = dinnerAt;
    meal("저녁", "숙소 주변 식당 확인 필요", dinnerAt);
    addDessert();
    moveTo("base", `숙소 복귀 · ${prefs.transport}`);
    return rows;
  }
  meal("저녁", undefined, dinnerAt);
  addDessert();
  moveTo("base", `숙소 복귀 · ${prefs.transport}`);
  return rows;
}

/** 어린 아이 동반 기본 식사 시각. 낮잠은 기본으로 넣지 않고, 시간표 설정에서 시각을 넣을 때만 쓴다(12/26). */
export const DEFAULT_FAMILY_TIMES = { lunch: "12:00", dinner: "18:00", napStart: "", napEnd: "" };
